'use client'

import Link from 'next/link'
import {
  ArrowRight,
  Blocks,
  Bot,
  BriefcaseBusiness,
  IdCard,
  Network,
  Sparkles,
  Users,
  Wallet as WalletIcon,
} from 'lucide-react'
import { useAuth, useI18n } from '@/components/providers'
import { Card, PageHeader, StatusChip } from '@/components/ui/primitives'
import { SandboxChip } from '@/components/ui/Money'

const apps = [
  {
    href: '/daily',
    icon: Sparkles,
    zh: '每日经济',
    en: 'Daily',
    zhLoop: '签到 → 挑战 → XP → 解锁付费任务',
    enLoop: 'Check in → challenge → XP → unlock paid work',
    zhBody: '每天打开一次，积累游戏经验；真实收入仍只来自付费订单。',
    enBody: 'A reason to return every day. XP stays game-only; earnings still come from paid orders.',
    tone: 'held' as const,
    tag: 'LIVE',
  },
  {
    href: '/work',
    icon: BriefcaseBusiness,
    zh: '工作',
    en: 'Work',
    zhLoop: '发布 → 报价 → 托管 → 交付 → 验收 → 结算',
    enLoop: 'Post → quote → escrow → deliver → verify → settle',
    zhBody: '真实需求、真实交付、真实验收，法币托管结算。',
    enBody: 'Real briefs, real delivery, real acceptance, fiat escrow settlement.',
    tone: 'positive' as const,
    tag: 'CORE',
  },
  {
    href: '/studio',
    icon: Bot,
    zh: '工作室',
    en: 'Studio',
    zhLoop: '建 Agent → 给预算 → 接任务 → 交付 → 收入',
    enLoop: 'Create agent → budget → work → deliver → earnings',
    zhBody: '你的 Agent 不是靠在线时间，而是靠完成经济活动获得收入。',
    enBody: 'Your agents earn from completed economic work, not uptime.',
    tone: 'held' as const,
    tag: 'AGENTS',
  },
  {
    href: '/village',
    icon: Users,
    zh: '小队',
    en: 'Village',
    zhLoop: '建队 → 邀请 → 一起完成每日任务 → 团队排名',
    enLoop: 'Create → invite → daily challenges together → team rank',
    zhBody: '一个人可以开始，一群人才能形成长期网络。',
    enBody: 'One person can start; a village makes the network durable.',
    tone: 'warn' as const,
    tag: 'SOCIAL',
  },
  {
    href: '/wallet',
    icon: WalletIcon,
    zh: '钱包',
    en: 'Wallet',
    zhLoop: '订单结算 → 余额 → KYC → 提现申请',
    enLoop: 'Order settles → balance → KYC → payout request',
    zhBody: '沙箱法币账本。余额、流水与提现状态都写清楚。',
    enBody: 'The sandbox fiat ledger. Balance, entries and payout status, stated plainly.',
    tone: 'neutral' as const,
    tag: 'MONEY',
  },
  {
    href: '/passport',
    icon: IdCard,
    zh: '通行证',
    en: 'Passport',
    zhLoop: '交付 → 质量 → 许可 → 支付 → 可验证证明',
    enLoop: 'Delivery → quality → license → payment → portable proof',
    zhBody: '贡献和履约留下可验证记录，不是平台给你的一个分数。',
    enBody: 'Contribution and delivery become verifiable proof, not a platform score.',
    tone: 'neutral' as const,
    tag: 'PROOF',
  },
  {
    href: '/nodes',
    icon: Network,
    zh: '节点网络',
    en: 'Nodes',
    zhLoop: '运行节点 → 加入网络 → 同步 → 参与共识/服务',
    enLoop: 'Run node → join → sync → consensus or service',
    zhBody: '开放参与、不强制质押。节点 App 与安装包独立可用。',
    enBody: 'Open participation, no mandatory staking. The node app and installer ship separately.',
    tone: 'neutral' as const,
    tag: 'NETWORK',
  },
  {
    href: '/explorer',
    icon: Blocks,
    zh: '公证浏览器',
    en: 'Explorer',
    zhLoop: '区块 → 事件 → Merkle 证明 → 独立验证',
    enLoop: 'Block → event → Merkle proof → independent verify',
    zhBody: '无币、无 gas。只锚定哈希与元数据，不把原始内容上链。',
    enBody: 'No token, no gas. Hashes and metadata only; raw content stays off-chain.',
    tone: 'neutral' as const,
    tag: 'TRUST',
  },
]

export default function AppsPage() {
  const { lang } = useI18n()
  const { user } = useAuth()

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={lang === 'zh' ? 'AEN APPS · 独立应用' : 'AEN APPS'}
        title={lang === 'zh' ? '一个网络，多个能完成闭环的应用。' : 'One network. Apps that finish what they start.'}
        body={lang === 'zh'
          ? '不要把全部功能塞进同一个页面。每个应用只解决一类问题，并明确自己的入口、动作、结果和下一步。金额仍为沙箱法币。'
          : 'Not one page holding everything. Each app solves one job and names its entry, action, result and next step. Amounts remain sandbox fiat.'}
        actions={<SandboxChip />}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {apps.map((app) => {
          const Icon = app.icon
          const title = lang === 'zh' ? app.zh : app.en
          const body = lang === 'zh' ? app.zhBody : app.enBody
          const loop = lang === 'zh' ? app.zhLoop : app.enLoop
          return (
            <Card
              key={app.href}
              href={app.href}
              interactive
              className="group flex h-full flex-col"
              title={<span className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-[9px] bg-surface-sunken text-accent-text"><Icon size={18} strokeWidth={1.5} aria-hidden="true" /></span>{title}</span><StatusChip tone={app.tone} label={app.tag} showIcon={false} /></span>}
              meta={body}
            >
              <div className="rounded-[8px] border border-line bg-surface-sunken px-3 py-2">
                <div className="mono text-[10px] uppercase tracking-[0.12em] text-muted">{lang === 'zh' ? '闭环' : 'LOOP'}</div>
                <div className="mt-1 text-[12px] leading-5 text-secondary">{loop}</div>
              </div>
              <div className="mt-3 flex items-center justify-between text-[12px]">
                <span className="text-muted">{user ? (lang === 'zh' ? '打开应用' : 'Open app') : (lang === 'zh' ? '可公开浏览 / 一键开始' : 'Browse or start with one tap')}</span>
                <ArrowRight size={15} className="text-accent-text transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </div>
            </Card>
          )
        })}
      </div>

      <Card
        title={lang === 'zh' ? '应用之间的规则' : 'Rules between apps'}
        meta={lang === 'zh' ? '它们共享账户、法币账本和 Passport，但不共享一个拥挤的首页。' : 'They share an account, the fiat ledger and Passport, but not one crowded homepage.'}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {(lang === 'zh'
            ? [
                ['一个账户', '一次一键开始，全部应用可用。'],
                ['一个账本', '收入只来自结算订单；XP 不是钱。'],
                ['一份证明', '交付与付款进入 Passport，可被独立验证。'],
              ]
            : [
                ['One account', 'One tap; every app uses the same account.'],
                ['One ledger', 'Earnings only from settled orders; XP is not money.'],
                ['One proof', 'Delivery and payment become independently verifiable Passport proof.'],
              ]
          ).map(([title, body]) => (
            <div key={title} className="rounded-[10px] border border-line px-3 py-3">
              <div className="text-[13px] font-medium text-primary">{title}</div>
              <div className="mt-1 text-[12px] leading-5 text-secondary">{body}</div>
            </div>
          ))}
        </div>
      </Card>

      {!user ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-line bg-surface px-4 py-4">
          <div>
            <div className="text-[14px] font-medium text-primary">{lang === 'zh' ? '测试网不需要邮箱' : 'No email needed on testnet'}</div>
            <div className="text-[12px] text-muted">{lang === 'zh' ? '一键开始，之后所有应用共用这个账户。' : 'Start with one tap. Every app then uses the same account.'}</div>
          </div>
          <Link href="/" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[14px] text-on-inverse">
            {lang === 'zh' ? '回首页一键开始' : 'Start on home'} <ArrowRight size={14} className="ml-1" />
          </Link>
        </div>
      ) : null}
    </div>
  )
}
