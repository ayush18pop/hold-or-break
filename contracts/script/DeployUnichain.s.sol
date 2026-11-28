// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {HookMiner} from "@uniswap/v4-periphery/test/shared/HookMiner.sol";
import {HoldOrBreakHook} from "../src/HoldOrBreakHook.sol";
import {HoldOrBreakMarket} from "../src/HoldOrBreakMarket.sol";
import {FaucetToken} from "../src/FaucetToken.sol";

/// Unichain Sepolia (1301): Uniswap's own v4 PoolManager; our faucet USDC and launch token, the test routers (built from
/// the pinned v4-core so they match the ABIs the page reads), the hook at a CREATE2-mined address, the PANGEA/USDC pool
/// at $0.01 with $400k full range, the market and the team's $5k/day Hold sponsorship.
/// The week starts when the pool is initialised, i.e. at this deploy.
/// Usage: script/deploy-unichain.sh (dry run on a fork) or script/deploy-unichain.sh --broadcast
/// Env: PRIVATE_KEY, DAY_SECONDS (default 600: a week in 70 min), POOL_MANAGER (default Uniswap's), OUT (json path).
contract DeployUnichain is Script {
    using PoolIdLibrary for PoolKey;

    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    // Uniswap v4 PoolManager on Unichain Sepolia (docs.uniswap.org/contracts/v4/deployments)
    address constant UNI_POOL_MANAGER = 0x00B036B58a818B1BC34d502D3fE730Db729e62AC;
    uint256 constant TEAM_DAY = 5_000e6;
    uint256 constant BREAK_CAP = 10_000e6;
    uint128 constant LIQ = 2e18; // $200k a side at $0.01
    uint256 constant USDC_CAP = 1_000e6; // faucet: $1,000 per mint
    uint256 constant LAUNCH_CAP = 100_000e18; // faucet: 100k PANGEA ($1,000) per mint

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        uint32 dayLen = uint32(vm.envOr("DAY_SECONDS", uint256(600)));
        IPoolManager pm = IPoolManager(vm.envOr("POOL_MANAGER", UNI_POOL_MANAGER));
        string memory outPath = vm.envOr("OUT", string("./deployments/unichain-sepolia.json"));
        require(block.chainid == 1301, "not Unichain Sepolia");
        require(address(pm).code.length > 0, "no PoolManager code");
        require(CREATE2_DEPLOYER.code.length > 0, "no CREATE2 deployer");
        address me = vm.addr(pk);

        // mine the hook address before broadcasting (pure computation)
        uint160 flags = uint160(Hooks.AFTER_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG);
        bytes memory args = abi.encode(address(pm), dayLen);
        (address want, bytes32 salt) = HookMiner.find(CREATE2_DEPLOYER, flags, type(HoldOrBreakHook).creationCode, args);

        vm.startBroadcast(pk);
        FaucetToken launch = new FaucetToken("Pangea", "PANGEA", 18, LAUNCH_CAP);
        FaucetToken usdc = new FaucetToken("USD Coin (test)", "USDC", 6, USDC_CAP);
        PoolSwapTest swapRouter = new PoolSwapTest(pm);
        PoolModifyLiquidityTest lpRouter = new PoolModifyLiquidityTest(pm);
        // deploy through the standard CREATE2 deployer explicitly (calldata = salt ++ initcode), so the address is the mined one
        (bool ok,) = CREATE2_DEPLOYER.call(abi.encodePacked(salt, type(HoldOrBreakHook).creationCode, args));
        require(ok && want.code.length > 0, "hook deploy");
        HoldOrBreakHook hook = HoldOrBreakHook(want);

        bool launchIs0 = address(launch) < address(usdc);
        uint160 sqrtPriceX96 = launchIs0 ? uint160((uint256(1) << 96) / 1e7) : uint160((uint256(1) << 96) * 1e7);
        PoolKey memory key = PoolKey({
            currency0: Currency.wrap(launchIs0 ? address(launch) : address(usdc)),
            currency1: Currency.wrap(launchIs0 ? address(usdc) : address(launch)),
            fee: 3000,
            tickSpacing: 60,
            hooks: IHooks(address(hook))
        });

        // tokens for liquidity, the sponsorship, the keeper's price moves and the faucet
        launch.mint(me, 1e36);
        usdc.mint(me, 1e30);
        launch.approve(address(lpRouter), type(uint256).max);
        usdc.approve(address(lpRouter), type(uint256).max);
        launch.approve(address(swapRouter), type(uint256).max);
        usdc.approve(address(swapRouter), type(uint256).max);

        HoldOrBreakMarket market = new HoldOrBreakMarket(pm, hook, IERC20(address(usdc)), BREAK_CAP);
        usdc.approve(address(market), type(uint256).max);

        // the clock starts here: keep initialise, liquidity, register and sponsor together at the end
        pm.initialize(key, sqrtPriceX96);
        lpRouter.modifyLiquidity(
            key,
            IPoolManager.ModifyLiquidityParams({
                tickLower: TickMath.minUsableTick(60),
                tickUpper: TickMath.maxUsableTick(60),
                liquidityDelta: int256(uint256(LIQ)),
                salt: 0
            }),
            ""
        );
        market.register(key);
        market.sponsor(key.toId(), TEAM_DAY);
        vm.stopBroadcast();

        // start and block are filled in from the chain by deploy-unichain.sh (a script's simulated timestamp is not final)
        string memory j = "deploy";
        vm.serializeUint(j, "chainId", block.chainid);
        vm.serializeAddress(j, "poolManager", address(pm));
        vm.serializeAddress(j, "hook", address(hook));
        vm.serializeAddress(j, "market", address(market));
        vm.serializeAddress(j, "launch", address(launch));
        vm.serializeAddress(j, "usdc", address(usdc));
        vm.serializeAddress(j, "swapRouter", address(swapRouter));
        vm.serializeAddress(j, "lpRouter", address(lpRouter));
        vm.serializeAddress(j, "currency0", Currency.unwrap(key.currency0));
        vm.serializeAddress(j, "currency1", Currency.unwrap(key.currency1));
        vm.serializeBool(j, "launchIsCurrency0", launchIs0);
        vm.serializeUint(j, "dayLength", dayLen);
        vm.serializeAddress(j, "team", me);
        string memory out = vm.serializeBytes32(j, "poolId", PoolId.unwrap(key.toId()));
        vm.writeJson(out, outPath);
        console2.log("hook", address(hook));
        console2.log("market", address(market));
    }
}
