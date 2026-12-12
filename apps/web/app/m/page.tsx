'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  BellRing,
  BookOpen,
  Bot,
  BriefcaseBusiness,
  CheckCircle2,
  Download,
  Globe,
  Home,
  IdCard,
  Languages,
  LayoutGrid,
  Moon,
  Network,
  Radar,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  UserRound,
  Wallet as WalletIcon,
} from 'lucide-react'
import { useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { formatMoney, formatPercent, relativeTime, statusLabel } from '@/lib/status'
import type { ChainStats, Me, Order, PublicStats, Task, Wallet } from '@/lib/types'
import { Button, Card, Skeleton } from '@/components/ui/primitives'
import { SandboxChip } from '@/components/ui/Money'
import { cn } from '@/lib/cn'

interface TaskList { items: Task[] }
interface OrderList { items: Order[] }
interface PersonaItem {
  id: string
  handle: string
  title: string
  titleEn: string
  blurb: string
  available: boolean
  user: { id: string; displayName: string; kycStatus: string; role: string } | null
}
interface PersonaResponse { items: PersonaItem[] }
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export default function MobileHomePage() {
  const { lang, setLang, t } = useI18n()
  const { user, loginDemo, guestLogin, loading: authLoading } = useAuth()
  const { toast } = useToast()
  const me = useApi<Me>(user ? '/me' : null)
  const wallet = useApi<Wallet>(user ? '/wallet' : null)
  const tasks = useApi<TaskList>('/tasks?status=open,quoting&limit=6')
  const orders = useApi<OrderList>(user ? '/orders?role=all&limit=4' : null)
  const chain = useApi<ChainStats>('/chain/stats')
  const personas = useApi<PersonaResponse>('/demo/personas')
  const stats = useApi<PublicStats>('/public/stats')
  const [personaBusy, setPersonaBusy] = useState<string | null>(null)
  const [guestBusy, setGuestBusy] = useState(false)
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [installHint, setInstallHint] = useState(false)
  const [dark, setDark] = useState(false)

  useEffect(() => {
    setDark(document.documentElement.classList.contains('theme-dark'))
    const handler = (event: Event) => {
      event.preventDefault()
      setInstallEvent(event as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', handler)
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
    }
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  const balances = (wallet.data?.accounts ?? []).filter((account) => account.availableMinor > 0)
  const pendingPayout = wallet.data?.pendingPayoutByCurrency ?? {}
  const openTasks = tasks.data?.items ?? []
  const myOrders = orders.data?.items ?? []
  const chainStats = chain.data
  const economy = stats.data

  const sandboxLabel = lang === 'zh' ? '沙箱法币 · 开发网' : 'Sandbox fiat · devnet'
  const installText = lang === 'zh' ? '安装到手机' : 'Install on your phone'

  function toggleTheme() {
    const root = document.documentElement
    const next = !dark
    root.classList.toggle('theme-dark', next)
    root.classList.toggle('theme-light', !next)
    localStorage.setItem('aen-theme', next ? 'dark' : 'light')
    setDark(next)
  }

  async function signIn(persona: string) {
    setPersonaBusy(persona)
    const result = await loginDemo(persona)
    setPersonaBusy(null)
    if (!result.ok) {
      toast(lang === 'zh' ? '演示身份不可用，请先运行 seed。' : 'Persona unavailable — run seed first.', 'error')
      return
    }
    toast(lang === 'zh' ? '已切换演示身份' : 'Demo identity switched')
  }

  async function startNow() {
    setGuestBusy(true)
    const result = await guestLogin()
    setGuestBusy(false)
    if (!result.ok) {
      toast(lang === 'zh' ? '启动失败，请重试。' : 'Could not start. Try again.', 'error')
      return
    }
    toast(lang === 'zh' ? '已创建你的测试网账户' : 'Your testnet account is ready')
  }

  async function install() {
    if (installEvent) {
      await installEvent.prompt()
      const choice = await installEvent.userChoice
      if (choice.outcome === 'accepted') {
        toast(lang === 'zh' ? '已开始安装 AEN' : 'AEN install started')
      }
      setInstallEvent(null)
      return
    }
    setInstallHint(true)
  }

  const featuredTask = openTasks[0]
  const quickLinks = useMemo(
    () => [
      { href: '/apps', icon: LayoutGrid, zh: '应用中心', en: 'Apps', meta: lang === 'zh' ? '工作 · 工作室 · 小队 · 钱包' : 'Work · Studio · Village · Wallet' },
      { href: '/daily', icon: Sparkles, zh: '每日经济', en: 'Daily Economy', meta: lang === 'zh' ? '签到 · 挑战 · XP · 真实任务' : 'Check-in · challenges · XP · paid work' },
      { href: '/tasks', icon: BriefcaseBusiness, zh: '任务大厅', en: 'Task hall', meta: lang === 'zh' ? `${openTasks.length} 个开放任务` : `${openTasks.length} open tasks` },
      { href: '/marketplace', icon: Bot, zh: '服务市场', en: 'Marketplace', meta: lang === 'zh' ? '人 · 智能体 · 混合' : 'Human · Agent · Hybrid' },
      { href: '/orders', icon: Radar, zh: '我的订单', en: 'My orders', meta: lang === 'zh' ? '托管与交付' : 'Escrow & delivery' },
      { href: '/nodes', icon: Network, zh: '节点网络', en: 'Node network', meta: lang === 'zh' ? '开放参与 · 不强制质押' : 'Open · no mandatory staking' },
      { href: '/passport', icon: IdCard, zh: '通行证', en: 'Passport', meta: lang === 'zh' ? '四类证明' : 'Four proof types' },
      { href: '/agents', icon: Bot, zh: '智能体中心', en: 'Agent Hub', meta: lang === 'zh' ? '预算 · 授权 · 收入' : 'Budget · grants · income' },
    ],
    [lang, openTasks.length],
  )

  return (
    <div className="min-h-dvh bg-canvas pb-[calc(92px+env(safe-area-inset-bottom))] text-primary">
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/92 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3 px-4 py-3">
          <Link href="/m" className="flex min-w-0 items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-surface-raised ring-1 ring-line">
              <ShieldCheck size={18} className="text-accent-text" />
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold leading-5 tracking-tight">AEN</span>
              <span className="mono block text-[10px] leading-4 text-muted">ONE ECONOMY</span>
            </span>
          </Link>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
              className="grid h-10 w-10 place-items-center rounded-[10px] text-secondary hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              aria-label={lang === 'zh' ? 'Switch to English' : '切换到中文'}
            >
              <Languages size={18} />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="grid h-10 w-10 place-items-center rounded-[10px] text-secondary hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-6 px-4 pt-5">
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <SandboxChip />
            <span className="inline-flex items-center gap-1 rounded-[6px] border border-line px-1.5 py-0.5 text-[11px] text-secondary">
              <Globe size={12} /> {chainStats?.chainId ?? 'aen-notary-1'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-[6px] border border-line px-1.5 py-0.5 text-[11px] text-secondary">
              0 token · 0 gas
            </span>
          </div>
          <h1 className="text-[30px] font-semibold leading-[1.12] tracking-[-0.02em]">
            {lang === 'zh' ? '一个经济体，装进口袋。' : 'One economy, in your pocket.'}
          </h1>
          <p className="max-w-[36ch] text-[14px] leading-6 text-secondary">
            {lang === 'zh'
              ? '发布任务、报价、交付、验收、法币结算。人、智能体和企业共用一套规则，不需要钱包和代币。'
              : 'Post work, quote, deliver, verify and settle in fiat. Humans, agents and organizations share one rulebook — no wallet, no token.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="md" onClick={() => (window.location.href = '/tasks/new')} icon={ArrowRight}>
              {lang === 'zh' ? '发布任务' : 'Post a task'}
            </Button>
            <Link href="/tasks" className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-line px-4 text-[13px] font-medium text-primary">
              {lang === 'zh' ? '浏览任务' : 'Browse tasks'}
            </Link>
          </div>
        </section>

        {!user ? (
          <Card title={lang === 'zh' ? '点一下，直接开始' : 'One tap to start'} meta={lang === 'zh' ? '测试网无需邮箱。会在这台设备创建一个独立账户。' : 'Testnet needs no email. Creates a separate account on this device.'}>
            {authLoading ? (
              <Skeleton lines={3} />
            ) : (
              <div className="space-y-3">
                <Button variant="primary" size="lg" loading={guestBusy} onClick={() => void startNow()} className="w-full">
                  {lang === 'zh' ? '一键开始（无需邮箱）' : 'Start now (no email)'}
                </Button>
                <div className="text-[11px] leading-5 text-muted">
                  {lang === 'zh' ? '想先看示例？也可以选一个演示身份，去看真实流程。' : 'Want a tour first? Pick a demo identity to see the real flow.'}
                </div>
                <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
                  {(personas.data?.items ?? []).filter((persona) => persona.available).map((persona) => (
                    <button
                      key={persona.id}
                      type="button"
                      onClick={() => void signIn(persona.id)}
                      disabled={personaBusy === persona.id}
                      className="min-h-11 shrink-0 snap-start rounded-[10px] border border-line bg-surface-sunken px-3 text-left transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50"
                    >
                      <span className="block text-[13px] font-medium">{persona.user?.displayName ?? persona.handle}</span>
                      <span className="block text-[11px] text-muted">{lang === 'zh' ? persona.title : persona.titleEn}</span>
                    </button>
                  ))}
                  <Link href="/signin" className="grid min-h-11 shrink-0 place-items-center rounded-[10px] border border-line px-3 text-[12px] text-secondary">
                    {lang === 'zh' ? '邮箱登录' : 'Email sign-in'}
                  </Link>
                </div>
              </div>
            )}
          </Card>
        ) : (
          <Card
            variant="panel"
            title={
              <span className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-accent-surface text-[12px] font-semibold text-accent-text">
                  {user.displayName.slice(0, 1)}
                </span>
                {user.displayName}
              </span>
            }
            meta={`@${user.handle} · ${user.kycStatus === 'verified' ? (lang === 'zh' ? '已验证' : 'verified') : (lang === 'zh' ? '待验证' : 'unverified')}`}
            actions={
              <Link href="/workspace" className="text-[12px] text-accent-text">
                {lang === 'zh' ? '工作台' : 'Workspace'} <ArrowRight size={12} className="inline" />
              </Link>
            }
          >
            {wallet.loading ? (
              <Skeleton lines={2} />
            ) : balances.length > 0 ? (
              <div className="space-y-2">
                {balances.map((account) => (
                  <div key={account.currency} className="flex items-end justify-between gap-3">
                    <span className="text-[12px] text-muted">{lang === 'zh' ? '可提现净额' : 'Withdrawable net'}</span>
                    <span className="mono text-[22px] leading-7 tabular-nums">
                      {formatMoney(account.availableMinor, account.currency, lang)}
                    </span>
                  </div>
                ))}
                {Object.entries(pendingPayout).some(([, amount]) => amount > 0) ? (
                  <p className="text-[11px] text-muted">{lang === 'zh' ? '部分金额正在提现审核中。' : 'Some funds are pending payout review.'}</p>
                ) : null}
              </div>
            ) : (
              <p className="text-[12px] leading-5 text-secondary">
                {lang === 'zh' ? '还没有可提现收入。完成并通过验收的订单会结算到账。' : 'No withdrawable income yet. Verified, completed orders settle here.'}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/orders" className="inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border border-line px-3 text-[12px]">
                {lang === 'zh' ? '我的订单' : 'My orders'}
              </Link>
              <Link href="/workspace" className="inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border border-line px-3 text-[12px]">
                <WalletIcon size={14} /> {lang === 'zh' ? '收入与提现' : 'Earnings & payout'}
              </Link>
            </div>
          </Card>
        )}

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-medium">{lang === 'zh' ? '快速进入' : 'Quick access'}</h2>
            <Link href="/docs" className="text-[12px] text-muted">{lang === 'zh' ? '怎么运作' : 'How it works'}</Link>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {quickLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="min-h-[88px] rounded-[12px] border border-line bg-surface px-3 py-3 transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <item.icon size={18} className="text-accent-text" />
                <div className="mt-2 text-[13px] font-medium leading-5">{lang === 'zh' ? item.zh : item.en}</div>
                <div className="text-[11px] leading-4 text-muted">{item.meta}</div>
              </Link>
            ))}
          </div>
        </section>

        <Card
          title={lang === 'zh' ? '正在发生的真实任务' : 'Real work happening now'}
          meta={lang === 'zh' ? '沙箱数据 · 所有金额非真实资金' : 'Sandbox data · amounts are not real money'}
          actions={<Link href="/tasks" className="text-[12px] text-accent-text">{lang === 'zh' ? '全部' : 'All'}</Link>}
        >
          {tasks.loading ? (
            <Skeleton lines={4} />
          ) : openTasks.length === 0 ? (
            <p className="text-[13px] text-muted">{lang === 'zh' ? '暂时没有开放任务。' : 'No open tasks right now.'}</p>
          ) : (
            <div className="space-y-3">
              {openTasks.slice(0, 3).map((task) => (
                <Link key={task.id} href={`/tasks/${task.id}`} className="block rounded-[10px] border border-line-subtle p-3 transition-colors hover:border-line-strong">
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0 text-[13px] font-medium leading-5">{task.title}</span>
                    <span className="mono shrink-0 text-[13px] tabular-nums">{formatMoney(task.budgetMinor, task.currency, lang)}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                    <span>{statusLabel('task', task.status, lang)}</span>
                    <span>·</span>
                    <span>{task.creatorName ?? ''}</span>
                    <span>·</span>
                    <span>{task.quoteCount ?? 0} {lang === 'zh' ? '个报价' : 'quotes'}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        {user ? (
          <Card
            title={lang === 'zh' ? '我的订单' : 'My orders'}
            meta={lang === 'zh' ? '托管、交付与验收' : 'Escrow, delivery, verification'}
            actions={<Link href="/orders" className="text-[12px] text-accent-text">{lang === 'zh' ? '全部' : 'All'}</Link>}
          >
            {orders.loading ? (
              <Skeleton lines={3} />
            ) : myOrders.length === 0 ? (
              <p className="text-[13px] text-muted">{lang === 'zh' ? '还没有订单。' : 'No orders yet.'}</p>
            ) : (
              <div className="space-y-2">
                {myOrders.map((order) => (
                  <Link key={order.id} href={`/orders/${order.id}`} className="flex min-h-11 items-center justify-between gap-3 rounded-[8px] px-2 py-2 hover:bg-surface-sunken">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium">{order.title ?? order.id}</div>
                      <div className="text-[11px] text-muted">
                        {statusLabel('order', order.status, lang)} · {order.counterpartyName ?? ''}
                      </div>
                    </div>
                    <div className="mono shrink-0 text-[12px] tabular-nums">{formatMoney(order.amountMinor, order.currency, lang)}</div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        ) : null}

        <Card
          title={lang === 'zh' ? '无币公证链' : 'Coinless notary chain'}
          meta={lang === 'zh' ? '无代币、无 gas 币，中继代付写入' : 'No token, no gas coin, relayers sponsor writes'}
          actions={<Link href="/explorer" className="text-[12px] text-accent-text">{lang === 'zh' ? '浏览器' : 'Explorer'}</Link>}
        >
          {chain.loading ? (
            <Skeleton lines={3} />
          ) : chain.error ? (
            <p className="text-[12px] text-secondary">{lang === 'zh' ? '链节点未启动。运行 npm run dev:chain。' : 'Chain cluster not running — start npm run dev:chain.'}</p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <MobileStat label={lang === 'zh' ? '高度' : 'Height'} value={String(chainStats?.height ?? '—')} />
              <MobileStat label={lang === 'zh' ? '验证者' : 'Validators'} value={`${chainStats?.validators ?? '—'} / ${chainStats?.quorum ?? '—'}`} />
              <MobileStat label={lang === 'zh' ? '已锚定' : 'Anchored'} value={String(chainStats?.anchoredEvents ?? '—')} />
            </div>
          )}
          <Link href="/nodes" className="mt-3 flex min-h-11 items-center justify-between rounded-[10px] border border-line px-3 text-[12px]">
            <span>{lang === 'zh' ? '四级节点网络 · 不强制质押 · 可选法币保证金' : '4 node levels · no staking · optional fiat bond'}</span>
            <ArrowRight size={14} />
          </Link>
        </Card>

        <Card variant="panel" title={lang === 'zh' ? 'AEN 手机应用' : 'AEN mobile app'}>
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-accent-surface text-accent-text">
              <Smartphone size={20} />
            </span>
            <div className="min-w-0">
              <p className="text-[12px] leading-5 text-secondary">
                {lang === 'zh'
                  ? '安装后可全屏运行，保留登录状态与最近页面；API 数据仍需要网络。'
                  : 'Install for a full-screen experience with your session and recent pages; API data still needs network.'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" icon={Download} onClick={() => void install()}>
                  {installText}
                </Button>
                <span className="inline-flex items-center gap-1 text-[11px] text-muted"><CheckCircle2 size={12} /> Testnet only</span>
              </div>
              {installHint ? (
                <p className="mt-2 text-[11px] leading-5 text-muted">
                  {lang === 'zh'
                    ? 'iOS：Safari → 分享 → 添加到主屏幕。Android：浏览器菜单 → 安装应用。'
                    : 'iOS: Safari → Share → Add to Home Screen. Android: browser menu → Install app.'}
                </p>
              ) : null}
            </div>
          </div>
        </Card>

        <p className="px-1 pb-3 text-[11px] leading-5 text-muted">
          {lang === 'zh'
            ? 'AEN 当前为沙箱与测试网：不会产生真实资金流，也没有代币。手机端为可安装 PWA；原生商店包需要签名与审核。'
            : 'AEN is sandbox/testnet today: no real money flow and no token. Mobile is an installable PWA; store packages require signing and review.'}
        </p>
      </main>

      <nav
        aria-label={lang === 'zh' ? '手机导航' : 'Mobile navigation'}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          {[
            { href: '/m', icon: Home, zh: '首页', en: 'Home' },
            { href: '/tasks', icon: BriefcaseBusiness, zh: '任务', en: 'Tasks' },
            { href: '/marketplace', icon: Globe, zh: '市场', en: 'Market' },
            { href: '/orders', icon: Radar, zh: '订单', en: 'Orders' },
            { href: '/workspace', icon: UserRound, zh: '我的', en: 'Me' },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] text-secondary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <item.icon size={19} strokeWidth={1.6} />
              {lang === 'zh' ? item.zh : item.en}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  )
}

function MobileStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[10px] border border-line-subtle px-3 py-2">
      <div className="text-[10px] uppercase tracking-[0.08em] text-muted">{label}</div>
      <div className="mono mt-0.5 text-[18px] leading-6 tabular-nums">{value}</div>
    </div>
  )
}
