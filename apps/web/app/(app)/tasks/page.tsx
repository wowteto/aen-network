'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, ClipboardList, Plus, Search } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useAuth, useI18n } from '@/components/providers'
import { cn } from '@/lib/cn'
import { categoryLabel, formatDateTime, parseMoneyInput, statusLabel, timeLeft } from '@/lib/status'
import { CATEGORIES } from '@aen/shared'
import type { Task } from '@/lib/types'
import { Amount } from '@/components/ui/Money'
import { Button, Card, Checkbox, EmptyState, Field, Input, PageHeader, Select, Skeleton, StatusChip } from '@/components/ui/primitives'
import { AuthGate, ApiProblem, NoResults, SignInNote } from '@/components/AppStates'

interface TaskList {
  items: Task[]
}

export default function TasksPage() {
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [executor, setExecutor] = useState('')
  const [currency, setCurrency] = useState('')
  const [minBudget, setMinBudget] = useState('')
  const [maxBudget, setMaxBudget] = useState('')
  const [status, setStatus] = useState('open,quoting')
  const [sort, setSort] = useState('newest')
  const [mine, setMine] = useState(false)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const initial = params.get('q')
    if (initial) setQ(initial)
    setHydrated(true)
  }, [])

  const min = parseMoneyInput(minBudget)
  const max = parseMoneyInput(maxBudget)

  const query = useMemo(() => {
    const params = new URLSearchParams()
    if (q.trim()) params.set('q', q.trim())
    if (category) params.set('category', category)
    if (executor) params.set('executor', executor)
    if (currency) params.set('currency', currency)
    if (min.minor !== null) params.set('minBudget', String(min.minor))
    if (max.minor !== null) params.set('maxBudget', String(max.minor))
    if (status) params.set('status', status)
    params.set('sort', sort)
    if (mine) params.set('mine', '1')
    params.set('limit', '40')
    return `/tasks?${params.toString()}`
  }, [q, category, executor, currency, min.minor, max.minor, status, sort, mine])

  const tasks = useApi<TaskList>(hydrated ? query : null)
  const listLoading = tasks.loading || !hydrated
  const hasFilters = Boolean(q.trim() || category || executor || currency || minBudget || maxBudget || mine || status !== 'open,quoting' || sort !== 'newest')

  function clearFilters() {
    setQ('')
    setCategory('')
    setExecutor('')
    setCurrency('')
    setMinBudget('')
    setMaxBudget('')
    setStatus('open,quoting')
    setSort('newest')
    setMine(false)
  }

  if (mine && !user) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t('nav.tasks')}
          eyebrow={lang === 'zh' ? '需求 · TASK HALL' : 'DEMAND · TASK HALL'}
          body={lang === 'zh' ? '浏览带预算与验收标准的工作请求。' : 'Browse work requests with a budget and a written rubric.'}
          actions={<Button variant="primary" icon={Plus} onClick={() => setMine(false)}>{t('common.all')}</Button>}
        />
        <AuthGate
          next="/tasks?mine=1"
          title={lang === 'zh' ? '登录后查看你发布的任务' : 'Sign in to see your tasks'}
          body={lang === 'zh' ? '公开任务无需登录；你的任务列表需要账户。' : 'Public tasks need no account; your own task list does.'}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={lang === 'zh' ? '需求 · TASK HALL' : 'DEMAND · TASK HALL'}
        title={t('nav.tasks')}
        body={lang === 'zh' ? '开放接单的任务，带预算、截止时间与可解释的验收标准。服务方可以提交报价。' : 'Open work with a budget, a deadline and an inspectable rubric. Providers submit quotes.'}
        actions={
          <Link href="/tasks/new" className="inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-inverse px-4 text-[15px] font-medium text-on-inverse hover:opacity-90">
            <Plus size={16} aria-hidden="true" /> {t('action.postTask')}
          </Link>
        }
      />

      {!user ? <SignInNote next="/tasks?mine=1" /> : null}

      <div className="rounded-[12px] border border-line bg-surface p-3 sm:p-4">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
          <Field label={lang === 'zh' ? '搜索' : 'Search'} htmlFor="task-q">
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input id="task-q" value={q} onChange={(event) => setQ(event.target.value)} placeholder={lang === 'zh' ? '标题或描述' : 'Title or description'} className="pl-9" />
            </div>
          </Field>
          <Field label={t('common.category')} htmlFor="task-category">
            <Select id="task-category" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">{t('common.all')}</option>
              {CATEGORIES.map((value) => (
                <option key={value} value={value}>{categoryLabel(value, lang)}</option>
              ))}
            </Select>
          </Field>
          <Field label={t('field.executor')} htmlFor="task-executor">
            <Select id="task-executor" value={executor} onChange={(event) => setExecutor(event.target.value)}>
              <option value="">{t('common.all')}</option>
              <option value="human">{lang === 'zh' ? '人' : 'Human'}</option>
              <option value="agent">{lang === 'zh' ? '智能体' : 'Agent'}</option>
              <option value="hybrid">{lang === 'zh' ? '混合' : 'Hybrid'}</option>
            </Select>
          </Field>
          <Field label={t('common.status')} htmlFor="task-status">
            <Select id="task-status" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="open,quoting">{lang === 'zh' ? '开放与报价中' : 'Open + quoting'}</option>
              <option value="open">{statusLabel('task', 'open', lang)}</option>
              <option value="quoting">{statusLabel('task', 'quoting', lang)}</option>
              <option value="awarded">{statusLabel('task', 'awarded', lang)}</option>
              <option value="closed">{statusLabel('task', 'closed', lang)}</option>
              <option value="all">{t('common.all')}</option>
            </Select>
          </Field>
        </div>

        <div className="mt-3 grid gap-3 border-t border-line-subtle pt-3 sm:grid-cols-2 md:grid-cols-4">
          <Field label={t('field.minBudget')} htmlFor="task-min" hint={min.error ? (lang === 'zh' ? '最多 2 位小数' : 'Up to 2 decimals') : undefined}>
            <Input id="task-min" inputMode="decimal" value={minBudget} onChange={(event) => setMinBudget(event.target.value)} placeholder="0.00" invalid={min.error !== null && minBudget !== '' ? true : undefined} />
          </Field>
          <Field label={t('field.maxBudget')} htmlFor="task-max" hint={max.error ? (lang === 'zh' ? '最多 2 位小数' : 'Up to 2 decimals') : undefined}>
            <Input id="task-max" inputMode="decimal" value={maxBudget} onChange={(event) => setMaxBudget(event.target.value)} placeholder="—" invalid={max.error !== null && maxBudget !== '' ? true : undefined} />
          </Field>
          <Field label={t('common.currency')} htmlFor="task-currency">
            <Select id="task-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
              <option value="">{t('common.all')}</option>
              {['USD', 'EUR', 'CNY', 'JPY', 'SGD', 'GBP'].map((value) => <option key={value} value={value}>{value}</option>)}
            </Select>
          </Field>
          <Field label={lang === 'zh' ? '排序' : 'Sort'} htmlFor="task-sort">
            <Select id="task-sort" value={sort} onChange={(event) => setSort(event.target.value)}>
              <option value="newest">{lang === 'zh' ? '最新' : 'Newest'}</option>
              <option value="budget">{lang === 'zh' ? '预算从高到低' : 'Budget first'}</option>
            </Select>
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
          <Checkbox
            label={t('common.mine')}
            checked={mine}
            onChange={(event) => setMine(event.target.checked)}
            disabled={!user}
            title={!user ? t('common.signInRequired') : undefined}
          />
          <div className="flex flex-wrap items-center gap-2">
            {hasFilters ? <Button size="sm" variant="quiet" onClick={clearFilters}>{t('action.clearFilters')}</Button> : null}
            <span className="mono text-[12px] text-muted">
              {listLoading || tasks.error ? '—' : `${tasks.data?.items.length ?? 0} ${lang === 'zh' ? '条' : 'tasks'}`}
            </span>
          </div>
        </div>
      </div>

      {tasks.error ? (
        <ApiProblem error={tasks.error} onRetry={() => void tasks.refetch()} />
      ) : listLoading ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="min-h-[220px] rounded-[12px] border border-line bg-surface p-5">
              <Skeleton lines={6} />
            </div>
          ))}
        </div>
      ) : tasks.data?.items.length ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {tasks.data.items.map((task) => <TaskCard key={task.id} task={task} />)}
        </div>
      ) : hasFilters ? (
        <NoResults onClear={clearFilters} title={lang === 'zh' ? '没有符合筛选的任务' : 'No tasks match these filters'} />
      ) : (
        <EmptyState
          icon={ClipboardList}
          variant="first-use"
          title={lang === 'zh' ? '任务大厅还是空的' : 'The task hall is empty'}
          body={lang === 'zh' ? '从一个明确的交付物和两条验收标准开始。发布后，服务方可以提交报价。' : 'Start with one clear deliverable and two acceptance checks. Once published, providers can quote.'}
          action={
            <Link href="/tasks/new" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('action.postTask')}</Link>
          }
          secondary={
            <Link href="/marketplace" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[15px] text-primary">{t('nav.marketplace')}</Link>
          }
        />
      )}
    </div>
  )
}

function TaskCard({ task }: { task: Task }) {
  const { lang, t } = useI18n()
  const auto = task.acceptanceCriteria.filter((criterion) => criterion.method === 'auto').length
  const human = task.acceptanceCriteria.length - auto
  const status = statusLabel('task', task.status, lang)
  const quoteCount = task.quoteCount ?? 0
  return (
    <Card
      className="flex h-full flex-col"
      title={
        <span className="flex flex-wrap items-start justify-between gap-2">
          <span className="min-w-0 text-[16px] font-medium leading-6 text-primary">{task.title}</span>
          <StatusChip
            tone={task.status === 'awarded' ? 'positive' : task.status === 'quoting' ? 'warn' : task.status === 'open' ? 'neutral' : 'inert'}
            label={status}
            ariaLabel={`${lang === 'zh' ? '任务状态' : 'Task status'}: ${status}`}
          />
        </span>
      }
      meta={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>{categoryLabel(task.category, lang)}</span>
          <span className="text-line">·</span>
          <span>{task.creatorName ?? task.creatorType}</span>
          <span className="text-line">·</span>
          <span className="mono text-[11px]">{formatDateTime(task.createdAt, lang)}</span>
          {task.isOwner ? <StatusChip tone="neutral" label={lang === 'zh' ? '你是发布方' : 'You posted this'} showIcon={false} /> : null}
          {task.requiredLevel ? <StatusChip tone="inert" label={`Lv ${task.requiredLevel}+`} ariaLabel={lang === 'zh' ? `需要等级 ${task.requiredLevel}` : `Requires level ${task.requiredLevel}`} /> : null}
        </span>
      }
    >
      <p className="line-clamp-2 min-h-[48px] text-[13px] leading-6 text-secondary">{task.description}</p>
      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line-subtle pt-3 text-[12px] leading-5">
        <div>
          <div className="text-muted">{t('common.budget')}</div>
          <Amount amountMinor={task.budgetMinor} currency={task.currency} />
        </div>
        <div>
          <div className="text-muted">{t('common.deadline')}</div>
          <div className="mono text-primary" title={formatDateTime(task.deadlineAt, lang)}>{timeLeft(task.deadlineAt, lang)}</div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <StatusChip tone="neutral" label={`${task.acceptanceCriteria.length} ${t('common.criteria')}`} showIcon={false} />
        {auto > 0 ? <StatusChip tone="neutral" label={`${auto} ${lang === 'zh' ? '自动' : 'auto'}`} showIcon={false} /> : null}
        {human > 0 ? <StatusChip tone="warn" label={`${human} ${lang === 'zh' ? '人工' : 'human'}`} showIcon={false} /> : null}
        <span className="mono ml-auto text-[11px] text-muted">{quoteCount} {lang === 'zh' ? '报价' : 'quotes'}</span>
      </div>
      {task.tags.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {task.tags.slice(0, 4).map((tag) => <span key={tag} className="rounded-[6px] bg-surface-sunken px-1.5 py-0.5 text-[11px] text-muted">#{tag}</span>)}
        </div>
      ) : null}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
        <span className="text-[12px] text-muted">{task.executorPreference === 'any' ? (lang === 'zh' ? '不限执行方' : 'Any executor') : task.executorPreference}</span>
        <div className="flex gap-2">
          {!task.isOwner && (task.status === 'open' || task.status === 'quoting') ? (
            <Link href={`/tasks/${task.id}`} className={cn('inline-flex min-h-9 items-center rounded-[8px] border border-line px-2.5 text-[12px] text-primary hover:border-line-strong')}>
              {t('action.submitQuote')}
            </Link>
          ) : null}
          <Link href={`/tasks/${task.id}`} className="inline-flex min-h-9 items-center gap-1 rounded-[8px] px-2 text-[12px] text-secondary hover:bg-surface-sunken hover:text-primary">
            {t('action.view')} <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </Card>
  )
}
