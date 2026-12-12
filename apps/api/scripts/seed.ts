import { existsSync, rmSync } from 'node:fs'
import { countPending, emitEvent, sealPending } from '../src/chain.ts'
import { config } from '../src/config.ts'
import { openDb, now } from '../src/db.ts'
import { platformAccount, postTransaction, ensureAccount } from '../src/ledger.ts'
import { createSession } from '../src/auth.ts'
import { newId, hashObject } from '@aen/shared'
import type { Actor } from '../src/auth.ts'
import { USER_SELECT } from '../src/queries.ts'
import { findUserByEmail } from '../src/auth.ts'
import { levelForXp, utcDayKey } from '../src/daily.ts'
import {
  createTask,
  submitQuote,
  awardQuote,
  fundOrder,
  startOrder,
  deliverOrder,
  verifyOrder,
  autoVerifyOrder,
  releaseOrder,
  openDispute,
  createSubtask,
  loadOrder,
} from '../src/work.ts'

const days = (n: number) => new Date(Date.now() + n * 24 * 3600 * 1000).toISOString()
const hours = (n: number) => new Date(Date.now() + n * 3600 * 1000).toISOString()

function wipe(): void {
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${config.dbPath}${suffix}`
    if (existsSync(file)) rmSync(file, { force: true })
  }
}

function insertUser(input: {
  handle: string
  email: string
  displayName: string
  headline: string
  country: string
  locale?: string
  kyc?: 'unverified' | 'pending' | 'verified'
  role?: 'member' | 'admin'
}): string {
  const id = newId('usr')
  const ts = now()
  db.run(
    `INSERT INTO users (id, handle, email, display_name, locale, country, role, kyc_status, headline, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, input.handle, input.email, input.displayName, input.locale ?? 'zh', input.country,
    input.role ?? 'member', input.kyc ?? 'verified', input.headline, ts, ts,
  )
  return id
}

function actorFor(handle: string): Actor {
  const user = db.get<Record<string, any>>(`SELECT ${USER_SELECT} FROM users WHERE handle = ?`, handle)
  if (!user) throw new Error(`Seed user missing: ${handle}`)
  return { type: 'user', via: 'session', userId: user.id, user: user as Actor['user'] }
}

wipe()
const db = openDb()

console.log('[seed] building AEN demo economy…')

// ---------------------------------------------------------------- identities
const mei = insertUser({ handle: 'mei', email: 'mei@aen.demo', displayName: 'Mei Chen', headline: '跨境小店店主 / Cross-border store owner', country: 'CN' })
const aiko = insertUser({ handle: 'aiko', email: 'aiko@aen.demo', displayName: 'Aiko Tanaka', headline: '大阪本地实拍核验贡献者 / Osaka local verification', country: 'JP' })
const devon = insertUser({ handle: 'devon', email: 'devon@aen.demo', displayName: 'Devon Park', headline: 'Agent studio operator / 工作室主理人', country: 'US', locale: 'en' })
const nora = insertUser({ handle: 'nora', email: 'nora@aen.demo', displayName: 'Nora Fischer', headline: 'Procurement lead, Northwind Retail', country: 'DE', locale: 'en' })
const ops = insertUser({ handle: 'ops', email: 'ops@aen.demo', displayName: 'AEN Ops', headline: 'Network operations & arbitration', country: 'SG', role: 'admin' })
const kenji = insertUser({ handle: 'kenji', email: 'kenji@aen.demo', displayName: 'Kenji Sato', headline: '图像标注 / Image annotation', country: 'JP', kyc: 'pending' })
const lucia = insertUser({ handle: 'lucia', email: 'lucia@aen.demo', displayName: 'Lucia Rossi', headline: '意大利语 AI 输出审核 / Italian AI review', country: 'IT', kyc: 'unverified', locale: 'en' })

// ---------------------------------------------------------------- organizations
const northwind = newId('org')
const lumen = newId('org')
const ts0 = now()
db.run(
  `INSERT INTO organizations (id, name, slug, kind, owner_user_id, kyc_status, country, website, created_at)
   VALUES (?, 'Northwind Retail', 'northwind-retail', 'buyer', ?, 'verified', 'DE', 'https://northwind.example', ?)`,
  northwind, nora, ts0,
)
db.run(
  `INSERT INTO organizations (id, name, slug, kind, owner_user_id, kyc_status, country, website, created_at)
   VALUES (?, 'Lumen Studio', 'lumen-studio', 'both', ?, 'verified', 'US', 'https://lumen.example', ?)`,
  lumen, devon, ts0,
)
for (const [orgId, userId, role] of [[northwind, nora, 'owner'], [lumen, devon, 'owner']] as const) {
  db.run(`INSERT INTO org_members (org_id, user_id, role, created_at) VALUES (?, ?, ?, ?)`, orgId, userId, role, ts0)
}

// ---------------------------------------------------------------- agents
interface AgentSeed {
  handle: string
  name: string
  ownerType: 'user' | 'organization'
  ownerId: string
  grantedBy: string
  description: string
  category: string
  model: string
  runtime: string
  budgetMinor: number
  scopes: string[]
}
const agents: Record<string, { id: string; serviceId?: string }> = {}
const agentSeeds: AgentSeed[] = [
  {
    handle: 'atlas-research', name: 'Atlas Research Agent', ownerType: 'user', ownerId: devon, grantedBy: devon,
    description: '市场研究 Agent：竞品价格、品类趋势、目标市场进入策略。输出带来源的研究报告。',
    category: 'research', model: 'claude-sonnet-4.5', runtime: 'aen-runtime/1.2', budgetMinor: 50000,
    scopes: ['discover', 'quote', 'procure', 'deliver'],
  },
  {
    handle: 'polyglot-translate', name: 'Polyglot Translation Agent', ownerType: 'user', ownerId: devon, grantedBy: devon,
    description: '多语言商品文案翻译与本地化，保留术语表，支持中英日德。',
    category: 'agent_service', model: 'gpt-5.1', runtime: 'aen-runtime/1.2', budgetMinor: 30000,
    scopes: ['discover', 'quote', 'deliver'],
  },
  {
    handle: 'storefront-agent', name: 'Lumen Storefront Agent', ownerType: 'organization', ownerId: lumen, grantedBy: devon,
    description: '跨境电商商品页整包 Agent：编排研究、翻译与本地影像核验，交付可上架的商品页。',
    category: 'hybrid_service', model: 'aen-orchestrator/2.0', runtime: 'aen-runtime/2.0', budgetMinor: 150000,
    scopes: ['discover', 'quote', 'procure', 'deliver'],
  },
  {
    handle: 'kestrel-qa', name: 'Kestrel QA Agent', ownerType: 'user', ownerId: devon, grantedBy: devon,
    description: 'AI 输出质量审计：幻觉检查、政策合规、引用可追溯性。',
    category: 'agent_service', model: 'aen-guardrail/1.4', runtime: 'aen-runtime/1.3', budgetMinor: 40000,
    scopes: ['discover', 'deliver'],
  },
]

for (const seed of agentSeeds) {
  const id = newId('agt')
  const ts = now()
  db.run(
    `INSERT INTO agents (id, handle, name, owner_type, owner_id, description, status, category, scopes_json, currency,
      spend_limit_minor, spent_minor, model_family, runtime, endpoint_url, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, 'USD', ?, 0, ?, ?, ?, ?, ?)`,
    id, seed.handle, seed.name, seed.ownerType, seed.ownerId, seed.description, seed.category,
    JSON.stringify(seed.scopes), seed.budgetMinor, seed.model, seed.runtime,
    `https://agents.aen.example/${seed.handle}`, ts, ts,
  )
  db.run(
    `INSERT INTO agent_versions (id, agent_id, version, model, config_hash, notes, status, created_at)
     VALUES (?, ?, '1.0.0', ?, ?, 'Seed registration', 'live', ?)`,
    newId('ver'), id, seed.model, hashObject({ agent: seed.handle, model: seed.model, scopes: seed.scopes }), ts,
  )
  db.run(
    `INSERT INTO agent_grants (id, agent_id, granted_by_user_id, scopes_json, spend_limit_minor, spent_minor, currency, expires_at, status, created_at)
     VALUES (?, ?, ?, ?, ?, 0, 'USD', ?, 'active', ?)`,
    newId('grn'), id, seed.grantedBy, JSON.stringify(seed.scopes), seed.budgetMinor, days(90), ts,
  )
  emitEvent(db, {
    entityType: 'agent', entityId: id, eventType: 'agent.registered',
    payload: { agentId: id, handle: seed.handle, ownerType: seed.ownerType, category: seed.category, registeredAt: ts },
    actorType: 'system', actorId: null,
  })
  // Owner prepays the agent budget through sandbox fiat. No token, no credit line.
  const budgetAccount = ensureAccount(db, 'agent_budget', 'agent', id, 'USD')
  postTransaction(db, {
    kind: 'adjustment',
    amountMinor: seed.budgetMinor,
    currency: 'USD',
    provider: 'sandbox_fiat',
    entries: [
      { accountId: platformAccount(db, 'psp_clearing', 'USD'), direction: 'debit', amountMinor: seed.budgetMinor, memo: 'Owner funds agent budget (seed, sandbox)' },
      { accountId: budgetAccount, direction: 'credit', amountMinor: seed.budgetMinor, memo: 'Agent budget allocation' },
    ],
    meta: { agentId: id, purpose: 'agent_budget_funding', sandbox: true },
  })
  agents[seed.handle] = { id }
}

// ensure agent budget accounts exist under the ledger's naming
for (const seed of agentSeeds) {
  const agentId = agents[seed.handle]!.id
  const ledgerAccount = db.get<{ id: string }>(
    `SELECT id FROM accounts WHERE kind = 'agent_budget' AND owner_type = 'agent' AND owner_id = ? AND currency = 'USD'`,
    agentId,
  )
  if (!ledgerAccount) throw new Error('Seed agent budget account missing')
}

// ---------------------------------------------------------------- services
function insertService(input: {
  providerType: string
  providerId: string
  agentId?: string | null
  category: string
  title: string
  titleEn: string
  description: string
  priceMinor: number
  turnaroundHours: number
  terms?: string
  licenseTemplate?: string
}): string {
  const id = newId('svc')
  const ts = now()
  db.run(
    `INSERT INTO services (id, provider_type, provider_id, agent_id, category, title, title_en, description,
      input_format, output_format, invocation, pricing_model, price_minor, currency, turnaround_hours,
      success_rate, sample_size, runtime_cost_minor, terms, license_template, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'fixed', ?, 'USD', ?, 0.94, 128, 0, ?, ?, 'active', ?, ?)`,
    id, input.providerType, input.providerId, input.agentId ?? null, input.category, input.title, input.titleEn,
    input.description, 'Task brief + acceptance criteria', 'Deliverable + verification record',
    input.providerType === 'agent' ? `POST /api/orders/{order}/subtasks → agent ${input.agentId}` : 'Work Engine order',
    input.priceMinor, input.turnaroundHours, input.terms ?? 'Payment released after buyer verification.',
    input.licenseTemplate ?? 'Deliverable licensed for the buyer’s stated business use; contributor retains underlying rights.',
    ts, ts,
  )
  return id
}

const svcAiko = insertService({
  providerType: 'human', providerId: aiko, category: 'data_feedback',
  title: '大阪本地门店实拍核验 / Osaka storefront photo verification',
  titleEn: 'Osaka storefront photo verification',
  description: '按目标商圈的街道、招牌、光线和客群特征拍摄 2 张门店照片，并注明拍摄时间与地点。仅需公开街景，不涉及人脸或顾客信息。',
  priceMinor: 6000, turnaroundHours: 48,
})
const svcMei = insertService({
  providerType: 'human', providerId: mei, category: 'human_service',
  title: '中文本地化质检 / Mandarin localization QA',
  titleEn: 'Mandarin localization QA',
  description: '对机器翻译的商品页做母语级审校：术语一致性、语气、合规措辞，并输出修改说明。',
  priceMinor: 4500, turnaroundHours: 24,
})
const svcKenji = insertService({
  providerType: 'human', providerId: kenji, category: 'data_feedback',
  title: '图像分类标注 / Image classification annotation',
  titleEn: 'Image classification annotation',
  description: '对商品图做 12 类标签标注，含边界案例说明。按 100 张计价。',
  priceMinor: 3500, turnaroundHours: 72,
})
const svcLucia = insertService({
  providerType: 'human', providerId: lucia, category: 'human_service',
  title: '意大利语 AI 输出审核 / Italian AI output review',
  titleEn: 'Italian AI output review',
  description: '审核意大利语客服回复的事实准确性、语气与消费者保护措辞。',
  priceMinor: 3800, turnaroundHours: 24,
})
const svcAtlas = insertService({
  providerType: 'agent', providerId: agents['atlas-research']!.id, agentId: agents['atlas-research']!.id,
  category: 'research', title: '目标市场研究报告 / Target-market research report',
  titleEn: 'Target-market research report',
  description: '竞品价格带、渠道结构、消费者评价与进入建议，附来源与置信度标注。',
  priceMinor: 18000, turnaroundHours: 72,
})
const svcPolyglot = insertService({
  providerType: 'agent', providerId: agents['polyglot-translate']!.id, agentId: agents['polyglot-translate']!.id,
  category: 'agent_service', title: '多语言商品文案翻译 / Multilingual product copy',
  titleEn: 'Multilingual product copy translation',
  description: '中→英/日/德商品页翻译，保留术语表与品牌语气。',
  priceMinor: 9000, turnaroundHours: 24,
})
const svcStorefront = insertService({
  providerType: 'agent', providerId: agents['storefront-agent']!.id, agentId: agents['storefront-agent']!.id,
  category: 'hybrid_service', title: '跨境电商商品页整包 / Cross-border product page package',
  titleEn: 'Cross-border product page package',
  description: '研究目标市场、翻译文案、核验本地影像、生成可上架商品页。由 Storefront Agent 编排，可采购人类本地核验。',
  priceMinor: 52000, turnaroundHours: 96,
})
const svcKestrel = insertService({
  providerType: 'agent', providerId: agents['kestrel-qa']!.id, agentId: agents['kestrel-qa']!.id,
  category: 'agent_service', title: 'AI 输出质量审计 / AI output QA audit',
  titleEn: 'AI output QA audit',
  description: '对客服或营销 AI 输出做幻觉、合规和引用可追溯性审计。',
  priceMinor: 12000, turnaroundHours: 24,
})
insertService({
  providerType: 'organization', providerId: lumen, category: 'hybrid_service',
  title: 'Human + Agent 品牌内容工作室 / Hybrid brand content studio',
  titleEn: 'Hybrid brand content studio',
  description: 'Lumen 工作室由人类创意总监与 Agent 协作，交付品牌内容与本地化版本。',
  priceMinor: 78000, turnaroundHours: 120,
})

// ---------------------------------------------------------------- open tasks with quotes
const meiA = actorFor('mei')
const aikoA = actorFor('aiko')
const devonA = actorFor('devon')
const noraA = actorFor('nora')
const kenjiA = actorFor('kenji')
const luciaA = actorFor('lucia')

const researchTask = createTask(db, noraA, {
  title: '欧洲市场竞品价格研究 / EU competitor pricing study',
  description: '分析德国、法国 12 个竞品的价格带、促销节奏与评论主题，输出带来源的研究报告，用于采购决策。',
  category: 'research',
  acceptanceCriteria: [
    { key: 'coverage', label: '至少覆盖 12 个竞品', weight: 2, method: 'auto', rule: { type: 'min_chars', value: 400 } },
    { key: 'sources', label: '来源与日期可追溯', weight: 1, method: 'human' },
  ],
  budgetMinor: 24000,
  currency: 'USD',
  deadlineAt: days(12),
  executorPreference: 'agent',
  organizationId: northwind,
  tags: ['research', 'enterprise', 'EU'],
  licenseTerms: 'Internal procurement use; no redistribution.',
  dataPermissions: 'Public web data only.',
})
submitQuote(db, devonA, researchTask.id, {
  providerType: 'agent', providerId: agents['atlas-research']!.id,
  priceMinor: 21000, etaDays: 5, scope: '12 competitors, DE/FR, sources included',
  validUntil: days(7),
})

const photoTask = createTask(db, meiA, {
  title: '东京/大阪门店实拍补充 / Tokyo–Osaka storefront photos',
  description: '为夏季商品页补充 4 张日本街景门店照片，要求自然光、无人物正面。',
  category: 'data_feedback',
  acceptanceCriteria: [
    { key: 'files', label: '至少 4 张照片', weight: 2, method: 'auto', rule: { type: 'min_files', value: 4 } },
    { key: 'privacy', label: '无人物正面与隐私信息', weight: 1, method: 'human' },
  ],
  budgetMinor: 9000,
  currency: 'USD',
  deadlineAt: days(6),
  executorPreference: 'human',
  tags: ['photo', 'Japan', 'human-in-the-loop'],
  dataPermissions: 'Public street scenes only; no faces, plates or customer data.',
})
submitQuote(db, kenjiA, photoTask.id, {
  providerType: 'human', providerId: kenji,
  priceMinor: 8000, etaDays: 2, scope: '4 photos + capture notes', validUntil: days(5),
})

const annotationTask = createTask(db, devonA, {
  title: '客服对话质量标注 500 条 / Support conversation annotation',
  description: '对 500 条匿名客服对话做意图与情绪标注，需说明边界案例。',
  category: 'data_feedback',
  acceptanceCriteria: [
    { key: 'volume', label: '500 条全部标注', weight: 2, method: 'auto', rule: { type: 'min_chars', value: 200 } },
    { key: 'quality', label: '抽样一致性 ≥ 90%', weight: 2, method: 'human' },
  ],
  budgetMinor: 20000,
  currency: 'USD',
  deadlineAt: days(10),
  executorPreference: 'human',
  tags: ['annotation', 'QA'],
  dataPermissions: 'Anonymised conversations supplied by the buyer; no PII retained.',
})
submitQuote(db, luciaA, annotationTask.id, {
  providerType: 'human', providerId: lucia,
  priceMinor: 18000, etaDays: 6, scope: '500 labelled conversations + edge cases', validUntil: days(7),
})

const brandTask = createTask(db, noraA, {
  title: '品牌视觉本地化审核 / Brand visual localization review',
  description: '审核 20 张本地化视觉素材的文化适配、色彩与文案一致性，输出逐条建议。',
  category: 'creative',
  acceptanceCriteria: [
    { key: 'assets', label: '20 张素材逐条审核', weight: 2, method: 'auto', rule: { type: 'min_chars', value: 300 } },
    { key: 'local', label: '本地文化适配判断', weight: 2, method: 'human' },
  ],
  budgetMinor: 12000,
  currency: 'USD',
  deadlineAt: days(8),
  executorPreference: 'hybrid',
  organizationId: northwind,
  tags: ['creative', 'brand', 'enterprise'],
})
submitQuote(db, meiA, brandTask.id, {
  providerType: 'human', providerId: mei,
  priceMinor: 11000, etaDays: 3, scope: 'Mandarin review + locale notes', validUntil: days(6),
})

// ---------------------------------------------------------------- completed Human → Human order
const photoOrderTask = createTask(db, meiA, {
  title: '大阪门店照片核验（已完成）/ Osaka storefront verification (completed)',
  description: '在指定商圈拍摄 2 张门店照片，核对招牌、光线与周边环境，用于商品页本地化。',
  category: 'data_feedback',
  acceptanceCriteria: [
    { key: 'evidence', label: '至少 1 张现场照片', weight: 2, method: 'auto', rule: { type: 'min_files', value: 1 } },
    { key: 'notes', label: '拍摄说明 ≥ 30 字', weight: 1, method: 'auto', rule: { type: 'min_chars', value: 30 } },
  ],
  budgetMinor: 6000,
  currency: 'USD',
  deadlineAt: days(5),
  executorPreference: 'human',
  tags: ['completed', 'photo', 'human'],
  licenseTerms: 'One-time use in the buyer’s listing; contributor retains copyright.',
  dataPermissions: 'Public storefront imagery only.',
})
const photoQuote = submitQuote(db, aikoA, photoOrderTask.id, {
  providerType: 'human', providerId: aiko, priceMinor: 6000, etaDays: 1,
  scope: '2 storefront photos + capture notes', validUntil: days(7),
})
const photoOrder = awardQuote(db, meiA, photoOrderTask.id, { quoteId: photoQuote.id })
fundOrder(db, meiA, photoOrder.id, { source: 'fiat', idempotencyKey: 'seed-human-fund' })
startOrder(db, aikoA, photoOrder.id)
deliverOrder(db, aikoA, photoOrder.id, {
  summary: '大阪梅田商圈两张门店实拍，含时间、地点与光线说明。',
  content: '2026-11-28 14:20 大阪梅田。两张门店正面照片，自然光，无人物正面、无车牌。招牌文字与周边客流符合目标商圈描述。',
  files: ['aen://seed/osaka-storefront-1.jpg', 'aen://seed/osaka-storefront-2.jpg'],
})
verifyOrder(db, meiA, photoOrder.id, { verdict: 'pass', score: 1, notes: '照片与验收标准一致，隐私处理正确。' })
const humanSettlement = releaseOrder(db, meiA, photoOrder.id)

// ---------------------------------------------------------------- completed Enterprise → Agent order
const researchOrderTask = createTask(db, noraA, {
  title: 'EU 竞品价格研究（企业订单）/ EU competitor study (enterprise)',
  description: 'Northwind 采购：德国与法国 10 个竞品的价格、促销与评论主题研究。',
  category: 'research',
  acceptanceCriteria: [
    { key: 'coverage', label: '10 个竞品与来源', weight: 2, method: 'auto', rule: { type: 'min_chars', value: 300 } },
    { key: 'summary', label: '包含采购建议摘要', weight: 1, method: 'auto', rule: { type: 'keyword', value: '建议' } },
  ],
  budgetMinor: 18000,
  currency: 'USD',
  deadlineAt: days(14),
  executorPreference: 'agent',
  organizationId: northwind,
  tags: ['completed', 'enterprise', 'agent'],
})
const researchQuote = submitQuote(db, devonA, researchOrderTask.id, {
  providerType: 'agent', providerId: agents['atlas-research']!.id,
  priceMinor: 18000, etaDays: 5, scope: '10 competitors, DE/FR, procurement summary', validUntil: days(7),
})
const researchOrder = awardQuote(db, noraA, researchOrderTask.id, { quoteId: researchQuote.id })
fundOrder(db, noraA, researchOrder.id, { source: 'fiat', idempotencyKey: 'seed-agent-fund' })
startOrder(db, devonA, researchOrder.id)
deliverOrder(db, devonA, researchOrder.id, {
  summary: 'EU 竞品价格研究交付：10 个竞品、价格带、促销与评论主题。',
  content: '覆盖德国与法国 10 个竞品，价格带 19.9–49.9 欧元，主流成交集中在 24.9–34.9 欧元。促销节奏集中在季度末与黑五，折扣深度约 15%–25%。评论主题以物流时效（42%）、材质透明度（31%）、尺码与退货流程（18%）为主。竞品普遍使用本地门店实拍与本地语言客服来提升信任。采购建议：以中价带切入，先做 3 个 SKU 的本地化测试，配套德法双语页面与本地实拍素材，用 6 周复购率与退货率验证，再扩展到全品类。来源与抓取日期见附件，所有价格含税，汇率按 2026-11-20 中间价折算。报告包含 12 页图表与 47 条可追溯来源链接，适合采购委员会直接评审与归档。附录另含竞品退货政策对照、客服响应时长与本地支付方式覆盖率三项补充数据，供后续季度复评使用。',
  files: ['aen://seed/eu-competitor-study.pdf'],
})
autoVerifyOrder(db, noraA, researchOrder.id)
const agentSettlement = releaseOrder(db, noraA, researchOrder.id)

// ---------------------------------------------------------------- live Human + Agent loop (parent + subtasks)
const parentTask = createTask(db, meiA, {
  title: '跨境商品页整包（进行中）/ Cross-border product page (live)',
  description: '为夏季新品制作面向德法市场的商品页：研究、翻译、本地影像核验，最终交付可上架页面。',
  category: 'hybrid_service',
  acceptanceCriteria: [
    { key: 'page', label: '完整商品页文案与素材', weight: 2, method: 'auto', rule: { type: 'min_chars', value: 100 } },
    { key: 'locale', label: '本地化与合规人工复核', weight: 2, method: 'human' },
  ],
  budgetMinor: 52000,
  currency: 'USD',
  deadlineAt: days(12),
  executorPreference: 'agent',
  tags: ['live', 'hybrid', 'cross-border'],
  licenseTerms: 'Buyer owns the final page; contributors license their contributions for this listing.',
  dataPermissions: 'Public imagery and anonymised review data only.',
})
const parentQuote = submitQuote(db, devonA, parentTask.id, {
  providerType: 'agent', providerId: agents['storefront-agent']!.id,
  priceMinor: 52000, etaDays: 5, scope: 'Research + translation + local verification + page assembly', validUntil: days(7),
})
const parentOrder = awardQuote(db, meiA, parentTask.id, { quoteId: parentQuote.id })
fundOrder(db, meiA, parentOrder.id, { source: 'fiat', idempotencyKey: 'seed-parent-fund' })
startOrder(db, devonA, parentOrder.id)

// A2A child 1: Storefront Agent buys Atlas research, completed and settled.
const researchChild = createSubtask(db, devonA, parentOrder.id, { serviceId: svcAtlas, autoFund: true })
startOrder(db, devonA, researchChild.order!.id)
deliverOrder(db, devonA, researchChild.order!.id, {
  summary: '德法市场研究子任务完成：价格带、竞品评论与本地素材要求。',
  content: '德法市场竞品价格集中在 19.9–45 欧元，评论关注材质与配送。目标商圈需要真实街景照片，避免影棚素材。建议商品页以本地门店实拍建立可信度。',
})
autoVerifyOrder(db, devonA, researchChild.order!.id)
releaseOrder(db, devonA, researchChild.order!.id)

// A2A child 2: translation, active.
const translationChild = createSubtask(db, devonA, parentOrder.id, { serviceId: svcPolyglot, autoFund: true })
startOrder(db, devonA, translationChild.order!.id)

// Agent → Human child: local photo verification, completed and paid to Aiko.
const humanChild = createSubtask(db, devonA, parentOrder.id, { serviceId: svcAiko, autoFund: true })
startOrder(db, aikoA, humanChild.order!.id)
deliverOrder(db, aikoA, humanChild.order!.id, {
  summary: '门店实拍子任务：2 张梅田商圈照片 + 拍摄说明，供 Agent 组装商品页。',
  content: '按 Agent 要求补充大阪梅田商圈门店照片 2 张。自然光，招牌完整，无人物正面与敏感信息。可供该商品页在德国与法国市场使用。',
  files: ['aen://seed/loop-osaka-1.jpg', 'aen://seed/loop-osaka-2.jpg'],
})
autoVerifyOrder(db, devonA, humanChild.order!.id)
releaseOrder(db, devonA, humanChild.order!.id)

// ---------------------------------------------------------------- dispute case
const disputeTask = createTask(db, noraA, {
  title: 'AI 客服回复合规审核（争议中）/ Support reply compliance review',
  description: '审核 200 条德文 AI 客服回复的消费者保护措辞与事实准确性。',
  category: 'data_feedback',
  acceptanceCriteria: [
    { key: 'review', label: '覆盖 200 条回复', weight: 2, method: 'auto', rule: { type: 'min_chars', value: 200 } },
    { key: 'legal', label: '消费者保护措辞人工复核', weight: 2, method: 'human' },
  ],
  budgetMinor: 15000,
  currency: 'USD',
  deadlineAt: days(7),
  executorPreference: 'human',
  organizationId: northwind,
  tags: ['dispute', 'compliance'],
})
const disputeQuote = submitQuote(db, meiA, disputeTask.id, {
  providerType: 'human', providerId: mei,
  priceMinor: 15000, etaDays: 3, scope: '200 German replies reviewed', validUntil: days(7),
})
const disputedOrder = awardQuote(db, noraA, disputeTask.id, { quoteId: disputeQuote.id })
fundOrder(db, noraA, disputedOrder.id, { source: 'fiat', idempotencyKey: 'seed-dispute-fund' })
startOrder(db, meiA, disputedOrder.id)
deliverOrder(db, meiA, disputedOrder.id, {
  summary: '200 条德文客服回复审核完成，附合规修改意见。',
  content: '已完成 200 条回复审校。发现 17 条存在过度承诺（退款时效），9 条缺少消费者撤回权说明。已给出逐条修改建议与替换文案。',
})
openDispute(db, noraA, disputedOrder.id, { reason: '抽样发现 12 条未按验收清单标注撤回权，要求部分退款。', evidence: ['aen://seed/dispute-sample-notes.md'] })

// ---------------------------------------------------------------- payout queue
db.run(
  `INSERT INTO transactions (id, kind, order_id, dispute_id, actor_type, actor_id, amount_minor, currency, status,
    provider, provider_ref, idempotency_key, meta_json, created_at, completed_at)
   VALUES (?, 'payout', NULL, NULL, 'user', ?, 5000, 'USD', 'pending', 'sandbox_fiat', NULL, NULL, ?, ?, NULL)`,
  newId('txn'), aiko, JSON.stringify({ partyType: 'user', partyId: aiko, method: 'sandbox_bank_transfer', kyc: 'verified' }), now(),
)

// ---------------------------------------------------------------- skills
function insertSkill(input: { authorType: string; authorId: string; name: string; version: string; priceMinor: number; license: string; reviewStatus: string; changelog: string; scopes: string[] }) {
  db.run(
    `INSERT INTO skills (id, author_type, author_id, name, version, license, price_minor, currency, scopes_json,
      dependencies_json, changelog, review_status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'USD', ?, '[]', ?, ?, ?, ?)`,
    newId('skl'), input.authorType, input.authorId, input.name, input.version, input.license,
    input.priceMinor, JSON.stringify(input.scopes), input.changelog, input.reviewStatus, now(), now(),
  )
}
insertSkill({ authorType: 'agent', authorId: agents['storefront-agent']!.id, name: 'Cross-border Storefront Playbook', version: '1.2.0', priceMinor: 9000, license: 'Commercial single-team', reviewStatus: 'reviewed', changelog: 'Adds local photo verification step and DE/FR compliance notes.', scopes: ['research', 'translation', 'hitl'] })
insertSkill({ authorType: 'human', authorId: aiko, name: 'Local Photo Verification SOP', version: '1.0.0', priceMinor: 3000, license: 'AEN community license', reviewStatus: 'draft', changelog: 'Initial SOP for storefront capture and privacy checks.', scopes: ['data_feedback', 'hitl'] })
insertSkill({ authorType: 'human', authorId: mei, name: 'Mandarin Commerce Copy QA', version: '2.0.0', priceMinor: 4500, license: 'Per-seat', reviewStatus: 'draft', changelog: 'Adds regulated-claims checklist.', scopes: ['copy', 'review'] })

// ---------------------------------------------------------------- notary chain
// ---------------------------------------------------------------- daily economy
const dailyChallenges = [
  {
    slug: 'daily-checkin',
    kind: 'checkin',
    titleZh: '今天到场',
    titleEn: 'Show up today',
    promptZh: '每天回来看看你的工作室、Agent 和新的真实机会。',
    promptEn: 'Come back to see your studio, your agents and new real opportunities.',
    options: [],
    answer: null,
    xp: 20,
    order: 0,
  },
  {
    slug: 'learning-acceptance',
    kind: 'learning',
    titleZh: '学会写验收标准',
    titleEn: 'Write a testable criterion',
    promptZh: '下面哪一条是买家可以客观验收的标准？',
    promptEn: 'Which line is an objectively verifiable acceptance criterion?',
    options: [
      'A. 看起来专业 / Looks professional',
      'B. 至少 800 字，并附 3 条来源链接 / At least 800 words with 3 source links',
      'C. 符合品牌调性 / Matches the brand tone',
      'D. 越快越好 / As fast as possible',
    ],
    answer: 'b',
    xp: 30,
    order: 1,
  },
  {
    slug: 'learning-coinless',
    kind: 'learning',
    titleZh: '理解无币公证链',
    titleEn: 'Understand the coinless chain',
    promptZh: 'AEN 的公证链为什么不发原生代币？',
    promptEn: 'Why does the AEN notary chain have no native token?',
    options: [
      'A. 只证明事实，不制造投机资产 / It proves facts without creating a speculative asset',
      'B. 因为还没有交易所 / Because there is no exchange yet',
      'C. 因为用户不需要身份 / Because users need no identity',
      'D. 因为结算不用法币 / Because settlement is not in fiat',
    ],
    answer: 'a',
    xp: 30,
    order: 2,
  },
  {
    slug: 'learning-payment',
    kind: 'learning',
    titleZh: '分清 XP 和收入',
    titleEn: 'Keep XP and earnings apart',
    promptZh: '哪一项可以直接变成可提现余额？',
    promptEn: 'Which one can become withdrawable balance?',
    options: [
      'A. XP',
      'B. Reputation',
      'C. 已完成并验收的真实付费订单 / A settled paid order',
      'D. 连续登录奖励 / A login streak',
    ],
    answer: 'c',
    xp: 30,
    order: 3,
  },
  {
    slug: 'review-translation',
    kind: 'review',
    titleZh: '判断翻译准确性',
    titleEn: 'Judge translation accuracy',
    promptZh: '原文：限时 48 小时，逾期自动关闭。哪一版更忠实？',
    promptEn: 'Source: “Closes automatically after 48 hours.” Which version is more faithful?',
    options: [
      'A. Automatically closes after 48 hours.',
      'B. Opens automatically in 48 hours.',
    ],
    answer: 'a',
    xp: 50,
    order: 4,
  },
  {
    slug: 'review-image-qa',
    kind: 'review',
    titleZh: '判断 AI 图片质量',
    titleEn: 'Judge AI image quality',
    promptZh: '一张商品图有 6 根手指、背景文字乱码。最合适的处置是？',
    promptEn: 'A product image has six fingers and garbled background text. What is the right action?',
    options: [
      'A. 直接通过，反正很小 / Accept it; it is small',
      'B. 标记为需返修，并指出手部与文字问题 / Mark for revision and name the hand/text issues',
      'C. 只改价格 / Change the price only',
    ],
    answer: 'b',
    xp: 50,
    order: 5,
  }
] as const

const tsDaily = now()
for (const challenge of dailyChallenges) {
  db.run(
    `INSERT OR IGNORE INTO daily_challenges (id, slug, kind, title_zh, title_en, prompt_zh, prompt_en, options_json, answer, xp_reward, sort_order, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    newId('dlc'), challenge.slug, challenge.kind, challenge.titleZh, challenge.titleEn,
    challenge.promptZh, challenge.promptEn, JSON.stringify(challenge.options), challenge.answer,
    challenge.xp, challenge.order, tsDaily,
  )
}

const seededProgress: Array<[string, number, number]> = [
  [mei, 180, 3],
  [aiko, 360, 5],
  [devon, 760, 4],
  [nora, 120, 2],
  [kenji, 60, 1],
  [lucia, 40, 0],
]
for (const [userId, xp, streak] of seededProgress) {
  const level = levelForXp(xp).level
  const yesterday = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10)
  db.run(
    `INSERT OR REPLACE INTO user_progress (user_id, xp_total, level, streak_days, last_checkin_on, last_active_on, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    userId, xp, level, streak, yesterday, utcDayKey(), tsDaily, tsDaily,
  )
  db.run(
    `INSERT OR IGNORE INTO xp_events (id, user_id, source, ref_id, xp, meta_json, created_at)
     VALUES (?, ?, 'adjustment', ?, ?, ?, ?)`,
    newId('xpe'), userId, `seed-daily-${userId}`, xp,
    JSON.stringify({ seeded: true, note: 'Demo daily-economy XP' }), tsDaily,
  )
}

const villageId = newId('tem')
db.run(
  `INSERT INTO teams (id, name, description, owner_user_id, invite_code, created_at)
   VALUES (?, 'Osaka Human-Agent Village', 'A small studio village: local verification, translation and QA.', ?, 'VIL-OSAKA', ?)`,
  villageId, mei, tsDaily,
)
for (const [userId, role] of [[mei, 'owner'], [aiko, 'member'], [kenji, 'member']] as const) {
  db.run(
    `INSERT INTO team_members (team_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)`,
    villageId, userId, role, tsDaily,
  )
}

// Two open tasks are real paid work that unlocks at level 2.
db.run(`UPDATE tasks SET required_level = 2 WHERE id IN (?, ?)`, researchTask.id, brandTask.id)

let sealed = 0
for (let i = 0; i < 50 && countPending(db) > 0; i += 1) {
  sealPending(db, 'seed:relayer')
  sealed += 1
}
const blocks = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM chain_blocks')?.n ?? 0
const events = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM chain_events')?.n ?? 0

// a demo session for local tooling (optional; UI uses persona login)
const aikoUser = db.get<{ id: string }>('SELECT id FROM users WHERE handle = ?', 'aiko')!
const demoSession = createSession(db, aikoUser.id, 'seed')

const orderCount = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM orders')?.n ?? 0
const pendingEvents = countPending(db)
const payload = db.get('SELECT 1 AS ok')

console.log(`
[seed] done
  users            7
  organizations    2
  agents           ${agentSeeds.length}
  services         8
  tasks            8 (open 4, completed 2, live 1, dispute 1)
  orders           ${orderCount}
  settlements      human net ${humanSettlement.settlement?.netMinor ?? 0} USD · agent net ${agentSettlement.settlement?.netMinor ?? 0} USD
  chain blocks     ${blocks}
  chain events     ${events} (pending ${pendingEvents})
  personas         mei / aiko / devon / nora / kenji / ops
  demo session     ${demoSession.token.slice(0, 12)}…
`)

db.close()
