'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { CATEGORIES, type AcceptanceCriterion } from '@aen/shared'
import { api } from '@/lib/api'
import { useApi } from '@/lib/api'
import { useAuth, useI18n } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import { categoryLabel, parseMoneyInput } from '@/lib/status'
import type { Me, Task } from '@/lib/types'
import { Button, Card, Field, Input, InlineNotice, PageHeader, Select, Textarea } from '@/components/ui/primitives'
import { AuthGate } from '@/components/AppStates'

interface Draft {
  uid: number
  key: string
  label: string
  weight: string
  method: 'auto' | 'human'
  ruleType: 'min_chars' | 'min_files' | 'keyword'
  ruleValue: string
}

let seq = 3

function defaultDrafts(): Draft[] {
  return [
    { uid: 1, key: 'deliverable', label: '交付物内容完整', weight: '2', method: 'auto', ruleType: 'min_chars', ruleValue: '120' },
    { uid: 2, key: 'review', label: '本地适配人工复核', weight: '1', method: 'human', ruleType: 'min_chars', ruleValue: '' },
  ]
}

function localInput(daysAhead: number): string {
  const date = new Date(Date.now() + daysAhead * 24 * 3600 * 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export default function NewTaskPage() {
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const router = useRouter()
  const summaryRef = useRef<HTMLDivElement>(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<string>('creative')
  const [budget, setBudget] = useState('')
  const [currency, setCurrency] = useState('USD')
  const [deadline, setDeadline] = useState(localInput(7))
  const [executor, setExecutor] = useState('any')
  const [requiredLevel, setRequiredLevel] = useState('0')
  const [tags, setTags] = useState('')
  const [licenseTerms, setLicenseTerms] = useState('')
  const [dataPermissions, setDataPermissions] = useState('')
  const [organizationId, setOrganizationId] = useState('')
  const [criteria, setCriteria] = useState<Draft[]>(defaultDrafts)
  const [threshold, setThreshold] = useState('0.80')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [summary, setSummary] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)

  const me = useApi<Me>(user ? '/me' : null)

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={lang === 'zh' ? '发布任务 · POST A TASK' : 'POST A TASK'}
          title={lang === 'zh' ? '登录后发布任务' : 'Sign in to post a task'}
          body={lang === 'zh' ? '任务发布会写入你的账户与组织范围。浏览任务不需要登录。' : 'Posting writes to your account and organization scope. Browsing needs no account.'}
        />
        <AuthGate
          next="/tasks/new"
          title={lang === 'zh' ? '登录后发布任务' : 'Sign in to post a task'}
          body={lang === 'zh' ? '任务发布会写入你的账户与组织范围。' : 'Posting writes to your account and organization scope.'}
        />
      </div>
    )
  }

  function focusField(field: string) {
    const map: Record<string, string> = {
      title: 'new-title',
      description: 'new-description',
      budget: 'new-budget',
      deadline: 'new-deadline',
      threshold: 'new-threshold',
      criteria: 'new-threshold',
    }
    const target = map[field] ?? (field.startsWith('criterion-') ? `key-${field.split('-')[1]}` : 'new-title')
    document.getElementById(target)?.focus()
  }

  function fieldLabel(field: string): string {
    if (field.startsWith('criterion-')) return lang === 'zh' ? '验收标准' : 'Acceptance criteria'
    const map: Record<string, { zh: string; en: string }> = {
      title: { zh: '标题', en: 'Title' },
      description: { zh: '描述', en: 'Description' },
      budget: { zh: '预算', en: 'Budget' },
      deadline: { zh: '截止时间', en: 'Deadline' },
      threshold: { zh: '阈值', en: 'Threshold' },
      criteria: { zh: '验收标准', en: 'Acceptance criteria' },
    }
    const entry = map[field]
    return entry ? entry[lang] : field
  }

  function updateDraft(uid: number, patch: Partial<Draft>) {
    setCriteria((rows) => rows.map((row) => (row.uid === uid ? { ...row, ...patch } : row)))
  }

  function addDraft() {
    seq += 1
    setCriteria((rows) => [
      ...rows,
      { uid: seq, key: `check_${seq}`, label: '', weight: '1', method: 'auto', ruleType: 'min_chars', ruleValue: '60' },
    ])
  }

  function removeDraft(uid: number) {
    setCriteria((rows) => (rows.length <= 1 ? rows : rows.filter((row) => row.uid !== uid)))
  }

  function validate(): { ok: boolean; body?: Record<string, unknown>; errors: Record<string, string>; summary: string[] } {
    const errs: Record<string, string> = {}
    if (title.trim().length < 3) errs.title = lang === 'zh' ? '标题至少 3 个字符' : 'Title needs at least 3 characters'
    if (description.trim().length < 10) errs.description = lang === 'zh' ? '描述至少 10 个字符' : 'Description needs at least 10 characters'
    const parsedBudget = parseMoneyInput(budget)
    if (parsedBudget.minor === null || parsedBudget.minor <= 0) errs.budget = lang === 'zh' ? '请输入大于 0 的预算，最多 2 位小数' : 'Enter a positive budget, up to 2 decimals'
    const deadlineDate = new Date(deadline)
    if (!deadline || Number.isNaN(deadlineDate.getTime())) errs.deadline = lang === 'zh' ? '请选择截止时间' : 'Choose a deadline'
    else if (deadlineDate.getTime() < Date.now() + 24 * 3600 * 1000) errs.deadline = lang === 'zh' ? '截止时间需至少晚于当前时间 24 小时' : 'Deadline must be at least 24 hours from now'
    const parsedThreshold = Number(threshold)
    if (!Number.isFinite(parsedThreshold) || parsedThreshold < 0 || parsedThreshold > 1) errs.threshold = lang === 'zh' ? '阈值需在 0 与 1 之间' : 'Threshold must be between 0 and 1'
    const parsedRequiredLevel = Number(requiredLevel)
    if (!Number.isInteger(parsedRequiredLevel) || parsedRequiredLevel < 0 || parsedRequiredLevel > 5) errs.requiredLevel = lang === 'zh' ? '最低等级需在 0 与 5 之间' : 'Minimum level must be between 0 and 5'

    const built: AcceptanceCriterion[] = []
    criteria.forEach((row, index) => {
      const field = `criterion-${row.uid}`
      if (!/^[a-z0-9_]{2,40}$/.test(row.key.trim())) {
        errs[field] = lang === 'zh' ? `第 ${index + 1} 项键值需为 2–40 位小写字母、数字或下划线` : `Criterion ${index + 1} key must be 2–40 lowercase letters, digits or underscores`
        return
      }
      if (!row.label.trim()) {
        errs[field] = lang === 'zh' ? `第 ${index + 1} 项需要标签` : `Criterion ${index + 1} needs a label`
        return
      }
      const weight = Number(row.weight)
      if (!Number.isFinite(weight) || weight <= 0 || weight > 10) {
        errs[field] = lang === 'zh' ? `第 ${index + 1} 项权重需在 0 与 10 之间` : `Criterion ${index + 1} weight must be between 0 and 10`
        return
      }
      if (row.method === 'auto') {
        const value = row.ruleType === 'keyword' ? row.ruleValue.trim() : Number(row.ruleValue)
        if (row.ruleType === 'keyword' ? !row.ruleValue.trim() : !Number.isFinite(value) || (value as number) < 0) {
          errs[field] = lang === 'zh' ? `第 ${index + 1} 项的自动规则需要有效值` : `Criterion ${index + 1} needs a valid automatic rule`
          return
        }
        built.push({
          key: row.key.trim(),
          label: row.label.trim(),
          weight,
          method: 'auto',
          rule:
            row.ruleType === 'keyword'
              ? { type: 'keyword', value: row.ruleValue.trim() }
              : row.ruleType === 'min_files'
                ? { type: 'min_files', value: Number(row.ruleValue) }
                : { type: 'min_chars', value: Number(row.ruleValue) },
        })
      } else {
        built.push({ key: row.key.trim(), label: row.label.trim(), weight, method: 'human' })
      }
    })
    if (built.length !== criteria.length) errs.criteria = lang === 'zh' ? '请修正验收标准中的错误' : 'Fix the errors in the acceptance criteria'
    if (new Set(built.map((criterion) => criterion.key)).size !== built.length) errs.criteria = lang === 'zh' ? '验收标准的键值不能重复' : 'Criterion keys must be unique'

    const tagList = tags.split(/[，,]/).map((tag) => tag.trim()).filter(Boolean).slice(0, 12)
    const summaryLines = Object.entries(errs).map(([field, message]) => `${field}: ${message}`)
    if (summaryLines.length) {
      return { ok: false, errors: errs, summary: summaryLines }
    }

    return {
      ok: true,
      errors: errs,
      summary: [],
      body: {
        title: title.trim(),
        description: description.trim(),
        category,
        acceptanceCriteria: built,
        budgetMinor: parsedBudget.minor,
        currency,
        deadlineAt: deadlineDate.toISOString(),
        executorPreference: executor,
        requiredLevel: parsedRequiredLevel,
        organizationId: organizationId || undefined,
        tags: tagList,
        licenseTerms: licenseTerms.trim() || undefined,
        dataPermissions: dataPermissions.trim() || undefined,
        threshold: parsedThreshold,
      },
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setApiError(null)
    setSummary([])
    const checked = validate()
    setErrors(checked.errors)
    if (!checked.ok) {
      setSummary(checked.summary)
      window.setTimeout(() => summaryRef.current?.focus(), 20)
      return
    }
    setBusy(true)
    const result = await api<Task>('/tasks', { method: 'POST', body: checked.body })
    setBusy(false)
    if (result.error) {
      setApiError(result.error.code)
      setOffline(result.error.offline)
      window.setTimeout(() => summaryRef.current?.focus(), 20)
      return
    }
    if (result.data) router.push(`/tasks/${result.data.id}`)
  }

  const copy = apiError ? errorCopy(apiError, lang, offline) : null

  return (
    <div className="space-y-6">
      <Link href="/tasks" className="inline-flex min-h-9 items-center gap-1.5 text-[12px] text-secondary underline decoration-1 underline-offset-2 hover:text-primary">
        <ArrowLeft size={13} aria-hidden="true" /> {t('nav.tasks')}
      </Link>
      <PageHeader
        eyebrow={lang === 'zh' ? '发布任务 · POST A TASK' : 'POST A TASK'}
        title={lang === 'zh' ? '写清交付物，设定验收标准。' : 'Write the brief, set the checks.'}
        body={lang === 'zh' ? '任务发布不收费。预算在授标与托管后才进入托管账户；验收标准会快照到订单上。' : 'Posting is free. The budget enters escrow only after award and funding; the rubric snapshots onto the order.'}
      />

      <form onSubmit={submit} noValidate>
        <div
          ref={summaryRef}
          tabIndex={-1}
          aria-live="polite"
          className={summary.length || copy ? 'mb-4 rounded-[8px] border border-danger bg-danger-surface px-4 py-3 text-[13px] leading-5 text-danger-text' : 'sr-only'}
        >
          {(summary.length || copy) ? (
            <>
              <div className="text-[14px] font-medium text-primary">
                {copy ? copy.title : lang === 'zh' ? '请修正以下字段后再次提交' : 'Fix the following fields before submitting'}
              </div>
              {copy ? <p className="mt-1">{copy.body}</p> : null}
              {summary.length ? (
                <ul className="mt-2 space-y-1">
                  {summary.map((line) => {
                    const separator = line.indexOf(': ')
                    const field = separator >= 0 ? line.slice(0, separator) : line
                    const message = separator >= 0 ? line.slice(separator + 2) : ''
                    return (
                      <li key={line} className="text-[12px]">
                        <button type="button" onClick={() => focusField(field)} className="text-left underline decoration-1 underline-offset-2 hover:decoration-2">
                          <span className="font-medium">{fieldLabel(field)}</span>
                          {message ? <span> — {message}</span> : null}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : null}
              {apiError ? <div className="mono mt-1 text-[11px] opacity-70">code: {apiError}</div> : null}
            </>
          ) : null}
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-6">
            <Card title={lang === 'zh' ? '需求' : 'Brief'}>
              <div className="space-y-4">
                <Field label={t('common.title')} htmlFor="new-title" required error={errors.title} hint={lang === 'zh' ? '一句话说明交付物，最多 160 字。' : 'One sentence naming the deliverable, up to 160 characters.'}>
                  <Input id="new-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={lang === 'zh' ? '例如：40 张白底商品图与德语文案' : 'e.g. 40 white-background product photos with German copy'} maxLength={160} invalid={Boolean(errors.title)} />
                </Field>
                <Field label={t('common.description')} htmlFor="new-description" required error={errors.description} hint={lang === 'zh' ? '写清输入、输出、格式与验收边界。' : 'Name the input, output, format and acceptance boundary.'}>
                  <Textarea id="new-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder={lang === 'zh' ? '说明目标市场、素材来源、输出格式与不允许的做法。' : 'Describe the target market, source material, output format and what is out of scope.'} className="min-h-32" invalid={Boolean(errors.description)} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('common.category')} htmlFor="new-category" required>
                    <Select id="new-category" value={category} onChange={(event) => setCategory(event.target.value)}>
                      {CATEGORIES.map((value) => <option key={value} value={value}>{categoryLabel(value, lang)}</option>)}
                    </Select>
                  </Field>
                  <Field label={t('field.executor')} htmlFor="new-executor" hint={lang === 'zh' ? '只影响公开列表的筛选提示，不强制报价方类型。' : 'A discovery hint; it does not force the provider type.'}>
                    <Select id="new-executor" value={executor} onChange={(event) => setExecutor(event.target.value)}>
                      <option value="any">{lang === 'zh' ? '不限' : 'Any'}</option>
                      <option value="human">{lang === 'zh' ? '人' : 'Human'}</option>
                      <option value="agent">{lang === 'zh' ? '智能体' : 'Agent'}</option>
                      <option value="hybrid">{lang === 'zh' ? '人机混合' : 'Hybrid'}</option>
                    </Select>
                  </Field>
                </div>
                <Field
                  label={lang === 'zh' ? '最低等级（可选）' : 'Minimum level (optional)'}
                  htmlFor="new-required-level"
                  hint={lang === 'zh' ? '达到该等级的贡献者才能报价；XP 只是门槛，不是报酬。0 表示开放。' : 'Only contributors at this level can quote. XP is a gate, not pay. 0 means open.'}
                  error={errors.requiredLevel}
                >
                  <Select id="new-required-level" value={requiredLevel} onChange={(event) => setRequiredLevel(event.target.value)}>
                    {[0, 1, 2, 3, 4, 5].map((value) => (
                      <option key={value} value={String(value)}>
                        {value === 0
                          ? (lang === 'zh' ? '0 · 开放给所有贡献者' : '0 · Open to all contributors')
                          : `Lv ${value}+`}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </Card>

            <Card title={lang === 'zh' ? '预算与截止' : 'Budget & deadline'}>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={t('common.budget')} htmlFor="new-budget" required error={errors.budget} hint={lang === 'zh' ? '买家支付的总额，最多 2 位小数。' : 'The buyer’s gross, up to 2 decimals.'}>
                  <Input id="new-budget" inputMode="decimal" value={budget} onChange={(event) => setBudget(event.target.value)} placeholder="160.00" className="mono text-right" invalid={Boolean(errors.budget)} />
                </Field>
                <Field label={t('common.currency')} htmlFor="new-currency" required>
                  <Select id="new-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                    {['USD', 'EUR', 'CNY', 'JPY', 'SGD', 'GBP'].map((value) => <option key={value} value={value}>{value}</option>)}
                  </Select>
                </Field>
                <Field label={t('common.deadline')} htmlFor="new-deadline" required error={errors.deadline} hint={lang === 'zh' ? '至少 24 小时后。' : 'At least 24 hours ahead.'}>
                  <Input id="new-deadline" type="datetime-local" value={deadline} onChange={(event) => setDeadline(event.target.value)} invalid={Boolean(errors.deadline)} />
                </Field>
              </div>
              <div className="mt-3 rounded-[8px] border border-line bg-surface-sunken px-3 py-2 text-[12px] leading-5 text-secondary">
                {lang === 'zh' ? '授标后生成订单；托管时锁定金额与费率。买家支付所见价格，平台费从服务方总额中扣除。' : 'Award creates the order; funding locks the amount and fee. Buyers pay the price they see; the platform fee comes out of the provider gross.'}
              </div>
            </Card>

            <Card
              title={lang === 'zh' ? '验收标准' : 'Acceptance criteria'}
              meta={lang === 'zh' ? '自动规则是可解释的检查；人工项由买家在验收时判断。' : 'Automatic rules are inspectable checks; human criteria need the buyer’s verdict.'}
              actions={<Button size="sm" variant="secondary" icon={Plus} onClick={addDraft}>{t('action.add')}</Button>}
            >
              {errors.criteria ? <div className="mb-3 rounded-[8px] border border-danger bg-danger-surface px-3 py-2 text-[12px] text-danger-text">{errors.criteria}</div> : null}
              <div className="space-y-3">
                {criteria.map((row, index) => (
                  <div key={row.uid} id={`criterion-${row.uid}`} className="rounded-[10px] border border-line p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="mono text-[11px] text-muted">{String(index + 1).padStart(2, '0')}</span>
                      <button
                        type="button"
                        onClick={() => removeDraft(row.uid)}
                        disabled={criteria.length <= 1}
                        className="inline-flex min-h-8 items-center gap-1 rounded-[6px] px-1.5 text-[12px] text-muted hover:bg-surface-sunken hover:text-danger-text disabled:opacity-40"
                        title={criteria.length <= 1 ? (lang === 'zh' ? '至少保留一项' : 'Keep at least one criterion') : undefined}
                      >
                        <Trash2 size={13} aria-hidden="true" /> {t('action.remove')}
                      </button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)_80px]">
                      <Field label={t('field.key')} htmlFor={`key-${row.uid}`} required>
                        <Input id={`key-${row.uid}`} value={row.key} onChange={(event) => updateDraft(row.uid, { key: event.target.value })} className="mono" maxLength={40} />
                      </Field>
                      <Field label={lang === 'zh' ? '标签' : 'Label'} htmlFor={`label-${row.uid}`} required>
                        <Input id={`label-${row.uid}`} value={row.label} onChange={(event) => updateDraft(row.uid, { label: event.target.value })} maxLength={200} />
                      </Field>
                      <Field label={t('field.weight')} htmlFor={`weight-${row.uid}`} required>
                        <Input id={`weight-${row.uid}`} inputMode="decimal" value={row.weight} onChange={(event) => updateDraft(row.uid, { weight: event.target.value })} className="mono text-right" />
                      </Field>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <Field label={t('field.method')} htmlFor={`method-${row.uid}`}>
                        <Select id={`method-${row.uid}`} value={row.method} onChange={(event) => updateDraft(row.uid, { method: event.target.value as 'auto' | 'human' })}>
                          <option value="auto">{lang === 'zh' ? '自动' : 'Automatic'}</option>
                          <option value="human">{lang === 'zh' ? '人工' : 'Human'}</option>
                        </Select>
                      </Field>
                      {row.method === 'auto' ? (
                        <>
                          <Field label={t('field.rule')} htmlFor={`rule-${row.uid}`}>
                            <Select id={`rule-${row.uid}`} value={row.ruleType} onChange={(event) => updateDraft(row.uid, { ruleType: event.target.value as Draft['ruleType'] })}>
                              <option value="min_chars">{lang === 'zh' ? '最少字符数' : 'Min characters'}</option>
                              <option value="min_files">{lang === 'zh' ? '最少文件数' : 'Min files'}</option>
                              <option value="keyword">{lang === 'zh' ? '包含关键词' : 'Keyword'}</option>
                            </Select>
                          </Field>
                          <Field label={lang === 'zh' ? '规则值' : 'Rule value'} htmlFor={`value-${row.uid}`} required>
                            <Input
                              id={`value-${row.uid}`}
                              inputMode={row.ruleType === 'keyword' ? 'text' : 'numeric'}
                              value={row.ruleValue}
                              onChange={(event) => updateDraft(row.uid, { ruleValue: event.target.value })}
                              className={row.ruleType === 'keyword' ? '' : 'mono text-right'}
                            />
                          </Field>
                        </>
                      ) : (
                        <div className="sm:col-span-2 flex items-end pb-2 text-[12px] leading-5 text-muted">
                          {lang === 'zh' ? '人工项不携带自动规则；验收时由买家给出结论。' : 'A human criterion carries no auto rule; the buyer decides at verification.'}
                        </div>
                      )}
                    </div>
                    {errors[`criterion-${row.uid}`] ? <div className="mt-2 text-[12px] text-danger-text">{errors[`criterion-${row.uid}`]}</div> : null}
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-line-subtle pt-4">
                <Field label={t('common.threshold')} htmlFor="new-threshold" error={errors.threshold} hint={lang === 'zh' ? '自动验收通过所需的最低分数。' : 'Minimum score for an automatic pass.'}>
                  <Input id="new-threshold" inputMode="decimal" value={threshold} onChange={(event) => setThreshold(event.target.value)} className="mono w-28 text-right" />
                </Field>
                <div className="pb-2 text-[12px] leading-5 text-muted">
                  {lang === 'zh' ? `共 ${criteria.length} 项 · 权重合计 ${criteria.reduce((sum, row) => sum + (Number(row.weight) || 0), 0)}` : `${criteria.length} criteria · total weight ${criteria.reduce((sum, row) => sum + (Number(row.weight) || 0), 0)}`}
                </div>
              </div>
            </Card>

            <Card title={lang === 'zh' ? '条款与数据' : 'Terms & data'}>
              <div className="space-y-4">
                <Field label={t('common.legal')} htmlFor="new-license" hint={lang === 'zh' ? '例如：仅限本次商品页使用；贡献者保留版权。' : 'e.g. this listing only; contributors retain copyright.'}>
                  <Textarea id="new-license" value={licenseTerms} onChange={(event) => setLicenseTerms(event.target.value)} className="min-h-20" maxLength={4000} />
                </Field>
                <Field label={t('field.dataPermissions')} htmlFor="new-data" hint={lang === 'zh' ? '说明允许使用的数据范围与禁止项。' : 'State what data may be used and what is excluded.'}>
                  <Textarea id="new-data" value={dataPermissions} onChange={(event) => setDataPermissions(event.target.value)} className="min-h-20" maxLength={4000} />
                </Field>
                <Field label={t('field.tags')} htmlFor="new-tags" hint={lang === 'zh' ? '逗号分隔，最多 12 个。' : 'Comma separated, up to 12.'}>
                  <Input id="new-tags" value={tags} onChange={(event) => setTags(event.target.value)} placeholder="research, EU, enterprise" />
                </Field>
                <Field label={t('common.organization')} htmlFor="new-org" hint={lang === 'zh' ? '选择组织后，组织成为买家。' : 'Selecting an organization makes it the buyer.'}>
                  <Select id="new-org" value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} disabled={me.loading}>
                    <option value="">{t('common.personal')}</option>
                    {me.data?.orgs?.map((org) => <option key={org.id} value={org.id}>{org.name}{org.role ? ` · ${org.role}` : ''}</option>)}
                  </Select>
                </Field>
              </div>
            </Card>
          </div>

          <aside className="space-y-3 xl:sticky xl:top-[72px] xl:self-start">
            <div className="rounded-[12px] border border-line bg-surface p-4">
              <div className="mono text-[10px] uppercase tracking-[0.1em] text-muted">{lang === 'zh' ? '发布前检查' : 'BEFORE YOU PUBLISH'}</div>
              <ul className="mt-3 space-y-2 text-[13px] leading-5 text-secondary">
                <li className="flex gap-2"><span className="text-muted">01</span>{lang === 'zh' ? '交付物具体到数量、格式与语言。' : 'Name the count, format and language.'}</li>
                <li className="flex gap-2"><span className="text-muted">02</span>{lang === 'zh' ? '至少一条可自动检查的规则。' : 'At least one inspectable automatic rule.'}</li>
                <li className="flex gap-2"><span className="text-muted">03</span>{lang === 'zh' ? '含人工判断时，写清谁来验收。' : 'If humans judge, say who verifies.'}</li>
                <li className="flex gap-2"><span className="text-muted">04</span>{lang === 'zh' ? '数据权限与许可范围写清楚。' : 'State data permissions and licence scope.'}</li>
              </ul>
            </div>
            <div className="hatch rounded-[12px] border border-line p-4">
              <div className="text-[13px] font-medium text-primary">{lang === 'zh' ? '沙箱任务' : 'Sandbox task'}</div>
              <p className="mt-1 text-[12px] leading-5 text-secondary">{t('common.sandboxNote')}</p>
            </div>
            <Button type="submit" variant="primary" size="lg" loading={busy} loadingLabel={lang === 'zh' ? '正在发布…' : 'Publishing…'} className="w-full">
              {lang === 'zh' ? '发布并开放报价' : 'Publish and open for quotes'}
            </Button>
            <Link href="/tasks" className="flex min-h-11 items-center justify-center rounded-[10px] border border-line px-4 text-[13px] text-secondary hover:border-line-strong hover:text-primary">
              {t('action.back')}
            </Link>
            {copy ? <InlineNotice tone="danger" title={copy.title}>{copy.body}</InlineNotice> : null}
          </aside>
        </div>
      </form>
    </div>
  )
}
