// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";

/// @title DemoDeed
/// @notice TESTNET DEMO ONLY. Anyone can mint; these tokens prove nothing about real-world ownership.
contract DemoDeed is ERC721Enumerable {
    struct DeedInfo {
        string title;
        string category;
        string referenceId;
        uint256 mintedAt;
    }

    uint256 public nextTokenId = 1;
    mapping(uint256 => DeedInfo) private _deeds;

    event DeedMinted(uint256 indexed tokenId, address indexed to, string title);

    constructor() ERC721("SafeSwitch Demo Deed", "DEED") {}

    function mintDeed(address to, string calldata title, string calldata category, string calldata referenceId)
        external
        returns (uint256 tokenId)
    {
        tokenId = nextTokenId++;
        _deeds[tokenId] = DeedInfo(title, category, referenceId, block.timestamp);
        _safeMint(to, tokenId);
        emit DeedMinted(tokenId, to, title);
    }

    function getDeed(uint256 tokenId) external view returns (DeedInfo memory) {
        _requireOwned(tokenId);
        return _deeds[tokenId];
    }
}
