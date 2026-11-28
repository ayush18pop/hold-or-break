// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {BandMath} from "../src/BandMath.sol";

contract BandMathHarness {
    function halfWidth(uint256 f) external pure returns (int24) {
        return BandMath.halfWidthTicks(f);
    }

    function il(int24 t) external pure returns (int256) {
        return BandMath.impermanentLoss(t);
    }

    function yield(uint256 a, uint256 b, uint160 s) external pure returns (uint256) {
        return BandMath.feeYield(a, b, s);
    }
}

contract BandMathTest is Test {
    BandMathHarness h = new BandMathHarness();
    uint160 constant SQRT_1 = 2 ** 96;

    /// Python (backtest/rounds_v6.py band()): f=2% -> 0.6681x..1.4969x = tick 4033; f=0.5% -> 1.2219x = tick 2004;
    /// f=20% -> 4.0x = tick 13863; f=3.87% -> tick 5656.
    function test_halfWidthMatchesPython() public view {
        assertApproxEqAbs(h.halfWidth(0.02e18), 4033, 1);
        assertApproxEqAbs(h.halfWidth(0.005e18), 2004, 1);
        assertApproxEqAbs(h.halfWidth(0.2e18), 13863, 1);
        assertApproxEqAbs(h.halfWidth(0.0387e18), 5656, 1);
    }

    /// At the band edge the LP's loss against holding equals the fee yield: IL(edge) + f = 0.
    function testFuzz_edgeIsBreakEven(uint256 f) public view {
        f = bound(f, 0.005e18, 0.2e18);
        int24 w = h.halfWidth(f);
        int256 ilUp = h.il(w);
        int256 ilDown = h.il(-w);
        // tick rounding moves the edge by < 1 tick (0.01% of price), so allow 0.01% of slack
        assertApproxEqAbs(ilUp + int256(f), 0, 1e14);
        assertApproxEqAbs(ilDown + int256(f), 0, 1e14);
        assertLe(ilUp + int256(f), 1e14); // inside the band the LP is not behind
    }

    function test_feeYieldAtPriceOne() public view {
        // at price 1, fees of 2% of liquidity in each token = 2% yield on a position worth 2L
        uint256 g = (0.02e18 * (uint256(2) ** 128)) / 1e18;
        assertApproxEqRel(h.yield(g, g, SQRT_1), 0.02e18, 1e12);
        // fees only in token1: half the yield
        assertApproxEqRel(h.yield(0, g, SQRT_1), 0.01e18, 1e12);
    }

    function test_feeYieldAtPriceFour() public view {
        // price 4 (sqrt 2): fees per L of g0 in token0 are worth 4*g0 in token1; position worth 2*L*2 = 4L
        uint256 g = (0.01e18 * (uint256(2) ** 128)) / 1e18;
        assertApproxEqRel(h.yield(g, 0, 2 * SQRT_1), 0.01e18, 1e12); // 4*0.01 / 4
    }
}
