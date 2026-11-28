// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Base} from "./Base.sol";
import {HoldOrBreakHook} from "../src/HoldOrBreakHook.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";

contract HoldOrBreakHookTest is Base {
    using StateLibrary for IPoolManager;

    function setUp() public virtual {
        setUpPool();
    }

    function test_day0Band() public view {
        HoldOrBreakHook.Day memory d0 = hook.getDay(pid, 0);
        assertTrue(d0.opened);
        assertEq(d0.openTick, 0);
        assertApproxEqAbs(d0.halfWidth, 4033, 1); // 2%: 0.668x..1.497x
        (int24 lo, int24 hi) = hook.band(pid, 0);
        assertEq(lo, -d0.halfWidth);
        assertEq(hi, d0.halfWidth);
        assertTrue(hook.isInside(pid));
    }

    /// 18:00-20:00 at tick 0, 20:00-22:00 at 2000, 22:00-24:00 at -1000 -> average (0 + 4000 - 2000) / 6 = 333.
    function test_averageOverFinalSixHours() public {
        vm.warp(at(0, 1000));
        moveTo(3000); // earlier in the day: must not count
        vm.warp(at(0, 1200));
        moveTo(0);
        vm.warp(at(0, 2000));
        moveTo(2000);
        vm.warp(at(0, 2200));
        moveTo(-1000);
        vm.warp(at(1, 100));
        hook.checkpoint(key);
        (bool broke, int24 avg) = hook.result(pid, 0);
        assertApproxEqAbs(avg, 333, 1);
        assertFalse(broke);
    }

    function test_breaksWhenAverageOutsideBand() public {
        vm.warp(at(0, 1700));
        moveTo(6000); // above the 2% band (4033) for the whole final 6h
        vm.warp(at(1, 0));
        hook.checkpoint(key);
        (bool broke, int24 avg) = hook.result(pid, 0);
        assertTrue(broke);
        assertApproxEqAbs(avg, 6000, 1);
    }

    /// A spike that comes back: one hour way outside, five inside -> the average decides, so it holds.
    function test_spikeDoesNotDecide() public {
        vm.warp(at(0, 1900));
        moveTo(20000);
        vm.warp(at(0, 2000));
        moveTo(0);
        vm.warp(at(1, 0));
        hook.checkpoint(key);
        (bool broke, int24 avg) = hook.result(pid, 0);
        assertApproxEqAbs(avg, 3333, 1);
        assertFalse(broke);
    }

    function test_quietDayUsesFloor() public {
        vm.warp(at(1, 100));
        hook.checkpoint(key);
        HoldOrBreakHook.Day memory d1 = hook.getDay(pid, 1);
        assertEq(d1.feeYield, hook.FLOOR_FEE());
        assertApproxEqAbs(d1.halfWidth, 2004, 1);
    }

    /// Day 1's band comes from day 0's fees: 8 round trips of 5e20 each way on 1e21 liquidity at price ~1
    /// pay 0.3% fees, roughly 0.003 * volume / (2 * L) = 1.2% of yield (above the 0.5% floor).
    function test_bandFromYesterdaysFees() public {
        vm.warp(at(0, 200));
        uint256 vol;
        for (uint256 i = 0; i < 8; i++) {
            swapIn(true, 5e20);
            swapIn(false, 5e20);
            vol += 1e21;
        }
        moveTo(0);
        vm.warp(at(1, 0) + 1);
        hook.checkpoint(key);
        HoldOrBreakHook.Day memory d1 = hook.getDay(pid, 1);
        uint256 expected = (vol * 3000 / 1e6) * 1e18 / (2 * uint256(LIQ));
        assertApproxEqRel(d1.feeYield, expected, 0.05e18);
        assertGt(d1.halfWidth, 2004); // wider than the floor
    }

    /// No swaps for days: one checkpoint records every boundary at the right moment.
    function test_lazyCheckpointAcrossDays() public {
        vm.warp(at(0, 600));
        moveTo(1500);
        vm.warp(at(3, 1200));
        hook.checkpoint(key);
        for (uint8 d = 0; d < 3; d++) {
            (bool broke, int24 avg) = hook.result(pid, d);
            assertEq(avg, 1500);
            assertFalse(broke);
            assertEq(hook.getDay(pid, d + 1).openTick, 1500);
        }
        assertEq(hook.currentDay(pid), 3);
        vm.expectRevert(HoldOrBreakHook.DayNotOver.selector);
        hook.result(pid, 3);
    }

    function test_weekEnds() public {
        vm.warp(at(0, 0) + 7 * uint256(DAY) + 1);
        hook.checkpoint(key);
        assertEq(hook.currentDay(pid), 7);
        hook.result(pid, 6);
        assertFalse(hook.isInside(pid));
    }

    function test_onlyPoolManager() public {
        vm.expectRevert(HoldOrBreakHook.NotPoolManager.selector);
        hook.beforeSwap(address(this), key, IPoolManager.SwapParams(true, 1, 0), "");
    }
}
