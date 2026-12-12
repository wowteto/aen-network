'use client'

import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, FlaskConical, Mail } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuth, useI18n } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import { Button, Field, Input, InlineNotice } from '@/components/ui/primitives'
import { PersonaGrid } from '@/components/PersonaGrid'
import { ThemeToggle } from '@/components/shell/ThemeToggle'

interface RequestResult {
  challengeId: string
  expiresAt: string
  devCode?: string
  delivery: string
}

export default function SignInPage() {
  const { lang, t, setLang } = useI18n()
  const { refresh, guestLogin } = useAuth()
  const [next, setNext] = useState('/workspace')
  const [email, setEmail] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [challenge, setChallenge] = useState<RequestResult | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [guestBusy, setGuestBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const target = params.get('next')
    if (target && target.startsWith('/') && !target.startsWith('//')) setNext(target)
  }, [])

  async function startNow() {
    setGuestBusy(true)
    const result = await guestLogin()
    if (result.ok) {
      window.location.assign(next)
      return
    }
    setGuestBusy(false)
    setError(result.message ?? 'guest_login_failed')
  }

  async function requestCode(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const result = await api<RequestResult>('/auth/otp/request', { method: 'POST', body: { email: email.trim() } })
    setBusy(false)
    if (result.error) {
      setError(result.error.code)
      setOffline(result.error.offline)
      return
    }
    if (result.data) {
      setChallenge(result.data)
      setStep('code')
      if (result.data.devCode) setCode(result.data.devCode)
    }
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault()
    if (!challenge) return
    setBusy(true)
    setError(null)
    const result = await api<{ user: { displayName: string }; isNew: boolean }>('/auth/otp/verify', {
      method: 'POST',
      body: { challengeId: challenge.challengeId, code: code.trim() },
    })
    setBusy(false)
    if (result.error) {
      setError(result.error.code)
      setOffline(result.error.offline)
      return
    }
    await refresh()
    window.location.assign(next)
  }

  const copy = error ? errorCopy(error, lang, offline) : null

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="text-[19px] font-medium tracking-[-0.02em] text-primary">AEN</Link>
          <span className="mono text-[11px] text-muted">5.1</span>
          <div className="ml-auto flex items-center gap-2">
            <div className="rounded-[8px] border border-line bg-surface-sunken p-0.5" role="group" aria-label="语言 / Language">
              {(['zh', 'en'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={lang === value}
                  onClick={() => setLang(value)}
                  className={`min-h-8 rounded-[6px] px-2 text-[12px] ${lang === value ? 'bg-surface text-primary' : 'text-secondary hover:text-primary'}`}
                >
                  {value === 'zh' ? '中文' : 'EN'}
                </button>
              ))}
            </div>
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1200px] gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:gap-16 lg:px-8 lg:py-16">
        <div>
          <Link href="/" className="inline-flex min-h-9 items-center gap-1.5 text-[12px] text-secondary underline decoration-1 underline-offset-2 hover:text-primary">
            <ArrowLeft size={13} aria-hidden="true" /> {t('nav.home')}
          </Link>
          <h1 className="mt-5 text-[32px] font-medium leading-10 text-primary sm:text-[40px] sm:leading-[46px]">
            {lang === 'zh' ? '登录 AEN' : 'Sign in to AEN'}
          </h1>
          <p className="mt-2 max-w-[52ch] text-[15px] leading-6 text-secondary">
            {lang === 'zh'
              ? '测试网不需要邮箱。点一下就能开始，先拿到自己的账户和每日经济；邮箱登录用于你主动使用邮箱账户，不会给访客账户绑定邮箱。'
              : 'The testnet needs no email. One tap starts your own account and daily loop. Email sign-in is for email accounts; guest accounts are not linked to an email.'}
          </p>

          <div className="mt-6 rounded-[12px] border border-line bg-surface p-4 sm:p-5">
            <Button variant="primary" size="lg" loading={guestBusy} onClick={() => void startNow()} className="w-full">
              {lang === 'zh' ? '一键开始（测试网，无需邮箱）' : 'Start now (testnet, no email)'}
            </Button>
            <div className="mt-2 text-[12px] leading-5 text-muted">
              {lang === 'zh'
                ? '会在这台设备上创建一个独立账户。清除浏览器数据后会创建新账户；测试网访客账户不保证找回。'
                : 'Creates a separate account on this device. Clearing browser data starts a new account; guest accounts are not guaranteed recoverable.'}
            </div>
            <div className="my-4 flex items-center gap-2 text-[10px] uppercase tracking-[0.08em] text-muted">
              <span className="h-px flex-1 bg-line" />
              {lang === 'zh' ? '或者用邮箱' : 'or email'}
              <span className="h-px flex-1 bg-line" />
            </div>
            {step === 'email' ? (
              <form onSubmit={requestCode} className="space-y-4">
                <Field label={t('field.email')} htmlFor="signin-email" required hint={lang === 'zh' ? '演示账号：mei@aen.demo / devon@aen.demo / ops@aen.demo' : 'Demo accounts: mei@aen.demo / devon@aen.demo / ops@aen.demo'}>
                  <div className="relative">
                    <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
                    <Input
                      id="signin-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className="pl-9"
                      placeholder="you@example.com"
                      required
                    />
                  </div>
                </Field>
                {copy ? <InlineNotice tone="danger" title={copy.title}>{copy.body}<div className="mono mt-1 text-[11px] opacity-70">{error}</div></InlineNotice> : null}
                <Button type="submit" variant="primary" size="lg" loading={busy} loadingLabel={lang === 'zh' ? '正在发送…' : 'Sending…'} className="w-full">
                  {lang === 'zh' ? '发送登录验证码' : 'Send one-time code'}
                </Button>
              </form>
            ) : (
              <form onSubmit={verifyCode} className="space-y-4">
                <div className="rounded-[8px] border border-line bg-surface-sunken px-3 py-2.5">
                  <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '验证码已发送到' : 'Code sent to'} <span className="text-primary">{email}</span></div>
                  {challenge?.devCode ? (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2">
                      <span className="mono flex items-center gap-1.5 text-[12px] text-secondary">
                        <FlaskConical size={13} aria-hidden="true" /> {lang === 'zh' ? '演示验证码' : 'Demo code'}: <span className="text-[16px] text-primary">{challenge.devCode}</span>
                      </span>
                      <Button size="sm" variant="secondary" onClick={() => setCode(challenge.devCode ?? '')}>
                        {lang === 'zh' ? '填入' : 'Fill in'}
                      </Button>
                    </div>
                  ) : null}
                </div>
                <Field label={t('field.code')} htmlFor="signin-code" required hint={lang === 'zh' ? '6 位数字，过期后重新发送。' : 'Six digits. Resend if it expires.'}>
                  <Input
                    id="signin-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="\d{6}"
                    maxLength={6}
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="mono text-[20px] tracking-[0.2em]"
                    placeholder="123456"
                    required
                  />
                </Field>
                {copy ? <InlineNotice tone="danger" title={copy.title}>{copy.body}<div className="mono mt-1 text-[11px] opacity-70">{error}</div></InlineNotice> : null}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button type="submit" variant="primary" size="lg" loading={busy} loadingLabel={lang === 'zh' ? '正在验证…' : 'Verifying…'} disabled={code.length !== 6} disabledReason={code.length !== 6 ? (lang === 'zh' ? '请输入 6 位验证码' : 'Enter the 6-digit code') : undefined} className="flex-1">
                    {lang === 'zh' ? '登录' : 'Sign in'}
                  </Button>
                  <Button size="lg" variant="secondary" onClick={() => { setStep('email'); setChallenge(null); setCode(''); setError(null) }}>
                    {lang === 'zh' ? '重新发送' : 'Resend'}
                  </Button>
                </div>
              </form>
            )}
          </div>

          <div className="mt-4 text-[12px] leading-5 text-muted">
            {lang === 'zh' ? '登录即进入沙箱会话。此构建不处理真实身份或真实支付。' : 'Signing in creates a sandbox session. This build handles no real identity or payment.'}
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '一键演示身份' : 'ONE-CLICK DEMO PERSONAS'}</div>
              <h2 className="mt-1 text-[22px] font-medium leading-8 text-primary">{lang === 'zh' ? '运行沙箱，以…' : 'Run the sandbox as…'}</h2>
            </div>
            <span className="hatch rounded-[6px] border border-line px-2 py-1 text-[11px] text-secondary">{lang === 'zh' ? '沙箱账号' : 'Sandbox accounts'}</span>
          </div>
          <div className="mt-4">
            <PersonaGrid redirectTo={next} />
          </div>
        </div>
      </main>
    </div>
  )
}
