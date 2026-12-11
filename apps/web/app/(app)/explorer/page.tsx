'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, Blocks, Check, FileText, ShieldCheck, X } from 'lucide-react'
import { CHAIN } from '@aen/shared'
import { useApi } from '@/lib/api'
import { useI18n } from '@/components/providers'
import { eventLabel, formatDateTime, shortRef } from '@/lib/status'
import type {
  ChainBlock,
  ChainEvent,
  ChainStats,
  CheckpointListResponse,
  MerkleProof,
  ValidatorListResponse,
} from '@/lib/types'
import { Button, Card, EmptyState, Field, InlineNotice, Input, PageHeader, Select, Skeleton, StatusChip, Tabs } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { Hash, Ref } from '@/components/ui/Hash'
import { DataTable, type Column } from '@/components/ui/Table'
import { ApiProblem } from '@/components/AppStates'

interface ChainEvents {
  items: ChainEvent[]
}

export default function ExplorerPage() {
  const { lang, t } = useI18n()
  const stats = useApi<ChainStats>('/chain/stats')
  const blocks = useApi<{ items: ChainBlock[] }>('/chain/blocks?limit=30')
  const validators = useApi<ValidatorListResponse>('/network/validators')
  const checkpoints = useApi<CheckpointListResponse>('/network/checkpoints')
  const [eventType, setEventType] = useState('')
  const events = useApi<ChainEvents>(`/chain/events?limit=60${eventType ? `&type=${encodeURIComponent(eventType)}` : ''}`)
  const [eventIdInput, setEventIdInput] = useState('')
  const [proofEventId, setProofEventId] = useState('')
  const [proofOpen, setProofOpen] = useState(false)
  const [selectedHeight, setSelectedHeight] = useState<number | null>(null)
  const proof = useApi<MerkleProof>(proofEventId ? `/chain/proof/${encodeURIComponent(proofEventId)}` : null)
  const blockDetail = useApi<ChainBlock>(selectedHeight !== null ? `/chain/blocks/${selectedHeight}` : null)
  const [tab, setTab] = useState<'events' | 'blocks'>('events')
  const appliedInitial = useRef(false)

  useEffect(() => {
    if (appliedInitial.current) return
    const params = new URLSearchParams(window.location.search)
    const initial = params.get('event')
    if (initial) {
      setEventIdInput(initial)
      setProofEventId(initial)
      setProofOpen(true)
    }
    const blockHeight = params.get('block')
    if (blockHeight && Number.isFinite(Number(blockHeight))) setSelectedHeight(Number(blockHeight))
    appliedInitial.current = true
  }, [])

  function verifyEvent(event: FormEvent) {
    event.preventDefault()
    const value = eventIdInput.trim()
    if (value.length < 4) return
    setProofEventId(value)
    setProofOpen(true)
  }

  function openProofFor(event: ChainEvent) {
    setEventIdInput(event.id)
    setProofEventId(event.id)
    setProofOpen(true)
  }

  const pendingEvents = events.data?.items.filter((event) => event.blockHeight === null) ?? []
  const validatorItems = validators.data?.items ?? []
  const quorum = stats.data?.quorum ?? validators.data?.quorum ?? 2
  const validatorCount = stats.data?.validators ?? validators.data?.total ?? validatorItems.length
  const leaderId = stats.data?.leaderForNextHeight ?? null
  const leader = validatorItems.find((validator) => validator.id === leaderId)
  const validatorById = new Map(validatorItems.map((validator) => [validator.id, validator]))
  const checkpointRows = [...(checkpoints.data?.items ?? [])].sort((a, b) => b.height - a.height)
  const chainLive = Boolean(stats.data?.chainId)
  const chainWarning = !stats.loading && !chainLive
  const chainUnavailable = validators.error?.code === 'chain_unavailable' || checkpoints.error?.code === 'chain_unavailable'
  const proofCopy =
    proof.data && proof.data.valid
      ? lang === 'zh' ? '证明与区块根一致，事件已锚定。' : 'Proof matches the anchored root; the event is anchored.'
      : lang === 'zh' ? '证明未通过或事件尚未锚定。' : 'The proof did not verify, or the event is not anchored yet.'

  const blockColumns: Array<Column<ChainBlock>> = [
    { key: 'height', header: lang === 'zh' ? '高度' : 'Height', render: (block) => <span className="mono text-primary">#{String(block.height).padStart(5, '0')}</span> },
    {
      key: 'events',
      header: lang === 'zh' ? '区块活动' : 'Activity',
      render: (block) => block.eventCount > 0 ? (
        <span className="text-[12px] text-primary">{block.eventCount} {lang === 'zh' ? '个通知事件' : 'notary events'}</span>
      ) : (block.txCount ?? 0) > 0 ? (
        <StatusChip tone="neutral" label={`${lang === 'zh' ? '无通知事件' : 'No notary events'} · ${block.txCount} tx`} showIcon={false} />
      ) : (
        <StatusChip tone="inert" label={lang === 'zh' ? '心跳区块 · 无事件' : 'Heartbeat · 0 events'} showIcon={false} />
      ),
    },
    { key: 'proposer', header: lang === 'zh' ? '提议者' : 'Proposer', render: (block) => block.proposer ? (validatorById.get(block.proposer)?.name ?? <Ref value={block.proposer} />) : <span className="text-[11px] text-muted">—</span> },
    { key: 'signatures', header: lang === 'zh' ? '签名' : 'Signatures', align: 'right', render: (block) => <span className="mono text-[12px] text-primary" title={`${quorum} ${lang === 'zh' ? '签名法定' : 'signatures for quorum'}`}>{block.signatures?.length ?? '—'} {lang === 'zh' ? '签名' : 'sig'}</span> },
    { key: 'hash', header: lang === 'zh' ? '区块哈希' : 'Hash', hideOnCard: true, render: (block) => <Hash value={block.hash} /> },
    { key: 'merkle', header: 'Merkle', hideOnCard: true, render: (block) => <Hash value={block.merkleRoot} /> },
    { key: 'set', header: lang === 'zh' ? '验证者集哈希' : 'Validator-set hash', hideOnCard: true, render: (block) => block.validatorSetHash ? <Hash value={block.validatorSetHash} /> : <span className="text-muted">—</span> },
    { key: 'created', header: lang === 'zh' ? '封装时间' : 'Sealed', hideOnCard: true, align: 'right', render: (block) => <span className="mono text-[12px] text-muted">{formatDateTime(block.createdAt, lang)}</span> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={lang === 'zh' ? '公证链 · NOTARY EXPLORER' : 'NOTARY EXPLORER'}
        title={lang === 'zh' ? '只锚定哈希与元数据的公证链。' : 'A notary chain for hashes and metadata only.'}
        body={lang === 'zh' ? '没有代币，没有挖矿，也没有 gas 代币。中继写入由平台承担费用；法币结算在链下完成。' : 'No token, no mining, no gas coin. Relay writes are gas-sponsored; fiat settlement happens off-chain.'}
        actions={
          <>
            <Link href="/nodes" className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-line-strong px-4 text-[15px] text-primary hover:border-line-control">
              {t('nav.nodes')}
            </Link>
            <Link href="/passport" className="inline-flex min-h-11 items-center rounded-[10px] border border-line px-4 text-[15px] text-secondary hover:text-primary">
              {t('nav.passport')}
            </Link>
          </>
        }
      />

      {chainWarning || chainUnavailable ? (
        <InlineNotice tone="warn" title={chainLive ? (lang === 'zh' ? '验证者与检查点端点不可用' : 'Validator and checkpoint endpoints unavailable') : (lang === 'zh' ? '链集群未运行 — 当前显示归档账本' : 'Chain cluster is not running — showing archived ledger')}>
          {chainLive
            ? lang === 'zh' ? '区块与事件仍可读取，但验证者集合或检查点返回 chain_unavailable。刷新或检查链集群后再试。' : 'Blocks and events remain readable, but the validator set or checkpoints returned chain_unavailable. Refresh or inspect the chain cluster.'
            : lang === 'zh'
              ? '9101–9104 的实时链不可达。区块、事件与证明可能来自 API 的归档回退；启动 npm run dev:chain 后刷新，验证者与检查点面板会恢复。'
              : 'The live chain on 9101–9104 is unreachable. Blocks, events and proofs may come from the API archive fallback. Start npm run dev:chain and refresh to restore validators and checkpoints.'}
          <span className="mono mt-1 block text-[11px] text-muted">npm run dev:chain</span>
        </InlineNotice>
      ) : null}

      {stats.error ? (
        <ApiProblem error={stats.error} onRetry={() => void stats.refetch()} />
      ) : (
        <div className="grid gap-px overflow-hidden rounded-[12px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="bg-surface p-4">
            <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">CHAIN ID</div>
            <div className="mono mt-1 truncate text-[16px] leading-7 text-primary" title={stats.data?.chainId ?? ''}>{stats.loading ? '—' : stats.data?.chainId ?? '—'}</div>
            <div className="truncate text-[11px] text-muted">{stats.data?.mode ?? 'coinless-public-devnet'}</div>
          </div>
          <div className="bg-surface p-4">
            <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '高度' : 'HEIGHT'}</div>
            <div className="mono mt-1 text-[26px] leading-8 text-primary">{stats.loading ? '—' : stats.data?.height ?? '—'}</div>
            <div className="text-[11px] text-muted">{stats.data?.blocks ?? '—'} {lang === 'zh' ? '个区块 · 每 3 秒' : 'blocks · every 3s'}</div>
          </div>
          <div className="bg-surface p-4">
            <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '验证者 / 法定' : 'VALIDATORS / QUORUM'}</div>
            <div className="mono mt-1 text-[26px] leading-8 text-primary">{stats.loading ? '—' : chainLive ? `${validatorCount} / ${quorum}` : '—'}</div>
            <div className="text-[11px] text-muted">{quorum}-of-{validatorCount} {lang === 'zh' ? '签名通过' : 'signatures required'}</div>
          </div>
          <div className="bg-surface p-4">
            <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '检查点' : 'CHECKPOINT'}</div>
            <div className="mono mt-1 text-[26px] leading-8 text-primary">{stats.loading ? '—' : chainLive ? stats.data?.checkpointHeight ?? '—' : '—'}</div>
            <div className="text-[11px] text-muted">{lang === 'zh' ? '最近签名检查点' : 'latest signed checkpoint'}</div>
          </div>
          <div className="bg-surface p-4">
            <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '下一任提议者' : 'NEXT LEADER'}</div>
            <div className="mt-1 truncate text-[13px] leading-5 text-primary">{chainLive ? (leader ? leader.name : shortRef(leaderId)) : '—'}</div>
            <div className="mono truncate text-[11px] text-muted">{chainLive && leader ? shortRef(leader.id) : (lang === 'zh' ? '链未运行' : 'chain offline')}</div>
          </div>
          <div className="bg-surface p-4">
            <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '节点层级' : 'NODE LEVELS'}</div>
            <div className="mt-1 flex flex-wrap gap-2 text-[11px]">
              {[
                { key: 'citizen', zh: '公民', en: 'Citizen' },
                { key: 'service', zh: '服务', en: 'Service' },
                { key: 'validator', zh: '验证', en: 'Validator' },
                { key: 'infrastructure', zh: '设施', en: 'Infra' },
              ].map((item) => (
                <span key={item.key} className="inline-flex items-center gap-1 text-muted">
                  {lang === 'zh' ? item.zh : item.en}
                  <span className="mono text-primary">{stats.data?.nodeLevels?.[item.key] ?? '—'}</span>
                </span>
              ))}
            </div>
            <div className="mt-1 text-[11px] text-muted">{lang === 'zh' ? '验证者含待审批节点' : 'validator includes applied'}</div>
          </div>
        </div>
      )}

      {stats.data ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-muted">
          <span>{lang === 'zh' ? '本节点' : 'Node'}: <span className="mono text-primary">{stats.data.node ?? '—'}</span></span>
          <span>{lang === 'zh' ? '角色' : 'Role'}: <span className="text-primary">{stats.data.role ?? '—'}</span></span>
          <span>{lang === 'zh' ? '已锚定事件' : 'Anchored'}: <span className="mono text-primary">{stats.data.anchoredEvents}</span></span>
          <span>{lang === 'zh' ? '待锚定' : 'Pending'}: <span className="mono text-primary">{stats.data.pendingEvents}</span></span>
          <span>0 gas · 0 token</span>
          <span>{lang === 'zh' ? '对等节点' : 'Peers'}: <span className="mono text-primary">{stats.data.peers ?? '—'}</span></span>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title={lang === 'zh' ? '验证者集合' : 'Validator set'}
          meta={lang === 'zh' ? `${validatorCount} 个验证者 · ${quorum}-of-${validatorCount}` : `${validatorCount} validators · ${quorum}-of-${validatorCount}`}
          actions={<Link href="/nodes" className="inline-flex min-h-8 items-center gap-1 text-[12px] text-secondary underline underline-offset-2 hover:text-primary">{t('nav.nodes')} <ArrowRight size={11} aria-hidden="true" /></Link>}
        >
          <p className="text-[12px] leading-5 text-muted">
            {lang === 'zh' ? `区块至少需要 ${quorum} 个验证者签名。验证者由独立运营者运行；新 Level 3 验证者会扩张集合与法定人数。` : `A block needs at least ${quorum} validator signatures. Validators run under independent operators; new Level 3 validators expand the set and quorum.`}
          </p>
          {validators.loading ? <Skeleton className="mt-3" lines={3} /> : validators.error ? (
            <InlineNotice tone="warn" title={lang === 'zh' ? '验证者集合不可用' : 'Validator set unavailable'}>{errorText(validators.error.code, lang)}</InlineNotice>
          ) : validatorItems.length ? (
            <div className="mt-2 divide-y divide-line-subtle">
              {validatorItems.map((validator) => (
                <div key={validator.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-medium text-primary">{validator.name}</span>
                      {validator.id === leaderId ? <StatusChip tone="neutral" label={lang === 'zh' ? '下一任提议者' : 'Next proposer'} showIcon={false} /> : null}
                      <StatusChip tone="inert" label={validator.source} showIcon={false} />
                    </div>
                    <div className="mono mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-muted">
                      <span>{validator.id}</span>
                      <span>· node {validator.nodeId}</span>
                    </div>
                  </div>
                  <Hash value={validator.publicKey} />
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-2 text-[12px] text-muted">{lang === 'zh' ? '链没有返回活动验证者。' : 'The chain returned no active validators.'}</div>
          )}
        </Card>

        <Card
          title={lang === 'zh' ? '检查点' : 'Checkpoints'}
          meta={lang === 'zh' ? '每 10 个区块的签名承诺' : 'Signed every 10 blocks'}
          actions={<Link href="/nodes#checkpoints" className="inline-flex min-h-8 items-center gap-1 text-[12px] text-secondary underline underline-offset-2 hover:text-primary">{t('nav.nodes')} <ArrowRight size={11} aria-hidden="true" /></Link>}
        >
          {checkpoints.loading ? <Skeleton lines={4} /> : checkpoints.error ? (
            <InlineNotice tone="warn" title={lang === 'zh' ? '检查点不可用' : 'Checkpoints unavailable'}>{errorText(checkpoints.error.code, lang)}</InlineNotice>
          ) : checkpointRows.length ? (
            <div className="divide-y divide-line-subtle">
              {checkpointRows.slice(0, 6).map((checkpoint) => (
                <div key={checkpoint.height} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <div className="mono text-[12px] text-primary">#{checkpoint.height}</div>
                    <div className="mono text-[10px] text-muted">{formatDateTime(checkpoint.timestamp, lang)}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mono text-[11px] text-muted">{checkpoint.signatures} {lang === 'zh' ? '签名' : 'sig'} · {checkpoint.txCount} tx</span>
                    <button type="button" onClick={() => setSelectedHeight(checkpoint.height)} className="inline-flex min-h-9 items-center gap-1 text-[11px] text-secondary underline underline-offset-2 hover:text-primary">
                      {lang === 'zh' ? '查看区块' : 'View block'} <ArrowRight size={11} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[12px] text-muted">{lang === 'zh' ? '还没有签名检查点。' : 'No signed checkpoints yet.'}</div>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Tabs
              items={[
                { id: 'events', label: lang === 'zh' ? '事件' : 'Events', count: events.data?.items.length },
                { id: 'blocks', label: lang === 'zh' ? '区块' : 'Blocks', count: blocks.data?.items.length },
              ]}
              value={tab}
              onChange={(value) => setTab(value as 'events' | 'blocks')}
              ariaLabel={lang === 'zh' ? '公证链视图' : 'Chain views'}
              className="max-w-[360px]"
            />
            {tab === 'events' ? (
              <Select value={eventType} onChange={(event) => setEventType(event.target.value)} className="min-h-9 w-48 text-[12px]" aria-label={lang === 'zh' ? '事件类型' : 'Event type'}>
                <option value="">{lang === 'zh' ? '全部类型' : 'All types'}</option>
                {CHAIN.anchorEvents.map((type) => <option key={type} value={type}>{type}</option>)}
              </Select>
            ) : null}
          </div>

          {tab === 'events' ? (
            events.error ? (
              <ApiProblem error={events.error} onRetry={() => void events.refetch()} />
            ) : events.loading ? (
              <div className="space-y-2">{[0, 1, 2, 3, 4, 5].map((index) => <div key={index} className="h-16 rounded-[8px] border border-line bg-surface p-3"><Skeleton /></div>)}</div>
            ) : events.data?.items.length ? (
              <div className="overflow-hidden rounded-[12px] border border-line bg-surface">
                {events.data.items.map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => openProofFor(event)}
                    className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-4 py-3 text-left last:border-0 hover:bg-surface-sunken"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-medium text-primary">{eventLabel(event.eventType, lang)}</span>
                        <StatusChip tone={event.blockHeight === null ? 'warn' : 'positive'} label={event.blockHeight === null ? (lang === 'zh' ? '待锚定' : 'Pending') : (lang === 'zh' ? `区块 ${event.blockHeight}` : `Block ${event.blockHeight}`)} showIcon={false} />
                      </div>
                      <div className="mono mt-0.5 text-[11px] text-muted">{event.id} · {event.entityType} {event.entityId}</div>
                    </div>
                    <div className="text-right">
                      <div className="mono text-[11px] text-muted">{formatDateTime(event.createdAt, lang)}</div>
                      <div className="mono mt-0.5 text-[10px] text-muted">{event.payloadHash.slice(0, 8)}…</div>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={FileText}
                title={lang === 'zh' ? '还没有公证事件' : 'No notary events yet'}
                body={lang === 'zh' ? '创建任务、托管、交付、验收与结算都会产生事件。' : 'Task creation, funding, delivery, verification and settlement each emit an event.'}
              />
            )
          ) : blocks.error ? (
            <ApiProblem error={blocks.error} onRetry={() => void blocks.refetch()} />
          ) : (
            <DataTable
              columns={blockColumns}
              rows={blocks.data?.items ?? []}
              getKey={(block) => String(block.height)}
              loading={blocks.loading}
              title={lang === 'zh' ? '公证区块列表' : 'Notary blocks'}
              cardTitle={(block) => (
                <span className="flex flex-wrap items-center gap-2">
                  <span className="mono">BLOCK {String(block.height).padStart(5, '0')}</span>
                  <span className="text-[11px] font-normal text-muted">{block.signatures?.length ?? '—'} {lang === 'zh' ? '签名' : 'sig'} · {block.eventCount > 0 ? `${block.eventCount} ${lang === 'zh' ? '事件' : 'events'}` : (block.txCount ?? 0) > 0 ? `${block.txCount} tx` : (lang === 'zh' ? '心跳' : 'heartbeat')}</span>
                  {block.validatorSetHash ? <span className="mono text-[10px] font-normal text-muted">set {shortRef(block.validatorSetHash)}</span> : null}
                </span>
              )}
              empty={<div className="text-[13px] text-muted">{lang === 'zh' ? '还没有区块。' : 'No blocks yet.'}</div>}
              rowActions={(block) => <Button size="sm" variant="quiet" onClick={() => setSelectedHeight(block.height)}>{t('action.view')}</Button>}
            />
          )}
        </div>

        <div className="space-y-4">
          <Card title={lang === 'zh' ? '按事件编号验证证明' : 'Verify a proof by event ID'} meta={lang === 'zh' ? '返回默克尔叶子、根与路径。' : 'Returns the Merkle leaf, root and path.'}>
            <form onSubmit={verifyEvent} className="space-y-3">
              <Field label={lang === 'zh' ? '事件编号' : 'Event ID'} htmlFor="proof-event" hint="evt_…">
                <Input id="proof-event" value={eventIdInput} onChange={(event) => setEventIdInput(event.target.value)} className="mono text-[13px]" placeholder="evt_…" />
              </Field>
              <Button type="submit" variant="primary" icon={ShieldCheck} className="w-full" disabled={eventIdInput.trim().length < 4} disabledReason={eventIdInput.trim().length < 4 ? (lang === 'zh' ? '请输入事件编号' : 'Enter an event ID') : undefined}>
                {lang === 'zh' ? '验证证明' : 'Verify proof'}
              </Button>
            </form>
            <div className="mt-3 text-[12px] leading-5 text-muted">
              {lang === 'zh' ? '证明只说明该事件哈希包含在已封装的默克尔根中；不证明原始内容正确。' : 'The proof shows the event hash is included in a sealed Merkle root; it does not prove the raw content is correct.'}
            </div>
          </Card>

          <Card title={lang === 'zh' ? '待锚定事件' : 'Pending events'} meta={lang === 'zh' ? '尚未进入区块，证明无效。' : 'Not in a block yet; their proof is not valid.'}>
            {events.loading ? (
              <Skeleton lines={4} />
            ) : pendingEvents.length ? (
              <ul className="space-y-1.5">
                {pendingEvents.slice(0, 6).map((event) => (
                  <li key={event.id}>
                    <button type="button" onClick={() => openProofFor(event)} className="flex w-full items-center justify-between gap-2 rounded-[6px] px-2 py-1.5 text-left hover:bg-surface-sunken">
                      <span className="min-w-0">
                        <span className="block text-[12px] text-primary">{eventLabel(event.eventType, lang)}</span>
                        <span className="mono block text-[10px] text-muted">{event.id}</span>
                      </span>
                      <StatusChip tone="warn" label={lang === 'zh' ? '待锚定' : 'Pending'} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-[12px] text-muted">{lang === 'zh' ? '没有待锚定事件。' : 'No pending events.'}</div>
            )}
          </Card>

          <Card title={lang === 'zh' ? '无代币说明' : 'Coinless explainer'}>
            <div className="space-y-2 text-[12px] leading-5 text-secondary">
              <p>{lang === 'zh' ? '没有代币，没有挖矿，也没有 gas 代币。中继交易由平台承担费用。' : 'No token, no mining, no gas token. Relay writes are sponsored by the platform.'}</p>
              <p>{lang === 'zh' ? '每个区块提交事件哈希的默克尔根，共 9 类事件。' : 'Each block commits to a Merkle root over event hashes across nine event types.'}</p>
              <p>{lang === 'zh' ? '原始内容、个人数据、提示词与模型权重不会上链。' : 'Raw content, personal data, prompts and model weights never go on chain.'}</p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-[6px] border border-line px-2 py-1.5"><div className="text-[10px] text-muted">native token</div><div className="mono text-[12px] text-primary">null</div></div>
              <div className="rounded-[6px] border border-line px-2 py-1.5"><div className="text-[10px] text-muted">gas token</div><div className="mono text-[12px] text-primary">none</div></div>
            </div>
          </Card>
        </div>
      </div>

      <Dialog
        open={proofOpen}
        onClose={() => setProofOpen(false)}
        title={lang === 'zh' ? '证明验证' : 'Proof verification'}
        description={proofEventId}
        size="lg"
        footer={<Button variant="secondary" onClick={() => setProofOpen(false)}>{t('action.close')}</Button>}
      >
        {proof.loading ? (
          <Skeleton lines={8} />
        ) : proof.error ? (
          <InlineNotice tone="danger" title={lang === 'zh' ? '无法读取证明' : 'Proof unavailable'}>
            {errorText(proof.error.code, lang)}
            {proof.error.offline ? <div className="mono mt-1 text-[11px]">{t('common.apiDown')}</div> : null}
          </InlineNotice>
        ) : proof.data ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusChip tone={proof.data.valid ? 'positive' : 'danger'} label={proof.data.valid ? (lang === 'zh' ? '有效' : 'Valid') : (lang === 'zh' ? '无效' : 'Invalid')} icon={proof.data.valid ? Check : X} />
              <span className="text-[12px] text-secondary">{proof.data.reason ?? proofCopy}</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-[8px] border border-line p-3">
                <div className="text-[11px] text-muted">{lang === 'zh' ? '叶子' : 'Leaf'}</div>
                <Hash value={proof.data.leaf} />
              </div>
              <div className="rounded-[8px] border border-line p-3">
                <div className="text-[11px] text-muted">{lang === 'zh' ? '根' : 'Root'}</div>
                <Hash value={proof.data.root} />
              </div>
              <div className="rounded-[8px] border border-line p-3">
                <div className="text-[11px] text-muted">{lang === 'zh' ? '区块' : 'Block'}</div>
                <div className="mono text-[12px] text-primary">{proof.data.blockHeight ?? '—'}</div>
                <Hash value={proof.data.blockHash} />
              </div>
              <div className="rounded-[8px] border border-line p-3">
                <div className="text-[11px] text-muted">{lang === 'zh' ? '锚定状态' : 'Anchored'}</div>
                <div className="text-[13px] text-primary">{proof.data.anchored ? (lang === 'zh' ? '已锚定' : 'Anchored') : (lang === 'zh' ? '待锚定' : 'Pending')}</div>
                {proof.data.total ? <div className="text-[11px] text-muted">{lang === 'zh' ? `共 ${proof.data.total} 个叶子 · 索引 ${proof.data.index}` : `${proof.data.total} leaves · index ${proof.data.index}`}</div> : null}
              </div>
            </div>
            <div>
              <div className="mb-1 text-[12px] font-medium text-primary">{lang === 'zh' ? '默克尔路径' : 'Merkle path'}</div>
              {proof.data.proof?.length ? (
                <div className="divide-y divide-line-subtle rounded-[8px] border border-line">
                  {proof.data.proof.map((node, index) => (
                    <div key={`${node.hash}-${index}`} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="mono text-[11px] text-muted">#{index + 1} · {node.side}</span>
                      <Hash value={node.hash} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[12px] text-muted">{lang === 'zh' ? '没有可用路径。' : 'No proof path available.'}</div>
              )}
            </div>
            {proof.data.event ? (
              <div className="rounded-[8px] border border-line bg-surface-sunken p-3">
                <div className="text-[12px] font-medium text-primary">{eventLabel(proof.data.event.eventType, lang)}</div>
                <div className="mono mt-1 text-[11px] text-muted">{proof.data.event.id} · {proof.data.event.entityType} {proof.data.event.entityId}</div>
                <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-muted">
                  <span>{formatDateTime(proof.data.event.createdAt, lang)}</span>
                  <span>{proof.data.event.blockHeight === null ? (lang === 'zh' ? '待锚定' : 'pending') : `block ${proof.data.event.blockHeight}`}</span>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={selectedHeight !== null}
        onClose={() => setSelectedHeight(null)}
        title={lang === 'zh' ? `区块 ${selectedHeight ?? ''}` : `Block ${selectedHeight ?? ''}`}
        description={lang === 'zh' ? '区块只含事件哈希与生命周期元数据。' : 'A block contains event hashes and lifecycle metadata only.'}
        size="lg"
        footer={<Button variant="secondary" onClick={() => setSelectedHeight(null)}>{t('action.close')}</Button>}
      >
        {blockDetail.loading ? (
          <Skeleton lines={8} />
        ) : blockDetail.error ? (
          <InlineNotice tone="danger">{errorText(blockDetail.error.code, lang)}</InlineNotice>
        ) : blockDetail.data ? (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-[8px] border border-line p-3"><div className="text-[11px] text-muted">{lang === 'zh' ? '区块哈希' : 'Hash'}</div><Hash value={blockDetail.data.hash} /></div>
              <div className="rounded-[8px] border border-line p-3"><div className="text-[11px] text-muted">{lang === 'zh' ? '前一区块' : 'Previous'}</div><Hash value={blockDetail.data.prevHash} /></div>
              <div className="rounded-[8px] border border-line p-3"><div className="text-[11px] text-muted">Merkle root</div><Hash value={blockDetail.data.merkleRoot} /></div>
              <div className="rounded-[8px] border border-line p-3">
                <div className="text-[11px] text-muted">{lang === 'zh' ? '提议者与签名' : 'Proposer and signatures'}</div>
                <div className="mt-0.5">{blockDetail.data.proposer ? <span className="flex flex-wrap items-center gap-1.5 text-[12px]"><span>{validatorById.get(blockDetail.data.proposer)?.name ?? shortRef(blockDetail.data.proposer)}</span><Ref value={blockDetail.data.proposer} /></span> : <span className="text-[12px] text-muted">—</span>}</div>
                <div className="mono text-[11px] text-muted">{blockDetail.data.signatures?.length ?? 0} {lang === 'zh' ? '个签名' : 'signatures'} · {lang === 'zh' ? '法定人数' : 'quorum'} {quorum}</div>
              </div>
              <div className="rounded-[8px] border border-line p-3">
                <div className="text-[11px] text-muted">{lang === 'zh' ? '验证者集哈希' : 'Validator-set hash'}</div>
                <Hash value={blockDetail.data.validatorSetHash} />
              </div>
              <div className="rounded-[8px] border border-line p-3">
                <div className="text-[11px] text-muted">{lang === 'zh' ? '封装' : 'Sealed'}</div>
                <div className="text-[12px] text-primary">{blockDetail.data.sealedBy}</div>
                <div className="text-[11px] text-muted">{formatDateTime(blockDetail.data.createdAt, lang)}</div>
                <div className="mono text-[11px] text-muted">{blockDetail.data.txCount ?? blockDetail.data.eventCount} tx</div>
              </div>
            </div>
            {blockDetail.data.eventCount === 0 ? (
              <InlineNotice tone="info" title={(blockDetail.data.txCount ?? 0) > 0 ? (lang === 'zh' ? '这个区块没有通知事件' : 'No notary events in this block') : (lang === 'zh' ? '心跳区块，没有事件' : 'Heartbeat block, no events')}>
                {(blockDetail.data.txCount ?? 0) > 0
                  ? lang === 'zh' ? `这个区块承载了 ${blockDetail.data.txCount} 个链上事务，但没有通知事件。它可能包含节点注册表变更。` : `This block carries ${blockDetail.data.txCount} chain transactions but no notary events. It may contain node registry changes.`
                  : lang === 'zh' ? '链每 3 秒产出一个区块。这个区块为空，不代表有活动发生；空的默克尔根由链的固定空集根表示。' : 'The chain produces a block about every 3 seconds. This block is empty; it does not imply activity. The empty Merkle root is the chain’s fixed empty-set root.'}
              </InlineNotice>
            ) : null}
            <div>
              <div className="mb-1 text-[12px] font-medium text-primary">{lang === 'zh' ? '事件' : 'Events'} <span className="mono text-[11px] font-normal text-muted">{blockDetail.data.events?.length ?? 0}</span></div>
              {blockDetail.data.events?.length ? (
                <ul className="divide-y divide-line-subtle rounded-[8px] border border-line">
                  {blockDetail.data.events.map((event) => (
                    <li key={event.id}>
                      <button type="button" onClick={() => { setSelectedHeight(null); openProofFor(event) }} className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2 text-left hover:bg-surface-sunken">
                        <span className="text-[12px] text-primary">{eventLabel(event.eventType, lang)}</span>
                        <span className="mono text-[11px] text-muted">{event.id}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <div className="text-[12px] text-muted">{lang === 'zh' ? '没有事件。' : 'No events.'}</div>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2 text-[11px] text-muted">
              <span className="mono"><FlaskConicalInline /> 0 gas · 0 token</span>
              <Link href="/nodes" className="inline-flex min-h-9 items-center gap-1 underline underline-offset-2 hover:text-primary">{lang === 'zh' ? '查看节点网络' : 'Open Node Network'} <ArrowRight size={11} aria-hidden="true" /></Link>
            </div>
          </div>
        ) : null}
      </Dialog>

      {stats.data ? (
        <div className="text-[11px] leading-5 text-muted">
          {stats.data.chain} · {stats.data.mode} · {lang === 'zh' ? '无代币、无挖矿、无 gas 代币；中继写入由平台承担，法币结算在链下完成。' : stats.data.note}
        </div>
      ) : null}
    </div>
  )
}

function FlaskConicalInline() {
  return <Blocks size={11} className="mr-1 inline align-middle" aria-hidden="true" />
}

function errorText(code: string, lang: 'zh' | 'en'): string {
  if (code === 'event_not_found') return lang === 'zh' ? '找不到该事件。请检查编号是否完整。' : 'That event was not found. Check the full ID.'
  if (code === 'block_not_found') return lang === 'zh' ? '找不到该区块。' : 'That block was not found.'
  if (code === 'chain_unavailable') return lang === 'zh' ? '链集群未运行。启动 npm run dev:chain 后重试。' : 'The chain cluster is not running. Start npm run dev:chain and retry.'
  if (code === 'network_offline') return lang === 'zh' ? 'API 未运行，无法读取公证链。' : 'The API is not running, so the chain cannot be read.'
  return lang === 'zh' ? '读取失败，请重试。' : 'Could not load; retry.'
}
