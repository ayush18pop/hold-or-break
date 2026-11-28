// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {BeforeSwapDelta, BeforeSwapDeltaLibrary} from "@uniswap/v4-core/src/types/BeforeSwapDelta.sol";
import {BandMath} from "./BandMath.sol";

/// @title HoldOrBreakHook
/// @notice Runs a launch week of 7 daily rounds on a v4 pool.
///         - The clock starts when the pool is initialised. Each day is `dayLength` seconds.
///         - Every day opens with a band [openTick - halfWidth, openTick + halfWidth]: how far the price can move before a
///           full-range LP falls behind holding, from the pool's own fee yield on the day before (day 0 uses 2%).
///         - The pool's time-weighted average tick over the last quarter of the day (18:00-24:00) decides the day.
///         The tick only changes on swaps, so a checkpoint before every swap keeps the time-weighted sum exact.
contract HoldOrBreakHook is IHooks {
    using PoolIdLibrary for PoolKey;
    using StateLibrary for IPoolManager;

    error NotPoolManager();
    error HookNotImplemented();
    error AlreadyStarted();
    error NotStarted();
    error DayNotOpen();
    error DayNotOver();

    event DayOpened(PoolId indexed id, uint8 indexed day, int24 openTick, int24 halfWidth, uint256 feeYield);

    uint8 public constant DAYS = 7;
    uint8 internal constant LAST_BOUNDARY = 3 * DAYS - 1; // boundaries: close(0), end(0), open(1), close(1), ... end(6)
    uint256 public constant DAY0_FEE = 0.02e18; // rules v6: day 1 (index 0) uses 2%
    uint256 public constant FLOOR_FEE = 0.005e18; // floor 0.5% (about +-22%)
    uint256 public constant CAP_FEE = 0.2e18; // cap 20%, as in the backtest

    IPoolManager public immutable poolManager;
    uint32 public immutable dayLength; // seconds; 1 days live, minutes in the demo
    uint32 public immutable closeOffset; // 75% of the day: bets close, the averaging window starts
    uint32 public immutable window; // the last 25% of the day

    struct Clock {
        uint64 start; // pool initialised
        uint64 tLast; // last checkpoint
        int64 cum; // sum of tick * seconds since start
        uint8 next; // next boundary index to record (1..LAST_BOUNDARY, then done)
        uint64 blockNumber; // the block of the first checkpoint in it
        int24 blockTick; // the tick at the start of that block, before any swap in it
    }

    struct Day {
        bool opened;
        bool hasClose;
        bool hasEnd;
        int24 openTick;
        int24 halfWidth;
        uint160 openSqrtPriceX96;
        int64 cumClose;
        int64 cumEnd;
        uint256 feeGrowth0X128; // fee growth at the open
        uint256 feeGrowth1X128;
        uint256 feeYield; // the yield the band was built from (1e18)
    }

    mapping(PoolId => Clock) public clocks;
    mapping(PoolId => mapping(uint8 => Day)) internal dayData;

    constructor(IPoolManager _poolManager, uint32 _dayLength) {
        poolManager = _poolManager;
        dayLength = _dayLength;
        closeOffset = (_dayLength * 3) / 4;
        window = _dayLength - closeOffset;
        Hooks.validateHookPermissions(
            IHooks(address(this)),
            Hooks.Permissions({
                beforeInitialize: false,
                afterInitialize: true,
                beforeAddLiquidity: false,
                afterAddLiquidity: false,
                beforeRemoveLiquidity: false,
                afterRemoveLiquidity: false,
                beforeSwap: true,
                afterSwap: false,
                beforeDonate: false,
                afterDonate: false,
                beforeSwapReturnDelta: false,
                afterSwapReturnDelta: false,
                afterAddLiquidityReturnDelta: false,
                afterRemoveLiquidityReturnDelta: false
            })
        );
    }

    modifier onlyPoolManager() {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
        _;
    }

    // ---------------------------------------------------------------- hook callbacks

    function afterInitialize(address, PoolKey calldata key, uint160 sqrtPriceX96, int24 tick)
        external
        onlyPoolManager
        returns (bytes4)
    {
        PoolId id = key.toId();
        if (clocks[id].start != 0) revert AlreadyStarted();
        uint64 nowT = uint64(block.timestamp);
        clocks[id] = Clock({start: nowT, tLast: nowT, cum: 0, next: 1, blockNumber: uint64(block.number), blockTick: tick});
        Day storage d0 = dayData[id][0];
        d0.opened = true;
        d0.openTick = tick;
        d0.openSqrtPriceX96 = sqrtPriceX96;
        d0.feeYield = DAY0_FEE;
        d0.halfWidth = BandMath.halfWidthTicks(DAY0_FEE);
        emit DayOpened(id, 0, tick, d0.halfWidth, DAY0_FEE);
        return IHooks.afterInitialize.selector;
    }

    function beforeSwap(address, PoolKey calldata key, IPoolManager.SwapParams calldata, bytes calldata)
        external
        onlyPoolManager
        returns (bytes4, BeforeSwapDelta, uint24)
    {
        _checkpoint(key.toId());
        return (IHooks.beforeSwap.selector, BeforeSwapDeltaLibrary.ZERO_DELTA, 0);
    }

    /// @notice Record boundaries and the time-weighted sum up to now without a swap. Anyone can call it.
    function checkpoint(PoolKey calldata key) external {
        _checkpoint(key.toId());
    }

    function checkpointId(PoolId id) external {
        _checkpoint(id);
    }

    // ---------------------------------------------------------------- core

    function _checkpoint(PoolId id) internal {
        Clock storage c = clocks[id];
        if (c.start == 0) revert NotStarted();
        uint64 nowT = uint64(block.timestamp);
        // the tick that has held since the last checkpoint: it only changes on swaps, and we checkpoint before each one
        (uint160 sqrtPriceX96, int24 tick,,) = poolManager.getSlot0(id);
        if (c.blockNumber != block.number) (c.blockNumber, c.blockTick) = (uint64(block.number), tick);
        while (c.next <= LAST_BOUNDARY) {
            uint64 b = _boundaryTime(c.start, c.next);
            if (b > nowT) break;
            int64 cumB = c.cum + int64(tick) * int64(b - c.tLast);
            uint8 d = c.next / 3;
            uint8 kind = c.next % 3; // 0 open, 1 close, 2 end
            if (kind == 0) _openDay(id, d, tick, sqrtPriceX96);
            else if (kind == 1) (dayData[id][d].cumClose, dayData[id][d].hasClose) = (cumB, true);
            else (dayData[id][d].cumEnd, dayData[id][d].hasEnd) = (cumB, true);
            c.next++;
        }
        c.cum += int64(tick) * int64(nowT - c.tLast);
        c.tLast = nowT;
    }

    function _openDay(PoolId id, uint8 d, int24 tick, uint160 sqrtPriceX96) internal {
        (uint256 fg0, uint256 fg1) = poolManager.getFeeGrowthGlobals(id);
        Day storage prev = dayData[id][d - 1];
        uint256 f;
        unchecked {
            // fee growth counters may wrap, like in the core
            f = BandMath.feeYield(fg0 - prev.feeGrowth0X128, fg1 - prev.feeGrowth1X128, sqrtPriceX96);
        }
        if (f < FLOOR_FEE) f = FLOOR_FEE;
        if (f > CAP_FEE) f = CAP_FEE;
        Day storage day = dayData[id][d];
        day.opened = true;
        day.openTick = tick;
        day.openSqrtPriceX96 = sqrtPriceX96;
        day.feeGrowth0X128 = fg0;
        day.feeGrowth1X128 = fg1;
        day.feeYield = f;
        day.halfWidth = BandMath.halfWidthTicks(f);
        emit DayOpened(id, d, tick, day.halfWidth, f);
    }

    function _boundaryTime(uint64 start, uint8 k) internal view returns (uint64) {
        uint64 d = k / 3;
        uint8 kind = k % 3;
        uint64 base = start + d * dayLength;
        return kind == 0 ? base : kind == 1 ? base + closeOffset : base + dayLength;
    }

    // ---------------------------------------------------------------- views

    /// @notice The day the pool is in now: 0..6, or 7 once the week is over.
    function currentDay(PoolId id) public view returns (uint8) {
        Clock memory c = clocks[id];
        if (c.start == 0) revert NotStarted();
        uint256 d = (block.timestamp - c.start) / dayLength;
        return d >= DAYS ? DAYS : uint8(d);
    }

    function openTime(PoolId id, uint8 d) public view returns (uint64) {
        return clocks[id].start + uint64(d) * dayLength;
    }

    function closeTime(PoolId id, uint8 d) public view returns (uint64) {
        return openTime(id, d) + closeOffset;
    }

    function endTime(PoolId id, uint8 d) public view returns (uint64) {
        return openTime(id, d) + dayLength;
    }

    /// @notice The pool's spot price and tick (for the page and scripts).
    function spot(PoolId id) external view returns (uint160 sqrtPriceX96, int24 tick) {
        (sqrtPriceX96, tick,,) = poolManager.getSlot0(id);
    }

    function getDay(PoolId id, uint8 d) external view returns (Day memory) {
        return dayData[id][d];
    }

    /// @notice Today's band in ticks. The day must have been opened by a checkpoint (any swap or bet does it).
    function band(PoolId id, uint8 d) public view returns (int24 lower, int24 upper) {
        Day storage day = dayData[id][d];
        if (!day.opened) revert DayNotOpen();
        return (day.openTick - day.halfWidth, day.openTick + day.halfWidth);
    }

    /// @notice Whether the price is inside the current day's band (bets are paused outside it).
    /// @dev Uses the tick at the start of this block, before any swap in it, so nobody can swap the price back inside,
    ///      bet Break, and swap out again in one block. Call checkpoint first (the market does) so this block is recorded.
    function isInside(PoolId id) external view returns (bool) {
        uint8 d = currentDay(id);
        if (d >= DAYS) return false;
        (int24 lower, int24 upper) = band(id, d);
        Clock memory c = clocks[id];
        int24 tick;
        if (c.blockNumber == block.number) tick = c.blockTick;
        else (, tick,,) = poolManager.getSlot0(id); // no swap yet this block: spot is the block-start price
        return tick >= lower && tick <= upper;
    }

    /// @notice The day's result once its end has been recorded: the average tick over 18:00-24:00 and whether it broke.
    function result(PoolId id, uint8 d) external view returns (bool broke, int24 avgTick) {
        Day storage day = dayData[id][d];
        if (!day.hasEnd) revert DayNotOver();
        avgTick = int24((day.cumEnd - day.cumClose) / int64(uint64(window)));
        broke = avgTick < day.openTick - day.halfWidth || avgTick > day.openTick + day.halfWidth;
    }

    // ---------------------------------------------------------------- unused callbacks

    function beforeInitialize(address, PoolKey calldata, uint160) external pure returns (bytes4) {
        revert HookNotImplemented();
    }

    function beforeAddLiquidity(address, PoolKey calldata, IPoolManager.ModifyLiquidityParams calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }

    function afterAddLiquidity(
        address,
        PoolKey calldata,
        IPoolManager.ModifyLiquidityParams calldata,
        BalanceDelta,
        BalanceDelta,
        bytes calldata
    ) external pure returns (bytes4, BalanceDelta) {
        revert HookNotImplemented();
    }

    function beforeRemoveLiquidity(address, PoolKey calldata, IPoolManager.ModifyLiquidityParams calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotImplemented();
    }

    function afterRemoveLiquidity(
        address,
        PoolKey calldata,
        IPoolManager.ModifyLiquidityParams calldata,
        BalanceDelta,
        BalanceDelta,
        bytes calldata
    ) external pure returns (bytes4, BalanceDelta) {
        revert HookNotImplemented();
    }

    function afterSwap(address, PoolKey calldata, IPoolManager.SwapParams calldata, BalanceDelta, bytes calldata)
        external
        pure
        returns (bytes4, int128)
    {
        revert HookNotImplemented();
    }

    function beforeDonate(address, PoolKey calldata, uint256, uint256, bytes calldata) external pure returns (bytes4) {
        revert HookNotImplemented();
    }

    function afterDonate(address, PoolKey calldata, uint256, uint256, bytes calldata) external pure returns (bytes4) {
        revert HookNotImplemented();
    }
}
