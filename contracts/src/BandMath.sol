// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {FullMath} from "@uniswap/v4-core/src/libraries/FullMath.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title BandMath
/// @notice The LPs' break-even band. A full-range LP loses IL(r) = 2*sqrt(r)/(1+r) - 1 against holding when the price
///         moves by a ratio r, and earns a fee yield f. It keeps up with holding while IL(r) + f >= 0.
///         With x = sqrt(r) and a = 1 - f the edges are x = (1 +- sqrt(1 - a^2)) / a. The two roots multiply to 1,
///         so the band is symmetric in ticks: [open - halfWidth, open + halfWidth].
library BandMath {
    uint256 internal constant ONE = 1e18;
    uint256 internal constant Q96 = 2 ** 96;
    uint256 internal constant Q128 = 2 ** 128;

    /// @notice Half-width of the band in ticks for a fee yield f (1e18 = 100%).
    function halfWidthTicks(uint256 f) internal pure returns (int24) {
        require(f > 0 && f < ONE, "BandMath: f");
        uint256 a = ONE - f;
        uint256 s = Math.sqrt(ONE * ONE - a * a); // sqrt(1 - a^2), scaled 1e18
        uint256 xHi = FullMath.mulDiv(ONE + s, ONE, a); // upper root of sqrt(r), scaled 1e18
        uint160 sqrtX96 = uint160(FullMath.mulDiv(xHi, Q96, ONE));
        return TickMath.getTickAtSqrtPrice(sqrtX96);
    }

    /// @notice Fee yield (1e18 = 100%) earned by a full-range position between two fee-growth readings.
    /// @dev Fees per unit of liquidity are dfg0, dfg1 (Q128). A full-range position with liquidity L is worth
    ///      2 * L * sqrtP in token1, and earned dfg0 * L * P + dfg1 * L, so f = (dfg0 * sqrtP + dfg1 / sqrtP) / 2.
    function feeYield(uint256 dfg0X128, uint256 dfg1X128, uint160 sqrtPriceX96) internal pure returns (uint256) {
        uint256 v = FullMath.mulDiv(dfg0X128, sqrtPriceX96, Q96) + FullMath.mulDiv(dfg1X128, Q96, sqrtPriceX96);
        return FullMath.mulDiv(v, ONE, 2 * Q128);
    }

    /// @notice IL(r) for r = 1.0001^tick, as a signed 1e18 number (<= 0). Used by tests and views.
    function impermanentLoss(int24 tick) internal pure returns (int256) {
        uint256 x = FullMath.mulDiv(TickMath.getSqrtPriceAtTick(tick), ONE, Q96); // sqrt(r), 1e18
        uint256 r = FullMath.mulDiv(x, x, ONE);
        return int256(FullMath.mulDiv(2 * x, ONE, ONE + r)) - int256(ONE);
    }
}
