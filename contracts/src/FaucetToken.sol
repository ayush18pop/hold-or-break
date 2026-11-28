// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {ERC20} from "solmate/src/tokens/ERC20.sol";

/// @notice A testnet token with a public, capped faucet mint. Anyone may mint up to `cap` per call; the owner has no cap
///         (it seeds liquidity and the team's sponsorship). Same `mint(address,uint256)` selector as solmate's MockERC20.
contract FaucetToken is ERC20 {
    address public immutable owner;
    uint256 public immutable cap;

    error OverCap();

    constructor(string memory name_, string memory symbol_, uint8 decimals_, uint256 cap_)
        ERC20(name_, symbol_, decimals_)
    {
        owner = msg.sender;
        cap = cap_;
    }

    function mint(address to, uint256 amount) external {
        if (msg.sender != owner && amount > cap) revert OverCap();
        _mint(to, amount);
    }
}
