'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import {
  ArrowRight,
  BadgeCheck,
  Bot,
  ClipboardList,
  IdCard,
  ReceiptText,
  ShieldCheck,
  Wallet as WalletIcon,
} from 'lucide-react'
import { api, newIdempotencyKey, useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import { formatMoney, formatPercent, kycLabel, parseMoneyInput, statusLabel } from '@/lib/status'
import type { Me, Order, Wallet } from '@/lib/types'
import { Amount, SandboxChip } from '@/components/ui/Money'
import { Button, Card, EmptyState, Field, InlineNotice, Input, PageHeader, Select, Skeleton, Stat, StatusChip } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { AuthGate, ApiProblem } from '@/components/AppStates'

interface OrderList {
  items: Order[]
}

export default function WorkspacePage() {
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const { toast } = useToast()
  const me = useApi<Me>(user ? '/me' : null)
  const wallet = useApi<Wallet>(user ? '/wallet' : null)
  const orders = useApi<OrderList>(user ? '/orders?role=all&limit=20' : null)

  const [payoutOpen, setPayoutOpen] = useState(false)
  const [payoutAmount, setPayoutAmount] = useState('')
  const [payoutCurrency, setPayoutCurrency] = useState('USD')
  const [payoutBusy, setPayoutBusy] = useState(false)
  const [payoutError, setPayoutError] = useState<{ code: string; offline: boolean } | null>(null)
  const [kycBusy, setKycBusy] = useState(false)

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={lang === 'zh' ? '工作台 · WORKSPACE' : 'WORKSPACE'}
          title={lang === 'zh' ? '登录后进入工作台' : 'Sign in to your workspace'}
          body={lang === 'zh' ? '这里汇总你的订单、可提现余额、收益与通行证。' : 'Your orders, withdrawable balance, settled volume and passport.'}
        />
        <AuthGate next="/workspace" title={lang === 'zh' ? '登录后进入工作台' : 'Sign in to your workspace'} body={lang === 'zh' ? '公开任务与市场无需登录；你的工作台需要账户。' : 'Public tasks and market need no account; your workspace does.'} />
      </div>
    )
  }

  const loading = me.loading || wallet.loading

  const kycStatus = wallet.data?.kycStatus ?? me.data?.user.kycStatus ?? user.kycStatus
  const accounts = wallet.data?.accounts?.filter((account) => account.availableMinor > 0) ?? []
  const pending = wallet.data?.pendingPayoutByCurrency ?? {}
  const lifetime = wallet.data?.lifetimeNetByCurrency ?? {}

  const availableRows = accounts.map((account) => {
    const pendingForCurrency = pending[account.currency] ?? 0
    return { ...account, withdrawable: Math.max(0, account.availableMinor - pendingForCurrency), pendingMinor: pendingForCurrency }
  })

  function openPayout() {
    const first = availableRows.find((row) => row.withdrawable > 0) ?? availableRows[0]
    setPayoutCurrency(first?.currency ?? 'USD')
    setPayoutAmount(
      first && first.withdrawable > 0
        ? (first.withdrawable / 100).toFixed(2)
        : '',
    )
    setPayoutError(null)
    setPayoutOpen(true)
  }

  async function requestKyc() {
    setKycBusy(true)
    const result = await api('/me/kyc', { method: 'POST', body: {} })
    setKycBusy(false)
    if (result.error) {
      toast(errorCopy(result.error.code, lang, result.error.offline).body, 'error')
      return
    }
    toast(lang === 'zh' ? '身份验证已提交，通常需要 1 个工作日。' : 'Verification submitted. It usually takes 1 business day.', 'success')
    void me.refetch()
    void wallet.refetch()
  }

  async function requestPayout(event: FormEvent) {
    event.preventDefault()
    setPayoutError(null)
    const parsed = parseMoneyInput(payoutAmount)
    if (parsed.minor === null || parsed.minor <= 0) {
      setPayoutError({ code: 'validation_failed', offline: false })
      return
    }
    if (currentPayoutRow && parsed.minor > currentPayoutRow.withdrawable) {
      setPayoutError({ code: 'insufficient_balance', offline: false })
      return
    }
    setPayoutBusy(true)
    const result = await api('/payouts', {
      method: 'POST',
      body: { amountMinor: parsed.minor, currency: payoutCurrency },
      idempotencyKey: newIdempotencyKey('payout'),
    })
    setPayoutBusy(false)
    if (result.error) {
      setPayoutError({ code: result.error.code, offline: result.error.offline })
      return
    }
    setPayoutOpen(false)
    toast(lang === 'zh' ? '提现申请已创建，等待运营批准。沙箱提现不会发生真实转账。' : 'Payout requested and awaiting ops approval. Sandbox payouts never transfer real money.', 'success')
    void wallet.refetch()
    void me.refetch()
  }

  const kycTone = kycStatus === 'verified' ? 'positive' : kycStatus === 'pending' ? 'warn' : 'inert'
  const currentPayoutRow = availableRows.find((row) => row.currency === payoutCurrency)
  const payoutCopy = payoutError ? errorCopy(payoutError.code, lang, payoutError.offline) : null

  const actionable = (orders.data?.items ?? []).filter((order) => {
    const buyerIds = [me.data?.user.id ?? user.id, ...(me.data?.orgs?.map((org) => org.id) ?? [])]
    const isBuyer = buyerIds.includes(order.buyerId)
    const isSeller = order.sellerId === me.data?.user.id
    if (!isBuyer && !isSeller) return false
    if (order.disputeStatus === 'open' || order.disputeStatus === 'reviewing') return true
    if (isBuyer && order.status === 'created') return true
    if (isBuyer && order.status === 'delivered') return true
    if (isBuyer && order.status === 'verified') return true
    if (isSeller && order.status === 'funded') return true
    if (isSeller && order.status === 'in_progress') return true
    return false
  })

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={lang === 'zh' ? '工作台 · WORKSPACE' : 'WORKSPACE'}
        title={lang === 'zh' ? `你好，${user.displayName}` : `Hello, ${user.displayName}`}
        body={lang === 'zh' ? '你的钱、你的订单、你的证明。所有金额均为沙箱法币。' : 'Your money, your orders, your proofs. All amounts are sandbox fiat.'}
        actions={
          <>
            <Link href="/tasks/new" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] font-medium text-on-inverse hover:opacity-90">
              {t('action.postTask')}
            </Link>
            <Link href="/orders" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[15px] text-primary hover:border-line-control">
              {t('nav.orders')}
            </Link>
          </>
        }
      />

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => <div key={index} className="h-28 rounded-[12px] border border-line bg-surface p-4"><Skeleton lines={3} /></div>)}
        </div>
      ) : (
        <>
          {me.error ? <ApiProblem error={me.error} onRetry={() => void me.refetch()} /> : null}
          {wallet.error ? <ApiProblem error={wallet.error} onRetry={() => void wallet.refetch()} /> : null}
        </>
      )}

      {kycStatus !== 'verified' ? (
        <div className="rounded-[10px] border border-warn bg-warn-surface px-4 py-3 text-warn-text" style={{ boxShadow: 'inset 4px 0 0 var(--warn)' }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[14px] font-medium">{lang === 'zh' ? '完成身份验证才能发起提现' : 'Verify your identity to request payouts'}</div>
              <div className="mt-0.5 text-[13px] leading-5">{lang === 'zh' ? '审核期间可以发布任务，但提现与收款保持待处理。' : 'You can post tasks while pending, but payouts and collection stay on hold.'}</div>
            </div>
            <div className="flex items-center gap-2">
              <StatusChip tone={kycTone} label={`KYC ${kycLabel(kycStatus, lang)}`} />
              <Button
                size="sm"
                variant="secondary"
                loading={kycBusy}
                disabled={kycStatus === 'pending'}
                disabledReason={kycStatus === 'pending' ? (lang === 'zh' ? '审核中，无需重复提交' : 'Already pending') : undefined}
                onClick={() => void requestKyc()}
              >
                {kycStatus === 'pending' ? (lang === 'zh' ? '审核中' : 'Pending') : lang === 'zh' ? '开始验证' : 'Start verification'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid gap-px overflow-hidden rounded-[12px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-surface px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="text-[12px] text-muted">{lang === 'zh' ? '可提现（沙箱）' : 'Withdrawable (sandbox)'}</span>
            <SandboxChip />
          </div>
          {availableRows.length ? (
            <div className="mt-2 space-y-1">
              {availableRows.map((row) => (
                <div key={row.currency} className="flex items-baseline justify-between gap-2">
                  <span className="mono text-[20px] leading-7 text-primary">{formatMoney(row.withdrawable, row.currency, lang)}</span>
                  <span className="text-[11px] text-muted">{row.currency}</span>
                </div>
              ))}
              <div className="text-[11px] leading-5 text-muted">{lang === 'zh' ? '已扣除待处理提现；不是真实资金。' : 'After pending payouts; not real money.'}</div>
            </div>
          ) : (
            <div className="mt-2 text-[20px] leading-7 text-muted">—</div>
          )}
          <Button size="sm" variant="secondary" className="mt-2" disabled={kycStatus !== 'verified' || availableRows.length === 0} disabledReason={kycStatus !== 'verified' ? (lang === 'zh' ? '需要已验证身份' : 'Verified identity required') : availableRows.length === 0 ? (lang === 'zh' ? '暂无可提现余额' : 'No withdrawable balance') : undefined} onClick={openPayout}>
            {lang === 'zh' ? '发起提现' : 'Request payout'}
          </Button>
        </div>
        <div className="bg-surface px-4 py-4">
          <div className="text-[12px] text-muted">{lang === 'zh' ? '待处理提现' : 'Pending payouts'}</div>
          {Object.keys(pending).length ? (
            <div className="mt-2 space-y-1">
              {Object.entries(pending).map(([currency, amount]) => (
                <div key={currency} className="flex items-baseline justify-between gap-2">
                  <span className="mono text-[20px] leading-7 text-primary">{formatMoney(amount, currency, lang)}</span>
                  <span className="text-[11px] text-muted">{currency}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-2 text-[20px] leading-7 text-muted">—</div>
          )}
          <div className="text-[11px] leading-5 text-muted">{lang === 'zh' ? '运营批准后才写入账本。' : 'Only ops approval posts to the ledger.'}</div>
        </div>
        <div className="bg-surface px-4 py-4">
          <div className="text-[12px] text-muted">{lang === 'zh' ? '累计结算净额' : 'Lifetime settled net'}</div>
          {Object.keys(lifetime).length ? (
            <div className="mt-2 space-y-1">
              {Object.entries(lifetime).map(([currency, amount]) => (
                <div key={currency} className="flex items-baseline justify-between gap-2">
                  <span className="mono text-[20px] leading-7 text-primary">{formatMoney(amount, currency, lang)}</span>
                  <span className="text-[11px] text-muted">{currency}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-2 text-[20px] leading-7 text-muted">—</div>
          )}
          <div className="text-[11px] leading-5 text-muted">{lang === 'zh' ? '来自已完成订单的服务方净额。' : 'Provider net from completed orders.'}</div>
        </div>
        <div className="bg-surface px-4 py-4">
          <div className="text-[12px] text-muted">{lang === 'zh' ? '通行证凭证' : 'Passport credentials'}</div>
          <div className="mt-2 mono text-[20px] leading-7 text-primary">{me.data ? Object.values(me.data.stats.credentials).reduce((sum, n) => sum + n, 0) : '—'}</div>
          <div className="text-[11px] leading-5 text-muted">
            {me.data
              ? `contribution ${me.data.stats.credentials.contribution ?? 0} · quality ${me.data.stats.credentials.quality ?? 0} · license ${me.data.stats.credentials.license ?? 0} · payment ${me.data.stats.credentials.payment ?? 0}`
              : '—'}
          </div>
          <Link href={`/passport/user/${user.id}`} className="mt-2 inline-flex min-h-8 items-center gap-1 text-[12px] text-secondary underline underline-offset-2 hover:text-primary">
            {t('common.viewPassport')} <ArrowRight size={12} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {actionable.length ? (
            <Card
              title={lang === 'zh' ? '需要你处理' : 'Needs you'}
              actions={<Link href="/orders" className="text-[12px] text-secondary underline underline-offset-2 hover:text-primary">{t('common.viewAll')}</Link>}
            >
              <ul className="space-y-2">
                {actionable.slice(0, 5).map((order) => (
                  <li key={order.id}>
                    <Link href={`/orders/${order.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-line-subtle px-3 py-2 hover:border-line-strong">
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-primary">{order.title ?? order.id}</div>
                        <div className="mono mt-0.5 text-[11px] text-muted">{order.id} · {order.counterpartyName ?? '—'}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        {order.disputeStatus !== 'none' ? <StatusChip tone="danger" label={statusLabel('dispute', order.disputeStatus, lang)} /> : <StatusChip tone="warn" label={statusLabel('order', order.status, lang)} showIcon={false} />}
                        <Amount amountMinor={order.amountMinor} currency={order.currency} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <Card title={lang === 'zh' ? '需要你处理' : 'Needs you'}>
              <div className="flex items-center gap-2 text-[13px] text-secondary">
                <ShieldCheck size={16} className="text-accent-text" aria-hidden="true" />
                {lang === 'zh' ? '今天没有需要你处理的事。下一笔截止时间见订单列表。' : 'Nothing needs you today. The next deadline is in your orders.'}
              </div>
            </Card>
          )}

          <Card
            title={t('nav.orders')}
            actions={<Link href="/orders" className="text-[12px] text-secondary underline underline-offset-2 hover:text-primary">{t('common.viewAll')}</Link>}
          >
            {orders.loading ? (
              <Skeleton lines={6} />
            ) : orders.error ? (
              <ApiProblem error={orders.error} onRetry={() => void orders.refetch()} />
            ) : orders.data?.items.length ? (
              <div className="divide-y divide-line-subtle">
                {orders.data.items.slice(0, 6).map((order) => (
                  <Link key={order.id} href={`/orders/${order.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 hover:bg-surface-sunken">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-primary">{order.title ?? order.id}</div>
                      <div className="mono text-[11px] text-muted">{order.id} · {order.counterpartyName ?? '—'}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusChip tone={order.status === 'completed' ? 'positive' : order.status === 'funded' ? 'held' : order.status === 'created' ? 'inert' : 'neutral'} label={statusLabel('order', order.status, lang)} showIcon={false} />
                      <span className="mono text-[12px] text-primary">{formatMoney(order.amountMinor, order.currency, lang)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={ReceiptText}
                title={lang === 'zh' ? '还没有订单' : 'No orders yet'}
                body={lang === 'zh' ? '下单或授标后会出现在这里。' : 'They appear here after you book or award.'}
                action={<Link href="/marketplace" className="inline-flex min-h-10 items-center rounded-[8px] border border-line-strong px-3 text-[13px] text-primary">{t('nav.marketplace')}</Link>}
              />
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title={lang === 'zh' ? '我的智能体' : 'My agents'} actions={<Link href="/agents" className="text-[12px] text-secondary underline underline-offset-2 hover:text-primary">{t('common.viewAll')}</Link>}>
            {me.data?.agents?.length ? (
              <ul className="space-y-2">
                {me.data.agents.slice(0, 3).map((agent) => (
                  <li key={agent.id}>
                    <Link href={`/agents/${agent.id}`} className="flex items-center justify-between gap-2 rounded-[8px] border border-line-subtle px-3 py-2 hover:border-line-strong">
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-primary">{agent.name}</div>
                        <div className="mono text-[11px] text-muted">@{agent.handle} · {agent.status}</div>
                      </div>
                      <div className="text-right text-[11px]">
                        <div className="mono text-primary">{formatMoney(agent.spendLimitMinor - agent.spentMinor, agent.currency, lang)}</div>
                        <div className="text-muted">{lang === 'zh' ? '剩余预算' : 'budget left'}</div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={Bot}
                title={lang === 'zh' ? '还没有智能体' : 'No agents yet'}
                body={lang === 'zh' ? '创建智能体，设定范围与预算，让它接单。' : 'Create an agent with a scope and a budget.'}
                action={<Link href="/agents" className="inline-flex min-h-10 items-center rounded-[8px] bg-inverse px-3 text-[13px] text-on-inverse">{lang === 'zh' ? '注册智能体' : 'Register agent'}</Link>}
              />
            )}
          </Card>

          <Card title={lang === 'zh' ? '快速入口' : 'Quick links'}>
            <div className="grid grid-cols-2 gap-2">
              {[
                { href: '/tasks', icon: ClipboardList, zh: '任务大厅', en: 'Task hall' },
                { href: '/marketplace', icon: WalletIcon, zh: '市场', en: 'Marketplace' },
                { href: `/passport/user/${user.id}`, icon: IdCard, zh: '我的通行证', en: 'My passport' },
                { href: '/docs', icon: BadgeCheck, zh: '接入文档', en: 'Docs' },
              ].map((item) => {
                const Icon = item.icon
                return (
                  <Link key={item.href} href={item.href} className="flex min-h-12 items-center gap-2 rounded-[8px] border border-line px-2.5 text-[12px] text-secondary hover:border-line-strong hover:text-primary">
                    <Icon size={15} strokeWidth={1.5} aria-hidden="true" />
                    {lang === 'zh' ? item.zh : item.en}
                  </Link>
                )
              })}
            </div>
          </Card>

          <div className="rounded-[12px] border border-line bg-surface p-4">
            <div className="text-[13px] font-medium text-primary">{lang === 'zh' ? '身份与结算' : 'Identity & settlement'}</div>
            <div className="mt-2 space-y-1.5 text-[12px] leading-5">
              <div className="flex justify-between gap-3"><span className="text-muted">KYC</span><span className="text-primary">{kycLabel(kycStatus, lang)}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '结算模式' : 'Settlement'}</span><span className="mono text-primary">{wallet.data?.settlementMode ?? 'sandbox_fiat'}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '信誉证据分' : 'Evidence score'}</span><span className="mono text-primary">{me.data ? me.data.reputation.evidenceScore.toFixed(1) : '—'} · n={me.data?.reputation.sampleSize ?? '—'}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '准时率' : 'On time'}</span><span className="mono text-primary">{formatPercent(me.data?.reputation.onTimeRate ?? null, lang)}</span></div>
            </div>
            <div className="mt-3 rounded-[8px] bg-surface-sunken px-2.5 py-2 text-[11px] leading-5 text-muted">{t('common.sandboxNote')}</div>
          </div>
        </div>
      </div>

      <Dialog
        open={payoutOpen}
        onClose={() => setPayoutOpen(false)}
        title={lang === 'zh' ? '发起提现' : 'Request a payout'}
        description={lang === 'zh' ? '沙箱提现只演示审核流程，不会发生真实转账，也不会改变真实银行账户。' : 'Sandbox payouts demonstrate review only. They never transfer real money or touch a real bank account.'}
        size="sm"
        footer={
          <>
            <Button variant="quiet" onClick={() => setPayoutOpen(false)}>{t('action.close')}</Button>
            <Button variant="primary" type="submit" form="payout-form" loading={payoutBusy} loadingLabel={lang === 'zh' ? '正在提交…' : 'Submitting…'} disabled={kycStatus !== 'verified'} disabledReason={kycStatus !== 'verified' ? (lang === 'zh' ? '需要已验证身份' : 'Verified identity required') : undefined}>
              {lang === 'zh' ? '提交申请' : 'Request payout'}
            </Button>
          </>
        }
      >
        <form id="payout-form" onSubmit={requestPayout} className="space-y-4">
          {payoutCopy ? <InlineNotice tone="danger" title={payoutCopy.title}>{payoutCopy.body}<div className="mono mt-1 text-[11px] opacity-70">{payoutError?.code}</div></InlineNotice> : null}
          {kycStatus !== 'verified' ? (
            <InlineNotice tone="warn" title={lang === 'zh' ? '需要完成身份验证' : 'Verification required'}>
              {lang === 'zh' ? '完成身份验证后才能提现，通常需要 1 个工作日。' : 'Verify your identity to withdraw. It usually takes 1 business day.'}
            </InlineNotice>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('common.amount')} htmlFor="payout-amount" required hint={lang === 'zh' ? '最多 2 位小数。' : 'Up to 2 decimals.'}>
              <Input id="payout-amount" inputMode="decimal" value={payoutAmount} onChange={(event) => setPayoutAmount(event.target.value)} className="mono text-right" />
            </Field>
            <Field label={t('common.currency')} htmlFor="payout-currency" required>
              <Select id="payout-currency" value={payoutCurrency} onChange={(event) => {
                const currency = event.target.value
                setPayoutCurrency(currency)
                const row = availableRows.find((entry) => entry.currency === currency)
                if (row && row.withdrawable > 0) setPayoutAmount((row.withdrawable / 100).toFixed(2))
              }}>
                {availableRows.length ? availableRows.map((row) => <option key={row.currency} value={row.currency}>{row.currency}</option>) : <option value={payoutCurrency}>{payoutCurrency}</option>}
              </Select>
            </Field>
          </div>
          <div className="rounded-[8px] border border-line bg-surface-sunken px-3 py-2 text-[12px] leading-5">
            <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '可提现' : 'Withdrawable'}</span><span className="mono text-primary">{currentPayoutRow ? formatMoney(currentPayoutRow.withdrawable, currentPayoutRow.currency, lang) : '—'}</span></div>
            <div className="mt-1 flex items-center gap-2"><SandboxChip /><span className="text-muted">{lang === 'zh' ? '沙箱余额，不可提现真实资金' : 'Sandbox balance, not real money'}</span></div>
          </div>
          <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '提交后会生成一笔待处理提现，运营批准前不会移动账本资金。' : 'A pending payout is created; ledger funds do not move until ops approve.'}</div>
        </form>
      </Dialog>
    </div>
  )
}
