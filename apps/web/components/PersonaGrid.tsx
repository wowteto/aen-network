'use client'

import { FlaskConical, UserRound } from 'lucide-react'
import { useState } from 'react'
import { useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import { kycLabel } from '@/lib/status'
import type { DemoPersonas } from '@/lib/types'
import { Button, Card, EmptyState, Skeleton, StatusChip } from '@/components/ui/primitives'

export function PersonaGrid({ compact, redirectTo }: { compact?: boolean; redirectTo?: string }) {
  const { lang } = useI18n()
  const { loginDemo } = useAuth()
  const { toast } = useToast()
  const personas = useApi<DemoPersonas>('/demo/personas')
  const [busy, setBusy] = useState<string | null>(null)

  async function enter(id: string) {
    setBusy(id)
    const result = await loginDemo(id)
    if (!result.ok) {
      setBusy(null)
      toast(errorCopy(result.message, lang).body, 'error')
      return
    }
    window.location.assign(redirectTo ?? '/workspace')
  }

  if (personas.loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div key={index} className="min-h-[148px] rounded-[12px] border border-line bg-surface p-4">
            <Skeleton lines={3} />
          </div>
        ))}
      </div>
    )
  }

  if (personas.error) {
    return (
      <EmptyState
        variant={personas.error.offline ? 'error' : 'nothing'}
        title={personas.error.offline ? (lang === 'zh' ? 'API 未运行' : 'API not running') : lang === 'zh' ? '无法加载演示身份' : 'Could not load personas'}
        body={errorCopy(personas.error.code, lang, personas.error.offline).body}
        action={<Button onClick={() => void personas.refetch()}>{lang === 'zh' ? '重试' : 'Retry'}</Button>}
        secondary={
          <span className="mono text-[12px] text-muted">npm run dev:api</span>
        }
      />
    )
  }

  if (!personas.data?.items?.length) {
    return (
      <EmptyState
        icon={UserRound}
        title={lang === 'zh' ? '还没有可用的演示身份' : 'No demo personas yet'}
        body={lang === 'zh' ? '运行 npm run seed 播种演示数据。' : 'Run npm run seed to build the demo economy.'}
      />
    )
  }

  return (
    <div className={compact ? 'grid gap-3 sm:grid-cols-2' : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3'}>
      {personas.data.items.map((persona) => (
        <Card
          key={persona.id}
          variant="panel"
          className="flex h-full flex-col justify-between gap-3"
          title={persona.title}
          meta={<span className="mono text-[11px]">@{persona.handle} · {persona.user?.displayName ?? '—'}</span>}
          actions={
            <StatusChip
              tone={persona.user?.kycStatus === 'verified' ? 'positive' : persona.user?.kycStatus === 'pending' ? 'warn' : 'inert'}
              label={`KYC ${kycLabel(persona.user?.kycStatus, lang)}`}
              showIcon={false}
            />
          }
        >
          <p className="text-[13px] leading-6 text-secondary">{persona.blurb}</p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="mono flex items-center gap-1 text-[10px] uppercase tracking-[0.08em] text-muted">
              <FlaskConical size={11} aria-hidden="true" /> sandbox
            </span>
            <Button
              size="sm"
              variant={persona.id === 'ops' ? 'secondary' : 'primary'}
              disabled={!persona.available}
              disabledReason={!persona.available ? (lang === 'zh' ? '该身份尚未播种' : 'Persona not seeded') : undefined}
              loading={busy === persona.id}
              loadingLabel={lang === 'zh' ? '正在进入…' : 'Entering…'}
              onClick={() => void enter(persona.id)}
            >
              {lang === 'zh' ? '进入' : 'Enter'}
            </Button>
          </div>
        </Card>
      ))}
    </div>
  )
}
