'use client'

import { Blocks, ClipboardList } from 'lucide-react'
import { useI18n } from '@/components/providers'
import { cn } from '@/lib/cn'
import { eventLabel, formatDateTime, formatMoney, relativeTime, shortHash } from '@/lib/status'
import type { ChainTimelineItem } from '@/lib/types'

export function Provenance({ item, compact }: { item: ChainTimelineItem; compact?: boolean }) {
  const { lang } = useI18n()
  const chain = item.source === 'chain'
  const payload = item.payload ?? {}
  const currency = typeof payload.currency === 'string' ? payload.currency : null
  const summary = chain
    ? typeof payload.summary === 'string'
      ? payload.summary
      : typeof payload.amountMinor === 'number'
        ? formatMoney(payload.amountMinor, currency ?? 'USD', lang)
        : typeof payload.netMinor === 'number'
          ? formatMoney(payload.netMinor, currency ?? 'USD', lang)
          : typeof payload.score === 'number'
            ? `score ${payload.score}`
            : null
    : null

  return (
    <div className={cn('flex gap-3', compact ? 'py-2' : 'py-3')}>
      <div className="relative flex w-6 shrink-0 justify-center">
        <div className={cn('mt-1 h-2 w-2 rounded-full', chain ? 'bg-accent' : 'bg-line-strong')} aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <span className="flex items-center gap-1.5 text-[13px] font-medium leading-5 text-primary">
            {chain ? <Blocks size={13} className="text-accent-text" aria-hidden="true" /> : <ClipboardList size={13} className="text-muted" aria-hidden="true" />}
            {chain ? eventLabel(item.type, lang) : item.type}
          </span>
          <span className="mono text-[11px] leading-4 text-muted" title={formatDateTime(item.at, lang)}>
            {formatDateTime(item.at, lang)} · {relativeTime(item.at, lang)}
          </span>
        </div>
        {summary ? <div className="mt-0.5 break-words text-[12px] leading-5 text-secondary">{summary}</div> : null}
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] leading-4 text-muted">
          <span className="mono">{chain ? 'notary' : 'audit'}</span>
          <span className="text-line">·</span>
          <span className="mono break-all">{shortHash(item.id)}</span>
          {item.actorType ? (
            <>
              <span className="text-line">·</span>
              <span>{item.actorType}</span>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export function Timeline({ items, empty }: { items: ChainTimelineItem[]; empty?: string }) {
  if (items.length === 0) {
    return <div className="py-4 text-[13px] text-muted">{empty ?? '—'}</div>
  }
  return (
    <div className="relative max-w-[640px] border-l border-line-subtle pl-1">
      {items.map((item) => (
        <Provenance key={`${item.source}-${item.id}`} item={item} />
      ))}
    </div>
  )
}
