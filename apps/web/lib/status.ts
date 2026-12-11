import type { Lang } from './i18n'
import type { DisputeStatus, OrderStatus, PaymentStatus, TaskStatus } from './types'

const localeFor: Record<Lang, string> = { zh: 'zh-CN', en: 'en-US' }

export function formatMoney(amountMinor: number, currency: string, lang: Lang = 'zh'): string {
  const value = amountMinor / 100
  try {
    return new Intl.NumberFormat(localeFor[lang], {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)
  } catch {
    return `${value.toFixed(2)} ${currency}`
  }
}

export function formatMoneyCode(amountMinor: number, currency: string, lang: Lang = 'zh'): string {
  return `${formatMoney(amountMinor, currency, lang)} ${currency}`
}

export function formatNumber(value: number, lang: Lang = 'zh'): string {
  return new Intl.NumberFormat(localeFor[lang]).format(value)
}

export function formatPercent(rate: number | null, lang: Lang = 'zh', digits = 0): string {
  if (rate === null || !Number.isFinite(rate)) return '—'
  return new Intl.NumberFormat(localeFor[lang], { style: 'percent', maximumFractionDigits: digits }).format(rate)
}

export function formatDateTime(iso: string, lang: Lang = 'zh'): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat(localeFor[lang], {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZoneName: 'short',
  }).format(date)
}

export function formatDate(iso: string, lang: Lang = 'zh'): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat(localeFor[lang], {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export function relativeTime(iso: string, lang: Lang = 'zh'): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000)
  const abs = Math.abs(diffSeconds)
  const rtf = new Intl.RelativeTimeFormat(localeFor[lang], { numeric: 'auto' })
  if (abs < 60) return rtf.format(Math.round(diffSeconds), 'second')
  if (abs < 3600) return rtf.format(Math.round(diffSeconds / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diffSeconds / 3600), 'hour')
  if (abs < 86400 * 30) return rtf.format(Math.round(diffSeconds / 86400), 'day')
  if (abs < 86400 * 365) return rtf.format(Math.round(diffSeconds / (86400 * 30)), 'month')
  return rtf.format(Math.round(diffSeconds / (86400 * 365)), 'year')
}

/** Time to a deadline in words, updated by callers at most once per minute. */
export function timeLeft(iso: string, lang: Lang = 'zh'): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const diffMs = date.getTime() - Date.now()
  if (diffMs <= 0) return lang === 'zh' ? '已过截止时间' : 'Past deadline'
  const minutes = Math.floor(diffMs / 60000)
  const days = Math.floor(minutes / (60 * 24))
  const hours = Math.floor((minutes - days * 60 * 24) / 60)
  if (days > 0) {
    return lang === 'zh' ? `剩余 ${days} 天 ${hours} 小时` : `${days}d ${hours}h left`
  }
  if (hours > 0) {
    const mins = minutes - hours * 60
    return lang === 'zh' ? `剩余 ${hours} 小时 ${mins} 分` : `${hours}h ${mins}m left`
  }
  return lang === 'zh' ? `剩余 ${minutes} 分钟` : `${minutes}m left`
}

export function shortRef(value: string | null | undefined, head = 8, tail = 6): string {
  if (!value) return '—'
  if (value.length <= head + tail + 1) return value
  return `${value.slice(0, head)}…${value.slice(-tail)}`
}

export function shortHash(value: string | null | undefined): string {
  if (!value) return '—'
  if (value.length <= 14) return value
  return `${value.slice(0, 8)}…${value.slice(-6)}`
}

export function parseMoneyInput(value: string): { minor: number | null; error: 'invalid' | 'decimals' | null } {
  const raw = value.trim().replace(/,/g, '')
  if (!raw || !/^\d+(\.\d+)?$/.test(raw)) return { minor: null, error: 'invalid' }
  const [, frac = ''] = raw.split('.')
  if (frac.length > 2) return { minor: null, error: 'decimals' }
  const padded = frac.padEnd(2, '0')
  const whole = raw.split('.')[0] ?? '0'
  const minor = Number(whole) * 100 + Number(padded || '0')
  if (!Number.isSafeInteger(minor) || minor < 0) return { minor: null, error: 'invalid' }
  return { minor, error: null }
}

export function minorToInputValue(amountMinor: number): string {
  return (amountMinor / 100).toFixed(2)
}

export function durationHours(hours: number | null, lang: Lang = 'zh'): string {
  if (hours === null) return '—'
  if (hours < 24) return lang === 'zh' ? `${hours} 小时` : `${hours}h`
  const days = Math.round((hours / 24) * 10) / 10
  return lang === 'zh' ? `${days} 天` : `${days}d`
}

export function scoreLabel(score: number | null): string {
  if (score === null || !Number.isFinite(score)) return '—'
  return score.toFixed(3).replace(/0$/, '')
}

export function plainRule(criterion: { method: string; rule?: { type: string; value: string | number } }, lang: Lang = 'zh'): string {
  if (criterion.method === 'human') return lang === 'zh' ? '需人工复核' : 'Requires human review'
  const rule = criterion.rule
  if (!rule) return '—'
  switch (rule.type) {
    case 'min_chars':
      return lang === 'zh' ? `至少 ${rule.value} 个字符` : `At least ${rule.value} characters`
    case 'min_files':
      return lang === 'zh' ? `至少 ${rule.value} 个文件` : `At least ${rule.value} files`
    case 'keyword':
      return lang === 'zh' ? `包含关键词「${rule.value}」` : `Contains keyword “${rule.value}”`
    default:
      return '—'
  }
}

export const categoryLabels: Record<string, { zh: string; en: string }> = {
  human_service: { zh: '人工服务', en: 'Human service' },
  agent_service: { zh: '智能体服务', en: 'Agent service' },
  hybrid_service: { zh: '人机混合', en: 'Hybrid' },
  data_feedback: { zh: '数据与反馈', en: 'Data & feedback' },
  agent_skill: { zh: '智能体技能', en: 'Agent skills' },
  model: { zh: '模型', en: 'Models' },
  compute: { zh: '算力', en: 'Compute' },
  research: { zh: '研究', en: 'Research' },
  creative: { zh: '创意', en: 'Creative' },
}

export function categoryLabel(category: string | undefined, lang: Lang = 'zh'): string {
  if (!category) return '—'
  const entry = categoryLabels[category]
  return entry ? entry[lang] : category
}

export const executorLabels: Record<string, { zh: string; en: string }> = {
  human: { zh: '人', en: 'Human' },
  agent: { zh: '智能体', en: 'Agent' },
  hybrid: { zh: '混合', en: 'Hybrid' },
  organization: { zh: '组织', en: 'Organization' },
  any: { zh: '不限', en: 'Any' },
}

export function executorLabel(value: string | undefined, lang: Lang = 'zh'): string {
  if (!value) return '—'
  const entry = executorLabels[value]
  return entry ? entry[lang] : value
}

export type Tone = 'positive' | 'held' | 'warn' | 'review' | 'danger' | 'neutral' | 'inert' | 'sandbox'

interface StatusEntry {
  label: { zh: string; en: string }
  gloss: { zh: string; en: string }
  tone: Tone
}

const taskStatuses: Record<string, StatusEntry> = {
  draft: { label: { zh: '草稿', en: 'Draft' }, gloss: { zh: '只有你能看到', en: 'Only you can see this' }, tone: 'inert' },
  open: { label: { zh: '开放接单', en: 'Open' }, gloss: { zh: '可以提交报价', en: 'Accepting quotes' }, tone: 'neutral' },
  quoting: { label: { zh: '报价中', en: 'Quoting' }, gloss: { zh: '收到报价，等待授标', en: 'Quotes received — awaiting award' }, tone: 'warn' },
  awarded: { label: { zh: '已授标', en: 'Awarded' }, gloss: { zh: '已选定服务方', en: 'A provider was selected' }, tone: 'positive' },
  closed: { label: { zh: '已结束', en: 'Closed' }, gloss: { zh: '任务完成', en: 'Task finished' }, tone: 'inert' },
  cancelled: { label: { zh: '已取消', en: 'Cancelled' }, gloss: { zh: '已由发布方取消', en: 'Cancelled by the creator' }, tone: 'inert' },
  expired: { label: { zh: '已过期', en: 'Expired' }, gloss: { zh: '超过截止时间', en: 'Past the deadline' }, tone: 'inert' },
}

const orderStatuses: Record<string, StatusEntry> = {
  created: { label: { zh: '已创建', en: 'Created' }, gloss: { zh: '等待资金托管', en: 'Awaiting funding' }, tone: 'inert' },
  funded: { label: { zh: '已入托管', en: 'Funded' }, gloss: { zh: '资金已托管，等待开始', en: 'Funds held, awaiting start' }, tone: 'held' },
  in_progress: { label: { zh: '执行中', en: 'In progress' }, gloss: { zh: '服务方正在交付', en: 'Provider is delivering' }, tone: 'neutral' },
  delivered: { label: { zh: '已交付', en: 'Delivered' }, gloss: { zh: '等待验收', en: 'Awaiting verification' }, tone: 'neutral' },
  verified: { label: { zh: '已验收', en: 'Verified' }, gloss: { zh: '验收通过，准备结算', en: 'Passed — ready to settle' }, tone: 'positive' },
  completed: { label: { zh: '已完成', en: 'Completed' }, gloss: { zh: '交易结束', en: 'Order finished' }, tone: 'positive' },
  cancelled: { label: { zh: '已取消', en: 'Cancelled' }, gloss: { zh: '未执行，资金将退回', en: 'Not executed; funds return' }, tone: 'inert' },
  refunded: { label: { zh: '已退款', en: 'Refunded' }, gloss: { zh: '已全额退款', en: 'Fully refunded' }, tone: 'inert' },
}

const paymentStatuses: Record<string, StatusEntry> = {
  unpaid: { label: { zh: '未支付', en: 'Unpaid' }, gloss: { zh: '尚未扣款', en: 'No charge yet' }, tone: 'inert' },
  funded: { label: { zh: '托管中', en: 'Held in escrow' }, gloss: { zh: '已扣款并托管', en: 'Charged and held' }, tone: 'held' },
  released: { label: { zh: '已释放', en: 'Released' }, gloss: { zh: '已向服务方结算', en: 'Paid to the provider' }, tone: 'positive' },
  refunded: { label: { zh: '已退款', en: 'Refunded' }, gloss: { zh: '已全额退回', en: 'Fully returned' }, tone: 'inert' },
  partially_refunded: { label: { zh: '部分退款', en: 'Partially refunded' }, gloss: { zh: '已退回部分金额', en: 'Partly returned' }, tone: 'warn' },
}

const disputeStatuses: Record<string, StatusEntry> = {
  none: { label: { zh: '无争议', en: 'No dispute' }, gloss: { zh: '无争议记录', en: 'No dispute on record' }, tone: 'inert' },
  open: { label: { zh: '争议已开启', en: 'Dispute open' }, gloss: { zh: '资金冻结，等待审核', en: 'Funds held, review pending' }, tone: 'danger' },
  reviewing: { label: { zh: '审核中', en: 'In review' }, gloss: { zh: '平台正在审核材料', en: 'Platform is reviewing evidence' }, tone: 'review' },
  resolved: { label: { zh: '已裁决', en: 'Resolved' }, gloss: { zh: '已按裁决结算', en: 'Resolved with a recorded outcome' }, tone: 'inert' },
}

export type Machine = 'task' | 'order' | 'payment' | 'dispute'

export function statusEntry(machine: Machine, status: string): StatusEntry {
  const table =
    machine === 'task'
      ? taskStatuses
      : machine === 'order'
        ? orderStatuses
        : machine === 'payment'
          ? paymentStatuses
          : disputeStatuses
  const entry = table[status]
  if (entry) return entry
  return { label: { zh: status, en: status }, gloss: { zh: '', en: '' }, tone: 'inert' }
}

/** Viewer-relative treatment: the same state can owe an action to one viewer only. */
export function statusTone(machine: Machine, status: string, viewer?: { owesAction?: boolean }): Tone {
  const base = statusEntry(machine, status).tone
  if (!viewer?.owesAction) return base
  if (machine === 'task' && status === 'quoting') return 'warn'
  if (machine === 'order' && status === 'delivered') return 'warn'
  return base
}

export function statusLabel(machine: Machine, status: string, lang: Lang): string {
  return statusEntry(machine, status).label[lang]
}

export function statusGloss(machine: Machine, status: string, lang: Lang): string {
  return statusEntry(machine, status).gloss[lang]
}

export const kycEntry: Record<string, { zh: string; en: string; tone: Tone }> = {
  unverified: { zh: '未验证', en: 'Unverified', tone: 'inert' },
  pending: { zh: '审核中', en: 'Pending', tone: 'warn' },
  verified: { zh: '已验证', en: 'Verified', tone: 'positive' },
}

export function kycLabel(status: string | undefined, lang: Lang): string {
  if (!status) return '—'
  const entry = kycEntry[status]
  return entry ? entry[lang] : status
}

export const credentialLabels: Record<string, { zh: string; en: string }> = {
  contribution: { zh: '贡献证明', en: 'Contribution' },
  quality: { zh: '质量证明', en: 'Quality' },
  license: { zh: '许可证明', en: 'License' },
  payment: { zh: '支付证明', en: 'Payment' },
}

export function credentialLabel(kind: string, lang: Lang): string {
  const entry = credentialLabels[kind]
  return entry ? entry[lang] : kind
}

export const eventLabels: Record<string, { zh: string; en: string }> = {
  'task.created': { zh: '任务创建', en: 'Task created' },
  'task.awarded': { zh: '任务授标', en: 'Task awarded' },
  'task.cancelled': { zh: '任务取消', en: 'Task cancelled' },
  'order.created': { zh: '订单创建', en: 'Order created' },
  'order.funded': { zh: '订单托管', en: 'Order funded' },
  'order.started': { zh: '开始执行', en: 'Work started' },
  'order.delivered': { zh: '订单交付', en: 'Order delivered' },
  'order.cancelled': { zh: '订单取消', en: 'Order cancelled' },
  'verification.recorded': { zh: '验收记录', en: 'Verification recorded' },
  'settlement.released': { zh: '结算释放', en: 'Settlement released' },
  'dispute.opened': { zh: '争议开启', en: 'Dispute opened' },
  'dispute.resolved': { zh: '争议裁决', en: 'Dispute resolved' },
  'credential.issued': { zh: '凭证签发', en: 'Credential issued' },
  'credential.revoked': { zh: '凭证撤销', en: 'Credential revoked' },
  'agent.registered': { zh: '智能体注册', en: 'Agent registered' },
  'agent.grant_revoked': { zh: '授权撤销', en: 'Grant revoked' },
  'webhook.test': { zh: 'Webhook 测试', en: 'Webhook test' },
  'kyc.reviewed': { zh: 'KYC 审核', en: 'KYC reviewed' },
  'payout.paid': { zh: '提现完成', en: 'Payout paid' },
  'order.revision_requested': { zh: '要求修改', en: 'Revision requested' },
  'order.verified': { zh: '订单验收', en: 'Order verified' },
  'payment.manual_confirmed': { zh: '人工确认支付', en: 'Manual payment confirmed' },
}

export function eventLabel(type: string, lang: Lang): string {
  const entry = eventLabels[type]
  return entry ? entry[lang] : type
}

/** The API's reputation policy is English operational copy; give it a Chinese gloss. */
export function reputationPolicyNote(lang: Lang, apiPolicy: string | null | undefined): string {
  if (lang === 'en') return apiPolicy ?? '—'
  return '证据分 = 50 + min(完成订单 ×2, 20) + 准时率 ×20 + 平均质量 ×20 + 5（有结算记录）− 每次败诉 ×8（最多 30）。始终与样本量一起阅读；它不是信用评级，也不能购买。'
}

/** The API's cost note is English operational copy; keep the same meaning in ZH. */
export function costsNote(lang: Lang, apiNote: string | null | undefined): string {
  if (lang === 'en') return apiNote ?? '—'
  return '执行方毛利 = 服务方净额减去已采购子任务，未计执行方自身的运行时成本。'
}


/** The API returns short English verification reasons; map the known ones. */
export function credentialReason(reason: string | null | undefined, lang: Lang): string {
  if (!reason) return '—'
  const map: Record<string, { zh: string; en: string }> = {
    'Active credential, digest matches stored claim': {
      zh: '凭证有效，摘要与存储的声明一致。',
      en: 'Active credential; the digest matches the stored claim.',
    },
    'Unknown credential digest': {
      zh: '未知的凭证摘要。请确认复制了完整值。',
      en: 'Unknown credential digest. Check that the full value was copied.',
    },
    'Credential was revoked': {
      zh: '凭证已被撤销，不能再被依赖。',
      en: 'The credential was revoked and can no longer be relied on.',
    },
    'Credential expired': {
      zh: '凭证已过期。',
      en: 'The credential expired.',
    },
  }
  const entry = map[reason]
  return entry ? entry[lang] : reason
}

const miscStatuses: Record<string, Record<string, { zh: string; en: string }>> = {
  quote: {
    pending: { zh: '待处理', en: 'Pending' },
    accepted: { zh: '已接受', en: 'Accepted' },
    rejected: { zh: '未选中', en: 'Rejected' },
    withdrawn: { zh: '已撤回', en: 'Withdrawn' },
    expired: { zh: '已过期', en: 'Expired' },
  },
  deliverable: {
    submitted: { zh: '已提交', en: 'Submitted' },
    accepted: { zh: '已接受', en: 'Accepted' },
    rejected: { zh: '已拒绝', en: 'Rejected' },
    revision_requested: { zh: '要求修改', en: 'Revision requested' },
  },
  grant: {
    active: { zh: '有效', en: 'Active' },
    revoked: { zh: '已撤销', en: 'Revoked' },
    expired: { zh: '已过期', en: 'Expired' },
  },
  version: {
    draft: { zh: '草稿', en: 'Draft' },
    live: { zh: '运行中', en: 'Live' },
    retired: { zh: '已退役', en: 'Retired' },
  },
  webhook: {
    active: { zh: '启用', en: 'Active' },
    disabled: { zh: '已停用', en: 'Disabled' },
  },
  delivery: {
    pending: { zh: '待交付', en: 'Pending' },
    delivered: { zh: '已交付', en: 'Delivered' },
    failed: { zh: '失败', en: 'Failed' },
  },
  transaction: {
    pending: { zh: '待处理', en: 'Pending' },
    succeeded: { zh: '已完成', en: 'Succeeded' },
    completed: { zh: '已完成', en: 'Completed' },
    failed: { zh: '失败', en: 'Failed' },
    refunded: { zh: '已退款', en: 'Refunded' },
  },
  verification: {
    pass: { zh: '通过', en: 'Pass' },
    fail: { zh: '不通过', en: 'Fail' },
    needs_revision: { zh: '要求修改', en: 'Revision requested' },
    auto: { zh: '自动', en: 'Auto' },
    human: { zh: '人工', en: 'Human' },
    agent_admin: { zh: '运营裁决', en: 'Ops ruling' },
  },
  disputeOutcome: {
    buyer_refund: { zh: '全额退款给买家', en: 'Refunded to buyer' },
    seller_paid: { zh: '全额结算给服务方', en: 'Paid to provider' },
    split: { zh: '按比例分配', en: 'Split' },
    resolved: { zh: '已裁决', en: 'Resolved' },
  },
  skill: {
    draft: { zh: '草稿', en: 'Draft' },
    reviewed: { zh: '已审阅', en: 'Reviewed' },
    blocked: { zh: '已阻止', en: 'Blocked' },
  },
  paymentIntent: {
    requires_confirmation: { zh: '等待人工确认', en: 'Requires confirmation' },
    processing: { zh: '处理中', en: 'Processing' },
    succeeded: { zh: '已完成', en: 'Succeeded' },
    failed: { zh: '失败', en: 'Failed' },
    refunded: { zh: '已退款', en: 'Refunded' },
  },
  node: {
    applied: { zh: '待审批', en: 'Applied' },
    active: { zh: '已启用', en: 'Active' },
    suspended: { zh: '已暂停', en: 'Suspended' },
    rejected: { zh: '已拒绝', en: 'Rejected' },
  },
  bond: {
    declared: { zh: '已声明', en: 'Declared' },
    held: { zh: '已托管', en: 'Held' },
    released: { zh: '已释放', en: 'Released' },
  },
}

export function miscStatusLabel(domain: string, value: string | null | undefined, lang: Lang): string {
  if (!value) return '—'
  const table = miscStatuses[domain]
  const entry = table?.[value]
  return entry ? entry[lang] : value
}


