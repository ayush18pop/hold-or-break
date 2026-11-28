// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {HoldOrBreakHook} from "./HoldOrBreakHook.sol";

/// @title HoldOrBreakMarket
/// @notice Daily Hold / Break bets on pools that run the Hold or Break hook.
///         - Bets are open until 18:00 (the hook's closeTime) and only while the spot price is inside today's band.
///         - Break stakes are capped per day, so pushing the price costs more than it can win.
///         - A sponsor (the token team) funds Hold for the week; its daily stake goes in automatically.
///         - The losing side pays 70% to the winners and 30% to the pool's LPs, through poolManager.donate().
///         - If nobody is on the winning side, the losers get 70% back and LPs still get 30%.
///         Payouts are pool-style: every winner gets the final multiplier for the day.
contract HoldOrBreakMarket is IUnlockCallback, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using PoolIdLibrary for PoolKey;
    using StateLibrary for IPoolManager;

    error NotRegistered();
    error WrongPool();
    error WeekOver();
    error BetsClosed();
    error Paused();
    error OverBreakCap();
    error ZeroAmount();
    error AlreadySettled();
    error NotSettled();
    error DayNotOver();
    error AlreadyClaimed();
    error NotPoolManager();
    error SponsorTaken();
    error TooManySponsors();

    event Registered(PoolId indexed id);
    event Sponsored(PoolId indexed id, address indexed sponsor, uint256 perDay, uint256 total, uint8 fromDay);
    event Bet(PoolId indexed id, uint8 indexed day, address indexed who, Side side, uint256 amount);
    event Settled(PoolId indexed id, uint8 indexed day, bool broke, int24 avgTick, uint256 hold, uint256 brk, uint256 toLPs);
    event Claimed(PoolId indexed id, uint8 indexed day, address indexed who, uint256 amount);
    event LPsPaid(PoolId indexed id, uint256 amount);

    enum Side {
        Hold,
        Break
    }

    uint256 public constant LP_BPS = 3000; // rules v6: 30% of the losing side to LPs, 70% to the winners
    uint8 public constant DAYS = 7;

    IPoolManager public immutable poolManager;
    HoldOrBreakHook public immutable hook;
    IERC20 public immutable token; // the betting token; the pool must pair the launch token with it
    uint256 public immutable breakCap; // max Break stakes per day (placeholder $10k)

    struct Round {
        uint256 hold;
        uint256 brk;
        uint256 toWinners; // the losing side's 70% (or the 70% refund when nobody won)
        uint256 toLPs;
        int24 avgTick;
        bool settled;
        bool broke;
    }

    struct Sponsor {
        address who;
        uint256 perDay;
        uint256 balance;
        uint8 fromDay;
    }

    mapping(PoolId => PoolKey) internal keys;
    mapping(PoolId => bool) public registered;
    mapping(PoolId => mapping(uint8 => Round)) public rounds;
    mapping(PoolId => mapping(uint8 => mapping(address => uint256[2]))) internal stakes;
    mapping(PoolId => mapping(uint8 => mapping(address => bool))) public claimed;
    uint256 public constant MAX_SPONSORS = 4; // more than one, so nobody can block the team with a 1-wei sponsorship
    mapping(PoolId => address[]) internal sponsorList;
    mapping(PoolId => mapping(address => Sponsor)) public sponsors;
    mapping(PoolId => mapping(uint8 => mapping(address => bool))) internal sponsorPlaced;
    mapping(PoolId => uint256) public lpCarry; // LP money waiting for in-range liquidity

    constructor(IPoolManager _poolManager, HoldOrBreakHook _hook, IERC20 _token, uint256 _breakCap) {
        poolManager = _poolManager;
        hook = _hook;
        token = _token;
        breakCap = _breakCap;
    }

    // ---------------------------------------------------------------- setup

    function register(PoolKey calldata key) external {
        if (address(key.hooks) != address(hook)) revert WrongPool();
        address t = address(token);
        if (Currency.unwrap(key.currency0) != t && Currency.unwrap(key.currency1) != t) revert WrongPool();
        PoolId id = key.toId();
        hook.currentDay(id); // reverts if the pool was not initialised with the hook
        keys[id] = key;
        registered[id] = true;
        emit Registered(id);
    }

    /// @notice The token team funds Hold for the rest of the week: `perDay` goes on Hold at each day's open.
    function sponsor(PoolId id, uint256 perDay) external nonReentrant {
        if (!registered[id]) revert NotRegistered();
        if (perDay == 0) revert ZeroAmount();
        Sponsor storage s = sponsors[id][msg.sender];
        if (s.who != address(0)) revert SponsorTaken();
        if (sponsorList[id].length >= MAX_SPONSORS) revert TooManySponsors();
        hook.checkpointId(id);
        uint8 d = hook.currentDay(id);
        if (d < DAYS && block.timestamp >= hook.closeTime(id, d)) d++;
        if (d >= DAYS) revert WeekOver();
        uint256 total = perDay * (DAYS - d);
        token.safeTransferFrom(msg.sender, address(this), total);
        sponsors[id][msg.sender] = Sponsor({who: msg.sender, perDay: perDay, balance: total, fromDay: d});
        sponsorList[id].push(msg.sender);
        emit Sponsored(id, msg.sender, perDay, total, d);
        _placeSponsor(id, hook.currentDay(id));
    }

    /// @notice After the week, the sponsor takes back anything that was never staked.
    function withdrawSponsor(PoolId id) external nonReentrant {
        Sponsor storage s = sponsors[id][msg.sender];
        if (hook.currentDay(id) < DAYS) revert BetsClosed();
        uint256 amt = s.balance;
        if (amt == 0) return;
        s.balance = 0;
        token.safeTransfer(s.who, amt);
    }

    // ---------------------------------------------------------------- betting

    function bet(PoolId id, Side side, uint256 amount) external nonReentrant {
        if (!registered[id]) revert NotRegistered();
        if (amount == 0) revert ZeroAmount();
        hook.checkpointId(id);
        uint8 d = hook.currentDay(id);
        if (d >= DAYS) revert WeekOver();
        if (block.timestamp >= hook.closeTime(id, d)) revert BetsClosed();
        if (!hook.isInside(id)) revert Paused();
        _placeSponsor(id, d);
        Round storage r = rounds[id][d];
        if (side == Side.Break) {
            if (r.brk + amount > breakCap) revert OverBreakCap();
            r.brk += amount;
        } else {
            r.hold += amount;
        }
        stakes[id][d][msg.sender][uint8(side)] += amount;
        token.safeTransferFrom(msg.sender, address(this), amount);
        emit Bet(id, d, msg.sender, side, amount);
    }

    function _placeSponsor(PoolId id, uint8 d) internal {
        if (d >= DAYS) return;
        address[] storage list = sponsorList[id];
        for (uint256 i = 0; i < list.length; i++) {
            Sponsor storage s = sponsors[id][list[i]];
            if (sponsorPlaced[id][d][s.who] || d < s.fromDay || s.balance < s.perDay) continue;
            sponsorPlaced[id][d][s.who] = true;
            s.balance -= s.perDay;
            rounds[id][d].hold += s.perDay;
            stakes[id][d][s.who][uint8(Side.Hold)] += s.perDay;
            emit Bet(id, d, s.who, Side.Hold, s.perDay);
        }
    }

    function sponsorsOf(PoolId id) external view returns (address[] memory) {
        return sponsorList[id];
    }

    // ---------------------------------------------------------------- settlement

    /// @notice Anyone can settle a day once it has ended. Pays LPs their 30% through the pool.
    function settle(PoolId id, uint8 d) external nonReentrant {
        if (!registered[id]) revert NotRegistered();
        Round storage r = rounds[id][d];
        if (r.settled) revert AlreadySettled();
        if (block.timestamp < hook.endTime(id, d)) revert DayNotOver();
        hook.checkpointId(id);
        _placeSponsor(id, d);
        (bool broke, int24 avgTick) = hook.result(id, d);
        uint256 lose = broke ? r.hold : r.brk;
        uint256 toLPs = (lose * LP_BPS) / 10_000;
        r.settled = true;
        r.broke = broke;
        r.avgTick = avgTick;
        r.toLPs = toLPs;
        r.toWinners = lose - toLPs;
        emit Settled(id, d, broke, avgTick, r.hold, r.brk, toLPs);
        _payLPs(id, toLPs);
    }

    function claimable(PoolId id, uint8 d, address who) public view returns (uint256) {
        Round storage r = rounds[id][d];
        if (!r.settled || claimed[id][d][who]) return 0;
        uint8 win = r.broke ? uint8(Side.Break) : uint8(Side.Hold);
        uint256 winPot = r.broke ? r.brk : r.hold;
        if (winPot > 0) {
            uint256 s = stakes[id][d][who][win];
            return s + (s * r.toWinners) / winPot;
        }
        // nobody won: the losers get their 70% back
        uint256 losePot = r.broke ? r.hold : r.brk;
        if (losePot == 0) return 0;
        return (stakes[id][d][who][1 - win] * r.toWinners) / losePot;
    }

    function claim(PoolId id, uint8 d) external nonReentrant returns (uint256 amt) {
        if (!rounds[id][d].settled) revert NotSettled();
        if (claimed[id][d][msg.sender]) revert AlreadyClaimed();
        amt = claimable(id, d, msg.sender);
        claimed[id][d][msg.sender] = true;
        if (amt > 0) token.safeTransfer(msg.sender, amt);
        emit Claimed(id, d, msg.sender, amt);
    }

    function stakeOf(PoolId id, uint8 d, address who) external view returns (uint256 hold, uint256 brk) {
        uint256[2] storage s = stakes[id][d][who];
        return (s[0], s[1]);
    }

    function poolKey(PoolId id) external view returns (PoolKey memory) {
        return keys[id];
    }

    // ---------------------------------------------------------------- paying LPs through the pool

    function _payLPs(PoolId id, uint256 amount) internal {
        amount += lpCarry[id];
        if (amount == 0) return;
        if (poolManager.getLiquidity(id) == 0) {
            lpCarry[id] = amount; // nobody in range to pay: keep it for the next settlement
            return;
        }
        lpCarry[id] = 0;
        poolManager.unlock(abi.encode(keys[id], amount));
        emit LPsPaid(id, amount);
    }

    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
        (PoolKey memory key, uint256 amount) = abi.decode(data, (PoolKey, uint256));
        bool is0 = Currency.unwrap(key.currency0) == address(token);
        poolManager.donate(key, is0 ? amount : 0, is0 ? 0 : amount, "");
        Currency c = Currency.wrap(address(token));
        poolManager.sync(c);
        token.safeTransfer(address(poolManager), amount);
        poolManager.settle();
        return "";
    }
}
