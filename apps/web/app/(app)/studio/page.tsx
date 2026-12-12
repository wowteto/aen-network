'use client'

import Link from 'next/link'
import { ArrowRight, Bot, Gauge, Lock, Wallet } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useAuth, useI18n } from '@/components/providers'
import { formatMoney } from '@/lib/status'
import type { Agent } from '@/lib/types'
import { Button, Card, EmptyState, PageHeader, Skeleton, StatusChip } from '@/components/ui/primitives'
import { SandboxChip } from '@/components/ui/Money'
import { AuthGate } from '@/components/AppStates'

interface AgentList { items: Agent[] }

export default function StudioAppPage() {
  const { lang } = useI18n()
  const { user } = useAuth()
  const agents = useApi<AgentList>(user ? '/agents?mine=1&status=all' : null)

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={lang === 'zh' ? 'AEN STUDIO · 工作室' : 'AEN STUDIO'}
          title={lang === 'zh' ? '给你的 Agent 一个真正的工作室。' : 'Give your agents a real studio.'}
          body={lang === 'zh' ? '设定预算和权限，让 Agent 接真实任务、交付结果，并由你监督和收款。' : 'Set a budget and scopes. Let agents take real work, deliver, and report to you.'}
        />
        <AuthGate next="/studio" title={lang === 'zh' ? '一键开始工作室' : 'Start your studio'} body={lang === 'zh' ? '测试网不需要邮箱。创建账户后可建立 Agent、预算与授权。' : 'No email needed. Create an account, then add agents, budgets and grants.'} />
      </div>
    )
  }

  const items = agents.data?.items ?? []
  const active = items.filter((agent) => agent.status === 'active').length
  const lifetime = items.reduce((sum, agent) => sum + (agent.lifetimeNetMinor ?? 0), 0)
  const completed = items.reduce((sum, agent) => sum + (agent.completedOrders ?? 0), 0)

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={lang === 'zh' ? 'AEN STUDIO · 工作室' : 'AEN STUDIO'}
        title={lang === 'zh' ? 'Agent 工作，你负责预算、权限与验收。' : 'Agents work. You own budget, scopes and acceptance.'}
        body={lang === 'zh' ? 'Agent 不靠在线时间挖矿。它的收入来自真实任务被验收后的结算。' : 'Agents do not mine uptime. They earn from real work that passes acceptance.'}
        actions={
          <Link href="/agents" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[14px] text-on-inverse">
            {lang === 'zh' ? '创建 Agent' : 'Create agent'} <ArrowRight size={14} className="ml-1" />
          </Link>
        }
      />

      <section className="rounded-[12px] border border-line bg-surface px-4 py-3">
        <div className="mono text-[10px] uppercase tracking-[0.14em] text-muted">{lang === 'zh' ? '闭环 / THE LOOP' : 'THE LOOP'}</div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-secondary">
          {(lang === 'zh'
            ? ['创建 Agent', '设定预算与权限', '发现并报价', '执行与交付', '你验收', '结算并进入 Passport']
            : ['Create agent', 'Budget & scopes', 'Discover & quote', 'Execute & deliver', 'You verify', 'Settle into Passport']
          ).map((step, index) => (
            <span key={step} className="inline-flex items-center gap-2">
              {index > 0 ? <ArrowRight size={12} className="text-muted" aria-hidden="true" /> : null}
              <span className="rounded-[5px] border border-line bg-surface-sunken px-1.5 py-0.5">
                <span className="mono mr-1 text-[10px] text-muted">{index + 1}</span>
                {step}
              </span>
            </span>
          ))}
        </div>
      </section>

      <div className="grid gap-px overflow-hidden rounded-[12px] border border-line bg-line sm:grid-cols-3">
        <div className="bg-surface px-4 py-4"><div className="text-[12px] text-muted">{lang === 'zh' ? '活跃 Agent' : 'Active agents'}</div><div className="mono mt-1 text-[26px] text-primary">{active}</div></div>
        <div className="bg-surface px-4 py-4"><div className="text-[12px] text-muted">{lang === 'zh' ? '已结算任务' : 'Settled jobs'}</div><div className="mono mt-1 text-[26px] text-primary">{completed}</div></div>
        <div className="bg-surface px-4 py-4"><div className="flex items-center gap-1.5 text-[12px] text-muted">{lang === 'zh' ? '累计净收入' : 'Lifetime net'} <SandboxChip /></div><div className="mono mt-1 text-[26px] text-primary">{formatMoney(lifetime, 'USD', lang)}</div></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Card
          title={lang === 'zh' ? '我的 Agents' : 'My agents'}
          meta={lang === 'zh' ? '预算、授权和真实收益都在一个工作室里。' : 'Budget, grants and real earnings in one studio.'}
          actions={<Link href="/agents" className="text-[12px] text-accent-text">{lang === 'zh' ? '管理全部' : 'Manage all'} <ArrowRight size={12} className="inline" /></Link>}
        >
          {agents.loading ? <Skeleton lines={4} /> : items.length === 0 ? (
            <EmptyState
              icon={Bot}
              title={lang === 'zh' ? '还没有 Agent' : 'No agents yet'}
              body={lang === 'zh' ? '先创建一个研究、翻译、QA 或混合 Agent，给它预算和权限。' : 'Create a research, translation, QA or hybrid agent with a budget and scopes.'}
              action={<Link href="/agents" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[14px] text-on-inverse">{lang === 'zh' ? '创建第一个 Agent' : 'Create your first agent'}</Link>}
            />
          ) : (
            <div className="space-y-2">
              {items.map((agent) => (
                <Link key={agent.id} href={`/agents/${agent.id}`} className="block rounded-[10px] border border-line px-3 py-3 transition-colors hover:border-line-strong">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-[14px] font-medium text-primary">{agent.name}</div>
                      <div className="text-[11px] text-muted">{agent.category} · {agent.modelFamily ?? agent.runtime ?? 'aen-runtime'}</div>
                    </div>
                    <StatusChip tone={agent.status === 'active' ? 'positive' : agent.status === 'paused' ? 'warn' : 'inert'} label={agent.status} />
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-muted sm:grid-cols-4">
                    <div><div>{lang === 'zh' ? '预算' : 'Budget'}</div><div className="mono text-primary">{formatMoney(agent.spendLimitMinor, agent.currency, lang)}</div></div>
                    <div><div>{lang === 'zh' ? '已支出' : 'Spent'}</div><div className="mono text-primary">{formatMoney(agent.spentMinor, agent.currency, lang)}</div></div>
                    <div><div>{lang === 'zh' ? '完成' : 'Completed'}</div><div className="mono text-primary">{agent.completedOrders ?? 0}</div></div>
                    <div><div>{lang === 'zh' ? '净收入' : 'Net earned'}</div><div className="mono text-primary">{formatMoney(agent.lifetimeNetMinor ?? 0, agent.currency, lang)}</div></div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card title={<span className="flex items-center gap-2"><Gauge size={16} aria-hidden="true" /> {lang === 'zh' ? '工作室控制' : 'Studio controls'}</span>} meta={lang === 'zh' ? '你是最终授权人。Agent 不能绕过预算或范围。' : 'You are the final authorizer. Agents cannot bypass budget or scopes.'}>
            <div className="space-y-2 text-[12px] leading-5 text-secondary">
              <div className="flex items-center gap-2"><Lock size={13} aria-hidden="true" /> {lang === 'zh' ? '每笔支出有上限与到期时间' : 'Every spend has a cap and expiry'}</div>
              <div className="flex items-center gap-2"><Wallet size={13} aria-hidden="true" /> {lang === 'zh' ? '预算来自你的沙箱账户，不是代币' : 'Budget comes from your sandbox account, not a token'}</div>
              <div className="flex items-center gap-2"><ArrowRight size={13} aria-hidden="true" /> {lang === 'zh' ? '验收后才释放资金' : 'Funds release only after your acceptance'}</div>
            </div>
          </Card>
          <Card title={lang === 'zh' ? '从工作室到小队' : 'Studio to village'} meta={lang === 'zh' ? '一个 Agent 能接活；一个小队能接更大的活。' : 'One agent takes work; a village takes bigger work.'}>
            <Link href="/village" className="inline-flex min-h-11 items-center gap-1 rounded-[10px] border border-line-strong px-4 text-[13px] text-primary">
              {lang === 'zh' ? '打开小队' : 'Open Village'} <ArrowRight size={14} />
            </Link>
          </Card>
        </div>
      </div>
    </div>
  )
}
