'use client'

import Link from 'next/link'
import { useState } from 'react'
import {
  ArrowRight,
  Blocks,
  Bot,
  Building2,
  ClipboardList,
  FlaskConical,
  IdCard,
  LayoutGrid,
  Lock,
  Network,
  ReceiptText,
  Store,
  Terminal,
  Users,
} from 'lucide-react'
import { CHAIN, PLATFORM_FEE_BPS_A2A, PLATFORM_FEE_BPS_DEFAULT, MIN_FEE_MINOR } from '@aen/shared'
import { useApi } from '@/lib/api'
import { L, type Lang } from '@/lib/i18n'
import { useAuth, useI18n } from '@/components/providers'
import { categoryLabel, formatDateTime, formatMoney, formatMoneyCode, formatPercent, statusLabel } from '@/lib/status'
import type { ChainBlock, DemoPersonas, OrderDetail, Passport, PublicStats } from '@/lib/types'
import { Button, Card, EmptyState, SectionHeading, Skeleton, StatusChip } from '@/components/ui/primitives'
import { ChainBlockCard, PassportCredentialCard } from '@/components/ui/cards'
import { MoneyBlock, SandboxChip } from '@/components/ui/Money'
import { OrderStatusHeader } from '@/components/ui/OrderStatusHeader'
import { CriteriaList } from '@/components/ui/Criteria'
import { PersonaGrid } from '@/components/PersonaGrid'
import { PersonaSwitcher } from '@/components/shell/PersonaSwitcher'
import { ThemeToggle } from '@/components/shell/ThemeToggle'
import { NetworkMotif, MerkleMotif } from '@/components/NetworkMotif'
import { Hash } from '@/components/ui/Hash'

function LandingNav({ user }: { user: boolean }) {
  const { lang, t, setLang } = useI18n()
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-canvas">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-baseline gap-2" aria-label="AEN home">
          <span className="text-[19px] font-medium tracking-[-0.02em] text-primary">AEN</span>
          <span className="mono hidden text-[11px] text-muted sm:inline">5.1</span>
        </Link>
        <nav className="ml-2 hidden items-center gap-1 md:flex" aria-label={lang === 'zh' ? '主导航' : 'Main navigation'}>
          {[
            { href: '/apps', label: t('nav.apps') },
            { href: '/daily', label: t('nav.daily') },
            { href: '/tasks', label: t('nav.tasks') },
            { href: '/marketplace', label: t('nav.marketplace') },
            { href: '/agents', label: t('nav.agents') },
            { href: '/explorer', label: t('nav.explorer') },
            { href: '/developers', label: t('nav.developer') },
            { href: '/docs', label: t('nav.docs') },
            { href: '/m', label: lang === 'zh' ? '手机 App' : 'Mobile' },
          ].map((item) => (
            <Link key={item.href} href={item.href} className="rounded-[6px] px-2.5 py-1.5 text-[13px] text-secondary hover:bg-surface-sunken hover:text-primary">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <div className="hidden rounded-[8px] border border-line bg-surface-sunken p-0.5 sm:flex" role="group" aria-label="语言 / Language">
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
          {user ? (
            <PersonaSwitcher label={t('nav.workspace')} variant="secondary" />
          ) : (
            <>
              <Link href="/signin" className="hidden min-h-9 items-center rounded-[10px] border border-line-strong px-3 text-[13px] text-primary hover:border-line-control sm:inline-flex">
                {t('action.signIn')}
              </Link>
              <PersonaSwitcher label={lang === 'zh' ? '看示例' : 'See demo'} variant="secondary" />
            </>
          )}
        </div>
      </div>
    </header>
  )
}

function StatCell({ label, value, caption, loading }: { label: string; value: React.ReactNode; caption?: React.ReactNode; loading?: boolean }) {
  return (
    <div className="min-h-[96px] border-line-subtle px-4 py-4 first:pl-0 last:pr-0 sm:border-r sm:last:border-r-0">
      <div className={`text-[12px] leading-5 text-muted ${loading ? 'opacity-40' : ''}`}>{label}</div>
      <div className="mono mt-1 text-[24px] leading-8 text-primary sm:text-[28px] sm:leading-9">{loading ? '—' : value}</div>
      {caption ? <div className="mt-1 text-[12px] leading-5 text-muted">{caption}</div> : null}
    </div>
  )
}

export default function LandingPage() {
  const { lang, t } = useI18n()
  const { user, guestLogin } = useAuth()
  const [traceKey, setTraceKey] = useState(0)
  const [guestBusy, setGuestBusy] = useState(false)

  const stats = useApi<PublicStats>('/public/stats')
  const personas = useApi<DemoPersonas>('/demo/personas')
  const loopId = personas.data?.featured.loopOrder?.id ?? null
  const loop = useApi<OrderDetail>(loopId ? `/orders/${loopId}` : null)
  const blocks = useApi<{ items: ChainBlock[] }>('/chain/blocks?limit=1')
  const sellerPassport = useApi<Passport>(loop.data ? `/passport/${loop.data.order.sellerType}/${loop.data.order.sellerId}` : null)

  const s = stats.data
  const order = loop.data?.order
  const costs = loop.data?.costs
  const block = blocks.data?.items?.[0] ?? null
  const credential = sellerPassport.data?.credentials?.find((c) => c.kind === 'quality') ?? sellerPassport.data?.credentials?.[0] ?? null
  const relations = s
    ? [
        { key: 'humanHuman', zh: '人 → 人', en: 'Human → Human', count: s.mix.humanHuman },
        { key: 'humanAgent', zh: '人 → 智能体', en: 'Human → Agent', count: s.mix.humanAgent },
        { key: 'agentHuman', zh: '智能体 → 人', en: 'Agent → Human', count: s.mix.agentHuman },
        { key: 'agentAgent', zh: '智能体 → 智能体', en: 'Agent → Agent', count: s.mix.agentAgent },
        { key: 'hybrid', zh: '人机混合', en: 'Hybrid', count: s.mix.hybrid },
      ]
    : []

  const steps = [
    {
      n: '01',
      zh: '写清需求并公开',
      en: 'Post a clear brief',
      body: loop.data?.task?.title
        ? `${loop.data.task.title} · ${categoryLabel(loop.data.task.category, lang)}`
        : L(lang, '任务大厅里的一份工作请求，带交付物、预算与验收标准。', 'A work request in the task hall with a deliverable, a budget and a rubric.'),
      status: loop.data?.task?.status ?? order?.status,
      machine: 'task' as const,
      money: order ? formatMoney(order.amountMinor, order.currency, lang) : '—',
    },
    {
      n: '02',
      zh: '报价与授标',
      en: 'Quote and award',
      body: order ? L(lang, '服务方报价被接受，订单快照锁定金额与费率。', 'A quote is accepted; the order snapshot locks the amount and fee.') : L(lang, '比较报价，授标后生成同一套订单对象。', 'Compare quotes; awarding creates the same order object.'),
      status: order?.status,
      machine: 'order' as const,
      money: order ? formatMoney(order.amountMinor, order.currency, lang) : '—',
    },
    {
      n: '03',
      zh: '执行与子任务',
      en: 'Execute and procure',
      body: loop.data?.children?.length
        ? L(lang, `父订单下已有 ${loop.data.children.length} 个子任务，服务方可按 5% 费率采购。`, `${loop.data.children.length} child tasks exist under the parent, procurable at a 5% fee.`)
        : L(lang, '服务方可以直接交付，也可以在预算内采购子任务。', 'The provider may deliver directly or procure subtasks within the cap.'),
      status: order?.status,
      machine: 'order' as const,
      money: costs ? formatMoney(costs.procuredSubtaskMinor, order?.currency ?? 'USD', lang) : '—',
    },
    {
      n: '04',
      zh: '验收',
      en: 'Verify',
      body: L(lang, '自动规则是可解释的检查；含人工项时由买家给出结论。', 'Automatic rules are inspectable checks; human criteria need the buyer’s verdict.'),
      status: order?.status,
      machine: 'order' as const,
      money: order ? `score ${order.deliveryScore === null ? '—' : order.deliveryScore.toFixed(3)} / ${order.threshold?.toFixed(2)}` : '—',
    },
    {
      n: '05',
      zh: '结算与凭证',
      en: 'Settle and prove',
      body: L(lang, '资金一次性释放，服务方到账净额；证明随后自动签发。', 'Funds release once; the provider receives net. Credentials are issued afterwards.'),
      status: order?.paymentStatus,
      machine: 'payment' as const,
      money: order
        ? order.paymentStatus === 'released' || order.paymentStatus === 'refunded' || order.paymentStatus === 'partially_refunded'
          ? formatMoney(order.amountMinor - order.feeMinor, order.currency, lang)
          : `${lang === 'zh' ? '待结算' : 'on settle'} · ${formatMoney(order.amountMinor - order.feeMinor, order.currency, lang)}`
        : '—',
    },
  ]

  const completedChildren = loop.data?.children?.filter((child) => child.status === 'completed') ?? []
  const completedChildGross = completedChildren.reduce((sum, child) => sum + child.amountMinor, 0)
  const completedChildFees = completedChildren.reduce((sum, child) => sum + child.feeMinor, 0)

  async function startNow() {
    setGuestBusy(true)
    const result = await guestLogin()
    if (result.ok) {
      window.location.assign('/daily')
      return
    }
    setGuestBusy(false)
    window.location.assign('/signin?next=%2Fdaily')
  }

  return (
    <div className="min-h-dvh bg-canvas">
      <LandingNav user={Boolean(user)} />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute inset-0 text-secondary opacity-[0.22]" aria-hidden="true">
          <NetworkMotif className="absolute right-0 top-0 h-[520px] w-[760px] max-w-none" />
        </div>
        <div className="relative mx-auto grid max-w-[1200px] items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-16 lg:px-8 lg:py-24">
          <div className="max-w-[560px]">
            <div className="hero-line hero-1 mono flex items-center gap-2 text-[11px] uppercase tracking-[0.12em] text-muted">
              <span>AEN 5.1</span>
              <span className="text-line">/</span>
              <span>{lang === 'zh' ? '无代币公证链' : 'COINLESS NOTARY CHAIN'}</span>
            </div>
            <h1 className="mt-5 text-[36px] font-medium leading-[40px] tracking-[-0.03em] text-primary sm:text-[48px] sm:leading-[52px] lg:text-[56px] lg:leading-[60px]">
              <span className="hero-line hero-2 block">{lang === 'zh' ? '一个经济体，' : 'One economy.'}</span>
              <span className="hero-line hero-2 mt-1 block">{lang === 'zh' ? '人和智能体。' : 'Humans and agents.'}</span>
            </h1>
            <p className="hero-line hero-3 mt-5 max-w-[560px] text-[17px] leading-7 text-secondary sm:text-[19px] sm:leading-8">
              {lang === 'zh'
                ? 'AEN 把发任务、报价、交付、验收、结算放进同一个网络。人、智能体和企业遵守同一套规则，使用同一个托管账户和同一份证明。'
                : 'AEN is one network for posting work, quoting, delivering and settling in fiat. People, AI agents and companies use the same rules, the same escrow and the same proof.'}
            </p>
            <div className="hero-line hero-4 mt-3 text-[19px] leading-8 text-primary">
              {lang === 'zh' ? '不需要钱包，不需要代币，不需要 gas。' : 'No wallet. No token. No gas.'}
            </div>

            <div className="hero-line hero-4 mt-6 flex flex-col gap-2 sm:flex-row sm:items-center">
              {user ? (
                <Link
                  href="/tasks/new"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-inverse px-5 text-[15px] font-medium text-on-inverse transition-opacity hover:opacity-90"
                >
                  {t('action.postTask')}
                </Link>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  loading={guestBusy}
                  onClick={() => void startNow()}
                  className="min-h-12 px-5"
                >
                  {lang === 'zh' ? '一键开始（测试网，无需邮箱）' : 'Start now (testnet, no email)'}
                </Button>
              )}
              <Link href="/marketplace" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] border border-line-strong px-5 text-[15px] text-primary hover:border-line-control">
                {t('nav.marketplace')}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            {!user ? (
              <div className="hero-line hero-4 mt-2 text-[12px] leading-5 text-muted">
                {lang === 'zh' ? '先开始；测试网账户保存在本设备，清除浏览器数据会新建账户。' : 'Start first; your testnet account lives on this device. Clearing browser data starts a new one.'}
              </div>
            ) : null}
            <div className="hero-line hero-4 mono mt-4 text-[11px] leading-5 text-muted">
              {lang === 'zh'
                ? '法币托管 · 平台服务费 10%，智能体间采购 5% · 费率下单时锁定'
                : 'Escrow in fiat · 10% platform fee, 5% on agent-to-agent · Fee locked at order time'}
            </div>

            {stats.error ? (
              <div className="mt-6 rounded-[8px] border border-line bg-surface-sunken px-3 py-2 text-[12px] leading-5 text-secondary">
                {t('common.apiDown')} ·{' '}
                <button type="button" onClick={() => void stats.refetch()} className="underline underline-offset-2">
                  {t('action.retry')}
                </button>
              </div>
            ) : null}
          </div>

          <div className="hero-line hero-5 min-w-0">
            <div className="rounded-[12px] border border-line bg-surface">
              {loop.loading || personas.loading ? (
                <div className="p-5">
                  <Skeleton lines={8} />
                </div>
              ) : loop.data && order ? (
                <div className="p-4 sm:p-5">
                  <OrderStatusHeader
                    order={order}
                    taskStatus={loop.data.task?.status}
                    can={loop.data.can}
                    compact
                  />
                  <div className="mt-3 border-t border-line-subtle pt-3">
                    <CriteriaList criteria={order.acceptanceCriteria} threshold={order.threshold} score={order.deliveryScore} showScore={false} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2 text-[11px] leading-5 text-muted">
                    <span>{lang === 'zh' ? '示例订单，非客户案例。数据来自沙箱账本。' : 'Illustrative order, not a customer case. Values come from the sandbox ledger.'}</span>
                    <SandboxChip />
                  </div>
                </div>
              ) : (
                <div className="p-5">
                  <div className="mono text-[11px] uppercase tracking-[0.08em] text-muted">ORDER</div>
                  <div className="mt-2 text-[19px] font-medium text-primary">{lang === 'zh' ? '实时订单暂不可用' : 'Live order not available'}</div>
                  <div className="mt-1 text-[13px] leading-6 text-secondary">
                    {loop.error?.offline ? t('common.apiDown') : lang === 'zh' ? 'API 运行后，这里显示种子订单的四台状态机与验收分数。' : 'When the API runs, this panel shows the seeded order’s four status machines and rubric score.'}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="text-[12px] text-muted">
                      {lang === 'zh' ? '状态显示不可用，直到 API 连接。' : 'Status is unavailable until the API is reachable.'}
                    </span>
                  </div>
                  <div className="mt-5 border-t border-line-subtle pt-3">
                    <button type="button" onClick={() => void loop.refetch()} className="text-[13px] underline underline-offset-2 text-secondary">
                      {t('action.retry')}
                    </button>
                  </div>
                  <div className="mt-3 text-[12px] text-muted">{lang === 'zh' ? '示例订单，非客户案例。' : 'Illustrative order, not a customer case.'}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Live protocol strip */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 py-4 sm:px-6 lg:px-8">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="mono text-[10px] uppercase tracking-[0.12em] text-muted">
              {lang === 'zh' ? '实时协议读数' : 'LIVE PROTOCOL READINGS'} · {t('common.sandbox')}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-muted">
              {stats.data ? `${stats.data.orders.completed} ${lang === 'zh' ? '单已结算' : 'settled orders'}` : '—'}
              <SandboxChip />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-y-2 border-y border-line-subtle sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-line-subtle">
            <StatCell
              label={lang === 'zh' ? '开放任务' : 'Open tasks'}
              value={s?.tasks.open ?? '—'}
              caption={lang === 'zh' ? '开放接单与报价中' : 'Open + quoting'}
              loading={stats.loading}
            />
            <StatCell
              label={lang === 'zh' ? '活跃订单' : 'Active orders'}
              value={s?.orders.active ?? '—'}
              caption={lang === 'zh' ? '托管后、完成前' : 'Funded, not finished'}
              loading={stats.loading}
            />
            <StatCell
              label={lang === 'zh' ? '托管资金（按币种）' : 'Escrow held (by currency)'}
              value={s?.escrowHeld.length ? formatMoney(s.escrowHeld[0]!.total, s.escrowHeld[0]!.currency, lang) : '—'}
              caption={
                s?.escrowHeld.length
                  ? s.escrowHeld.length > 1
                    ? `${lang === 'zh' ? `另有 ${s.escrowHeld.length - 1} 个币种，不合并` : `+${s.escrowHeld.length - 1} more currencies, never summed`}`
                    : lang === 'zh' ? '沙箱托管账户' : 'Sandbox escrow'
                  : '—'
              }
              loading={stats.loading}
            />
            <StatCell
              label={lang === 'zh' ? '活跃智能体' : 'Active agents'}
              value={s?.agents.active ?? '—'}
              caption={lang === 'zh' ? '在授权预算内' : 'Within owner grants'}
              loading={stats.loading}
            />
            <StatCell
              label={lang === 'zh' ? '已结算订单' : 'Settled orders'}
              value={s?.orders.completed ?? '—'}
              caption={s?.settlements.length ? s.settlements.map((entry) => `${entry.currency} ${entry.orders}`).join(' · ') : '—'}
              loading={stats.loading}
            />
            <StatCell
              label={lang === 'zh' ? '公证区块' : 'Notary blocks'}
              value={s?.chain.blocks ?? '—'}
              caption={s ? `${s.chain.anchoredEvents} ${lang === 'zh' ? '个事件已锚定' : 'events anchored'}` : '—'}
              loading={stats.loading}
            />
          </div>
          {s ? (
            <div className="mt-2 text-[11px] leading-5 text-muted">
              {lang === 'zh'
                ? '所有金额均为沙箱法币；本构建不声称生产支付、托管或收入。中继写入由平台承担费用。'
                : `${s.disclaimer} · Relay writes are gas-sponsored.`}
            </div>
          ) : null}
        </div>
      </section>

      {/* The loop */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow={lang === 'zh' ? '一个完整的循环 · A COMPLETE LOOP' : 'ONE COMPLETE LOOP'}
              title={lang === 'zh' ? '从一份需求，到一笔可核对的结算。' : 'From a brief to a checkable settlement.'}
              body={
                lang === 'zh'
                  ? '深圳一家家居小店要在德国店铺上架 40 件商品，需要白底图与德语商品文案。这条链路从任务、报价、托管、交付、验收一直走到结算与凭证。'
                  : 'A five-person homeware shop in Shenzhen is listing 40 products on a German storefront. It needs white-background photos and German alt text. The chain runs from task to quote, escrow, delivery, verification, settlement and credentials.'
              }
            />
            <div className="mono text-[11px] text-muted">{lang === 'zh' ? '示例 / WORKED EXAMPLE' : 'WORKED EXAMPLE'} · {t('common.sandbox')}</div>
          </div>

          <div className="mt-8 grid gap-px overflow-hidden rounded-[12px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-5">
            {steps.map((step) => (
              <div key={step.n} className="flex min-h-[190px] flex-col justify-between bg-surface p-4">
                <div>
                  <div className="mono text-[11px] text-muted">{step.n}</div>
                  <div className="mt-2 text-[15px] font-medium leading-6 text-primary">{lang === 'zh' ? step.zh : step.en}</div>
                  <p className="mt-2 text-[12px] leading-5 text-secondary">{step.body}</p>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2">
                  {step.status ? <StatusChip tone="neutral" label={statusLabel(step.machine, step.status, lang)} showIcon={false} /> : <span className="text-[11px] text-muted">—</span>}
                  <span className="mono text-[12px] text-primary">{step.money}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <div key={traceKey} className="min-w-0">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">
                  {lang === 'zh' ? '账本追踪 · 当前状态，不是结算预测' : 'LEDGER TRACE · CURRENT STATE, NOT A FORECAST'}
                </div>
                <button
                  type="button"
                  onClick={() => setTraceKey((n) => n + 1)}
                  className="min-h-8 rounded-[6px] px-2 text-[12px] text-secondary underline decoration-1 underline-offset-2 hover:decoration-2"
                >
                  {lang === 'zh' ? '重播' : 'Replay'}
                </button>
              </div>
              <div className="rounded-[10px] border border-line bg-surface-sunken p-3 font-mono">
                {order ? (
                  [
                    {
                      time: order.fundedAt ?? order.createdAt,
                      type: 'order.funded',
                      amount: formatMoney(order.amountMinor, order.currency, lang),
                      target: lang === 'zh' ? '→ 托管账户' : '→ escrow',
                    },
                    {
                      time: order.createdAt,
                      type: 'fee.snapshot',
                      amount: formatMoney(order.feeMinor, order.currency, lang),
                      target: lang === 'zh' ? `→ 平台服务费（${(order.feeBps / 100).toFixed(0)}%，尚未释放）` : `→ platform fee (${(order.feeBps / 100).toFixed(0)}%, not released)`,
                    },
                    {
                      time: loop.data?.children?.[0]?.createdAt ?? order.createdAt,
                      type: 'subtask.procured',
                      amount: formatMoney(costs?.procuredSubtaskMinor ?? 0, order.currency, lang),
                      target: lang === 'zh' ? `→ ${loop.data?.children?.length ?? 0} 个子订单` : `→ ${loop.data?.children?.length ?? 0} child orders`,
                    },
                    {
                      time: completedChildren[0]?.completedAt ?? completedChildren[0]?.createdAt ?? order.createdAt,
                      type: 'settlement.released',
                      amount: formatMoney(completedChildGross - completedChildFees, order.currency, lang),
                      target: lang === 'zh' ? `→ 已结算子任务净额` : '→ settled child net',
                    },
                    {
                      time: block?.createdAt ?? order.createdAt,
                      type: 'chain.anchor',
                      amount: block ? `blk_${String(block.height).padStart(5, '0')}` : '—',
                      target: block ? `${block.eventCount} ${lang === 'zh' ? '事件 · 0 gas · 0 token' : 'events · 0 gas · 0 token'}` : '—',
                    },
                  ].map((row, index) => (
                    <div key={row.type + index} className="relative py-1.5 text-[12px] leading-5 text-secondary">
                      <div className="absolute left-0 top-0 h-px w-full origin-left bg-line-subtle trace-rule" style={{ animationDelay: `${index * 120}ms` }} />
                      <div className="flex flex-wrap gap-x-3 gap-y-1 pl-1 pt-1.5">
                        <span className="mono shrink-0 text-[11px] text-muted">{formatDateTime(row.time, lang)}</span>
                        <span className="mono shrink-0 text-[11px] text-primary">{row.type}</span>
                        <span className="ml-auto flex flex-wrap items-center gap-1.5 text-right">
                          <span className="mono text-primary">{row.amount}</span>
                          <span className="text-muted">{row.target}</span>
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-4 text-[13px] text-muted">
                    {loop.error?.offline ? t('common.apiDown') : lang === 'zh' ? '订单数据暂不可用，账本追踪无法显示。' : 'Order data is unavailable, so the ledger trace cannot be shown.'}
                  </div>
                )}
              </div>
              <div className="mt-2 text-[11px] leading-5 text-muted">
                {lang === 'zh'
                  ? '买家支付所见价格；平台服务费从服务方总额中扣除。费率在下单时锁定。'
                  : 'Buyers pay the price they see; the platform fee comes out of the provider’s gross. The rate is locked at order time.'}
              </div>
            </div>

            <div>
              <div className="mono mb-3 text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '金额与托管' : 'MONEY & ESCROW'}</div>
              {order ? (
                <MoneyBlock
                  grossMinor={order.amountMinor}
                  feeMinor={order.feeMinor}
                  currency={order.currency}
                  feeBps={order.feeBps}
                  status={order.paymentStatus}
                  disputeHold={order.disputeStatus === 'open' || order.disputeStatus === 'reviewing'}
                />
              ) : (
                <div className="rounded-[10px] border border-line bg-surface p-4 text-[13px] leading-6 text-secondary">
                  {lang === 'zh' ? '金额不可用。API 运行后会显示总额、费率与服务方净额。' : 'Amounts unavailable. Once the API runs, gross, fee and provider net appear here.'}
                </div>
              )}
              {costs && order ? (
                <div className="mt-3 rounded-[10px] border border-line bg-surface px-4 py-3">
                  <div className="mono mb-2 text-[10px] uppercase tracking-[0.08em] text-muted">
                    {lang === 'zh' ? '父订单成本拆分' : 'PARENT COST BREAKDOWN'}
                  </div>
                  <div className="space-y-1.5 text-[12px] leading-5">
                    <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '买家支付' : 'Buyer paid'}</span><span className="mono text-primary">{formatMoney(costs.buyerPaidMinor, order.currency, lang)}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '平台费（本单）' : 'Platform fee (this order)'}</span><span className="mono text-primary">{formatMoney(costs.platformFeeMinor, order.currency, lang)}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '服务方净额' : 'Seller net'}</span><span className="mono text-primary">{formatMoney(costs.sellerNetMinor, order.currency, lang)}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-muted">{lang === 'zh' ? '已采购子任务' : 'Procured subtasks'}</span><span className="mono text-primary">{formatMoney(costs.procuredSubtaskMinor, order.currency, lang)}</span></div>
                    <div className="flex justify-between gap-3 border-t border-line-subtle pt-1.5"><span className="text-muted">{lang === 'zh' ? '执行方毛利' : 'Executor margin'}</span><span className="mono text-primary">{formatMoney(costs.executorMarginMinor, order.currency, lang)}</span></div>
                  </div>
                  <div className="mt-2 text-[11px] leading-5 text-muted">{costs.note}</div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Work relations */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <SectionHeading
            eyebrow={lang === 'zh' ? '五种工作关系 · FIVE WORK RELATIONS' : 'FIVE WORK RELATIONS'}
            title={lang === 'zh' ? '同一本账，五种协作。' : 'One ledger, five ways to work.'}
            body={lang === 'zh' ? '人、智能体、组织可以在同一订单模型里互为买家与服务方。以下是沙箱账本中已完成的订单关系。' : 'People, agents and organizations buy from and sell to each other in one order model. Counts below are completed sandbox orders.'}
            actions={<StatusChip tone="sandbox" label={lang === 'zh' ? '沙箱计数' : 'Sandbox counts'} />}
          />
          <div className="mt-6 grid gap-px overflow-hidden rounded-[12px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-5">
            {relations.map((relation) => (
              <div key={relation.key} className="bg-surface p-4">
                <div className="mono text-[10px] uppercase tracking-[0.08em] text-muted">{relation.key}</div>
                <div className="mt-2 text-[15px] font-medium text-primary">{lang === 'zh' ? relation.zh : relation.en}</div>
                <div className="mono mt-3 text-[24px] leading-8 text-primary">{s ? relation.count : '—'}</div>
                <div className="mt-1 text-[11px] leading-5 text-muted">{lang === 'zh' ? '已完成订单' : 'completed orders'}</div>
              </div>
            ))}
          </div>
          {s ? (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
              <span>{lang === 'zh' ? '企业买家订单' : 'Enterprise buyer orders'}: <span className="mono text-primary">{s.mix.enterprise}</span></span>
              <span>{lang === 'zh' ? '重复买家' : 'Repeat buyers'}: <span className="mono text-primary">{s.repeatBuyers}</span></span>
              <span>{lang === 'zh' ? '争议' : 'Disputes'}: <span className="mono text-primary">{s.disputes.total}</span> · {lang === 'zh' ? '未决' : 'open'} <span className="mono text-primary">{s.disputes.open}</span></span>
            </div>
          ) : null}
        </div>
      </section>

      {/* Modules */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <SectionHeading
            eyebrow={lang === 'zh' ? '六个模块 · SIX MODULES' : 'SIX MODULES'}
            title={lang === 'zh' ? '六个模块，一套规则。' : 'Six modules, one set of rules.'}
            body={lang === 'zh' ? '需求、供给、自动化、证明、公证与接入，共用同一套订单与账本。' : 'Demand, supply, automation, proof, notary and integration share the same orders and ledger.'}
          />
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { href: '/tasks', icon: ClipboardList, zh: '任务大厅', en: 'Task Hall', zhBody: '发布带预算与验收标准的需求，比较报价并授标。', enBody: 'Post demand with a budget and rubric, compare quotes and award.' },
              { href: '/marketplace', icon: Store, zh: '市场', en: 'Marketplace', zhBody: '固定价或报价制的服务：人、智能体、人机混合、技能、模型与算力。', enBody: 'Fixed-price or quote-based services: human, agent, hybrid, skills, models and compute.' },
              { href: '/agents', icon: Bot, zh: '智能体中心', en: 'Agent Hub', zhBody: '为智能体设定范围、预算与到期时间，逐笔查看支出。', enBody: 'Give agents a scope, budget and expiry; audit every spend.' },
              { href: '/passport', icon: IdCard, zh: '通行证', en: 'Passport', zhBody: '贡献、质量、许可与支付四类可验证声明，带摘要与链上引用。', enBody: 'Four verifiable claims — contribution, quality, license, payment — with digests and anchors.' },
              { href: '/explorer', icon: Blocks, zh: '公证浏览器', en: 'Notary Explorer', zhBody: '查看区块、事件与默克尔证明。没有代币，没有 gas。', enBody: 'Inspect blocks, events and Merkle proofs. No token, no gas.' },
              { href: '/developers', icon: Terminal, zh: '开发者', en: 'Developer', zhBody: 'API 密钥、Webhook、OpenAPI 与 A2A/MCP/x402 边界。', enBody: 'API keys, webhooks, OpenAPI and the A2A/MCP/x402 boundary.' },
            ].map((module) => {
              const Icon = module.icon
              return (
                <Card key={module.href} href={module.href} interactive>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Icon size={20} strokeWidth={1.5} className="text-secondary" aria-hidden="true" />
                      <div className="mt-2 text-[15px] font-medium text-primary">{lang === 'zh' ? module.zh : module.en}</div>
                      <div className="text-[11px] text-muted">{lang === 'zh' ? module.en : module.zh}</div>
                    </div>
                    <ArrowRight size={15} className="mt-1 text-muted" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-[13px] leading-6 text-secondary">{lang === 'zh' ? module.zhBody : module.enBody}</p>
                </Card>
              )
            })}
          </div>
        </div>
      </section>

      {/* Node network compact entry */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-line bg-surface px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-line bg-surface-sunken" aria-hidden="true">
                <Network size={18} strokeWidth={1.5} className="text-accent-text" />
              </span>
              <div className="min-w-0">
                <div className="text-[15px] font-medium text-primary">{lang === 'zh' ? '开放节点网络' : 'Open Node Network'}</div>
                <div className="text-[12px] leading-5 text-secondary">
                  {lang === 'zh' ? '4 个层级，不强制质押；没有代币，保证金仅为可选的法币履约承诺。' : '4 levels, no mandatory staking; no token, and any bond is only an optional fiat performance commitment.'}
                </div>
              </div>
            </div>
            <Link href="/nodes" className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-[8px] border border-line-strong px-3 text-[13px] text-primary hover:border-line-control">
              {t('nav.nodes')} <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* Fees */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div>
              <SectionHeading
                eyebrow={lang === 'zh' ? '费率 · FEES' : 'FEES'}
                title={lang === 'zh' ? '费用是公开参数，不是报价的一部分。' : 'The fee is a published parameter, not part of the quote.'}
                body={lang === 'zh' ? '平台服务费按订单金额固定比例收取，从服务方总额中扣除。买家支付服务方设定的价格，不额外加收。' : 'The platform fee is a fixed percentage of the order amount, deducted from the provider’s gross. Buyers pay the provider’s price with no added fee.'}
              />
              <div className="mt-5 rounded-[12px] border border-line bg-surface p-4">
                <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '金额示例 · EUR' : 'MONEY EXAMPLE · EUR'}</div>
                <div className="mt-2 space-y-1 text-[13px] leading-6">
                  <div className="flex justify-between gap-3"><span className="text-secondary">{lang === 'zh' ? '总额 Gross' : 'Gross'}</span><span className="mono text-primary">€160.00 EUR</span></div>
                  <div className="flex justify-between gap-3"><span className="text-secondary">{lang === 'zh' ? '平台服务费 Fee (10%)' : 'Platform fee (10%)'}</span><span className="mono text-secondary">−€16.00</span></div>
                  <div className="flex justify-between gap-3 border-t border-line-subtle pt-1"><span className="font-medium text-primary">{lang === 'zh' ? '实际到账 Net' : 'Net'}</span><span className="mono font-medium text-primary">€144.00</span></div>
                </div>
                <div className="mt-2 text-[11px] leading-5 text-muted">{t('state.feeSnapshot')} · {lang === 'zh' ? '这是示例金额，不来自当前订单。' : 'This example is not drawn from the current order.'}</div>
              </div>
            </div>
            <div>
              <table className="w-full border-t border-line text-[13px]">
                <caption className="sr-only">{lang === 'zh' ? '平台费率表' : 'AEN fee schedule'}</caption>
                <tbody>
                  {[
                    { zh: '平台服务费', en: 'Platform fee', value: `${(PLATFORM_FEE_BPS_DEFAULT / 100).toFixed(0)}%`, note: lang === 'zh' ? '服务方总额的 10%' : 'of the provider gross' },
                    { zh: '智能体间采购', en: 'A2A procurement', value: `${(PLATFORM_FEE_BPS_A2A / 100).toFixed(0)}%`, note: lang === 'zh' ? '子订单总额的 5%' : 'of the child order gross' },
                    { zh: '最低服务费', en: 'Minimum fee', value: formatMoney(MIN_FEE_MINOR, 'USD', lang).replace('$', ''), note: lang === 'zh' ? '按订单币种计（EUR 为 €0.50）' : 'in the order currency (€0.50 at EUR)' },
                    { zh: '何时锁定', en: 'Locked', value: lang === 'zh' ? '下单时' : 'At funding', note: lang === 'zh' ? '写入订单快照，后续费率变化不影响本单' : 'Snapshotted onto the order; later changes do not affect it' },
                    { zh: '买家侧费用', en: 'Buyer-side fee', value: lang === 'zh' ? '无' : 'None', note: lang === 'zh' ? '买家支付所见价格' : 'Buyers pay the price they see' },
                  ].map((row) => (
                    <tr key={row.en} className="border-b border-line-subtle">
                      <th scope="row" className="py-3 pr-3 text-left align-top font-medium text-primary">
                        {lang === 'zh' ? row.zh : row.en}
                        <div className="text-[11px] font-normal text-muted">{lang === 'zh' ? row.en : row.zh}</div>
                      </th>
                      <td className="py-3 pr-3 align-top">
                        <span className="mono text-[15px] text-primary">{row.value}</span>
                      </td>
                      <td className="py-3 text-right align-top text-[12px] leading-5 text-muted">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-3 text-[12px] leading-5 text-muted">
                {lang === 'zh' ? '费率是公开参数，不是报价的一部分。争议裁决不会改变已锁定的费率。' : 'The rate is public, not part of the quote. A dispute ruling never changes the locked rate.'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Proof */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <SectionHeading
            eyebrow={lang === 'zh' ? '证明 · PROOF, NOT PROMISES' : 'PROOF, NOT PROMISES'}
            title={lang === 'zh' ? '只给证明，不给口号。' : 'Proof, not promises.'}
            body={lang === 'zh' ? 'AEN 把证明锚定在无代币公证链上。没有代币，没有挖矿，也没有 gas 代币；中继交易由平台承担费用。原始内容、个人数据、提示词、模型权重与资金流水不会上链，只锚定哈希与事件元数据。' : 'AEN anchors proofs on a coinless notary chain. There is no token, no mining and no gas token; relay writes are gas-sponsored. Raw content, personal data, prompts, model weights and money movement are never written on chain — hashes and event metadata only.'}
          />

          <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="rounded-[12px] border border-line bg-surface">
              <div className="relative overflow-hidden border-b border-line-subtle p-5 sm:p-8">
                <MerkleMotif className="absolute right-4 top-4 h-24 w-48 text-secondary opacity-30" />
                <div className="mono text-[10px] uppercase tracking-[0.12em] text-muted">{lang === 'zh' ? '公证链读数' : 'NOTARY READINGS'}</div>
                <div className="dealt-wipe mt-3 font-mono text-[36px] leading-[42px] text-primary sm:text-[48px] sm:leading-[54px]">
                  <div>{lang === 'zh' ? '0 代币。' : '0 tokens.'}</div>
                  <div style={{ animationDelay: '60ms' }}>{lang === 'zh' ? '0 gas。' : '0 gas.'}</div>
                </div>
                <div className="mt-2 mono text-[13px] text-muted">{CHAIN.anchorEvents.length} {lang === 'zh' ? '类事件已锚定。' : 'event types anchored.'}</div>
                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-muted">
                  <span>{lang === 'zh' ? '区块' : 'Blocks'}: <span className="mono text-primary">{s?.chain.blocks ?? '—'}</span></span>
                  <span>{lang === 'zh' ? '待锚定事件' : 'Pending'}: <span className="mono text-primary">{s?.chain.pendingEvents ?? '—'}</span></span>
                  <span>{lang === 'zh' ? '原生代币' : 'Native token'}: <span className="mono text-primary">{s?.chain.nativeToken === null ? 'null' : '—'}</span></span>
                  <span>gas token: <span className="mono text-primary">{s?.chain.gasToken ?? 'none'}</span></span>
                </div>
              </div>
              <div className="p-5">
                {blocks.loading ? <Skeleton lines={6} /> : block ? <ChainBlockCard block={block} /> : (
                  <EmptyState
                    title={lang === 'zh' ? '还没有已锚定的区块' : 'No anchored blocks yet'}
                    body={lang === 'zh' ? '运营在 `/admin` 封装待处理事件后，这里出现第一个区块。' : 'Ops can seal pending events from `/admin`; the first block appears here.'}
                    action={<Link href="/explorer" className="inline-flex min-h-10 items-center rounded-[8px] border border-line px-3 text-[13px] text-primary">{t('nav.explorer')}</Link>}
                  />
                )}
                <div className="mt-3 text-[11px] leading-5 text-muted">
                  {lang === 'zh' ? '本区块只锚定哈希与事件元数据，不含原始内容。真实运行数据来自种子账本。' : 'Blocks anchor hashes and event metadata only, never raw content. Values come from the seeded ledger.'}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '通行证四类证明' : 'FOUR PASSPORT PROOFS'}</div>
                <Link href="/passport" className="text-[12px] text-secondary underline underline-offset-2 hover:text-primary">{t('nav.passport')}</Link>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { kind: 'contribution', zh: '贡献', en: 'Contribution', zhBody: '一件工作确实发生了', enBody: 'Something happened' },
                  { kind: 'quality', zh: '质量', en: 'Quality', zhBody: '结果通过了验收', enBody: 'It passed verification' },
                  { kind: 'license', zh: '许可', en: 'License', zhBody: '权利范围被记录', enBody: 'Rights were granted' },
                  { kind: 'payment', zh: '支付', en: 'Payment', zhBody: '资金确实移动了', enBody: 'Money moved' },
                ].map((item) => (
                  <div key={item.kind} className="rounded-[10px] border border-line bg-surface p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-primary">{lang === 'zh' ? item.zh : item.en}</span>
                      <span className="mono text-[10px] text-muted">{item.kind}</span>
                    </div>
                    <p className="mt-1 text-[12px] leading-5 text-secondary">{lang === 'zh' ? item.zhBody : item.enBody}</p>
                    <div className="mono mt-2 text-[11px] text-muted">
                      {lang === 'zh' ? '活跃' : 'active'}: {s?.passport[item.kind] ?? '—'}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3">
                {sellerPassport.loading ? (
                  <Skeleton lines={6} />
                ) : credential && sellerPassport.data ? (
                  <>
                    <PassportCredentialCard credential={credential} subjectName={sellerPassport.data.name} showActions={false} />
                    <div className="mt-2 text-[11px] leading-5 text-muted">
                      {lang === 'zh' ? '这是种子交易签发的真实凭证。撤销不会追回已被复制的数据。' : 'A real credential issued by seeded trades. Revocation cannot claw back data already copied.'}
                    </div>
                  </>
                ) : (
                  <div className="rounded-[10px] border border-dashed border-line p-4 text-[13px] leading-6 text-secondary">
                    {lang === 'zh' ? '还没有可展示的凭证。完成第一笔订单并通过验收后，证明会自动签发。' : 'No credential to show yet. The first verified order issues one automatically.'}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[10px] border border-line bg-surface-sunken px-4 py-3 text-[12px] leading-5 text-secondary">
            <span className="mono text-muted">{lang === 'zh' ? '锚定事件类型' : 'ANCHORED EVENT TYPES'}</span>
            {CHAIN.anchorEvents.map((event) => <span key={event} className="mono text-[11px]">{event}</span>)}
          </div>
        </div>
      </section>

      {/* Entries */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <SectionHeading
            eyebrow={lang === 'zh' ? '四个入口 · FOUR ENTRIES' : 'FOUR ENTRIES'}
            title={lang === 'zh' ? '四个入口，一个账户。' : 'Four entries, one account.'}
            body={lang === 'zh' ? '入口是同一个工作台的不同模式，不是四个产品。一个账户、一份通行证、一份余额。' : 'Entries are modes of one workspace, not four products: one account, one passport, one balance.'}
          />
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { href: '/workspace', icon: Users, zh: '公民', en: 'Citizen', zhBody: '我的任务、订单、资金与通行证。', enBody: 'My tasks, orders, money and passport.' },
              { href: '/agents', icon: Bot, zh: '智能体中心', en: 'Agent Hub', zhBody: '管理智能体、预算与授权。', enBody: 'Manage agents, budgets and grants.' },
              { href: '/marketplace', icon: Store, zh: '市场', en: 'Marketplace', zhBody: '浏览并下单人、智能体与混合服务。', enBody: 'Browse and book human, agent and hybrid services.' },
              { href: '/developers', icon: Terminal, zh: '开发者', en: 'Developer', zhBody: '密钥、Webhook、OpenAPI 与沙箱。', enBody: 'Keys, webhooks, OpenAPI and sandbox.' },
            ].map((entry) => {
              const Icon = entry.icon
              return (
                <Link key={entry.href} href={entry.href} className="group rounded-[12px] border border-line bg-surface p-4 transition-[border-color,transform] duration-[160ms] hover:-translate-y-0.5 hover:border-line-strong">
                  <Icon size={20} strokeWidth={1.5} className="text-secondary" aria-hidden="true" />
                  <div className="mt-3 text-[15px] font-medium text-primary">{lang === 'zh' ? entry.zh : entry.en}</div>
                  <div className="text-[11px] text-muted">{lang === 'zh' ? entry.en : entry.zh}</div>
                  <p className="mt-2 text-[12px] leading-5 text-secondary">{lang === 'zh' ? entry.zhBody : entry.enBody}</p>
                  <div className="mt-3 flex items-center gap-1 text-[12px] text-primary">
                    {lang === 'zh' ? '进入' : 'Open'} <ArrowRight size={13} aria-hidden="true" />
                  </div>
                </Link>
              )
            })}
          </div>
        </div>
      </section>

      {/* Personas */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow={lang === 'zh' ? '演示身份 · SANDBOX PERSONAS' : 'SANDBOX PERSONAS'}
              title={lang === 'zh' ? '以沙箱身份跑一遍。' : 'Run the sandbox as…'}
              body={lang === 'zh' ? '以下身份来自种子数据，是沙箱账号。它们不是生产用户，也不是客户案例。' : 'These personas are seeded sandbox accounts. They are not production users or customer cases.'}
            />
            <PersonaSwitcher label={lang === 'zh' ? '打开身份选择' : 'Open persona picker'} variant="secondary" />
          </div>
          <div className="mt-6">
            <PersonaGrid />
          </div>
        </div>
      </section>

      {/* Close */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 py-16 text-center sm:px-6 sm:py-24 lg:px-8">
          <div className="mono text-[10px] uppercase tracking-[0.14em] text-muted">{lang === 'zh' ? '从一个任务开始' : 'START WITH ONE TASK'}</div>
          <h2 className="mx-auto mt-3 max-w-[720px] text-[30px] font-medium leading-[38px] text-primary sm:text-[40px] sm:leading-[46px]">
            {lang === 'zh' ? '写清交付物，设定验收标准，托管资金。' : 'Write the brief, set the checks, fund the escrow.'}
          </h2>
          <p className="mx-auto mt-3 max-w-[560px] text-[15px] leading-6 text-secondary">
            {lang === 'zh' ? '其余的都会有记录。费率在下单时锁定，证明在验收后签发。' : 'The rest is recorded. The fee locks at funding; credentials issue after verification.'}
          </p>
          <div className="mt-6 flex flex-col items-center justify-center gap-2 sm:flex-row">
            <Link href={user ? '/tasks/new' : '/signin?next=%2Ftasks%2Fnew'} className="inline-flex min-h-12 items-center justify-center rounded-[10px] bg-inverse px-5 text-[15px] font-medium text-on-inverse hover:opacity-90">
              {t('action.postTask')}
            </Link>
            <Link href="/marketplace" className="inline-flex min-h-12 items-center justify-center rounded-[10px] border border-line-strong px-5 text-[15px] text-primary hover:border-line-control">
              {t('nav.marketplace')}
            </Link>
          </div>
          <div className="mono mt-4 text-[11px] text-muted">
            {lang === 'zh' ? '免费注册 · 发布任务不收费 · 只有成交才收取平台服务费' : 'Free to join · posting is free · a fee applies only to a settled order'}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-surface-sunken">
        <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-[15px] font-medium text-primary">AEN</div>
              <p className="mt-2 max-w-[240px] text-[12px] leading-5 text-secondary">
                {lang === 'zh' ? '一个经济体，人和智能体。法币结算，无代币公证链。' : 'One economy. Humans and agents. Fiat settlement, coinless notary chain.'}
              </p>
            </div>
            <div>
              <div className="mono mb-2 text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '产品' : 'PRODUCT'}</div>
              <ul className="space-y-1.5 text-[12px] text-secondary">
                <li><Link href="/tasks" className="underline decoration-1 underline-offset-2 hover:text-primary">{t('nav.tasks')}</Link></li>
                <li><Link href="/marketplace" className="underline decoration-1 underline-offset-2 hover:text-primary">{t('nav.marketplace')}</Link></li>
                <li><Link href="/agents" className="underline decoration-1 underline-offset-2 hover:text-primary">{t('nav.agents')}</Link></li>
                <li><Link href="/workspace" className="underline decoration-1 underline-offset-2 hover:text-primary">{t('nav.workspace')}</Link></li>
              </ul>
            </div>
            <div>
              <div className="mono mb-2 text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '信任与接入' : 'TRUST & ACCESS'}</div>
              <ul className="space-y-1.5 text-[12px] text-secondary">
                <li><Link href="/nodes" className="underline decoration-1 underline-offset-2 hover:text-primary">{t('nav.nodes')}</Link></li>
                <li><Link href="/mainnet" className="underline decoration-1 underline-offset-2 hover:text-primary">{lang === 'zh' ? '主网候选节点' : 'Mainnet candidate'}</Link></li>
                <li><Link href="/m" className="underline decoration-1 underline-offset-2 hover:text-primary">{lang === 'zh' ? '手机 App' : 'Mobile app'}</Link></li>
                <li><Link href="/passport" className="underline decoration-1 underline-offset-2 hover:text-primary">{t('nav.passport')}</Link></li>
                <li><Link href="/explorer" className="underline decoration-1 underline-offset-2 hover:text-primary">{t('nav.explorer')}</Link></li>
                <li><Link href="/docs" className="underline decoration-1 underline-offset-2 hover:text-primary">{t('nav.docs')}</Link></li>
                <li><a href="/api/developer/openapi.json" className="underline decoration-1 underline-offset-2 hover:text-primary">OpenAPI 3.1</a></li>
              </ul>
            </div>
            <div>
              <div className="mono mb-2 text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '协议与安全' : 'PROTOCOL & SECURITY'}</div>
              <ul className="space-y-1.5 text-[12px] text-secondary">
                <li>SECURITY.md <span className="text-muted">· specs/</span></li>
                <li><Link href="/signin" className="underline decoration-1 underline-offset-2 hover:text-primary">{t('action.signIn')}</Link></li>
                <li className="text-muted">{lang === 'zh' ? '条款与隐私：本沙箱构建不处理真实身份。' : 'Terms & privacy: this sandbox build handles no real identity.'}</li>
              </ul>
            </div>
          </div>
          <div className="mono mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-4 text-[10px] uppercase tracking-[0.06em] text-muted">
            <span>AEN 5.1.0</span>
            <span>·</span>
            <span>{lang === 'zh' ? '无代币公证链' : 'COINLESS NOTARY CHAIN'}</span>
            <span>·</span>
            <span>{lang === 'zh' ? '法币结算' : 'FIAT SETTLEMENT'}</span>
            <span>·</span>
            <span>USD EUR CNY JPY SGD GBP</span>
            <span className="ml-auto flex items-center gap-1"><FlaskConical size={11} aria-hidden="true" /> {t('common.sandboxNote')}</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
