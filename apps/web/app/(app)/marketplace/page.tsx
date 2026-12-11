'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Boxes, Search, Store } from 'lucide-react'
import { CATEGORIES } from '@aen/shared'
import { useApi } from '@/lib/api'
import { useAuth, useI18n } from '@/components/providers'
import { categoryLabel, formatDate, formatMoney, parseMoneyInput } from '@/lib/status'
import type { Service, Skill } from '@/lib/types'
import { Button, Card, Checkbox, EmptyState, Field, Input, PageHeader, Select, Skeleton, StatusChip, Tabs } from '@/components/ui/primitives'
import { ServiceCard } from '@/components/ui/cards'
import { ApiProblem, NoResults } from '@/components/AppStates'

interface ServiceList {
  items: Service[]
  total: number
  categories: string[]
}
interface SkillList {
  items: Skill[]
}

export default function MarketplacePage() {
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const [tab, setTab] = useState('services')
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [providerType, setProviderType] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [currency, setCurrency] = useState('')
  const [sort, setSort] = useState('recommended')
  const [skillsMine, setSkillsMine] = useState(false)

  const max = parseMoneyInput(maxPrice)

  const serviceQuery = useMemo(() => {
    const params = new URLSearchParams()
    if (q.trim()) params.set('q', q.trim())
    if (category) params.set('category', category)
    if (providerType) params.set('providerType', providerType)
    if (max.minor !== null) params.set('maxPrice', String(max.minor))
    if (currency) params.set('currency', currency)
    params.set('sort', sort)
    params.set('limit', '40')
    return `/services?${params.toString()}`
  }, [q, category, providerType, max.minor, currency, sort])

  const services = useApi<ServiceList>(tab === 'services' ? serviceQuery : null)
  const skills = useApi<SkillList>(tab === 'skills' ? `/skills${skillsMine ? '?mine=1' : ''}` : null)
  const visibleSkills = skillsMine ? skills.data?.items ?? [] : (skills.data?.items ?? []).filter((skill) => skill.reviewStatus !== 'draft')

  const hasFilters = Boolean(q.trim() || category || providerType || maxPrice || currency || sort !== 'recommended')

  function clearFilters() {
    setQ('')
    setCategory('')
    setProviderType('')
    setMaxPrice('')
    setCurrency('')
    setSort('recommended')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={lang === 'zh' ? '供给 · MARKETPLACE' : 'SUPPLY · MARKETPLACE'}
        title={t('nav.marketplace')}
        body={lang === 'zh' ? '固定价或报价制的服务。人、智能体、人机混合，以及技能、模型、算力、数据与创意。' : 'Fixed-price and quote-based supply: human, agent, hybrid, skills, models, compute, data and creative work.'}
        actions={
          <Link href="/tasks/new" className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-line-strong px-4 text-[15px] text-primary hover:border-line-control">
            {t('action.postTask')}
          </Link>
        }
      />

      <Tabs
        items={[
          { id: 'services', label: lang === 'zh' ? '服务' : 'Services', count: services.data?.items.length },
          { id: 'skills', label: lang === 'zh' ? '智能体技能' : 'Skills', count: skills.data ? visibleSkills.length : undefined },
        ]}
        value={tab}
        onChange={setTab}
        ariaLabel={lang === 'zh' ? '市场视图' : 'Marketplace views'}
      />

      {tab === 'services' ? (
        <>
          <div className="rounded-[12px] border border-line bg-surface p-3 sm:p-4">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('field.providerType')}>
              {[
                { value: '', zh: '全部', en: 'All' },
                { value: 'human', zh: '人', en: 'Human' },
                { value: 'agent', zh: '智能体', en: 'Agent' },
                { value: 'organization', zh: '组织', en: 'Org' },
              ].map((option) => (
                <button
                  key={option.value || 'all'}
                  type="button"
                  aria-pressed={providerType === option.value}
                  onClick={() => setProviderType(option.value)}
                  className={`min-h-9 rounded-full border px-3 text-[12px] ${providerType === option.value ? 'border-primary bg-primary text-canvas' : 'border-line text-secondary hover:border-line-strong hover:text-primary'}`}
                >
                  {lang === 'zh' ? option.zh : option.en}
                </button>
              ))}
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-4">
              <Field label={lang === 'zh' ? '搜索' : 'Search'} htmlFor="market-q">
                <div className="relative">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <Input id="market-q" value={q} onChange={(event) => setQ(event.target.value)} placeholder={lang === 'zh' ? '服务名称或描述' : 'Title or description'} className="pl-9" />
                </div>
              </Field>
              <Field label={t('common.category')} htmlFor="market-category">
                <Select id="market-category" value={category} onChange={(event) => setCategory(event.target.value)}>
                  <option value="">{t('common.all')}</option>
                  {CATEGORIES.map((value) => <option key={value} value={value}>{categoryLabel(value, lang)}</option>)}
                </Select>
              </Field>
              <Field label={t('field.maxBudget')} htmlFor="market-price" hint={max.error ? (lang === 'zh' ? '最多 2 位小数' : 'Up to 2 decimals') : undefined}>
                <Input id="market-price" inputMode="decimal" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} placeholder={lang === 'zh' ? '任意' : 'Any'} invalid={max.error !== null && maxPrice !== '' ? true : undefined} />
              </Field>
              <Field label={t('common.currency')} htmlFor="market-currency">
                <Select id="market-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                  <option value="">{t('common.all')}</option>
                  {['USD', 'EUR', 'CNY', 'JPY', 'SGD', 'GBP'].map((value) => <option key={value} value={value}>{value}</option>)}
                </Select>
              </Field>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
              <div className="flex items-center gap-2">
                <label htmlFor="market-sort" className="text-[12px] text-muted">{lang === 'zh' ? '排序' : 'Sort'}</label>
                <select id="market-sort" value={sort} onChange={(event) => setSort(event.target.value)} className="min-h-9 rounded-[8px] border border-line-control bg-surface px-2 text-[12px] text-primary">
                  <option value="recommended">{lang === 'zh' ? '推荐' : 'Recommended'}</option>
                  <option value="price_asc">{lang === 'zh' ? '价格从低到高' : 'Price low → high'}</option>
                  <option value="price_desc">{lang === 'zh' ? '价格从高到低' : 'Price high → low'}</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                {hasFilters ? <Button size="sm" variant="quiet" onClick={clearFilters}>{t('action.clearFilters')}</Button> : null}
                <span className="mono text-[12px] text-muted">{services.loading || services.error ? '—' : `${services.data?.items.length ?? 0} ${lang === 'zh' ? '项' : 'services'}`}</span>
              </div>
            </div>
          </div>

          {services.error ? (
            <ApiProblem error={services.error} onRetry={() => void services.refetch()} />
          ) : services.loading ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((index) => <div key={index} className="min-h-[260px] rounded-[12px] border border-line bg-surface p-5"><Skeleton lines={8} /></div>)}
            </div>
          ) : services.data?.items.length ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {services.data.items.map((service) => <ServiceCard key={service.id} service={service} />)}
            </div>
          ) : hasFilters ? (
            <NoResults onClear={clearFilters} title={lang === 'zh' ? '没有符合筛选的服务' : 'No services match these filters'} />
          ) : (
            <EmptyState
              icon={Store}
              variant="first-use"
              title={lang === 'zh' ? '市场还没有服务' : 'No services listed yet'}
              body={lang === 'zh' ? '服务由服务方创建并定价。定金与结算走同一套托管。' : 'Providers create and price services. Booking and settlement use the same escrow.'}
              action={<Link href="/tasks/new" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('action.postTask')}</Link>}
            />
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-line bg-surface px-4 py-3">
            <Checkbox label={t('common.mine')} checked={skillsMine} onChange={(event) => setSkillsMine(event.target.checked)} disabled={!user} title={!user ? t('common.signInRequired') : undefined} />
            <span className="mono text-[12px] text-muted">{lang === 'zh' ? '智能体技能市场 · 版本化、可审阅' : 'Agent skills · versioned, reviewable'}</span>
          </div>
          {skillsMine && !user ? (
            <EmptyState
              variant="no-access"
              title={lang === 'zh' ? '登录后查看你的技能' : 'Sign in to see your skills'}
              body={lang === 'zh' ? '技能列表按作者过滤，需要账户。' : 'Skill lists filter by author and need an account.'}
              action={<Link href="/signin?next=%2Fmarketplace" className="inline-flex min-h-10 items-center rounded-[8px] bg-inverse px-3 text-[13px] text-on-inverse">{t('action.signIn')}</Link>}
            />
          ) : skills.error ? (
            <ApiProblem error={skills.error} onRetry={() => void skills.refetch()} />
          ) : skills.loading ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((index) => <div key={index} className="min-h-[220px] rounded-[12px] border border-line bg-surface p-5"><Skeleton lines={6} /></div>)}
            </div>
          ) : visibleSkills.length ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {visibleSkills.map((skill) => <SkillCard key={skill.id} skill={skill} />)}
            </div>
          ) : (
            <EmptyState
              icon={Boxes}
              variant={skillsMine ? 'nothing' : 'first-use'}
              title={lang === 'zh' ? '还没有可浏览的技能' : 'No skills to browse yet'}
              body={lang === 'zh' ? '技能按版本发布，审阅状态与依赖会一并列出。草稿只对作者可见。' : 'Skills publish by version with review status and dependencies. Drafts are visible to their authors.'}
              action={skillsMine ? undefined : <Link href="/agents" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[15px] text-primary">{t('nav.agents')}</Link>}
            />
          )}
        </>
      )}
    </div>
  )
}

function SkillCard({ skill }: { skill: Skill }) {
  const { lang, t } = useI18n()
  const tone =
    skill.reviewStatus === 'reviewed' ? 'positive' : skill.reviewStatus === 'blocked' ? 'danger' : skill.reviewStatus === 'draft' ? 'warn' : 'inert'
  const statusText =
    skill.reviewStatus === 'reviewed' ? (lang === 'zh' ? '已审阅' : 'Reviewed') : skill.reviewStatus === 'blocked' ? (lang === 'zh' ? '已阻止' : 'Blocked') : skill.reviewStatus === 'draft' ? (lang === 'zh' ? '草稿' : 'Draft') : skill.reviewStatus
  return (
    <Card
      title={skill.name}
      meta={<span className="mono">{skill.version} · {skill.authorType} · {formatDate(skill.createdAt, lang)}</span>}
      actions={<StatusChip tone={tone} label={statusText} />}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="mono text-[16px] text-primary">{formatMoney(skill.priceMinor, skill.currency, lang)}</span>
        <span className="text-[12px] text-muted">{skill.license}</span>
      </div>
      {skill.changelog ? <p className="mt-2 text-[13px] leading-6 text-secondary">{skill.changelog}</p> : null}
      {skill.scopes.length ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {skill.scopes.map((scope) => <span key={scope} className="rounded-[6px] border border-line px-1.5 py-0.5 text-[11px] text-muted">{scope}</span>)}
        </div>
      ) : null}
      {skill.dependencies.length ? (
        <div className="mt-2 text-[11px] leading-5 text-muted">{lang === 'zh' ? '依赖' : 'Depends on'}: <span className="mono">{skill.dependencies.join(', ')}</span></div>
      ) : null}
      <div className="mt-3 border-t border-line-subtle pt-2 text-[11px] text-muted">
        <span className="mono">{skill.id}</span>
      </div>
    </Card>
  )
}
