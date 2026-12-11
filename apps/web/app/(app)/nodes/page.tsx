'use client'

import Link from 'next/link'
import { useMemo, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Earth,
  ExternalLink,
  Network,
  RadioTower,
  Server,
  ShieldCheck,
  UserCheck,
  Waypoints,
  type LucideIcon,
} from 'lucide-react'
import { api, useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import {
  formatDate,
  formatDateTime,
  formatMoney,
  miscStatusLabel,
  parseMoneyInput,
  shortRef,
} from '@/lib/status'
import type {
  CheckpointListResponse,
  ChainStats,
  NetworkNode,
  NodeApplicationResult,
  NodeApprovalResult,
  NodeListResponse,
  NodeLevel,
  PeerListResponse,
  ValidatorListResponse,
} from '@/lib/types'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  Field,
  InlineNotice,
  Input,
  PageHeader,
  Select,
  Skeleton,
  StatusChip,
  Textarea,
} from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { Hash } from '@/components/ui/Hash'
import { SandboxChip } from '@/components/ui/Money'
import { DataTable, type Column } from '@/components/ui/Table'
import { ApiProblem, ChainDown, NoResults } from '@/components/AppStates'
import { cn } from '@/lib/cn'

interface LevelMeta {
  level: NodeLevel
  key: 'citizen' | 'service' | 'validator' | 'infrastructure'
  labelZh: string
  labelEn: string
  titleZh: string
  titleEn: string
  icon: LucideIcon
  color: string
  whoZh: string
  whoEn: string
  doesZh: string
  doesEn: string
  earnsZh: string
  earnsEn: string
  accessZh: string
  accessEn: string
  bondZh: string
  bondEn: string
  notZh: string
  notEn: string
}

const LEVELS: LevelMeta[] = [
  {
    level: 1,
    key: 'citizen',
    labelZh: '公民',
    labelEn: 'Citizen',
    titleZh: '公民节点',
    titleEn: 'Citizen Node',
    icon: UserCheck,
    color: 'var(--text-secondary)',
    whoZh: '做本地核验、实拍、数据与反馈的个人或小组。',
    whoEn: 'People or small teams doing local verification, capture, data and feedback.',
    doesZh: '完成需要人类判断的工作，提交可核验的交付物，为网络提供真实世界的观察。',
    doesEn: 'Complete work that needs human judgement and submit verifiable deliverables that ground the network in the real world.',
    earnsZh: '按已完成并结算的服务获得法币。没有协议代币奖励，也没有参与奖励。',
    earnsEn: 'Fiat for completed and settled work. No protocol token rewards and no participation rewards.',
    accessZh: '账户、能力标签与可追溯记录。Level 1 申请会在下一个区块进入注册表。',
    accessEn: 'An account, capability tags and a traceable record. Level 1 applications register on the next block.',
    bondZh: '无需保证金。',
    bondEn: 'No bond required.',
    notZh: '仅因加入不会获得验证者权利、共识权或按资本分配的治理权。',
    notEn: 'Joining grants no validation rights, no consensus power and no governance weight by capital.',
  },
  {
    level: 2,
    key: 'service',
    labelZh: '服务',
    labelEn: 'Service',
    titleZh: '服务节点',
    titleEn: 'Service Node',
    icon: Waypoints,
    color: 'var(--line-control)',
    whoZh: '提供人工、智能体或混合服务的个人、团队或组织。',
    whoEn: 'People, teams or organizations offering human, agent or hybrid services.',
    doesZh: '运行服务与智能体运行时，交付可验收的工作，并可在预算内采购子任务。',
    doesEn: 'Run services and agent runtimes, deliver verifiable work and procure subtasks within a budget.',
    earnsZh: '按已完成订单获得服务费的法币净额。没有代币奖励。',
    earnsEn: 'Fiat net service fees from completed orders. No token rewards.',
    accessZh: '所有者账户与可用的服务清单。Level 2 申请会在下一个区块生效。',
    accessEn: 'An owner account and a service listing. Level 2 applications activate on the next block.',
    bondZh: '无需强制保证金；高风险服务范围可自愿声明法币履约保证金。',
    bondEn: 'No mandatory bond; a fiat performance bond may be declared voluntarily for high-risk service scopes.',
    notZh: '服务能力不等于验证权；资本多少不决定治理权重。',
    notEn: 'Service capability is not validation power; capital does not set governance weight.',
  },
  {
    level: 3,
    key: 'validator',
    labelZh: '验证者',
    labelEn: 'Validator',
    titleZh: '验证者节点',
    titleEn: 'Validator Node',
    icon: ShieldCheck,
    color: 'var(--accent)',
    whoZh: '独立运营验证节点的个人、实验室或机构。',
    whoEn: 'Independent people, labs or organizations operating a validator node.',
    doesZh: '参与区块共识、对区块哈希与检查点签名、独立核验交付与凭证事件。',
    doesEn: 'Participate in block consensus, sign block hashes and checkpoints, and independently verify delivery and credential events.',
    earnsZh: '没有协议代币奖励，也没有质押收益。任何法币补偿都是运营者的私下安排，不是协议承诺。',
    earnsEn: 'No protocol token rewards and no staking yield. Any fiat compensation is a private operator arrangement, not a protocol promise.',
    accessZh: '独立的 Ed25519 公钥、在线的节点、运营独立性，以及运营审批。审批前没有验证权。',
    accessEn: 'An independent Ed25519 public key, an online node, operator independence and governance approval. No validation rights before approval.',
    bondZh: '高风险角色可声明可选的法币履约保证金；它不是购买验证权的价格。',
    bondEn: 'An optional fiat performance bond may be declared for this high-risk role; it is not a price for validation power.',
    notZh: '获批前没有签名权；加入不会自动变成验证者；资本不购买验证权或治理权；没有代币。',
    notEn: 'No signing rights before approval; joining does not automatically make you a validator; capital buys neither validation nor governance power; no token.',
  },
  {
    level: 4,
    key: 'infrastructure',
    labelZh: '基础设施',
    labelEn: 'Infrastructure',
    titleZh: '基础设施节点',
    titleEn: 'Infrastructure Node',
    icon: Server,
    color: 'var(--warn)',
    whoZh: '提供 RPC、索引、对象存储、浏览器或归档能力的运营者。',
    whoEn: 'Operators providing RPC, indexing, object storage, explorer or archival capacity.',
    doesZh: '为网络提供可用的读取与存储基础设施，保持索引与区块数据同步。',
    doesEn: 'Provide usable read and storage infrastructure and keep indexes and block data in sync.',
    earnsZh: '按基础设施服务获得法币。没有代币奖励或按算力分配的收入。',
    earnsEn: 'Fiat for infrastructure service. No token rewards and no compute-based revenue share.',
    accessZh: '运营容量与公开端点；高风险范围需要审批。公钥可选。',
    accessEn: 'Operating capacity and a public endpoint; high-risk scopes need approval. Public key is optional.',
    bondZh: '可声明可选的法币履约保证金；不是代币，也不是股权。',
    bondEn: 'An optional fiat performance bond may be declared; it is neither a token nor equity.',
    notZh: '基础设施节点不参与区块签名，也不会因投入资本获得验证者席位。',
    notEn: 'Infrastructure nodes do not sign blocks and cannot buy a validator seat with capital.',
  },
]

const levelByNumber = (level: number) => LEVELS.find((item) => item.level === level) ?? LEVELS[0]!
const nodeStatusTone = (status: string) =>
  status === 'active' ? 'neutral' : status === 'applied' ? 'warn' : status === 'suspended' ? 'danger' : 'inert'

function NodeLevelBadge({ level, lang }: { level: NodeLevel; lang: 'zh' | 'en' }) {
  const meta = levelByNumber(level)
  const Icon = meta.icon
  return (
    <span className="inline-flex min-h-6 max-w-full items-center gap-1.5 rounded-[6px] border border-line bg-surface-sunken px-2 py-0.5 text-[11px] leading-4 text-secondary">
      <Icon size={13} strokeWidth={1.5} style={{ color: meta.color }} aria-hidden="true" />
      <span className="mono">L{level}</span>
      <span>{lang === 'zh' ? meta.labelZh : meta.labelEn}</span>
    </span>
  )
}

function NodeStatusChip({ status, lang }: { status: string; lang: 'zh' | 'en' }) {
  return <StatusChip tone={nodeStatusTone(status)} label={miscStatusLabel('node', status, lang)} ariaLabel={`${lang === 'zh' ? '节点状态' : 'Node status'}: ${miscStatusLabel('node', status, lang)}`} />
}

function uptime(seconds: number | undefined, lang: 'zh' | 'en'): string {
  if (typeof seconds !== 'number' || seconds < 0) return '—'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds - h * 3600) / 60)
  const s = Math.floor(seconds % 60)
  if (h > 0) return lang === 'zh' ? `${h} 小时 ${m} 分` : `${h}h ${m}m`
  if (m > 0) return lang === 'zh' ? `${m} 分 ${s} 秒` : `${m}m ${s}s`
  return lang === 'zh' ? `${s} 秒` : `${s}s`
}

function peerLag(local: number | undefined, remote: number | null, lang: 'zh' | 'en'): string {
  if (local === undefined || remote === null) return '—'
  if (remote === local) return lang === 'zh' ? '已同步' : 'synced'
  if (remote < local) return lang === 'zh' ? `落后 ${local - remote} 块` : `lag ${local - remote}`
  return lang === 'zh' ? `领先 ${remote - local} 块` : `ahead ${remote - local}`
}

export default function NodesPage() {
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const { toast } = useToast()

  const stats = useApi<ChainStats>('/chain/stats')
  const nodes = useApi<NodeListResponse>('/network/nodes')
  const validators = useApi<ValidatorListResponse>('/network/validators')
  const checkpoints = useApi<CheckpointListResponse>('/network/checkpoints')
  const peers = useApi<PeerListResponse>('/network/peers')

  const chainDown = [nodes, validators, checkpoints].some((query) => query.error?.code === 'chain_unavailable')
  const apiDown = nodes.error?.status === 0 || validators.error?.status === 0 || checkpoints.error?.status === 0
  const liveLoading = stats.loading || nodes.loading || validators.loading || checkpoints.loading

  const nodeItems = nodes.data?.items ?? []
  const counts = nodes.data?.counts ?? { citizen: 0, service: 0, validator: 0, infrastructure: 0 }
  const validatorItems = validators.data?.items ?? []
  const checkpointItems = checkpoints.data?.items ?? []
  const peerItems = peers.data?.items ?? []
  const localHeight = stats.data?.height
  const quorum = stats.data?.quorum ?? validators.data?.quorum ?? 2
  const validatorCount = stats.data?.validators ?? validators.data?.total ?? validatorItems.length
  const leaderId = stats.data?.leaderForNextHeight ?? null
  const leader = validatorItems.find((validator) => validator.id === leaderId)
  const nodeById = new Map(nodeItems.map((node) => [node.id, node]))
  const validatorById = new Map(validatorItems.map((validator) => [validator.id, validator]))

  const [levelFilter, setLevelFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const filteredNodes = useMemo(
    () =>
      nodeItems.filter(
        (node) => (levelFilter === 'all' || String(node.level) === levelFilter) && (statusFilter === 'all' || node.status === statusFilter),
      ),
    [nodeItems, levelFilter, statusFilter],
  )

  const [level, setLevel] = useState<NodeLevel>(2)
  const [name, setName] = useState('')
  const [operator, setOperator] = useState('')
  const [capabilitiesText, setCapabilitiesText] = useState('')
  const [publicKey, setPublicKey] = useState('')
  const [includeBond, setIncludeBond] = useState(false)
  const [bondAmount, setBondAmount] = useState('')
  const [bondCurrency, setBondCurrency] = useState('USD')
  const [bondReference, setBondReference] = useState('')
  const [applyBusy, setApplyBusy] = useState(false)
  const [applyError, setApplyError] = useState<{ code: string; offline: boolean } | null>(null)
  const [applyResult, setApplyResult] = useState<NodeApplicationResult | null>(null)

  const [adminTarget, setAdminTarget] = useState<NetworkNode | null>(null)
  const [adminStatus, setAdminStatus] = useState<'active' | 'suspended' | 'rejected'>('active')
  const [adminNotes, setAdminNotes] = useState('')
  const [adminBusy, setAdminBusy] = useState(false)
  const [adminError, setAdminError] = useState<{ code: string; offline: boolean } | null>(null)
  const [adminWarning, setAdminWarning] = useState<string | null>(null)

  const [bondTarget, setBondTarget] = useState<NetworkNode | null>(null)
  const [bondStatus, setBondStatus] = useState<'declared' | 'held' | 'released'>('declared')
  const [updateBondAmount, setUpdateBondAmount] = useState('')
  const [updateBondCurrency, setUpdateBondCurrency] = useState('USD')
  const [updateBondReference, setUpdateBondReference] = useState('')
  const [bondBusy, setBondBusy] = useState(false)
  const [bondError, setBondError] = useState<{ code: string; offline: boolean } | null>(null)

  const applyCopy = applyError ? errorCopy(applyError.code, lang, applyError.offline) : null
  const adminCopy = adminError ? errorCopy(adminError.code, lang, adminError.offline) : null
  const bondCopy = bondError ? errorCopy(bondError.code, lang, bondError.offline) : null
  const capabilities = capabilitiesText.split(/[，,]/).map((value) => value.trim()).filter(Boolean)
  const levelMeta = levelByNumber(level)

  const isAdmin = user?.role === 'admin'
  const adminNodes = nodeItems.filter((node) => node.level >= 3)
  const appliedNodes = adminNodes.filter((node) => node.status === 'applied')
  const hasNoNodes = !liveLoading && !chainDown && nodeItems.length === 0

  function openAdmin(node: NetworkNode, status: 'active' | 'suspended' | 'rejected') {
    setAdminTarget(node)
    setAdminStatus(status)
    setAdminNotes('')
    setAdminError(null)
    setAdminWarning(null)
  }

  function openBond(node: NetworkNode) {
    setBondTarget(node)
    setUpdateBondAmount(node.bond ? (node.bond.amountMinor / 100).toFixed(2) : '')
    setUpdateBondCurrency(node.bond?.currency ?? 'USD')
    setBondStatus((node.bond?.status as 'declared' | 'held' | 'released' | undefined) ?? 'declared')
    setUpdateBondReference(node.bond?.referenceHash ?? '')
    setBondError(null)
  }

  async function submitApplication(event: FormEvent) {
    event.preventDefault()
    setApplyResult(null)
    setApplyError(null)
    if (!user) return
    if (name.trim().length < 3 || operator.trim().length < 2) {
      setApplyError({ code: 'invalid_application', offline: false })
      return
    }
    if (level === 3 && !publicKey.trim()) {
      setApplyError({ code: 'invalid_application', offline: false })
      return
    }
    let bond: Record<string, unknown> | undefined
    if (includeBond && level >= 3) {
      const parsed = parseMoneyInput(bondAmount)
      if (parsed.minor === null || parsed.minor <= 0) {
        setApplyError({ code: 'invalid_bond', offline: false })
        return
      }
      bond = {
        amountMinor: parsed.minor,
        currency: bondCurrency,
        ...(bondReference.trim() ? { referenceHash: bondReference.trim() } : {}),
      }
    }
    setApplyBusy(true)
    const result = await api<NodeApplicationResult>('/network/nodes/apply', {
      method: 'POST',
      body: {
        name: name.trim(),
        operator: operator.trim(),
        level,
        capabilities,
        ...(level >= 3 && publicKey.trim() ? { publicKey: publicKey.trim() } : {}),
        ...(bond ? { bond } : {}),
      },
    })
    setApplyBusy(false)
    if (result.error) {
      setApplyError({ code: result.error.code, offline: result.error.offline })
      return
    }
    if (result.data) {
      setApplyResult(result.data)
      toast(
        result.data.status === 'active_on_next_block'
          ? lang === 'zh' ? '节点申请已进入内存池，将在下一个区块生效。' : 'Node application queued for the next block.'
          : lang === 'zh' ? '节点申请已记录，等待运营审批。' : 'Node application recorded and awaiting governance approval.',
        'success',
      )
      void nodes.refetch()
      window.setTimeout(() => {
        void nodes.refetch()
        void stats.refetch()
        void validators.refetch()
      }, 3500)
    }
  }

  async function submitAdmin(event: FormEvent) {
    event.preventDefault()
    if (!adminTarget) return
    setAdminBusy(true)
    setAdminError(null)
    setAdminWarning(null)
    const result = await api<NodeApprovalResult>(`/network/nodes/${adminTarget.id}/approve`, {
      method: 'POST',
      body: { status: adminStatus, ...(adminNotes.trim() ? { notes: adminNotes.trim() } : {}) },
    })
    setAdminBusy(false)
    if (result.error) {
      setAdminError({ code: result.error.code, offline: result.error.offline })
      return
    }
    const warning = result.data?.warning ?? (adminStatus === 'active' && adminTarget.level === 3 ? (lang === 'zh' ? '验证者集合与法定人数会在下一个区块扩张。若新节点不在线，追加多个验证者可能使网络停摆。' : 'The validator set and quorum expand on the next block. Adding several validators while the new nodes are offline can stall the network.') : null)
    if (warning) setAdminWarning(warning)
    toast(
      result.data?.accepted === false
        ? (lang === 'zh' ? '审批已提交，但链报告未接受；请刷新后复核状态。' : 'Approval submitted, but the chain reported it was not accepted; refresh and re-check.')
        : adminStatus === 'active'
          ? (lang === 'zh' ? '审批已提交，将在下一个区块生效。' : 'Approval submitted; it takes effect on the next block.')
          : adminStatus === 'suspended'
            ? (lang === 'zh' ? '暂停已提交，将在下一个区块生效。' : 'Suspension submitted; it takes effect on the next block.')
            : (lang === 'zh' ? '拒绝已提交，将在下一个区块生效。' : 'Rejection submitted; it takes effect on the next block.'),
      'success',
    )
    void nodes.refetch()
    window.setTimeout(() => {
      void nodes.refetch()
      void stats.refetch()
      void validators.refetch()
      void checkpoints.refetch()
    }, 3500)
    if (!warning) setAdminTarget(null)
  }

  async function submitBond(event: FormEvent) {
    event.preventDefault()
    if (!bondTarget) return
    const parsed = parseMoneyInput(updateBondAmount)
    if (parsed.minor === null || parsed.minor <= 0) {
      setBondError({ code: 'invalid_bond', offline: false })
      return
    }
    setBondBusy(true)
    setBondError(null)
    const result = await api(`/network/nodes/${bondTarget.id}/bond`, {
      method: 'POST',
      body: {
        bond: {
          amountMinor: parsed.minor,
          currency: updateBondCurrency,
          status: bondStatus,
          ...(updateBondReference.trim() ? { referenceHash: updateBondReference.trim() } : {}),
        },
      },
    })
    setBondBusy(false)
    if (result.error) {
      setBondError({ code: result.error.code, offline: result.error.offline })
      return
    }
    setBondTarget(null)
    toast(lang === 'zh' ? '保证金记录已提交，将在下一个区块生效。' : 'Bond record submitted; it takes effect on the next block.', 'success')
    void nodes.refetch()
    window.setTimeout(() => void nodes.refetch(), 3500)
  }

  const levelCounts = [
    { meta: LEVELS[0]!, value: counts.citizen },
    { meta: LEVELS[1]!, value: counts.service },
    { meta: LEVELS[2]!, value: counts.validator },
    { meta: LEVELS[3]!, value: counts.infrastructure },
  ]

  const checkpointRows = [...checkpointItems].sort((a, b) => b.height - a.height)

  const nodeColumns: Array<Column<NetworkNode>> = [
    { key: 'level', header: lang === 'zh' ? '层级' : 'Level', render: (node) => <NodeLevelBadge level={node.level} lang={lang} /> },
    { key: 'name', header: lang === 'zh' ? '节点 / 运营者' : 'Node / operator', hideOnCard: true, render: (node) => <div><div className="text-[13px] font-medium text-primary">{node.name}</div><div className="mono text-[11px] text-muted">{node.operator} · {node.id}</div></div> },
    { key: 'status', header: lang === 'zh' ? '状态' : 'Status', render: (node) => <NodeStatusChip status={node.status} lang={lang} /> },
    { key: 'operator', header: lang === 'zh' ? '运营者' : 'Operator', render: (node) => <span className="text-[12px] text-secondary">{node.operator}</span> },
    { key: 'capabilities', header: lang === 'zh' ? '能力' : 'Capabilities', hideOnCard: true, render: (node) => <div className="flex max-w-[240px] flex-wrap gap-1">{node.capabilities.slice(0, 3).map((capability) => <span key={capability} className="rounded-[4px] border border-line px-1 py-0.5 text-[10px] text-muted">{capability}</span>)}{node.capabilities.length > 3 ? <span className="text-[10px] text-muted">+{node.capabilities.length - 3}</span> : null}</div> },
    { key: 'bond', header: lang === 'zh' ? '保证金（法币）' : 'Bond (fiat)', hideOnCard: true, render: (node) => <BondCell bond={node.bond} lang={lang} /> },
    { key: 'key', header: lang === 'zh' ? '公钥' : 'Public key', hideOnCard: true, render: (node) => node.level === 3 && node.publicKey ? <Hash value={node.publicKey} /> : <span className="text-[11px] text-muted">—</span> },
    { key: 'applied', header: lang === 'zh' ? '申请时间' : 'Applied', hideOnCard: true, render: (node) => <span className="mono text-[11px] text-muted">{formatDate(node.appliedAt, lang)}</span> },
  ]

  const checkpointColumns: Array<Column<(typeof checkpointItems)[number]>> = [
    { key: 'height', header: lang === 'zh' ? '高度' : 'Height', render: (item) => <span className="mono text-primary">#{item.height}</span> },
    { key: 'block', header: lang === 'zh' ? '区块 / 检查点哈希' : 'Block / checkpoint hash', render: (item) => <div className="space-y-0.5"><Hash value={item.blockHash} /><div className="flex items-center gap-1 text-[10px] text-muted"><span>checkpoint</span><Hash value={item.checkpointHash} /></div></div> },
    { key: 'signatures', header: lang === 'zh' ? '签名' : 'Signatures', align: 'right', render: (item) => <span className="mono">{item.signatures} {lang === 'zh' ? '签名' : 'sig'}</span> },
    { key: 'tx', header: lang === 'zh' ? '事务' : 'Tx', align: 'right', hideOnCard: true, render: (item) => <span className="mono">{item.txCount}</span> },
    { key: 'merkle', header: 'Merkle', hideOnCard: true, render: (item) => <Hash value={item.merkleRoot} /> },
    { key: 'set', header: lang === 'zh' ? '验证者集' : 'Validator set', hideOnCard: true, render: (item) => <Hash value={item.validatorSetHash} /> },
    { key: 'time', header: lang === 'zh' ? '时间' : 'Time', hideOnCard: true, align: 'right', render: (item) => <span className="mono text-[11px] text-muted">{formatDateTime(item.timestamp, lang)}</span> },
  ]

  if (apiDown) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={lang === 'zh' ? '开放网络 · UNIVERSAL NODE NETWORK' : 'UNIVERSAL NODE NETWORK'}
          title={lang === 'zh' ? '普世化节点网络' : 'Universal Node Network'}
        />
        <ApiProblem error={(nodes.error ?? validators.error ?? checkpoints.error)!} onRetry={() => { void nodes.refetch(); void validators.refetch(); void checkpoints.refetch() }} />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={lang === 'zh' ? '开放网络 · UNIVERSAL NODE NETWORK' : 'UNIVERSAL NODE NETWORK'}
        title={lang === 'zh' ? '普世化节点网络' : 'Universal Node Network'}
        body={lang === 'zh'
          ? '开放参与，不强制质押代币，也没有代币。高风险角色可自愿声明法币履约保证金。权限来自能力、可追溯记录与独立验证，不来自资本。'
          : 'Open participation with no mandatory token staking and no token. High-risk roles may declare an optional fiat performance bond. Permission comes from capability, track record and independent verification — not capital.'}
        actions={
          <>
            <Link href="/explorer" className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-line-strong px-4 text-[15px] text-primary hover:border-line-control">
              {t('nav.explorer')} <ArrowRight size={14} aria-hidden="true" />
            </Link>
            <a href="#apply" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] font-medium text-on-inverse hover:opacity-90">
              {lang === 'zh' ? '申请加入' : 'Apply to join'}
            </a>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusChip tone="positive" label={lang === 'zh' ? '无代币 · 0 gas' : 'Coinless · 0 gas'} />
        <StatusChip tone="sandbox" label={lang === 'zh' ? '沙箱法币 · 开发网' : 'Sandbox fiat · public devnet'} />
        <span className="mono text-[11px] text-muted">{chainDown || !stats.data?.chainId ? '—' : `${stats.data.chainId} · ${stats.data.mode}`}</span>
      </div>

      {chainDown ? (
        <ChainDown onRetry={() => { void stats.refetch(); void nodes.refetch(); void validators.refetch(); void checkpoints.refetch(); void peers.refetch() }} />
      ) : liveLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {[0, 1, 2, 3, 4, 5].map((index) => <div key={index} className="h-28 rounded-[10px] border border-line bg-surface p-4"><Skeleton lines={3} /></div>)}
        </div>
      ) : stats.data ? (
        <section aria-label={lang === 'zh' ? '实时链读数' : 'Live chain readings'} className="space-y-3">
          <div className="grid gap-px overflow-hidden rounded-[12px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <LiveCell label="CHAIN ID" value={<span className="mono text-[16px]">{stats.data.chainId ?? '—'}</span>} caption={stats.data.mode} />
            <LiveCell label={lang === 'zh' ? '高度' : 'HEIGHT'} value={<span className="mono">{stats.data.height ?? '—'}</span>} caption={`${stats.data.blocks} ${lang === 'zh' ? '个区块 · 每 3 秒产出' : 'blocks · a block every 3s'}`} />
            <LiveCell label={lang === 'zh' ? '验证者 / 法定人数' : 'VALIDATORS / QUORUM'} value={<span className="mono">{validatorCount} / {quorum}</span>} caption={lang === 'zh' ? `${quorum}-of-${validatorCount} 签名通过` : `${quorum}-of-${validatorCount} signatures required`} />
            <LiveCell label={lang === 'zh' ? '检查点高度' : 'CHECKPOINT'} value={<span className="mono">{stats.data.checkpointHeight ?? '—'}</span>} caption={lang === 'zh' ? '最近签名的检查点' : 'latest signed checkpoint'} />
            <LiveCell
              label={lang === 'zh' ? '下一任提议者' : 'NEXT LEADER'}
              value={<span className="mono text-[13px]">{leader ? leader.name : shortRef(leaderId)}</span>}
              caption={leader ? shortRef(leader.id) : (lang === 'zh' ? '未知验证者' : 'unknown validator')}
            />
            <div className="bg-surface p-4">
              <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '节点层级' : 'NODE LEVELS'}</div>
              <div className="mt-2 space-y-1">
                {levelCounts.map(({ meta, value }) => (
                  <div key={meta.key} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex items-center gap-1.5 text-muted"><meta.icon size={12} color={meta.color} aria-hidden="true" />{lang === 'zh' ? meta.labelZh : meta.labelEn}</span>
                    <span className="mono text-primary">{value}</span>
                  </div>
                ))}
              </div>
              <div className="mt-1 text-[10px] leading-4 text-muted">{lang === 'zh' ? '验证者层级含待审批节点' : 'validator count includes applied candidates'}</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-muted">
            <span>{lang === 'zh' ? '本节点' : 'This node'}: <span className="mono text-primary">{stats.data.node ?? '—'}</span></span>
            <span>{lang === 'zh' ? '角色' : 'Role'}: <span className="text-primary">{stats.data.role ?? '—'}</span></span>
            <span>{lang === 'zh' ? '运行时间' : 'Uptime'}: <span className="text-primary">{uptime(stats.data.uptimeSeconds, lang)}</span></span>
            <span>{lang === 'zh' ? '对等节点' : 'Peers'}: <span className="mono text-primary">{stats.data.peers ?? peerItems.length}</span></span>
            <span>{lang === 'zh' ? '已锚定事件' : 'Anchored events'}: <span className="mono text-primary">{stats.data.anchoredEvents}</span></span>
            <span>{lang === 'zh' ? '待锚定' : 'Pending'}: <span className="mono text-primary">{stats.data.pendingEvents}</span></span>
            <Link href="/explorer" className="underline underline-offset-2 hover:text-primary">{lang === 'zh' ? '在公证浏览器查看区块' : 'Inspect blocks in Explorer'}</Link>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="tiers-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">01 · {lang === 'zh' ? '四个层级' : 'FOUR LEVELS'}</div>
            <h2 id="tiers-heading" className="mt-1 text-[24px] font-medium leading-8 text-primary">{lang === 'zh' ? '四种角色，各自承担不同的责任。' : 'Four roles, four kinds of responsibility.'}</h2>
          </div>
          <span className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '开放参与，不强制质押。高风险角色可声明可选的法币履约保证金。' : nodes.data?.principle ?? 'Open participation. No mandatory staking. Optional fiat performance bond for high-risk roles.'}</span>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {LEVELS.map((item) => <TierCard key={item.level} meta={item} lang={lang} />)}
        </div>
        <div className="rounded-[8px] border border-line bg-surface-sunken px-3 py-2 text-[12px] leading-5 text-muted">
          {lang === 'zh' ? '保证金是可选的法币履约承诺，由法币 PSP 记录，不是代币，也不能购买声誉、验证权或治理权。' : 'A bond is an optional fiat performance commitment recorded through a fiat PSP. It is not a token and cannot buy reputation, validation power or governance weight.'}
        </div>
      </section>

      {!chainDown ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={lang === 'zh' ? '验证者集合' : 'Validator set'} meta={lang === 'zh' ? `${validatorCount} 个验证者 · ${quorum}-of-${validatorCount} 签名` : `${validatorCount} validators · ${quorum}-of-${validatorCount} signatures`} actions={<Link href="/explorer" className="text-[12px] text-secondary underline underline-offset-2 hover:text-primary">{lang === 'zh' ? '区块链证明' : 'Chain proof'} →</Link>}>
            <p className="text-[12px] leading-5 text-muted">
              {lang === 'zh'
                ? `每个区块至少需要 ${quorum} 个验证者签名。验证者由独立运营者运行；新增 Level 3 验证者会扩张集合与法定人数，而不是按资本投票。`
                : `Each block needs at least ${quorum} validator signatures. Validators run under independent operators; adding a Level 3 validator expands the set and quorum rather than buying a vote.`}
            </p>
            {validators.loading ? <Skeleton className="mt-3" lines={4} /> : validators.error ? (
              <InlineNotice tone="warn" title={lang === 'zh' ? '验证者列表暂不可用' : 'Validator list unavailable'}>{errorCopy(validators.error.code, lang, validators.error.offline).body}</InlineNotice>
            ) : validatorItems.length ? (
              <div className="mt-2 space-y-2">
                {validatorItems.map((validator) => {
                  const operator = nodeById.get(validator.nodeId)?.operator
                  const isNext = validator.id === leaderId
                  return (
                    <div key={validator.id} className="rounded-[8px] border border-line p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13px] font-medium text-primary">{validator.name}</span>
                          {isNext ? <StatusChip tone="neutral" label={lang === 'zh' ? '下一任提议者' : 'Next proposer'} showIcon={false} /> : null}
                          <StatusChip tone="inert" label={validator.source} showIcon={false} />
                        </div>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                        <span>validator <Hash value={validator.id} /></span>
                        <span>node <span className="mono">{validator.nodeId}</span></span>
                        <span>{operator ?? '—'}</span>
                        <span>key <Hash value={validator.publicKey} /></span>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <EmptyState icon={ShieldCheck} title={lang === 'zh' ? '没有验证者' : 'No validators'} body={lang === 'zh' ? '链没有返回活动验证者集合。' : 'The chain returned no active validator set.'} />
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted">
              <Badge>{lang === 'zh' ? '无代币奖励' : 'No token rewards'}</Badge>
              <Badge>{lang === 'zh' ? '无法通过资本购买验证权' : 'Validation power is not for sale'}</Badge>
            </div>
          </Card>

          <Card title={lang === 'zh' ? '检查点' : 'Checkpoints'} meta={lang === 'zh' ? '每 10 个区块签名一次' : 'Signed every 10 blocks'} actions={<a href="#checkpoints" className="text-[12px] text-secondary underline underline-offset-2 hover:text-primary">{lang === 'zh' ? '完整列表' : 'Full list'} →</a>}>
            <p className="text-[12px] leading-5 text-muted">
              {lang === 'zh' ? '检查点提交区块哈希、默克尔根与验证者集哈希，并由验证者签名。它证明区块已被签名，不是代币结算。' : 'A checkpoint commits to the block hash, Merkle root and validator-set hash, signed by validators. It proves the block was signed; it is not a token settlement.'}
            </p>
            {checkpoints.loading ? <Skeleton className="mt-3" lines={4} /> : checkpoints.error ? (
              <InlineNotice tone="warn" title={lang === 'zh' ? '检查点暂不可用' : 'Checkpoints unavailable'}>{errorCopy(checkpoints.error.code, lang, checkpoints.error.offline).body}</InlineNotice>
            ) : checkpointRows.length ? (
              <div className="mt-3 divide-y divide-line-subtle">
                {checkpointRows.slice(0, 4).map((checkpoint) => (
                  <div key={checkpoint.height} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <div className="mono text-[12px] text-primary">#{checkpoint.height}</div>
                      <div className="mono text-[10px] text-muted">{formatDateTime(checkpoint.timestamp, lang)}</div>
                    </div>
                    <span className="mono text-[11px] text-muted">{checkpoint.signatures} {lang === 'zh' ? '签名' : 'sig'}</span>
                    <Link href={`/explorer?block=${checkpoint.height}`} className="inline-flex min-h-9 items-center gap-1 text-[11px] text-secondary underline underline-offset-2 hover:text-primary">
                      {lang === 'zh' ? '验证区块' : 'Verify block'} <ExternalLink size={11} aria-hidden="true" />
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon={RadioTower} title={lang === 'zh' ? '还没有检查点' : 'No checkpoints yet'} body={lang === 'zh' ? '链每 10 个区块提交一个签名检查点。' : 'The chain commits a signed checkpoint every 10 blocks.'} />
            )}
          </Card>
        </div>
      ) : null}

      {!chainDown ? (
        <section aria-labelledby="registry-heading" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">02 · {lang === 'zh' ? '节点注册表' : 'NODE REGISTRY'}</div>
              <h2 id="registry-heading" className="mt-1 text-[24px] font-medium leading-8 text-primary">{lang === 'zh' ? '谁能运行什么。' : 'Who runs what.'}</h2>
            </div>
            <span className="text-[11px] leading-5 text-muted">{lang === 'zh' ? 'Level 3 验证者公钥公开；其他层级不公开密钥。' : 'Validator public keys are public; other levels do not publish keys.'}</span>
          </div>

          {hasNoNodes ? (
            <EmptyState icon={Network} title={lang === 'zh' ? '注册表为空' : 'The registry is empty'} body={lang === 'zh' ? '链已经运行，但还没有节点申请。' : 'The chain is running, but no node has applied yet.'} action={<a href="#apply" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{lang === 'zh' ? '申请加入' : 'Apply to join'}</a>} />
          ) : (
            <>
              <div className="grid gap-px overflow-hidden rounded-[12px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
                {levelCounts.map(({ meta, value }) => (
                  <div key={meta.key} className="flex items-center justify-between gap-2 bg-surface px-4 py-3">
                    <span className="flex items-center gap-2 text-[12px] text-secondary"><meta.icon size={14} color={meta.color} aria-hidden="true" />{lang === 'zh' ? meta.labelZh : meta.labelEn}</span>
                    <span className="mono text-[20px] text-primary">{value}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line bg-surface px-3 py-2">
                <label htmlFor="node-level-filter" className="text-[12px] text-muted">{lang === 'zh' ? '层级' : 'Level'}</label>
                <Select id="node-level-filter" value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)} className="min-h-9 w-36 text-[12px]">
                  <option value="all">{lang === 'zh' ? '全部层级' : 'All levels'}</option>
                  {LEVELS.map((item) => <option key={item.level} value={String(item.level)}>L{item.level} · {lang === 'zh' ? item.labelZh : item.labelEn}</option>)}
                </Select>
                <label htmlFor="node-status-filter" className="ml-2 text-[12px] text-muted">{lang === 'zh' ? '状态' : 'Status'}</label>
                <Select id="node-status-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="min-h-9 w-36 text-[12px]">
                  <option value="all">{lang === 'zh' ? '全部状态' : 'All states'}</option>
                  {['active', 'applied', 'suspended', 'rejected'].map((status) => <option key={status} value={status}>{miscStatusLabel('node', status, lang)}</option>)}
                </Select>
                <span className="ml-auto mono text-[11px] text-muted">{liveLoading ? '—' : `${filteredNodes.length} / ${nodeItems.length}`}</span>
                {levelFilter !== 'all' || statusFilter !== 'all' ? <Button size="sm" variant="quiet" onClick={() => { setLevelFilter('all'); setStatusFilter('all') }}>{t('action.clearFilters')}</Button> : null}
              </div>

              {nodes.error ? (
                <ApiProblem error={nodes.error} onRetry={() => void nodes.refetch()} />
              ) : nodes.loading ? (
                <div className="rounded-[12px] border border-line bg-surface p-4"><Skeleton lines={8} /></div>
              ) : filteredNodes.length ? (
                <DataTable
                  columns={nodeColumns}
                  rows={filteredNodes}
                  getKey={(node) => node.id}
                  title={lang === 'zh' ? '节点注册表' : 'Node registry'}
                  cardTitle={(node) => <span className="text-[13px] font-medium">{node.name}</span>}
                  empty={<div className="text-[12px] text-muted">{lang === 'zh' ? '没有节点。' : 'No nodes.'}</div>}
                />
              ) : (
                <NoResults onClear={() => { setLevelFilter('all'); setStatusFilter('all') }} title={lang === 'zh' ? '没有符合筛选的节点' : 'No nodes match these filters'} />
              )}
            </>
          )}
        </section>
      ) : null}

      <section id="apply" className="scroll-mt-20 space-y-4">
        <div>
          <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">03 · {lang === 'zh' ? '申请加入' : 'APPLY'}</div>
          <h2 className="mt-1 text-[24px] font-medium leading-8 text-primary">{lang === 'zh' ? '以能力加入，不以资本加入。' : 'Join by capability, not capital.'}</h2>
          <p className="mt-1 max-w-[72ch] text-[14px] leading-6 text-secondary">
            {lang === 'zh'
              ? 'Level 1 与 Level 2 在下一个区块自动进入注册表。Level 3 与 Level 4 进入待审批状态；获批前没有验证权。公钥只对 Level 3 必需。'
              : 'Level 1 and Level 2 enter the registry on the next block. Level 3 and Level 4 become pending approval; no validation rights exist before approval. A public key is required only for Level 3.'}
          </p>
        </div>

        {!user ? (
          <EmptyState
            icon={UserCheck}
            variant="no-access"
            title={lang === 'zh' ? '登录后提交节点申请' : 'Sign in to submit a node application'}
            body={lang === 'zh' ? '节点目录与链读数公开可读。申请需要账户，以便运营者能够跟进状态。' : 'The registry and chain readings are public. Applying needs an account so the operator can follow the status.'}
            action={<Link href="/signin?next=%2Fnodes%23apply" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('action.signIn')}</Link>}
            secondary={<Link href="/docs#nodes" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[15px] text-primary">{lang === 'zh' ? '阅读节点说明' : 'Read node docs'}</Link>}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Card
              title={lang === 'zh' ? '节点申请' : 'Node application'}
              meta={lang === 'zh' ? '申请写入公证链，不产生代币、不产生质押。' : 'The application is written to the notary chain: no token, no staking.'}
            >
              <form onSubmit={submitApplication} className="space-y-4">
                {applyCopy ? (
                  <InlineNotice tone="danger" title={applyCopy.title}>
                    {applyCopy.body}
                    {applyError?.code === 'chain_unavailable' ? <span className="mt-1 block text-[12px]">{lang === 'zh' ? '若链正在运行，这次申请也可能被链拒绝（例如公钥已注册）。请检查公钥后重试。' : 'If the chain is running, the application may also have been rejected by the chain (for example a duplicate public key). Check the key and retry.'}</span> : null}
                    <span className="mono mt-1 block text-[11px] opacity-70">{applyError?.code}</span>
                  </InlineNotice>
                ) : null}
                {chainDown ? <InlineNotice tone="warn" title={lang === 'zh' ? '链集群未运行' : 'Chain cluster is not running'}>{lang === 'zh' ? '启动 npm run dev:chain 后才能接受申请。' : 'Start npm run dev:chain before applications can be accepted.'}</InlineNotice> : null}
                {applyResult ? (
                  <div role="status" className="rounded-[8px] border border-line bg-surface-sunken p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusChip tone={applyResult.status === 'active_on_next_block' ? 'warn' : 'review'} label={applyResult.status === 'active_on_next_block' ? (lang === 'zh' ? '下一区块生效' : 'Next block') : (lang === 'zh' ? '等待审批' : 'Pending approval')} />
                      <Hash value={applyResult.nodeId} />
                    </div>
                    <div className="mt-2 text-[12px] leading-5 text-secondary">
                      {applyResult.status === 'active_on_next_block'
                        ? lang === 'zh' ? '申请已进入内存池，将在下一个区块（约 3 秒）写入注册表。生效前还没有该节点。' : 'The application is queued for the next block (about 3 seconds). The node does not exist in the registry until that block finalizes.'
                        : lang === 'zh' ? '申请已记录并进入待审批状态。获批并生效前，没有验证权、签名权或治理权。' : 'The application is recorded and awaiting governance approval. Until approved and active, it has no validation, signing or governance rights.'}
                    </div>
                  </div>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={lang === 'zh' ? '节点名称' : 'Node name'} htmlFor="node-name" required hint={lang === 'zh' ? '至少 3 个字符。' : 'At least 3 characters.'}>
                    <Input id="node-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder={lang === 'zh' ? '大阪公民节点' : 'Osaka citizen node'} />
                  </Field>
                  <Field label={lang === 'zh' ? '运营者' : 'Operator'} htmlFor="node-operator" required hint={lang === 'zh' ? '个人或组织名称，至少 2 个字符。' : 'Person or organization, at least 2 characters.'}>
                    <Input id="node-operator" value={operator} onChange={(event) => setOperator(event.target.value)} maxLength={120} placeholder="Aiko Tanaka" />
                  </Field>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={lang === 'zh' ? '层级' : 'Level'} htmlFor="node-level" required>
                    <Select
                      id="node-level"
                      value={String(level)}
                      onChange={(event) => {
                        const next = Number(event.target.value) as NodeLevel
                        setLevel(next)
                        if (next < 3) {
                          setPublicKey('')
                          setIncludeBond(false)
                        }
                      }}
                    >
                      {LEVELS.map((item) => <option key={item.level} value={String(item.level)}>L{item.level} · {item.titleZh} / {item.titleEn}</option>)}
                    </Select>
                  </Field>
                  <Field label={lang === 'zh' ? '能力（逗号分隔）' : 'Capabilities (comma separated)'} htmlFor="node-capabilities" hint={lang === 'zh' ? '例如 consensus, indexing, human-verification。最多 12 个。' : 'e.g. consensus, indexing, human-verification. Up to 12.'}>
                    <Input id="node-capabilities" value={capabilitiesText} onChange={(event) => setCapabilitiesText(event.target.value)} placeholder="consensus, delivery-verification" />
                  </Field>
                </div>
                {capabilities.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {capabilities.slice(0, 12).map((capability) => <span key={capability} className="rounded-[6px] border border-line px-2 py-0.5 text-[11px] text-muted">{capability}</span>)}
                    {capabilities.length > 12 ? <span className="text-[11px] text-warn-text">{lang === 'zh' ? '最多 12 个能力' : 'Up to 12 capabilities'}</span> : null}
                  </div>
                ) : null}

                {level >= 3 ? (
                  <Field
                    label={lang === 'zh' ? 'Ed25519 公钥' : 'Ed25519 public key'}
                    htmlFor="node-public-key"
                    required={level === 3}
                    hint={level === 3 ? (lang === 'zh' ? 'Level 3 必需。链会从公钥派生出验证者编号。' : 'Required for Level 3. The chain derives the validator ID from the key.') : (lang === 'zh' ? 'Level 4 可选。' : 'Optional for Level 4.')}
                  >
                    <Input id="node-public-key" value={publicKey} onChange={(event) => setPublicKey(event.target.value)} className="mono break-all text-[12px]" placeholder="MCowBQYDK2VwAyEA…" />
                  </Field>
                ) : (
                  <div className="rounded-[8px] border border-line bg-surface-sunken px-3 py-2 text-[12px] leading-5 text-muted">
                    {lang === 'zh' ? 'Level 1 / 2 不需要公钥，也不需要保证金。申请会在下一个区块生效。' : 'Level 1 / 2 need no public key and no bond. The application activates on the next block.'}
                  </div>
                )}

                {level >= 3 ? (
                  <div className="rounded-[10px] border border-line p-3">
                    <Checkbox
                      label={lang === 'zh' ? '声明可选的法币履约保证金' : 'Declare an optional fiat performance bond'}
                      checked={includeBond}
                      onChange={(event) => setIncludeBond(event.target.checked)}
                    />
                    <p className="mt-1 text-[12px] leading-5 text-muted">
                      {lang === 'zh' ? '保证金是法币承诺，由 PSP 记录，不是代币，不能购买声誉、验证权或治理权。' : 'A bond is a fiat commitment recorded via a PSP. It is not a token and cannot buy reputation, validation power or governance weight.'}
                    </p>
                    {includeBond ? (
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <Field label={lang === 'zh' ? '保证金金额' : 'Bond amount'} htmlFor="node-bond-amount" hint={bondCurrency}>
                          <Input id="node-bond-amount" inputMode="decimal" value={bondAmount} onChange={(event) => setBondAmount(event.target.value)} className="mono text-right" placeholder="500.00" />
                        </Field>
                        <Field label={lang === 'zh' ? '币种' : 'Currency'} htmlFor="node-bond-currency">
                          <Select id="node-bond-currency" value={bondCurrency} onChange={(event) => setBondCurrency(event.target.value)}>
                            {['USD', 'EUR', 'CNY', 'JPY', 'SGD', 'GBP'].map((currency) => <option key={currency} value={currency}>{currency}</option>)}
                          </Select>
                        </Field>
                        <Field className="sm:col-span-2" label={lang === 'zh' ? '支付参考（可选）' : 'Payment reference (optional)'} htmlFor="node-bond-ref">
                          <Input id="node-bond-ref" value={bondReference} onChange={(event) => setBondReference(event.target.value)} className="mono" placeholder="psp_ref_…" />
                        </Field>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
                  <div className="text-[12px] leading-5 text-muted">
                    {level <= 2
                      ? lang === 'zh' ? '提交后进入待写入状态，在下一个区块进入注册表。' : 'Queued for the next block, then added to the registry.'
                      : lang === 'zh' ? '提交后等待运营审批；获批前没有验证权。' : 'Queued for governance approval; no validation rights before approval.'}
                  </div>
                  <Button type="submit" variant="primary" loading={applyBusy} loadingLabel={lang === 'zh' ? '正在提交…' : 'Submitting…'} disabled={chainDown} disabledReason={chainDown ? (lang === 'zh' ? '链集群未运行' : 'Chain cluster is offline') : undefined}>
                    {lang === 'zh' ? '提交节点申请' : 'Submit application'}
                  </Button>
                </div>
              </form>
            </Card>

            <aside className="space-y-3">
              <div className="rounded-[10px] border border-line bg-surface p-4">
                <div className="flex items-center gap-2 text-[13px] font-medium text-primary"><levelMeta.icon size={16} color={levelMeta.color} aria-hidden="true" />L{levelMeta.level} · {lang === 'zh' ? levelMeta.titleZh : levelMeta.titleEn}</div>
                <p className="mt-2 text-[12px] leading-5 text-secondary">{lang === 'zh' ? levelMeta.doesZh : levelMeta.doesEn}</p>
                <div className="mt-3 border-t border-line-subtle pt-2 text-[11px] leading-5 text-muted">{lang === 'zh' ? levelMeta.bondZh : levelMeta.bondEn}</div>
              </div>
              <div className="hatch rounded-[10px] border border-line p-4 text-[12px] leading-5 text-secondary">
                <div className="mb-1 flex items-center gap-2 font-medium text-primary"><Earth size={14} aria-hidden="true" />{lang === 'zh' ? '开放参与，不是代币发行' : 'Open participation, not a token sale'}</div>
                {lang === 'zh' ? '没有代币、没有质押、没有验证奖励。保证金是法币，由 PSP 记录；加入不购买治理权。' : 'No token, no staking and no validation rewards. A bond is fiat recorded via a PSP; joining does not buy governance power.'}
              </div>
            </aside>
          </div>
        )}
      </section>

      {!chainDown ? (
        <section id="checkpoints" aria-labelledby="checkpoints-heading" className="scroll-mt-20 space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">04 · {lang === 'zh' ? '检查点' : 'CHECKPOINTS'}</div>
              <h2 id="checkpoints-heading" className="mt-1 text-[24px] font-medium leading-8 text-primary">{lang === 'zh' ? '签名过的区块承诺。' : 'Signed block commitments.'}</h2>
            </div>
            <span className="text-[11px] text-muted">{lang === 'zh' ? '点击验证，在公证浏览器打开对应区块。' : 'Open the matching block in Explorer to verify.'}</span>
          </div>
          {checkpoints.error ? (
            <ApiProblem error={checkpoints.error} onRetry={() => void checkpoints.refetch()} />
          ) : checkpoints.loading ? (
            <div className="rounded-[12px] border border-line bg-surface p-4"><Skeleton lines={7} /></div>
          ) : checkpointRows.length ? (
            <DataTable
              columns={checkpointColumns}
              rows={checkpointRows}
              getKey={(item) => String(item.height)}
              title={lang === 'zh' ? '检查点列表' : 'Checkpoint list'}
              cardTitle={(item) => <span className="mono">CHECKPOINT #{item.height}</span>}
              rowActions={(item) => <Link href={`/explorer?block=${item.height}`} className="inline-flex min-h-9 items-center gap-1 text-[12px] text-secondary underline underline-offset-2 hover:text-primary">{lang === 'zh' ? '验证' : 'Verify'} <ExternalLink size={12} aria-hidden="true" /></Link>}
              empty={<div className="text-[12px] text-muted">{lang === 'zh' ? '没有检查点。' : 'No checkpoints.'}</div>}
            />
          ) : (
            <EmptyState icon={RadioTower} title={lang === 'zh' ? '还没有检查点' : 'No checkpoints yet'} body={lang === 'zh' ? '链每 10 个区块提交一次签名检查点。' : 'The chain commits a signed checkpoint every 10 blocks.'} />
          )}
        </section>
      ) : null}

      {!chainDown ? (
        <section aria-labelledby="peers-heading" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">05 · {lang === 'zh' ? '对等节点' : 'PEERS'}</div>
              <h2 id="peers-heading" className="mt-1 text-[20px] font-medium leading-7 text-primary">{lang === 'zh' ? '链集群连接状态。' : 'Cluster connectivity.'}</h2>
            </div>
            <span className="mono text-[11px] text-muted">{lang === 'zh' ? `本地高度 ${localHeight ?? '—'}` : `local height ${localHeight ?? '—'}`}</span>
          </div>
          {peers.loading ? (
            <div className="rounded-[12px] border border-line bg-surface p-4"><Skeleton lines={3} /></div>
          ) : peers.error ? (
            <InlineNotice tone="warn" title={lang === 'zh' ? '对等节点状态不可用' : 'Peer status unavailable'}>
              <span>{errorCopy(peers.error.code, lang, peers.error.offline).body}</span>
              <span className="mono mt-1 block text-[11px]">{peers.error.code}</span>
              <button type="button" onClick={() => void peers.refetch()} className="mt-1 text-[12px] underline underline-offset-2">{t('action.retry')}</button>
            </InlineNotice>
          ) : peerItems.length ? (
            <div className="overflow-hidden rounded-[12px] border border-line bg-surface">
              {peerItems.map((peer) => (
                <div key={peer.url} className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-4 py-2.5 last:border-0">
                  <div className="min-w-0">
                    <div className="mono break-all text-[12px] text-primary">{peer.url}</div>
                    <div className="mono mt-0.5 text-[10px] text-muted">{peer.id ?? '—'}{peer.error ? ` · ${peer.error}` : ''}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <StatusChip tone={peer.online ? 'positive' : 'danger'} label={peer.online ? (lang === 'zh' ? '在线' : 'Online') : (lang === 'zh' ? '离线' : 'Offline')} showIcon={false} />
                    <span className="mono text-muted">{lang === 'zh' ? '高度' : 'height'} {peer.height ?? '—'}</span>
                    <span className="text-muted">{peerLag(localHeight, peer.height, lang)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={RadioTower} title={lang === 'zh' ? '没有配置对等节点' : 'No peers configured'} body={lang === 'zh' ? '当前节点没有返回对等节点列表。' : 'The active node returned no peers.'} />
          )}
        </section>
      ) : null}

      {isAdmin && !chainDown ? (
        <section aria-labelledby="admin-heading" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">06 · {lang === 'zh' ? '运营审批' : 'OPS'}</div>
              <h2 id="admin-heading" className="mt-1 text-[20px] font-medium leading-7 text-primary">{lang === 'zh' ? '节点审批与保证金。' : 'Node approval and bonds.'}</h2>
            </div>
            <StatusChip tone="neutral" label={lang === 'zh' ? `${appliedNodes.length} 个待审批` : `${appliedNodes.length} pending`} showIcon={false} />
          </div>
          <InlineNotice tone="warn" title={lang === 'zh' ? '激活验证者会改变法定人数' : 'Activating validators changes quorum'}>
            {lang === 'zh'
              ? '每次 Level 3 激活都会在下一个区块扩张验证者集合与法定人数。若新节点不在线，连续追加多个验证者可能使链停摆。先确认节点与公钥，再逐个激活。'
              : 'Each Level 3 activation expands the validator set and quorum on the next block. Adding several at once while the new nodes are offline can stall the chain. Verify the node and key first, then activate one at a time.'}
          </InlineNotice>
          {nodes.loading ? <Skeleton lines={4} /> : adminNodes.length ? (
            <div className="space-y-2">
              {adminNodes.map((node) => (
                <div key={node.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line bg-surface p-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <NodeLevelBadge level={node.level} lang={lang} />
                      <span className="text-[13px] font-medium text-primary">{node.name}</span>
                      <NodeStatusChip status={node.status} lang={lang} />
                      {node.level === 3 && node.validatorId ? <span className="mono text-[10px] text-muted">{node.validatorId}</span> : null}
                    </div>
                    <div className="text-[11px] text-muted">{node.operator} · {node.id}{node.bond ? ` · bond ${formatMoney(node.bond.amountMinor, node.bond.currency, lang)} (${miscStatusLabel('bond', node.bond.status, lang)})` : ''}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {node.status === 'applied' ? (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => openAdmin(node, 'active')}>{lang === 'zh' ? '批准' : 'Approve'}</Button>
                        <Button size="sm" variant="quiet" onClick={() => openAdmin(node, 'rejected')}>{lang === 'zh' ? '拒绝' : 'Reject'}</Button>
                      </>
                    ) : node.status === 'active' ? (
                      <Button size="sm" variant="quiet" onClick={() => openAdmin(node, 'suspended')}>{lang === 'zh' ? '暂停' : 'Suspend'}</Button>
                    ) : node.status === 'suspended' ? (
                      <Button size="sm" variant="secondary" onClick={() => openAdmin(node, 'active')}>{lang === 'zh' ? '恢复' : 'Activate'}</Button>
                    ) : node.status === 'rejected' ? (
                      <Button size="sm" variant="secondary" onClick={() => openAdmin(node, 'active')}>{lang === 'zh' ? '重新启用' : 'Reconsider'}</Button>
                    ) : null}
                    {node.bond ? <Button size="sm" variant="quiet" onClick={() => openBond(node)}>{lang === 'zh' ? '更新保证金' : 'Update bond'}</Button> : null}
                  </div>
                </div>
              ))}
            </div>
          ) : <EmptyState icon={ShieldCheck} title={lang === 'zh' ? '没有 Level 3/4 节点' : 'No Level 3/4 nodes'} body={lang === 'zh' ? '节点注册表里没有验证者或基础设施申请。' : 'The registry has no validator or infrastructure applications.'} />}
        </section>
      ) : null}

      <Dialog
        open={Boolean(adminTarget)}
        onClose={() => { setAdminTarget(null); setAdminWarning(null) }}
        title={
          adminStatus === 'active' ? (lang === 'zh' ? '激活节点' : 'Activate node') : adminStatus === 'suspended' ? (lang === 'zh' ? '暂停节点' : 'Suspend node') : (lang === 'zh' ? '拒绝节点' : 'Reject node')
        }
        description={adminTarget ? `${adminTarget.name} · L${adminTarget.level} · ${adminTarget.operator}` : undefined}
        size="md"
        footer={
          <>
            <Button variant="quiet" onClick={() => { setAdminTarget(null); setAdminWarning(null) }}>{t('action.close')}</Button>
            <Button
              variant={adminStatus === 'rejected' || adminStatus === 'suspended' ? 'danger' : 'primary'}
              type="submit"
              form="node-approval-form"
              loading={adminBusy}
              loadingLabel={lang === 'zh' ? '正在提交…' : 'Submitting…'}
              disabled={adminStatus === 'active' && adminTarget?.level === 3 && !adminTarget.publicKey}
              disabledReason={adminStatus === 'active' && adminTarget?.level === 3 && !adminTarget.publicKey ? (lang === 'zh' ? '该验证者没有公钥，无法激活；请拒绝并让运营者补充公钥后重新申请。' : 'This validator has no public key and cannot be activated. Reject it and ask the operator to apply with a key.') : undefined}
            >
              {adminStatus === 'active' ? (lang === 'zh' ? '批准激活' : 'Activate') : adminStatus === 'suspended' ? (lang === 'zh' ? '确认暂停' : 'Suspend') : (lang === 'zh' ? '确认拒绝' : 'Reject')}
            </Button>
          </>
        }
      >
        <form id="node-approval-form" onSubmit={submitAdmin} className="space-y-4">
          {adminCopy ? <InlineNotice tone="danger" title={adminCopy.title}>{adminCopy.body}{adminError?.code === 'chain_unavailable' ? <span className="mt-1 block text-[12px]">{lang === 'zh' ? '若链正在运行，这次审批也可能被链拒绝（目标不在已确认注册表或公钥无效）。刷新后复核状态。' : 'If the chain is running, the approval may have been rejected by the chain (target not in the finalized registry or invalid key). Refresh and re-check.'}</span> : null}<div className="mono mt-1 text-[11px] opacity-70">{adminError?.code}</div></InlineNotice> : null}
          {adminTarget ? (
            <div className="rounded-[8px] border border-line bg-surface-sunken p-3 text-[12px] leading-5 text-secondary">
              <div className="flex flex-wrap items-center justify-between gap-2"><NodeLevelBadge level={adminTarget.level} lang={lang} /><Hash value={adminTarget.id} /></div>
              <div className="mt-1">{lang === 'zh' ? '当前状态' : 'Current state'}: <span className="text-primary">{miscStatusLabel('node', adminTarget.status, lang)}</span>{adminTarget.validatorId ? ` · ${adminTarget.validatorId}` : ''}</div>
              {adminTarget.publicKey ? <div className="mt-1 break-all">key <span className="mono">{shortRef(adminTarget.publicKey)}</span></div> : <div className="mt-1 text-danger-text">{lang === 'zh' ? '该验证者没有公钥，不能激活。' : 'This validator has no public key and cannot be activated.'}</div>}
            </div>
          ) : null}
          {adminStatus === 'active' && adminTarget?.level === 3 ? (
            <InlineNotice tone="warn" title={lang === 'zh' ? '法定人数会扩张' : 'Quorum will expand'}>
              {lang === 'zh' ? '激活后，新验证者会进入下一个区块的验证者集。追加多个验证者前，确认每个节点在线且密钥正确。' : 'After activation, the new validator joins the set on the next block. Confirm every node is online with the right key before adding several.'}
            </InlineNotice>
          ) : null}
          {adminWarning ? <InlineNotice tone="warn" title={lang === 'zh' ? '链返回的警告' : 'Chain warning'}>{adminWarning}</InlineNotice> : null}
          <Field label={lang === 'zh' ? '审批说明' : 'Approval notes'} htmlFor="node-approval-notes" hint={lang === 'zh' ? '可选，写入链上审批记录。' : 'Optional, written to the on-chain approval record.'}>
            <Textarea id="node-approval-notes" value={adminNotes} onChange={(event) => setAdminNotes(event.target.value)} maxLength={500} className="min-h-20" />
          </Field>
          <div className="text-[12px] leading-5 text-muted">
            {lang === 'zh' ? '审批会写入链并记录在下一区块。此处不是代币投票，也没有按资本计权的机制。' : 'The approval is written to the chain and recorded in the next block. This is not a token vote and carries no capital-weighted governance.'}
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(bondTarget)}
        onClose={() => setBondTarget(null)}
        title={lang === 'zh' ? '更新法币履约保证金' : 'Update fiat performance bond'}
        description={bondTarget ? `${bondTarget.name} · L${bondTarget.level}` : undefined}
        size="sm"
        footer={
          <>
            <Button variant="quiet" onClick={() => setBondTarget(null)}>{t('action.close')}</Button>
            <Button variant="primary" type="submit" form="bond-form" loading={bondBusy} loadingLabel={lang === 'zh' ? '正在提交…' : 'Submitting…'}>{lang === 'zh' ? '提交保证金记录' : 'Submit bond record'}</Button>
          </>
        }
      >
        <form id="bond-form" onSubmit={submitBond} className="space-y-4">
          {bondCopy ? <InlineNotice tone="danger" title={bondCopy.title}>{bondCopy.body}{bondError?.code === 'chain_unavailable' ? <span className="mt-1 block text-[12px]">{lang === 'zh' ? '若链正在运行，这次保证金写入也可能被链拒绝。刷新节点后复核。' : 'If the chain is running, the bond write may also have been rejected. Refresh the node and re-check.'}</span> : null}<div className="mono mt-1 text-[11px] opacity-70">{bondError?.code}</div></InlineNotice> : null}
          <InlineNotice tone="info" title={lang === 'zh' ? '法币承诺，不是代币' : 'Fiat commitment, not a token'}>
            {lang === 'zh' ? '保证金由法币 PSP 记录，不是代币，也不是可交易的资产。状态变化不购买验证权或治理权。' : 'The bond is recorded through a fiat PSP. It is not a token or tradable asset; a status change buys no validation or governance power.'}
          </InlineNotice>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={lang === 'zh' ? '金额' : 'Amount'} htmlFor="update-bond-amount" required hint={updateBondCurrency}>
              <Input id="update-bond-amount" inputMode="decimal" value={updateBondAmount} onChange={(event) => setUpdateBondAmount(event.target.value)} className="mono text-right" />
            </Field>
            <Field label={lang === 'zh' ? '币种' : 'Currency'} htmlFor="update-bond-currency" required>
              <Select id="update-bond-currency" value={updateBondCurrency} onChange={(event) => setUpdateBondCurrency(event.target.value)}>
                {['USD', 'EUR', 'CNY', 'JPY', 'SGD', 'GBP'].map((currency) => <option key={currency} value={currency}>{currency}</option>)}
              </Select>
            </Field>
          </div>
          <Field label={lang === 'zh' ? '保证金状态' : 'Bond status'} htmlFor="update-bond-status" required>
            <Select id="update-bond-status" value={bondStatus} onChange={(event) => setBondStatus(event.target.value as typeof bondStatus)}>
              <option value="declared">{miscStatusLabel('bond', 'declared', lang)}</option>
              <option value="held">{miscStatusLabel('bond', 'held', lang)}</option>
              <option value="released">{miscStatusLabel('bond', 'released', lang)}</option>
            </Select>
          </Field>
          <Field label={lang === 'zh' ? '支付参考（可选）' : 'Payment reference (optional)'} htmlFor="update-bond-ref">
            <Input id="update-bond-ref" value={updateBondReference} onChange={(event) => setUpdateBondReference(event.target.value)} className="mono" />
          </Field>
          <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '记录在下一个区块生效。没有 APR、没有质押、没有代币奖励。' : 'Takes effect on the next block. No APR, no staking and no token rewards.'}</div>
        </form>
      </Dialog>
    </div>
  )
}

function LiveCell({ label, value, caption }: { label: string; value: React.ReactNode; caption?: React.ReactNode }) {
  return (
    <div className="bg-surface p-4">
      <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">{label}</div>
      <div className="mt-1 text-[24px] leading-8 text-primary">{value}</div>
      {caption ? <div className="mt-0.5 truncate text-[11px] leading-4 text-muted" title={typeof caption === 'string' ? caption : undefined}>{caption}</div> : null}
    </div>
  )
}

function TierCard({ meta, lang }: { meta: LevelMeta; lang: 'zh' | 'en' }) {
  const Icon = meta.icon
  return (
    <article className="min-w-0 rounded-[12px] border border-line bg-surface p-4 sm:p-5" style={{ borderLeftColor: meta.color }}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-line bg-surface-sunken" aria-hidden="true">
            <Icon size={18} strokeWidth={1.5} style={{ color: meta.color }} />
          </span>
          <div>
            <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">LEVEL {meta.level}</div>
            <h3 className="text-[17px] font-medium leading-6 text-primary">{lang === 'zh' ? meta.titleZh : meta.titleEn}</h3>
          </div>
        </div>
        <span className="mono text-[11px] text-muted">L{meta.level} · {lang === 'zh' ? meta.labelZh : meta.labelEn}</span>
      </div>
      <dl className="mt-3 space-y-2 text-[12px] leading-5">
        {[
          { zh: '谁', en: 'Who', valueZh: meta.whoZh, valueEn: meta.whoEn },
          { zh: '做什么', en: 'Does', valueZh: meta.doesZh, valueEn: meta.doesEn },
          { zh: '获得什么', en: 'Earns', valueZh: meta.earnsZh, valueEn: meta.earnsEn },
          { zh: '准入', en: 'Access', valueZh: meta.accessZh, valueEn: meta.accessEn },
          { zh: '保证金', en: 'Bond', valueZh: meta.bondZh, valueEn: meta.bondEn },
        ].map((row) => (
          <div key={row.en} className="grid gap-1 sm:grid-cols-[72px_minmax(0,1fr)] sm:gap-2">
            <dt className="text-[11px] font-medium text-muted">{lang === 'zh' ? row.zh : row.en}</dt>
            <dd className="text-secondary">{lang === 'zh' ? row.valueZh : row.valueEn}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 border-t border-line-subtle pt-2">
        <div className="text-[11px] font-medium text-muted">{lang === 'zh' ? '不获得' : 'Does not get'}</div>
        <p className="mt-0.5 text-[12px] leading-5 text-muted">{lang === 'zh' ? meta.notZh : meta.notEn}</p>
      </div>
    </article>
  )
}

function BondCell({ bond, lang }: { bond?: NetworkNode['bond']; lang: 'zh' | 'en' }) {
  if (!bond) return <span className="text-[11px] text-muted">{lang === 'zh' ? '无（无需保证金）' : 'None (no bond required)'}</span>
  const tone = bond.status === 'held' ? 'held' : bond.status === 'released' ? 'positive' : 'warn'
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mono text-[12px] text-primary">{formatMoney(bond.amountMinor, bond.currency, lang)}</span>
        <StatusChip tone={tone} label={miscStatusLabel('bond', bond.status, lang)} showIcon={false} />
      </div>
      <div className="mt-0.5 text-[10px] leading-4 text-muted">{lang === 'zh' ? '法币 PSP 记录 · 不是代币' : 'Fiat PSP record · not a token'}</div>
      {bond.referenceHash ? <Hash value={bond.referenceHash} /> : null}
    </div>
  )
}
