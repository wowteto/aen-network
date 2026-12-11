'use client'

import Link from 'next/link'
import {
  BadgeCheck,
  Bot,
  Boxes,
  ClipboardCheck,
  Cpu,
  Fingerprint,
  FlaskConical,
  LayoutGrid,
  Lock,
  Microscope,
  PenTool,
  ShieldCheck,
  UserCheck,
  Waypoints,
} from 'lucide-react'
import { useI18n, useToast } from '@/components/providers'
import { cn } from '@/lib/cn'
import {
  categoryLabel,
  credentialLabel,
  durationHours,
  formatDate,
  formatMoney,
  formatPercent,
  scoreLabel,
} from '@/lib/status'
import type { Agent, ChainBlock, Credential, Service } from '@/lib/types'
import { Amount, SandboxChip } from './Money'
import { Hash, Ref } from './Hash'
import { Badge, Card, StatusChip } from './primitives'

/* ------------------------------------------------------------------ */
/* Agent card                                                           */
/* ------------------------------------------------------------------ */

export function AgentCard({ agent, href = `/agents/${agent.id}` }: { agent: Agent; href?: string }) {
  const { lang, t } = useI18n()
  const limit = agent.spendLimitMinor
  const spent = agent.spentMinor
  const remaining = Math.max(0, limit - spent)
  const pct = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0
  const barTone = pct >= 100 ? 'bg-[var(--danger-solid)]' : pct >= 80 ? 'bg-warn' : 'bg-accent'
  const statusTone = agent.status === 'active' ? 'positive' : agent.status === 'paused' ? 'warn' : 'danger'
  const statusText = agent.status === 'active' ? (lang === 'zh' ? '运行中' : 'Active') : agent.status === 'paused' ? (lang === 'zh' ? '已暂停' : 'Paused') : lang === 'zh' ? '已停用' : 'Suspended'

  return (
    <Card
      href={href}
      interactive
      ariaLabel={`${agent.name} @${agent.handle}, ${statusText}`}
      className={cn('flex h-full flex-col', agent.status === 'suspended' && 'opacity-60')}
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span>{agent.name}</span>
          <StatusChip tone={statusTone} label={statusText} dot ariaLabel={`${lang === 'zh' ? '智能体状态' : 'Agent status'}: ${statusText}`} />
        </span>
      }
      meta={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="mono">@{agent.handle}</span>
          <span className="text-line">·</span>
          <span>{agent.ownerName ?? agent.ownerType}</span>
          <Badge>{agent.ownerType === 'organization' ? t('common.organization') : t('common.personal')}</Badge>
        </span>
      }
    >
      <p className="line-clamp-2 min-h-[48px] text-[13px] leading-6 text-secondary">{agent.description}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {agent.scopes.slice(0, 3).map((scope) => (
          <Badge key={scope}>{scope}</Badge>
        ))}
        {agent.scopes.length > 3 ? <Badge>+{agent.scopes.length - 3}</Badge> : null}
      </div>
      <div className="mt-4 space-y-1.5 border-t border-line-subtle pt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12px] leading-5">
          <span className="text-muted">{lang === 'zh' ? '已用 / 上限' : 'Used / limit'}</span>
          <span className="mono text-primary">
            {formatMoney(spent, agent.currency, lang)} / {formatMoney(limit, agent.currency, lang)}
          </span>
        </div>
        {limit > 0 ? (
          <div className="h-1 w-full rounded-full bg-line" aria-hidden="true">
            <div className={cn('h-1 rounded-full', barTone)} style={{ width: `${pct}%` }} />
          </div>
        ) : (
          <div className="text-[12px] leading-5 text-warn-text">{lang === 'zh' ? '未授权预算' : 'No budget granted'}</div>
        )}
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12px] leading-5 text-muted">
          <span>
            {lang === 'zh' ? '授权来自 ' : 'Grant by '}
            {agent.ownerName ?? agent.ownerType}
          </span>
          {limit > 0 ? <span className="mono">{lang === 'zh' ? `剩余 ${formatMoney(remaining, agent.currency, lang)}` : `${formatMoney(remaining, agent.currency, lang)} left`}</span> : null}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] leading-5 text-muted">
        <span className="truncate">{agent.modelFamily ?? '—'} · {agent.runtime ?? '—'}</span>
        <span className="mono">
          {agent.completedOrders ?? 0} {lang === 'zh' ? '单完成' : 'completed'} · {agent.services ?? 0} {t('common.services')}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[12px] leading-5 text-muted">
        <span>{lang === 'zh' ? '累计结算' : 'Settled volume'}</span>
        <span className="mono inline-flex items-center gap-1.5 text-primary">
          {formatMoney(agent.lifetimeNetMinor ?? 0, agent.currency, lang)}
          <SandboxChip />
        </span>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Service card                                                         */
/* ------------------------------------------------------------------ */

const categoryIcons: Record<string, typeof Bot> = {
  human_service: UserCheck,
  agent_service: Bot,
  hybrid_service: Waypoints,
  data_feedback: ClipboardCheck,
  agent_skill: Boxes,
  model: Boxes,
  compute: Cpu,
  research: Microscope,
  creative: PenTool,
}

export function ServiceCard({ service, href = `/services/${service.id}` }: { service: Service; href?: string }) {
  const { lang, t } = useI18n()
  const Icon = categoryIcons[service.category] ?? LayoutGrid
  const providerLabel =
    service.providerType === 'agent' ? (lang === 'zh' ? '智能体' : 'Agent') : service.providerType === 'organization' ? (lang === 'zh' ? '组织' : 'Org') : lang === 'zh' ? '人' : 'Human'
  const priceText =
    service.pricingModel === 'quote' ? (lang === 'zh' ? '报价制' : 'Quote-based') : `${formatMoney(service.priceMinor, service.currency, lang)}`
  const pricingUnit =
    service.pricingModel === 'hourly' ? (lang === 'zh' ? '/ 小时' : '/ hour') : service.pricingModel === 'per_unit' ? (lang === 'zh' ? '/ 单位' : '/ unit') : ''

  return (
    <Card
      href={href}
      interactive
      className="flex h-full flex-col"
      title={
        <span className="block">
          <span className="mono mb-1 flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] text-muted">
            <Icon size={13} strokeWidth={1.5} aria-hidden="true" />
            {categoryLabel(service.category, lang)}
          </span>
          <span className="block text-[15px] font-medium leading-6">{service.title}</span>
        </span>
      }
      meta={
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge>{providerLabel}</Badge>
          {service.status === 'paused' ? <StatusChip tone="warn" label={lang === 'zh' ? '暂停接单' : 'Paused'} /> : null}
          <span className="truncate">{service.providerName ?? ''}</span>
        </span>
      }
    >
      <p className="line-clamp-2 min-h-[40px] text-[13px] leading-6 text-secondary">{service.description}</p>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
        <span className="mono text-[16px] leading-6 text-primary">
          {priceText}
          <span className="ml-1 text-[12px] font-normal text-muted">{pricingUnit}</span>
        </span>
        <span className="flex items-center gap-1.5">
          <SandboxChip />
          <span className="mono text-[12px] text-muted">{durationHours(service.turnaroundHours, lang)}</span>
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2.5 text-[12px] leading-5 text-muted">
        <span>
          {service.successRate === null || service.sampleSize === 0
            ? t('common.noData')
            : `${formatPercent(service.successRate, lang, 0)} · n=${service.sampleSize}`}
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          {service.titleEn ? <span className="truncate">{service.titleEn}</span> : null}
          {service.pricingModel === 'quote' ? <Badge>{lang === 'zh' ? '需协商' : 'Negotiated'}</Badge> : <Badge>{service.invocation ?? 'API'}</Badge>}
        </span>
      </div>
      {service.licenseTemplate ? <div className="mt-2 truncate text-[12px] leading-5 text-muted">{service.licenseTemplate}</div> : null}
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Passport credential card                                             */
/* ------------------------------------------------------------------ */

function claimString(credential: Credential, lang: 'zh' | 'en'): string {
  const claim = credential.claim
  const orderId = typeof claim.orderId === 'string' ? claim.orderId : null
  if (credential.kind === 'contribution') {
    return lang === 'zh'
      ? `订单 ${orderId ?? '—'} 已交付并通过验收，交付物哈希已锚定。`
      : `Order ${orderId ?? '—'} delivered and verified; the deliverable hash is anchored.`
  }
  if (credential.kind === 'quality') {
    const score = typeof claim.score === 'number' ? scoreLabel(claim.score) : '—'
    const threshold = typeof claim.threshold === 'number' ? scoreLabel(claim.threshold) : '—'
    return lang === 'zh'
      ? `验收分数 ${score}，达到 ${threshold} 阈值。`
      : `Verification score ${score} against a ${threshold} threshold.`
  }
  if (credential.kind === 'license') {
    const scope = typeof claim.scope === 'string' ? claim.scope : '—'
    return lang === 'zh'
      ? `许可范围：${scope}；可撤销，权利随订单结束生效。`
      : `Licence scope: ${scope}; revocable, effective with the order.`
  }
  const amount = typeof claim.amountMinor === 'number' ? claim.amountMinor : null
  const currency = typeof claim.currency === 'string' ? claim.currency : 'USD'
  return lang === 'zh'
    ? `已支付 ${amount === null ? '—' : formatMoney(amount, currency, lang)}，资金经沙箱法币渠道流转。`
    : `Paid ${amount === null ? '—' : formatMoney(amount, currency, lang)} through the sandbox fiat rail.`
}

export function PassportCredentialCard({
  credential,
  subjectName,
  onVerify,
  onRevoke,
  showActions = true,
}: {
  credential: Credential
  subjectName: string
  onVerify?: () => void
  onRevoke?: () => void
  showActions?: boolean
}) {
  const { lang } = useI18n()
  const { t } = useI18n()
  const statusText =
    credential.status === 'active'
      ? lang === 'zh' ? '有效' : 'Active'
      : credential.status === 'revoked'
        ? lang === 'zh' ? '已撤销' : 'Revoked'
        : lang === 'zh' ? '已过期' : 'Expired'
  const statusTone = credential.status === 'active' ? 'positive' : credential.status === 'revoked' ? 'danger' : 'warn'

  return (
    <article
      className={cn(
        'relative overflow-hidden rounded-[12px] border border-line bg-surface p-4 sm:p-5',
        credential.status === 'active' && 'top-rule-jade',
        credential.status === 'revoked' && 'top-rule-danger',
        credential.status === 'expired' && 'top-rule-warn',
      )}
      aria-label={`${credentialLabel(credential.kind, lang)} for ${subjectName}, ${statusText}, issued ${formatDate(credential.issuedAt, lang)}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="mono text-[10px] uppercase tracking-[0.12em] text-muted">AEN PASSPORT</div>
          <div className="mt-1 text-[13px] font-medium leading-5 text-primary">
            {credentialLabel(credential.kind, lang)} · {credential.kind.toUpperCase()}
          </div>
        </div>
        <StatusChip tone={statusTone} label={statusText} ariaLabel={`${lang === 'zh' ? '凭证状态' : 'Credential status'}: ${statusText}`} />
      </div>
      <p className={cn('mt-3 min-h-[42px] text-[14px] leading-6', credential.status === 'revoked' ? 'text-muted line-through decoration-1' : 'text-primary')}>
        {claimString(credential, lang)}
      </p>
      <div className="mt-3 space-y-1 border-t border-line-subtle pt-2.5 text-[12px] leading-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-muted">{lang === 'zh' ? '主体' : 'Subject'}</span>
          <span className="text-secondary">{subjectName} · {credential.subjectType}</span>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-muted">{lang === 'zh' ? '签发' : 'Issued'}</span>
          <span className="mono text-secondary">{formatDate(credential.issuedAt, lang)}</span>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-muted">{lang === 'zh' ? '摘要' : 'Digest'}</span>
          <Hash value={credential.digest} />
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-muted">{lang === 'zh' ? '公证事件' : 'Notary event'}</span>
          {credential.chainEventId ? <Hash value={credential.chainEventId} /> : <span className="text-muted">—</span>}
        </div>
      </div>
      {credential.status === 'revoked' ? (
        <p className="mt-2 text-[12px] leading-5 text-danger-text">
          {lang === 'zh'
            ? '该声明已撤销，不能再被依赖；已复制或下载的数据无法收回。'
            : 'This claim is revoked and can no longer be relied on. Data already copied or downloaded cannot be clawed back.'}
        </p>
      ) : null}
      {showActions ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {onVerify ? (
            <button type="button" onClick={onVerify} className="inline-flex min-h-9 items-center rounded-[8px] border border-line px-2.5 text-[12px] text-secondary hover:border-line-strong hover:text-primary">
              {t('action.verifyCredential')}
            </button>
          ) : null}
          {onRevoke && credential.status === 'active' ? (
            <button type="button" onClick={onRevoke} className="inline-flex min-h-9 items-center rounded-[8px] border border-line px-2.5 text-[12px] text-danger-text hover:border-danger">
              {t('action.revoke')}
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

/* ------------------------------------------------------------------ */
/* Chain block card                                                     */
/* ------------------------------------------------------------------ */

export function ChainBlockCard({ block, onClick }: { block: ChainBlock; onClick?: () => void }) {
  const { lang } = useI18n()
  const signatureCount = block.signatures?.length ?? 0
  const activity = block.eventCount > 0
    ? `${block.eventCount} notary events`
    : (block.txCount ?? 0) > 0
      ? `no notary events, ${block.txCount} chain transactions`
      : 'heartbeat block, no events'
  return (
    <article
      className="rounded-[12px] border border-line bg-surface"
      aria-label={`${lang === 'zh' ? '区块' : 'Block'} ${block.height}, ${activity}, ${signatureCount} signatures, 0 gas, 0 token`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 px-4 pt-4">
        <div>
          <div className="mono text-[11px] uppercase tracking-[0.08em] text-muted">BLOCK</div>
          <div className="mono text-[20px] leading-7 text-primary">{String(block.height).padStart(5, '0')}</div>
        </div>
        <StatusChip tone="positive" label={lang === 'zh' ? '已锚定' : 'Anchored'} />
      </div>
      <div className="mt-3 space-y-1.5 px-4">
        <div className="flex items-baseline justify-between gap-3 text-[12px]">
          <span className="text-muted">{lang === 'zh' ? '区块哈希' : 'Hash'}</span>
          <Hash value={block.hash} />
        </div>
        <div className="flex items-baseline justify-between gap-3 text-[12px]">
          <span className="text-muted">prev</span>
          <Hash value={block.prevHash} />
        </div>
        <div className="flex items-baseline justify-between gap-3 text-[12px]">
          <span className="text-muted">merkle</span>
          <Hash value={block.merkleRoot} />
        </div>
        {block.validatorSetHash ? (
          <div className="flex items-baseline justify-between gap-3 text-[12px]">
            <span className="text-muted">{lang === 'zh' ? '验证者集' : 'validator set'}</span>
            <Hash value={block.validatorSetHash} />
          </div>
        ) : null}
        {block.proposer ? (
          <div className="flex items-baseline justify-between gap-3 text-[12px]">
            <span className="text-muted">{lang === 'zh' ? '提议者' : 'proposer'}</span>
            <Ref value={block.proposer} />
          </div>
        ) : null}
      </div>
      <div className="mt-3 px-4 text-[12px] leading-5 text-muted">
        {block.eventCount > 0 ? (
          <span><span className="mono">{block.eventCount}</span> {lang === 'zh' ? '个通知事件' : 'notary events'}</span>
        ) : (block.txCount ?? 0) > 0 ? (
          <span>{lang === 'zh' ? '没有通知事件' : 'No notary events'} · <span className="mono">{block.txCount}</span> tx</span>
        ) : (
          <span>{lang === 'zh' ? '心跳区块 · 没有事件' : 'Heartbeat block · no events'}</span>
        )}
        {' · '}
        <span className="mono">{signatureCount}</span> {lang === 'zh' ? '个签名' : 'signatures'}
        {' · '}
        {lang === 'zh' ? '由 ' : 'sealed by '}{block.sealedBy}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line-subtle bg-surface-sunken px-4 py-2 text-[12px]">
        <span className="mono text-secondary">0 gas · 0 token</span>
        {onClick ? (
          <button type="button" onClick={onClick} className="min-h-8 rounded-[6px] px-1.5 text-primary underline decoration-1 underline-offset-2 hover:decoration-2">
            {lang === 'zh' ? '查看区块' : 'View block'}
          </button>
        ) : null}
      </div>
    </article>
  )
}

/* ------------------------------------------------------------------ */
/* Escrow strip                                                         */
/* ------------------------------------------------------------------ */

export function EscrowStrip({
  grossMinor,
  currency,
  held,
}: {
  grossMinor: number
  currency: string
  held: boolean
}) {
  const { lang, t } = useI18n()
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line bg-surface-sunken px-3 py-2.5">
      <span className="flex items-center gap-2 text-[13px] text-secondary">
        {held ? <Lock size={15} className="text-accent-text" aria-hidden="true" /> : <ShieldCheck size={15} aria-hidden="true" />}
        {held ? (lang === 'zh' ? '资金已托管' : 'Escrow funded') : lang === 'zh' ? '尚未托管' : 'Not funded'}
      </span>
      <span className="flex items-center gap-2">
        <Amount amountMinor={grossMinor} currency={currency} />
        <SandboxChip />
      </span>
      {held ? <span className="text-[12px] text-muted">{t('state.releaseRule')}</span> : null}
    </div>
  )
}
