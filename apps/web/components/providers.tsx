'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AlertCircle, Check, Info, X } from 'lucide-react'
import { api } from '@/lib/api'
import { translate, type Lang } from '@/lib/i18n'
import type { Org, SessionState, User } from '@/lib/types'
import { cn } from '@/lib/cn'

/* ------------------------------------------------------------------ */
/* Language                                                             */
/* ------------------------------------------------------------------ */

interface I18nContextValue {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (key: string, vars?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('zh')

  useEffect(() => {
    const stored = window.localStorage.getItem('aen-lang')
    if (stored === 'zh' || stored === 'en') setLangState(stored)
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
  }, [lang])

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    window.localStorage.setItem('aen-lang', next)
  }, [])

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang],
  )

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext)
  if (!context) throw new Error('useI18n must be used inside Providers')
  return context
}

/* ------------------------------------------------------------------ */
/* Toast                                                                */
/* ------------------------------------------------------------------ */

type ToastKind = 'success' | 'error' | 'info'
interface ToastItem {
  id: number
  kind: ToastKind
  message: string
  action?: { label: string; onClick: () => void }
}

interface ToastContextValue {
  toast: (message: string, kind?: ToastKind, action?: ToastItem['action']) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

function ToastProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<ToastItem | null>(null)
  const timer = useRef<number | null>(null)
  const seq = useRef(0)

  const clear = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }, [])

  const startDismiss = useCallback(() => {
    if (!item || item.kind === 'error') return
    clear()
    timer.current = window.setTimeout(() => setItem(null), 4000)
  }, [clear, item])

  useEffect(() => {
    startDismiss()
    return clear
  }, [startDismiss, clear])

  const toast = useCallback((message: string, kind: ToastKind = 'success', action?: ToastItem['action']) => {
    seq.current += 1
    setItem({ id: seq.current, kind, message, action })
  }, [])

  const dismiss = useCallback(() => {
    clear()
    setItem(null)
  }, [clear])

  const icon =
    item?.kind === 'error' ? <AlertCircle size={16} /> : item?.kind === 'info' ? <Info size={16} /> : <Check size={16} />

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-4 top-[64px] z-50 flex justify-center sm:inset-x-auto sm:bottom-6 sm:left-6 sm:top-auto sm:justify-start"
        aria-live="polite"
      >
        {item ? (
          <div
            key={item.id}
            role={item.kind === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex w-full max-w-[400px] animate-[fade-up_200ms_cubic-bezier(0.2,0,0,1)] items-start gap-3 rounded-[10px] border bg-surface px-4 py-3 text-[13px] leading-5 shadow-[var(--e2)]',
              item.kind === 'error' ? 'border-danger' : 'border-line',
            )}
            onMouseEnter={clear}
            onMouseLeave={startDismiss}
            onFocus={clear}
            onBlur={startDismiss}
          >
            <span
              className={cn(
                'mt-0.5 shrink-0',
                item.kind === 'error' ? 'text-danger-text' : item.kind === 'success' ? 'text-accent-text' : 'text-secondary',
              )}
              aria-hidden="true"
            >
              {icon}
            </span>
            <div className="flex-1 text-primary">{item.message}</div>
            {item.action ? (
              <button
                type="button"
                onClick={() => {
                  item.action?.onClick()
                  dismiss()
                }}
                className="shrink-0 underline underline-offset-2 hover:opacity-80"
              >
                {item.action.label}
              </button>
            ) : null}
            {item.kind === 'error' ? (
              <button
                type="button"
                onClick={dismiss}
                aria-label="关闭提示"
                className="-mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-sunken hover:text-primary"
              >
                <X size={16} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside Providers')
  return context
}

/* ------------------------------------------------------------------ */
/* Auth                                                                 */
/* ------------------------------------------------------------------ */

interface AuthContextValue {
  user: User | null
  orgs: Org[]
  demoMode: boolean
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  loginDemo: (persona: string) => Promise<{ ok: boolean; message?: string }>
  guestLogin: () => Promise<{ ok: boolean; message?: string }>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ user: null, orgs: [], demoMode: true })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const result = await api<SessionState>('/auth/session')
    if (result.data) {
      setState({
        user: result.data.user,
        orgs: result.data.orgs ?? [],
        demoMode: result.data.demoMode ?? true,
      })
      setError(null)
    } else if (result.error) {
      setError(result.error.code)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const loginDemo = useCallback(async (persona: string) => {
    const result = await api<{ user: User; persona: string }>('/demo/login', {
      method: 'POST',
      body: { persona },
    })
    if (result.error) {
      return { ok: false, message: result.error.code }
    }
    if (result.data?.user) {
      setState((current) => ({ ...current, user: result.data?.user ?? null }))
      await refresh()
      return { ok: true }
    }
    return { ok: false, message: 'persona_not_seeded' }
  }, [refresh])

  const guestLogin = useCallback(async () => {
    const result = await api<{ user: User }>('/auth/guest', { method: 'POST', body: {} })
    if (result.error) return { ok: false, message: result.error.code }
    if (result.data?.user) {
      setState((current) => ({ ...current, user: result.data?.user ?? null }))
      await refresh()
      return { ok: true }
    }
    return { ok: false, message: 'guest_login_failed' }
  }, [refresh])

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST', body: {} })
    setState({ user: null, orgs: [], demoMode: true })
  }, [])

  const value = useMemo(
    () => ({ user: state.user, orgs: state.orgs, demoMode: state.demoMode, loading, error, refresh, loginDemo, guestLogin, logout }),
    [state, loading, error, refresh, loginDemo, guestLogin, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside Providers')
  return context
}

/* ------------------------------------------------------------------ */

export function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <ToastProvider>
        <AuthProvider>{children}</AuthProvider>
      </ToastProvider>
    </I18nProvider>
  )
}
