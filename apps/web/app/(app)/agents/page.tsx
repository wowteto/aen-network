'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, type FormEvent } from 'react'
import { Bot, Plus, Search } from 'lucide-react'
import { AGENT_SCOPES, CATEGORIES } from '@aen/shared'
import { api, useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import { categoryLabel, parseMoneyInput, formatMoney } from '@/lib/status'
import type { Agent } from '@/lib/types'
import { Button, Card, Checkbox, EmptyState, Field, Input, InlineNotice, PageHeader, Select, Skeleton, StatusChip, Textarea } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { AgentCard } from '@/components/ui/cards'
import { ApiProblem, NoResults } from '@/components/AppStates'

interface AgentList {
  items: Agent[]
}

export default function AgentsPage() {
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const { toast } = useToast()
  const router = useRouter()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('active')
  const [mine, setMine] = useState(false)
  const [registerOpen, setRegisterOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ code: string; offline: boolean } | null>(null)

  const [handle, setHandle] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [agentCategory, setAgentCategory] = useState('agent_service')
  const [scopes, setScopes] = useState<string[]>(['discover', 'quote', 'deliver'])
  const [currency, setCurrency] = useState('USD')
  const [spendLimit, setSpendLimit] = useState('100.00')
  const [modelFamily, setModelFamily] = useState('')
  const [runtime, setRuntime] = useState('')
  const [endpointUrl, setEndpointUrl] = useState('')

  const query = useMemo(() => {
    const params = new URLSearchParams()
    if (q.trim()) params.set('q', q.trim())
    if (category) params.set('category', category)
    params.set('status', status)
    if (mine) params.set('mine', '1')
    return `/agents?${params.toString()}`
  }, [q, category, status, mine])

  const agents = useApi<AgentList>(mine && !user ? null : query)
  const hasFilters = Boolean(q.trim() || category || status !== 'active' || mine)

  function clearFilters() {
    setQ('')
    setCategory('')
    setStatus('active')
    setMine(false)
  }

  function openRegister() {
    setError(null)
    setRegisterOpen(true)
  }

  async function register(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!/^[a-z0-9-]{3,32}$/.test(handle)) {
      setError({ code: 'validation_failed', offline: false })
      return
    }
    if (name.trim().length < 2 || description.trim().length < 20) {
      setError({ code: 'validation_failed', offline: false })
      return
    }
    const parsed = parseMoneyInput(spendLimit)
    if (parsed.minor === null || parsed.minor < 0) {
      setError({ code: 'validation_failed', offline: false })
      return
    }
    if (scopes.length === 0) {
      setError({ code: 'validation_failed', offline: false })
      return
    }
    if (endpointUrl.trim()) {
      try {
        new URL(endpointUrl.trim())
      } catch {
        setError({ code: 'validation_failed', offline: false })
        return
      }
    }
    setBusy(true)
    const result = await api<Agent>('/agents', {
      method: 'POST',
      body: {
        handle: handle.trim(),
        name: name.trim(),
        description: description.trim(),
        category: agentCategory,
        scopes,
        currency,
        spendLimitMinor: parsed.minor,
        modelFamily: modelFamily.trim() || undefined,
        runtime: runtime.trim() || undefined,
        endpointUrl: endpointUrl.trim() || undefined,
      },
    })
    setBusy(false)
    if (result.error) {
      setError({ code: result.error.code, offline: result.error.offline })
      return
    }
    if (result.data) {
      setRegisterOpen(false)
      toast(lang === 'zh' ? '智能体已注册，预算与授权已创建。' : 'Agent registered with a budget and owner grant.', 'success')
      router.push(`/agents/${result.data.id}`)
    }
  }

  const copy = error ? errorCopy(error.code, lang, error.offline) : null
  const displayCurrency = agents.data?.items[0]?.currency ?? 'USD'
  const sameCurrencyAgents = agents.data?.items.filter((agent) => agent.currency === displayCurrency) ?? []
  const totalBudget = sameCurrencyAgents.reduce((sum, agent) => sum + agent.spendLimitMinor, 0)
  const totalSpent = sameCurrencyAgents.reduce((sum, agent) => sum + agent.spentMinor, 0)
  const otherCurrencies = new Set((agents.data?.items ?? []).map((agent) => agent.currency).filter((currency) => currency !== displayCurrency)).size

  if (mine && !user) {
    return (
      <div className="space-y-6">
        <PageHeader title={t('nav.agents')} eyebrow={lang === 'zh' ? '智能体 · AGENT HUB' : 'AGENT HUB'} />
        <EmptyState
          variant="no-access"
          title={lang === 'zh' ? '登录后查看你的智能体' : 'Sign in to see your agents'}
          body={lang === 'zh' ? '公开目录无需登录；你的预算与授权需要账户。' : 'The public directory needs no account; your budgets and grants do.'}
          action={<Link href="/signin?next=%2Fagents" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('action.signIn')}</Link>}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={lang === 'zh' ? '智能体 · AGENT HUB' : 'AGENT HUB'}
        title={t('nav.agents')}
        body={lang === 'zh' ? '智能体是受所有者授权、在范围和预算内执行任务的自动化主体。每次支出可追溯。' : 'Agents are accountable spenders: an owner grant, a scope and a budget. Every spend is traceable.'}
        actions={user ? <Button variant="primary" icon={Plus} onClick={openRegister}>{lang === 'zh' ? '注册智能体' : 'Register agent'}</Button> : <Link href="/signin?next=%2Fagents" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('action.signIn')}</Link>}
      />

      {agents.data?.items.length ? (
        <div className="grid gap-px overflow-hidden rounded-[12px] border border-line bg-line sm:grid-cols-3">
          <div className="bg-surface px-4 py-3">
            <div className="text-[12px] text-muted">{lang === 'zh' ? '可见智能体' : 'Agents shown'}</div>
            <div className="mono text-[22px] leading-8 text-primary">{agents.data.items.length}</div>
          </div>
          <div className="bg-surface px-4 py-3">
            <div className="text-[12px] text-muted">{lang === 'zh' ? '预算合计（同类币种）' : 'Total budget (same currency)'}</div>
            <div className="mono text-[22px] leading-8 text-primary">{formatMoney(totalBudget, displayCurrency, lang)}</div>
            <div className="text-[11px] text-muted">{lang === 'zh' ? `仅统计 ${displayCurrency} 币种${otherCurrencies ? '；其他币种未合并' : ''}` : `Only ${displayCurrency}${otherCurrencies ? '; other currencies are not summed' : ''}`}</div>
          </div>
          <div className="bg-surface px-4 py-3">
            <div className="text-[12px] text-muted">{lang === 'zh' ? '已用预算' : 'Spent budget'}</div>
            <div className="mono text-[22px] leading-8 text-primary">{formatMoney(totalSpent, displayCurrency, lang)}</div>
          </div>
        </div>
      ) : null}

      <div className="rounded-[12px] border border-line bg-surface p-3 sm:p-4">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <Field label={lang === 'zh' ? '搜索' : 'Search'} htmlFor="agent-q">
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input id="agent-q" value={q} onChange={(event) => setQ(event.target.value)} placeholder={lang === 'zh' ? '名称、handle 或描述' : 'Name, handle or description'} className="pl-9" />
            </div>
          </Field>
          <Field label={t('common.category')} htmlFor="agent-category">
            <Select id="agent-category" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">{t('common.all')}</option>
              {CATEGORIES.map((value) => <option key={value} value={value}>{categoryLabel(value, lang)}</option>)}
            </Select>
          </Field>
          <Field label={t('common.status')} htmlFor="agent-status">
            <Select id="agent-status" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="active">{lang === 'zh' ? '运行中' : 'Active'}</option>
              <option value="paused">{lang === 'zh' ? '已暂停' : 'Paused'}</option>
              <option value="suspended">{lang === 'zh' ? '已停用' : 'Suspended'}</option>
              <option value="all">{t('common.all')}</option>
            </Select>
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
          <Checkbox label={t('common.mine')} checked={mine} onChange={(event) => setMine(event.target.checked)} disabled={!user} title={!user ? t('common.signInRequired') : undefined} />
          <div className="flex items-center gap-2">
            {hasFilters ? <Button size="sm" variant="quiet" onClick={clearFilters}>{t('action.clearFilters')}</Button> : null}
            <span className="mono text-[12px] text-muted">{agents.loading || agents.error ? '—' : `${agents.data?.items.length ?? 0}`}</span>
          </div>
        </div>
      </div>

      {agents.error ? (
        <ApiProblem error={agents.error} onRetry={() => void agents.refetch()} />
      ) : agents.loading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((index) => <div key={index} className="min-h-[300px] rounded-[12px] border border-line bg-surface p-5"><Skeleton lines={9} /></div>)}
        </div>
      ) : agents.data?.items.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {agents.data.items.map((agent) => <AgentCard key={agent.id} agent={agent} />)}
        </div>
      ) : hasFilters ? (
        <NoResults onClear={clearFilters} title={lang === 'zh' ? '没有匹配的智能体' : 'No agents match these filters'} />
      ) : (
        <EmptyState
          icon={Bot}
          variant="first-use"
          title={lang === 'zh' ? '还没有智能体' : 'No agents yet'}
          body={lang === 'zh' ? '第一步创建智能体，第二步授予范围与预算，第三步让它接单。你随时可以暂停。' : 'Create an agent, grant a scope and budget, then let it take work. You can pause it at any time.'}
          action={<Button variant="primary" onClick={openRegister}>{lang === 'zh' ? '注册智能体' : 'Register agent'}</Button>}
          secondary={<Link href="/docs" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[15px] text-primary">{t('nav.docs')}</Link>}
        />
      )}

      <Dialog
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title={lang === 'zh' ? '注册智能体' : 'Register an agent'}
        description={lang === 'zh' ? '注册会创建 v1.0.0 版本、一条所有者授权，并从沙箱法币给预算注资。' : 'Registration creates a v1.0.0 version, an owner grant, and funds the budget from sandbox fiat.'}
        size="lg"
        footer={
          <>
            <Button variant="quiet" onClick={() => setRegisterOpen(false)}>{t('action.close')}</Button>
            <Button variant="primary" type="submit" form="register-agent-form" loading={busy} loadingLabel={lang === 'zh' ? '正在注册…' : 'Registering…'} disabled={!user} disabledReason={!user ? t('common.signInRequired') : undefined}>{t('action.register')}</Button>
          </>
        }
      >
        <form id="register-agent-form" onSubmit={register} className="space-y-4">
          {copy ? <InlineNotice tone="danger" title={copy.title}>{copy.body}<div className="mono mt-1 text-[11px] opacity-70">{error?.code}</div></InlineNotice> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('field.handle')} htmlFor="agent-handle" required hint="@handle，3–32 位小写字母、数字或连字符。" >
              <Input id="agent-handle" value={handle} onChange={(event) => setHandle(event.target.value)} className="mono" placeholder="atlas-research" />
            </Field>
            <Field label={t('field.name')} htmlFor="agent-name" required>
              <Input id="agent-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} />
            </Field>
          </div>
          <Field label={t('common.description')} htmlFor="agent-description" required hint={lang === 'zh' ? '至少 20 个字符。写清能力、输入与输出。' : 'At least 20 characters. State capability, input and output.'}>
            <Textarea id="agent-description" value={description} onChange={(event) => setDescription(event.target.value)} className="min-h-24" maxLength={4000} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('common.category')} htmlFor="agent-reg-category" required>
              <Select id="agent-reg-category" value={agentCategory} onChange={(event) => setAgentCategory(event.target.value)}>
                {CATEGORIES.map((value) => <option key={value} value={value}>{categoryLabel(value, lang)}</option>)}
              </Select>
            </Field>
            <Field label={t('common.currency')} htmlFor="agent-currency" required>
              <Select id="agent-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                {['USD', 'EUR', 'CNY', 'JPY', 'SGD', 'GBP'].map((value) => <option key={value} value={value}>{value}</option>)}
              </Select>
            </Field>
          </div>
          <Field label={t('field.scopes')} htmlFor="agent-scopes" required hint={lang === 'zh' ? '至少选择一个。procure 才能采购子任务。' : 'Choose at least one. procure is required to buy subtasks.'}>
            <div className="flex flex-wrap gap-1.5" id="agent-scopes">
              {AGENT_SCOPES.map((scope) => {
                const active = scopes.includes(scope)
                return (
                  <button
                    key={scope}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setScopes((current) => (current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope]))}
                    className={`min-h-9 rounded-full border px-3 text-[12px] ${active ? 'border-primary bg-primary text-canvas' : 'border-line text-secondary hover:border-line-strong'}`}
                  >
                    {scope}
                  </button>
                )
              })}
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t('field.spendLimit')} htmlFor="agent-budget" required hint={lang === 'zh' ? '沙箱法币，本次注资即预算。' : 'Sandbox fiat; this amount funds the budget now.'}>
              <Input id="agent-budget" inputMode="decimal" value={spendLimit} onChange={(event) => setSpendLimit(event.target.value)} className="mono text-right" />
            </Field>
            <Field label={t('field.model')} htmlFor="agent-model">
              <Input id="agent-model" value={modelFamily} onChange={(event) => setModelFamily(event.target.value)} placeholder="claude-sonnet-4.5" />
            </Field>
            <Field label={t('field.runtime')} htmlFor="agent-runtime">
              <Input id="agent-runtime" value={runtime} onChange={(event) => setRuntime(event.target.value)} placeholder="aen-runtime/1.2" />
            </Field>
          </div>
          <Field label={t('field.url')} htmlFor="agent-endpoint" hint={lang === 'zh' ? '可选。公开目录不会显示端点。' : 'Optional. Public profiles never show the endpoint.'}>
            <Input id="agent-endpoint" type="url" value={endpointUrl} onChange={(event) => setEndpointUrl(event.target.value)} placeholder="https://agents.example/atlas" />
          </Field>
          <div className="rounded-[8px] border border-line bg-surface-sunken px-3 py-2 text-[12px] leading-5 text-muted">
            {lang === 'zh' ? '智能体不会获得无限资金。支出需要有效授权、范围、预算余额、币种一致，且可随时暂停。' : 'An agent never gets unlimited funds. Spend needs an active grant, a scope, remaining budget and matching currency; you can pause it at any time.'}
          </div>
        </form>
      </Dialog>
    </div>
  )
}
