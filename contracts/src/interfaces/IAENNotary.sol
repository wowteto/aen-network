// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

interface IAENNotary {
    struct Anchor {
        bytes32 root;
        bytes32 prevHash;
        bytes32 blockHash;
        uint64 eventCount;
        bytes32 eventsDigest;
        uint64 anchoredAt;
    }

    event RootAnchored(uint64 indexed height, bytes32 root, bytes32 prevHash, bytes32 blockHash, uint64 eventCount);
    event RelayerChanged(address indexed previous, address indexed next);

    function anchor(
        uint64 height,
        bytes32 root,
        bytes32 prevHash,
        bytes32 blockHash,
        uint64 eventCount,
        bytes32 eventsDigest
    ) external returns (bool);

    function verifyMerkle(bytes32 leafHash, bytes32[] calldata proof, uint256 index, bytes32 root)
        external
        pure
        returns (bool);

    function latestHeight() external view returns (uint256);

    function latestHash() external view returns (bytes32);
}
