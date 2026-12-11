// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/**
 * @title AEN Passport registry — COINLESS
 * @notice Anchors the digest of a Universal Contribution Passport credential.
 *         Only hashes are stored: no names, emails, raw files, voice or faces.
 *         The four credential kinds are kept distinct by a kind hash supplied by the issuer.
 *         A contribution record is not a copyright registration; a payment proof is not a
 *         promise of future income.
 */
contract PassportRegistry {
    error NotIssuer();
    error InvalidIssuer();
    error InvalidDigest();
    error AlreadyIssued();
    error UnknownCredential();
    error NoNativeCoin();

    event CredentialIssued(bytes32 indexed digest, bytes32 subjectHash, bytes32 kind, bytes32 orderHash, uint64 expiresAt);
    event CredentialRevoked(bytes32 indexed digest, bytes32 reasonHash);
    event IssuerChanged(address indexed previous, address indexed next);

    struct Credential {
        bytes32 subjectHash;
        bytes32 kind;
        bytes32 orderHash;
        uint64 issuedAt;
        uint64 expiresAt;
        bool revoked;
        bool exists;
    }

    address public issuer;
    mapping(bytes32 => Credential) private credentials;

    constructor(address issuer_) {
        if (issuer_ == address(0)) revert InvalidIssuer();
        issuer = issuer_;
    }

    modifier onlyIssuer() {
        if (msg.sender != issuer) revert NotIssuer();
        _;
    }

    function setIssuer(address next) external onlyIssuer {
        if (next == address(0)) revert InvalidIssuer();
        emit IssuerChanged(issuer, next);
        issuer = next;
    }

    function issue(bytes32 digest, bytes32 subjectHash, bytes32 kind, bytes32 orderHash, uint64 expiresAt)
        external
        onlyIssuer
    {
        if (digest == bytes32(0) || subjectHash == bytes32(0)) revert InvalidDigest();
        if (credentials[digest].exists) revert AlreadyIssued();

        credentials[digest] = Credential({
            subjectHash: subjectHash,
            kind: kind,
            orderHash: orderHash,
            issuedAt: uint64(block.timestamp),
            expiresAt: expiresAt,
            revoked: false,
            exists: true
        });
        emit CredentialIssued(digest, subjectHash, kind, orderHash, expiresAt);
    }

    function revoke(bytes32 digest, bytes32 reasonHash) external onlyIssuer {
        Credential storage credential = credentials[digest];
        if (!credential.exists) revert UnknownCredential();
        credential.revoked = true;
        emit CredentialRevoked(digest, reasonHash);
    }

    function verify(bytes32 digest) external view returns (bool valid, bool revoked, uint64 expiresAt) {
        Credential storage credential = credentials[digest];
        if (!credential.exists) return (false, false, 0);
        bool notExpired = credential.expiresAt == 0 || credential.expiresAt > block.timestamp;
        return (notExpired && !credential.revoked, credential.revoked, credential.expiresAt);
    }

    function credentialAt(bytes32 digest) external view returns (Credential memory) {
        return credentials[digest];
    }

    receive() external payable {
        revert NoNativeCoin();
    }
}
