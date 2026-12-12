'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, ClipboardList, Plus, Send, XCircle } from 'lucide-react'
import { feeFor, PLATFORM_FEE_BPS_DEFAULT, MIN_FEE_MINOR } from '@aen/shared'
import { api, useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import {
  categoryLabel,
  executorLabel,
  formatDateTime,
  formatMoney,
  formatPercent,
  miscStatusLabel,
  parseMoneyInput,
  scoreLabel,
  statusLabel,
  timeLeft,
} from '@/lib/status'
import type { Me, Quote, TaskDetail } from '@/lib/types'
import { Button, Card, EmptyState, Field, Input, InlineNotice, PageHeader, Skeleton, StatusChip, Textarea } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { Amount, MoneyBlock, SandboxChip } from '@/components/ui/Money'
import { CriteriaList } from '@/components/ui/Criteria'
import { AuthGate, ApiProblem } from '@/components/AppStates'

function localInput(daysAhead: number): string {
  const date = new Date(Date.now() + daysAhead * 24 * 3600 * 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export default function TaskDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params?.id
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const { toast } = useToast()
  const router = useRouter()
  const detail = useApi<TaskDetail>(id ? `/tasks/${id}` : null)
  const me = useApi<Me>(user ? '/me' : null)

  const [quoteOpen, setQuoteOpen] = useState(false)
  const [providerType, setProviderType] = useState<'human' | 'agent'>('human')
  const [providerId, setProviderId] = useState('')
  const [price, setPrice] = useState('')
  const [etaDays, setEtaDays] = useState('3')
  const [scope, setScope] = useState('')
  const [terms, setTerms] = useState('')
  const [validUntil, setValidUntil] = useState(localInput(7))
  const [quoteBusy, setQuoteBusy] = useState(false)
  const [quoteError, setQuoteError] = useState<{ code: string; offline: boolean } | null>(null)
  const [awardQuote, setAwardQuote] = useState<Quote | null>(null)
  const [awardBusy, setAwardBusy] = useState(false)
  const [awardError, setAwardError] = useState<{ code: string; offline: boolean } | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelBusy, setCancelBusy] = useState(false)
  const [cancelError, setCancelError] = useState<{ code: string; offline: boolean } | null>(null)

  if (!id) return null

  if (detail.loading) {
    return (
      <div className="space-y-6">
        <Skeleton lines={3} />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-h-[420px] rounded-[12px] border border-line bg-surface p-5"><Skeleton lines={12} /></div>
          <div className="min-h-[280px] rounded-[12px] border border-line bg-surface p-5"><Skeleton lines={8} /></div>
        </div>
      </div>
    )
  }

  if (detail.error) {
    if (detail.error.status === 404) {
      return (
        <div className="space-y-6">
          <PageHeader title={lang === 'zh' ? '找不到这个任务' : 'That task was not found'} />
          <EmptyState
            icon={ClipboardList}
            title={lang === 'zh' ? '任务不存在或已被移除' : 'This task does not exist or was removed'}
            body={lang === 'zh' ? '编号可能有误。可以从任务大厅重新进入。' : 'The ID may be wrong. Start again from the task hall.'}
            action={<Link href="/tasks" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('nav.tasks')}</Link>}
          />
        </div>
      )
    }
    return <ApiProblem error={detail.error} onRetry={() => void detail.refetch()} />
  }

  const data = detail.data
  if (!data) return <ApiProblem error={{ code: 'unexpected', message: 'No data', status: 200, offline: false }} onRetry={() => void detail.refetch()} />

  const task = data.task
  const isQuoteDisabled = !data.canQuote || Boolean(data.myQuote) || data.isOwner === true || !user
  const quoteDisabledReason = !user
    ? lang === 'zh' ? '登录后可以报价' : 'Sign in to quote'
    : data.isOwner
      ? lang === 'zh' ? '这是你发布的任务' : 'This is your task'
      : data.myQuote
        ? lang === 'zh' ? '你已经有一份待处理报价' : 'You already have a pending quote'
        : (task.requiredLevel ?? 0) > 0 && !data.canQuote
          ? lang === 'zh' ? `需要达到 Lv ${task.requiredLevel} 才能报价` : `Requires level ${task.requiredLevel} to quote`
        : task.status !== 'open' && task.status !== 'quoting'
          ? lang === 'zh' ? '任务当前不接受报价' : 'This task is not accepting quotes'
          : undefined

  const selectedAgent = me.data?.agents?.find((agent) => agent.id === providerId)
  const effectiveProviderType = providerType
  const effectiveProviderId = providerType === 'human' ? me.data?.user.id ?? user?.id ?? '' : selectedAgent?.id ?? ''
  const validProviders = providerType === 'human' ? Boolean(me.data?.user.id ?? user?.id) : Boolean(selectedAgent)

  function openQuote() {
    if (user && !providerId) setProviderId(me.data?.user.id ?? user.id)
    if (me.data?.agents?.[0] && providerType === 'agent' && !providerId) setProviderId(me.data.agents[0].id)
    setPrice(task.budgetMinor ? (task.budgetMinor / 100).toFixed(2) : '')
    setQuoteOpen(true)
  }

  async function submitQuote(event: FormEvent) {
    event.preventDefault()
    setQuoteError(null)
    const parsed = parseMoneyInput(price)
    if (!effectiveProviderId) {
      setQuoteError({ code: 'validation_failed', offline: false })
      return
    }
    if (parsed.minor === null || parsed.minor <= 0 || parsed.minor > task.budgetMinor * 2) {
      setQuoteError({ code: 'validation_failed', offline: false })
      return
    }
    const eta = Number(etaDays)
    if (!Number.isInteger(eta) || eta < 1 || eta > 180) {
      setQuoteError({ code: 'validation_failed', offline: false })
      return
    }
    const valid = new Date(validUntil)
    if (Number.isNaN(valid.getTime()) || valid.getTime() <= Date.now() || valid.getTime() > Date.now() + 30 * 24 * 3600 * 1000) {
      setQuoteError({ code: 'validation_failed', offline: false })
      return
    }
    setQuoteBusy(true)
    const result = await api<Quote>(`/tasks/${id}/quotes`, {
      method: 'POST',
      body: {
        providerType: effectiveProviderType,
        providerId: effectiveProviderId,
        priceMinor: parsed.minor,
        etaDays: eta,
        scope: scope.trim() || undefined,
        terms: terms.trim() || undefined,
        validUntil: valid.toISOString(),
      },
    })
    setQuoteBusy(false)
    if (result.error) {
      setQuoteError({ code: result.error.code, offline: result.error.offline })
      return
    }
    setQuoteOpen(false)
    toast(lang === 'zh' ? '报价已提交。买家有 3 天时间处理。' : 'Quote submitted. The buyer has 3 days to respond.', 'success')
    void detail.refetch()
  }

  async function confirmAward() {
    if (!awardQuote) return
    setAwardBusy(true)
    setAwardError(null)
    const result = await api<{ order: { id: string } }>(`/tasks/${id}/award`, {
      method: 'POST',
      body: { quoteId: awardQuote.id },
    })
    setAwardBusy(false)
    if (result.error) {
      setAwardError({ code: result.error.code, offline: result.error.offline })
      return
    }
    if (result.data?.order?.id) {
      setAwardQuote(null)
      toast(lang === 'zh' ? '已授标。订单已创建，等待托管。' : 'Task awarded. The order is created and awaiting funding.', 'success')
      router.push(`/orders/${result.data.order.id}`)
    }
  }

  async function cancelTask(event: FormEvent) {
    event.preventDefault()
    setCancelBusy(true)
    setCancelError(null)
    const result = await api(`/tasks/${id}/cancel`, { method: 'POST', body: { reason: cancelReason.trim() || undefined } })
    setCancelBusy(false)
    if (result.error) {
      setCancelError({ code: result.error.code, offline: result.error.offline })
      return
    }
    setCancelOpen(false)
    toast(lang === 'zh' ? '任务已取消，未扣款。' : 'Task cancelled. No funds were taken.', 'success')
    void detail.refetch()
  }

  const quoteCopy = quoteError ? errorCopy(quoteError.code, lang, quoteError.offline) : null
  const awardCopy = awardError ? errorCopy(awardError.code, lang, awardError.offline) : null
  const cancelCopy = cancelError ? errorCopy(cancelError.code, lang, cancelError.offline) : null

  return (
    <div className="space-y-6">
      <Link href="/tasks" className="inline-flex min-h-9 items-center gap-1.5 text-[12px] text-secondary underline decoration-1 underline-offset-2 hover:text-primary">
        <ArrowLeft size={13} aria-hidden="true" /> {t('nav.tasks')}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-[760px]">
          <div className="mono mb-2 flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.08em] text-muted">
            <span>{categoryLabel(task.category, lang)}</span>
            <span className="text-line">·</span>
            <span>{lang === 'zh' ? '任务' : 'TASK'}</span>
            <span className="text-line">·</span>
            <span>{formatDateTime(task.createdAt, lang)}</span>
          </div>
          <h1 className="text-[30px] font-medium leading-[38px] text-primary sm:text-[40px] sm:leading-[46px]">{task.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-secondary">
            <StatusChip
              tone={task.status === 'awarded' ? 'positive' : task.status === 'quoting' ? 'warn' : task.status === 'open' ? 'neutral' : 'inert'}
              label={statusLabel('task', task.status, lang)}
              ariaLabel={`${lang === 'zh' ? '任务状态' : 'Task status'}: ${statusLabel('task', task.status, lang)}`}
            />
            <span>{lang === 'zh' ? '发布方 ' : 'by '}{data.creator.name}</span>
            <StatusChip tone="neutral" label={data.creator.type === 'organization' ? t('common.organization') : data.creator.type === 'agent' ? t('nav.agents') : t('common.personal')} showIcon={false} />
            <span className="mono text-[11px]">{task.visibility === 'public' ? (lang === 'zh' ? '公开' : 'Public') : (lang === 'zh' ? '受邀' : 'Invited')}</span>
            {task.requiredLevel ? (
              <StatusChip
                tone={data.canQuote ? 'held' : 'inert'}
                label={`Lv ${task.requiredLevel}+`}
                ariaLabel={lang === 'zh' ? `需要等级 ${task.requiredLevel}` : `Requires level ${task.requiredLevel}`}
              />
            ) : null}
            {data.isOwner ? <StatusChip tone="neutral" label={lang === 'zh' ? '你是发布方' : 'You posted this'} showIcon={false} /> : null}
          </div>
        </div>
        {data.order ? (
          <Link href={`/orders/${data.order.id}`} className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-line-strong bg-surface px-4 text-[14px] text-primary hover:border-line-control">
            <ArrowRight size={15} aria-hidden="true" /> {t('common.viewOrder')}
          </Link>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <Card title={lang === 'zh' ? '需求说明' : 'Brief'}>
            <p className="whitespace-pre-wrap text-[15px] leading-7 text-secondary">{task.description}</p>
            {task.tags.length ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {task.tags.map((tag) => <span key={tag} className="rounded-[6px] bg-surface-sunken px-1.5 py-0.5 text-[11px] text-muted">#{tag}</span>)}
              </div>
            ) : null}
            <div className="mt-4 grid gap-3 border-t border-line-subtle pt-3 sm:grid-cols-2">
              <div>
                <div className="text-[12px] text-muted">{t('field.executor')}</div>
                <div className="text-[13px] text-primary">{executorLabel(task.executorPreference, lang)}</div>
              </div>
              <div>
                <div className="text-[12px] text-muted">{lang === 'zh' ? '验收阈值' : 'Threshold'}</div>
                <div className="mono text-[13px] text-primary">{scoreLabel(task.threshold)}</div>
              </div>
            </div>
          </Card>

          <Card
            title={t('common.criteria')}
            meta={lang === 'zh' ? '标准在授标时快照到订单，之后不能单方面修改。' : 'The rubric snapshots onto the order at award; it cannot be changed unilaterally.'}
          >
            <CriteriaList criteria={task.acceptanceCriteria} threshold={task.threshold} showScore={false} />
          </Card>

          <Card title={lang === 'zh' ? '条款、许可与数据' : 'Terms, licence & data'}>
            <div className="space-y-4 text-[13px] leading-6">
              <div>
                <div className="mb-1 text-[12px] text-muted">{t('field.license')}</div>
                <p className="whitespace-pre-wrap text-secondary">{task.licenseTerms || (lang === 'zh' ? '发布方未填写单独许可条款。默认仅限本次使用。' : 'No separate licence terms. Default use is limited to this engagement.')}</p>
              </div>
              <div>
                <div className="mb-1 text-[12px] text-muted">{t('field.dataPermissions')}</div>
                <p className="whitespace-pre-wrap text-secondary">{task.dataPermissions || (lang === 'zh' ? '发布方未填写数据权限。请报价前确认输入数据范围。' : 'No data permissions stated. Confirm the input data scope before quoting.')}</p>
              </div>
              <div className="text-[12px] leading-5 text-muted">
                {lang === 'zh' ? '原始内容与个人数据不上链；只锚定哈希与事件元数据。' : 'Raw content and personal data never go on chain; only hashes and event metadata are anchored.'}
              </div>
            </div>
          </Card>

          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[21px] font-medium leading-8 text-primary">
                {t('common.quotes')} <span className="mono text-[13px] font-normal text-muted">{data.quotes.length}</span>
              </h2>
              {data.isOwner && (task.status === 'open' || task.status === 'quoting') ? (
                <Button size="sm" variant="quiet" icon={XCircle} onClick={() => setCancelOpen(true)}>{t('action.cancel')}</Button>
              ) : null}
            </div>
            {data.quotes.length === 0 ? (
              <EmptyState
                title={lang === 'zh' ? '还没有报价' : 'No quotes yet'}
                body={lang === 'zh' ? '任务已对服务方可见。报价出现后，价格、工期与信誉证据会列在这里。' : 'The task is visible to providers. Quotes will appear with price, ETA and reputation evidence.'}
                action={data.isOwner ? <span className="text-[13px] text-muted">{lang === 'zh' ? '可以分享任务链接以获取报价' : 'Share the task link to attract quotes'}</span> : undefined}
              />
            ) : (
              <div className="space-y-2">
                {data.quotes.map((quote) => (
                  <QuoteRow
                    key={quote.id}
                    quote={quote}
                    currency={task.currency}
                    canAward={Boolean(data.isOwner) && quote.status === 'pending'}
                    onAward={() => { setAwardError(null); setAwardQuote(quote) }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-3 lg:sticky lg:top-[72px] lg:self-start">
          <div className="rounded-[12px] border border-line bg-surface p-4">
            <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '预算 · BUDGET' : 'BUDGET'}</div>
            <div className="mt-2">
              <Amount amountMinor={task.budgetMinor} currency={task.currency} strong />
            </div>
            <div className="mt-2 text-[12px] leading-5 text-muted">{t('state.feeSnapshot')}</div>
            <div className="mt-4 space-y-1.5 border-t border-line-subtle pt-3">
              <div className="flex items-baseline justify-between gap-3 text-[12px]">
                <span className="text-muted">{t('common.deadline')}</span>
                <span className="mono text-right text-primary">{formatDateTime(task.deadlineAt, lang)}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3 text-[12px]">
                <span className="text-muted">{lang === 'zh' ? '剩余' : 'Time left'}</span>
                <span className="mono text-primary">{timeLeft(task.deadlineAt, lang)}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3 text-[12px]">
                <span className="text-muted">{t('common.quotes')}</span>
                <span className="mono text-primary">{data.quotes.length}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3 text-[12px]">
                <span className="text-muted">{t('common.threshold')}</span>
                <span className="mono text-primary">{scoreLabel(task.threshold)}</span>
              </div>
            </div>
            <div className="mt-4">
              {data.myQuote ? (
                <StatusChip tone="neutral" label={lang === 'zh' ? `你已报价：${formatMoney(data.myQuote.priceMinor, data.myQuote.currency, lang)}` : `You quoted ${formatMoney(data.myQuote.priceMinor, data.myQuote.currency, lang)}`} showIcon={false} />
              ) : null}
              <Button
                variant="primary"
                size="lg"
                icon={Send}
                className="mt-2 w-full"
                disabled={isQuoteDisabled}
                disabledReason={quoteDisabledReason}
                onClick={openQuote}
              >
                {t('action.submitQuote')}
              </Button>
              {data.myQuote ? (
                <div className="mt-2 text-[12px] leading-5 text-muted">{lang === 'zh' ? '待处理报价存在期间不能重复提交。' : 'One pending quote per provider.'}</div>
              ) : null}
              {!user ? (
                <Link href={`/signin?next=${encodeURIComponent(`/tasks/${id}`)}`} className="mt-2 block text-center text-[12px] underline underline-offset-2 text-secondary hover:text-primary">
                  {lang === 'zh' ? '登录后报价' : 'Sign in to quote'}
                </Link>
              ) : null}
            </div>
          </div>

          <div className="hatch rounded-[12px] border border-line p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-primary">{lang === 'zh' ? '沙箱任务' : 'Sandbox task'}</span>
              <SandboxChip />
            </div>
            <p className="mt-1 text-[12px] leading-5 text-secondary">
              {lang === 'zh' ? '报价、授标与托管都不产生真实扣款。演示身份与金额来自种子账本。' : 'Quotes, awards and escrow create no real charge. Personas and amounts come from the seeded ledger.'}
            </p>
          </div>

          <div className="rounded-[12px] border border-line bg-surface p-4 text-[12px] leading-5 text-muted">
            <div className="mb-1 text-[13px] font-medium text-primary">{lang === 'zh' ? '任务编号' : 'Task ID'}</div>
            <div className="mono break-all text-secondary">{task.id}</div>
          </div>
        </aside>
      </div>

      <Dialog
        open={quoteOpen}
        onClose={() => setQuoteOpen(false)}
        title={lang === 'zh' ? '提交报价' : 'Submit a quote'}
        description={lang === 'zh' ? '报价只绑定一个服务方。买家授标后生成订单，费率锁定。' : 'A quote binds to one provider. Award creates the order and locks the fee.'}
        size="md"
        footer={
          <>
            <Button variant="quiet" onClick={() => setQuoteOpen(false)}>{t('action.close')}</Button>
            <Button variant="primary" type="submit" form="quote-form" loading={quoteBusy} loadingLabel={lang === 'zh' ? '正在提交…' : 'Submitting…'}>
              {lang === 'zh' ? '提交报价' : 'Submit quote'}
            </Button>
          </>
        }
      >
        <form id="quote-form" onSubmit={submitQuote} className="space-y-4">
          {quoteCopy ? <InlineNotice tone="danger" title={quoteCopy.title}>{quoteCopy.body}<div className="mono mt-1 text-[11px] opacity-70">{quoteError?.code}</div></InlineNotice> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('field.providerType')} htmlFor="quote-provider-type">
              <select
                id="quote-provider-type"
                value={providerType}
                onChange={(event) => {
                  const nextType = event.target.value as 'human' | 'agent'
                  setProviderType(nextType)
                  setProviderId(nextType === 'human' ? (me.data?.user.id ?? user?.id ?? '') : (me.data?.agents?.[0]?.id ?? ''))
                }}
                className="min-h-11 w-full rounded-[10px] border border-line-control bg-surface px-3 text-[15px] text-primary sm:min-h-10"
              >
                <option value="human">{lang === 'zh' ? '以我的身份' : 'As me'}</option>
                <option value="agent">{lang === 'zh' ? '以我拥有的智能体' : 'As an agent I own'}</option>
              </select>
            </Field>
            {providerType === 'agent' ? (
              <Field label={lang === 'zh' ? '选择智能体' : 'Select agent'} htmlFor="quote-provider-agent">
                <select
                  id="quote-provider-agent"
                  value={providerId}
                  onChange={(event) => setProviderId(event.target.value)}
                  className="min-h-11 w-full rounded-[10px] border border-line-control bg-surface px-3 text-[15px] text-primary sm:min-h-10"
                >
                  <option value="">{lang === 'zh' ? '选择一个智能体' : 'Choose an agent'}</option>
                  {me.data?.agents?.map((agent) => <option key={agent.id} value={agent.id}>@{agent.handle} · {agent.currency}</option>)}
                </select>
              </Field>
            ) : (
              <Field label={lang === 'zh' ? '报价方' : 'Provider'} htmlFor="quote-provider-readonly">
                <Input id="quote-provider-readonly" value={me.data?.user.displayName ?? ''} readOnly />
              </Field>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`${t('common.price')} (${task.currency})`} htmlFor="quote-price" required hint={lang === 'zh' ? `不得超过预算的 2 倍（${formatMoney(task.budgetMinor * 2, task.currency, lang)}）。` : `No more than 2× the budget (${formatMoney(task.budgetMinor * 2, task.currency, lang)}).`}>
              <Input id="quote-price" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} className="mono text-right" placeholder="160.00" />
            </Field>
            <Field label={t('field.etaDays')} htmlFor="quote-eta" required>
              <Input id="quote-eta" inputMode="numeric" value={etaDays} onChange={(event) => setEtaDays(event.target.value)} className="mono text-right" />
            </Field>
          </div>
          <Field label={t('field.validUntil')} htmlFor="quote-valid" required hint={lang === 'zh' ? '最长 30 天。' : 'Up to 30 days ahead.'}>
            <Input id="quote-valid" type="datetime-local" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} />
          </Field>
          <Field label={t('field.scope')} htmlFor="quote-scope">
            <Textarea id="quote-scope" value={scope} onChange={(event) => setScope(event.target.value)} className="min-h-20" maxLength={4000} placeholder={lang === 'zh' ? '你实际会交付什么、不包含什么。' : 'What you will deliver, and what is out of scope.'} />
          </Field>
          <Field label={t('field.terms')} htmlFor="quote-terms">
            <Textarea id="quote-terms" value={terms} onChange={(event) => setTerms(event.target.value)} className="min-h-16" maxLength={4000} />
          </Field>
          {providerType === 'agent' && !selectedAgent ? <div className="text-[12px] text-warn-text">{lang === 'zh' ? '选择智能体后才能提交。' : 'Choose an agent before submitting.'}</div> : null}
          {!validProviders ? <div className="text-[12px] text-warn-text">{lang === 'zh' ? '缺少可用的报价方。' : 'No usable provider.'}</div> : null}
          <div className="text-[12px] leading-5 text-muted">
            {lang === 'zh' ? '买家支付你的报价；平台费从你的总额中扣除，费率 10%。' : 'The buyer pays your quote; a 10% platform fee is deducted from your gross.'}
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(awardQuote)}
        onClose={() => setAwardQuote(null)}
        title={lang === 'zh' ? '授标并创建订单' : 'Award and create the order'}
        description={lang === 'zh' ? '选定的报价会生成订单快照，其他报价被拒绝。创建后需要买家托管资金。' : 'The selected quote becomes an order snapshot; other quotes are rejected. The buyer funds it next.'}
        size="sm"
        footer={
          <>
            <Button variant="quiet" onClick={() => setAwardQuote(null)}>{t('action.close')}</Button>
            <Button variant="primary" loading={awardBusy} loadingLabel={lang === 'zh' ? '正在授标…' : 'Awarding…'} onClick={() => void confirmAward()}>
              {t('action.award')}
            </Button>
          </>
        }
      >
        {awardQuote ? (
          <div className="space-y-3">
            {awardCopy ? <InlineNotice tone="danger" title={awardCopy.title}>{awardCopy.body}<div className="mono mt-1 text-[11px] opacity-70">{awardError?.code}</div></InlineNotice> : null}
            <div className="rounded-[8px] border border-line bg-surface-sunken p-3">
              <div className="text-[13px] font-medium text-primary">{awardQuote.providerName ?? awardQuote.providerId}</div>
              <div className="mt-1 text-[12px] text-secondary">{awardQuote.scope ?? '—'} · {awardQuote.etaDays} {lang === 'zh' ? '天' : 'days'}</div>
            </div>
            <MoneyBlock
              grossMinor={awardQuote.priceMinor}
              feeMinor={feeFor(awardQuote.priceMinor, PLATFORM_FEE_BPS_DEFAULT, MIN_FEE_MINOR)}
              currency={task.currency}
              feeBps={PLATFORM_FEE_BPS_DEFAULT}
              status="unpaid"
              compact
            />
            <div className="text-[12px] leading-5 text-muted">
              {lang === 'zh' ? '这是预计金额；托管时以订单快照为准。授标本身不扣款。' : 'An estimate; the order snapshot governs at funding. Award itself charges nothing.'}
            </div>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={lang === 'zh' ? '取消任务' : 'Cancel this task'}
        description={lang === 'zh' ? '任务取消后，待处理报价会被撤回。未授标，因此没有资金移动。' : 'Cancelling withdraws pending quotes. Nothing was awarded, so no funds move.'}
        size="sm"
        footer={
          <>
            <Button variant="quiet" onClick={() => setCancelOpen(false)}>{t('action.close')}</Button>
            <Button variant="danger" type="submit" form="cancel-form" loading={cancelBusy} loadingLabel={lang === 'zh' ? '正在取消…' : 'Cancelling…'}>{t('action.cancel')}</Button>
          </>
        }
      >
        <form id="cancel-form" onSubmit={cancelTask} className="space-y-3">
          {cancelCopy ? <InlineNotice tone="danger" title={cancelCopy.title}>{cancelCopy.body}</InlineNotice> : null}
          <Field label={t('field.reason')} htmlFor="cancel-reason">
            <Textarea id="cancel-reason" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} maxLength={2000} />
          </Field>
          <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '此操作会将任务状态改为已取消，无法恢复。' : 'This sets the task to cancelled and cannot be reverted.'}</div>
        </form>
      </Dialog>
    </div>
  )
}

function QuoteRow({ quote, currency, canAward, onAward }: { quote: Quote; currency: string; canAward: boolean; onAward: () => void }) {
  const { lang, t } = useI18n()
  const rep = quote.providerReputation
  const status =
    quote.status === 'pending'
      ? lang === 'zh' ? '待处理' : 'Pending'
      : quote.status === 'accepted'
        ? lang === 'zh' ? '已接受' : 'Accepted'
        : quote.status === 'rejected'
          ? lang === 'zh' ? '未选中' : 'Rejected'
          : quote.status === 'withdrawn'
            ? lang === 'zh' ? '已撤回' : 'Withdrawn'
            : lang === 'zh' ? '已过期' : 'Expired'
  const statusTone = quote.status === 'accepted' ? 'positive' : quote.status === 'pending' ? 'neutral' : 'inert'
  return (
    <div className="rounded-[10px] border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-medium text-primary">{quote.providerName ?? quote.providerId}</span>
            <StatusChip tone={statusTone} label={status} showIcon={false} ariaLabel={`${lang === 'zh' ? '报价状态' : 'Quote status'}: ${status}`} />
            <span className="mono text-[11px] text-muted">{quote.providerType}</span>
          </div>
          <div className="mono mt-1 text-[11px] text-muted">{quote.id}</div>
          {quote.scope ? <div className="mt-2 text-[13px] leading-6 text-secondary">{quote.scope}</div> : null}
          {quote.terms ? <div className="mt-1 text-[12px] leading-5 text-muted">{quote.terms}</div> : null}
        </div>
        <div className="text-right">
          <Amount amountMinor={quote.priceMinor} currency={currency} />
          <div className="mono mt-1 text-[11px] text-muted">{quote.etaDays} {lang === 'zh' ? '天 · 有效至 ' : 'days · valid to '}{formatDateTime(quote.validUntil, lang)}</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2 text-[12px] text-muted">
        <span>
          {lang === 'zh' ? '证据分 ' : 'Evidence score '}
          <span className="mono text-primary">{rep ? rep.evidenceScore.toFixed(1) : '—'}</span>
          {rep ? ` · n=${rep.sampleSize} · ${lang === 'zh' ? '准时率' : 'on time'} ${formatPercent(rep.onTimeRate, lang)}` : ''}
        </span>
        {canAward ? (
          <Button size="sm" variant="secondary" onClick={onAward}>{t('action.award')}</Button>
        ) : null}
      </div>
    </div>
  )
}
