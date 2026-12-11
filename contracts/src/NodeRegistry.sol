// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/**
 * @title AEN Universal Node Registry — COINLESS
 * @notice Open participation, tiered permissions, no mandatory staking.
 *         Nodes are recorded by level and capability. Level 3/4 require governance approval.
 *         An optional performance bond is a fiat commitment (amount + currency + reference hash),
 *         not a token, not a staking reward and not a purchase of reputation.
 *
 *         This contract records commitments and checkpoints. It does not hold funds,
 *         cannot slash a token balance, accepts no native coin and mints nothing.
 */
contract NodeRegistry {
    error NotGovernor();
    error InvalidGovernor();
    error InvalidNode();
    error NodeExists();
    error UnknownNode();
    error InvalidLevel();
    error InvalidStatus();
    error NoNativeCoin();
    error InvalidCheckpoint();
    error CheckpointExists();

    event GovernorChanged(address indexed previous, address indexed next);
    event NodeApplied(bytes32 indexed nodeId, address indexed operator, uint8 level, bytes32 publicKeyHash);
    event NodeStatusChanged(bytes32 indexed nodeId, uint8 status, bytes32 notesHash);
    event BondDeclared(bytes32 indexed nodeId, uint64 amountMinor, bytes3 currency, bytes32 referenceHash);
    event CheckpointAnchored(
        uint64 indexed height,
        bytes32 blockHash,
        bytes32 merkleRoot,
        bytes32 validatorSetHash,
        uint32 signatureCount,
        uint32 quorum
    );

    uint8 public constant LEVEL_CITIZEN = 1;
    uint8 public constant LEVEL_SERVICE = 2;
    uint8 public constant LEVEL_VALIDATOR = 3;
    uint8 public constant LEVEL_INFRASTRUCTURE = 4;

    uint8 public constant STATUS_APPLIED = 0;
    uint8 public constant STATUS_ACTIVE = 1;
    uint8 public constant STATUS_SUSPENDED = 2;
    uint8 public constant STATUS_REJECTED = 3;

    struct Node {
        address operator;
        uint8 level;
        uint8 status;
        bytes32 publicKeyHash;
        bytes32 capabilitiesHash;
        uint64 bondMinor;
        bytes3 bondCurrency;
        bytes32 bondReferenceHash;
        uint64 appliedAt;
        uint64 approvedAt;
        bool exists;
    }

    struct Checkpoint {
        bytes32 blockHash;
        bytes32 merkleRoot;
        bytes32 validatorSetHash;
        uint32 signatureCount;
        uint32 quorum;
        uint64 anchoredAt;
        bool exists;
    }

    address public governor;
    mapping(bytes32 => Node) private nodes;
    mapping(uint64 => Checkpoint) private checkpoints;

    constructor(address governor_) {
        if (governor_ == address(0)) revert InvalidGovernor();
        governor = governor_;
    }

    modifier onlyGovernor() {
        if (msg.sender != governor) revert NotGovernor();
        _;
    }

    function setGovernor(address next) external onlyGovernor {
        if (next == address(0)) revert InvalidGovernor();
        emit GovernorChanged(governor, next);
        governor = next;
    }

    /**
     * @notice Apply as any level. Levels 1 and 2 become active by open participation;
     *         levels 3 and 4 remain `applied` until governance approval.
     *         This function records the application only — the operator must still run a node.
     */
    function applyNode(
        bytes32 nodeId,
        uint8 level,
        bytes32 publicKeyHash,
        bytes32 capabilitiesHash,
        uint64 bondMinor,
        bytes3 bondCurrency,
        bytes32 bondReferenceHash
    ) external {
        if (nodeId == bytes32(0)) revert InvalidNode();
        if (level < LEVEL_CITIZEN || level > LEVEL_INFRASTRUCTURE) revert InvalidLevel();
        if (nodes[nodeId].exists) revert NodeExists();
        if (level == LEVEL_VALIDATOR && publicKeyHash == bytes32(0)) revert InvalidNode();

        nodes[nodeId] = Node({
            operator: msg.sender,
            level: level,
            status: level <= LEVEL_SERVICE ? STATUS_ACTIVE : STATUS_APPLIED,
            publicKeyHash: publicKeyHash,
            capabilitiesHash: capabilitiesHash,
            bondMinor: bondMinor,
            bondCurrency: bondCurrency,
            bondReferenceHash: bondReferenceHash,
            appliedAt: uint64(block.timestamp),
            approvedAt: level <= LEVEL_SERVICE ? uint64(block.timestamp) : 0,
            exists: true
        });
        emit NodeApplied(nodeId, msg.sender, level, publicKeyHash);
        if (bondMinor > 0) emit BondDeclared(nodeId, bondMinor, bondCurrency, bondReferenceHash);
    }

    function setNodeStatus(bytes32 nodeId, uint8 status, bytes32 notesHash) external onlyGovernor {
        Node storage node = nodes[nodeId];
        if (!node.exists) revert UnknownNode();
        if (status > STATUS_REJECTED) revert InvalidStatus();
        if (status == STATUS_ACTIVE && node.level == LEVEL_VALIDATOR && node.publicKeyHash == bytes32(0)) {
            revert InvalidNode();
        }
        node.status = status;
        if (status == STATUS_ACTIVE) node.approvedAt = uint64(block.timestamp);
        emit NodeStatusChanged(nodeId, status, notesHash);
    }

    function setBond(bytes32 nodeId, uint64 amountMinor, bytes3 currency, bytes32 referenceHash) external onlyGovernor {
        Node storage node = nodes[nodeId];
        if (!node.exists) revert UnknownNode();
        node.bondMinor = amountMinor;
        node.bondCurrency = currency;
        node.bondReferenceHash = referenceHash;
        emit BondDeclared(nodeId, amountMinor, currency, referenceHash);
    }

    function anchorCheckpoint(
        uint64 height,
        bytes32 blockHash,
        bytes32 merkleRoot,
        bytes32 validatorSetHash,
        uint32 signatureCount,
        uint32 quorum
    ) external onlyGovernor {
        if (height == 0 || blockHash == bytes32(0) || merkleRoot == bytes32(0)) revert InvalidCheckpoint();
        if (checkpoints[height].exists) revert CheckpointExists();
        if (quorum == 0 || signatureCount < quorum) revert InvalidCheckpoint();
        checkpoints[height] = Checkpoint({
            blockHash: blockHash,
            merkleRoot: merkleRoot,
            validatorSetHash: validatorSetHash,
            signatureCount: signatureCount,
            quorum: quorum,
            anchoredAt: uint64(block.timestamp),
            exists: true
        });
        emit CheckpointAnchored(height, blockHash, merkleRoot, validatorSetHash, signatureCount, quorum);
    }

    function nodeAt(bytes32 nodeId) external view returns (Node memory) {
        return nodes[nodeId];
    }

    function checkpointAt(uint64 height) external view returns (Checkpoint memory) {
        return checkpoints[height];
    }

    function isActiveValidator(bytes32 nodeId) external view returns (bool) {
        Node storage node = nodes[nodeId];
        return node.exists && node.level == LEVEL_VALIDATOR && node.status == STATUS_ACTIVE && node.publicKeyHash != bytes32(0);
    }

    /// @notice Coinless: no native value is accepted anywhere in the protocol.
    receive() external payable {
        revert NoNativeCoin();
    }

    fallback() external payable {
        revert NoNativeCoin();
    }
}
