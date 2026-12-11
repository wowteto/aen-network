# Deployments

## `local-anvil.json`

A real deployment of the four coinless contracts to a local anvil chain (chain ID 31337) performed on 2026-12-11 with Foundry 1.6:

| Contract | Address |
|---|---|
| AENNotary | `0x5fbdb2315678afecb367f032d93f642f64180aa3` |
| PassportRegistry | `0xe7f1725e7734ce288f8367e1bb143e90bb3f0512` |
| SettlementAnchor | `0x9fe46736679d2d9a65f0992f2272de9f3c7fa6e0` |
| NodeRegistry | `0xcf7ed3acca5a467e9e704c703e8d87f634fb0fc9` |

This proves the deployment path, constructor wiring and bytecode. The anvil instance is not running after the session and these addresses have no production meaning.

**No public testnet deployment is claimed.** Base Sepolia requires a funded relayer key and a gas-sponsorship policy. The deployment script is `script/deploy.sh`; the relayer pays gas, users and agents never do.

Production requires:

- external audit, fuzz/invariant tests;
- relayer/governor key custody (KMS/HSM) and rotation;
- verified source and published addresses;
- a checkpoint sync service from `apps/chain` to `NodeRegistry.anchorCheckpoint`;
- legal review of bonds, node roles and data minimisation.
