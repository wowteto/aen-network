export type NodeLevel = 1 | 2 | 3 | 4

export interface BondCommitment {
  amountMinor: number
  currency: string
  referenceHash: string | null
  status: 'declared' | 'held' | 'released'
}

export interface NodeRecord {
  id: string
  name: string
  operator: string
  level: NodeLevel
  status: 'applied' | 'active' | 'suspended' | 'rejected'
  publicKey?: string
  validatorId?: string
  capabilities: string[]
  bond?: BondCommitment
  appliedAt: string
  approvedAt?: string
  notes?: string
  source?: 'genesis' | 'registry'
}

export interface Validator {
  id: string
  nodeId: string
  publicKey: string
  name: string
  source: 'genesis' | 'registry'
}

export type TxType = 'notary.event' | 'node.apply' | 'node.approve' | 'node.bond'

export interface ChainTx {
  id: string
  type: TxType
  entityType?: string
  entityId?: string
  eventType?: string
  payload: Record<string, unknown>
  payloadHash: string
  actorType?: string | null
  actorId?: string | null
  submitter?: string | null
  createdAt: string
}

export interface BlockHeader {
  chainId: string
  height: number
  prevHash: string
  merkleRoot: string
  txCount: number
  proposer: string
  validatorSetHash: string
  timestamp: string
}

export interface ValidatorSignature {
  validatorId: string
  signature: string
}

export interface SignedBlock {
  header: BlockHeader
  hash: string
  txs: ChainTx[]
  signatures: ValidatorSignature[]
}

export interface GenesisConfig {
  chainId: string
  protocol: string
  createdAt: string
  blockIntervalMs: number
  checkpointEvery: number
  produceEmptyBlocks: boolean
  nodes: NodeRecord[]
  hash: string
}

export interface PeerStatus {
  url: string
  id: string | null
  height: number | null
  online: boolean
  error?: string
}

export interface ChainStats {
  chain: string
  mode: string
  chainId: string
  nativeToken: null
  gasToken: 'none'
  gasSponsored: true
  blocks: number
  height: number
  headHash: string
  anchoredEvents: number
  pendingEvents: number
  validators: number
  quorum: number
  checkpointHeight: number
  nodeLevels: Record<string, number>
  note: string
}
