'use client'

import { BadgeCheck, Clock, X } from 'lucide-react'
import type { AcceptanceCriterion } from '@aen/shared'
import { useI18n } from '@/components/providers'
import { cn } from '@/lib/cn'
import { plainRule, scoreLabel } from '@/lib/status'
import type { RubricRow } from '@/lib/types'
import { Badge } from './primitives'

export function CriteriaList({
  criteria,
  threshold,
  score,
  results,
  showScore = true,
  className,
}: {
  criteria: AcceptanceCriterion[]
  threshold?: number
  score?: number | null
  results?: RubricRow[]
  showScore?: boolean
  className?: string
}) {
  const { lang, t } = useI18n()
  const resultByKey = new Map((results ?? []).map((row) => [row.key, row]))
  const totalWeight = criteria.reduce((sum, criterion) => sum + criterion.weight, 0)
  const hasHuman = criteria.some((criterion) => criterion.method === 'human')

  return (
    <div className={cn('space-y-3', className)}>
      {showScore && threshold !== undefined ? (
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-[8px] bg-surface-sunken px-3 py-2.5">
          <div>
            <div className="text-[12px] leading-4 text-muted">{t('common.threshold')} ≥ {scoreLabel(threshold)}</div>
            <div className="mono mt-0.5 text-[18px] leading-6 text-primary">{score === null || score === undefined ? '—' : scoreLabel(score)}</div>
          </div>
          <div className="min-w-[140px] flex-1 sm:max-w-[260px]">
            <div className="relative h-1.5 w-full rounded-full bg-line">
              {score !== null && score !== undefined ? (
                <div
                  className={cn('h-1.5 rounded-full', score >= threshold ? 'bg-accent' : 'bg-warn')}
                  style={{ width: `${Math.max(0, Math.min(1, score)) * 100}%` }}
                />
              ) : null}
              <div className="absolute -top-1 h-3.5 w-px bg-line-strong" style={{ left: `${threshold * 100}%` }} aria-hidden="true" />
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] leading-4 text-muted">
              <span>0</span>
              <span>{hasHuman ? (lang === 'zh' ? '含人工项' : 'Human criteria') : lang === 'zh' ? '自动检查' : 'Automatic checks'}</span>
              <span>1</span>
            </div>
          </div>
        </div>
      ) : null}

      <ul className="divide-y divide-line-subtle border-t border-line-subtle">
        {criteria.map((criterion) => {
          const result = resultByKey.get(criterion.key)
          const methodLabel = criterion.method === 'auto' ? (lang === 'zh' ? '自动' : 'Auto') : lang === 'zh' ? '人工' : 'Human'
          let outcome: 'passed' | 'failed' | 'human' | 'none' = 'none'
          if (result) outcome = result.earned === null ? 'human' : result.earned > 0 ? 'passed' : 'failed'
          return (
            <li key={criterion.key} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[14px] font-medium leading-6 text-primary">{criterion.label}</span>
                  <Badge>{methodLabel}</Badge>
                  <span className="mono text-[12px] leading-4 text-muted" aria-label={`weight ${criterion.weight}`}>
                    ×{criterion.weight}
                  </span>
                </div>
                <div className="mt-1 text-[13px] leading-5 text-secondary">{plainRule(criterion, lang)}</div>
                {result?.note ? <div className="mt-1 text-[12px] leading-5 text-muted">{result.note}</div> : null}
              </div>
              <div className="flex shrink-0 items-center gap-1.5 text-[13px] leading-5">
                {outcome === 'passed' ? (
                  <span className="inline-flex items-center gap-1 text-accent-text">
                    <BadgeCheck size={14} aria-hidden="true" /> {lang === 'zh' ? '通过' : 'Passed'}
                  </span>
                ) : outcome === 'failed' ? (
                  <span className="inline-flex items-center gap-1 text-danger-text">
                    <X size={14} aria-hidden="true" /> {lang === 'zh' ? '未通过' : 'Failed'}
                  </span>
                ) : outcome === 'human' ? (
                  <span className="inline-flex items-center gap-1 text-warn-text">
                    <Clock size={14} aria-hidden="true" /> {lang === 'zh' ? '待人工' : 'Needs human'}
                  </span>
                ) : (
                  <span className="text-muted">{lang === 'zh' ? '未验收' : 'Not verified'}</span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <div className="text-[12px] leading-5 text-muted">
        {lang === 'zh'
          ? `共 ${criteria.length} 项，权重合计 ${totalWeight}。自动检查是可解释的规则，不是模型的自由判断。`
          : `${criteria.length} criteria, total weight ${totalWeight}. Automatic checks are deterministic and inspectable — not a model’s opinion.`}
      </div>
    </div>
  )
}
