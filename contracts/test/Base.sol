// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {Deployers} from "@uniswap/v4-core/test/utils/Deployers.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {HoldOrBreakHook} from "../src/HoldOrBreakHook.sol";

/// A real PoolManager, a launch pool (token / USDC, 0.3%) with the hook at a mined address and full-range liquidity.
abstract contract Base is Test, Deployers {
    using PoolIdLibrary for *;
    using StateLibrary for IPoolManager;

    uint32 DAY = 1 days; // a state var so the short-day suites can set 600 s before setUpPool
    HoldOrBreakHook hook;
    PoolId pid;
    uint128 constant LIQ = 1e21;

    function setUpPool() internal {
        deployFreshManagerAndRouters();
        deployMintAndApprove2Currencies();
        address flags = address(uint160(Hooks.AFTER_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG) ^ (0x4444 << 144));
        deployCodeTo("HoldOrBreakHook.sol:HoldOrBreakHook", abi.encode(manager, DAY), flags);
        hook = HoldOrBreakHook(flags);
        (key, pid) = initPool(currency0, currency1, IHooks(flags), 3000, SQRT_PRICE_1_1);
        modifyLiquidityRouter.modifyLiquidity(
            key,
            IPoolManager.ModifyLiquidityParams({
                tickLower: TickMath.minUsableTick(60),
                tickUpper: TickMath.maxUsableTick(60),
                liquidityDelta: int256(uint256(LIQ)),
                salt: 0
            }),
            ZERO_BYTES
        );
    }

    function tickNow() internal view returns (int24 t) {
        (, t,,) = manager.getSlot0(pid);
    }

    /// Swap the pool to a target tick (exact input, stopped by the price limit).
    function moveTo(int24 target) internal {
        int24 cur = tickNow();
        if (target == cur) return;
        bool zeroForOne = target < cur;
        swapRouter.swap(
            key,
            IPoolManager.SwapParams({
                zeroForOne: zeroForOne,
                amountSpecified: -1e30,
                sqrtPriceLimitX96: TickMath.getSqrtPriceAtTick(target)
            }),
            PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false}),
            ZERO_BYTES
        );
    }

    function swapIn(bool zeroForOne, int256 amountIn) internal {
        swapRouter.swap(
            key,
            IPoolManager.SwapParams({
                zeroForOne: zeroForOne,
                amountSpecified: -amountIn,
                sqrtPriceLimitX96: zeroForOne ? MIN_PRICE_LIMIT : MAX_PRICE_LIMIT
            }),
            PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false}),
            ZERO_BYTES
        );
    }

    function at(uint8 d, uint256 hourX100) internal view returns (uint256) {
        return hook.openTime(pid, d) + (uint256(DAY) * hourX100) / 2400;
    }
}
