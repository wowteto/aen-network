import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { hashObject } from '@aen/shared'
import { signHash, verifyHash } from '../src/crypto.ts'
import { quorumFor } from '../src/genesis.ts'
import type { GenesisConfig, SignedBlock } from '../src/types.ts'

/**
 * Produces the first-block certification for the isolated mainnet-candidate profile.
 * The certificate is signed by the active validators and states explicitly:
 * candidate/testnet only, no funds, no token, no public mainnet claim.
 */
const root = fileURLToPath(new URL('..', import.meta.url))
const publicGenesisPath = join(root, 'deployments', 'mainnet-candidate', 'genesis.json')
const keyDir = join(root, 'mainnet', 'keys')
const outDir = join(root, 'deployments', 'mainnet-candidate')
const rpc = process.env.AEN_MAINNET_RPC ?? 'http://127.0.0.1:9201/rpc'
mkdirSync(outDir, { recursive: true })

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${rpc}${path}`, { signal: AbortSignal.timeout(3000) })
  if (!response.ok) throw new Error(`${path} returned ${response.status}`)
  return (await response.json()) as T
}

const genesis = JSON.parse(readFileSync(publicGenesisPath, 'utf8')) as GenesisConfig
const stats = await getJson<{ height: number; validators: number; quorum: number; headHash: string; chainId: string }>('/stats')
if (!genesis) throw new Error('candidate genesis missing')
if (stats.height < 1) throw new Error('no block has been produced yet')

const block = await getJson<SignedBlock>('/blocks/1/raw')
const validators = await getJson<{ items: Array<{ id: string; nodeId: string; name: string; publicKey: string }>; quorum: number }>('/validators')
const keyFiles = [1, 2, 3].map((index) => JSON.parse(readFileSync(join(keyDir, `val${index}.json`), 'utf8')) as { validatorId: string; privateKey: string })
const quorum = quorumFor(validators.items.length)

if (block.header.height !== 1) throw new Error('block 1 not found')
if (block.header.chainId !== genesis.chainId) throw new Error('chain id mismatch')
for (const signature of block.signatures) {
  const validator = validators.items.find((item) => item.id === signature.validatorId)
  if (!validator) throw new Error(`unknown validator ${signature.validatorId}`)
  if (!verifyHash(validator.publicKey, block.hash, signature.signature)) throw new Error(`invalid signature ${signature.validatorId}`)
}
if (block.signatures.length < quorum) throw new Error('block 1 did not meet quorum')

const certificateBody = {
  certificateVersion: 1,
  network: 'AEN Notary Mainnet Candidate',
  chainId: genesis.chainId,
  status: 'candidate-testnet-only',
  funds: {
    custody: false,
    token: null,
    note: 'No user funds, no token, no public mainnet. This node network only anchors hashes and events.',
  },
  genesis: { hash: genesis.hash, createdAt: genesis.createdAt, quorum },
  firstBlock: {
    height: block.header.height,
    hash: block.hash,
    prevHash: block.header.prevHash,
    merkleRoot: block.header.merkleRoot,
    validatorSetHash: block.header.validatorSetHash,
    proposer: block.header.proposer,
    timestamp: block.header.timestamp,
    txCount: block.header.txCount,
    signatures: block.signatures.map((signature) => signature.validatorId),
  },
  validators: validators.items.map((validator) => ({
    validatorId: validator.id,
    nodeId: validator.nodeId,
    name: validator.name,
    publicKey: validator.publicKey,
  })),
  rpcUrls: ['http://127.0.0.1:9201/rpc', 'http://127.0.0.1:9202/rpc', 'http://127.0.0.1:9203/rpc', 'http://127.0.0.1:9204/rpc'],
  verification: {
    blockEndpoint: `${rpc}/blocks/1/raw`,
    validatorsEndpoint: `${rpc}/validators`,
    steps: [
      'Fetch block 1 and the active validator set.',
      'Check header height, prevHash, Merkle root and proposer.',
      'Verify each Ed25519 signature against the validator public key.',
      'Check signature count >= ceil(2/3 * validators).',
    ],
  },
  issuedAt: new Date().toISOString(),
}
const certificateHash = hashObject(certificateBody)
const attestations = keyFiles.slice(0, 3).map((key) => ({
  validatorId: key.validatorId,
  signature: signHash(key.privateKey, certificateHash),
}))
for (const attestation of attestations) {
  const validator = validators.items.find((item) => item.id === attestation.validatorId)
  if (!validator) throw new Error(`attestation validator missing ${attestation.validatorId}`)
  if (!verifyHash(validator.publicKey, certificateHash, attestation.signature)) {
    throw new Error(`certificate attestation invalid ${attestation.validatorId}`)
  }
}
const certificate = { ...certificateBody, hash: certificateHash, attestations }

writeFileSync(join(outDir, 'first-block-certificate.json'), JSON.stringify(certificate, null, 2), 'utf8')
writeFileSync(
  join(outDir, 'first-block-certificate.md'),
  `# AEN Notary Mainnet Candidate — First Block Certificate

**Status:** candidate / testnet only · **no funds, no token, no public mainnet claim**

- Chain ID: \`${genesis.chainId}\`
- Genesis hash: \`${genesis.hash}\`
- First block height: **1**
- Block hash: \`${block.hash}\`
- Prev hash: \`${block.header.prevHash}\`
- Merkle root: \`${block.header.merkleRoot}\`
- Proposer: \`${block.header.proposer}\`
- Validator set hash: \`${block.header.validatorSetHash}\`
- Signatures: **${block.signatures.length}/${validators.items.length}** (quorum ${quorum})
- Timestamp: \`${block.header.timestamp}\`
- Certificate hash: \`${certificateHash}\`

## Validators

${certificateBody.validators.map((validator) => `- \`${validator.validatorId}\` · ${validator.name} · node \`${validator.nodeId}\``).join('\n')}

## Verify

\`\`\`bash
curl ${rpc}/blocks/1
curl ${rpc}/validators
\`\`\`

Verify each Ed25519 signature over the block hash against the public key, and the certificate attestations over \`${certificateHash}\`.

## Boundary

This network is isolated from the AEN Work Engine testnet and the fiat sandbox. It holds no user funds, has no token and is not publicly reachable. A public mainnet requires independent hosting, external audit, key custody, monitoring and legal review.
`,
  'utf8',
)
console.log(`[mainnet:certify] block 1 certified: ${block.hash}`)
console.log(`[mainnet:certify] signatures ${block.signatures.length}/${validators.items.length}, quorum ${quorum}`)
console.log(`[mainnet:certify] certificate ${join(outDir, 'first-block-certificate.json')}`)
console.log(`[mainnet:certify] hash ${certificateHash}`)
