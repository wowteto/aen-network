'use client'

import Link from 'next/link'
import { UserRoundCog } from 'lucide-react'
import { useState } from 'react'
import { useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import { kycLabel } from '@/lib/status'
import type { DemoPersonas } from '@/lib/types'
import { Button, EmptyState, Skeleton, StatusChip } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'

export function PersonaSwitcher({
  label,
  variant = 'secondary',
  size = 'sm',
}: {
  label?: string
  variant?: 'primary' | 'secondary' | 'quiet'
  size?: 'sm' | 'md' | 'lg'
}) {
  const { lang, t } = useI18n()
  const { loginDemo, user } = useAuth()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const personas = useApi<DemoPersonas>(open ? '/demo/personas' : null)

  const heading = label ?? (user ? t('action.switchPersona') : t('action.signIn'))

  async function choose(id: string) {
    setBusy(id)
    const result = await loginDemo(id)
    if (!result.ok) {
      setBusy(null)
      toast(errorCopy(result.message, lang).body, 'error')
      return
    }
    toast(lang === 'zh' ? `已切换到 ${id}` : `Switched to ${id}`, 'success')
    window.location.reload()
  }

  return (
    <>
      <Button variant={variant} size={size} icon={UserRoundCog} onClick={() => setOpen(true)}>
        {heading}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={lang === 'zh' ? '以演示身份进入' : 'Run the sandbox as…'}
        description={
          lang === 'zh'
            ? '演示身份是种子数据中的沙箱账号，不代表生产身份。登录会写入会话 cookie。'
            : 'Demo personas are seeded sandbox accounts. Signing in writes a session cookie; this is not a production identity.'
        }
        size="md"
        footer={
          <Link href="/signin" className="text-[13px] text-secondary underline underline-offset-2 hover:text-primary">
            {lang === 'zh' ? '改用邮箱验证码登录' : 'Use email one-time code instead'}
          </Link>
        }
      >
        {personas.loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((index) => (
              <div key={index} className="rounded-[10px] border border-line p-4">
                <Skeleton lines={3} />
              </div>
            ))}
          </div>
        ) : personas.error ? (
          <EmptyState
            variant={personas.error.offline ? 'error' : 'nothing'}
            title={personas.error.offline ? t('common.apiDown') : t('common.error')}
            body={errorCopy(personas.error.code, lang, personas.error.offline).body}
            action={<Button onClick={() => void personas.refetch()}>{t('action.retry')}</Button>}
          />
        ) : personas.data?.items?.length ? (
          <ul className="space-y-2">
            {personas.data.items.map((persona) => {
              const selected = user?.id === persona.user?.id
              return (
                <li key={persona.id}>
                  <div className="flex flex-col gap-3 rounded-[10px] border border-line p-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-medium text-primary">{persona.title}</span>
                        {persona.user ? <StatusChip tone={persona.user.kycStatus === 'verified' ? 'positive' : persona.user.kycStatus === 'pending' ? 'warn' : 'inert'} label={`KYC ${kycLabel(persona.user.kycStatus, lang)}`} showIcon={false} /> : null}
                        {selected ? <StatusChip tone="neutral" label={lang === 'zh' ? '当前身份' : 'Current'} showIcon={false} /> : null}
                      </div>
                      <div className="mt-0.5 text-[13px] leading-5 text-secondary">{persona.blurb}</div>
                      <div className="mono mt-1 text-[11px] text-muted">
                        @{persona.handle} · {persona.titleEn} · {persona.user?.displayName ?? '—'}
                      </div>
                    </div>
                    <Button
                      variant={selected ? 'secondary' : 'primary'}
                      size="sm"
                      disabled={!persona.available}
                      disabledReason={!persona.available ? (lang === 'zh' ? '该身份尚未播种，请先运行 npm run seed' : 'Persona not seeded. Run npm run seed first.') : undefined}
                      loading={busy === persona.id}
                      onClick={() => void choose(persona.id)}
                      className="shrink-0"
                    >
                      {selected ? (lang === 'zh' ? '重新进入' : 'Re-enter') : lang === 'zh' ? '以该身份进入' : 'Enter as'}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <EmptyState
            title={lang === 'zh' ? '没有可用的演示身份' : 'No demo personas available'}
            body={lang === 'zh' ? '运行 npm run seed 后重试。' : 'Run npm run seed, then retry.'}
            action={<Button onClick={() => void personas.refetch()}>{t('action.retry')}</Button>}
          />
        )}
        <p className="mt-4 text-[12px] leading-5 text-muted">{personas.data?.note ?? ''}</p>
      </Dialog>
    </>
  )
}
