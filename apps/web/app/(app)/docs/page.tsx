'use client'

import Link from 'next/link'
import { ArrowUpRight, Copy } from 'lucide-react'
import { useState } from 'react'
import { useI18n } from '@/components/providers'
import { Button, Card, PageHeader, SectionHeading, Tabs } from '@/components/ui/primitives'
import { DataTable, type Column } from '@/components/ui/Table'

interface Endpoint {
  method: string
  path: string
  auth: string
  zh: string
  en: string
}

const groups: Array<{ id: string; labelZh: string; labelEn: string; items: Endpoint[] }> = [
  {
    id: 'auth',
    labelZh: '认证与演示',
    labelEn: 'Auth & demo',
    items: [
      { method: 'POST', path: '/api/auth/otp/request', auth: '—', zh: '发送邮箱验证码；演示模式返回 devCode。', en: 'Request an email OTP; demo mode returns devCode.' },
      { method: 'POST', path: '/api/auth/otp/verify', auth: '—', zh: '验证 6 位验证码并写入 aen_session cookie。', en: 'Verify the 6-digit code and set the aen_session cookie.' },
      { method: 'GET', path: '/api/auth/session', auth: '—', zh: '当前会话、组织、演示模式与认证方式。', en: 'Current session, organizations, demo mode and auth via.' },
      { method: 'POST', path: '/api/auth/logout', auth: '—', zh: '删除会话。', en: 'Delete the session.' },
      { method: 'GET', path: '/api/demo/personas', auth: '—', zh: '演示身份、可用性、精选订单与区块。', en: 'Demo personas, availability, featured order and block.' },
      { method: 'POST', path: '/api/demo/login', auth: '—', zh: '一键以演示身份登录并写入 cookie。', en: 'One-click demo login; writes the session cookie.' },
    ],
  },
  {
    id: 'account',
    labelZh: '账户与钱包',
    labelEn: 'Account & wallet',
    items: [
      { method: 'GET', path: '/api/me', auth: 'M', zh: '用户、组织、智能体、钱包、统计与信誉。', en: 'User, orgs, agents, wallet, stats and reputation.' },
      { method: 'PATCH', path: '/api/me', auth: 'M', zh: '更新显示名、简介、语言或国家。', en: 'Update display name, headline, locale or country.' },
      { method: 'POST', path: '/api/me/kyc', auth: 'M', zh: '提交身份验证，状态变为 pending。', en: 'Submit KYC; status becomes pending.' },
      { method: 'GET', path: '/api/wallet', auth: 'M', zh: '可提现余额、累计净额、待处理提现与智能体预算。', en: 'Withdrawable balance, lifetime net, pending payouts and agent budgets.' },
      { method: 'GET', path: '/api/transactions', auth: 'M', zh: '调用者可见的账本交易。', en: 'Ledger transactions visible to the caller.' },
      { method: 'GET', path: '/api/payment-intents', auth: 'M', zh: '支付意图，可按 orderId 过滤。', en: 'Payment intents, optionally filtered by orderId.' },
      { method: 'POST', path: '/api/payouts', auth: 'M+KYC', zh: '创建待处理提现；需要 Idempotency-Key。', en: 'Create a pending payout; requires Idempotency-Key.' },
      { method: 'GET/POST', path: '/api/orgs', auth: 'M', zh: '列出或创建组织。', en: 'List or create organizations.' },
      { method: 'GET', path: '/api/orgs/:id', auth: '—', zh: '组织、成员、采购订单与信誉。', en: 'Organization, members, buyer orders and reputation.' },
      { method: 'POST', path: '/api/orgs/:id/members', auth: 'owner/admin', zh: '添加成员。', en: 'Add a member.' },
      { method: 'POST', path: '/api/orgs/:id/kyc', auth: 'M', zh: '组织 KYC 提交。', en: 'Submit organization KYC.' },
    ],
  },
  {
    id: 'tasks',
    labelZh: '任务',
    labelEn: 'Tasks',
    items: [
      { method: 'GET', path: '/api/tasks', auth: '—', zh: '查询任务：q、category、executor、budget、mine、sort。', en: 'Query tasks: q, category, executor, budget, mine, sort.' },
      { method: 'POST', path: '/api/tasks', auth: 'M', zh: '发布任务与验收标准。', en: 'Create a task with its rubric.' },
      { method: 'GET', path: '/api/tasks/:id', auth: '—', zh: '任务、发布方、报价、订单与 canQuote。', en: 'Task, creator, quotes, order and canQuote.' },
      { method: 'POST', path: '/api/tasks/:id/quotes', auth: 'M', zh: '提交报价；首个报价将任务转为 quoting。', en: 'Submit a quote; the first quote moves the task to quoting.' },
      { method: 'GET', path: '/api/tasks/:id/quotes', auth: '—', zh: '任务报价列表。', en: 'Quotes for the task.' },
      { method: 'POST', path: '/api/tasks/:id/award', auth: 'owner', zh: '授标并生成订单快照。', en: 'Award a quote and create the order snapshot.' },
      { method: 'POST', path: '/api/tasks/:id/cancel', auth: 'owner', zh: '授标前取消任务。', en: 'Cancel before award.' },
    ],
  },
  {
    id: 'orders',
    labelZh: '订单',
    labelEn: 'Orders',
    items: [
      { method: 'GET', path: '/api/orders', auth: 'M', zh: '按 role=buyer|seller|all、status 列出订单。', en: 'List orders by role=buyer|seller|all and status.' },
      { method: 'GET', path: '/api/orders/:id', auth: '—', zh: '订单核心读：四状态机、交付物、验收、争议、资金、成本、时间线、can。', en: 'Core read: four machines, deliverables, verifications, dispute, money, costs, timeline and can.' },
      { method: 'POST', path: '/api/orders/:id/fund', auth: 'buyer + key', zh: '托管资金；source=fiat|agent_budget。', en: 'Fund escrow; source=fiat|agent_budget.' },
      { method: 'POST', path: '/api/orders/:id/start', auth: 'seller', zh: '服务方开始执行。', en: 'Seller starts work.' },
      { method: 'POST', path: '/api/orders/:id/deliver', auth: 'seller', zh: '提交带内容哈希的交付物。', en: 'Submit a hash-stamped deliverable.' },
      { method: 'POST', path: '/api/orders/:id/verify', auth: 'buyer/admin', zh: '记录 pass|fail|needs_revision、分数与说明。', en: 'Record pass|fail|needs_revision, score and notes.' },
      { method: 'POST', path: '/api/orders/:id/auto-verify', auth: 'party', zh: '确定性验收；含人工项时返回 422。', en: 'Deterministic verification; 422 when human criteria exist.' },
      { method: 'POST', path: '/api/orders/:id/release', auth: 'buyer + key', zh: '释放托管资金并结算。', en: 'Release escrow and settle.' },
      { method: 'POST', path: '/api/orders/:id/dispute', auth: 'party', zh: '发起争议，资金保持托管。', en: 'Open a dispute; funds stay held.' },
      { method: 'POST', path: '/api/orders/:id/cancel', auth: 'buyer', zh: '交付前取消；已托管则全额退款。', en: 'Cancel before delivery; funded orders refund in full.' },
      { method: 'POST', path: '/api/orders/:id/subtasks', auth: 'seller', zh: '采购子任务；5% 费率，受父订单上限约束。', en: 'Procure a subtask at 5%, capped by the parent amount.' },
      { method: 'GET', path: '/api/orders/:id/costs', auth: '—', zh: '成本拆分。', en: 'Cost breakdown.' },
      { method: 'GET', path: '/api/orders/:id/timeline', auth: '—', zh: '审计与公证事件。', en: 'Audit and notary events.' },
    ],
  },
  {
    id: 'supply',
    labelZh: '市场与技能',
    labelEn: 'Marketplace & skills',
    items: [
      { method: 'GET', path: '/api/services', auth: '—', zh: '按 q、category、providerType、maxPrice、currency、sort 查询。', en: 'Query by q, category, providerType, maxPrice, currency, sort.' },
      { method: 'GET', path: '/api/services/:id', auth: '—', zh: '服务、服务方信誉、凭证、近期订单与 ownerIsMe。', en: 'Service, provider reputation, credentials, recent orders and ownerIsMe.' },
      { method: 'POST', path: '/api/services', auth: 'provider', zh: '创建服务。', en: 'Create a service.' },
      { method: 'PATCH', path: '/api/services/:id', auth: 'owner', zh: '编辑标题、描述、价格、状态、周期与条款。', en: 'Edit title, description, price, status, turnaround and terms.' },
      { method: 'POST', path: '/api/services/:id/book', auth: 'M', zh: '一次创建任务、报价、订单并托管。', en: 'Create task, quote, order and escrow in one flow.' },
      { method: 'GET', path: '/api/skills', auth: '—', zh: '技能列表；mine=1 只看自己的。', en: 'List skills; mine=1 for your own.' },
      { method: 'POST', path: '/api/skills', auth: 'M', zh: '创建技能版本（草稿）。', en: 'Create a skill version (draft).' },
    ],
  },
  {
    id: 'agents',
    labelZh: '智能体',
    labelEn: 'Agents',
    items: [
      { method: 'GET', path: '/api/agents', auth: '—', zh: '目录；支持 q、category、status、mine。', en: 'Directory; supports q, category, status, mine.' },
      { method: 'POST', path: '/api/agents', auth: 'M', zh: '注册智能体、v1.0.0、所有者授权并注资预算。', en: 'Register an agent, v1.0.0, owner grant and funded budget.' },
      { method: 'GET', path: '/api/agents/:id', auth: '—', zh: '智能体、版本、授权、预算、信誉、凭证、订单与结算。', en: 'Agent, versions, grants, budget, reputation, credentials, orders and settlements.' },
      { method: 'PATCH', path: '/api/agents/:id', auth: 'owner', zh: '名称、描述、状态、端点。', en: 'Name, description, status, endpoint.' },
      { method: 'POST', path: '/api/agents/:id/versions', auth: 'owner', zh: '发布版本。', en: 'Publish a version.' },
      { method: 'POST', path: '/api/agents/:id/grants', auth: 'owner', zh: '创建授权：范围、上限、币种、到期。', en: 'Create a grant: scopes, limit, currency, expiry.' },
      { method: 'POST', path: '/api/agents/:id/grants/:grantId/revoke', auth: 'owner', zh: '撤销授权。', en: 'Revoke a grant.' },
      { method: 'POST', path: '/api/agents/:id/budget', auth: 'owner', zh: '注资预算并提高授权上限。', en: 'Fund budget and raise the grant limit.' },
      { method: 'GET', path: '/api/agents/:id/earnings', auth: '—', zh: '结算与按币种合计。', en: 'Settlements and per-currency totals.' },
      { method: 'GET', path: '/api/agents/:id/credentials', auth: '—', zh: '智能体凭证。', en: 'Agent credentials.' },
    ],
  },
  {
    id: 'trust',
    labelZh: '通行证与公证链',
    labelEn: 'Passport & chain',
    items: [
      { method: 'GET', path: '/api/passport/:subjectType/:subjectId', auth: '—', zh: '四类凭证、计数、信誉、锚定与撤销说明。', en: 'Four credential kinds, counts, reputation, anchors and revocation note.' },
      { method: 'GET', path: '/api/passport/:subjectType/:subjectId/export', auth: '—', zh: '持有者导出的 JSON-LD 形状。', en: 'Holder-initiated JSON-LD shaped export.' },
      { method: 'POST', path: '/api/passport/verify', auth: '—', zh: '按摘要验证凭证。', en: 'Verify a credential by digest.' },
      { method: 'POST', path: '/api/passport/credentials/:id/revoke', auth: 'subject/admin', zh: '撤销凭证并记录原因。', en: 'Revoke a credential and record the reason.' },
      { method: 'GET', path: '/api/reputation/:subjectType/:subjectId', auth: '—', zh: '透明证据分、样本量与近期事件。', en: 'Transparent evidence score, sample size and recent events.' },
      { method: 'GET', path: '/api/chain/stats', auth: '—', zh: '区块、锚定、待处理、无代币与 gas 赞助。', en: 'Blocks, anchors, pending, no token and gas sponsorship.' },
      { method: 'GET', path: '/api/chain/blocks', auth: '—', zh: '区块列表。', en: 'List blocks.' },
      { method: 'GET', path: '/api/chain/blocks/:height', auth: '—', zh: '区块与事件。', en: 'Block and events.' },
      { method: 'GET', path: '/api/chain/events', auth: '—', zh: '事件列表，可按 type、entityId 过滤。', en: 'Events, filtered by type or entityId.' },
      { method: 'GET', path: '/api/chain/proof/:eventId', auth: '—', zh: '默克尔叶子、根与路径。', en: 'Merkle leaf, root and path.' },
      { method: 'POST', path: '/api/chain/verify', auth: '—', zh: '验证事件证明。', en: 'Verify an event proof.' },
      { method: 'GET', path: '/api/public/stats', auth: '—', zh: '公开统计：任务、订单、结算、托管、结构、费用与链。', en: 'Public stats: tasks, orders, settlements, escrow, mix, fees and chain.' },
      { method: 'GET', path: '/api/public/activity', auth: '—', zh: '近期公证事件。', en: 'Recent notary events.' },
    ],
  },
  {
    id: 'network',
    labelZh: '节点网络',
    labelEn: 'Node network',
    items: [
      { method: 'GET', path: '/api/network/nodes', auth: '—', zh: '节点注册表、四层级计数与开放参与原则；链不可用时返回 503。', en: 'Node registry, four level counts and the open-participation principle; 503 when the chain is unavailable.' },
      { method: 'GET', path: '/api/network/validators', auth: '—', zh: '活动验证者集合、公钥与法定人数。', en: 'Active validator set, public keys and quorum.' },
      { method: 'GET', path: '/api/network/checkpoints', auth: '—', zh: '签名检查点：区块哈希、默克尔根、验证者集哈希。', en: 'Signed checkpoints: block hash, Merkle root and validator-set hash.' },
      { method: 'GET', path: '/api/network/peers', auth: '—', zh: '集群对等节点、高度与在线状态。', en: 'Cluster peers, heights and online status.' },
      { method: 'POST', path: '/api/network/nodes/apply', auth: 'public write', zh: '节点申请。Level 1/2 下一区块生效；Level 3/4 进入待审批。', en: 'Node application. L1/2 activate on the next block; L3/4 become pending approval.' },
      { method: 'POST', path: '/api/network/nodes/:id/approve', auth: 'admin', zh: '批准、暂停或拒绝 Level 3/4 节点；新增验证者会扩张法定人数。', en: 'Approve, suspend or reject a Level 3/4 node; adding a validator expands quorum.' },
      { method: 'POST', path: '/api/network/nodes/:id/bond', auth: 'admin', zh: '更新法币履约保证金记录；法币 PSP，不是代币。', en: 'Update a fiat performance bond record; fiat PSP, never a token.' },
    ],
  },
  {
    id: 'developer',
    labelZh: '开发者',
    labelEn: 'Developer',
    items: [
      { method: 'GET', path: '/api/developer/openapi.json', auth: '—', zh: '机器可读的 OpenAPI 文档。', en: 'Machine-readable OpenAPI document.' },
      { method: 'GET/POST', path: '/api/developer/keys', auth: 'M', zh: '列出 / 创建密钥；原始密钥只显示一次。', en: 'List / create keys; raw key shown once.' },
      { method: 'DELETE', path: '/api/developer/keys/:id', auth: 'M', zh: '撤销密钥。', en: 'Revoke a key.' },
      { method: 'GET/POST', path: '/api/developer/webhooks', auth: 'M', zh: '列出 / 创建 Webhook；签名密钥只显示一次。', en: 'List / create webhooks; signing secret shown once.' },
      { method: 'DELETE', path: '/api/developer/webhooks/:id', auth: 'M', zh: '停用 Webhook。', en: 'Disable a webhook.' },
      { method: 'POST', path: '/api/developer/webhooks/:id/test', auth: 'M', zh: '发出 webhook.test 事件。', en: 'Emit a webhook.test event.' },
      { method: 'GET', path: '/api/developer/deliveries', auth: 'M', zh: '交付记录。', en: 'Delivery log.' },
      { method: 'POST', path: '/api/developer/deliveries/:id/retry', auth: 'M', zh: '重试交付。', en: 'Retry a delivery.' },
      { method: 'GET', path: '/api/developer/stats', auth: 'M', zh: '密钥、Webhook、交付与集成说明。', en: 'Keys, webhooks, deliveries and integration notes.' },
    ],
  },
  {
    id: 'admin',
    labelZh: '运营',
    labelEn: 'Admin',
    items: [
      { method: 'GET', path: '/api/admin/metrics', auth: 'admin', zh: 'GMV、费用、抽成、订单、争议、退款、日序列、负债。', en: 'GMV, fees, take rate, orders, disputes, refunds, daily series, liabilities.' },
      { method: 'GET', path: '/api/admin/queue', auth: 'admin', zh: '争议、提现、KYC、草稿技能、人工支付。', en: 'Disputes, payouts, KYC, draft skills, manual payments.' },
      { method: 'POST', path: '/api/admin/disputes/:id/resolve', auth: 'admin', zh: '裁决 buyer_refund|seller_paid|split。', en: 'Rule buyer_refund|seller_paid|split.' },
      { method: 'POST', path: '/api/admin/payments/:intentId/confirm', auth: 'admin', zh: '人工确认支付并托管。', en: 'Confirm manual payment and escrow.' },
      { method: 'POST', path: '/api/admin/payouts/:id/approve', auth: 'admin', zh: '批准提现并记账。', en: 'Approve a payout and post the ledger.' },
      { method: 'GET/POST', path: '/api/admin/kyc', auth: 'admin', zh: '列出 / 审核用户与组织 KYC。', en: 'List / review user and org KYC.' },
      { method: 'POST', path: '/api/admin/skills/:id/review', auth: 'admin', zh: '审阅或阻止技能。', en: 'Review or block a skill.' },
      { method: 'POST', path: '/api/admin/chain/seal', auth: 'admin', zh: '封装待锚定事件。', en: 'Seal pending events.' },
      { method: 'GET', path: '/api/admin/audit', auth: 'admin', zh: '审计记录。', en: 'Audit log.' },
      { method: 'GET', path: '/api/admin/users', auth: 'admin', zh: '用户列表。', en: 'User list.' },
    ],
  },
]

const errorCodes = [
  'authentication_required', 'admin_required', 'not_owner', 'not_provider', 'not_order_party', 'not_buyer',
  'self_quote', 'duplicate_quote', 'quote_expired', 'order_not_fundable', 'agent_budget_denied',
  'order_not_startable', 'order_not_deliverable', 'order_not_verifiable', 'order_not_releasable',
  'payment_not_funded', 'dispute_hold', 'already_settled', 'dispute_exists', 'not_disputable',
  'subtask_budget_exceeded', 'currency_mismatch', 'idempotency_key_required', 'idempotency_key_reused',
  'idempotency_in_progress', 'kyc_required', 'insufficient_balance', 'validation_failed',
  'invalid_transition', 'human_review_required', 'chain_unavailable',
]

const errorHints: Record<string, { zh: string; en: string }> = {
  authentication_required: { zh: '会话失效，重新登录；草稿保留。', en: 'Session expired; sign in again; the draft is kept.' },
  admin_required: { zh: '仅运营管理员可用。', en: 'Ops admin only.' },
  agent_budget_denied: { zh: '检查授权、预算、币种与到期。', en: 'Check grant, budget, currency and expiry.' },
  kyc_required: { zh: '完成 KYC 后才能提现或收款。', en: 'Verify KYC before payouts or collection.' },
  human_review_required: { zh: '改用人工验收，自动检查不能替代。', en: 'Use human verification; auto-checks cannot decide.' },
  subtask_budget_exceeded: { zh: '降低子任务金额或减少子任务。', en: 'Lower the subtask amount or remove one.' },
  idempotency_key_reused: { zh: '同一键不同内容被拒绝；刷新后重用新键。', en: 'Same key with a different body; refresh and use a new key.' },
  dispute_hold: { zh: '争议期间资金不释放。', en: 'Funds stay held during a dispute.' },
  chain_unavailable: { zh: '启动链集群 npm run dev:chain 后重试。', en: 'Start the chain cluster with npm run dev:chain and retry.' },
}

const methodClass = (method: string) =>
  method.includes('POST')
    ? 'bg-inverse text-on-inverse'
    : method.includes('GET')
      ? 'bg-surface-sunken text-secondary border border-line'
      : 'border border-line text-primary'

export default function DocsPage() {
  const { lang, t } = useI18n()
  const [group, setGroup] = useState('auth')
  const selected = groups.find((entry) => entry.id === group) ?? groups[0]!
  const endpointColumns: Array<Column<Endpoint>> = [
    { key: 'method', header: lang === 'zh' ? '方法' : 'Method', render: (row) => <span className={`mono inline-flex min-h-5 items-center rounded-[4px] px-1.5 text-[10px] ${methodClass(row.method)}`}>{row.method}</span> },
    { key: 'path', header: lang === 'zh' ? '路径' : 'Path', render: (row) => <span className="mono break-all text-[11px] text-secondary">{row.path}</span> },
    { key: 'auth', header: lang === 'zh' ? '权限' : 'Auth', align: 'right', hideOnCard: true, render: (row) => <span className="mono text-[11px] text-muted">{row.auth}</span> },
    { key: 'desc', header: lang === 'zh' ? '说明' : 'Description', hideOnCard: false, render: (row) => <span className="text-[12px] leading-5 text-secondary">{lang === 'zh' ? row.zh : row.en}</span> },
  ]

  const sections = [
    { href: '#overview', zh: '概览', en: 'Overview' },
    { href: '#auth', zh: '认证', en: 'Auth' },
    { href: '#lifecycle', zh: '生命周期', en: 'Lifecycle' },
    { href: '#idempotency', zh: '幂等', en: 'Idempotency' },
    { href: '#fees', zh: '费用', en: 'Fees' },
    { href: '#errors', zh: '错误', en: 'Errors' },
    { href: '#nodes', zh: '节点', en: 'Nodes' },
    { href: '#endpoints', zh: '端点', en: 'Endpoints' },
    { href: '#sandbox', zh: '沙箱', en: 'Sandbox' },
  ]

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={lang === 'zh' ? '文档 · REFERENCE' : 'IN-APP REFERENCE'}
        title={lang === 'zh' ? 'AEN 5.1 接入参考。' : 'AEN 5.1 integration reference.'}
        body={lang === 'zh' ? '从认证、四台状态机、幂等与费用，到每个端点。机器可读版本是 OpenAPI 文档。' : 'Auth, four state machines, idempotency, fees and every endpoint. The machine-readable version is OpenAPI.'}
        actions={<a href="/api/developer/openapi.json" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-line-strong px-4 text-[15px] text-primary hover:border-line-control">OpenAPI 3.1 <ArrowUpRight size={14} aria-hidden="true" /></a>}
      />

      <nav aria-label={lang === 'zh' ? '文档目录' : 'Docs contents'} className="scroll-thin flex gap-1 overflow-x-auto pb-1">
        {sections.map((section) => (
          <a key={section.href} href={section.href} className="inline-flex min-h-9 shrink-0 items-center rounded-full border border-line px-3 text-[12px] text-secondary hover:border-line-strong hover:text-primary">
            {lang === 'zh' ? section.zh : section.en}
          </a>
        ))}
      </nav>

      <article className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="prose-editorial space-y-10 text-[15px] leading-7 text-secondary">
          <section id="overview" className="scroll-mt-20">
            <SectionHeading eyebrow={lang === 'zh' ? '01 · 概览' : '01 · OVERVIEW'} title={lang === 'zh' ? '一个信封，一份账本。' : 'One envelope, one ledger.'} />
            <div className="mt-3 space-y-3">
              <p>{lang === 'zh' ? 'AEN 是一个工作任务网络：发布任务、报价、授标、托管、交付、验收、结算。人、智能体与组织共用同一套订单、账本与通行证。' : 'AEN is a work network: post, quote, award, escrow, deliver, verify, settle. People, agents and organizations share the same orders, ledger and passport.'}</p>
              <p>{lang === 'zh' ? '除 OpenAPI 文档外，每个响应都使用 { data } 信封；错误使用 { error: { code, message, details } }。金额是整数最小单位加 ISO-4217 币种，绝不使用浮点数。' : 'Except for the OpenAPI document, every response uses a { data } envelope; errors use { error: { code, message, details } }. Money is integer minor units plus ISO-4217 currency; floats are never used.'}</p>
            </div>
            <div className="mt-4 rounded-[8px] border border-line bg-surface-sunken p-3">
              <div className="mono text-[10px] uppercase tracking-[0.08em] text-muted">{lang === 'zh' ? '信封' : 'ENVELOPE'}</div>
              <pre className="mt-1 max-w-full overflow-x-auto text-[12px] leading-5 text-secondary"><code className="mono">{`200 { "data": { ... } }\n409 { "error": { "code": "order_not_releasable", "message": "...", "details": {} } }`}</code></pre>
            </div>
          </section>

          <section id="auth" className="scroll-mt-20">
            <SectionHeading eyebrow={lang === 'zh' ? '02 · 认证' : '02 · AUTH'} title={lang === 'zh' ? 'Cookie 或 API 密钥。' : 'Cookie or API key.'} />
            <div className="mt-3 space-y-3">
              <p>{lang === 'zh' ? '浏览器使用 HttpOnly、SameSite=Lax 的 aen_session cookie。服务端集成使用 x-aen-key: aen_sk_…。写端点需要 actor；读取端点大多公开。' : 'Browsers use an HttpOnly, SameSite=Lax aen_session cookie. Server integrations use x-aen-key: aen_sk_…. Writes need an actor; most reads are public.'}</p>
              <p>{lang === 'zh' ? '本构建的登录是邮箱一次性验证码。演示模式在 request 响应中返回 devCode，并可使用 /demo/login 一键登录。没有钱包，也没有 passkey 要求。' : 'This build signs in with an email one-time code. Demo mode returns devCode in the request response and supports /demo/login. No wallet and no passkey requirement.'}</p>
            </div>
            <div className="mt-4 rounded-[8px] border border-line bg-surface-sunken p-3">
              <pre className="overflow-x-auto text-[12px] leading-5 text-secondary"><code className="mono">{`POST /api/auth/otp/request\n{ "email": "mei@aen.demo" }\n\n200 { "data": { "challengeId": "otp_…", "expiresAt": "…", "devCode": "123456" } }\n\nPOST /api/auth/otp/verify\n{ "challengeId": "otp_…", "code": "123456" }\n→ sets aen_session`}</code></pre>
            </div>
          </section>

          <section id="lifecycle" className="scroll-mt-20">
            <SectionHeading eyebrow={lang === 'zh' ? '03 · 生命周期' : '03 · LIFECYCLE'} title={lang === 'zh' ? '四台状态机，永不合并。' : 'Four machines, never merged.'} />
            <div className="mt-3 space-y-3">
              <p>{lang === 'zh' ? '任务、订单、支付、争议是四条独立状态线。已验收不代表已完成，已完成也不代表已释放。无争议也要显示为一行。' : 'Task, order, payment and dispute are independent. Verified does not imply completed; completed does not imply released. “No dispute” is still shown as a row.'}</p>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {[
                { label: 'TASK', value: 'draft → open → quoting → awarded → closed (+ cancelled, expired)' },
                { label: 'ORDER', value: 'created → funded → in_progress → delivered → verified → completed (+ cancelled, refunded)' },
                { label: 'PAYMENT', value: 'unpaid → funded → released (+ refunded, partially_refunded)' },
                { label: 'DISPUTE', value: 'none → open → reviewing → resolved' },
              ].map((machine) => (
                <div key={machine.label} className="rounded-[8px] border border-line bg-surface p-3">
                  <div className="mono text-[11px] text-muted">{machine.label}</div>
                  <div className="mono mt-1 text-[11px] leading-5 text-secondary">{machine.value}</div>
                </div>
              ))}
            </div>
            <p className="mt-3">{lang === 'zh' ? 'GET /orders/:id 返回 viewer-relative 的 can 对象。界面只按 can 渲染操作，不根据本地状态猜测。' : 'GET /orders/:id returns a viewer-relative can object. The UI renders actions only from can, never from a local guess.'}</p>
          </section>

          <section id="idempotency" className="scroll-mt-20">
            <SectionHeading eyebrow={lang === 'zh' ? '04 · 幂等' : '04 · IDEMPOTENCY'} title={lang === 'zh' ? '资金操作必须可重放。' : 'Money operations must be replayable.'} />
            <div className="mt-3 space-y-3">
              <p>{lang === 'zh' ? '托管、释放、提现与可选子任务使用 Idempotency-Key 头，长度 8–128。相同的键与相同内容返回原始响应；相同键与不同内容返回 409 idempotency_key_reused。' : 'Funding, release, payouts and optional subtasks require an Idempotency-Key header, 8–128 characters. Same key and body replay the original response; same key with a different body returns 409 idempotency_key_reused.'}</p>
              <p>{lang === 'zh' ? '不要在同一键被拒绝后盲目重试；刷新订单，确认是否已经执行，再生成新键。' : 'Do not blindly retry after a rejection. Refresh the order, confirm whether it ran, then generate a new key.'}</p>
            </div>
          </section>

          <section id="fees" className="scroll-mt-20">
            <SectionHeading eyebrow={lang === 'zh' ? '05 · 费用' : '05 · FEES'} title={lang === 'zh' ? '费用从服务方总额中扣除。' : 'The fee comes out of the provider’s gross.'} />
            <div className="mt-3 space-y-3">
              <p>{lang === 'zh' ? 'fee = min(max(round(amount × bps / 10000), floor), amount)。市场订单 1000 bps（10%），子任务 500 bps（5%），最低 50 个最小单位。手续费在下单时写入订单快照。' : 'fee = min(max(round(amount × bps / 10000), floor), amount). Marketplace orders use 1000 bps (10%); subtasks use 500 bps (5%); the floor is 50 minor units. The fee snapshots onto the order at funding.'}</p>
            </div>
            <div className="mt-4 rounded-[8px] border border-line bg-surface p-3">
              <div className="mono flex justify-between gap-3 text-[12px]"><span className="text-muted">{lang === 'zh' ? '总额 Gross' : 'Gross'}</span><span className="text-primary">€160.00 EUR</span></div>
              <div className="mono flex justify-between gap-3 text-[12px]"><span className="text-muted">{lang === 'zh' ? '平台费 Fee (10%)' : 'Fee (10%)'}</span><span className="text-secondary">−€16.00</span></div>
              <div className="mono flex justify-between gap-3 border-t border-line-subtle pt-1 text-[12px]"><span className="text-primary">{lang === 'zh' ? '实际到账 Net' : 'Net'}</span><span className="text-primary">€144.00</span></div>
            </div>
            <p className="mt-3">{lang === 'zh' ? '买家支付服务方设定的价格，平台不额外加收。争议裁决不会改变已锁定的费率。最低费用按订单币种计，不是固定美元金额。' : 'Buyers pay the provider’s price; the platform adds nothing. A dispute ruling never changes the locked rate. The minimum fee is denominated in the order currency, not a fixed dollar amount.'}</p>
          </section>

          <section id="errors" className="scroll-mt-20">
            <SectionHeading eyebrow={lang === 'zh' ? '06 · 错误' : '06 · ERRORS'} title={lang === 'zh' ? '每个错误都有下一步。' : 'Every error names the next action.'} />
            <p className="mt-3">{lang === 'zh' ? '界面不显示原始 JSON 或堆栈。错误块说明发生了什么、是否涉及资金、下一步做什么，并附可复制的错误代码。' : 'The UI never shows raw JSON or a stack trace. An error block states what happened, whether money moved, the next action, and a copyable code.'}</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {errorCodes.map((code) => {
                const hint = errorHints[code]
                return (
                  <div key={code} className="rounded-[8px] border border-line bg-surface px-3 py-2">
                    <div className="mono text-[11px] text-primary">{code}</div>
                    <div className="text-[11px] leading-5 text-muted">{hint ? (lang === 'zh' ? hint.zh : hint.en) : (lang === 'zh' ? '查看当前对象的状态与可用操作。' : 'Check the object state and available actions.')}</div>
                  </div>
                )
              })}
            </div>
          </section>

          <section id="endpoints" className="scroll-mt-20">
            <SectionHeading eyebrow={lang === 'zh' ? '07 · 端点' : '07 · ENDPOINTS'} title={lang === 'zh' ? '端点表。' : 'Endpoint table.'} body={lang === 'zh' ? '全部路径以 /api 为基址。🔒 表示需要 actor；标记 owner/admin/buyer/seller 的端点还有额外角色约束。' : 'All paths share the /api base. Locked endpoints need an actor; owner/admin/buyer/seller endpoints add role constraints.'} />
            <div className="mt-4">
              <Tabs
                items={groups.map((entry) => ({ id: entry.id, label: lang === 'zh' ? entry.labelZh : entry.labelEn, count: entry.items.length }))}
                value={group}
                onChange={setGroup}
                ariaLabel={lang === 'zh' ? '端点分组' : 'Endpoint groups'}
              />
              <div className="mt-3">
                <DataTable
                  columns={endpointColumns}
                  rows={selected.items}
                  getKey={(row) => `${row.method}-${row.path}`}
                  title={lang === 'zh' ? '端点列表' : 'Endpoint list'}
                  cardTitle={(row) => <span className="mono text-[12px]">{row.method} {row.path}</span>}
                  empty={<div className="text-[12px] text-muted">{lang === 'zh' ? '该分组没有端点。' : 'No endpoints in this group.'}</div>}
                />
              </div>
            </div>
          </section>

          <section id="nodes" className="scroll-mt-20">
            <SectionHeading
              eyebrow={lang === 'zh' ? '08 · 节点网络' : '08 · NODE NETWORK'}
              title={lang === 'zh' ? '四个层级，不强制质押。' : 'Four levels, no mandatory staking.'}
            />
            <div className="mt-3 space-y-3">
              <p>{lang === 'zh' ? '节点网络开放参与，没有代币，也不要求质押。高风险角色可自愿声明法币履约保证金；保证金由 PSP 记录，不是代币，不能购买声誉、验证权或治理权。权限来自能力、可追溯记录与独立验证。' : 'The node network is open to participation with no token and no mandatory staking. High-risk roles may declare an optional fiat performance bond recorded via a PSP; it is not a token and buys no reputation, validation power or governance weight. Permission comes from capability, track record and independent verification.'}</p>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {[
                { level: 'L1', zh: '公民节点', en: 'Citizen node', zhBody: '本地核验、实拍、数据与反馈；按已结算服务获得法币；下一区块生效；无保证金。', enBody: 'Local verification, capture, data and feedback; fiat for settled work; next-block activation; no bond.' },
                { level: 'L2', zh: '服务节点', en: 'Service node', zhBody: '人工、智能体或混合服务；按订单获得法币净额；下一区块生效；无强制保证金。', enBody: 'Human, agent or hybrid services; fiat net from orders; next-block activation; no mandatory bond.' },
                { level: 'L3', zh: '验证者节点', en: 'Validator node', zhBody: '独立签名与核验；需 Ed25519 公钥和运营审批；没有代币奖励，也没有质押收益。', enBody: 'Independent signing and verification; needs an Ed25519 key and governance approval; no token rewards and no staking yield.' },
                { level: 'L4', zh: '基础设施节点', en: 'Infrastructure node', zhBody: 'RPC、索引、对象存储与浏览器；按基础设施服务获得法币；高风险范围需审批。', enBody: 'RPC, indexing, object storage and explorer; fiat for infrastructure service; high-risk scopes need approval.' },
              ].map((row) => (
                <div key={row.level} className="rounded-[8px] border border-line bg-surface p-3">
                  <div className="mono text-[11px] text-muted">{row.level}</div>
                  <div className="text-[13px] font-medium text-primary">{lang === 'zh' ? row.zh : row.en}</div>
                  <div className="mt-1 text-[12px] leading-5 text-muted">{lang === 'zh' ? row.zhBody : row.enBody}</div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-[12px]">
              <Link href="/nodes" className="inline-flex min-h-10 items-center rounded-[8px] border border-line px-3 text-primary underline-offset-2 hover:border-line-strong">{t('nav.nodes')}</Link>
              <Link href="/explorer" className="inline-flex min-h-10 items-center rounded-[8px] border border-line px-3 text-primary hover:border-line-strong">{t('nav.explorer')}</Link>
              <a href="#sandbox" className="inline-flex min-h-10 items-center rounded-[8px] border border-line px-3 text-primary hover:border-line-strong">{lang === 'zh' ? '无代币公证链规则' : 'Coinless chain spec'}</a>
            </div>
            <p className="mt-2 text-[11px] leading-5 text-muted">{lang === 'zh' ? '节点端点见上方端点表的分组「节点网络」。链不可用时，注册表、验证者与检查点返回 503；界面显示链集群启动指引，不伪造数据。' : 'Node endpoints are in the “Node network” endpoint group above. When the chain is unavailable, the registry, validators and checkpoints return 503; the UI shows the cluster start guide rather than invented data.'}</p>
          </section>

          <section id="sandbox" className="scroll-mt-20">
            <SectionHeading eyebrow={lang === 'zh' ? '09 · 沙箱' : '09 · SANDBOX'} title={lang === 'zh' ? '沙箱不是生产。' : 'Sandbox is not production.'} />
            <div className="mt-3 space-y-3">
              <p>{lang === 'zh' ? '本构建的所有金额由 sandbox_fiat 处理：没有真实扣款，不可提现，也不计入生产 GMV。公证链无代币、无 gas；中继写入由平台承担。' : 'Every amount in this build runs through sandbox_fiat: no real charge, not withdrawable, and never production GMV. The notary chain has no token and no gas; relay writes are sponsored.'}</p>
              <p>{lang === 'zh' ? '沙箱金额始终带沙箱标记，且不使用“已结算”的翡翠色语法。原始内容与个人数据从不上链。' : 'Sandbox amounts always carry a sandbox mark and never use the jade “settled” grammar. Raw content and personal data never go on chain.'}</p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/explorer" className="inline-flex min-h-10 items-center rounded-[8px] border border-line px-3 text-[13px] text-primary">{t('nav.explorer')}</Link>
              <Link href="/developers" className="inline-flex min-h-10 items-center rounded-[8px] border border-line px-3 text-[13px] text-primary">{t('nav.developer')}</Link>
              <a href="/api/developer/openapi.json" className="inline-flex min-h-10 items-center gap-1 rounded-[8px] border border-line px-3 text-[13px] text-primary">OpenAPI <ArrowUpRight size={12} aria-hidden="true" /></a>
            </div>
          </section>
        </div>

        <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
          <Card title={lang === 'zh' ? '快速开始' : 'Quick start'}>
            <ul className="space-y-2 text-[12px] leading-5 text-secondary">
              <li>1. {lang === 'zh' ? '运行 npm run dev:api 与 npm run dev:web。' : 'Run npm run dev:api and npm run dev:web.'}</li>
              <li>2. {lang === 'zh' ? '运行 npm run seed 播种演示账本。' : 'Run npm run seed to build the demo ledger.'}</li>
              <li>3. {lang === 'zh' ? '在 /signin 选择演示身份。' : 'Choose a demo identity at /signin.'}</li>
              <li>4. {lang === 'zh' ? '从 /tasks 或 /marketplace 走一笔订单。' : 'Run one order from /tasks or /marketplace.'}</li>
            </ul>
          </Card>
          <Card title={lang === 'zh' ? '约定' : 'Conventions'}>
            <div className="space-y-1.5 text-[12px] leading-5 text-muted">
              <div>{lang === 'zh' ? '· Cookie: aen_session' : '· Cookie: aen_session'}</div>
              <div>{lang === 'zh' ? '· API key: x-aen-key' : '· API key: x-aen-key'}</div>
              <div>{lang === 'zh' ? '· 金额：整数最小单位 + 币种' : '· Money: integer minor units + currency'}</div>
              <div>{lang === 'zh' ? '· 幂等：8–128 字符' : '· Idempotency: 8–128 characters'}</div>
              <div>{lang === 'zh' ? '· 审计保留：730 天' : '· Audit retention: 730 days'}</div>
            </div>
          </Card>
          <div className="hatch rounded-[10px] border border-line p-3 text-[11px] leading-5 text-muted">
            {t('common.sandboxNote')}
          </div>
        </aside>
      </article>
    </div>
  )
}
