// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {HoldOrBreakHookTest} from "./HoldOrBreakHook.t.sol";
import {HoldOrBreakMarketTest} from "./HoldOrBreakMarket.t.sol";
import {FaucetToken} from "../src/FaucetToken.sol";
import {Test} from "forge-std/Test.sol";

/// The whole hook suite again with the testnet demo's 10-minute day: the 18:00-24:00 window must scale with it.
contract HoldOrBreakHookShortDayTest is HoldOrBreakHookTest {
    function setUp() public override {
        DAY = 600;
        super.setUp();
    }

    function test_windowScales() public view {
        assertEq(hook.closeOffset(), 450);
        assertEq(hook.window(), 150);
        assertEq(hook.closeTime(pid, 2), hook.openTime(pid, 2) + 450);
        assertEq(hook.endTime(pid, 2), hook.openTime(pid, 3));
    }
}

/// The whole market suite with the 10-minute day.
contract HoldOrBreakMarketShortDayTest is HoldOrBreakMarketTest {
    function setUp() public override {
        DAY = 600;
        super.setUp();
    }
}

contract FaucetTokenTest is Test {
    FaucetToken usdc;

    function setUp() public {
        usdc = new FaucetToken("USD Coin (test)", "USDC", 6, 1_000e6);
    }

    function test_publicMintIsCapped() public {
        vm.prank(address(0xBEEF));
        usdc.mint(address(0xBEEF), 1_000e6);
        assertEq(usdc.balanceOf(address(0xBEEF)), 1_000e6);
        vm.prank(address(0xBEEF));
        vm.expectRevert(FaucetToken.OverCap.selector);
        usdc.mint(address(0xBEEF), 1_000e6 + 1);
    }

    function test_ownerMintIsUncapped() public {
        usdc.mint(address(this), 1e30);
        assertEq(usdc.balanceOf(address(this)), 1e30);
    }
}
