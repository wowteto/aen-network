'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { AlertTriangle, Blocks, Check, Database, Lock, ShieldCheck, Terminal, X } from 'lucide-react'
import { api, useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import { eventLabel, formatDate, formatDateTime, formatMoney, formatPercent, kycLabel, miscStatusLabel, statusLabel } from '@/lib/status'
import type { AdminMetrics, AdminQueue, AuditRow, Transaction } from '@/lib/types'
import { Button, Card, EmptyState, Field, InlineNotice, Input, PageHeader, Select, Skeleton, StatusChip, Tabs, Textarea } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { DataTable, type Column } from '@/components/ui/Table'
import { SandboxChip } from '@/components/ui/Money'

interface AuditList {
  items: AuditRow[]
}

function mixedMinor(amountMinor: number, lang: 'zh' | 'en'): string {
  return new Intl.NumberFormat(lang === 'zh' ? 'zh-CN' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amountMinor / 100)
}

function outcomeLabel(outcome: string, lang: 'zh' | 'en'): string {
  if (outcome === 'buyer_refund') return lang === 'zh' ? '全额退款给买家' : 'Refund to buyer'
  if (outcome === 'seller_paid') return lang === 'zh' ? '全额结算给服务方' : 'Pay the provider'
  if (outcome === 'split') return lang === 'zh' ? '按比例分配' : 'Split'
  return outcome
}

export default function AdminPage() {
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const { toast } = useToast()
  const isAdmin = user?.role === 'admin'
  const metrics = useApi<AdminMetrics>(isAdmin ? '/admin/metrics' : null)
  const queue = useApi<AdminQueue>(isAdmin ? '/admin/queue' : null)
  const audit = useApi<AuditList>(isAdmin ? '/admin/audit' : null)

  const [tab, setTab] = useState('disputes')
  const [busy, setBusy] = useState<string | null>(null)
  const [disputeTarget, setDisputeTarget] = useState<AdminQueue['disputes'][number] | null>(null)
  const [outcome, setOutcome] = useState<'buyer_refund' | 'seller_paid' | 'split'>('buyer_refund')
  const [notes, setNotes] = useState('')
  const [ratio, setRatio] = useState('0.5')
  const [disputeBusy, setDisputeBusy] = useState(false)
  const [disputeError, setDisputeError] = useState<{ code: string; offline: boolean } | null>(null)

  if (!isAdmin) {
    return (
      <div className="space-y-6">
        <h1 className="sr-only">{lang === 'zh' ? '运营台 · 403' : 'Operations console · 403'}</h1>
        <EmptyState
          icon={Lock}
          variant="no-access"
          title={lang === 'zh' ? '403 · 没有访问权限' : '403 · No access'}
          body={
            user
              ? lang === 'zh' ? `账号 ${user.displayName} 不是运营管理员。此页面仅对 role=admin 开放。` : `${user.displayName} is not an ops admin. This page is limited to role=admin.`
              : lang === 'zh' ? '此页面仅对运营管理员开放。登录管理员账号后再试。' : 'This page is limited to ops admins. Sign in with an admin account.'
          }
          action={
            user ? (
              <Link href="/workspace" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('nav.workspace')}</Link>
            ) : (
              <Link href="/signin?next=%2Fadmin" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('action.signIn')}</Link>
            )
          }
          secondary={<Link href="/tasks" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[15px] text-primary">{t('nav.tasks')}</Link>}
        />
      </div>
    )
  }

  async function run(key: string, action: () => Promise<{ error: { code: string; offline: boolean } | null }>, success: string) {
    setBusy(key)
    const result = await action()
    setBusy(null)
    if (result.error) {
      toast(errorCopy(result.error.code, lang, result.error.offline).body, 'error')
      return false
    }
    toast(success, 'success')
    void metrics.refetch()
    void queue.refetch()
    void audit.refetch()
    return true
  }

  async function approvePayout(txn: Transaction) {
    await run(`payout-${txn.id}`, () => api(`/admin/payouts/${txn.id}/approve`, { method: 'POST', body: {} }), lang === 'zh' ? '提现已批准并记账。' : 'Payout approved and posted.')
  }

  async function reviewKyc(subjectType: 'user' | 'organization', subjectId: string, status: 'verified' | 'unverified') {
    await run(`kyc-${subjectId}`, () => api('/admin/kyc/review', { method: 'POST', body: { subjectType, subjectId, status } }), status === 'verified' ? (lang === 'zh' ? 'KYC 已通过。' : 'KYC approved.') : (lang === 'zh' ? 'KYC 已退回未验证。' : 'KYC returned to unverified.'))
  }

  async function reviewSkill(id: string, status: 'reviewed' | 'blocked') {
    await run(`skill-${id}`, () => api(`/admin/skills/${id}/review`, { method: 'POST', body: { status } }), status === 'reviewed' ? (lang === 'zh' ? '技能已审阅。' : 'Skill reviewed.') : (lang === 'zh' ? '技能已阻止。' : 'Skill blocked.'))
  }

  async function confirmPayment(intentId: string) {
    await run(`payment-${intentId}`, () => api(`/admin/payments/${intentId}/confirm`, { method: 'POST', body: {} }), lang === 'zh' ? '人工支付已确认并托管。' : 'Manual payment confirmed and escrowed.')
  }

  async function sealChain() {
    setBusy('seal')
    const result = await api<{ sealed: boolean; reason?: string; height?: number; eventCount?: number }>('/admin/chain/seal', { method: 'POST', body: {} })
    setBusy(null)
    if (result.error) {
      toast(errorCopy(result.error.code, lang, result.error.offline).body, 'error')
      return
    }
    toast(result.data?.sealed ? (lang === 'zh' ? `区块 ${result.data.height} 已封装，${result.data.eventCount} 个事件。` : `Block ${result.data.height} sealed with ${result.data.eventCount} events.`) : (lang === 'zh' ? '没有待锚定事件。' : 'No pending events.'), result.data?.sealed ? 'success' : 'info')
    void metrics.refetch()
    void audit.refetch()
  }

  async function resolveDispute(event: FormEvent) {
    event.preventDefault()
    if (!disputeTarget) return
    if (notes.trim().length < 5) {
      setDisputeError({ code: 'validation_failed', offline: false })
      return
    }
    const parsedRatio = Number(ratio)
    if (outcome === 'split' && (!Number.isFinite(parsedRatio) || parsedRatio <= 0 || parsedRatio >= 1)) {
      setDisputeError({ code: 'validation_failed', offline: false })
      return
    }
    setDisputeBusy(true)
    setDisputeError(null)
    const result = await api(`/admin/disputes/${disputeTarget.id}/resolve`, {
      method: 'POST',
      body: { outcome, notes: notes.trim(), splitRatio: outcome === 'split' ? parsedRatio : undefined },
    })
    setDisputeBusy(false)
    if (result.error) {
      setDisputeError({ code: result.error.code, offline: result.error.offline })
      return
    }
    setDisputeTarget(null)
    toast(lang === 'zh' ? '裁决已记录，资金按裁决处理。' : 'Ruling recorded; funds moved accordingly.', 'success')
    void metrics.refetch()
    void queue.refetch()
    void audit.refetch()
  }

  const m = metrics.data
  const q = queue.data
  const disputeCopy = disputeError ? errorCopy(disputeError.code, lang, disputeError.offline) : null
  const queueCounts = {
    disputes: q?.disputes.length,
    payouts: q?.payouts.length,
    kyc: q ? q.kyc.users.length + q.kyc.organizations.length : undefined,
    skills: q?.skills.length,
    payments: q?.manualPayments.length,
  }

  const auditColumns: Array<Column<AuditRow>> = [
    { key: 'action', header: lang === 'zh' ? '动作' : 'Action', render: (row) => <span className="mono text-[12px] text-primary">{row.action}</span> },
    { key: 'entity', header: lang === 'zh' ? '对象' : 'Entity', hideOnCard: true, render: (row) => <span className="mono text-[11px] text-muted">{row.entityType} · {row.entityId}</span> },
    { key: 'actor', header: lang === 'zh' ? '操作者' : 'Actor', align: 'right', render: (row) => <span className="text-[11px] text-muted">{row.actorType}{row.actorId ? ` · ${row.actorId}` : ''}</span> },
    { key: 'at', header: lang === 'zh' ? '时间' : 'Time', align: 'right', render: (row) => <span className="mono text-[11px] text-muted">{formatDateTime(row.createdAt, lang)}</span> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={lang === 'zh' ? '运营 · ADMIN' : 'OPS · ADMIN'}
        title={lang === 'zh' ? '运营台' : 'Operations console'}
        body={lang === 'zh' ? '争议、提现、KYC、技能、人工支付与公证链封装。所有指标来自沙箱账本。' : 'Disputes, payouts, KYC, skills, manual payments and chain sealing. Every metric comes from the sandbox ledger.'}
        actions={
          <>
            <SandboxChip />
            <Button variant="secondary" icon={Blocks} loading={busy === 'seal'} loadingLabel={lang === 'zh' ? '正在封装…' : 'Sealing…'} onClick={() => void sealChain()}>
              {lang === 'zh' ? '封装待锚定事件' : 'Seal pending events'}
            </Button>
          </>
        }
      />

      {metrics.error ? (
        <InlineNotice tone="danger" title={errorCopy(metrics.error.code, lang, metrics.error.offline).title}>{errorCopy(metrics.error.code, lang, metrics.error.offline).body}</InlineNotice>
      ) : null}

      {metrics.loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => <div key={index} className="h-24 rounded-[12px] border border-line bg-surface p-4"><Skeleton lines={3} /></div>)}
        </div>
      ) : m ? (
        <>
          <div className="grid gap-px overflow-hidden rounded-[12px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            <div className="bg-surface p-4">
              <div className="text-[12px] text-muted">{lang === 'zh' ? '已结算总额（混合币种）' : 'Settled gross (mixed currencies)'}</div>
              <div className="mono mt-1 text-[24px] leading-8 text-primary">{mixedMinor(m.gmv.grossMinor, lang)}</div>
              <div className="text-[11px] text-muted">{lang === 'zh' ? 'minor units · n=' : 'minor units · n='}{m.gmv.settledOrders} · {lang === 'zh' ? '不是生产 GMV' : 'not production GMV'}</div>
            </div>
            <div className="bg-surface p-4">
              <div className="text-[12px] text-muted">{lang === 'zh' ? '平台费 / 抽成' : 'Platform fee / take rate'}</div>
              <div className="mono mt-1 text-[24px] leading-8 text-primary">{mixedMinor(m.gmv.feeMinor, lang)}</div>
              <div className="text-[11px] text-muted">{m.takeRate === null ? (lang === 'zh' ? '样本不足' : 'Not enough data') : `${formatPercent(m.takeRate, lang, 2)} · n=${m.gmv.settledOrders}`}</div>
            </div>
            <div className="bg-surface p-4">
              <div className="text-[12px] text-muted">{lang === 'zh' ? '订单' : 'Orders'}</div>
              <div className="mono mt-1 text-[24px] leading-8 text-primary">{m.orders.total}</div>
              <div className="text-[11px] text-muted">{lang === 'zh' ? `活跃 ${m.orders.active} · 完成 ${m.orders.completed} · 退款 ${m.orders.refunded}` : `active ${m.orders.active} · completed ${m.orders.completed} · refunded ${m.orders.refunded}`}</div>
            </div>
            <div className="bg-surface p-4">
              <div className="text-[12px] text-muted">{lang === 'zh' ? '争议率 / 退款率' : 'Dispute / refund rate'}</div>
              <div className="mono mt-1 text-[24px] leading-8 text-primary">{m.disputes.open} {lang === 'zh' ? '未决' : 'open'}</div>
              <div className="text-[11px] text-muted">{m.disputes.disputeRate === null ? (lang === 'zh' ? '样本不足' : 'Not enough data') : `${formatPercent(m.disputes.disputeRate, lang, 2)} disputes`} · {m.refunds.count} refunds</div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <Card title={lang === 'zh' ? '每日结算（近 14 天）' : 'Daily settlements (last 14 days)'} meta={lang === 'zh' ? '金额为混合币种 minor units；逐行原值。' : 'Amounts are mixed-currency minor units, shown per day.'}>
              {m.daily.length ? (
                <div className="space-y-1">
                  {m.daily.map((day) => {
                    const max = Math.max(...m.daily.map((entry) => entry.gross), 1)
                    return (
                      <div key={day.day} className="flex items-center gap-3">
                        <span className="mono w-[88px] shrink-0 text-[11px] text-muted">{day.day}</span>
                        <div className="h-1.5 flex-1 rounded-full bg-line"><div className="h-1.5 rounded-full bg-accent" style={{ width: `${Math.min(100, (day.gross / max) * 100)}%` }} /></div>
                        <span className="mono w-[112px] shrink-0 text-right text-[11px] text-primary">{mixedMinor(day.gross, lang)}</span>
                        <span className="mono w-10 shrink-0 text-right text-[11px] text-muted">{day.orders}</span>
                      </div>
                    )
                  })}
                </div>
              ) : <div className="text-[12px] text-muted">{lang === 'zh' ? '近 14 天没有结算。' : 'No settlements in the last 14 days.'}</div>}
            </Card>
            <Card title={lang === 'zh' ? '负债与提现' : 'Liabilities and payouts'}>
              <div className="space-y-1.5 text-[12px]">
                {m.liabilities.length ? m.liabilities.map((entry) => (
                  <div key={`${entry.kind}-${entry.currency}`} className="flex justify-between gap-3"><span className="text-muted">{entry.kind} · {entry.currency}</span><span className="mono text-primary">{formatMoney(entry.balance, entry.currency, lang)}</span></div>
                )) : <div className="text-muted">{lang === 'zh' ? '没有负债记录。' : 'No liability entries.'}</div>}
                <div className="mt-1 flex justify-between gap-3 border-t border-line-subtle pt-1"><span className="text-muted">{lang === 'zh' ? '待处理提现' : 'Pending payouts'}</span><span className="mono text-primary">{mixedMinor(m.payouts.pendingMinor, lang)}</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '已支付提现' : 'Paid payouts'}</span><span className="mono text-primary">{mixedMinor(m.payouts.paidMinor, lang)}</span></div>
              </div>
              <div className="mt-2 text-[11px] leading-5 text-muted">{lang === 'zh' ? '所有财务指标来自沙箱账本，不是生产收入或 GMV。' : m.note}</div>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={lang === 'zh' ? '头部服务方' : 'Top providers'}>
              <div className="divide-y divide-line-subtle">
                {m.topProviders.map((provider) => (
                  <div key={`${provider.partyType}-${provider.partyId}`} className="flex items-center justify-between gap-2 py-1.5 text-[12px]">
                    <span className="text-secondary">{provider.partyType} · <span className="mono">{provider.partyId}</span></span>
                    <span className="mono text-primary">{mixedMinor(provider.net, lang)} · n={provider.orders}</span>
                  </div>
                ))}
                {m.topProviders.length === 0 ? <div className="py-2 text-[12px] text-muted">{lang === 'zh' ? '没有结算记录。' : 'No settlements.'}</div> : null}
              </div>
            </Card>
            <Card title={lang === 'zh' ? '其他读数' : 'Other readings'}>
              <div className="grid grid-cols-2 gap-3 text-[12px]">
                <div><div className="text-muted">{lang === 'zh' ? '重复买家' : 'Repeat buyers'}</div><div className="mono text-[20px] text-primary">{m.repeatBuyers}</div></div>
                <div><div className="text-muted">{lang === 'zh' ? '退款金额（混合）' : 'Refunds (mixed)'}</div><div className="mono text-[20px] text-primary">{mixedMinor(m.refunds.amountMinor, lang)}</div><div className="text-[11px] text-muted">{m.refunds.count} · {m.refunds.refundRate === null ? '—' : formatPercent(m.refunds.refundRate, lang, 2)}</div></div>
                <div><div className="text-muted">{lang === 'zh' ? '待锚定事件' : 'Pending chain events'}</div><div className="mono text-[20px] text-primary">{m.chain.pendingEvents}</div></div>
                <div><div className="text-muted">{lang === 'zh' ? '模式' : 'Mode'}</div><div className="mono text-[20px] text-primary">{m.mode}</div></div>
              </div>
            </Card>
          </div>
        </>
      ) : null}

      <Tabs
        items={[
          { id: 'disputes', label: lang === 'zh' ? '争议' : 'Disputes', count: queueCounts.disputes },
          { id: 'payouts', label: lang === 'zh' ? '提现' : 'Payouts', count: queueCounts.payouts },
          { id: 'kyc', label: 'KYC', count: queueCounts.kyc },
          { id: 'skills', label: lang === 'zh' ? '技能' : 'Skills', count: queueCounts.skills },
          { id: 'payments', label: lang === 'zh' ? '人工支付' : 'Manual payment', count: queueCounts.payments },
          { id: 'audit', label: lang === 'zh' ? '审计' : 'Audit', count: audit.data?.items.length },
        ]}
        value={tab}
        onChange={setTab}
        ariaLabel={lang === 'zh' ? '运营队列' : 'Ops queues'}
      />

      {queue.error ? (
        <InlineNotice tone="danger" title={errorCopy(queue.error.code, lang, queue.error.offline).title}>{errorCopy(queue.error.code, lang, queue.error.offline).body}</InlineNotice>
      ) : tab === 'audit' ? (
        audit.error ? <InlineNotice tone="danger">{errorCopy(audit.error.code, lang, audit.error.offline).body}</InlineNotice> : (
          <DataTable
            columns={auditColumns}
            rows={audit.data?.items ?? []}
            getKey={(row) => row.id}
            loading={audit.loading}
            title={lang === 'zh' ? '审计记录' : 'Audit log'}
            cardTitle={(row) => <span className="mono text-[12px]">{row.action}</span>}
            empty={<div className="text-[12px] text-muted">{lang === 'zh' ? '还没有审计记录。' : 'No audit records.'}</div>}
          />
        )
      ) : queue.loading ? (
        <div className="space-y-2">{[0, 1, 2].map((index) => <div key={index} className="h-20 rounded-[8px] border border-line bg-surface p-4"><Skeleton lines={2} /></div>)}</div>
      ) : tab === 'disputes' ? (
        q?.disputes.length ? (
          <div className="space-y-2">
            {q.disputes.map((dispute) => (
              <div key={dispute.id} className="rounded-[10px] border border-line bg-surface p-4" style={{ boxShadow: 'inset 3px 0 0 var(--danger)' }}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mono text-[11px] text-muted">{dispute.id}</span>
                      <StatusChip tone={dispute.status === 'reviewing' ? 'review' : 'danger'} label={statusLabel('dispute', dispute.status, lang)} showIcon={false} />
                      <span className="mono text-[11px] text-muted">order {dispute.orderId}</span>
                    </div>
                    <p className="mt-1 text-[13px] leading-6 text-secondary">{dispute.reason}</p>
                    <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-muted">
                      <span>{lang === 'zh' ? '材料 ' : 'evidence '}{dispute.evidence.length}</span>
                      <span>{formatDateTime(dispute.createdAt, lang)}</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="mono text-[13px] text-primary">{formatMoney(dispute.amountMinor, dispute.currency, lang)}</span>
                    <Button size="sm" variant="secondary" onClick={() => { setOutcome('buyer_refund'); setNotes(''); setRatio('0.5'); setDisputeError(null); setDisputeTarget(dispute) }}>{lang === 'zh' ? '记录裁决' : 'Record ruling'}</Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : <EmptyState icon={ShieldCheck} title={lang === 'zh' ? '没有未决争议' : 'No open disputes'} body={lang === 'zh' ? '新增争议会出现在这里，按开启时间排序。' : 'New disputes appear here, oldest first.'} />
      ) : tab === 'payouts' ? (
        q?.payouts.length ? (
          <div className="space-y-2">
            {q.payouts.map((payout) => (
              <div key={payout.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line bg-surface p-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mono text-[11px] text-muted">{payout.id}</span>
                    <StatusChip tone="warn" label={lang === 'zh' ? '待处理' : 'Pending'} showIcon={false} />
                  </div>
                  <div className="mono mt-1 text-[11px] text-muted">{payout.actorType} · {payout.actorId ?? '—'} · {formatDateTime(payout.createdAt, lang)}</div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="mono text-[14px] text-primary">{formatMoney(payout.amountMinor, payout.currency, lang)}</span>
                  <Button size="sm" variant="secondary" icon={Check} loading={busy === `payout-${payout.id}`} onClick={() => void approvePayout(payout)}>{lang === 'zh' ? '批准' : 'Approve'}</Button>
                </div>
              </div>
            ))}
          </div>
        ) : <EmptyState icon={Check} title={lang === 'zh' ? '没有待处理提现' : 'No pending payouts'} body={lang === 'zh' ? '提现请求会先进入此队列，批准后才记账。' : 'Payout requests queue here; approval posts the ledger entry.'} />
      ) : tab === 'kyc' ? (
        q && (q.kyc.users.length || q.kyc.organizations.length) ? (
          <div className="space-y-2">
            {q.kyc.users.map((candidate) => (
              <div key={candidate.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line bg-surface p-3">
                <div><div className="flex flex-wrap items-center gap-2"><span className="text-[13px] font-medium text-primary">{candidate.displayName}</span><StatusChip tone="warn" label={`KYC ${kycLabel(candidate.kycStatus, lang)}`} showIcon={false} /></div><div className="mono text-[11px] text-muted">{candidate.id} · {candidate.email} · {candidate.country ?? '—'}</div></div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" loading={busy === `kyc-${candidate.id}`} onClick={() => void reviewKyc('user', candidate.id, 'verified')}>{lang === 'zh' ? '通过' : 'Approve'}</Button>
                  <Button size="sm" variant="quiet" onClick={() => void reviewKyc('user', candidate.id, 'unverified')}>{lang === 'zh' ? '退回' : 'Return'}</Button>
                </div>
              </div>
            ))}
            {q.kyc.organizations.map((org) => (
              <div key={org.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line bg-surface p-3">
                <div><div className="flex flex-wrap items-center gap-2"><span className="text-[13px] font-medium text-primary">{org.name}</span><StatusChip tone="warn" label={`KYC ${kycLabel(org.kycStatus ?? 'pending', lang)}`} showIcon={false} /><StatusChip tone="neutral" label={org.kind} showIcon={false} /></div><div className="mono text-[11px] text-muted">{org.id} · {org.country ?? '—'}</div></div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" loading={busy === `kyc-${org.id}`} onClick={() => void reviewKyc('organization', org.id, 'verified')}>{lang === 'zh' ? '通过' : 'Approve'}</Button>
                  <Button size="sm" variant="quiet" onClick={() => void reviewKyc('organization', org.id, 'unverified')}>{lang === 'zh' ? '退回' : 'Return'}</Button>
                </div>
              </div>
            ))}
          </div>
        ) : <EmptyState icon={ShieldCheck} title={lang === 'zh' ? '没有待审 KYC' : 'No pending KYC'} body={lang === 'zh' ? '新提交的身份验证会出现在这里。' : 'New identity submissions appear here.'} />
      ) : tab === 'skills' ? (
        q?.skills.length ? (
          <div className="space-y-2">
            {q.skills.map((skill) => (
              <div key={skill.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line bg-surface p-3">
                <div><div className="flex flex-wrap items-center gap-2"><span className="text-[13px] font-medium text-primary">{skill.name}</span><StatusChip tone="warn" label={miscStatusLabel('skill', skill.reviewStatus, lang)} showIcon={false} /></div><div className="mono text-[11px] text-muted">{skill.id} · v{skill.version} · {skill.authorType} {skill.authorId}</div></div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" loading={busy === `skill-${skill.id}`} onClick={() => void reviewSkill(skill.id, 'reviewed')}>{lang === 'zh' ? '审阅通过' : 'Review'}</Button>
                  <Button size="sm" variant="quiet" onClick={() => void reviewSkill(skill.id, 'blocked')}>{lang === 'zh' ? '阻止' : 'Block'}</Button>
                </div>
              </div>
            ))}
          </div>
        ) : <EmptyState icon={Database} title={lang === 'zh' ? '没有待审技能' : 'No draft skills'} body={lang === 'zh' ? '草稿技能进入此队列，审阅后才能在市场展示。' : 'Draft skills queue here before they appear in the market.'} />
      ) : tab === 'payments' ? (
        q?.manualPayments.length ? (
          <div className="space-y-2">
            {q.manualPayments.map((intent) => (
              <div key={intent.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line bg-surface p-3">
                <div><div className="flex flex-wrap items-center gap-2"><span className="mono text-[11px] text-muted">{intent.id}</span><StatusChip tone="warn" label={miscStatusLabel('paymentIntent', intent.status, lang)} showIcon={false} /></div><div className="mono mt-1 text-[11px] text-muted">order {intent.orderId} · {formatDateTime(intent.createdAt, lang)}</div></div>
                <div className="flex items-center gap-3">
                  <span className="mono text-[13px] text-primary">{formatMoney(intent.amountMinor, intent.currency, lang)}</span>
                  <Button size="sm" variant="secondary" icon={Check} loading={busy === `payment-${intent.id}`} onClick={() => void confirmPayment(intent.id)}>{lang === 'zh' ? '确认支付' : 'Confirm'}</Button>
                </div>
              </div>
            ))}
          </div>
        ) : <EmptyState icon={Terminal} title={lang === 'zh' ? '没有待确认支付' : 'No manual payments'} body={lang === 'zh' ? '需要人工确认的法币支付意图会出现在这里。' : 'Payment intents requiring manual confirmation appear here.'} />
      ) : null}

      <Dialog
        open={Boolean(disputeTarget)}
        onClose={() => setDisputeTarget(null)}
        title={lang === 'zh' ? '记录争议裁决' : 'Record a dispute ruling'}
        description={lang === 'zh' ? '裁决会写入订单、审计与公证事件。已释放订单不能通过此流程退款。' : 'A ruling writes to the order, audit and notary events. Released orders cannot be refunded through this flow.'}
        size="md"
        footer={
          <>
            <Button variant="quiet" onClick={() => setDisputeTarget(null)}>{t('action.close')}</Button>
            <Button variant="primary" type="submit" form="dispute-resolution-form" loading={disputeBusy} loadingLabel={lang === 'zh' ? '正在记录…' : 'Recording…'}>{lang === 'zh' ? '记录裁决' : 'Record ruling'}</Button>
          </>
        }
      >
        <form id="dispute-resolution-form" onSubmit={resolveDispute} className="space-y-4">
          {disputeCopy ? <InlineNotice tone="danger" title={disputeCopy.title}>{disputeCopy.body}<div className="mono mt-1 text-[11px] opacity-70">{disputeError?.code}</div></InlineNotice> : null}
          {disputeTarget ? (
            <div className="rounded-[8px] border border-line bg-surface-sunken p-3 text-[12px] leading-5">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="mono text-muted">{disputeTarget.id}</span><span className="mono text-primary">{formatMoney(disputeTarget.amountMinor, disputeTarget.currency, lang)}</span></div>
              <p className="mt-1 text-secondary">{disputeTarget.reason}</p>
              <div className="text-muted">order {disputeTarget.orderId} · {disputeTarget.evidence.length} {lang === 'zh' ? '条材料' : disputeTarget.evidence.length === 1 ? 'evidence item' : 'evidence items'}</div>
            </div>
          ) : null}
          <Field label={lang === 'zh' ? '裁决结果' : 'Outcome'} htmlFor="dispute-outcome" required>
            <Select id="dispute-outcome" value={outcome} onChange={(event) => setOutcome(event.target.value as typeof outcome)}>
              <option value="buyer_refund">{outcomeLabel('buyer_refund', lang)}</option>
              <option value="seller_paid">{outcomeLabel('seller_paid', lang)}</option>
              <option value="split">{outcomeLabel('split', lang)}</option>
            </Select>
          </Field>
          {outcome === 'split' ? (
            <Field label={lang === 'zh' ? '服务方比例' : 'Provider share'} htmlFor="dispute-ratio" required hint={lang === 'zh' ? '0–1 之间；买家获得其余部分。' : 'Between 0 and 1; the buyer receives the rest.'}>
              <Input id="dispute-ratio" inputMode="decimal" value={ratio} onChange={(event) => setRatio(event.target.value)} className="mono text-right" />
            </Field>
          ) : null}
          <Field label={t('field.notes')} htmlFor="dispute-notes" required hint={lang === 'zh' ? '至少 5 个字符，写入裁决记录。' : 'At least 5 characters, written to the ruling.'}>
            <Textarea id="dispute-notes" value={notes} onChange={(event) => setNotes(event.target.value)} className="min-h-24" maxLength={4000} />
          </Field>
          {disputeTarget && outcome === 'split' ? (
            <div className="rounded-[8px] border border-line bg-surface-sunken p-3 text-[12px] leading-5">
              <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '买家退回' : 'Buyer refund'}</span><span className="mono text-primary">{formatMoney(Math.round(disputeTarget.amountMinor * (1 - Number(ratio))), disputeTarget.currency, lang)}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '服务方总额' : 'Provider gross'}</span><span className="mono text-primary">{formatMoney(Math.round(disputeTarget.amountMinor * Number(ratio)), disputeTarget.currency, lang)}</span></div>
              <div className="mt-1 text-[11px] text-muted">{lang === 'zh' ? '平台费按比例从服务方部分扣除；净额以 API 结算为准。' : 'The fee applies to the provider share; net is governed by the API settlement.'}</div>
            </div>
          ) : null}
          <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '裁决提交后立即执行对应资金处理，订单争议状态变为已裁决。' : 'The ruling immediately executes the corresponding money movement; the dispute becomes resolved.'}</div>
        </form>
      </Dialog>
    </div>
  )
}
