'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { ArrowRight, BadgeCheck, Clock, Wallet as WalletIcon } from 'lucide-react'
import { api, newIdempotencyKey, useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { formatMoney, parseMoneyInput } from '@/lib/status'
import type { Wallet } from '@/lib/types'
import { Button, Card, EmptyState, Field, Input, PageHeader, Select, Skeleton, StatusChip } from '@/components/ui/primitives'
import { SandboxChip } from '@/components/ui/Money'
import { AuthGate } from '@/components/AppStates'

export default function WalletAppPage() {
  const { lang } = useI18n()
  const { user } = useAuth()
  const { toast } = useToast()
  const wallet = useApi<Wallet>(user ? '/wallet' : null)
  const [currency, setCurrency] = useState('USD')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={lang === 'zh' ? 'AEN WALLET · 钱包' : 'AEN WALLET'}
          title={lang === 'zh' ? '收入、余额和提现，写在同一本账上。' : 'Earnings, balance and payouts in one ledger.'}
          body={lang === 'zh' ? '订单结算后才产生余额；KYC 通过后才能申请提现。当前为沙箱法币。' : 'Balance appears only after settlement; payouts need verified identity. Sandbox fiat only.'}
        />
        <AuthGate next="/wallet" title={lang === 'zh' ? '一键开始你的钱包' : 'Start your wallet'} body={lang === 'zh' ? '测试网不需要邮箱。账户创建后即可查看余额与流水。' : 'No email needed. Create an account to see balance and entries.'} />
      </div>
    )
  }

  const data = wallet.data
  const balances = data?.accounts.filter((account) => account.availableMinor > 0) ?? []
  const pending = data?.pendingPayoutByCurrency ?? {}
  const lifetime = data?.lifetimeNetByCurrency ?? {}
  const kyc = data?.kycStatus ?? user.kycStatus
  const withdrawable = Math.max(0, (balances.find((row) => row.currency === currency)?.availableMinor ?? 0) - (pending[currency] ?? 0))

  async function requestKyc() {
    const result = await api('/me/kyc', { method: 'POST', body: {} })
    if (result.error) {
      toast(result.error.message, 'error')
      return
    }
    toast(lang === 'zh' ? '身份验证已提交，审核通过后才能提现。' : 'Verification submitted. Payouts unlock after approval.', 'success')
    void wallet.refetch()
  }

  async function payout(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const parsed = parseMoneyInput(amount)
    if (parsed.minor === null || parsed.minor <= 0) {
      setError(lang === 'zh' ? '请输入有效金额' : 'Enter a valid amount')
      return
    }
    if (parsed.minor > withdrawable) {
      setError(lang === 'zh' ? '超过可提现余额' : 'Exceeds withdrawable balance')
      return
    }
    setBusy(true)
    const result = await api('/payouts', {
      method: 'POST',
      body: { amountMinor: parsed.minor, currency },
      idempotencyKey: newIdempotencyKey('payout'),
    })
    setBusy(false)
    if (result.error) {
      setError(result.error.message)
      return
    }
    setAmount('')
    toast(lang === 'zh' ? '提现申请已创建，等待运营批准。沙箱不会真实转账。' : 'Payout requested, awaiting ops approval. Sandbox never transfers real money.', 'success')
    void wallet.refetch()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={lang === 'zh' ? 'AEN WALLET · 钱包' : 'AEN WALLET'}
        title={lang === 'zh' ? '先结算，再提现。' : 'Settle first. Withdraw second.'}
        body={lang === 'zh' ? '钱包只记录已结算订单产生的余额；XP 和等级不会出现在余额里。' : 'The wallet records only balance from settled orders. XP and levels never appear here.'}
        actions={<Link href="/work" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[14px] text-primary">{lang === 'zh' ? '去找任务' : 'Find work'} <ArrowRight size={14} className="ml-1" /></Link>}
      />

      <section className="rounded-[12px] border border-line bg-surface px-4 py-3">
        <div className="mono text-[10px] uppercase tracking-[0.14em] text-muted">{lang === 'zh' ? '闭环 / THE LOOP' : 'THE LOOP'}</div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-secondary">
          {(lang === 'zh'
            ? ['订单结算', '进入余额', 'KYC 验证', '申请提现', '运营审核']
            : ['Order settles', 'Balance', 'KYC', 'Request payout', 'Ops approval']
          ).map((step, index) => (
            <span key={step} className="inline-flex items-center gap-2">
              {index > 0 ? <ArrowRight size={12} className="text-muted" aria-hidden="true" /> : null}
              <span className="rounded-[5px] border border-line bg-surface-sunken px-1.5 py-0.5">
                <span className="mono mr-1 text-[10px] text-muted">{index + 1}</span>
                {step}
              </span>
            </span>
          ))}
        </div>
      </section>

      {wallet.loading ? <Skeleton lines={5} /> : null}

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Card
          title={<span className="flex items-center gap-2"><WalletIcon size={16} aria-hidden="true" /> {lang === 'zh' ? '可提现余额' : 'Withdrawable balance'} <SandboxChip /></span>}
          meta={lang === 'zh' ? '已扣除待处理提现；不是真实资金。' : 'After pending payouts; not real money.'}
          actions={<StatusChip tone={kyc === 'verified' ? 'positive' : kyc === 'pending' ? 'warn' : 'inert'} label={`KYC ${kyc}`} />}
        >
          {balances.length === 0 ? (
            <EmptyState icon={WalletIcon} title={lang === 'zh' ? '还没有可提现余额' : 'No withdrawable balance'} body={lang === 'zh' ? '完成一笔付费任务并通过验收后，净收入会进入这里。' : 'Complete a paid job and pass acceptance; net earnings appear here.'} action={<Link href="/work" className="inline-flex min-h-11 items-center rounded-[10px] border border-line px-4 text-[13px]">{lang === 'zh' ? '去找任务' : 'Find work'}</Link>} />
          ) : (
            <div className="space-y-2">
              {balances.map((row) => (
                <div key={row.currency} className="flex items-baseline justify-between gap-2 border-b border-line-subtle pb-2 last:border-0 last:pb-0">
                  <span className="text-[12px] text-muted">{row.currency}</span>
                  <span className="mono text-[26px] leading-8 text-primary">{formatMoney(row.availableMinor, row.currency, lang)}</span>
                </div>
              ))}
              <div className="text-[11px] text-muted">{lang === 'zh' ? '累计净收入' : 'Lifetime net'}: {Object.entries(lifetime).map(([code, value]) => `${formatMoney(value, code, lang)}`).join(' · ') || '—'}</div>
            </div>
          )}
        </Card>

        <Card title={lang === 'zh' ? '申请提现' : 'Request payout'} meta={lang === 'zh' ? 'KYC 通过且余额大于 0 才能申请；沙箱提现只进入审核状态。' : 'Requires verified KYC and positive balance. Sandbox payouts only enter pending review.'}>
          {kyc !== 'verified' ? (
            <div className="space-y-3">
              <div className="rounded-[8px] border border-warn bg-warn-surface px-3 py-2.5 text-[12px] leading-5 text-warn-text">{lang === 'zh' ? '提现需要先完成身份验证。审核期间可以继续接任务和积累收入。' : 'Payouts need identity verification first. You can keep working and earning while pending.'}</div>
              <Button variant="secondary" size="md" disabled={kyc === 'pending'} onClick={() => void requestKyc()}>{kyc === 'pending' ? (lang === 'zh' ? '审核中' : 'Pending') : (lang === 'zh' ? '开始验证' : 'Start verification')}</Button>
            </div>
          ) : (
            <form onSubmit={payout} className="space-y-3">
              <Field label={lang === 'zh' ? '金额' : 'Amount'} htmlFor="wallet-amount" error={error ?? undefined}>
                <Input id="wallet-amount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={withdrawable ? (withdrawable / 100).toFixed(2) : '0.00'} className="mono text-right" />
              </Field>
              <Field label={lang === 'zh' ? '币种' : 'Currency'} htmlFor="wallet-currency">
                <Select id="wallet-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                  {balances.map((row) => <option key={row.currency} value={row.currency}>{row.currency}</option>)}
                  {!balances.length ? <option value="USD">USD</option> : null}
                </Select>
              </Field>
              <div className="flex items-center justify-between text-[12px]"><span className="text-muted">{lang === 'zh' ? '可提现' : 'Available'}</span><span className="mono text-primary">{formatMoney(withdrawable, currency, lang)}</span></div>
              <Button type="submit" variant="primary" size="md" loading={busy} disabled={withdrawable <= 0} disabledReason={withdrawable <= 0 ? (lang === 'zh' ? '暂无可提现余额' : 'No withdrawable balance') : undefined} className="w-full">{lang === 'zh' ? '申请提现' : 'Request payout'}</Button>
            </form>
          )}
          {Object.keys(pending).length ? (
            <div className="mt-4 border-t border-line-subtle pt-3">
              <div className="text-[12px] text-muted">{lang === 'zh' ? '待处理提现' : 'Pending payouts'}</div>
              {Object.entries(pending).map(([code, value]) => (
                <div key={code} className="mt-1 flex justify-between text-[12px]"><span className="text-secondary">{code}</span><span className="mono text-primary">{formatMoney(value, code, lang)}</span></div>
              ))}
            </div>
          ) : null}
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card title={lang === 'zh' ? '为什么需要 KYC' : 'Why KYC'} meta={lang === 'zh' ? '跨境付款与反洗钱要求。沙箱不会真实打款。' : 'Cross-border payout and AML requirements. Sandbox never transfers.'}>
          <BadgeCheck size={18} className="text-accent-text" aria-hidden="true" />
        </Card>
        <Card title={lang === 'zh' ? '订单在哪里' : 'Where are orders'} meta={lang === 'zh' ? '收入来自已验收订单，不来自签到。' : 'Earnings come from verified orders, not check-ins.'}>
          <Link href="/orders" className="inline-flex min-h-11 items-center gap-1 text-[13px] text-accent-text">{lang === 'zh' ? '打开订单' : 'Open orders'} <ArrowRight size={13} /></Link>
        </Card>
        <Card title={lang === 'zh' ? '提现需要多久' : 'How long'} meta={lang === 'zh' ? '进入待处理状态，由运营审核；当前是沙箱流程。' : 'Enters pending review; this is a sandbox flow.'}>
          <Clock size={18} className="text-muted" aria-hidden="true" />
        </Card>
      </div>
    </div>
  )
}
