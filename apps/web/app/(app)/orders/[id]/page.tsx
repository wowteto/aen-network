'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  Lock,
  ReceiptText,
  ShieldCheck,
  Split,
  TimerReset,
} from 'lucide-react'
import { PLATFORM_FEE_BPS_A2A, MIN_FEE_MINOR, type AcceptanceCriterion } from '@aen/shared'
import { api, newIdempotencyKey, useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import {
  categoryLabel,
  costsNote,
  eventLabel,
  formatDateTime,
  formatMoney,
  formatPercent,
  miscStatusLabel,
  parseMoneyInput,
  scoreLabel,
  statusLabel,
  timeLeft,
} from '@/lib/status'
import type { OrderDetail, RubricRow, Service, Transaction, Verification } from '@/lib/types'
import { Button, Card, Checkbox, EmptyState, Field, InlineNotice, Input, Select, Skeleton, StatusChip, Textarea } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { Amount, MoneyBlock, SandboxChip } from '@/components/ui/Money'
import { Hash, Ref } from '@/components/ui/Hash'
import { OrderStatusHeader } from '@/components/ui/OrderStatusHeader'
import { CriteriaList } from '@/components/ui/Criteria'
import { Timeline } from '@/components/ui/Provenance'
import { ApiProblem } from '@/components/AppStates'

type ActionName = 'fund' | 'deliver' | 'verify' | 'release' | 'dispute' | 'cancel' | 'procure' | 'error'

interface ActionError {
  code: string
  offline: boolean
}

function localInput(daysAhead: number): string {
  const date = new Date(Date.now() + daysAhead * 24 * 3600 * 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function orderTitle(detail: OrderDetail): string {
  const terms = detail.order.terms
  const termTitle = terms && typeof terms.taskTitle === 'string' ? terms.taskTitle : null
  const serviceTitle = terms && typeof terms.serviceTitle === 'string' ? terms.serviceTitle : null
  return detail.task?.title ?? termTitle ?? serviceTitle ?? detail.order.id
}

function txnLabel(kind: string, lang: 'zh' | 'en'): string {
  const map: Record<string, { zh: string; en: string }> = {
    fund: { zh: '托管入账', en: 'Escrow funding' },
    release: { zh: '结算释放', en: 'Settlement release' },
    refund: { zh: '退款', en: 'Refund' },
    payout: { zh: '提现', en: 'Payout' },
    agent_spend: { zh: '智能体预算支出', en: 'Agent budget spend' },
    adjustment: { zh: '账务调整', en: 'Adjustment' },
  }
  const entry = map[kind]
  return entry ? entry[lang] : kind
}

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params?.id
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const { toast } = useToast()
  const detail = useApi<OrderDetail>(id ? `/orders/${id}` : null)

  const [dialog, setDialog] = useState<ActionName | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<ActionError | null>(null)
  const [failError, setFailError] = useState<ActionError | null>(null)

  const [fundSource, setFundSource] = useState<'fiat' | 'agent_budget'>('fiat')
  const [deliverSummary, setDeliverSummary] = useState('')
  const [deliverContent, setDeliverContent] = useState('')
  const [deliverFiles, setDeliverFiles] = useState('')
  const [verifyVerdict, setVerifyVerdict] = useState<'pass' | 'fail' | 'needs_revision'>('pass')
  const [verifyScore, setVerifyScore] = useState('')
  const [verifyNotes, setVerifyNotes] = useState('')
  const [disputeReason, setDisputeReason] = useState('')
  const [disputeEvidence, setDisputeEvidence] = useState('')
  const [cancelReason, setCancelReason] = useState('')
  const [procureServiceId, setProcureServiceId] = useState('')
  const [procureAmount, setProcureAmount] = useState('')
  const [procureDeadline, setProcureDeadline] = useState(localInput(3))
  const [procureAutoFund, setProcureAutoFund] = useState(true)
  const procureServices = useApi<{ items: Service[] }>(dialog === 'procure' ? '/services?status=active&limit=60' : null)

  useEffect(() => {
    if (!id || detail.loading) return
  }, [id, detail.loading])

  if (!id) return null

  if (detail.loading) {
    return (
      <div className="space-y-4">
        <Skeleton lines={2} />
        <div className="rounded-[12px] border border-line bg-surface p-5"><Skeleton lines={8} /></div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-h-[380px] rounded-[12px] border border-line bg-surface p-5"><Skeleton lines={10} /></div>
          <div className="min-h-[300px] rounded-[12px] border border-line bg-surface p-5"><Skeleton lines={8} /></div>
        </div>
      </div>
    )
  }

  if (detail.error) {
    if (detail.error.status === 404) {
      return (
        <div className="space-y-6">
          <h1 className="sr-only">{lang === 'zh' ? '找不到这个订单' : 'Order not found'}</h1>
          <EmptyState
            icon={ReceiptText}
            title={lang === 'zh' ? '找不到这个订单' : 'That order was not found'}
            body={lang === 'zh' ? '编号可能输入有误。可以从订单列表重新进入。' : 'The ID may be wrong. Start again from your orders.'}
            action={<Link href="/orders" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('nav.orders')}</Link>}
          />
        </div>
      )
    }
    return <ApiProblem error={detail.error} onRetry={() => void detail.refetch()} />
  }

  const data = detail.data
  if (!data) return <ApiProblem error={{ code: 'unexpected', message: 'No data', status: 200, offline: false }} onRetry={() => void detail.refetch()} />
  const order = data.order
  const currency = order.currency
  const can = data.can
  const hasActions = Object.values(can).some(Boolean)
  const disputeHeld = order.disputeStatus === 'open' || order.disputeStatus === 'reviewing'
  const childrenSpend = data.children.reduce((sum, child) => sum + child.amountMinor, 0)
  const remainingCap = order.amountMinor - childrenSpend
  const latestChildIndex = data.children.length

  const copy = actionError ? errorCopy(actionError.code, lang, actionError.offline) : null
  const failCopy = failError ? errorCopy(failError.code, lang, failError.offline) : null

  function openDialog(next: ActionName) {
    setActionError(null)
    setDialog(next)
    if (next === 'fund') setFundSource(order.buyerType === 'agent' ? 'agent_budget' : 'fiat')
    if (next === 'procure') {
      setProcureServiceId('')
      setProcureAmount('')
      setProcureDeadline(localInput(3))
      setProcureAutoFund(true)
    }
  }

  async function refreshAndToast(message: string) {
    await detail.refetch()
    toast(message, 'success')
    setDialog(null)
  }

  function showError(error: ActionError, insideDialog: boolean) {
    if (insideDialog) setActionError(error)
    else {
      setFailError(error)
    }
  }

  async function startWork() {
    setBusy('start')
    setFailError(null)
    const result = await api(`/orders/${id}/start`, { method: 'POST', body: {} })
    setBusy(null)
    if (result.error) {
      showError({ code: result.error.code, offline: result.error.offline }, false)
      return
    }
    await refreshAndToast(lang === 'zh' ? '已开始执行。请按期交付。' : 'Work started. Deliver by the deadline.')
  }

  async function autoVerify() {
    setBusy('auto')
    setFailError(null)
    const result = await api<{ status: string }>(`/orders/${id}/auto-verify`, { method: 'POST', body: {} })
    setBusy(null)
    if (result.error) {
      showError({ code: result.error.code, offline: result.error.offline }, false)
      return
    }
    await refreshAndToast(lang === 'zh' ? '自动验收已记录。' : 'Automatic verification recorded.')
  }

  async function fund() {
    setBusy('fund')
    setActionError(null)
    const result = await api<{ funded: boolean; requiresConfirmation: boolean }>(`/orders/${id}/fund`, {
      method: 'POST',
      body: { source: fundSource },
      idempotencyKey: newIdempotencyKey('fund'),
    })
    setBusy(null)
    if (result.error) {
      showError({ code: result.error.code, offline: result.error.offline }, true)
      return
    }
    if (result.data?.requiresConfirmation) {
      setDialog(null)
      toast(lang === 'zh' ? '支付意图已创建，等待运营确认后才进入托管。' : 'Payment intent created; escrow funds after ops confirmation.', 'info')
      void detail.refetch()
      return
    }
    await refreshAndToast(lang === 'zh' ? `${formatMoney(order.amountMinor, currency, lang)} 已托管，服务方可以开始。` : `${formatMoney(order.amountMinor, currency, lang)} is in escrow. The provider can start.`)
  }

  async function deliver(event: FormEvent) {
    event.preventDefault()
    if (!deliverSummary.trim()) {
      setActionError({ code: 'validation_failed', offline: false })
      return
    }
    setBusy('deliver')
    setActionError(null)
    const files = deliverFiles.split('\n').map((line) => line.trim()).filter(Boolean)
    const result = await api(`/orders/${id}/deliver`, {
      method: 'POST',
      body: { summary: deliverSummary.trim(), content: deliverContent, files },
    })
    setBusy(null)
    if (result.error) {
      showError({ code: result.error.code, offline: result.error.offline }, true)
      return
    }
    await refreshAndToast(lang === 'zh' ? '交付物已提交，带内容哈希。' : 'Deliverable submitted with a content hash.')
  }

  async function verify(event: FormEvent) {
    event.preventDefault()
    setBusy('verify')
    setActionError(null)
    let score: number | null = null
    if (verifyScore.trim()) {
      score = Number(verifyScore)
      if (!Number.isFinite(score) || score < 0 || score > 1) {
        setBusy(null)
        setActionError({ code: 'validation_failed', offline: false })
        return
      }
    }
    const result = await api(`/orders/${id}/verify`, {
      method: 'POST',
      body: { verdict: verifyVerdict, score, notes: verifyNotes.trim() || undefined },
    })
    setBusy(null)
    if (result.error) {
      showError({ code: result.error.code, offline: result.error.offline }, true)
      return
    }
    const message =
      verifyVerdict === 'pass'
        ? lang === 'zh' ? '验收已通过。下一步可以释放托管资金。' : 'Verification passed. The next step is releasing escrow.'
        : lang === 'zh' ? '已退回执行中，等待服务方修改或双方处理争议。' : 'Returned to in progress, awaiting a revision or a dispute.'
    await refreshAndToast(message)
  }

  async function release() {
    setBusy('release')
    setActionError(null)
    const result = await api<{ settlement?: { netMinor: number } }>(`/orders/${id}/release`, {
      method: 'POST',
      body: {},
      idempotencyKey: newIdempotencyKey('release'),
    })
    setBusy(null)
    if (result.error) {
      showError({ code: result.error.code, offline: result.error.offline }, true)
      return
    }
    const net = order.amountMinor - order.feeMinor
    await refreshAndToast(lang === 'zh' ? `已释放 ${formatMoney(net, currency, lang)}。收据与凭证已签发。` : `Released ${formatMoney(net, currency, lang)}. Receipt and credentials issued.`)
  }

  async function openDispute(event: FormEvent) {
    event.preventDefault()
    if (disputeReason.trim().length < 10) {
      setActionError({ code: 'validation_failed', offline: false })
      return
    }
    setBusy('dispute')
    setActionError(null)
    const evidence = disputeEvidence.split('\n').map((line) => line.trim()).filter(Boolean)
    const result = await api(`/orders/${id}/dispute`, { method: 'POST', body: { reason: disputeReason.trim(), evidence } })
    setBusy(null)
    if (result.error) {
      showError({ code: result.error.code, offline: result.error.offline }, true)
      return
    }
    await refreshAndToast(lang === 'zh' ? '争议已开启。资金保持托管，等待平台裁决。' : 'Dispute opened. Funds stay held pending a platform ruling.')
  }

  async function cancel(event: FormEvent) {
    event.preventDefault()
    setBusy('cancel')
    setActionError(null)
    const result = await api(`/orders/${id}/cancel`, { method: 'POST', body: { reason: cancelReason.trim() || undefined } })
    setBusy(null)
    if (result.error) {
      showError({ code: result.error.code, offline: result.error.offline }, true)
      return
    }
    await refreshAndToast(
      order.paymentStatus === 'funded'
        ? lang === 'zh' ? '订单已取消，托管资金将全额退回。' : 'Order cancelled; escrow is fully refunded.'
        : lang === 'zh' ? '订单已取消，未产生扣款。' : 'Order cancelled; nothing was charged.',
    )
  }

  async function procure(event: FormEvent) {
    event.preventDefault()
    const service = procureServices.data?.items.find((item) => item.id === procureServiceId)
    if (!service) {
      setActionError({ code: 'validation_failed', offline: false })
      return
    }
    const parsed = parseMoneyInput(procureAmount)
    if (parsed.minor === null || parsed.minor <= 0) {
      setActionError({ code: 'validation_failed', offline: false })
      return
    }
    if (parsed.minor + childrenSpend > order.amountMinor) {
      setActionError({ code: 'subtask_budget_exceeded', offline: false })
      return
    }
    const deadlineDate = new Date(procureDeadline)
    if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
      setActionError({ code: 'validation_failed', offline: false })
      return
    }
    const criteria: AcceptanceCriterion[] = [
      { key: 'deliverable', label: '交付物内容完整', weight: 1, method: 'auto', rule: { type: 'min_chars', value: 20 } },
    ]
    setBusy('procure')
    setActionError(null)
    const result = await api<{ order: { id: string }; funding: unknown }>(`/orders/${id}/subtasks`, {
      method: 'POST',
      body: {
        serviceId: service.id,
        amountMinor: parsed.minor,
        deadlineAt: deadlineDate.toISOString(),
        acceptanceCriteria: criteria,
        autoFund: procureAutoFund,
      },
      idempotencyKey: newIdempotencyKey('subtask'),
    })
    setBusy(null)
    if (result.error) {
      showError({ code: result.error.code, offline: result.error.offline }, true)
      return
    }
    await refreshAndToast(lang === 'zh' ? '子任务已创建。费率 5%，子订单可从父订单预算中追踪。' : 'Subtask created at a 5% fee, traceable against the parent budget.')
  }

  const title = orderTitle(data)
  const taskLink = data.task?.id ?? null

  const actionButtons: Array<{ key: string; label: string; primary?: boolean; onClick: () => void; loading?: boolean; icon?: typeof Lock }> = []
  if (can.fund) actionButtons.push({ key: 'fund', label: t('action.fund'), primary: true, onClick: () => openDialog('fund'), icon: Lock })
  if (can.start) actionButtons.push({ key: 'start', label: t('action.start'), primary: true, onClick: () => void startWork(), loading: busy === 'start' })
  if (can.deliver) actionButtons.push({ key: 'deliver', label: t('action.deliver'), primary: true, onClick: () => openDialog('deliver') })
  if (can.verify) actionButtons.push({ key: 'verify', label: t('action.verify'), primary: true, onClick: () => openDialog('verify') })
  if (can.autoVerify) actionButtons.push({ key: 'auto', label: t('action.autoVerify'), primary: !can.verify, onClick: () => void autoVerify(), loading: busy === 'auto' })
  if (can.release) actionButtons.push({ key: 'release', label: t('action.release'), primary: true, onClick: () => openDialog('release'), icon: ShieldCheck })
  if (can.procure) actionButtons.push({ key: 'procure', label: t('action.procure'), onClick: () => openDialog('procure') })
  if (can.dispute) actionButtons.push({ key: 'dispute', label: t('action.dispute'), onClick: () => openDialog('dispute'), icon: AlertTriangle })
  if (can.cancel) actionButtons.push({ key: 'cancel', label: t('action.cancel'), onClick: () => openDialog('cancel') })

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
        <Link href="/orders" className="inline-flex min-h-9 items-center gap-1.5 underline decoration-1 underline-offset-2 hover:text-primary">
          <ArrowLeft size={13} aria-hidden="true" /> {t('nav.orders')}
        </Link>
        {taskLink ? (
          <>
            <span className="text-line">/</span>
            <Link href={`/tasks/${taskLink}`} className="underline decoration-1 underline-offset-2 hover:text-primary">{lang === 'zh' ? '任务' : 'Task'} · {data.task?.title}</Link>
          </>
        ) : null}
        {order.parentOrderId ? (
          <>
            <span className="text-line">/</span>
            <Link href={`/orders/${order.parentOrderId}`} className="underline decoration-1 underline-offset-2 hover:text-primary">{lang === 'zh' ? '父订单' : 'Parent order'}</Link>
          </>
        ) : null}
      </div>

      <div>
        <h1 className="max-w-[900px] text-[26px] font-medium leading-[34px] text-primary sm:text-[32px] sm:leading-[40px]">{title}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted">
          <span>{categoryLabel(data.task?.category ?? (typeof order.terms?.category === 'string' ? order.terms.category : undefined), lang)}</span>
          <span className="text-line">·</span>
          <span className="mono">{order.id}</span>
          <span className="text-line">·</span>
          <span>{lang === 'zh' ? '创建于' : 'created'} {formatDateTime(order.createdAt, lang)}</span>
          {data.sandbox ? <SandboxChip /> : null}
        </div>
      </div>

      <OrderStatusHeader
        order={order}
        taskStatus={data.task?.status}
        can={can}
        viewer={{ ownsBuyer: order.buyerId === user?.id, ownsSeller: order.sellerId === user?.id }}
        className="pt-1 lg:sticky lg:top-14 lg:z-[5]"
      />

      {disputeHeld ? (
        <InlineNotice tone="danger" title={lang === 'zh' ? '争议冻结中，资金不会自动释放' : 'Dispute hold — funds will not auto-release'}>
          {lang === 'zh' ? '平台将按记录的材料给出书面裁决，目标为 72 小时内。' : 'The platform will record a written ruling from the submitted evidence, targeted within 72 hours.'}
        </InlineNotice>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="order-2 space-y-6 lg:order-1">
          <Card
            title={lang === 'zh' ? '交付物' : 'Deliverables'}
            meta={`${data.deliverables.length} ${lang === 'zh' ? '份提交' : 'submissions'}`}
          >
            {data.deliverables.length ? (
              <div className="space-y-4">
                {data.deliverables.map((deliverable) => (
                  <div key={deliverable.id} className="rounded-[10px] border border-line p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="mono text-[12px] text-muted">{deliverable.id}</span>
                          <StatusChip tone={deliverable.status === 'accepted' ? 'positive' : deliverable.status === 'rejected' ? 'danger' : deliverable.status === 'revision_requested' ? 'warn' : 'neutral'} label={miscStatusLabel('deliverable', deliverable.status, lang)} showIcon={false} />
                        </div>
                        <div className="mt-1 text-[14px] font-medium text-primary">{deliverable.summary}</div>
                        <div className="mt-0.5 text-[11px] text-muted">{formatDateTime(deliverable.createdAt, lang)} · {deliverable.submittedByType}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-muted">{lang === 'zh' ? '内容哈希' : 'Content hash'}</div>
                        <Hash value={deliverable.contentHash} />
                      </div>
                    </div>
                    {deliverable.files.length ? (
                      <div className="mt-2 border-t border-line-subtle pt-2">
                        <div className="text-[11px] text-muted">{lang === 'zh' ? '文件引用' : 'File references'}</div>
                        <ul className="mt-1 space-y-0.5">
                          {deliverable.files.map((file) => (
                            <li key={file} className="flex items-center justify-between gap-2 text-[12px]">
                              <span className="mono break-all text-secondary">{file}</span>
                              <button type="button" onClick={() => void navigator.clipboard.writeText(file)} className="inline-flex min-h-8 items-center gap-1 rounded-[6px] px-1.5 text-muted hover:bg-surface-sunken hover:text-primary">
                                <Copy size={12} aria-hidden="true" /> {t('action.copy')}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {deliverable.content ? (
                      <details className="mt-2 border-t border-line-subtle pt-2">
                        <summary className="cursor-pointer text-[12px] text-secondary underline underline-offset-2">{lang === 'zh' ? '查看交付内容' : 'View deliverable content'}</summary>
                        <p className="mt-2 whitespace-pre-wrap text-[13px] leading-6 text-secondary">{deliverable.content}</p>
                      </details>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[13px] text-muted">
                <Download size={15} aria-hidden="true" />
                {lang === 'zh' ? '还没有交付物。服务方提交后会带内容哈希出现在这里。' : 'No deliverable yet. A hash-stamped submission appears here.'}
              </div>
            )}
          </Card>

          {data.verifications.length ? (
            <Card title={t('action.verify')} meta={lang === 'zh' ? '每条记录带验收人类型、结论与逐项结果。' : 'Each record carries the verifier, verdict and per-criterion result.'}>
              <div className="space-y-4">
                {data.verifications.map((verification) => (
                  <VerificationBlock key={verification.id} verification={verification} criteria={order.acceptanceCriteria} threshold={order.threshold} />
                ))}
              </div>
            </Card>
          ) : null}

          {data.dispute ? (
            <Card
              title={lang === 'zh' ? '争议' : 'Dispute'}
              actions={<StatusChip tone={data.dispute.status === 'resolved' ? 'inert' : data.dispute.status === 'reviewing' ? 'review' : 'danger'} label={statusLabel('dispute', data.dispute.status, lang)} />}
            >
              <div className="space-y-3 text-[13px] leading-6">
                <div>
                  <div className="text-[11px] text-muted">{lang === 'zh' ? '开启方' : 'Opened by'}</div>
                  <div className="text-primary">{data.dispute.openedByType} · {formatDateTime(data.dispute.createdAt, lang)}</div>
                </div>
                <div>
                  <div className="text-[11px] text-muted">{lang === 'zh' ? '理由' : 'Reason'}</div>
                  <p className="whitespace-pre-wrap text-secondary">{data.dispute.reason}</p>
                </div>
                {data.dispute.evidence.length ? (
                  <div>
                    <div className="text-[11px] text-muted">{lang === 'zh' ? '材料' : 'Evidence'}</div>
                    <ul className="mt-1 space-y-0.5">
                      {data.dispute.evidence.map((item) => <li key={String(item)} className="mono break-all text-[12px] text-secondary">{String(item)}</li>)}
                    </ul>
                  </div>
                ) : null}
                {data.dispute.status === 'resolved' ? (
                  <div className="rounded-[8px] border border-line bg-surface-sunken p-3">
                    <div className="text-[11px] text-muted">{lang === 'zh' ? '裁决' : 'Ruling'}</div>
                    <div className="text-primary">{miscStatusLabel('disputeOutcome', data.dispute.outcome, lang)}</div>
                    <p className="mt-1 text-secondary">{data.dispute.resolutionNotes ?? '—'}</p>
                    <div className="mt-1 text-[11px] text-muted">{data.dispute.resolvedAt ? formatDateTime(data.dispute.resolvedAt, lang) : ''}</div>
                  </div>
                ) : (
                  <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '争议期间资金保持托管，裁决前不会自动释放。' : 'Funds stay in escrow and will not auto-release before a ruling.'}</div>
                )}
              </div>
            </Card>
          ) : null}

          {data.children.length ? (
            <Card
              title={lang === 'zh' ? '子任务' : 'Subtasks'}
              meta={lang === 'zh' ? `父订单已采购 ${formatMoney(childrenSpend, currency, lang)}，上限 ${formatMoney(order.amountMinor, currency, lang)}。` : `Procured ${formatMoney(childrenSpend, currency, lang)} of the ${formatMoney(order.amountMinor, currency, lang)} parent cap.`}
            >
              <div className="divide-y divide-line-subtle">
                {data.children.map((child) => (
                  <Link key={child.id} href={`/orders/${child.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 hover:bg-surface-sunken">
                    <div className="min-w-0">
                      <div className="mono text-[11px] text-muted">{child.id}</div>
                      <div className="truncate text-[13px] font-medium text-primary">{child.title ?? child.sellerName ?? child.sellerType}</div>
                      <div className="text-[11px] text-muted">{child.sellerName ?? child.sellerType} · {child.feeBps / 100}% fee</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusChip tone={child.status === 'completed' ? 'positive' : child.status === 'funded' ? 'held' : child.status === 'created' ? 'inert' : 'neutral'} label={statusLabel('order', child.status, lang)} showIcon={false} />
                      <span className="mono text-[12px] text-primary">{formatMoney(child.amountMinor, child.currency, lang)}</span>
                    </div>
                  </Link>
                ))}
              </div>
              <div className="mt-3 flex justify-between gap-2 border-t border-line-subtle pt-2 text-[12px] text-muted">
                <span>{lang === 'zh' ? '剩余可采购' : 'Remaining cap'}</span>
                <span className="mono text-primary">{formatMoney(Math.max(0, remainingCap), currency, lang)}</span>
              </div>
              {latestChildIndex > 0 ? <div className="mt-1 text-[11px] text-muted">{lang === 'zh' ? '子订单费率 5%，与父订单的 10% 分开记录。' : 'Child fee is 5%, recorded separately from the parent’s 10%.'}</div> : null}
            </Card>
          ) : null}

          <Card title={lang === 'zh' ? '时间线与公证' : 'Timeline and notary'}>
            <Timeline items={data.timeline} empty={lang === 'zh' ? '还没有审计或公证事件。' : 'No audit or notary events yet.'} />
            {data.timeline.some((item) => item.source === 'chain') ? (
              <div className="mt-2 text-[11px] leading-5 text-muted">{lang === 'zh' ? '公证事件只含哈希与生命周期元数据；原始内容不上链。' : 'Notary events carry hashes and lifecycle metadata only; raw content never goes on chain.'}</div>
            ) : null}
          </Card>

          {data.transactions.length ? (
            <Card title={lang === 'zh' ? '账本分录' : 'Ledger entries'}>
              <div className="space-y-3">
                {data.transactions.map((txn) => <TransactionBlock key={txn.id} txn={txn} lang={lang} />)}
              </div>
            </Card>
          ) : null}

          {data.license || data.settlement ? (
            <Card title={lang === 'zh' ? '结算与许可' : 'Settlement and licence'}>
              <div className="space-y-3 text-[13px] leading-6">
                {data.settlement ? (
                  <div>
                    <div className="text-[11px] text-muted">{lang === 'zh' ? '结算单' : 'Settlement'}</div>
                    <div className="mono text-[11px] text-muted">{data.settlement.id} · {statusLabel('payment', data.settlement.status, lang)} · {formatDateTime(data.settlement.releasedAt, lang)}</div>
                    <div className="mt-1 flex justify-between gap-3"><span className="text-muted">{t('common.gross')}</span><span className="mono text-primary">{formatMoney(data.settlement.grossMinor, data.settlement.currency, lang)}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-muted">{t('common.fee')}</span><span className="mono text-secondary">−{formatMoney(data.settlement.feeMinor, data.settlement.currency, lang)}</span></div>
                    <div className="flex justify-between gap-3 border-t border-line-subtle pt-1"><span className="text-primary">{t('common.net')}</span><span className="mono text-primary">{formatMoney(data.settlement.netMinor, data.settlement.currency, lang)}</span></div>
                  </div>
                ) : null}
                {data.license ? (
                  <div className="border-t border-line-subtle pt-2">
                    <div className="text-[11px] text-muted">{lang === 'zh' ? '许可' : 'Licence'}</div>
                    <div className="text-primary">{data.license.scope}</div>
                    <div className="text-[12px] text-secondary">{data.license.allowedUses.join(' · ')}</div>
                    <div className="text-[11px] text-muted">{data.license.revocable ? (lang === 'zh' ? '可撤销' : 'Revocable') : lang === 'zh' ? '不可撤销' : 'Irrevocable'} · {miscStatusLabel('grant', data.license.status, lang)}</div>
                  </div>
                ) : null}
              </div>
            </Card>
          ) : null}
        </div>

        <aside className="order-1 space-y-3 lg:order-2">
          {data.sandbox ? (
            <div className="rounded-[8px] border border-line bg-surface-sunken px-3 py-2 text-[12px] leading-5 text-secondary hatch">
              {lang === 'zh' ? '沙箱订单不产生真实扣款，也不计入可提现余额。' : 'Sandbox orders take no real charge and never count toward withdrawable balance.'}
            </div>
          ) : null}

          <MoneyBlock
            grossMinor={order.amountMinor}
            feeMinor={order.feeMinor}
            currency={currency}
            feeBps={order.feeBps}
            status={order.paymentStatus}
            disputeHold={disputeHeld}
          />

          {data.children.length || order.parentOrderId ? (
            <div className="rounded-[10px] border border-line bg-surface p-4">
              <div className="mono mb-2 flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.08em] text-muted">
                <span>{lang === 'zh' ? '成本拆分' : 'COST BREAKDOWN'}</span>
                <SandboxChip />
              </div>
              <div className="space-y-1.5 text-[12px] leading-5">
                <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '买家支付' : 'Buyer paid'}</span><span className="mono text-primary">{formatMoney(data.costs.buyerPaidMinor, currency, lang)}</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '平台费（本单）' : 'Platform fee (this order)'}</span><span className="mono text-primary">{formatMoney(data.costs.platformFeeMinor, currency, lang)}</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '服务方净额' : 'Seller net'}</span><span className="mono text-primary">{formatMoney(data.costs.sellerNetMinor, currency, lang)}</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '已采购子任务' : 'Procured subtasks'}</span><span className="mono text-primary">{formatMoney(data.costs.procuredSubtaskMinor, currency, lang)}</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '执行方毛利' : 'Executor margin'}</span><span className="mono text-primary">{formatMoney(data.costs.executorMarginMinor, currency, lang)}</span></div>
                <div className="flex justify-between gap-3 border-t border-line-subtle pt-1"><span className="text-muted">{lang === 'zh' ? '平台收入合计' : 'Total platform revenue'}</span><span className="mono text-primary">{formatMoney(data.costs.platformRevenueMinor, currency, lang)}</span></div>
              </div>
              <div className="mt-2 text-[11px] leading-5 text-muted">{costsNote(lang, data.costs.note)}</div>
            </div>
          ) : null}

          <div className="rounded-[10px] border border-line bg-surface p-4">
            <div className="mono mb-2 text-[10px] uppercase tracking-[0.08em] text-muted">{lang === 'zh' ? '操作' : 'ACTIONS'}</div>
            {hasActions ? (
              <div className="space-y-2">
                {actionButtons.map((action) => (
                  <Button
                    key={action.key}
                    variant={action.primary ? 'primary' : action.key === 'dispute' ? 'secondary' : 'secondary'}
                    size="md"
                    icon={action.icon}
                    loading={action.loading}
                    onClick={action.onClick}
                    className="w-full justify-start"
                  >
                    {action.label}
                  </Button>
                ))}
              </div>
            ) : (
              <div className="text-[12px] leading-5 text-secondary">
                {order.status === 'completed'
                  ? lang === 'zh' ? '订单已完成，没有可执行的操作。收据与凭证在上方。' : 'Order completed; no actions remain. Receipt and credentials are above.'
                  : order.status === 'cancelled' || order.status === 'refunded'
                    ? lang === 'zh' ? '订单已关闭，没有可执行的操作。' : 'This order is closed; no actions remain.'
                    : disputeHeld
                      ? lang === 'zh' ? '争议期间没有可执行的操作，等待平台裁决。' : 'No actions while a dispute is open; awaiting the ruling.'
                      : lang === 'zh' ? '当前没有你可以执行的操作，等待对方下一步。' : 'Nothing for you to do right now; awaiting the counterparty.'}
                {!user ? (
                  <div className="mt-2">
                    <Link href={`/signin?next=${encodeURIComponent(`/orders/${id}`)}`} className="underline underline-offset-2 hover:text-primary">{t('action.signIn')}</Link>
                  </div>
                ) : null}
              </div>
            )}
            {hasActions && order.status === 'verified' && can.release ? (
              <div className="mt-2 text-[11px] leading-5 text-muted">{lang === 'zh' ? '释放不可撤销。释放后订单完成，不能退款；争议只适用于完成之前。' : 'Release is irreversible. The order completes and cannot be refunded; disputes apply before completion.'}</div>
            ) : null}
          </div>

          <div className="rounded-[10px] border border-line bg-surface p-4">
            <div className="mono mb-2 text-[10px] uppercase tracking-[0.08em] text-muted">{lang === 'zh' ? '订单信息' : 'ORDER INFO'}</div>
            <div className="space-y-1.5 text-[12px] leading-5">
              <div className="flex justify-between gap-3"><span className="text-muted">{t('common.buyer')}</span><span className="text-right text-primary">{data.buyerName}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted">{t('common.seller')}</span><span className="text-right text-primary">{data.sellerName}{data.agentOwnerName ? ` · ${data.agentOwnerName}` : ''}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '执行方' : 'Executor'}</span><span className="text-primary">{order.executorType}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '资金来源' : 'Funding source'}</span><span className="mono text-primary">{order.fundingSource}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted">{t('common.deadline')}</span><span className="mono text-right text-primary">{formatDateTime(order.deadlineAt, lang)}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '剩余' : 'Time left'}</span><span className="mono text-primary">{timeLeft(order.deadlineAt, lang)}</span></div>
              {data.task ? (
                <div className="flex justify-between gap-3"><span className="text-muted">{t('common.task')}</span><Link href={`/tasks/${data.task.id}`} className="text-right underline underline-offset-2 hover:text-primary">{data.task.id}</Link></div>
              ) : null}
              {order.parentOrderId ? (
                <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '父订单' : 'Parent'}</span><Link href={`/orders/${order.parentOrderId}`} className="mono underline underline-offset-2 hover:text-primary">{order.parentOrderId}</Link></div>
              ) : null}
            </div>
          </div>
        </aside>
      </div>

      {/* Fund dialog */}
      <Dialog
        open={dialog === 'fund'}
        onClose={() => setDialog(null)}
        title={lang === 'zh' ? '托管资金' : 'Fund escrow'}
        description={lang === 'zh' ? '资金进入平台托管账户，服务方可以开始。买家支付总额，平台费从服务方总额中扣除。' : 'Funds enter platform escrow and the provider can start. The buyer pays gross; the fee comes out of the provider’s gross.'}
        size="sm"
        footer={
          <>
            <Button variant="quiet" onClick={() => setDialog(null)}>{t('action.close')}</Button>
            <Button variant="primary" loading={busy === 'fund'} loadingLabel={lang === 'zh' ? '正在托管…' : 'Funding…'} onClick={() => void fund()}>{t('action.fund')}</Button>
          </>
        }
      >
        <div className="space-y-3">
          {copy ? <InlineNotice tone="danger" title={copy.title}>{copy.body}<div className="mono mt-1 text-[11px] opacity-70">{actionError?.code}</div></InlineNotice> : null}
          {order.buyerType === 'agent' ? (
            <Field label={lang === 'zh' ? '资金来源' : 'Funding source'} htmlFor="fund-source">
              <Select id="fund-source" value={fundSource} onChange={(event) => setFundSource(event.target.value as 'fiat' | 'agent_budget')}>
                <option value="agent_budget">{lang === 'zh' ? '智能体预算（授权范围内）' : 'Agent budget (within grant)'}</option>
                <option value="fiat">{lang === 'zh' ? '沙箱法币' : 'Sandbox fiat'}</option>
              </Select>
            </Field>
          ) : null}
          <MoneyBlock grossMinor={order.amountMinor} feeMinor={order.feeMinor} currency={currency} feeBps={order.feeBps} status="unpaid" compact />
          <div className="text-[12px] leading-5 text-muted">
            {fundSource === 'agent_budget'
              ? lang === 'zh' ? '支出需要有效授权、procure 范围、未过期、预算充足且币种一致。' : 'Spending needs an active grant with procure, unexpired, funded and in the same currency.'
              : lang === 'zh' ? '沙箱法币不会产生真实扣款。提交会带 Idempotency-Key，避免重复入账。' : 'Sandbox fiat takes no real charge. The request carries an Idempotency-Key to prevent double funding.'}
          </div>
        </div>
      </Dialog>

      {/* Deliver dialog */}
      <Dialog
        open={dialog === 'deliver'}
        onClose={() => setDialog(null)}
        title={lang === 'zh' ? '提交交付物' : 'Submit a deliverable'}
        description={lang === 'zh' ? '提交会生成内容哈希，并通知买家验收。摘要与文件引用会写入交付记录。' : 'A content hash is created and the buyer is notified. Summary and file references are written to the deliverable.'}
        size="md"
        footer={
          <>
            <Button variant="quiet" onClick={() => setDialog(null)}>{t('action.close')}</Button>
            <Button variant="primary" type="submit" form="deliver-form" loading={busy === 'deliver'} loadingLabel={lang === 'zh' ? '正在提交…' : 'Submitting…'}>{t('action.deliver')}</Button>
          </>
        }
      >
        <form id="deliver-form" onSubmit={deliver} className="space-y-4">
          {copy ? <InlineNotice tone="danger" title={copy.title}>{copy.body}<div className="mono mt-1 text-[11px] opacity-70">{actionError?.code}</div></InlineNotice> : null}
          <Field label={t('field.summary')} htmlFor="deliver-summary" required>
            <Input id="deliver-summary" value={deliverSummary} onChange={(event) => setDeliverSummary(event.target.value)} maxLength={2000} placeholder={lang === 'zh' ? '一句话说明交付内容。' : 'One sentence describing the delivery.'} />
          </Field>
          <Field label={t('field.content')} htmlFor="deliver-content" hint={lang === 'zh' ? '自动验收会检查字符数与关键词。' : 'Automatic checks read character count and keywords.'}>
            <Textarea id="deliver-content" value={deliverContent} onChange={(event) => setDeliverContent(event.target.value)} className="min-h-32" maxLength={200000} />
          </Field>
          <Field label={t('field.files')} htmlFor="deliver-files">
            <Textarea id="deliver-files" value={deliverFiles} onChange={(event) => setDeliverFiles(event.target.value)} className="min-h-20 font-mono text-[12px]" />
          </Field>
          <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '文件引用以 aen:// 或 https 开头；原始内容与个人数据不会上链。' : 'File references use aen:// or https; raw content and personal data never go on chain.'}</div>
        </form>
      </Dialog>

      {/* Verify dialog */}
      <Dialog
        open={dialog === 'verify'}
        onClose={() => setDialog(null)}
        title={lang === 'zh' ? '验收交付物' : 'Verify the deliverable'}
        description={lang === 'zh' ? '通过后会进入已验证状态，仍需单独释放资金。失败或要求修改会退回执行中。' : 'Pass moves the order to verified; release is still a separate step. Fail or revision returns it to in progress.'}
        size="md"
        footer={
          <>
            <Button variant="quiet" onClick={() => setDialog(null)}>{t('action.close')}</Button>
            <Button variant="primary" type="submit" form="verify-form" loading={busy === 'verify'} loadingLabel={lang === 'zh' ? '正在记录…' : 'Recording…'}>{t('action.verify')}</Button>
          </>
        }
      >
        <form id="verify-form" onSubmit={verify} className="space-y-4">
          {copy ? <InlineNotice tone="danger" title={copy.title}>{copy.body}<div className="mono mt-1 text-[11px] opacity-70">{actionError?.code}</div></InlineNotice> : null}
          <div className="rounded-[8px] border border-line bg-surface-sunken p-3">
            <CriteriaList criteria={order.acceptanceCriteria} threshold={order.threshold} score={order.deliveryScore} showScore />
          </div>
          <Field label={t('field.verdict')} htmlFor="verify-verdict" required>
            <Select id="verify-verdict" value={verifyVerdict} onChange={(event) => setVerifyVerdict(event.target.value as typeof verifyVerdict)}>
              <option value="pass">{lang === 'zh' ? '通过' : 'Pass'}</option>
              <option value="needs_revision">{lang === 'zh' ? '要求修改' : 'Request revision'}</option>
              <option value="fail">{lang === 'zh' ? '不通过' : 'Fail'}</option>
            </Select>
          </Field>
          <Field label={t('field.score')} htmlFor="verify-score" hint={lang === 'zh' ? '可选，0–1；自动验收会写入计算分数。' : 'Optional, 0–1; automatic verification writes its computed score.'}>
            <Input id="verify-score" inputMode="decimal" value={verifyScore} onChange={(event) => setVerifyScore(event.target.value)} className="mono text-right" placeholder="0.875" />
          </Field>
          <Field label={t('field.notes')} htmlFor="verify-notes">
            <Textarea id="verify-notes" value={verifyNotes} onChange={(event) => setVerifyNotes(event.target.value)} className="min-h-20" maxLength={4000} placeholder={lang === 'zh' ? '写清哪一项不符合标准，服务方才能修改。' : 'Name which criterion failed so the provider can correct it.'} />
          </Field>
          <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '验收记录会写入审计与公证事件；通过后将签发质量凭证。' : 'Verification writes audit and notary events; a quality credential issues after release.'}</div>
        </form>
      </Dialog>

      {/* Release dialog */}
      <Dialog
        open={dialog === 'release'}
        onClose={() => setDialog(null)}
        title={lang === 'zh' ? '释放托管资金' : 'Release escrowed funds'}
        description={lang === 'zh' ? '此操作无法撤销。释放后订单完成，资金不能再退款。' : 'This cannot be undone. The order completes and funds cannot be refunded afterwards.'}
        size="sm"
        footer={
          <>
            <Button variant="quiet" onClick={() => setDialog(null)}>{t('action.close')}</Button>
            <Button variant="danger" loading={busy === 'release'} loadingLabel={lang === 'zh' ? '正在释放…' : 'Releasing…'} onClick={() => void release()}>
              {lang === 'zh' ? `释放 ${formatMoney(order.amountMinor - order.feeMinor, currency, lang)}` : `Release ${formatMoney(order.amountMinor - order.feeMinor, currency, lang)}`}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {copy ? <InlineNotice tone="danger" title={copy.title}>{copy.body}<div className="mono mt-1 text-[11px] opacity-70">{actionError?.code}</div></InlineNotice> : null}
          <MoneyBlock grossMinor={order.amountMinor} feeMinor={order.feeMinor} currency={currency} feeBps={order.feeBps} status={order.paymentStatus} disputeHold={disputeHeld} compact />
          <div className="rounded-[8px] border border-danger bg-danger-surface px-3 py-2 text-[12px] leading-5 text-danger-text">
            {lang === 'zh' ? '订单将变为已完成，平台费与净额一次性记账，凭证自动签发。此操作不可撤销。' : 'The order becomes completed; fee and net post in one movement and credentials issue. This cannot be undone.'}
          </div>
        </div>
      </Dialog>

      {/* Dispute dialog */}
      <Dialog
        open={dialog === 'dispute'}
        onClose={() => setDialog(null)}
        title={lang === 'zh' ? '发起争议' : 'Open a dispute'}
        description={lang === 'zh' ? '资金保持托管，平台将在 72 小时内开始审核。双方可以提交材料。' : 'Funds stay held; review begins within 72 hours. Both sides may submit evidence.'}
        size="md"
        footer={
          <>
            <Button variant="quiet" onClick={() => setDialog(null)}>{t('action.close')}</Button>
            <Button variant="danger" type="submit" form="dispute-form" loading={busy === 'dispute'} loadingLabel={lang === 'zh' ? '正在提交…' : 'Opening…'}>{t('action.dispute')}</Button>
          </>
        }
      >
        <form id="dispute-form" onSubmit={openDispute} className="space-y-4">
          {copy ? <InlineNotice tone="danger" title={copy.title}>{copy.body}<div className="mono mt-1 text-[11px] opacity-70">{actionError?.code}</div></InlineNotice> : null}
          <Field label={t('field.reason')} htmlFor="dispute-reason" required hint={lang === 'zh' ? '至少 10 个字符。写清哪一条验收标准未被满足。' : 'At least 10 characters. Name the unmet criterion.'}>
            <Textarea id="dispute-reason" value={disputeReason} onChange={(event) => setDisputeReason(event.target.value)} className="min-h-24" maxLength={2000} />
          </Field>
          <Field label={lang === 'zh' ? '材料引用（每行一个）' : 'Evidence references (one per line)'} htmlFor="dispute-evidence">
            <Textarea id="dispute-evidence" value={disputeEvidence} onChange={(event) => setDisputeEvidence(event.target.value)} className="min-h-16 font-mono text-[12px]" />
          </Field>
          <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '争议裁决会记录在订单与公证事件中。裁决结果可能是全额退款、全额结算或按比例分配。' : 'A ruling is recorded on the order and as a notary event: buyer refund, provider paid, or split.'}</div>
        </form>
      </Dialog>

      {/* Cancel dialog */}
      <Dialog
        open={dialog === 'cancel'}
        onClose={() => setDialog(null)}
        title={lang === 'zh' ? '取消订单' : 'Cancel the order'}
        description={order.paymentStatus === 'funded' ? (lang === 'zh' ? '托管资金会全额退回买家，不收取平台服务费。' : 'Escrowed funds are fully refunded to the buyer; no platform fee is charged.') : (lang === 'zh' ? '尚未扣款，取消不会产生资金移动。' : 'Nothing was charged; cancelling moves no funds.')}
        size="sm"
        footer={
          <>
            <Button variant="quiet" onClick={() => setDialog(null)}>{t('action.close')}</Button>
            <Button variant="danger" type="submit" form="cancel-order-form" loading={busy === 'cancel'} loadingLabel={lang === 'zh' ? '正在取消…' : 'Cancelling…'}>{t('action.cancel')}</Button>
          </>
        }
      >
        <form id="cancel-order-form" onSubmit={cancel} className="space-y-3">
          {copy ? <InlineNotice tone="danger" title={copy.title}>{copy.body}<div className="mono mt-1 text-[11px] opacity-70">{actionError?.code}</div></InlineNotice> : null}
          <Field label={t('field.reason')} htmlFor="cancel-order-reason">
            <Textarea id="cancel-order-reason" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} maxLength={2000} />
          </Field>
          <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '交付后不能取消；可以走验收或争议。' : 'Cancellation is unavailable after delivery; use verification or a dispute.'}</div>
        </form>
      </Dialog>

      {/* Procure dialog */}
      <Dialog
        open={dialog === 'procure'}
        onClose={() => setDialog(null)}
        title={lang === 'zh' ? '采购子任务' : 'Procure a subtask'}
        description={lang === 'zh' ? '子订单的费率是 5%，支出受父订单总额上限约束。作为智能体服务方时优先使用智能体预算。' : 'Child orders carry a 5% fee. Spend is capped by the parent amount. Agent sellers spend from their budget when funded.'}
        size="md"
        footer={
          <>
            <Button variant="quiet" onClick={() => setDialog(null)}>{t('action.close')}</Button>
            <Button variant="primary" type="submit" form="procure-form" loading={busy === 'procure'} loadingLabel={lang === 'zh' ? '正在创建…' : 'Creating…'}>{t('action.procure')}</Button>
          </>
        }
      >
        <form id="procure-form" onSubmit={procure} className="space-y-4">
          {copy ? <InlineNotice tone="danger" title={copy.title}>{copy.body}<div className="mono mt-1 text-[11px] opacity-70">{actionError?.code}</div></InlineNotice> : null}
          {procureServices.error ? <InlineNotice tone="danger">{errorCopy(procureServices.error.code, lang, procureServices.error.offline).body}</InlineNotice> : null}
          <Field label={lang === 'zh' ? '选择服务' : 'Select a service'} htmlFor="procure-service" required hint={procureServices.loading ? (lang === 'zh' ? '正在加载可选服务…' : 'Loading services…') : undefined}>
            <Select
              id="procure-service"
              value={procureServiceId}
              onChange={(event) => {
                const serviceId = event.target.value
                setProcureServiceId(serviceId)
                const service = procureServices.data?.items.find((item) => item.id === serviceId)
                if (service) setProcureAmount((service.priceMinor / 100).toFixed(2))
              }}
            >
              <option value="">{lang === 'zh' ? '选择一个服务' : 'Choose a service'}</option>
              {procureServices.data?.items
                ?.filter((service) => service.currency === currency)
                .filter((service) => !(service.providerType === order.sellerType && service.providerId === order.sellerId))
                .map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.title} · {formatMoney(service.priceMinor, service.currency, lang)} · {service.providerName ?? service.providerType}
                  </option>
                ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`${t('common.amount')} (${currency})`} htmlFor="procure-amount" required hint={lang === 'zh' ? `剩余可采购 ${formatMoney(Math.max(0, remainingCap), currency, lang)}` : `${formatMoney(Math.max(0, remainingCap), currency, lang)} left in the parent cap`}>
              <Input id="procure-amount" inputMode="decimal" value={procureAmount} onChange={(event) => setProcureAmount(event.target.value)} className="mono text-right" />
            </Field>
            <Field label={t('common.deadline')} htmlFor="procure-deadline" required>
              <Input id="procure-deadline" type="datetime-local" value={procureDeadline} onChange={(event) => setProcureDeadline(event.target.value)} />
            </Field>
          </div>
          <div className="rounded-[8px] border border-line bg-surface-sunken p-3">
            <div className="text-[12px] font-medium text-primary">{lang === 'zh' ? '默认验收标准' : 'Default acceptance'}</div>
            <CriteriaList criteria={[{ key: 'deliverable', label: '交付物内容完整', weight: 1, method: 'auto', rule: { type: 'min_chars', value: 20 } }]} threshold={0.8} showScore={false} />
          </div>
          <Checkbox label={lang === 'zh' ? '创建后立即托管子订单（服务方可以开始）' : 'Fund the child immediately so the provider can start'} checked={procureAutoFund} onChange={(event) => setProcureAutoFund(event.target.checked)} />
          <div className="text-[12px] leading-5 text-muted">
            {lang === 'zh'
              ? '子订单币种必须与父订单一致；不能采购自己的服务。子订单的预算与费率独立记录。'
              : 'The child currency must match the parent; you cannot procure your own service. Child budget and fee are recorded separately.'}
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(failError)}
        onClose={() => setFailError(null)}
        title={failCopy?.title ?? (lang === 'zh' ? '操作未完成' : 'The action did not complete')}
        description={failCopy?.body}
        size="sm"
        footer={<Button variant="primary" onClick={() => setFailError(null)}>{t('action.close')}</Button>}
      >
        {failCopy ? (
          <div className="space-y-2">
            <div className="text-[13px] leading-6 text-secondary">{failCopy.body}</div>
            <div className="mono text-[11px] text-muted">code: {failError?.code} · status: {failError?.offline ? 'offline' : 'api'}</div>
            {failError?.code === 'human_review_required' ? (
              <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '请使用「验收」按钮，按人工判断给出结论。' : 'Use the Verify action to record a human verdict.'}</div>
            ) : null}
            {failError?.code === 'agent_budget_denied' ? (
              <Link href="/agents" className="text-[12px] underline underline-offset-2">{t('nav.agents')}</Link>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  )
}

function VerificationBlock({ verification, criteria, threshold }: { verification: Verification; criteria: AcceptanceCriterion[]; threshold: number }) {
  const { lang } = useI18n()
  const results: RubricRow[] = (verification.rubric ?? []).filter((row): row is RubricRow => Boolean(row && typeof row === 'object' && 'key' in row)) as RubricRow[]
  const verdictTone = verification.verdict === 'pass' ? 'positive' : verification.verdict === 'fail' ? 'danger' : 'warn'
  const verdictText =
    verification.verdict === 'pass' ? (lang === 'zh' ? '通过' : 'Pass') : verification.verdict === 'fail' ? (lang === 'zh' ? '不通过' : 'Fail') : (lang === 'zh' ? '要求修改' : 'Revision requested')
  return (
    <div className="rounded-[10px] border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mono text-[11px] text-muted">{verification.id}</span>
          <StatusChip tone={verdictTone} label={verdictText} />
          <span className="text-[11px] text-muted">{miscStatusLabel('verification', verification.verifierType, lang)} · {formatDateTime(verification.createdAt, lang)}</span>
        </div>
        <span className="mono text-[12px] text-primary">{verification.score === null ? '—' : scoreLabel(verification.score)}</span>
      </div>
      {verification.notes ? <p className="mt-2 whitespace-pre-wrap text-[12px] leading-5 text-secondary">{verification.notes}</p> : null}
      {results.length ? (
        <div className="mt-2">
          <CriteriaList criteria={criteria} threshold={threshold} score={verification.score} results={results} showScore={false} />
        </div>
      ) : null}
    </div>
  )
}

function TransactionBlock({ txn, lang }: { txn: Transaction; lang: 'zh' | 'en' }) {
  return (
    <div className="rounded-[8px] border border-line-subtle p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip tone={txn.status === 'succeeded' || txn.status === 'completed' ? 'positive' : txn.status === 'pending' ? 'warn' : txn.status === 'failed' ? 'danger' : 'neutral'} label={miscStatusLabel('transaction', txn.status, lang)} showIcon={false} />
          <span className="text-[12px] font-medium text-primary">{txnLabel(txn.kind, lang)}</span>
          <span className="mono text-[11px] text-muted">{txn.id}</span>
        </div>
        <span className="mono text-[12px] text-primary">{formatMoney(txn.amountMinor, txn.currency, lang)}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
        <span>{txn.provider ?? '—'}</span>
        <span className="text-line">·</span>
        <span className="mono">{formatDateTime(txn.createdAt, lang)}</span>
        {txn.providerRef ? <><span className="text-line">·</span><span className="mono">{txn.providerRef}</span></> : null}
      </div>
      {txn.entries.length ? (
        <div className="mt-2 space-y-1 border-t border-line-subtle pt-2">
          {txn.entries.map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-muted">{entry.kind} · {entry.ownerType} · {entry.ownerId}</span>
              <span className="mono text-secondary">{entry.direction} {formatMoney(entry.amountMinor, txn.currency, lang)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
