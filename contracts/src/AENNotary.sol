// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {IAENNotary} from "./interfaces/IAENNotary.sol";

/**
 * @title AEN Notary Chain anchor contract — COINLESS
 * @notice Stores Merkle roots of AEN lifecycle events. There is no token, no minting,
 *         no staking, no ICO and no native coin. The contract rejects native value.
 *         Gas is sponsored by the AEN relayer; infrastructure fees settle in fiat off-chain.
 *
 * Trust model: the relayer is a permissioned writer. Per-block hashes link to the previous
 * hash, so any rewrite requires rewriting every later block and is publicly detectable.
 * The contract is the public commitment layer, not the settlement ledger: money remains in
 * the fiat PSP/ledger domain until a production chain and legal review are complete.
 */
contract AENNotary is IAENNotary {
    error NotRelayer();
    error InvalidRelayer();
    error InvalidHeight();
    error InvalidPrevHash();
    error ZeroRoot();
    error NoNativeCoin();
    error OutOfRange();

    address public relayer;
    uint256 public override latestHeight;
    bytes32 public override latestHash;

    mapping(uint256 => Anchor) public anchors;

    constructor(address relayer_) {
        if (relayer_ == address(0)) revert InvalidRelayer();
        relayer = relayer_;
        latestHash = bytes32(0);
    }

    modifier onlyRelayer() {
        if (msg.sender != relayer) revert NotRelayer();
        _;
    }

    function setRelayer(address next) external onlyRelayer {
        if (next == address(0)) revert InvalidRelayer();
        emit RelayerChanged(relayer, next);
        relayer = next;
    }

    function anchor(
        uint64 height,
        bytes32 root,
        bytes32 prevHash,
        bytes32 blockHash,
        uint64 eventCount,
        bytes32 eventsDigest
    ) external override onlyRelayer returns (bool) {
        if (height != latestHeight + 1) revert InvalidHeight();
        if (latestHeight > 0 && prevHash != latestHash) revert InvalidPrevHash();
        if (latestHeight == 0 && prevHash != bytes32(0)) revert InvalidPrevHash();
        if (root == bytes32(0)) revert ZeroRoot();
        if (eventCount == 0) revert ZeroRoot();

        anchors[height] = Anchor({
            root: root,
            prevHash: prevHash,
            blockHash: blockHash,
            eventCount: eventCount,
            eventsDigest: eventsDigest,
            anchoredAt: uint64(block.timestamp)
        });

        latestHeight = height;
        latestHash = blockHash;
        emit RootAnchored(height, root, prevHash, blockHash, eventCount);
        return true;
    }

    /**
     * @dev Matches the off-chain AEN Merkle construction:
     *      leafHash = sha256(0x00 || leaf) is already applied off-chain, so this only
     *      recomputes internal nodes as sha256(0x01 || left || right).
     */
    function verifyMerkle(bytes32 leafHash, bytes32[] calldata proof, uint256 index, bytes32 root)
        external
        pure
        override
        returns (bool)
    {
        if (proof.length > 64) revert OutOfRange();
        bytes32 cursor = leafHash;
        uint256 idx = index;
        for (uint256 i = 0; i < proof.length; i++) {
            bytes32 sibling = proof[i];
            cursor = ((idx & 1) == 1)
                ? sha256(abi.encodePacked(bytes1(0x01), sibling, cursor))
                : sha256(abi.encodePacked(bytes1(0x01), cursor, sibling));
            idx >>= 1;
        }
        return cursor == root;
    }

    function anchorAt(uint256 height) external view returns (Anchor memory) {
        return anchors[height];
    }

    /// @notice AEN is coinless. Native value is never accepted by this protocol.
    receive() external payable {
        revert NoNativeCoin();
    }

    fallback() external payable {
        revert NoNativeCoin();
    }
}
