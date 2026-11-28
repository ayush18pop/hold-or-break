// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Base} from "./Base.sol";
import {HoldOrBreakMarket} from "../src/HoldOrBreakMarket.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {MockERC20} from "solmate/src/test/utils/mocks/MockERC20.sol";

contract HoldOrBreakMarketTest is Base {
    using StateLibrary for IPoolManager;

    HoldOrBreakMarket market;
    MockERC20 usdc; // currency1 plays USDC
    address team = makeAddr("team");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address carol = makeAddr("carol");
    uint256 constant CAP = 10_000e18;
    uint256 constant TEAM_DAY = 5_000e18;

    HoldOrBreakMarket.Side constant HOLD = HoldOrBreakMarket.Side.Hold;
    HoldOrBreakMarket.Side constant BREAK = HoldOrBreakMarket.Side.Break;

    function setUp() public virtual {
        setUpPool();
        usdc = MockERC20(Currency.unwrap(currency1));
        market = new HoldOrBreakMarket(manager, hook, IERC20(address(usdc)), CAP);
        market.register(key);
        address[4] memory who = [team, alice, bob, carol];
        for (uint256 i = 0; i < who.length; i++) {
            usdc.mint(who[i], 1_000_000e18);
            vm.prank(who[i]);
            usdc.approve(address(market), type(uint256).max);
        }
        vm.prank(team);
        market.sponsor(pid, TEAM_DAY);
    }

    function betAs(address who, HoldOrBreakMarket.Side side, uint256 amt) internal {
        vm.prank(who);
        market.bet(pid, side, amt);
    }

    function claimAs(address who, uint8 d) internal returns (uint256) {
        vm.prank(who);
        return market.claim(pid, d);
    }

    function test_sponsorStakesHoldEachDay() public {
        (uint256 hold,) = market.stakeOf(pid, 0, team);
        assertEq(hold, TEAM_DAY);
        (,, uint256 bal,) = market.sponsors(pid, team);
        assertEq(bal, 6 * TEAM_DAY);
        vm.warp(at(1, 100));
        betAs(alice, BREAK, 10e18); // first touch of day 1 places the team's Hold
        (hold,) = market.stakeOf(pid, 1, team);
        assertEq(hold, TEAM_DAY);
    }

    /// Calm day: Hold wins. Winners get stake + 70% of the Break pot pro rata; LPs get 30% through donate().
    function test_holdDayPaysWinnersAndLPs() public {
        vm.warp(at(0, 300));
        betAs(alice, BREAK, 100e18);
        betAs(bob, HOLD, 50e18);
        vm.warp(at(1, 0));
        (uint256 fgBefore0, uint256 fgBefore1) = manager.getFeeGrowthGlobals(pid);
        market.settle(pid, 0);
        (,,, uint256 toLPs,, bool settled, bool broke) = market.rounds(pid, 0);
        assertTrue(settled);
        assertFalse(broke);
        assertEq(toLPs, 30e18);
        // the donation lands in the pool as fees for in-range LPs
        (uint256 fgAfter0, uint256 fgAfter1) = manager.getFeeGrowthGlobals(pid);
        assertEq(fgAfter0, fgBefore0);
        assertApproxEqRel(fgAfter1 - fgBefore1, (30e18 * (uint256(2) ** 128)) / LIQ, 1e9);
        uint256 winPot = TEAM_DAY + 50e18;
        assertEq(claimAs(bob, 0), 50e18 + (50e18 * 70e18) / winPot);
        assertEq(claimAs(team, 0), TEAM_DAY + (TEAM_DAY * 70e18) / winPot);
        assertEq(claimAs(alice, 0), 0);
    }

    /// Wild day: the price leaves the band and stays out for the final 6 hours. Break wins 70% of the Hold pot.
    function test_breakDayPaysBreak() public {
        vm.warp(at(0, 300));
        betAs(alice, BREAK, 100e18);
        betAs(carol, BREAK, 300e18);
        betAs(bob, HOLD, 1000e18);
        vm.warp(at(0, 1000));
        moveTo(8000); // well past +4033
        vm.warp(at(1, 0));
        market.settle(pid, 0);
        (,,, uint256 toLPs,,, bool broke) = market.rounds(pid, 0);
        assertTrue(broke);
        uint256 holdPot = TEAM_DAY + 1000e18;
        assertEq(toLPs, (holdPot * 3000) / 10_000);
        uint256 toWinners = holdPot - toLPs;
        assertEq(claimAs(alice, 0), 100e18 + (100e18 * toWinners) / 400e18);
        assertEq(claimAs(carol, 0), 300e18 + (300e18 * toWinners) / 400e18);
        assertEq(claimAs(bob, 0), 0);
    }

    function test_pausedOutsideBand() public {
        vm.warp(at(0, 100));
        vm.roll(1000);
        moveTo(5000);
        vm.roll(1001); // the next block starts outside the band
        vm.prank(alice);
        vm.expectRevert(HoldOrBreakMarket.Paused.selector);
        market.bet(pid, BREAK, 10e18);
        moveTo(100);
        vm.roll(1002);
        betAs(alice, BREAK, 10e18); // back inside: open again
    }

    /// The attack: price is outside (Break wins ~90%), swap it back inside, bet Break, swap out, all in one block.
    function test_sameBlockPushCannotOpenBets() public {
        // explicit block numbers: under via_ir, block.number is cached within a test function
        vm.warp(at(0, 100));
        vm.roll(1000);
        moveTo(6000); // outside the band
        vm.warp(at(0, 200));
        vm.roll(1001);
        hook.checkpoint(key); // the block starts outside
        moveTo(0); // pushed back inside in the same block
        vm.prank(alice);
        vm.expectRevert(HoldOrBreakMarket.Paused.selector);
        market.bet(pid, BREAK, 1000e18);
        vm.roll(1002); // next block: it really is inside now, so bets open
        betAs(alice, BREAK, 1000e18);
    }

    function test_secondSponsorCannotBlockTeam() public {
        address griefer = makeAddr("griefer");
        usdc.mint(griefer, 1e18);
        vm.startPrank(griefer);
        usdc.approve(address(market), type(uint256).max);
        market.sponsor(pid, 1);
        vm.stopPrank();
        assertEq(market.sponsorsOf(pid).length, 2);
        (uint256 hold,) = market.stakeOf(pid, 0, team);
        assertEq(hold, TEAM_DAY); // the team's stake is unaffected
    }

    function test_betsCloseAt18() public {
        vm.warp(at(0, 1800));
        vm.prank(alice);
        vm.expectRevert(HoldOrBreakMarket.BetsClosed.selector);
        market.bet(pid, HOLD, 10e18);
    }

    function test_breakCap() public {
        vm.warp(at(0, 100));
        betAs(alice, BREAK, CAP - 1e18);
        vm.prank(bob);
        vm.expectRevert(HoldOrBreakMarket.OverBreakCap.selector);
        market.bet(pid, BREAK, 2e18);
        betAs(bob, HOLD, 50_000e18); // Hold is not capped
    }

    /// Break wins with nobody on Break: the Hold side gets 70% back, LPs still get 30%.
    function test_noWinnersRefunds70() public {
        vm.warp(at(0, 1000));
        moveTo(-9000);
        vm.warp(at(1, 0));
        market.settle(pid, 0);
        assertEq(claimAs(team, 0), (TEAM_DAY * 7000) / 10_000);
    }

    function test_settleRules() public {
        vm.warp(at(0, 2300));
        vm.expectRevert(HoldOrBreakMarket.DayNotOver.selector);
        market.settle(pid, 0);
        vm.warp(at(1, 0));
        market.settle(pid, 0);
        vm.expectRevert(HoldOrBreakMarket.AlreadySettled.selector);
        market.settle(pid, 0);
        claimAs(team, 0);
        vm.prank(team);
        vm.expectRevert(HoldOrBreakMarket.AlreadyClaimed.selector);
        market.claim(pid, 0);
    }

    /// A full week on a pumping path: every day settles, the money adds up, and the sponsor is fully staked.
    function test_fullWeekConservesMoney() public {
        int24[7] memory path = [int24(500), 9000, 9500, 9300, 16000, 15800, 15000];
        uint256 inBets = 7 * TEAM_DAY;
        for (uint8 d = 0; d < 7; d++) {
            vm.warp(at(d, 200));
            vm.roll(2000 + uint256(d) * 2);
            hook.checkpoint(key);
            if (hook.isInside(pid)) {
                betAs(alice, BREAK, 200e18 + uint256(d) * 10e18);
                betAs(bob, HOLD, 300e18);
                inBets += 500e18 + uint256(d) * 10e18;
            }
            vm.warp(at(d, 1200));
            vm.roll(2001 + uint256(d) * 2);
            moveTo(path[d]);
        }
        vm.warp(at(0, 0) + 7 * uint256(DAY) + 60);
        vm.roll(3000);
        uint256 lpTotal;
        uint256 broken;
        for (uint8 d = 0; d < 7; d++) {
            market.settle(pid, d);
            (,,, uint256 toLPs,,, bool broke) = market.rounds(pid, d);
            lpTotal += toLPs;
            if (broke) broken++;
        }
        uint256 paid = claimAllWeek(alice) + claimAllWeek(bob) + claimAllWeek(team);
        assertApproxEqAbs(paid + lpTotal + market.lpCarry(pid), inBets, 100); // rounding dust only
        assertEq(usdc.balanceOf(address(market)), inBets - paid - lpTotal);
        (,, uint256 bal,) = market.sponsors(pid, team);
        assertEq(bal, 0);
        assertEq(broken, 2); // day 1 (+8500 ticks) and day 4 (+6700) break; the other days move < 1000 ticks
    }

    function claimAllWeek(address who) internal returns (uint256 s) {
        for (uint8 d = 0; d < 7; d++) s += claimAs(who, d);
    }
}
