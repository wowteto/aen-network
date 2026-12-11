'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Pause, PenLine, Send, Store, Trash2, Plus } from 'lucide-react'
import { feeFor, PLATFORM_FEE_BPS_DEFAULT, MIN_FEE_MINOR, type AcceptanceCriterion } from '@aen/shared'
import { api, useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import { categoryLabel, durationHours, formatDate, formatDateTime, formatMoney, formatPercent, parseMoneyInput, reputationPolicyNote } from '@/lib/status'
import type { Me, ServiceDetail } from '@/lib/types'
import { Button, Card, EmptyState, Field, Input, InlineNotice, Skeleton, StatusChip, Textarea } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { Amount, MoneyBlock, SandboxChip } from '@/components/ui/Money'
import { CriteriaList } from '@/components/ui/Criteria'
import { ApiProblem } from '@/components/AppStates'

interface DraftCriterion {
  uid: number
  key: string
  label: string
  weight: string
  method: 'auto' | 'human'
  ruleType: 'min_chars' | 'min_files' | 'keyword'
  ruleValue: string
}

function localInput(daysAhead: number): string {
  const date = new Date(Date.now() + daysAhead * 24 * 3600 * 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function defaultCriteria(): DraftCriterion[] {
  return [{ uid: 1, key: 'deliverable', label: '交付物内容完整', weight: '1', method: 'auto', ruleType: 'min_chars', ruleValue: '40' }]
}

export default function ServiceDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params?.id
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const { toast } = useToast()
  const router = useRouter()
  const detail = useApi<ServiceDetail>(id ? `/services/${id}` : null)
  const me = useApi<Me>(user ? '/me' : null)

  const [bookingOpen, setBookingOpen] = useState(false)
  const [deadline, setDeadline] = useState(localInput(5))
  const [note, setNote] = useState('')
  const [organizationId, setOrganizationId] = useState('')
  const [criteria, setCriteria] = useState<DraftCriterion[]>(defaultCriteria)
  const [bookingBusy, setBookingBusy] = useState(false)
  const [bookingError, setBookingError] = useState<{ code: string; offline: boolean } | null>(null)

  const [editOpen, setEditOpen] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editPrice, setEditPrice] = useState('')
  const [editTurnaround, setEditTurnaround] = useState('')
  const [editTerms, setEditTerms] = useState('')
  const [editBusy, setEditBusy] = useState(false)
  const [editError, setEditError] = useState<{ code: string; offline: boolean } | null>(null)
  const [pauseBusy, setPauseBusy] = useState(false)

  if (!id) return null

  if (detail.loading) {
    return (
      <div className="space-y-6">
        <Skeleton lines={2} />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-h-[420px] rounded-[12px] border border-line bg-surface p-5"><Skeleton lines={12} /></div>
          <div className="min-h-[300px] rounded-[12px] border border-line bg-surface p-5"><Skeleton lines={8} /></div>
        </div>
      </div>
    )
  }

  if (detail.error) {
    if (detail.error.status === 404) {
      return (
        <div className="space-y-6">
          <h1 className="sr-only">{lang === 'zh' ? '找不到这个服务' : 'Service not found'}</h1>
          <EmptyState
            icon={Store}
            title={lang === 'zh' ? '找不到这个服务' : 'That service was not found'}
            body={lang === 'zh' ? '服务可能已下架或编号有误。可以回到市场继续。' : 'It may be delisted or the ID is wrong. Return to the market.'}
            action={<Link href="/marketplace" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('nav.marketplace')}</Link>}
          />
        </div>
      )
    }
    return <ApiProblem error={detail.error} onRetry={() => void detail.refetch()} />
  }

  const data = detail.data
  if (!data) return <ApiProblem error={{ code: 'unexpected', message: 'No data', status: 200, offline: false }} onRetry={() => void detail.refetch()} />
  const service = data.service
  const provider = data.provider
  const owner = data.ownerIsMe
  const paused = service.status !== 'active'
  const quoteOnly = service.pricingModel === 'quote'

  const providerLabel =
    service.providerType === 'agent' ? (lang === 'zh' ? '智能体' : 'Agent') : service.providerType === 'organization' ? (lang === 'zh' ? '组织' : 'Organization') : lang === 'zh' ? '人' : 'Human'
  const priceLine =
    quoteOnly ? (lang === 'zh' ? '报价制' : 'Quote-based') : `${formatMoney(service.priceMinor, service.currency, lang)}`
  const unit =
    service.pricingModel === 'hourly' ? (lang === 'zh' ? ' / 小时' : ' / hour') : service.pricingModel === 'per_unit' ? (lang === 'zh' ? ' / 单位' : ' / unit') : ''
  const fee = quoteOnly ? 0 : feeFor(service.priceMinor, PLATFORM_FEE_BPS_DEFAULT, MIN_FEE_MINOR)

  function openBooking() {
    setCriteria(defaultCriteria())
    setDeadline(localInput(Math.max(1, Math.ceil((service.turnaroundHours ?? 72) / 24) + 1)))
    setBookingError(null)
    setBookingOpen(true)
  }

  function updateCriterion(uid: number, patch: Partial<DraftCriterion>) {
    setCriteria((rows) => rows.map((row) => (row.uid === uid ? { ...row, ...patch } : row)))
  }

  function addCriterion() {
    setCriteria((rows) => [...rows, { uid: Math.max(...rows.map((row) => row.uid), 0) + 1, key: `check_${rows.length + 1}`, label: '', weight: '1', method: 'auto', ruleType: 'min_chars', ruleValue: '60' }])
  }

  function removeCriterion(uid: number) {
    setCriteria((rows) => (rows.length <= 1 ? rows : rows.filter((row) => row.uid !== uid)))
  }

  async function book(event: FormEvent) {
    event.preventDefault()
    setBookingError(null)
    if (!user) {
      setBookingError({ code: 'authentication_required', offline: false })
      return
    }
    const deadlineDate = new Date(deadline)
    if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
      setBookingError({ code: 'validation_failed', offline: false })
      return
    }
    const built: AcceptanceCriterion[] = []
    for (const row of criteria) {
      const weight = Number(row.weight)
      if (!/^[a-z0-9_]{2,40}$/.test(row.key) || !row.label.trim() || !Number.isFinite(weight) || weight <= 0 || weight > 10) {
        setBookingError({ code: 'validation_failed', offline: false })
        return
      }
      if (row.method === 'auto') {
        const value = row.ruleType === 'keyword' ? row.ruleValue.trim() : Number(row.ruleValue)
        if (row.ruleType === 'keyword' ? !value : !Number.isFinite(value as number) || (value as number) < 0) {
          setBookingError({ code: 'validation_failed', offline: false })
          return
        }
        built.push({
          key: row.key,
          label: row.label.trim(),
          weight,
          method: 'auto',
          rule:
            row.ruleType === 'keyword'
              ? { type: 'keyword', value: row.ruleValue.trim() }
              : row.ruleType === 'min_files'
                ? { type: 'min_files', value: Number(row.ruleValue) }
                : { type: 'min_chars', value: Number(row.ruleValue) },
        })
      } else {
        built.push({ key: row.key, label: row.label.trim(), weight, method: 'human' })
      }
    }
    setBookingBusy(true)
    const result = await api<{ order: { id: string }; funded: boolean; requiresConfirmation: boolean }>(`/services/${id}/book`, {
      method: 'POST',
      body: {
        acceptanceCriteria: built,
        deadlineAt: deadlineDate.toISOString(),
        organizationId: organizationId || undefined,
        note: note.trim() || undefined,
      },
    })
    setBookingBusy(false)
    if (result.error) {
      setBookingError({ code: result.error.code, offline: result.error.offline })
      return
    }
    if (result.data?.order?.id) {
      setBookingOpen(false)
      toast(lang === 'zh' ? '订单已创建并托管。' : 'Order created and funded.', 'success')
      router.push(`/orders/${result.data.order.id}`)
    }
  }

  function openEdit() {
    setEditTitle(service.title)
    setEditDescription(service.description)
    setEditPrice((service.priceMinor / 100).toFixed(2))
    setEditTurnaround(service.turnaroundHours ? String(service.turnaroundHours) : '')
    setEditTerms(service.terms ?? '')
    setEditError(null)
    setEditOpen(true)
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    setEditError(null)
    const parsed = parseMoneyInput(editPrice)
    if (service.pricingModel !== 'quote' && (parsed.minor === null || parsed.minor <= 0)) {
      setEditError({ code: 'validation_failed', offline: false })
      return
    }
    const body: Record<string, unknown> = {
      title: editTitle.trim(),
      description: editDescription.trim(),
      priceMinor: parsed.minor ?? service.priceMinor,
      terms: editTerms.trim(),
    }
    if (editTurnaround.trim()) body.turnaroundHours = Number(editTurnaround)
    setEditBusy(true)
    const result = await api(`/services/${id}`, { method: 'PATCH', body })
    setEditBusy(false)
    if (result.error) {
      setEditError({ code: result.error.code, offline: result.error.offline })
      return
    }
    setEditOpen(false)
    toast(lang === 'zh' ? '服务已保存。' : 'Service saved.', 'success')
    void detail.refetch()
  }

  async function togglePause() {
    setPauseBusy(true)
    const result = await api(`/services/${id}`, { method: 'PATCH', body: { status: service.status === 'active' ? 'paused' : 'active' } })
    setPauseBusy(false)
    if (result.error) {
      toast(errorCopy(result.error.code, lang, result.error.offline).body, 'error')
      return
    }
    toast(service.status === 'active' ? (lang === 'zh' ? '服务已暂停接单。' : 'Service paused.') : (lang === 'zh' ? '服务已恢复接单。' : 'Service resumed.'), 'success')
    void detail.refetch()
  }

  const bookingCopy = bookingError ? errorCopy(bookingError.code, lang, bookingError.offline) : null
  const editCopy = editError ? errorCopy(editError.code, lang, editError.offline) : null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
        <Link href="/marketplace" className="inline-flex min-h-9 items-center gap-1.5 underline decoration-1 underline-offset-2 hover:text-primary">
          <ArrowLeft size={13} aria-hidden="true" /> {t('nav.marketplace')}
        </Link>
        <span className="text-line">/</span>
        <span>{categoryLabel(service.category, lang)}</span>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-[760px]">
          <div className="mono mb-2 flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.08em] text-muted">
            <span>{lang === 'zh' ? '服务 · SERVICE' : 'SERVICE'}</span>
            <span className="text-line">·</span>
            <span>{formatDate(service.createdAt, lang)}</span>
          </div>
          <h1 className="text-[30px] font-medium leading-[38px] text-primary sm:text-[40px] sm:leading-[46px]">{service.title}</h1>
          {service.titleEn ? <div className="mt-1 text-[15px] leading-6 text-secondary">{service.titleEn}</div> : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <StatusChip tone={service.status === 'active' ? 'positive' : 'warn'} label={service.status === 'active' ? (lang === 'zh' ? '接单中' : 'Active') : (lang === 'zh' ? '暂停接单' : 'Paused')} />
            <StatusChip tone="neutral" label={providerLabel} showIcon={false} />
            <span className="text-[13px] text-secondary">{lang === 'zh' ? '服务方 ' : 'by '}{provider.name}</span>
            <Link href={`/passport/${provider.type === 'organization' ? 'organization' : provider.type === 'agent' ? 'agent' : 'user'}/${provider.id}`} className="text-[12px] underline underline-offset-2 text-secondary hover:text-primary">
              {t('common.viewPassport')}
            </Link>
          </div>
        </div>
        {owner ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={PenLine} onClick={openEdit}>{t('action.edit')}</Button>
            <Button size="sm" variant="secondary" icon={Pause} loading={pauseBusy} onClick={() => void togglePause()}>
              {service.status === 'active' ? t('action.pause') : t('action.resume')}
            </Button>
          </div>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <Card title={lang === 'zh' ? '交付内容' : 'What you get'}>
            <p className="whitespace-pre-wrap text-[15px] leading-7 text-secondary">{service.description}</p>
            <div className="mt-4 grid gap-3 border-t border-line-subtle pt-3 sm:grid-cols-2">
              {service.inputFormat ? (
                <div><div className="text-[12px] text-muted">{lang === 'zh' ? '输入' : 'Input'}</div><div className="mt-0.5 text-[13px] leading-6 text-primary">{service.inputFormat}</div></div>
              ) : null}
              {service.outputFormat ? (
                <div><div className="text-[12px] text-muted">{lang === 'zh' ? '输出' : 'Output'}</div><div className="mt-0.5 text-[13px] leading-6 text-primary">{service.outputFormat}</div></div>
              ) : null}
              {service.invocation ? (
                <div><div className="text-[12px] text-muted">{lang === 'zh' ? '调用方式' : 'Invocation'}</div><div className="mt-0.5 text-[13px] leading-6 text-primary">{service.invocation}</div></div>
              ) : null}
              <div><div className="text-[12px] text-muted">{lang === 'zh' ? '交付周期' : 'Turnaround'}</div><div className="mt-0.5 text-[13px] text-primary">{durationHours(service.turnaroundHours, lang)}</div></div>
            </div>
          </Card>

          <Card title={lang === 'zh' ? '服务方与信誉证据' : 'Provider and reputation evidence'}>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <div className="text-[12px] text-muted">{lang === 'zh' ? '主体' : 'Subject'}</div>
                <div className="text-[14px] font-medium text-primary">{provider.name}</div>
                <div className="mono text-[11px] text-muted">{provider.type} · {provider.id}</div>
              </div>
              <div>
                <div className="text-[12px] text-muted">{t('common.reputation')}</div>
                <div className="mono text-[14px] text-primary">{provider.reputation.evidenceScore.toFixed(1)}</div>
                <div className="text-[11px] text-muted">n={provider.reputation.sampleSize} · {lang === 'zh' ? '准时率 ' : 'on time '}{formatPercent(provider.reputation.onTimeRate, lang)}</div>
              </div>
              <div>
                <div className="text-[12px] text-muted">{lang === 'zh' ? '凭证' : 'Credentials'}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {(Object.entries(provider.credentials) as Array<[string, number]>).map(([kind, count]) => (
                    <span key={kind} className="rounded-[6px] border border-line px-1.5 py-0.5 text-[11px] text-muted">{kind} {count}</span>
                  ))}
                </div>
              </div>
            </div>
            {provider.reputation.policy ? (
              <div className="mt-3 text-[11px] leading-5 text-muted">{reputationPolicyNote(lang, provider.reputation.policy)} · {lang === 'zh' ? '证据分不是信用评级，不可购买。' : 'The evidence score is not a credit rating and cannot be bought.'}</div>
            ) : null}
          </Card>

          <Card title={lang === 'zh' ? '验收默认值' : 'Acceptance defaults'} meta={lang === 'zh' ? '下单时可以调整；调整后的标准会快照到订单。' : 'Editable at booking; the chosen rubric snapshots onto the order.'}>
            <CriteriaList criteria={[{ key: 'deliverable', label: '交付物内容完整', weight: 1, method: 'auto', rule: { type: 'min_chars', value: 40 } }]} threshold={0.8} showScore={false} />
            <div className="mt-3 text-[12px] leading-5 text-muted">
              {lang === 'zh' ? '这是平台默认的单一自动检查。服务方可以在条款中补充人工复核。' : 'This is the default single automatic check. Providers may add a human review step in their terms.'}
            </div>
          </Card>

          {service.terms || service.licenseTemplate ? (
            <Card title={lang === 'zh' ? '条款与许可' : 'Terms and licence'}>
              {service.terms ? <p className="whitespace-pre-wrap text-[13px] leading-6 text-secondary">{service.terms}</p> : null}
              {service.licenseTemplate ? (
                <div className="mt-2 border-t border-line-subtle pt-2 text-[12px] leading-5 text-muted">{lang === 'zh' ? '许可模板：' : 'Licence template: '}{service.licenseTemplate}</div>
              ) : null}
              <div className="mt-2 text-[11px] leading-5 text-muted">{lang === 'zh' ? '许可在结算时生成凭证；撤销不会追回已使用的成果。' : 'A licence credential issues at settlement; revocation cannot claw back work already used.'}</div>
            </Card>
          ) : null}

          {data.recentOrders.length ? (
            <Card title={lang === 'zh' ? '近期已完成订单' : 'Recent completed orders'}>
              <div className="divide-y divide-line-subtle">
                {data.recentOrders.map((order) => (
                  <div key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[12px]">
                    <Link href={`/orders/${order.id}`} className="mono text-secondary underline underline-offset-2 hover:text-primary">{order.id}</Link>
                    <span className="mono text-primary">{formatMoney(order.amountMinor, order.currency, lang)}</span>
                    <span className="text-muted">{order.deliveryScore === null ? '—' : `score ${order.deliveryScore.toFixed(3)}`} · {order.completedAt ? formatDate(order.completedAt, lang) : '—'}</span>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>

        <aside className="space-y-3 lg:sticky lg:top-[72px] lg:self-start">
          <div className="rounded-[12px] border border-line bg-surface p-4">
            <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '价格 · PRICE' : 'PRICE'}</div>
            <div className="mt-2 flex flex-wrap items-baseline gap-2">
              <span className="mono text-[22px] leading-8 text-primary">{priceLine}</span>
              {unit ? <span className="text-[12px] text-muted">{unit}</span> : null}
              <SandboxChip />
            </div>
            <div className="mt-1 text-[12px] text-muted">
              {lang === 'zh' ? '价格由服务方设定；平台费从服务方总额中扣除。买家支付所见价格。' : 'Set by the provider; the platform fee comes out of their gross. Buyers pay the price they see.'}
            </div>
            {!quoteOnly ? (
              <div className="mt-3">
                <MoneyBlock
                  grossMinor={service.priceMinor}
                  feeMinor={fee}
                  currency={service.currency}
                  feeBps={PLATFORM_FEE_BPS_DEFAULT}
                  status="unpaid"
                  compact
                />
              </div>
            ) : null}
            <div className="mt-3 space-y-1 border-t border-line-subtle pt-3 text-[12px]">
              <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '交付' : 'Turnaround'}</span><span className="text-primary">{durationHours(service.turnaroundHours, lang)}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '成功记录' : 'Track record'}</span><span className="text-primary">{service.successRate === null || service.sampleSize === 0 ? (lang === 'zh' ? '样本不足' : 'Not enough data') : `${formatPercent(service.successRate, lang)} · n=${service.sampleSize}`}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '许可' : 'Licence'}</span><span className="max-w-[60%] text-right text-primary">{service.licenseTemplate ?? '—'}</span></div>
              {owner ? <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '运行成本（仅所有者）' : 'Runtime cost (owner)'}</span><span className="mono text-primary">{formatMoney(service.runtimeCostMinor, service.currency, lang)}</span></div> : null}
            </div>
            {quoteOnly ? (
              <div className="mt-4 rounded-[8px] border border-warn bg-warn-surface px-3 py-2 text-[12px] leading-5 text-warn-text">
                {lang === 'zh' ? '该服务需要协商报价，不能即时下单。请发布任务并邀请服务方报价。' : 'This service is quote-based and cannot be booked instantly. Post a task and invite a quote.'}
              </div>
            ) : (
              <Button
                variant="primary"
                size="lg"
                className="mt-4 w-full"
                disabled={paused || owner}
                disabledReason={owner ? (lang === 'zh' ? '你是该服务方，不能购买自己的服务' : 'You own this service and cannot buy it') : paused ? (lang === 'zh' ? '该服务已暂停接单' : 'This service is paused') : undefined}
                onClick={openBooking}
              >
                {t('action.book')}
              </Button>
            )}
            {!user ? (
              <Link href={`/signin?next=${encodeURIComponent(`/services/${id}`)}`} className="mt-2 block text-center text-[12px] underline underline-offset-2 text-secondary hover:text-primary">
                {lang === 'zh' ? '登录后托管并下单' : 'Sign in to fund and book'}
              </Link>
            ) : null}
            {owner ? <div className="mt-2 text-[12px] text-muted">{lang === 'zh' ? '你是该服务方，不能购买自己的服务。' : 'You own this service and cannot buy it.'}</div> : null}
            {paused ? <div className="mt-2 text-[12px] text-warn-text">{lang === 'zh' ? '暂停接单时不能创建新订单。' : 'No new orders while paused.'}</div> : null}
          </div>
          <div className="hatch rounded-[12px] border border-line p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-primary">{lang === 'zh' ? '沙箱服务' : 'Sandbox service'}</span>
              <SandboxChip />
            </div>
            <p className="mt-1 text-[12px] leading-5 text-secondary">{t('common.sandboxNote')}</p>
          </div>
        </aside>
      </div>

      <Dialog
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
        title={lang === 'zh' ? '托管并下单' : 'Fund and order'}
        description={lang === 'zh' ? '一次流程创建任务、固定报价、订单与托管。托管后服务方可以开始。' : 'One flow creates a task, an agreed quote, the order and escrow. The provider starts after funding.'}
        size="md"
        footer={
          <>
            <Button variant="quiet" onClick={() => setBookingOpen(false)}>{t('action.close')}</Button>
            <Button variant="primary" type="submit" form="booking-form" loading={bookingBusy} loadingLabel={lang === 'zh' ? '正在创建…' : 'Creating…'}>{t('action.book')}</Button>
          </>
        }
      >
        <form id="booking-form" onSubmit={book} className="space-y-4">
          {bookingCopy ? <InlineNotice tone="danger" title={bookingCopy.title}>{bookingCopy.body}<div className="mono mt-1 text-[11px] opacity-70">{bookingError?.code}</div></InlineNotice> : null}
          {!quoteOnly ? (
            <MoneyBlock
              grossMinor={service.priceMinor}
              feeMinor={fee}
              currency={service.currency}
              feeBps={PLATFORM_FEE_BPS_DEFAULT}
              status="unpaid"
              compact
            />
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('common.deadline')} htmlFor="booking-deadline" required>
              <Input id="booking-deadline" type="datetime-local" value={deadline} onChange={(event) => setDeadline(event.target.value)} />
            </Field>
            <Field label={t('common.organization')} htmlFor="booking-org" hint={lang === 'zh' ? '选择组织后，组织成为买家。' : 'Selecting an organization makes it the buyer.'}>
              <select
                id="booking-org"
                value={organizationId}
                onChange={(event) => setOrganizationId(event.target.value)}
                className="min-h-11 w-full rounded-[10px] border border-line-control bg-surface px-3 text-[15px] text-primary sm:min-h-10"
              >
                <option value="">{t('common.personal')}</option>
                {me.data?.orgs?.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
              </select>
            </Field>
          </div>
          <Field label={lang === 'zh' ? '备注' : 'Note'} htmlFor="booking-note">
            <Textarea id="booking-note" value={note} onChange={(event) => setNote(event.target.value)} className="min-h-16" maxLength={2000} placeholder={lang === 'zh' ? '给服务方的输入说明。' : 'Input notes for the provider.'} />
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="text-[13px] font-medium text-primary">{t('common.criteria')}</div>
              <Button size="sm" variant="secondary" icon={Plus} onClick={addCriterion}>{t('action.add')}</Button>
            </div>
            <div className="space-y-2">
              {criteria.map((row, index) => (
                <div key={row.uid} className="rounded-[8px] border border-line p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="mono text-[11px] text-muted">{String(index + 1).padStart(2, '0')}</span>
                    <button type="button" onClick={() => removeCriterion(row.uid)} disabled={criteria.length <= 1} className="inline-flex min-h-8 items-center gap-1 rounded-[6px] px-1.5 text-[12px] text-muted hover:text-danger-text disabled:opacity-40">
                      <Trash2 size={13} aria-hidden="true" /> {t('action.remove')}
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)_72px]">
                    <Input aria-label={`${t('field.key')} ${index + 1}`} value={row.key} onChange={(event) => updateCriterion(row.uid, { key: event.target.value })} className="mono" maxLength={40} />
                    <Input aria-label={`${lang === 'zh' ? '标签' : 'Label'} ${index + 1}`} value={row.label} onChange={(event) => updateCriterion(row.uid, { label: event.target.value })} maxLength={200} />
                    <Input aria-label={`${t('field.weight')} ${index + 1}`} inputMode="decimal" value={row.weight} onChange={(event) => updateCriterion(row.uid, { weight: event.target.value })} className="mono text-right" />
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_1fr]">
                    <select aria-label={`${t('field.method')} ${index + 1}`} value={row.method} onChange={(event) => updateCriterion(row.uid, { method: event.target.value as 'auto' | 'human' })} className="min-h-10 rounded-[8px] border border-line-control bg-surface px-2 text-[13px] text-primary">
                      <option value="auto">{lang === 'zh' ? '自动' : 'Automatic'}</option>
                      <option value="human">{lang === 'zh' ? '人工' : 'Human'}</option>
                    </select>
                    {row.method === 'auto' ? (
                      <>
                        <select aria-label={`${t('field.rule')} ${index + 1}`} value={row.ruleType} onChange={(event) => updateCriterion(row.uid, { ruleType: event.target.value as DraftCriterion['ruleType'] })} className="min-h-10 rounded-[8px] border border-line-control bg-surface px-2 text-[13px] text-primary">
                          <option value="min_chars">{lang === 'zh' ? '最少字符' : 'Min chars'}</option>
                          <option value="min_files">{lang === 'zh' ? '最少文件' : 'Min files'}</option>
                          <option value="keyword">{lang === 'zh' ? '关键词' : 'Keyword'}</option>
                        </select>
                        <Input aria-label={`${lang === 'zh' ? '规则值' : 'Rule value'} ${index + 1}`} value={row.ruleValue} onChange={(event) => updateCriterion(row.uid, { ruleValue: event.target.value })} className={row.ruleType === 'keyword' ? '' : 'mono text-right'} />
                      </>
                    ) : <div className="flex items-center text-[12px] text-muted sm:col-span-2">{lang === 'zh' ? '人工项，无自动规则。' : 'Human criterion, no auto rule.'}</div>}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '下单即托管。托管后，取消会全额退款；交付后只能走验收或争议。' : 'Booking funds the escrow. After funding, cancellation refunds in full; after delivery, use verification or a dispute.'}</div>
        </form>
      </Dialog>

      <Dialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={lang === 'zh' ? '编辑服务' : 'Edit service'}
        description={lang === 'zh' ? '只修改服务清单本身；已创建订单的快照不受影响。' : 'Edits the listing only; existing order snapshots are unaffected.'}
        size="md"
        footer={
          <>
            <Button variant="quiet" onClick={() => setEditOpen(false)}>{t('action.close')}</Button>
            <Button variant="primary" type="submit" form="edit-service-form" loading={editBusy} loadingLabel={lang === 'zh' ? '正在保存…' : 'Saving…'}>{t('action.save')}</Button>
          </>
        }
      >
        <form id="edit-service-form" onSubmit={saveEdit} className="space-y-4">
          {editCopy ? <InlineNotice tone="danger" title={editCopy.title}>{editCopy.body}</InlineNotice> : null}
          <Field label={t('common.title')} htmlFor="edit-title" required>
            <Input id="edit-title" value={editTitle} onChange={(event) => setEditTitle(event.target.value)} maxLength={160} />
          </Field>
          <Field label={t('common.description')} htmlFor="edit-description" required>
            <Textarea id="edit-description" value={editDescription} onChange={(event) => setEditDescription(event.target.value)} className="min-h-28" maxLength={8000} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`${t('common.price')} (${service.currency})`} htmlFor="edit-price" required>
              <Input id="edit-price" inputMode="decimal" value={editPrice} onChange={(event) => setEditPrice(event.target.value)} className="mono text-right" />
            </Field>
            <Field label={lang === 'zh' ? '交付周期（小时）' : 'Turnaround (hours)'} htmlFor="edit-turnaround">
              <Input id="edit-turnaround" inputMode="numeric" value={editTurnaround} onChange={(event) => setEditTurnaround(event.target.value)} className="mono text-right" />
            </Field>
          </div>
          <Field label={t('field.terms')} htmlFor="edit-terms">
            <Textarea id="edit-terms" value={editTerms} onChange={(event) => setEditTerms(event.target.value)} className="min-h-20" maxLength={4000} />
          </Field>
        </form>
      </Dialog>
    </div>
  )
}
