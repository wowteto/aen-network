// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/**
 * @title AEN sponsorship & infrastructure fee ledger — COINLESS
 * @notice Records relayer-sponsored notary writes and fiat infrastructure fees accrued
 *         off-chain. There is no token, no gas coin and no payable entry point.
 *         This contract exists to make "who paid the gas" auditable: the relayer sponsors
 *         writes, and the operator invoices fiat infrastructure fees outside the chain.
 */
contract SponsorshipLedger {
    error NotOperator();
    error InvalidOperator();
    error NoNativeCoin();

    event RelayerStatusChanged(address indexed relayer, bool enabled);
    event WriteSponsored(address indexed relayer, uint64 writes, uint64 sponsoredAt);
    event FiatFeeAccrued(bytes3 indexed currency, uint64 amountMinor, bytes32 referenceHash, uint64 accruedAt);

    address public operator;
    mapping(address => bool) public relayers;
    mapping(address => uint256) public sponsoredWrites;
    mapping(bytes3 => uint256) public fiatFeesAccruedMinor;

    constructor(address operator_) {
        if (operator_ == address(0)) revert InvalidOperator();
        operator = operator_;
    }

    modifier onlyOperator() {
        if (msg.sender != operator) revert NotOperator();
        _;
    }

    function setRelayer(address relayer, bool enabled) external onlyOperator {
        relayers[relayer] = enabled;
        emit RelayerStatusChanged(relayer, enabled);
    }

    /// @notice Called by the operator's indexer after a sponsored batch is accepted.
    function recordSponsoredWrite(address relayer, uint64 writes) external onlyOperator {
        sponsoredWrites[relayer] += writes;
        emit WriteSponsored(relayer, writes, uint64(block.timestamp));
    }

    /// @notice Fiat infrastructure fee booked off-chain, anchored here for audit.
    function accrueFiatFee(bytes3 currency, uint64 amountMinor, bytes32 referenceHash) external onlyOperator {
        fiatFeesAccruedMinor[currency] += amountMinor;
        emit FiatFeeAccrued(currency, amountMinor, referenceHash, uint64(block.timestamp));
    }

    receive() external payable {
        revert NoNativeCoin();
    }
}
