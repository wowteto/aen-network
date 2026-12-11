'use client'

import { FlaskConical } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useI18n } from '@/components/providers'
import { formatMoney, formatMoneyCode, statusLabel } from '@/lib/status'
import type { PaymentStatus } from '@/lib/types'

export function SandboxChip({ className }: { className?: string }) {
  const { t } = useI18n()
  return (
    <span
      className={cn(
        'hatch inline-flex items-center gap-1 rounded-[6px] border border-line px-1.5 py-0.5 text-[11px] font-medium leading-4 text-secondary',
        className,
      )}
      aria-label={t('state.sandboxAmount')}
    >
      <FlaskConical size={12} strokeWidth={1.5} aria-hidden="true" />
      {t('common.sandbox')}
    </span>
  )
}

export function Amount({
  amountMinor,
  currency,
  sandbox = true,
  className,
  showChip = true,
  strong,
}: {
  amountMinor: number
  currency: string
  sandbox?: boolean
  className?: string
  showChip?: boolean
  strong?: boolean
}) {
  const { lang, t } = useI18n()
  const formatted = formatMoney(amountMinor, currency, lang)
  return (
    <span className={cn('inline-flex flex-wrap items-center justify-end gap-1.5', className)}>
      <span
        className={cn('mono whitespace-nowrap tabular-nums', strong ? 'text-[20px] leading-7 text-primary' : 'text-[13px] leading-5 text-primary')}
        aria-label={sandbox ? `${formatted} ${currency} · ${t('state.sandboxAmount')}` : `${formatted} ${currency}`}
      >
        {formatted}
      </span>
      {sandbox && showChip ? <SandboxChip /> : null}
    </span>
  )
}

export function MoneyBlock({
  grossMinor,
  feeMinor,
  netMinor,
  currency,
  feeBps,
  status = 'funded',
  disputeHold,
  compact,
  sandbox = true,
  className,
}: {
  grossMinor: number
  feeMinor: number
  netMinor?: number
  currency: string
  feeBps?: number
  status?: PaymentStatus
  disputeHold?: boolean
  compact?: boolean
  sandbox?: boolean
  className?: string
}) {
  const { lang, t } = useI18n()
  const net = netMinor ?? grossMinor - feeMinor
  const feePct = feeBps === undefined ? null : `${(feeBps / 100).toFixed(feeBps % 100 === 0 ? 0 : 1)}%`
  const gross = formatMoneyCode(grossMinor, currency, lang)
  const fee = formatMoney(feeMinor, currency, lang)
  const netText = formatMoney(net, currency, lang)
  const statusText = statusLabel('payment', status, lang)
  const srLabel =
    lang === 'zh'
      ? `${sandbox ? '沙箱金额，不可提现。' : ''}总额 ${gross}，平台服务费 ${fee}，实际到账 ${netText}。状态：${statusText}。`
      : `${sandbox ? 'Sandbox amount, not withdrawable. ' : ''}Total ${gross}, platform fee ${fee}, net ${netText}. Status: ${statusText}.`

  return (
    <div
      className={cn(
        'relative rounded-[10px] border border-line bg-surface px-4 py-3',
        disputeHold && 'border-danger',
        className,
      )}
      style={disputeHold ? { boxShadow: 'inset 3px 0 0 var(--danger)' } : undefined}
      aria-label={srLabel}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="mono text-[11px] uppercase tracking-[0.06em] text-muted">{t('common.escrow')} / escrow</span>
        <span className="flex items-center gap-2">
          {sandbox ? <SandboxChip /> : null}
          <span className="text-[12px] leading-4 text-muted">{statusText}</span>
        </span>
      </div>

      <dl className={cn('space-y-1.5', compact && 'space-y-1')}>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-[13px] text-secondary">{t('common.gross')} Gross</dt>
          <dd className={cn('mono text-right tabular-nums text-primary', compact ? 'text-[13px]' : 'text-[15px]')}>{gross}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-[13px] text-secondary">
            {t('common.fee')} {feePct ? `(${feePct})` : ''}
          </dt>
          <dd className="mono text-right text-[13px] tabular-nums text-secondary">−{fee}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-t border-line-subtle pt-1.5">
          <dt className="text-[13px] font-medium text-primary">{t('common.net')} Net</dt>
          <dd className={cn('mono text-right font-medium tabular-nums text-primary', compact ? 'text-[14px]' : 'text-[16px]')}>{netText}</dd>
        </div>
      </dl>

      <div className="mt-2 space-y-0.5 text-[12px] leading-5 text-muted">
        <div>{t('state.feeLocked')}</div>
        {status === 'funded' && !disputeHold ? <div>{t('state.escrowHeld')}</div> : null}
        {status === 'funded' || status === 'unpaid' ? <div>{t('state.releaseRule')}</div> : null}
        {disputeHold ? <div className="font-medium text-danger-text">{t('state.disputeHold')}</div> : null}
        {status === 'released' ? <div className="text-accent-text">{lang === 'zh' ? '已释放，金额已记入服务方可提现余额。' : 'Released into the provider’s payable balance.'}</div> : null}
        {status === 'refunded' ? <div>{lang === 'zh' ? '已全额退款，未收取平台服务费。' : 'Fully refunded; no platform fee was charged.'}</div> : null}
        {status === 'partially_refunded' ? <div className="text-warn-text">{lang === 'zh' ? '已部分退款，剩余部分按裁决结算。' : 'Partly refunded; the remainder settled per the ruling.'}</div> : null}
        {sandbox ? <div>{t('common.sandboxNote')}</div> : null}
      </div>
    </div>
  )
}
