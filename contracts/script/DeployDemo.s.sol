// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {PoolManager} from "@uniswap/v4-core/src/PoolManager.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {MockERC20} from "solmate/src/test/utils/mocks/MockERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {HookMiner} from "@uniswap/v4-periphery/test/shared/HookMiner.sol";
import {HoldOrBreakHook} from "../src/HoldOrBreakHook.sol";
import {HoldOrBreakMarket} from "../src/HoldOrBreakMarket.sol";

/// Local demo: a v4 PoolManager, a launch token (PANGEA) paired with mock USDC at $0.01, $400k of full-range liquidity,
/// the hook at a mined address, the market, and the team sponsoring $5k of Hold a day.
/// Usage: anvil, then
///   forge script script/DeployDemo.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
/// Env (optional): DEMO_PRIVATE_KEY (default anvil #0; not PRIVATE_KEY, which contracts/.env holds for the testnet), DAY_SECONDS (default 86400).
contract DeployDemo is Script {
    using PoolIdLibrary for PoolKey;

    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    uint256 constant ANVIL0 = 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80;
    uint256 constant TEAM_DAY = 5_000e6; // placeholder: the team's Hold money per day
    uint256 constant BREAK_CAP = 10_000e6; // placeholder: Break stakes per day
    uint128 constant LIQ = 2e18; // $200k a side at $0.01 (see below)

    function run() external {
        uint256 pk = vm.envOr("DEMO_PRIVATE_KEY", ANVIL0);
        uint32 dayLen = uint32(vm.envOr("DAY_SECONDS", uint256(1 days)));
        address me = vm.addr(pk);
        vm.startBroadcast(pk);

        PoolManager pm = new PoolManager(me);
        MockERC20 launch = new MockERC20("Pangea", "PANGEA", 18);
        MockERC20 usdc = new MockERC20("USD Coin (mock)", "USDC", 6);
        PoolSwapTest swapRouter = new PoolSwapTest(IPoolManager(address(pm)));
        PoolModifyLiquidityTest lpRouter = new PoolModifyLiquidityTest(IPoolManager(address(pm)));

        uint160 flags = uint160(Hooks.AFTER_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG);
        bytes memory args = abi.encode(address(pm), dayLen);
        (address want, bytes32 salt) = HookMiner.find(CREATE2_DEPLOYER, flags, type(HoldOrBreakHook).creationCode, args);
        HoldOrBreakHook hook = new HoldOrBreakHook{salt: salt}(IPoolManager(address(pm)), dayLen);
        require(address(hook) == want, "hook address");

        // price $0.01 per PANGEA. Raw price = token1 per token0 in base units.
        bool launchIs0 = address(launch) < address(usdc);
        // PANGEA as token0: 1e6 * 0.01 / 1e18 = 1e-14, sqrt = 1e-7. USDC as token0: 1e14, sqrt = 1e7.
        uint160 sqrtPriceX96 = launchIs0 ? uint160((uint256(1) << 96) / 1e7) : uint160((uint256(1) << 96) * 1e7);
        PoolKey memory key = PoolKey({
            currency0: Currency.wrap(launchIs0 ? address(launch) : address(usdc)),
            currency1: Currency.wrap(launchIs0 ? address(usdc) : address(launch)),
            fee: 3000,
            tickSpacing: 60,
            hooks: IHooks(address(hook))
        });
        pm.initialize(key, sqrtPriceX96);

        // full range: L = 2e18 gives 200,000 USDC (2e11 raw = L * 1e-7) and 20M PANGEA ($200k) either way round
        launch.mint(me, 1e36);
        usdc.mint(me, 1e30);
        launch.approve(address(lpRouter), type(uint256).max);
        usdc.approve(address(lpRouter), type(uint256).max);
        launch.approve(address(swapRouter), type(uint256).max);
        usdc.approve(address(swapRouter), type(uint256).max);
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

        HoldOrBreakMarket market = new HoldOrBreakMarket(IPoolManager(address(pm)), hook, IERC20(address(usdc)), BREAK_CAP);
        market.register(key);
        usdc.approve(address(market), type(uint256).max);
        market.sponsor(key.toId(), TEAM_DAY);
        vm.stopBroadcast();

        string memory j = "deploy";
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
        vm.writeJson(out, "./deployments/local.json");
        console2.log("hook", address(hook));
        console2.log("market", address(market));
    }
}
