# AEN Notary Mainnet Candidate — First Block Certificate

**Status:** candidate / testnet only · **no funds, no token, no public mainnet claim**

- Chain ID: `aen-mainnet-candidate-1`
- Genesis hash: `939b5240de77f0d0b2277014b4cf45e7552d1d9f1562848f6e65b4cbf6d57dcf`
- First block height: **1**
- Block hash: `c7f814eeb70f263e881cca88ad36a02cd4facfdd703a9dec0a0f4e969f6502cf`
- Prev hash: `a455da468866fc5c1a168ef646de4f4f89d0a8784a4129e18857aff0c2c1a735`
- Merkle root: `f2f065e8d620d3487be300e3bbf204fab33d34e1bcbaac895d8382c76c7edad4`
- Proposer: `val_9411d44b67d33004`
- Validator set hash: `6dabb6c440a402e9d1b1ac6236de6fabecf887dab2cd551dd9a501541e026b6c`
- Signatures: **3/3** (quorum 2)
- Timestamp: `2026-12-11T11:01:19.952Z`
- Certificate hash: `0b7c521c76235d910505d2e8a44d756cc0d573b7ab7fa393263cfcd7f8c95d17`

## Validators

- `val_41987db090baa05d` · AEN Mainnet Candidate Beta · node `nd_mc_validator_beta`
- `val_9411d44b67d33004` · AEN Mainnet Candidate Alpha · node `nd_mc_validator_alpha`
- `val_ec71d06d01b91360` · AEN Mainnet Candidate Gamma · node `nd_mc_validator_gamma`

## Verify

```bash
curl http://127.0.0.1:9201/rpc/blocks/1
curl http://127.0.0.1:9201/rpc/validators
```

Verify each Ed25519 signature over the block hash against the public key, and the certificate attestations over `0b7c521c76235d910505d2e8a44d756cc0d573b7ab7fa393263cfcd7f8c95d17`.

## Boundary

This network is isolated from the AEN Work Engine testnet and the fiat sandbox. It holds no user funds, has no token and is not publicly reachable. A public mainnet requires independent hosting, external audit, key custody, monitoring and legal review.
