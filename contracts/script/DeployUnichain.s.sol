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

/// Unichain Sepolia (1301), or a local anvil fork of it (FORK=true, any chain id): Uniswap's own v4 PoolManager; our faucet
/// USDC, the test routers (built from the pinned v4-core so they match the ABIs the page reads), the hook at a CREATE2-mined
/// address and the market. Then three launches, one per real launch week in design/launch-paths.json (pump: PANGEA,
/// close: AXIS, calm: vAPI): each its own faucet token and pool at $0.01 with $400k full range, registered on the market
/// with the team's $5k/day Hold sponsorship. Each week starts when its pool is initialised, i.e. at this deploy.
/// The top-level launch/poolId/currency fields are the first launch (pump), as before; `launches` has all three.
/// Usage: script/deploy-unichain.sh (dry run on a fork) or --broadcast; backend/fork.sh for a local fork.
/// Env: PRIVATE_KEY, DAY_SECONDS (default 600: a week in 70 min), POOL_MANAGER (default Uniswap's), OUT (json path), FORK.
contract DeployUnichain is Script {
    using PoolIdLibrary for PoolKey;

    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    // Uniswap v4 PoolManager on Unichain Sepolia (docs.uniswap.org/contracts/v4/deployments)
    address constant UNI_POOL_MANAGER = 0x00B036B58a818B1BC34d502D3fE730Db729e62AC;
    uint256 constant TEAM_DAY = 5_000e6;
    uint256 constant BREAK_CAP = 10_000e6;
    uint128 constant LIQ = 2e18; // $200k a side at $0.01
    uint256 constant USDC_CAP = 1_000e6; // faucet: $1,000 per mint
    uint256 constant LAUNCH_CAP = 100_000e18; // faucet: 100k tokens ($1,000 at launch) per mint

    struct Core {
        IPoolManager pm;
        FaucetToken usdc;
        PoolSwapTest swapRouter;
        PoolModifyLiquidityTest lpRouter;
        HoldOrBreakHook hook;
        HoldOrBreakMarket market;
        address me;
    }

    struct Launch {
        FaucetToken token;
        PoolKey key;
        bool launchIs0;
    }

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        uint32 dayLen = uint32(vm.envOr("DAY_SECONDS", uint256(600)));
        string memory outPath = vm.envOr("OUT", string("./deployments/unichain-sepolia.json"));
        require(block.chainid == 1301 || vm.envOr("FORK", false), "not Unichain Sepolia");
        Core memory c;
        c.pm = IPoolManager(vm.envOr("POOL_MANAGER", UNI_POOL_MANAGER));
        require(address(c.pm).code.length > 0, "no PoolManager code");
        require(CREATE2_DEPLOYER.code.length > 0, "no CREATE2 deployer");
        c.me = vm.addr(pk);

        // mine the hook address before broadcasting (pure computation)
        uint160 flags = uint160(Hooks.AFTER_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG);
        bytes memory args = abi.encode(address(c.pm), dayLen);
        (address want, bytes32 salt) = HookMiner.find(CREATE2_DEPLOYER, flags, type(HoldOrBreakHook).creationCode, args);

        vm.startBroadcast(pk);
        c.usdc = new FaucetToken("USD Coin (test)", "USDC", 6, USDC_CAP);
        c.swapRouter = new PoolSwapTest(c.pm);
        c.lpRouter = new PoolModifyLiquidityTest(c.pm);
        // deploy through the standard CREATE2 deployer explicitly (calldata = salt ++ initcode), so the address is the mined one
        (bool ok,) = CREATE2_DEPLOYER.call(abi.encodePacked(salt, type(HoldOrBreakHook).creationCode, args));
        require(ok && want.code.length > 0, "hook deploy");
        c.hook = HoldOrBreakHook(want);
        c.market = new HoldOrBreakMarket(c.pm, c.hook, IERC20(address(c.usdc)), BREAK_CAP);

        // USDC for liquidity, the sponsorships, the keeper's price moves and the bots
        c.usdc.mint(c.me, 1e30);
        c.usdc.approve(address(c.lpRouter), type(uint256).max);
        c.usdc.approve(address(c.swapRouter), type(uint256).max);
        c.usdc.approve(address(c.market), type(uint256).max);

        // the clocks start here: the three launches go last, back to back
        Launch memory a = _launch(c, "Pangea", "PANGEA");
        Launch memory b = _launch(c, "Axis", "AXIS");
        Launch memory v = _launch(c, "vAPI", "vAPI");
        vm.stopBroadcast();

        // start and block are filled in from the chain by the shell wrapper (a script's simulated timestamp is not final)
        string memory launches = "launches";
        vm.serializeString(launches, "pump", _launchJson("pump", a));
        vm.serializeString(launches, "close", _launchJson("close", b));
        launches = vm.serializeString(launches, "calm", _launchJson("calm", v));

        string memory j = "deploy";
        vm.serializeUint(j, "chainId", block.chainid);
        vm.serializeAddress(j, "poolManager", address(c.pm));
        vm.serializeAddress(j, "hook", address(c.hook));
        vm.serializeAddress(j, "market", address(c.market));
        vm.serializeAddress(j, "launch", address(a.token));
        vm.serializeAddress(j, "usdc", address(c.usdc));
        vm.serializeAddress(j, "swapRouter", address(c.swapRouter));
        vm.serializeAddress(j, "lpRouter", address(c.lpRouter));
        vm.serializeAddress(j, "currency0", Currency.unwrap(a.key.currency0));
        vm.serializeAddress(j, "currency1", Currency.unwrap(a.key.currency1));
        vm.serializeBool(j, "launchIsCurrency0", a.launchIs0);
        vm.serializeUint(j, "dayLength", dayLen);
        vm.serializeAddress(j, "team", c.me);
        vm.serializeString(j, "launches", launches);
        string memory out = vm.serializeBytes32(j, "poolId", PoolId.unwrap(a.key.toId()));
        vm.writeJson(out, outPath);
        console2.log("hook", address(c.hook));
        console2.log("market", address(c.market));
    }

    /// A launch token, its pool at $0.01 with full-range liquidity, registered on the market and sponsored. Starts its week.
    function _launch(Core memory c, string memory name, string memory symbol) internal returns (Launch memory l) {
        l.token = new FaucetToken(name, symbol, 18, LAUNCH_CAP);
        l.launchIs0 = address(l.token) < address(c.usdc);
        uint160 sqrtPriceX96 = l.launchIs0 ? uint160((uint256(1) << 96) / 1e7) : uint160((uint256(1) << 96) * 1e7);
        l.key = PoolKey({
            currency0: Currency.wrap(l.launchIs0 ? address(l.token) : address(c.usdc)),
            currency1: Currency.wrap(l.launchIs0 ? address(c.usdc) : address(l.token)),
            fee: 3000,
            tickSpacing: 60,
            hooks: IHooks(address(c.hook))
        });
        l.token.mint(c.me, 1e36);
        l.token.approve(address(c.lpRouter), type(uint256).max);
        l.token.approve(address(c.swapRouter), type(uint256).max);
        c.pm.initialize(l.key, sqrtPriceX96);
        c.lpRouter.modifyLiquidity(
            l.key,
            IPoolManager.ModifyLiquidityParams({
                tickLower: TickMath.minUsableTick(60),
                tickUpper: TickMath.maxUsableTick(60),
                liquidityDelta: int256(uint256(LIQ)),
                salt: 0
            }),
            ""
        );
        c.market.register(l.key);
        c.market.sponsor(l.key.toId(), TEAM_DAY);
    }

    function _launchJson(string memory which, Launch memory l) internal returns (string memory) {
        vm.serializeString(which, "ticker", l.token.symbol());
        vm.serializeAddress(which, "launch", address(l.token));
        vm.serializeAddress(which, "currency0", Currency.unwrap(l.key.currency0));
        vm.serializeAddress(which, "currency1", Currency.unwrap(l.key.currency1));
        vm.serializeBool(which, "launchIsCurrency0", l.launchIs0);
        return vm.serializeBytes32(which, "poolId", PoolId.unwrap(l.key.toId()));
    }
}
