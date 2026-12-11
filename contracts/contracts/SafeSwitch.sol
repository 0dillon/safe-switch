// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";

/// @title SafeSwitch
/// @notice A dead-man's switch vault. If the owner stops checking in, each beneficiary can claim
///         their own "sealed envelope": a share of the ETH, locked NFTs and a message fingerprint.
/// @dev No admin, no upgrade path, no off-chain keeper: the lock is purely `block.timestamp`.
contract SafeSwitch is ReentrancyGuard, IERC721Receiver {
    enum VaultState {
        ACTIVE,
        GRACE_PERIOD,
        UNLOCKED,
        CANCELLED
    }

    struct LockedNFT {
        address nftContract;
        uint256 tokenId;
    }

    struct Envelope {
        string label;
        address payable beneficiary;
        uint16 shareBps;
        bytes32 contentHash;
        string capsuleId;
        bool claimed;
        LockedNFT[] nfts;
    }

    struct Vault {
        address payable owner;
        string name;
        uint256 balance;
        uint256 initialBalance; // snapshot taken on first claim so % splits stay exact
        uint256 checkInInterval;
        uint256 gracePeriod;
        uint256 lastCheckIn;
        bool cancelled;
        bool distributionStarted;
    }

    uint256 public constant MAX_ENVELOPES = 20;
    uint256 public constant MAX_NFTS_PER_ENVELOPE = 10;
    uint256 public constant MAX_DURATION = 3650 days;

    uint256 public vaultCount;
    mapping(uint256 => Vault) private _vaults;
    mapping(uint256 => Envelope[]) private _envelopes;
    mapping(address => uint256[]) private _ownerVaults;

    event VaultCreated(uint256 indexed vaultId, address indexed owner, string name, uint256 amount);
    event EnvelopeAdded(
        uint256 indexed vaultId,
        uint256 indexed envelopeIndex,
        address indexed beneficiary,
        uint16 shareBps,
        bytes32 contentHash
    );
    event Deposited(uint256 indexed vaultId, uint256 amount);
    event NFTLocked(uint256 indexed vaultId, uint256 indexed envelopeIndex, address nftContract, uint256 tokenId);
    event CheckedIn(uint256 indexed vaultId, uint256 timestamp);
    event TimersUpdated(uint256 indexed vaultId, uint256 checkInInterval, uint256 gracePeriod);
    event VaultCancelled(uint256 indexed vaultId, uint256 refunded);
    event EnvelopeClaimed(
        uint256 indexed vaultId, uint256 indexed envelopeIndex, address indexed beneficiary, uint256 payout
    );

    modifier onlyVaultOwner(uint256 vaultId) {
        require(_vaults[vaultId].owner == msg.sender, "Not vault owner");
        _;
    }

    /// @dev Owner edits are only possible while the vault is ACTIVE or in GRACE_PERIOD.
    modifier stillLocked(uint256 vaultId) {
        VaultState state = getVaultState(vaultId);
        require(state != VaultState.UNLOCKED, "Vault already unlocked");
        require(state != VaultState.CANCELLED, "Vault cancelled");
        _;
    }

    // ---------------------------------------------------------------- owner actions

    function createVault(string calldata name, uint256 checkInInterval, uint256 gracePeriod)
        external
        payable
        returns (uint256 vaultId)
    {
        _checkTimers(checkInInterval, gracePeriod);
        vaultId = ++vaultCount;
        Vault storage v = _vaults[vaultId];
        v.owner = payable(msg.sender);
        v.name = name;
        v.balance = msg.value;
        v.checkInInterval = checkInInterval;
        v.gracePeriod = gracePeriod;
        v.lastCheckIn = block.timestamp;
        _ownerVaults[msg.sender].push(vaultId);
        emit VaultCreated(vaultId, msg.sender, name, msg.value);
    }

    /// @dev Any owner edit is proof of life, so it also resets the timer.
    function addEnvelope(
        uint256 vaultId,
        string calldata label,
        address payable beneficiary,
        uint16 shareBps,
        bytes32 contentHash,
        string calldata capsuleId
    ) external onlyVaultOwner(vaultId) stillLocked(vaultId) {
        require(beneficiary != address(0), "Zero beneficiary");
        Envelope[] storage list = _envelopes[vaultId];
        require(list.length < MAX_ENVELOPES, "Too many envelopes");

        uint256 total = shareBps;
        for (uint256 i = 0; i < list.length; i++) {
            total += list[i].shareBps;
        }
        require(total <= 10_000, "Shares exceed 100%");

        Envelope storage e = list.push();
        e.label = label;
        e.beneficiary = beneficiary;
        e.shareBps = shareBps;
        e.contentHash = contentHash;
        e.capsuleId = capsuleId;

        _touch(vaultId);
        emit EnvelopeAdded(vaultId, list.length - 1, beneficiary, shareBps, contentHash);
    }

    function depositETH(uint256 vaultId) external payable onlyVaultOwner(vaultId) stillLocked(vaultId) {
        _vaults[vaultId].balance += msg.value;
        _touch(vaultId);
        emit Deposited(vaultId, msg.value);
    }

    /// @notice Requires prior `approve` of this contract on the NFT.
    function depositNFT(uint256 vaultId, uint256 envelopeIndex, address nftContract, uint256 tokenId)
        external
        nonReentrant
        onlyVaultOwner(vaultId)
        stillLocked(vaultId)
    {
        Envelope storage e = _envelope(vaultId, envelopeIndex);
        require(e.nfts.length < MAX_NFTS_PER_ENVELOPE, "Too many NFTs");
        e.nfts.push(LockedNFT(nftContract, tokenId));
        _touch(vaultId);
        emit NFTLocked(vaultId, envelopeIndex, nftContract, tokenId);
        IERC721(nftContract).safeTransferFrom(msg.sender, address(this), tokenId);
    }

    function checkIn(uint256 vaultId) external onlyVaultOwner(vaultId) stillLocked(vaultId) {
        _touch(vaultId);
    }

    /// @notice Change how often you must check in. Counts as a check-in.
    function setTimers(uint256 vaultId, uint256 checkInInterval, uint256 gracePeriod)
        external
        onlyVaultOwner(vaultId)
        stillLocked(vaultId)
    {
        _checkTimers(checkInInterval, gracePeriod);
        Vault storage v = _vaults[vaultId];
        v.checkInInterval = checkInInterval;
        v.gracePeriod = gracePeriod;
        emit TimersUpdated(vaultId, checkInInterval, gracePeriod);
        _touch(vaultId);
    }

    /// @notice Reclaim everything. Allowed until the first beneficiary claim.
    function cancelVault(uint256 vaultId) external nonReentrant onlyVaultOwner(vaultId) {
        Vault storage v = _vaults[vaultId];
        require(!v.cancelled, "Vault cancelled");
        require(!v.distributionStarted, "Distribution started");

        v.cancelled = true;
        uint256 refund = v.balance;
        v.balance = 0;
        emit VaultCancelled(vaultId, refund);

        Envelope[] storage list = _envelopes[vaultId];
        for (uint256 i = 0; i < list.length; i++) {
            _releaseNFTs(list[i], msg.sender);
        }
        _sendETH(v.owner, refund);
    }

    // ---------------------------------------------------------------- beneficiary

    function claimEnvelope(uint256 vaultId, uint256 envelopeIndex) external nonReentrant {
        require(getVaultState(vaultId) == VaultState.UNLOCKED, "Vault is still locked");
        Envelope storage e = _envelope(vaultId, envelopeIndex);
        require(msg.sender == e.beneficiary, "Not beneficiary");
        require(!e.claimed, "Already claimed");

        Vault storage v = _vaults[vaultId];
        if (!v.distributionStarted) {
            v.distributionStarted = true;
            v.initialBalance = v.balance;
        }

        e.claimed = true;
        uint256 payout = (v.initialBalance * e.shareBps) / 10_000;
        v.balance -= payout;
        emit EnvelopeClaimed(vaultId, envelopeIndex, msg.sender, payout);

        _sendETH(e.beneficiary, payout);
        _releaseNFTs(e, e.beneficiary);
    }

    // ---------------------------------------------------------------- views

    function getVaultState(uint256 vaultId) public view returns (VaultState) {
        Vault storage v = _vaults[vaultId];
        require(v.owner != address(0), "No such vault");
        if (v.cancelled) return VaultState.CANCELLED;
        if (block.timestamp < v.lastCheckIn + v.checkInInterval) return VaultState.ACTIVE;
        if (block.timestamp < v.lastCheckIn + v.checkInInterval + v.gracePeriod) return VaultState.GRACE_PERIOD;
        return VaultState.UNLOCKED;
    }

    function isUnlocked(uint256 vaultId) external view returns (bool) {
        return getVaultState(vaultId) == VaultState.UNLOCKED;
    }

    function getVault(uint256 vaultId) external view returns (Vault memory) {
        return _vaults[vaultId];
    }

    function getEnvelopeCount(uint256 vaultId) external view returns (uint256) {
        return _envelopes[vaultId].length;
    }

    function getEnvelope(uint256 vaultId, uint256 idx) external view returns (Envelope memory) {
        return _envelope(vaultId, idx);
    }

    function getOwnerVaults(address owner) external view returns (uint256[] memory) {
        return _ownerVaults[owner];
    }

    // ---------------------------------------------------------------- internals

    /// @dev Only accept NFTs pulled in through `depositNFT`, so stray transfers can't get stuck here.
    function onERC721Received(address operator, address, uint256, bytes calldata) external view returns (bytes4) {
        require(operator == address(this), "Use depositNFT");
        return IERC721Receiver.onERC721Received.selector;
    }

    function _envelope(uint256 vaultId, uint256 idx) private view returns (Envelope storage) {
        require(idx < _envelopes[vaultId].length, "No such envelope");
        return _envelopes[vaultId][idx];
    }

    function _checkTimers(uint256 checkInInterval, uint256 gracePeriod) private pure {
        require(checkInInterval > 0 && gracePeriod > 0, "Zero timer");
        require(checkInInterval <= MAX_DURATION && gracePeriod <= MAX_DURATION, "Timer too long");
    }

    function _touch(uint256 vaultId) private {
        _vaults[vaultId].lastCheckIn = block.timestamp;
        emit CheckedIn(vaultId, block.timestamp);
    }

    function _releaseNFTs(Envelope storage e, address to) private {
        for (uint256 i = 0; i < e.nfts.length; i++) {
            IERC721(e.nfts[i].nftContract).safeTransferFrom(address(this), to, e.nfts[i].tokenId);
        }
    }

    function _sendETH(address payable to, uint256 amount) private {
        if (amount == 0) return;
        (bool ok,) = to.call{value: amount}("");
        require(ok, "ETH transfer failed");
    }
}
