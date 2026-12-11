'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useI18n } from '@/components/providers'
import { cn } from '@/lib/cn'
import { nextStep } from '@/lib/order-flow'
import { formatDateTime, scoreLabel, statusEntry, statusGloss, statusLabel, timeLeft, type Tone } from '@/lib/status'
import type { Order, OrderCan } from '@/lib/types'
import { Amount } from './Money'
import { Hash } from './Hash'
import { StatusChip } from './primitives'

const machineLabels = {
  task: { zh: '任务', en: 'TASK' },
  order: { zh: '订单', en: 'ORDER' },
  payment: { zh: '支付', en: 'PAYMENT' },
  dispute: { zh: '争议', en: 'DISPUTE' },
} as const

function activeTone(tone: Tone): string {
  if (tone === 'danger') return 'top-rule-danger'
  if (tone === 'warn' || tone === 'review') return 'top-rule-warn'
  if (tone === 'positive' || tone === 'held') return 'top-rule-jade'
  return ''
}

export function OrderStatusHeader({
  order,
  taskStatus,
  can,
  viewer,
  className,
  compact,
}: {
  order: Order
  taskStatus?: string | null
  can?: OrderCan
  viewer?: { ownsBuyer?: boolean; ownsSeller?: boolean }
  className?: string
  compact?: boolean
}) {
  const { lang } = useI18n()
  const [, setMinute] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(() => setMinute((n) => n + 1), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const task = statusEntry('task', taskStatus ?? (order.status === 'created' || order.status === 'funded' ? 'awarded' : order.status === 'completed' ? 'closed' : 'awarded'))
  const orderEntry = statusEntry('order', order.status)
  const payment = statusEntry('payment', order.paymentStatus)
  const dispute = statusEntry('dispute', order.disputeStatus)
  const next = nextStep(order, can, viewer, lang)

  const holdsAction = can && (can.fund || can.start || can.deliver || can.verify || can.autoVerify || can.release)
  const rows: Array<{ machine: keyof typeof machineLabels; status: string; tone: Tone; gloss: string; action?: boolean }> = [
    { machine: 'task', status: taskStatus ?? (order.status === 'completed' ? 'closed' : 'awarded'), tone: task.tone, gloss: task.gloss[lang] },
    {
      machine: 'order',
      status: order.status,
      tone: holdsAction ? (order.status === 'delivered' ? 'warn' : order.status === 'verified' ? 'positive' : orderEntry.tone) : orderEntry.tone,
      gloss: orderEntry.gloss[lang],
      action: holdsAction,
    },
    {
      machine: 'payment',
      status: order.paymentStatus,
      tone: can?.release ? 'warn' : payment.tone,
      gloss: payment.gloss[lang],
      action: Boolean(can?.release),
    },
    {
      machine: 'dispute',
      status: order.disputeStatus,
      tone: dispute.tone,
      gloss: dispute.gloss[lang],
      action: order.disputeStatus === 'open' || order.disputeStatus === 'reviewing',
    },
  ]

  return (
    <section
      className={cn('border-b border-line bg-canvas pb-4', className)}
      aria-label={lang === 'zh' ? '订单状态' : 'Order status'}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Hash value={order.id} />
            <StatusChip
              tone={orderEntry.tone}
              label={statusLabel('order', order.status, lang)}
              ariaLabel={`${lang === 'zh' ? '订单状态' : 'Order status'}: ${statusLabel('order', order.status, lang)}`}
            />
          </div>
          {order.deliveryScore !== null ? (
            <div className="mono mt-1 text-[12px] text-muted">
              score {scoreLabel(order.deliveryScore)} ≥ {scoreLabel(order.threshold)}
            </div>
          ) : null}
        </div>
        <div className="text-right">
          <Amount amountMinor={order.amountMinor} currency={order.currency} strong />
          <div className="mt-0.5 text-[12px] text-muted">
            {lang === 'zh' ? '截止 ' : 'Due '}
            <span title={formatDateTime(order.deadlineAt, lang)}>{formatDateTime(order.deadlineAt, lang)}</span>
          </div>
        </div>
      </div>

      <div className={cn('mt-3 divide-y divide-line-subtle border-y border-line-subtle', compact && 'mt-2')}>
        {rows.map((row) => (
          <div
            key={row.machine}
            className={cn(
              'flex flex-wrap items-center gap-x-3 gap-y-1 py-2 pl-2 transition-shadow duration-200',
              row.action && activeTone(row.tone),
            )}
          >
            <span className="mono w-[64px] shrink-0 text-[11px] uppercase tracking-[0.06em] text-muted sm:w-[72px]">
              {machineLabels[row.machine][lang]}
            </span>
            <StatusChip
              tone={row.tone}
              label={statusLabel(row.machine, row.status, lang)}
              ariaLabel={`${machineLabels[row.machine][lang]} ${lang === 'zh' ? '状态' : 'status'}: ${statusLabel(row.machine, row.status, lang)}`}
            />
            <span className="min-w-0 flex-1 text-[13px] leading-5 text-secondary">{row.gloss}</span>
          </div>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 text-[13px] leading-5">
        <span className={cn('min-w-0', next.yours ? 'font-medium text-primary' : 'text-secondary')}>
          <span className="text-muted">{lang === 'zh' ? '下一步：' : 'Next: '}</span>
          {lang === 'zh' ? next.zh : next.en}
        </span>
        {order.deadlineAt ? (
          <span className="mono shrink-0 text-[12px] text-muted" title={formatDateTime(order.deadlineAt, lang)}>
            {timeLeft(order.deadlineAt, lang)}
          </span>
        ) : null}
      </div>

      {order.disputeStatus !== 'none' ? (
        <div className="mt-2 text-[12px] leading-5 text-danger-text">
          {lang === 'zh'
            ? '争议期间资金保持托管，裁决记录前不会自动释放。'
            : 'Funds stay in escrow during the dispute; nothing auto-releases before a ruling.'}
        </div>
      ) : null}

      {order.taskId ? null : (
        <div className="mt-2 text-[12px] text-muted">
          {lang === 'zh' ? '子订单 · 父订单 ' : 'Subtask · parent '}
          {order.parentOrderId ? <Link href={`/orders/${order.parentOrderId}`} className="underline underline-offset-2">{order.parentOrderId}</Link> : '—'}
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {lang === 'zh' ? '订单状态：' : 'Order status: '}
        {statusLabel('order', order.status, lang)}. {statusGloss('order', order.status, lang)}
      </span>
    </section>
  )
}
