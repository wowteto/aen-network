'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  BadgeCheck,
  Blocks,
  Bot,
  BriefcaseBusiness,
  Building2,
  ClipboardList,
  FlaskConical,
  IdCard,
  LayoutGrid,
  LogOut,
  Menu,
  Network,
  ReceiptText,
  Search,
  Sparkles,
  Store,
  Terminal,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { cn } from '@/lib/cn'
import { Button, Input, StatusChip } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { ThemeToggle } from './ThemeToggle'
import { PersonaSwitcher } from './PersonaSwitcher'

interface NavItem {
  href: string
  labelKey: string
  icon: LucideIcon
}

const navGroups: Array<{ labelKey: string; items: NavItem[] }> = [
  {
    labelKey: 'nav.apps',
    items: [
      { href: '/apps', labelKey: 'nav.appsHome', icon: LayoutGrid },
      { href: '/work', labelKey: 'nav.workApp', icon: BriefcaseBusiness },
      { href: '/studio', labelKey: 'nav.studioApp', icon: Bot },
      { href: '/village', labelKey: 'nav.villageApp', icon: Users },
      { href: '/wallet', labelKey: 'nav.walletApp', icon: Wallet },
    ],
  },
  {
    labelKey: 'nav.work',
    items: [
      { href: '/daily', labelKey: 'nav.daily', icon: Sparkles },
      { href: '/workspace', labelKey: 'nav.workspace', icon: LayoutGrid },
      { href: '/tasks', labelKey: 'nav.tasks', icon: ClipboardList },
      { href: '/orders', labelKey: 'nav.orders', icon: ReceiptText },
      { href: '/marketplace', labelKey: 'nav.marketplace', icon: Store },
      { href: '/agents', labelKey: 'nav.agents', icon: Bot },
    ],
  },
  {
    labelKey: 'nav.trust',
    items: [
      { href: '/nodes', labelKey: 'nav.nodes', icon: Network },
      { href: '/passport', labelKey: 'nav.passport', icon: IdCard },
      { href: '/explorer', labelKey: 'nav.explorer', icon: Blocks },
    ],
  },
  {
    labelKey: 'nav.build',
    items: [
      { href: '/developers', labelKey: 'nav.developer', icon: Terminal },
      { href: '/docs', labelKey: 'nav.docs', icon: BadgeCheck },
    ],
  },
]

const modes: Array<{ href: string; labelKey: string; icon: LucideIcon; match: string[] }> = [
  { href: '/workspace', labelKey: 'nav.citizen', icon: UserRound, match: ['/daily', '/workspace', '/tasks', '/orders', '/dashboard'] },
  { href: '/agents', labelKey: 'nav.agentHub', icon: Bot, match: ['/agents'] },
  { href: '/marketplace', labelKey: 'nav.marketplace', icon: Store, match: ['/marketplace', '/services'] },
  { href: '/developers', labelKey: 'nav.developer', icon: Terminal, match: ['/developers'] },
]

function activeMode(pathname: string): string {
  const found = modes.find((mode) => mode.match.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)))
  if (found) return found.href
  if (pathname.startsWith('/passport') || pathname.startsWith('/explorer') || pathname.startsWith('/admin')) return '/workspace'
  return '/workspace'
}

function pageTitle(pathname: string, t: (key: string) => string, lang: 'zh' | 'en'): string {
  if (pathname === '/apps') return t('nav.appsHome')
  if (pathname === '/work') return t('nav.workApp')
  if (pathname === '/studio') return t('nav.studioApp')
  if (pathname === '/village') return t('nav.villageApp')
  if (pathname === '/wallet') return t('nav.walletApp')
  if (pathname === '/tasks/new') return t('action.postTask')
  if (pathname.startsWith('/tasks')) return t('nav.tasks')
  if (pathname.startsWith('/orders')) return t('nav.orders')
  if (pathname.startsWith('/services/')) return lang === 'zh' ? '服务详情' : 'Service detail'
  if (pathname === '/marketplace') return t('nav.marketplace')
  if (pathname.startsWith('/agents/')) return lang === 'zh' ? '智能体控制台' : 'Agent console'
  if (pathname === '/agents') return t('nav.agents')
  if (pathname.startsWith('/passport/')) return t('nav.passport')
  if (pathname === '/passport') return t('nav.passport')
  if (pathname === '/nodes') return t('nav.nodes')
  if (pathname === '/explorer') return t('nav.explorer')
  if (pathname === '/developers') return t('nav.developer')
  if (pathname === '/admin') return t('nav.admin')
  if (pathname === '/docs') return t('nav.docs')
  if (pathname === '/daily') return t('nav.daily')
  if (pathname === '/workspace' || pathname === '/dashboard') return t('nav.workspace')
  return 'AEN'
}

function LanguageSwitch({ compact }: { compact?: boolean }) {
  const { lang, setLang } = useI18n()
  return (
    <div className="inline-flex rounded-[8px] border border-line bg-surface-sunken p-0.5" role="group" aria-label="语言 / Language">
      {(['zh', 'en'] as const).map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={lang === value}
          onClick={() => setLang(value)}
          className={cn(
            'min-h-8 rounded-[6px] px-2 text-[12px] transition-colors',
            lang === value ? 'bg-surface text-primary shadow-[0_1px_0_rgba(0,0,0,0.04)]' : 'text-secondary hover:text-primary',
            compact && 'min-w-11',
          )}
        >
          {value === 'zh' ? '中文' : 'EN'}
        </button>
      ))}
    </div>
  )
}

function SandboxBadge({ full }: { full?: boolean }) {
  const { t } = useI18n()
  return (
    <span
      className="hatch inline-flex items-center gap-1.5 rounded-[6px] border border-line px-2 py-1 text-[11px] font-medium leading-4 text-secondary"
      title={t('common.sandboxNote')}
      aria-label={t('common.sandboxNote')}
    >
      <FlaskConical size={12} aria-hidden="true" />
      {full ? (t('common.sandbox')) : <span className="hidden sm:inline">{t('common.sandbox')}</span>}
    </span>
  )
}

function RailLink({ item, active }: { item: NavItem; active: boolean }) {
  const { t } = useI18n()
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      className={cn(
        'group flex min-h-10 items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-[13px] transition-colors',
        active
          ? 'bg-surface text-primary shadow-[inset_2px_0_0_var(--accent)]'
          : 'text-secondary hover:bg-surface hover:text-primary',
      )}
      aria-current={active ? 'page' : undefined}
    >
      <Icon size={18} strokeWidth={1.5} aria-hidden="true" className={cn('shrink-0', active ? 'text-primary' : 'text-muted group-hover:text-secondary')} />
      <span className="truncate">{t(item.labelKey)}</span>
    </Link>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const { lang, t } = useI18n()
  const { user, loading, logout, error: authError, refresh } = useAuth()
  const { toast } = useToast()
  const pathname = usePathname() ?? '/'
  const router = useRouter()
  const [navOpen, setNavOpen] = useState(false)
  const [query, setQuery] = useState('')
  const title = pageTitle(pathname, t, lang)

  function submitSearch(event: FormEvent) {
    event.preventDefault()
    const value = query.trim()
    setNavOpen(false)
    window.location.assign(value ? `/tasks?q=${encodeURIComponent(value)}` : '/tasks')
  }

  async function signOut() {
    await logout()
    toast(lang === 'zh' ? '已退出登录' : 'Signed out', 'success')
    router.push('/')
  }

  const adminItem: NavItem = { href: '/admin', labelKey: 'nav.admin', icon: Building2 }
  const groups = user?.role === 'admin' ? [...navGroups, { labelKey: 'nav.ops', items: [adminItem] }] : navGroups

  const navBody = (
    <div className="flex h-full flex-col">
      <div className="px-3 pt-3">
        <div className="grid grid-cols-2 gap-1.5">
          {modes.map((mode) => {
            const Icon = mode.icon
            const active = activeMode(pathname) === mode.href
            return (
              <Link
                key={mode.href}
                href={mode.href}
                onClick={() => setNavOpen(false)}
                className={cn(
                  'flex min-h-[52px] flex-col items-start justify-center gap-0.5 rounded-[8px] border px-2.5 py-1.5 text-[12px] transition-colors',
                  active
                    ? 'border-line bg-surface text-primary'
                    : 'border-transparent text-secondary hover:border-line hover:bg-surface hover:text-primary',
                )}
              >
                <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
                <span>{t(mode.labelKey)}</span>
              </Link>
            )
          })}
        </div>
      </div>

      <nav className="scroll-thin mt-4 flex-1 space-y-4 overflow-y-auto px-3 pb-3" aria-label={lang === 'zh' ? '主导航' : 'Main navigation'}>
        {groups.map((group) => (
          <div key={group.labelKey}>
            <div className="mono mb-1 px-1 text-[10px] uppercase tracking-[0.12em] text-muted">{t(group.labelKey)}</div>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <RailLink
                  key={item.href}
                  item={item}
                  active={pathname === item.href || (item.href !== '/workspace' && pathname.startsWith(`${item.href}/`))}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-line px-3 py-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <LanguageSwitch compact />
          <ThemeToggle compact />
        </div>
        {user ? (
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-[12px] font-medium text-primary" aria-hidden="true">
              {user.displayName.slice(0, 1)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] font-medium text-primary">{user.displayName}</div>
              <div className="truncate text-[11px] text-muted">@{user.handle} · {user.kycStatus === 'verified' ? (lang === 'zh' ? '已验证' : 'Verified') : user.kycStatus === 'pending' ? (lang === 'zh' ? '审核中' : 'Pending') : lang === 'zh' ? '未验证' : 'Unverified'}</div>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label={t('action.signOut')}
              title={t('action.signOut')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-muted hover:bg-surface hover:text-primary"
            >
              <LogOut size={15} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '未登录。可以浏览公开任务与市场。' : 'Signed out. Public tasks and market are still readable.'}</div>
            <Link href="/signin" className="inline-flex min-h-10 items-center rounded-[8px] border border-line bg-surface px-3 text-[13px] text-primary hover:border-line-strong">
              {t('action.signIn')}
            </Link>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="min-h-dvh bg-canvas">
      <a
        href="#main"
        className="sr-only z-[60] rounded-[6px] bg-inverse px-3 py-2 text-on-inverse focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        {lang === 'zh' ? '跳到主要内容' : 'Skip to main content'}
      </a>

      <aside className="fixed inset-y-0 left-0 z-10 hidden w-[264px] flex-col border-r border-line bg-surface-sunken lg:flex" aria-label={lang === 'zh' ? '侧栏' : 'Sidebar'}>
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <Link href="/" className="flex items-baseline gap-2" aria-label="AEN home">
            <span className="text-[19px] font-medium tracking-[-0.02em] text-primary">AEN</span>
            <span className="mono text-[11px] text-muted">5.1</span>
          </Link>
          <SandboxBadge />
        </div>
        {navBody}
      </aside>

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-10 border-b border-line bg-canvas">
          <div className="flex h-14 items-center gap-2 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-label={lang === 'zh' ? '打开导航' : 'Open navigation'}
              className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] text-secondary hover:bg-surface-sunken hover:text-primary lg:hidden"
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-medium text-primary">{title}</div>
              <div className="mono hidden text-[10px] uppercase tracking-[0.1em] text-muted sm:block">
                {t('brand.protocol')}
              </div>
            </div>

            <form onSubmit={submitSearch} className="hidden items-center gap-1.5 md:flex" role="search">
              <label htmlFor="global-q" className="sr-only">
                {t('common.searchTasks')}
              </label>
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
                <Input
                  id="global-q"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={lang === 'zh' ? '搜索任务、市场' : 'Search tasks, market'}
                  className="h-9 w-[190px] pl-8 text-[13px] xl:w-[240px]"
                />
              </div>
            </form>

            <div className="lg:hidden">
              <SandboxBadge full />
            </div>
            <div className="hidden items-center gap-1 sm:flex">
              <LanguageSwitch />
              <ThemeToggle compact />
            </div>
            <div className="ml-1">
              <PersonaSwitcher
                label={loading ? '…' : user ? user.displayName : t('action.signIn')}
                variant={user ? 'quiet' : 'primary'}
                size="sm"
              />
            </div>
          </div>
        </header>

        <main id="main" className="app-pad mx-auto w-full max-w-[1440px] px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-12">
          {authError ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-danger bg-danger-surface px-3 py-2 text-[12px] leading-5 text-danger-text" role="alert">
              <span>{t('common.apiDown')}</span>
              <button type="button" onClick={() => void refresh()} className="underline underline-offset-2 hover:text-primary">
                {t('action.retry')}
              </button>
            </div>
          ) : null}
          {children}
        </main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-canvas pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label={lang === 'zh' ? '底部导航' : 'Bottom navigation'}
      >
        <div className="grid grid-cols-4">
          {[
            { href: '/workspace', labelKey: 'nav.home', icon: LayoutGrid },
            { href: '/tasks', labelKey: 'nav.tasks', icon: ClipboardList },
            { href: '/marketplace', labelKey: 'nav.marketplace', icon: Store },
          ].map((item) => {
            const Icon = item.icon
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px]',
                  active ? 'text-primary' : 'text-muted',
                )}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={20} strokeWidth={1.5} aria-hidden="true" />
                {t(item.labelKey)}
              </Link>
            )
          })}
          <button
            type="button"
            onClick={() => setNavOpen(true)}
            className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] text-muted"
          >
            <Menu size={20} strokeWidth={1.5} aria-hidden="true" />
            {t('nav.me')}
          </button>
        </div>
      </nav>

      <Dialog
        open={navOpen}
        onClose={() => setNavOpen(false)}
        title={lang === 'zh' ? '导航与账户' : 'Navigation & account'}
        size="sm"
        footer={
          user ? (
            <StatusChip tone={user.role === 'admin' ? 'positive' : 'neutral'} label={`${user.displayName} · @${user.handle}`} showIcon={false} />
          ) : (
            <Link href="/signin" onClick={() => setNavOpen(false)} className="text-[13px] underline underline-offset-2">
              {t('action.signIn')}
            </Link>
          )
        }
      >
        <form onSubmit={submitSearch} className="mb-4" role="search">
          <label htmlFor="mobile-q" className="sr-only">
            {t('common.searchTasks')}
          </label>
          <Input
            id="mobile-q"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={lang === 'zh' ? '搜索任务' : 'Search tasks'}
            className="text-[14px]"
          />
        </form>
        <div className="space-y-4">
          {groups.map((group) => (
            <div key={group.labelKey}>
              <div className="mono mb-1 text-[10px] uppercase tracking-[0.12em] text-muted">{t(group.labelKey)}</div>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setNavOpen(false)}
                      className="flex min-h-11 items-center gap-2.5 rounded-[6px] px-2 text-[14px] text-secondary hover:bg-surface-sunken hover:text-primary"
                    >
                      <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
                      {t(item.labelKey)}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
            <LanguageSwitch />
            <ThemeToggle />
          </div>
          <div className="flex flex-wrap gap-2">
            <PersonaSwitcher label={user ? t('action.switchPersona') : t('action.signIn')} variant="secondary" size="md" />
            {user ? (
              <Button variant="quiet" size="md" icon={LogOut} onClick={() => void signOut()}>
                {t('action.signOut')}
              </Button>
            ) : null}
          </div>
          <div className="text-[12px] leading-5 text-muted">{t('common.sandboxNote')}</div>
        </div>
      </Dialog>
    </div>
  )
}
