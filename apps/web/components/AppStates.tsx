'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { AlertTriangle, Lock, SearchX, ServerOff, WifiOff } from 'lucide-react'
import { useAuth, useI18n } from '@/components/providers'
import { errorCopy, isAuthError } from '@/lib/errors'
import type { ApiErrorInfo } from '@/lib/api'
import { Button, EmptyState } from '@/components/ui/primitives'

export function AuthGate({ next, title, body }: { next: string; title?: string; body?: string }) {
  const { lang, t } = useI18n()
  const { guestLogin } = useAuth()
  const [busy, setBusy] = useState(false)

  async function startNow() {
    setBusy(true)
    const result = await guestLogin()
    if (result.ok) {
      window.location.assign(next)
      return
    }
    setBusy(false)
    window.location.assign(`/signin?next=${encodeURIComponent(next)}`)
  }

  return (
    <EmptyState
      icon={Lock}
      variant="no-access"
      title={title ?? (lang === 'zh' ? '登录后使用这一页' : 'Sign in to use this page')}
      body={body ?? (lang === 'zh' ? '这个页面上的数据只属于你的账户。登录后返回同一个路径。' : 'The data on this page belongs to your account. Sign in and return to this path.')}
      action={
        <Button variant="primary" size="md" loading={busy} onClick={() => void startNow()}>
          {lang === 'zh' ? '一键开始（测试网，无需邮箱）' : 'Start now (testnet, no email)'}
        </Button>
      }
      secondary={
        <>
          <Link href={`/signin?next=${encodeURIComponent(next)}`} className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[14px] text-primary">
            {t('action.signIn')}
          </Link>
          <Link href="/tasks" className="inline-flex min-h-11 items-center rounded-[10px] border border-line px-4 text-[14px] text-secondary">
            {t('nav.tasks')}
          </Link>
        </>
      }
    />
  )
}

export function ApiProblem({ error, onRetry }: { error: ApiErrorInfo; onRetry?: () => void }) {
  const { lang, t } = useI18n()
  const pathname = usePathname() ?? '/'
  const copy = errorCopy(error.code, lang, error.offline)
  const auth = isAuthError(error.code)
  return (
    <EmptyState
      icon={error.offline ? WifiOff : AlertTriangle}
      variant="error"
      title={copy.title}
      body={
        <span>
          {copy.body}
          {error.offline ? <span className="mono mt-1 block text-[12px]">{t('common.apiDown')}</span> : null}
        </span>
      }
      action={
        auth ? (
          <Link href={`/signin?next=${encodeURIComponent(pathname)}`} className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">
            {t('action.signIn')}
          </Link>
        ) : onRetry ? (
          <Button onClick={onRetry}>{t('action.retry')}</Button>
        ) : undefined
      }
      secondary={<span className="mono text-[11px] text-muted">{error.code} · status {error.status}</span>}
    />
  )
}

export function ChainDown({ onRetry }: { onRetry?: () => void }) {
  const { lang, t } = useI18n()
  return (
    <EmptyState
      icon={ServerOff}
      variant="error"
      title={lang === 'zh' ? '链集群未运行' : 'Chain cluster is not running'}
      body={
        <span>
          {lang === 'zh'
            ? '节点、验证者、检查点与链上证明来自 9101–9104 的公证链集群。启动后即可查看实时数据。'
            : 'Nodes, validators, checkpoints and on-chain proofs come from the notary chain cluster on 9101–9104. Start it to see live data.'}
          <span className="mono mt-1 block text-[12px] text-muted">npm run dev:chain</span>
        </span>
      }
      action={onRetry ? <Button onClick={onRetry}>{t('action.retry')}</Button> : undefined}
      secondary={<span className="mono text-[11px] text-muted">chain_unavailable · 9101–9104</span>}
    />
  )
}

export function NoResults({
  title,
  body,
  onClear,
}: {
  title?: string
  body?: string
  onClear?: () => void
}) {
  const { lang, t } = useI18n()
  return (
    <EmptyState
      icon={SearchX}
      variant="no-results"
      title={title ?? (lang === 'zh' ? '没有符合当前筛选的结果' : 'No results match these filters')}
      body={body ?? (lang === 'zh' ? '移除一个或多个筛选条件，或回到全部范围。' : 'Remove one or more filters, or return to the full range.')}
      action={onClear ? <Button onClick={onClear}>{t('action.clearFilters')}</Button> : undefined}
    />
  )
}

export function SignInNote({ next }: { next: string }) {
  const { lang, t } = useI18n()
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-line bg-surface-sunken px-3 py-2 text-[12px] leading-5 text-secondary">
      <span>{t('common.signInPrompt')}</span>
      <Link href={`/signin?next=${encodeURIComponent(next)}`} className="underline underline-offset-2 hover:text-primary">
        {t('action.signIn')}
      </Link>
    </div>
  )
}
