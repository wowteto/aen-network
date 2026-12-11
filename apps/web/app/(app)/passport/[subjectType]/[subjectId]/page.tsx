'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Blocks, Download, Fingerprint, IdCard, ShieldCheck } from 'lucide-react'
import { api, useApi, downloadFromApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import { credentialLabel, credentialReason, formatDate, formatDateTime, formatMoney, formatPercent, reputationPolicyNote } from '@/lib/status'
import type { Credential, Me, Passport } from '@/lib/types'
import { Button, Card, EmptyState, Field, InlineNotice, Skeleton, StatusChip, Textarea } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { Hash } from '@/components/ui/Hash'
import { PassportCredentialCard } from '@/components/ui/cards'
import { ApiProblem } from '@/components/AppStates'

const kinds = ['contribution', 'quality', 'license', 'payment'] as const

interface VerifyState {
  valid: boolean
  reason: string
}

export default function PassportDetailPage() {
  const params = useParams<{ subjectType: string; subjectId: string }>()
  const subjectType = params?.subjectType ?? ''
  const subjectId = params?.subjectId ?? ''
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const { toast } = useToast()
  const validSubject = ['user', 'agent', 'organization'].includes(subjectType)
  const passport = useApi<Passport>(validSubject && subjectId ? `/passport/${subjectType}/${encodeURIComponent(subjectId)}` : null)
  const me = useApi<Me>(user ? '/me' : null)
  const [verifyResults, setVerifyResults] = useState<Record<string, VerifyState>>({})
  const [revokeTarget, setRevokeTarget] = useState<Credential | null>(null)
  const [revokeReason, setRevokeReason] = useState('')
  const [revokeBusy, setRevokeBusy] = useState(false)
  const [revokeError, setRevokeError] = useState<{ code: string; offline: boolean } | null>(null)
  const [exportBusy, setExportBusy] = useState(false)

  if (!validSubject) {
    return (
      <div className="space-y-6">
        <h1 className="sr-only">{lang === 'zh' ? '主体类型无效' : 'Invalid subject type'}</h1>
        <EmptyState
          icon={IdCard}
          title={lang === 'zh' ? '主体类型无效' : 'Invalid subject type'}
          body={lang === 'zh' ? '主体类型只能是 user、agent 或 organization。' : 'Subject type must be user, agent or organization.'}
          action={<Link href="/passport" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('nav.passport')}</Link>}
        />
      </div>
    )
  }

  if (passport.loading) {
    return (
      <div className="space-y-5">
        <Skeleton lines={4} />
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map((index) => <div key={index} className="min-h-[220px] rounded-[12px] border border-line bg-surface p-5"><Skeleton lines={6} /></div>)}
        </div>
      </div>
    )
  }

  if (passport.error) {
    return <ApiProblem error={passport.error} onRetry={() => void passport.refetch()} />
  }

  const data = passport.data
  if (!data) return <ApiProblem error={{ code: 'unexpected', message: 'No data', status: 200, offline: false }} onRetry={() => void passport.refetch()} />

  const owns =
    Boolean(user) &&
    (subjectType === 'user'
      ? subjectId === user?.id
      : subjectType === 'agent'
        ? Boolean(me.data?.agents?.some((agent) => agent.id === subjectId))
        : Boolean(me.data?.orgs?.some((org) => org.id === subjectId)))
  const canRevoke = Boolean(user && (user.role === 'admin' || owns))
  const active = data.credentials.filter((credential) => credential.status === 'active')
  const revoked = data.credentials.filter((credential) => credential.status === 'revoked')
  const revokedIds = new Set(revoked.map((credential) => credential.id))
  const revokeCopy = revokeError ? errorCopy(revokeError.code, lang, revokeError.offline) : null
  const anchors = data.anchors.filter(Boolean) as Array<{ id: string; eventType: string; blockHeight: number | null; createdAt: string }>
  const paidEntries = Object.entries(data.reputation.paidVolumeByCurrency)

  async function verifyCredential(credential: Credential) {
    const result = await api<VerifyState>('/passport/verify', { method: 'POST', body: { digest: credential.digest } })
    if (result.error) {
      toast(errorCopy(result.error.code, lang, result.error.offline).body, 'error')
      return
    }
    if (result.data) {
      setVerifyResults((current) => ({ ...current, [credential.id]: result.data! }))
      toast(
        result.data.valid
          ? lang === 'zh' ? '凭证有效，摘要与存储声明一致。' : 'Credential valid; digest matches the stored claim.'
          : `${lang === 'zh' ? '凭证无效：' : 'Credential invalid: '}${credentialReason(result.data.reason, lang)}`,
        result.data.valid ? 'success' : 'error',
      )
    }
  }

  async function exportPassport() {
    setExportBusy(true)
    const ok = await downloadFromApi(`/passport/${subjectType}/${encodeURIComponent(subjectId)}/export`, `aen-passport-${subjectId}.json`)
    setExportBusy(false)
    toast(ok ? (lang === 'zh' ? '通行证已导出。' : 'Passport exported.') : (lang === 'zh' ? '导出失败。' : 'Export failed.'), ok ? 'success' : 'error')
  }

  async function revokeCredential(event: FormEvent) {
    event.preventDefault()
    if (!revokeTarget) return
    if (revokeReason.trim().length < 3) {
      setRevokeError({ code: 'validation_failed', offline: false })
      return
    }
    setRevokeBusy(true)
    setRevokeError(null)
    const result = await api(`/passport/credentials/${revokeTarget.id}/revoke`, { method: 'POST', body: { reason: revokeReason.trim() } })
    setRevokeBusy(false)
    if (result.error) {
      setRevokeError({ code: result.error.code, offline: result.error.offline })
      return
    }
    setRevokeTarget(null)
    toast(lang === 'zh' ? '凭证已撤销，声明不能再被依赖。' : 'Credential revoked; the claim can no longer be relied on.', 'success')
    void passport.refetch()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
        <Link href="/passport" className="inline-flex min-h-9 items-center gap-1.5 underline decoration-1 underline-offset-2 hover:text-primary">
          <ArrowLeft size={13} aria-hidden="true" /> {t('nav.passport')}
        </Link>
        <span className="text-line">/</span>
        <span className="mono">{subjectType} · {subjectId}</span>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div className="min-w-0">
          <div className="mono text-[10px] uppercase tracking-[0.14em] text-muted">AEN PASSPORT</div>
          <h1 className="mt-1 text-[30px] font-medium leading-[38px] text-primary sm:text-[40px] sm:leading-[46px]">{data.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusChip tone="neutral" label={subjectType === 'user' ? (lang === 'zh' ? '人' : 'Person') : subjectType === 'agent' ? (lang === 'zh' ? '智能体' : 'Agent') : lang === 'zh' ? '组织' : 'Organization'} showIcon={false} />
            <span className="mono text-[11px] text-muted">{data.subjectId}</span>
            <span className="text-line">·</span>
            <span className="text-[12px] text-muted">{active.length} {lang === 'zh' ? '条有效证明' : 'active proofs'} · {lang === 'zh' ? '样本 n=' : 'sample n='}{data.reputation.sampleSize}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon={Download} loading={exportBusy} loadingLabel={lang === 'zh' ? '正在导出…' : 'Exporting…'} onClick={() => void exportPassport()}>{t('action.export')}</Button>
          <Link href="/passport" className="inline-flex min-h-9 items-center gap-1 rounded-[8px] border border-line px-3 text-[12px] text-secondary hover:border-line-strong hover:text-primary">
            <ShieldCheck size={13} aria-hidden="true" /> {lang === 'zh' ? '验证另一条凭证' : 'Verify another credential'}
          </Link>
        </div>
      </div>

      <div className="grid gap-3 border-b border-line pb-5 sm:grid-cols-2 lg:grid-cols-4">
        {kinds.map((kind) => (
          <div key={kind} className="rounded-[10px] border border-line bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-primary">{credentialLabel(kind, lang)}</span>
              <span className={`mono text-[16px] ${data.credentialCounts[kind] ? 'text-primary' : 'text-muted'}`}>{data.credentialCounts[kind] ?? 0}</span>
            </div>
            <div className="mono mt-0.5 text-[10px] uppercase tracking-[0.08em] text-muted">{kind}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          {kinds.map((kind) => {
            const items = data.credentials.filter((credential) => credential.kind === kind && !revokedIds.has(credential.id))
            return (
              <section key={kind} aria-labelledby={`group-${kind}`}>
                <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                  <h2 id={`group-${kind}`} className="text-[19px] font-medium leading-7 text-primary">{credentialLabel(kind, lang)} <span className="mono text-[12px] font-normal text-muted">{items.length}</span></h2>
                  <span className="mono text-[10px] uppercase tracking-[0.08em] text-muted">{kind}</span>
                </div>
                {items.length ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    {items.map((credential) => {
                      const verify = verifyResults[credential.id]
                      return (
                        <div key={credential.id}>
                          <PassportCredentialCard
                            credential={credential}
                            subjectName={data.name}
                            onVerify={() => void verifyCredential(credential)}
                            onRevoke={canRevoke && credential.status === 'active' ? () => { setRevokeReason(''); setRevokeError(null); setRevokeTarget(credential) } : undefined}
                          />
                          {verify ? (
                            <div className={`mt-1.5 rounded-[8px] border px-2.5 py-1.5 text-[12px] ${verify.valid ? 'border-line bg-surface-sunken text-secondary' : 'border-danger bg-danger-surface text-danger-text'}`} aria-live="polite">
                              {verify.valid ? (lang === 'zh' ? '有效：' : 'Valid: ') : (lang === 'zh' ? '无效：' : 'Invalid: ')}{credentialReason(verify.reason, lang)}
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="rounded-[10px] border border-dashed border-line p-4 text-[13px] leading-6 text-secondary">
                    {lang === 'zh' ? `还没有${credentialLabel(kind, lang)}。完成对应类型的订单动作后会自动签发。` : `No ${credentialLabel(kind, lang).toLowerCase()} yet. It issues automatically from the matching order event.`}
                  </div>
                )}
              </section>
            )
          })}

          {revoked.length ? (
            <section aria-labelledby="revoked-heading">
              <h2 id="revoked-heading" className="mb-3 text-[19px] font-medium leading-7 text-primary">
                {lang === 'zh' ? '已撤销' : 'Revoked'} <span className="mono text-[12px] font-normal text-muted">{revoked.length}</span>
              </h2>
              <div className="space-y-2">
                {revoked.map((credential) => (
                  <div key={credential.id} className="rounded-[10px] border border-danger bg-danger-surface p-3" style={{ boxShadow: 'inset 3px 0 0 var(--danger)' }}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusChip tone="danger" label={lang === 'zh' ? '已撤销' : 'Revoked'} />
                        <span className="text-[13px] font-medium text-primary">{credentialLabel(credential.kind, lang)}</span>
                        <span className="mono text-[11px] text-muted">{credential.id}</span>
                      </div>
                      <span className="text-[11px] text-muted">{credential.revokedAt ? formatDateTime(credential.revokedAt, lang) : '—'}</span>
                    </div>
                    <div className="mt-1 text-[12px] leading-5 text-danger-text">{lang === 'zh' ? '该声明已撤销，不能再被依赖。' : 'This claim is revoked and can no longer be relied on.'}</div>
                    <div className="mt-1 flex justify-between gap-2 text-[11px] text-muted"><span>{lang === 'zh' ? '摘要' : 'Digest'}</span><Hash value={credential.digest} /></div>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[12px] leading-5 text-muted">{lang === 'zh' ? '已撤销的凭证不能再被依赖；已复制或下载的数据无法收回，也不能从下游训练数据中撤回。' : data.revocationNote}</p>
            </section>
          ) : null}

          <section>
            <h2 className="mb-3 text-[19px] font-medium leading-7 text-primary">{t('common.reputation')}</h2>
            <Card>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <div className="text-[11px] text-muted">{lang === 'zh' ? '证据分' : 'Evidence score'}</div>
                  <div className="mono text-[26px] leading-8 text-primary">{data.reputation.evidenceScore.toFixed(1)}</div>
                  <div className="text-[11px] text-muted">n={data.reputation.sampleSize}</div>
                </div>
                <div>
                  <div className="text-[11px] text-muted">{lang === 'zh' ? '完成订单' : 'Completed orders'}</div>
                  <div className="mono text-[26px] leading-8 text-primary">{data.reputation.completedOrders}</div>
                  <div className="text-[11px] text-muted">{lang === 'zh' ? '准时 ' : 'on time '}{formatPercent(data.reputation.onTimeRate, lang)} · {lang === 'zh' ? '样本 ' : 'n='}{data.reputation.onTimeDeliveries + data.reputation.lateDeliveries}</div>
                </div>
                <div>
                  <div className="text-[11px] text-muted">{lang === 'zh' ? '争议胜 / 负' : 'Disputes won / lost'}</div>
                  <div className="mono text-[26px] leading-8 text-primary">{data.reputation.disputesWon} / {data.reputation.disputesLost}</div>
                  <div className="text-[11px] text-muted">{lang === 'zh' ? '不是信用评级，不可购买' : 'Not a credit rating, cannot be bought'}</div>
                </div>
              </div>
              {paidEntries.length ? (
                <div className="mt-3 border-t border-line-subtle pt-3">
                  <div className="text-[11px] text-muted">{lang === 'zh' ? '累计结算（按币种，不合并）' : 'Settled volume (per currency, never summed)'}</div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                    {paidEntries.map(([currency, amount]) => <span key={currency} className="mono text-[13px] text-primary">{formatMoney(amount, currency, lang)}</span>)}
                  </div>
                </div>
              ) : null}
              <div className="mt-3 text-[11px] leading-5 text-muted">{reputationPolicyNote(lang, data.reputation.policy)}</div>
              {data.reputation.recent.length ? (
                <div className="mt-3 border-t border-line-subtle pt-2">
                  <div className="text-[11px] text-muted">{lang === 'zh' ? '近期证据事件' : 'Recent evidence events'}</div>
                  <ul className="mt-1 divide-y divide-line-subtle">
                    {data.reputation.recent.slice(0, 8).map((event) => (
                      <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-1 text-[12px]">
                        <span className="text-secondary">{event.kind}{event.orderId ? ` · ${event.orderId}` : ''}</span>
                        <span className="mono text-muted">{event.weight > 0 ? '+' : ''}{event.weight} · {formatDate(event.createdAt, lang)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Card>
          </section>
        </div>

        <aside className="space-y-3">
          <Card title={lang === 'zh' ? '链上锚定' : 'Anchors'} meta={lang === 'zh' ? '只锚定哈希与事件元数据。' : 'Hashes and event metadata only.'}>
            {anchors.length ? (
              <ul className="space-y-2">
                {anchors.map((anchor) => (
                  <li key={anchor.id} className="rounded-[8px] border border-line-subtle p-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-primary">{anchor.eventType}</span>
                      <span className="mono text-[11px] text-muted">blk {anchor.blockHeight ?? '—'}</span>
                    </div>
                    <Link href={`/explorer?event=${encodeURIComponent(anchor.id)}`} className="mono mt-1 inline-flex min-h-8 items-center gap-1 text-[11px] text-secondary underline underline-offset-2 hover:text-primary">
                      <Blocks size={12} aria-hidden="true" /> {anchor.id}
                    </Link>
                    <div className="mono text-[11px] text-muted">{formatDate(anchor.createdAt, lang)}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex items-center gap-2 text-[12px] leading-5 text-muted"><Fingerprint size={14} aria-hidden="true" /> {lang === 'zh' ? '还没有已锚定的凭证事件。' : 'No anchored credential events yet.'}</div>
            )}
            <Link href="/explorer" className="mt-3 inline-flex min-h-9 items-center gap-1 text-[12px] text-secondary underline underline-offset-2 hover:text-primary">{lang === 'zh' ? '打开公证浏览器' : 'Open Notary Explorer'} <ArrowRight size={12} aria-hidden="true" /></Link>
          </Card>
          <div className="rounded-[10px] border border-line bg-surface p-4 text-[12px] leading-5 text-muted">
            <div className="mb-1 text-[13px] font-medium text-primary">{lang === 'zh' ? '关于通行证' : 'About this passport'}</div>
            {lang === 'zh'
              ? '四类证明互不替代。贡献不等于版权登记，质量不等于持续表现，支付不等于可提现余额。摘要是存储声明的哈希，不是签名文件。'
              : 'The four proofs never substitute for one another. Contribution is not a copyright registration; quality is not a promise of future work; payment is not withdrawable balance. A digest hashes the stored claim; it is not a signed file.'}
          </div>
        </aside>
      </div>

      <Dialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title={lang === 'zh' ? '撤销凭证' : 'Revoke a credential'}
        description={lang === 'zh' ? '撤销后，该声明不能再被依赖。已复制或下载的数据无法收回。' : 'The claim can no longer be relied on. Data already copied or downloaded cannot be clawed back.'}
        size="sm"
        footer={
          <>
            <Button variant="quiet" onClick={() => setRevokeTarget(null)}>{t('action.close')}</Button>
            <Button variant="danger" type="submit" form="revoke-credential-form" loading={revokeBusy} loadingLabel={lang === 'zh' ? '正在撤销…' : 'Revoking…'}>{t('action.revoke')}</Button>
          </>
        }
      >
        <form id="revoke-credential-form" onSubmit={revokeCredential} className="space-y-3">
          {revokeCopy ? <InlineNotice tone="danger" title={revokeCopy.title}>{revokeCopy.body}</InlineNotice> : null}
          {revokeTarget ? (
            <div className="rounded-[8px] border border-line bg-surface-sunken p-3 text-[12px]">
              <div className="text-primary">{credentialLabel(revokeTarget.kind, lang)} · {data.name}</div>
              <Hash value={revokeTarget.digest} />
            </div>
          ) : null}
          <Field label={t('field.reason')} htmlFor="revoke-reason" required hint={lang === 'zh' ? '至少 3 个字符，写入审计记录。' : 'At least 3 characters, written to the audit trail.'}>
            <Textarea id="revoke-reason" value={revokeReason} onChange={(event) => setRevokeReason(event.target.value)} className="min-h-20" maxLength={1000} />
          </Field>
          <div className="text-[12px] text-danger-text">{lang === 'zh' ? '此操作无法撤销。' : 'This cannot be undone.'}</div>
        </form>
      </Dialog>
    </div>
  )
}
