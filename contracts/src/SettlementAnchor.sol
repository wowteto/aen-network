// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/**
 * @title AEN Settlement anchor — COINLESS
 * @notice Anchors a fiat settlement receipt hash for public auditability.
 *         No funds move through this contract. It holds no tokens, accepts no native coin,
 *         and cannot release or refund money. The authoritative ledger is the AEN
 *         double-entry ledger reconciled against the regulated PSP.
 */
contract SettlementAnchor {
    error NotRelayer();
    error InvalidRelayer();
    error NoNativeCoin();
    error ReceiptExists();
    error UnknownReceipt();
    error InvalidAmount();

    event ReceiptAnchored(
        bytes32 indexed receiptHash,
        bytes32 orderHash,
        bytes32 sellerHash,
        uint64 grossMinor,
        uint64 feeMinor,
        uint64 netMinor,
        bytes3 currency
    );

    struct Receipt {
        bytes32 orderHash;
        bytes32 sellerHash;
        uint64 grossMinor;
        uint64 feeMinor;
        uint64 netMinor;
        bytes3 currency;
        bytes32 fiatRefHash;
        uint64 releasedAt;
        bool exists;
    }

    address public relayer;
    mapping(bytes32 => Receipt) private receipts;

    constructor(address relayer_) {
        if (relayer_ == address(0)) revert InvalidRelayer();
        relayer = relayer_;
    }

    modifier onlyRelayer() {
        if (msg.sender != relayer) revert NotRelayer();
        _;
    }

    function setRelayer(address next) external onlyRelayer {
        if (next == address(0)) revert InvalidRelayer();
        relayer = next;
    }

    function anchorReceipt(
        bytes32 receiptHash,
        bytes32 orderHash,
        bytes32 sellerHash,
        uint64 grossMinor,
        uint64 feeMinor,
        uint64 netMinor,
        bytes3 currency,
        bytes32 fiatRefHash
    ) external onlyRelayer {
        if (receiptHash == bytes32(0)) revert UnknownReceipt();
        if (receipts[receiptHash].exists) revert ReceiptExists();
        if (grossMinor == 0 || grossMinor != feeMinor + netMinor) revert InvalidAmount();

        receipts[receiptHash] = Receipt({
            orderHash: orderHash,
            sellerHash: sellerHash,
            grossMinor: grossMinor,
            feeMinor: feeMinor,
            netMinor: netMinor,
            currency: currency,
            fiatRefHash: fiatRefHash,
            releasedAt: uint64(block.timestamp),
            exists: true
        });

        emit ReceiptAnchored(receiptHash, orderHash, sellerHash, grossMinor, feeMinor, netMinor, currency);
    }

    function verifyReceipt(bytes32 receiptHash) external view returns (bool, Receipt memory) {
        return (receipts[receiptHash].exists, receipts[receiptHash]);
    }

    receive() external payable {
        revert NoNativeCoin();
    }
}
