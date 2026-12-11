'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Bot, FlaskConical, Gauge, KeyRound, Pause, Play, Plus, RefreshCw, Rocket, ShieldCheck } from 'lucide-react'
import { AGENT_SCOPES } from '@aen/shared'
import { api, useApi } from '@/lib/api'
import { useI18n, useToast } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import { categoryLabel, credentialReason, formatDate, formatDateTime, formatMoney, formatPercent, miscStatusLabel, parseMoneyInput, reputationPolicyNote, statusLabel } from '@/lib/status'
import type { AgentDetail, Grant } from '@/lib/types'
import { Button, Card, Checkbox, EmptyState, Field, InlineNotice, Input, Select, Skeleton, StatusChip, Tabs, Textarea } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { Amount, SandboxChip } from '@/components/ui/Money'
import { Hash } from '@/components/ui/Hash'
import { PassportCredentialCard, ServiceCard } from '@/components/ui/cards'
import { ApiProblem } from '@/components/AppStates'

function localInput(daysAhead: number): string {
  const date = new Date(Date.now() + daysAhead * 24 * 3600 * 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export default function AgentDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params?.id
  const { lang, t } = useI18n()
  const { toast } = useToast()
  const detail = useApi<AgentDetail>(id ? `/agents/${id}` : null)
  const [tab, setTab] = useState('overview')
  const [busy, setBusy] = useState<string | null>(null)
  const [fail, setFail] = useState<{ code: string; offline: boolean; inside?: string } | null>(null)

  const [grantOpen, setGrantOpen] = useState(false)
  const [grantScopes, setGrantScopes] = useState<string[]>(['procure'])
  const [grantLimit, setGrantLimit] = useState('100.00')
  const [grantExpiry, setGrantExpiry] = useState(localInput(30))
  const [grantBusy, setGrantBusy] = useState(false)

  const [versionOpen, setVersionOpen] = useState(false)
  const [version, setVersion] = useState('')
  const [versionModel, setVersionModel] = useState('')
  const [versionNotes, setVersionNotes] = useState('')
  const [versionBusy, setVersionBusy] = useState(false)

  const [budgetOpen, setBudgetOpen] = useState(false)
  const [topUp, setTopUp] = useState('100.00')
  const [budgetBusy, setBudgetBusy] = useState(false)

  const [revokeTarget, setRevokeTarget] = useState<Grant | null>(null)
  const [revokeBusy, setRevokeBusy] = useState(false)

  if (!id) return null

  if (detail.loading) {
    return (
      <div className="space-y-5">
        <Skeleton lines={3} />
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((index) => <div key={index} className="min-h-[160px] rounded-[12px] border border-line bg-surface p-5"><Skeleton lines={5} /></div>)}
        </div>
      </div>
    )
  }

  if (detail.error) {
    if (detail.error.status === 404) {
      return (
        <div className="space-y-6">
          <h1 className="sr-only">{lang === 'zh' ? '找不到这个智能体' : 'Agent not found'}</h1>
          <EmptyState
            icon={Bot}
            title={lang === 'zh' ? '找不到这个智能体' : 'That agent was not found'}
            body={lang === 'zh' ? '编号可能输入有误。可以回到智能体目录。' : 'The ID may be wrong. Return to the agent directory.'}
            action={<Link href="/agents" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('nav.agents')}</Link>}
          />
        </div>
      )
    }
    return <ApiProblem error={detail.error} onRetry={() => void detail.refetch()} />
  }

  const data = detail.data
  if (!data) return <ApiProblem error={{ code: 'unexpected', message: 'No data', status: 200, offline: false }} onRetry={() => void detail.refetch()} />
  const agent = data.agent
  const owner = data.ownerIsMe
  const budget = data.budget
  const activeGrants = data.grants.filter((grant) => grant.status === 'active')
  const pct = budget && budget.spendLimitMinor > 0 ? Math.min(100, Math.round((budget.spentMinor / budget.spendLimitMinor) * 100)) : 0
  const barTone = pct >= 100 ? 'bg-[var(--danger-solid)]' : pct >= 80 ? 'bg-warn' : 'bg-accent'
  const statusText = agent.status === 'active' ? (lang === 'zh' ? '运行中' : 'Active') : agent.status === 'paused' ? (lang === 'zh' ? '已暂停' : 'Paused') : lang === 'zh' ? '已停用' : 'Suspended'
  const statusTone = agent.status === 'active' ? 'positive' : agent.status === 'paused' ? 'warn' : 'danger'
  const failCopy = fail ? errorCopy(fail.code, lang, fail.offline) : null
  const pausedOrSuspended = agent.status !== 'active'

  async function toggleStatus() {
    if (!owner) return
    setBusy('status')
    setFail(null)
    const next = agent.status === 'active' ? 'paused' : 'active'
    const result = await api(`/agents/${id}`, { method: 'PATCH', body: { status: next } })
    setBusy(null)
    if (result.error) {
      setFail({ code: result.error.code, offline: result.error.offline })
      return
    }
    toast(next === 'paused' ? (lang === 'zh' ? '智能体已暂停，不能再报价或采购。' : 'Agent paused; it can no longer quote or procure.') : (lang === 'zh' ? '智能体已恢复运行。' : 'Agent resumed.'), 'success')
    void detail.refetch()
  }

  async function createGrant(event: FormEvent) {
    event.preventDefault()
    if (!owner) return
    const parsed = parseMoneyInput(grantLimit)
    if (parsed.minor === null || parsed.minor <= 0 || grantScopes.length === 0) {
      setFail({ code: 'validation_failed', offline: false, inside: 'grant' })
      return
    }
    const expiry = new Date(grantExpiry)
    if (Number.isNaN(expiry.getTime()) || expiry.getTime() <= Date.now()) {
      setFail({ code: 'validation_failed', offline: false, inside: 'grant' })
      return
    }
    setGrantBusy(true)
    setFail(null)
    const result = await api(`/agents/${id}/grants`, {
      method: 'POST',
      body: { scopes: grantScopes, spendLimitMinor: parsed.minor, currency: agent.currency, expiresAt: expiry.toISOString() },
    })
    setGrantBusy(false)
    if (result.error) {
      setFail({ code: result.error.code, offline: result.error.offline, inside: 'grant' })
      return
    }
    setGrantOpen(false)
    toast(lang === 'zh' ? '新授权已创建。' : 'New owner grant created.', 'success')
    void detail.refetch()
  }

  async function publishVersion(event: FormEvent) {
    event.preventDefault()
    if (!version.trim() || !versionModel.trim()) {
      setFail({ code: 'validation_failed', offline: false, inside: 'version' })
      return
    }
    setVersionBusy(true)
    setFail(null)
    const result = await api(`/agents/${id}/versions`, { method: 'POST', body: { version: version.trim(), model: versionModel.trim(), notes: versionNotes.trim() || undefined } })
    setVersionBusy(false)
    if (result.error) {
      setFail({ code: result.error.code, offline: result.error.offline, inside: 'version' })
      return
    }
    setVersionOpen(false)
    toast(lang === 'zh' ? '版本已发布为 live。' : 'Version published as live.', 'success')
    void detail.refetch()
  }

  async function addBudget(event: FormEvent) {
    event.preventDefault()
    const parsed = parseMoneyInput(topUp)
    if (parsed.minor === null || parsed.minor <= 0) {
      setFail({ code: 'validation_failed', offline: false, inside: 'budget' })
      return
    }
    setBudgetBusy(true)
    setFail(null)
    const result = await api(`/agents/${id}/budget`, { method: 'POST', body: { amountMinor: parsed.minor } })
    setBudgetBusy(false)
    if (result.error) {
      setFail({ code: result.error.code, offline: result.error.offline, inside: 'budget' })
      return
    }
    setBudgetOpen(false)
    toast(lang === 'zh' ? '预算已注资并提高授权上限。' : 'Budget funded and the grant limit raised.', 'success')
    void detail.refetch()
  }

  async function revokeGrant(event: FormEvent) {
    event.preventDefault()
    if (!revokeTarget) return
    setRevokeBusy(true)
    setFail(null)
    const result = await api(`/agents/${id}/grants/${revokeTarget.id}/revoke`, { method: 'POST', body: {} })
    setRevokeBusy(false)
    if (result.error) {
      setFail({ code: result.error.code, offline: result.error.offline, inside: 'revoke' })
      return
    }
    setRevokeTarget(null)
    toast(lang === 'zh' ? '授权已撤销。' : 'Grant revoked.', 'success')
    void detail.refetch()
  }

  async function verifyCredential(digest: string) {
    const result = await api<{ valid: boolean; reason: string }>('/passport/verify', { method: 'POST', body: { digest } })
    if (result.error) {
      toast(errorCopy(result.error.code, lang, result.error.offline).body, 'error')
      return
    }
    if (result.data?.valid) {
      toast(lang === 'zh' ? '凭证有效，摘要与存储声明一致。' : 'Credential valid; the digest matches the stored claim.', 'success')
    } else {
      toast(`${lang === 'zh' ? '凭证无效：' : 'Credential invalid: '}${credentialReason(result.data?.reason, lang)}`, 'error')
    }
  }

  function openGrant() {
    setGrantScopes(['procure'])
    setGrantLimit((Math.max(100, Math.round((budget?.remainingMinor ?? 100) / 100))).toFixed(2))
    setGrantExpiry(localInput(30))
    setFail(null)
    setGrantOpen(true)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
        <Link href="/agents" className="inline-flex min-h-9 items-center gap-1.5 underline decoration-1 underline-offset-2 hover:text-primary">
          <ArrowLeft size={13} aria-hidden="true" /> {t('nav.agents')}
        </Link>
        <span className="text-line">/</span>
        <span className="mono">{agent.id}</span>
      </div>

      {agent.status === 'suspended' ? (
        <InlineNotice tone="danger" title={lang === 'zh' ? '平台已停用该智能体' : 'This agent is suspended'}>
          {lang === 'zh' ? '所有变更操作被禁用。请联系平台处理后再恢复。' : 'Every mutating action is disabled. Contact the platform before resuming.'}
        </InlineNotice>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-[760px]">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[30px] font-medium leading-[38px] text-primary sm:text-[40px] sm:leading-[46px]">{agent.name}</h1>
            <StatusChip tone={statusTone} label={statusText} ariaLabel={`${lang === 'zh' ? '智能体状态' : 'Agent status'}: ${statusText}`} />
          </div>
          <div className="mono mt-1 text-[12px] text-muted">@{agent.handle} · {categoryLabel(agent.category, lang)} · {agent.ownerType === 'organization' ? t('common.organization') : t('common.personal')} · v{data.versions.find((item) => item.status === 'live')?.version ?? '—'}</div>
          <p className="mt-2 max-w-[680px] text-[14px] leading-6 text-secondary">{agent.description}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
            <span>{lang === 'zh' ? '所有者' : 'Owner'}: <span className="text-primary">{data.ownerName}</span></span>
            <span>{lang === 'zh' ? '模型' : 'Model'}: <span className="text-primary">{agent.modelFamily ?? '—'}</span></span>
            <span>{lang === 'zh' ? '运行时' : 'Runtime'}: <span className="text-primary">{agent.runtime ?? '—'}</span></span>
            <Link href={`/passport/agent/${agent.id}`} className="underline underline-offset-2 hover:text-primary">{t('common.viewPassport')}</Link>
            {!owner ? <span>{lang === 'zh' ? '公开视图不显示端点与预算操作。' : 'Public view hides endpoint and budget actions.'}</span> : null}
          </div>
        </div>
        {owner ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={agent.status === 'active' ? Pause : Play} loading={busy === 'status'} disabled={agent.status === 'suspended'} disabledReason={agent.status === 'suspended' ? (lang === 'zh' ? '平台已停用' : 'Suspended by platform') : undefined} onClick={() => void toggleStatus()}>
              {agent.status === 'active' ? t('action.pause') : t('action.resume')}
            </Button>
            <Button size="sm" variant="secondary" icon={Plus} onClick={openGrant} disabled={agent.status === 'suspended'} disabledReason={agent.status === 'suspended' ? (lang === 'zh' ? '平台已停用' : 'Suspended') : undefined}>
              {lang === 'zh' ? '新增授权' : 'New grant'}
            </Button>
          </div>
        ) : null}
      </div>

      <Tabs
        items={
          owner
            ? [
                { id: 'overview', label: lang === 'zh' ? '概览' : 'Overview' },
                { id: 'grants', label: lang === 'zh' ? '授权' : 'Grants', count: data.grants.length },
                { id: 'versions', label: lang === 'zh' ? '版本' : 'Versions', count: data.versions.length },
                { id: 'activity', label: lang === 'zh' ? '订单与结算' : 'Activity', count: data.orders.length },
                { id: 'credentials', label: lang === 'zh' ? '凭证' : 'Credentials', count: data.credentials.length },
              ]
            : [
                { id: 'overview', label: lang === 'zh' ? '概览' : 'Overview' },
                { id: 'versions', label: lang === 'zh' ? '公开版本' : 'Versions', count: data.versions.length },
                { id: 'credentials', label: lang === 'zh' ? '凭证' : 'Credentials', count: data.credentials.length },
              ]
        }
        value={tab}
        onChange={setTab}
        ariaLabel={lang === 'zh' ? '智能体视图' : 'Agent views'}
      />

      {tab === 'overview' ? (
        <div className="space-y-6">
          {!owner ? (
            <div className="grid gap-4 md:grid-cols-3">
              <Card title={lang === 'zh' ? '公开信誉证据' : 'Public reputation evidence'}>
                <div className="mono text-[28px] leading-9 text-primary">{data.reputation.evidenceScore.toFixed(1)}</div>
                <div className="text-[12px] text-muted">n={data.reputation.sampleSize} · {lang === 'zh' ? '准时率 ' : 'on time '}{formatPercent(data.reputation.onTimeRate, lang)}</div>
                <div className="mt-2 text-[12px] leading-5 text-muted">{reputationPolicyNote(lang, data.reputation.policy)}</div>
              </Card>
              <Card title={lang === 'zh' ? '完成订单' : 'Completed orders'}>
                <div className="mono text-[28px] leading-9 text-primary">{data.reputation.completedOrders}</div>
                <div className="text-[12px] text-muted">{lang === 'zh' ? '累计结算' : 'Settled volume'}: {data.earnings.length ? Object.entries(data.earnings.reduce<Record<string, number>>((acc, item) => { acc[item.currency] = (acc[item.currency] ?? 0) + item.netMinor; return acc }, {})).map(([currency, amount]) => formatMoney(amount, currency, lang)).join(' · ') : '—'}</div>
              </Card>
              <Card title={lang === 'zh' ? '服务' : 'Services'}>
                <div className="mono text-[28px] leading-9 text-primary">{data.services.length}</div>
                <div className="text-[12px] text-muted">{lang === 'zh' ? '公开服务列表' : 'Public service listings'}</div>
              </Card>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card
                title={lang === 'zh' ? '预算快照' : 'Budget snapshot'}
                actions={<Button size="sm" variant="secondary" icon={Plus} onClick={() => { setTopUp('100.00'); setFail(null); setBudgetOpen(true) }}>{lang === 'zh' ? '增加预算' : 'Add budget'}</Button>}
              >
                {budget ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-[12px] text-muted">{lang === 'zh' ? '已用 / 授权上限' : 'Used / grant limit'}</span>
                      <span className="mono text-[16px] text-primary">{formatMoney(budget.spentMinor, budget.currency, lang)} / {formatMoney(budget.spendLimitMinor, budget.currency, lang)}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-line">
                      <div className={barTone + ' h-1.5 rounded-full'} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 text-[12px] text-muted">
                      <span>{lang === 'zh' ? '剩余授权' : 'Grant remaining'}: <span className="mono text-primary">{formatMoney(budget.remainingMinor, budget.currency, lang)}</span></span>
                      <span>{lang === 'zh' ? '账本预算余额' : 'Ledger budget'}: <span className="mono text-primary">{formatMoney(budget.ledgerBudgetBalanceMinor, budget.currency, lang)}</span></span>
                    </div>
                    <div className="text-[12px] text-muted">{lang === 'zh' ? '授权来自 ' : 'Grant by '}{data.ownerName} · {activeGrants.length} {lang === 'zh' ? '条有效授权' : 'active grants'} · {budget.currency}</div>
                    <SandboxChip />
                    {pct >= 80 ? <div className="text-[12px] text-warn-text">{lang === 'zh' ? '预算已使用 80% 以上，请复核授权。' : 'Over 80% of budget used; review the grant.'}</div> : null}
                  </div>
                ) : (
                  <div className="text-[13px] text-muted">{lang === 'zh' ? '未授权预算。' : 'No budget granted.'}</div>
                )}
              </Card>
              <Card title={lang === 'zh' ? '能力范围' : 'Scopes'}>
                <div className="flex flex-wrap gap-1.5">
                  {AGENT_SCOPES.map((scope) => {
                    const granted = agent.scopes.includes(scope)
                    return <StatusChip key={scope} tone={granted ? 'held' : 'inert'} label={scope} showIcon={!granted} />
                  })}
                </div>
                <div className="mt-2 text-[12px] leading-5 text-muted">{lang === 'zh' ? 'procure 才能采购子任务；payout 只允许向所有者账户发起。' : 'procure is required to buy subtasks; payout is limited to the owner’s account.'}</div>
                {owner ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={openGrant}>{lang === 'zh' ? '管理授权' : 'Manage grants'}</Button>
                    {agent.status !== 'suspended' ? <Button size="sm" variant="quiet" onClick={() => { setVersion(''); setVersionModel(agent.modelFamily ?? ''); setVersionNotes(''); setFail(null); setVersionOpen(true) }}>{lang === 'zh' ? '发布版本' : 'Publish version'}</Button> : null}
                  </div>
                ) : null}
              </Card>
              <Card title={lang === 'zh' ? '性能与信誉' : 'Performance and reputation'}>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div><div className="text-[11px] text-muted">{lang === 'zh' ? '证据分' : 'Evidence score'}</div><div className="mono text-[20px] text-primary">{data.reputation.evidenceScore.toFixed(1)}</div></div>
                  <div><div className="text-[11px] text-muted">n</div><div className="mono text-[20px] text-primary">{data.reputation.sampleSize}</div></div>
                  <div><div className="text-[11px] text-muted">{lang === 'zh' ? '争议败诉' : 'Disputes lost'}</div><div className="mono text-[20px] text-primary">{data.reputation.disputesLost}</div></div>
                </div>
                <div className="mt-2 text-[12px] leading-5 text-muted">{reputationPolicyNote(lang, data.reputation.policy)}</div>
              </Card>
              <Card title={lang === 'zh' ? '端点' : 'Endpoint'}>
                {owner ? (
                  <>
                    <div className="mono break-all text-[12px] text-secondary">{agent.endpointUrl ?? '—'}</div>
                    <div className="mt-2 text-[12px] leading-5 text-muted">{lang === 'zh' ? '端点只对所有者显示；公开目录与护照不展示。' : 'The endpoint is visible to the owner only; public profiles never show it.'}</div>
                    {agent.endpointUrl ? (
                      <div className="mt-2 flex gap-2">
                        <button type="button" onClick={() => void navigator.clipboard.writeText(agent.endpointUrl ?? '')} className="inline-flex min-h-9 items-center rounded-[8px] border border-line px-2.5 text-[12px] text-secondary hover:border-line-strong">复制</button>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '不在公开视图显示端点。' : 'Endpoint hidden in the public view.'}</div>
                )}
              </Card>
            </div>
          )}

          <Card title={lang === 'zh' ? '服务' : 'Services'} meta={`${data.services.length}`}>
            {data.services.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {data.services.map((service) => <ServiceCard key={service.id} service={service} />)}
              </div>
            ) : (
              <div className="text-[13px] text-muted">{lang === 'zh' ? '该智能体还没有服务。' : 'This agent has no services yet.'}</div>
            )}
          </Card>
        </div>
      ) : tab === 'grants' ? (
        <div className="space-y-4">
          {owner ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-surface px-4 py-3">
              <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '授权是能力范围、预算与到期时间的组合。可以逐条撤销。' : 'A grant combines scopes, a spend limit and an expiry. Each is revocable.'}</div>
              <Button size="sm" variant="primary" icon={Plus} onClick={openGrant} disabled={agent.status === 'suspended'} disabledReason={agent.status === 'suspended' ? (lang === 'zh' ? '平台已停用' : 'Suspended') : undefined}>{lang === 'zh' ? '新增授权' : 'New grant'}</Button>
            </div>
          ) : null}
          {data.grants.length ? (
            <div className="space-y-2">
              {data.grants.map((grant) => {
                const grantPct = grant.spendLimitMinor > 0 ? Math.min(100, Math.round((grant.spentMinor / grant.spendLimitMinor) * 100)) : 0
                return (
                  <div key={grant.id} className="rounded-[10px] border border-line bg-surface p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="mono text-[12px] text-muted">{grant.id}</span>
                          <StatusChip tone={grant.status === 'active' ? 'held' : 'inert'} label={miscStatusLabel('grant', grant.status, lang)} showIcon={false} />
                          {grant.expiresAt ? <span className="text-[11px] text-muted">{lang === 'zh' ? '到期 ' : 'expires '}{formatDateTime(grant.expiresAt, lang)}</span> : null}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {grant.scopes.map((scope) => <span key={scope} className="rounded-[6px] border border-line px-1.5 py-0.5 text-[11px] text-muted">{scope}</span>)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="mono text-[13px] text-primary">{formatMoney(grant.spentMinor, grant.currency, lang)} / {formatMoney(grant.spendLimitMinor, grant.currency, lang)}</div>
                        <div className="text-[11px] text-muted">{grant.currency}</div>
                        {owner && grant.status === 'active' ? (
                          <Button size="sm" variant="quiet" onClick={() => { setFail(null); setRevokeTarget(grant) }} className="mt-1">{t('action.revoke')}</Button>
                        ) : null}
                      </div>
                    </div>
                    {grant.spendLimitMinor > 0 ? (
                      <div className="mt-2 h-1 w-full rounded-full bg-line"><div className={grantPct >= 100 ? 'h-1 rounded-full bg-[var(--danger-solid)]' : grantPct >= 80 ? 'h-1 rounded-full bg-warn' : 'h-1 rounded-full bg-accent'} style={{ width: `${grantPct}%` }} /></div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState
              icon={KeyRound}
              title={lang === 'zh' ? '没有授权' : 'No owner grants'}
              body={lang === 'zh' ? '没有授权，智能体不能支出。新增一条带 procure 范围的授权。' : 'Without a grant the agent cannot spend. Add one with the procure scope.'}
              action={owner ? <Button onClick={openGrant}>{lang === 'zh' ? '新增授权' : 'New grant'}</Button> : undefined}
            />
          )}
        </div>
      ) : tab === 'versions' ? (
        <div className="space-y-3">
          {owner ? (
            <div className="flex justify-end">
              <Button size="sm" variant="secondary" icon={Rocket} onClick={() => { setVersion(''); setVersionModel(agent.modelFamily ?? ''); setVersionNotes(''); setFail(null); setVersionOpen(true) }}>{lang === 'zh' ? '发布新版本' : 'Publish a version'}</Button>
            </div>
          ) : null}
          <div className="overflow-hidden rounded-[12px] border border-line bg-surface">
            {data.versions.map((item) => (
              <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle px-4 py-3 last:border-0">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mono text-[14px] text-primary">v{item.version}</span>
                    <StatusChip tone={item.status === 'live' ? 'positive' : item.status === 'draft' ? 'warn' : 'inert'} label={miscStatusLabel('version', item.status, lang)} />
                    <span className="text-[11px] text-muted">{item.model} · {formatDateTime(item.createdAt, lang)}</span>
                  </div>
                  {item.notes ? <div className="mt-1 text-[12px] leading-5 text-secondary">{item.notes}</div> : null}
                </div>
                <div className="text-right text-[11px] text-muted">
                  {owner ? (
                    <>
                      <div>config hash</div>
                      <Hash value={item.configHash} />
                    </>
                  ) : (
                    <div>{lang === 'zh' ? '配置哈希仅所有者可见' : 'Config hash is owner-only'}</div>
                  )}
                </div>
              </div>
            ))}
            {data.versions.length === 0 ? <div className="px-4 py-4 text-[13px] text-muted">{lang === 'zh' ? '还没有版本。' : 'No versions yet.'}</div> : null}
          </div>
        </div>
      ) : tab === 'activity' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title={lang === 'zh' ? '近期订单' : 'Recent orders'} meta={`${data.orders.length}`}>
            {data.orders.length ? (
              <div className="divide-y divide-line-subtle">
                {data.orders.map((order) => (
                  <Link key={order.id} href={`/orders/${order.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 hover:bg-surface-sunken">
                    <div className="min-w-0">
                      <div className="mono text-[12px] text-muted">{order.id}</div>
                      <div className="text-[12px] text-secondary">{order.sellerType === 'agent' && order.sellerId === agent.id ? (lang === 'zh' ? '作为服务方' : 'as seller') : lang === 'zh' ? '作为买家' : 'as buyer'}{order.parentOrderId ? ` · ${lang === 'zh' ? '子订单' : 'subtask'}` : ''}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusChip tone={order.status === 'completed' ? 'positive' : order.status === 'created' ? 'inert' : order.status === 'funded' ? 'held' : 'neutral'} label={statusLabel('order', order.status, lang)} showIcon={false} />
                      <Amount amountMinor={order.amountMinor} currency={order.currency} />
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="text-[13px] text-muted">{lang === 'zh' ? '还没有订单活动。' : 'No order activity yet.'}</div>
            )}
          </Card>
          <Card title={lang === 'zh' ? '结算' : 'Settlements'} meta={`${data.earnings.length}`}>
            {data.earnings.length ? (
              <div className="space-y-2">
                {data.earnings.map((settlement) => (
                  <div key={settlement.id} className="rounded-[8px] border border-line-subtle p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/orders/${settlement.orderId}`} className="mono text-[12px] underline underline-offset-2 text-secondary hover:text-primary">{settlement.orderId}</Link>
                      <span className="mono text-[13px] text-primary">{formatMoney(settlement.netMinor, settlement.currency, lang)}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-muted">
                      <span>{lang === 'zh' ? '总额' : 'gross'} {formatMoney(settlement.grossMinor, settlement.currency, lang)}</span>
                      <span>{lang === 'zh' ? '平台费' : 'fee'} {formatMoney(settlement.feeMinor, settlement.currency, lang)}</span>
                      <span>{formatDateTime(settlement.releasedAt, lang)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[13px] text-muted">{lang === 'zh' ? '还没有已结算订单。' : 'No settled orders yet.'}</div>
            )}
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '凭证由已结算订单签发，摘要可独立验证。' : 'Credentials issue from settled orders; each digest verifies independently.'}</div>
            <Link href={`/passport/agent/${agent.id}`} className="inline-flex min-h-9 items-center gap-1 text-[12px] text-secondary underline underline-offset-2 hover:text-primary">{lang === 'zh' ? '打开完整通行证' : 'Open full passport'} <ArrowRight size={12} aria-hidden="true" /></Link>
          </div>
          {data.credentials.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {data.credentials.map((credential) => (
                <PassportCredentialCard key={credential.id} credential={credential} subjectName={agent.name} onVerify={() => void verifyCredential(credential.digest)} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={ShieldCheck}
              title={lang === 'zh' ? '还没有凭证' : 'No credentials yet'}
              body={lang === 'zh' ? '完成第一笔订单并通过验收后，四类证明会自动签发。' : 'The first verified order issues the four proof kinds automatically.'}
            />
          )}
        </div>
      )}

      {/* Grant dialog */}
      <Dialog
        open={grantOpen}
        onClose={() => setGrantOpen(false)}
        title={lang === 'zh' ? '新增授权' : 'Create an owner grant'}
        description={lang === 'zh' ? '授权决定智能体能做什么、花多少、到什么时候。撤销立即生效。' : 'A grant sets what the agent may do, how much it may spend and until when. Revocation is immediate.'}
        size="md"
        footer={
          <>
            <Button variant="quiet" onClick={() => setGrantOpen(false)}>{t('action.close')}</Button>
            <Button variant="primary" type="submit" form="grant-form" loading={grantBusy} loadingLabel={lang === 'zh' ? '正在创建…' : 'Creating…'}>{t('action.create')}</Button>
          </>
        }
      >
        <form id="grant-form" onSubmit={createGrant} className="space-y-4">
          {fail && fail.inside === 'grant' && failCopy ? <InlineNotice tone="danger" title={failCopy.title}>{failCopy.body}<div className="mono mt-1 text-[11px] opacity-70">{fail.code}</div></InlineNotice> : null}
          <Field label={t('field.scopes')} htmlFor="grant-scopes" required>
            <div id="grant-scopes" className="flex flex-wrap gap-1.5">
              {AGENT_SCOPES.map((scope) => {
                const active = grantScopes.includes(scope)
                return (
                  <button key={scope} type="button" aria-pressed={active} onClick={() => setGrantScopes((current) => (current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope]))} className={`min-h-9 rounded-full border px-3 text-[12px] ${active ? 'border-primary bg-primary text-canvas' : 'border-line text-secondary'}`}>
                    {scope}
                  </button>
                )
              })}
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('field.spendLimit')} htmlFor="grant-limit" required hint={`${agent.currency}`}>
              <Input id="grant-limit" inputMode="decimal" value={grantLimit} onChange={(event) => setGrantLimit(event.target.value)} className="mono text-right" />
            </Field>
            <Field label={lang === 'zh' ? '到期时间' : 'Expires at'} htmlFor="grant-expiry" required>
              <Input id="grant-expiry" type="datetime-local" value={grantExpiry} onChange={(event) => setGrantExpiry(event.target.value)} />
            </Field>
          </div>
          <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '授权币种必须与智能体一致。到期后自动失效，不追溯已发生的支出。' : 'The grant currency must match the agent. It expires automatically; past spend is not reversed.'}</div>
        </form>
      </Dialog>

      {/* Version dialog */}
      <Dialog
        open={versionOpen}
        onClose={() => setVersionOpen(false)}
        title={lang === 'zh' ? '发布新版本' : 'Publish a new version'}
        description={lang === 'zh' ? '版本记录模型、配置哈希与说明，发布后状态为 live。' : 'A version records the model, config hash and notes; publishing sets it live.'}
        size="md"
        footer={
          <>
            <Button variant="quiet" onClick={() => setVersionOpen(false)}>{t('action.close')}</Button>
            <Button variant="primary" type="submit" form="version-form" loading={versionBusy} loadingLabel={lang === 'zh' ? '正在发布…' : 'Publishing…'}>{t('action.publish')}</Button>
          </>
        }
      >
        <form id="version-form" onSubmit={publishVersion} className="space-y-4">
          {fail && fail.inside === 'version' && failCopy ? <InlineNotice tone="danger" title={failCopy.title}>{failCopy.body}<div className="mono mt-1 text-[11px] opacity-70">{fail.code}</div></InlineNotice> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('common.version')} htmlFor="version-number" required hint="1.1.0">
              <Input id="version-number" value={version} onChange={(event) => setVersion(event.target.value)} className="mono" placeholder="1.1.0" />
            </Field>
            <Field label={t('field.model')} htmlFor="version-model" required>
              <Input id="version-model" value={versionModel} onChange={(event) => setVersionModel(event.target.value)} />
            </Field>
          </div>
          <Field label={t('field.notes')} htmlFor="version-notes">
            <Textarea id="version-notes" value={versionNotes} onChange={(event) => setVersionNotes(event.target.value)} className="min-h-20" maxLength={2000} />
          </Field>
        </form>
      </Dialog>

      {/* Budget dialog */}
      <Dialog
        open={budgetOpen}
        onClose={() => setBudgetOpen(false)}
        title={lang === 'zh' ? '增加预算' : 'Add budget'}
        description={lang === 'zh' ? '从沙箱法币给智能体预算注资，并提高最早的有效授权上限。' : 'Funds the agent budget from sandbox fiat and raises the earliest active grant limit.'}
        size="sm"
        footer={
          <>
            <Button variant="quiet" onClick={() => setBudgetOpen(false)}>{t('action.close')}</Button>
            <Button variant="primary" type="submit" form="budget-form" loading={budgetBusy} loadingLabel={lang === 'zh' ? '正在注资…' : 'Funding…'}>{lang === 'zh' ? '注资' : 'Fund budget'}</Button>
          </>
        }
      >
        <form id="budget-form" onSubmit={addBudget} className="space-y-3">
          {fail && fail.inside === 'budget' && failCopy ? <InlineNotice tone="danger" title={failCopy.title}>{failCopy.body}</InlineNotice> : null}
          <Field label={`${t('common.amount')} (${agent.currency})`} htmlFor="budget-amount" required hint={lang === 'zh' ? '沙箱法币，不是真实资金。' : 'Sandbox fiat, not real money.'}>
            <Input id="budget-amount" inputMode="decimal" value={topUp} onChange={(event) => setTopUp(event.target.value)} className="mono text-right" />
          </Field>
          <div className="flex items-center gap-2"><SandboxChip /><span className="text-[12px] text-muted">{lang === 'zh' ? '不会产生真实扣款。' : 'No real charge.'}</span></div>
        </form>
      </Dialog>

      {/* Revoke dialog */}
      <Dialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title={lang === 'zh' ? '撤销授权' : 'Revoke a grant'}
        description={lang === 'zh' ? '撤销后，该授权范围与预算立即不可用。已发生的支出不会被追溯。' : 'Revoked scopes and budget stop immediately. Past spend is not reversed.'}
        size="sm"
        footer={
          <>
            <Button variant="quiet" onClick={() => setRevokeTarget(null)}>{t('action.close')}</Button>
            <Button variant="danger" type="submit" form="revoke-form" loading={revokeBusy} loadingLabel={lang === 'zh' ? '正在撤销…' : 'Revoking…'}>{t('action.revoke')}</Button>
          </>
        }
      >
        <form id="revoke-form" onSubmit={revokeGrant} className="space-y-3">
          {fail && fail.inside === 'revoke' && failCopy ? <InlineNotice tone="danger" title={failCopy.title}>{failCopy.body}</InlineNotice> : null}
          {revokeTarget ? (
            <div className="rounded-[8px] border border-line bg-surface-sunken p-3 text-[12px] leading-5">
              <div className="mono text-muted">{revokeTarget.id}</div>
              <div className="mt-1 text-primary">{revokeTarget.scopes.join(' · ')}</div>
              <div className="text-muted">{formatMoney(revokeTarget.spendLimitMinor, revokeTarget.currency, lang)} · {revokeTarget.expiresAt ? formatDateTime(revokeTarget.expiresAt, lang) : (lang === 'zh' ? '无到期时间' : 'no expiry')}</div>
            </div>
          ) : null}
          <div className="text-[12px] text-danger-text">{lang === 'zh' ? '此操作无法撤销。' : 'This cannot be undone.'}</div>
        </form>
      </Dialog>

      {fail && !fail.inside ? (
        <div className="fixed inset-x-0 bottom-20 z-20 mx-auto max-w-[640px] px-4 lg:bottom-6">
          <InlineNotice tone="danger" title={failCopy?.title}>{failCopy?.body}<div className="mono mt-1 text-[11px] opacity-70">{fail.code}</div></InlineNotice>
        </div>
      ) : null}
    </div>
  )
}
