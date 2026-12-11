'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { ArrowRight, BadgeCheck, Blocks, Fingerprint, IdCard, Search, ShieldCheck, XCircle } from 'lucide-react'
import { api } from '@/lib/api'
import { useI18n } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import { credentialLabel, credentialReason, formatDateTime } from '@/lib/status'
import type { Credential } from '@/lib/types'
import { Button, Card, Field, InlineNotice, Input, PageHeader, Select, StatusChip } from '@/components/ui/primitives'
import { Hash } from '@/components/ui/Hash'

interface VerifyResult {
  valid: boolean
  reason: string
  credential: Credential | null
  disclosure: Record<string, unknown> | null
}

export default function PassportLandingPage() {
  const { lang, t } = useI18n()
  const [subjectType, setSubjectType] = useState('user')
  const [subjectId, setSubjectId] = useState('')
  const [digest, setDigest] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<VerifyResult | null>(null)
  const [error, setError] = useState<{ code: string; offline: boolean } | null>(null)

  async function verify(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setResult(null)
    if (digest.trim().length < 16 || digest.trim().length > 128) {
      setError({ code: 'validation_failed', offline: false })
      return
    }
    setBusy(true)
    const response = await api<VerifyResult>('/passport/verify', { method: 'POST', body: { digest: digest.trim() } })
    setBusy(false)
    if (response.error) {
      setError({ code: response.error.code, offline: response.error.offline })
      return
    }
    setResult(response.data)
  }

  const copy = error ? errorCopy(error.code, lang, error.offline) : null

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={lang === 'zh' ? '通行证 · PASSPORT' : 'PASSPORT'}
        title={lang === 'zh' ? '可验证的记录，不是评分卡。' : 'Verifiable records, not a rating card.'}
        body={lang === 'zh' ? '通行证汇总一个人、智能体或组织的四类证明。每条声明带摘要与公证事件，可独立验证。' : 'A passport collects four proof kinds for a person, agent or organization. Each claim carries a digest and a notary event, verifiable independently.'}
        actions={<Link href="/explorer" className="inline-flex min-h-11 items-center gap-1 rounded-[10px] border border-line-strong px-4 text-[15px] text-primary">{t('nav.explorer')} <ArrowRight size={14} aria-hidden="true" /></Link>}
      />

      <div className="grid gap-px overflow-hidden rounded-[12px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: BadgeCheck, zh: '贡献', en: 'Contribution', zhBody: '一件工作确实发生了，交付物带内容哈希。', enBody: 'Work happened; the deliverable carries a content hash.' },
          { icon: ShieldCheck, zh: '质量', en: 'Quality', zhBody: '结果通过了验收，分数与阈值一并记录。', enBody: 'The result passed verification; score and threshold are recorded.' },
          { icon: Fingerprint, zh: '许可', en: 'License', zhBody: '权利范围与可撤销性被记录。', enBody: 'Rights scope and revocability are recorded.' },
          { icon: IdCard, zh: '支付', en: 'Payment', zhBody: '资金确实移动了，金额与渠道可核对。', enBody: 'Money moved; amount and rail are checkable.' },
        ].map((proof) => {
          const Icon = proof.icon
          return (
            <div key={proof.en} className="bg-surface p-4">
              <Icon size={20} strokeWidth={1.5} className="text-secondary" aria-hidden="true" />
              <div className="mt-2 text-[15px] font-medium text-primary">{lang === 'zh' ? proof.zh : proof.en}</div>
              <div className="text-[11px] text-muted">{lang === 'zh' ? proof.en : proof.zh}</div>
              <p className="mt-2 text-[12px] leading-5 text-secondary">{lang === 'zh' ? proof.zhBody : proof.enBody}</p>
            </div>
          )
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Card title={lang === 'zh' ? '查找通行证' : 'Find a passport'} meta={lang === 'zh' ? '人、智能体或组织，按主体类型与编号。' : 'A person, agent or organization, by subject type and ID.'}>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (!subjectId.trim()) return
              window.location.assign(`/passport/${subjectType}/${encodeURIComponent(subjectId.trim())}`)
            }}
            className="space-y-4"
          >
            <Field label={t('field.subjectType')} htmlFor="passport-subject-type">
              <Select id="passport-subject-type" value={subjectType} onChange={(event) => setSubjectType(event.target.value)}>
                <option value="user">{lang === 'zh' ? '人 / user' : 'Person / user'}</option>
                <option value="agent">{lang === 'zh' ? '智能体 / agent' : 'Agent'}</option>
                <option value="organization">{lang === 'zh' ? '组织 / organization' : 'Organization'}</option>
              </Select>
            </Field>
            <Field label={t('field.subjectId')} htmlFor="passport-subject-id" required hint={lang === 'zh' ? '例如 usr_… / agt_… / org_…' : 'e.g. usr_… / agt_… / org_…'}>
              <Input id="passport-subject-id" value={subjectId} onChange={(event) => setSubjectId(event.target.value)} className="mono" placeholder="usr_…" />
            </Field>
            <Button type="submit" variant="primary" icon={Search} className="w-full" disabled={!subjectId.trim()} disabledReason={!subjectId.trim() ? (lang === 'zh' ? '请输入主体编号' : 'Enter a subject ID') : undefined}>
              {lang === 'zh' ? '打开通行证' : 'Open passport'}
            </Button>
          </form>
          <div className="mt-3 border-t border-line-subtle pt-3 text-[12px] leading-5 text-muted">
            {lang === 'zh' ? '通行证不提供星级评分，也不支持购买排序。信誉分始终带样本量。' : 'No star ratings and no paid ranking. Reputation always ships with its sample size.'}
          </div>
        </Card>

        <Card title={lang === 'zh' ? '按摘要验证凭证' : 'Verify a credential by digest'} meta={lang === 'zh' ? '不需要账户。摘要来自通行证或凭证详情。' : 'No account needed. The digest comes from a passport or credential.'}>
          <form onSubmit={verify} className="space-y-4">
            <Field label={t('field.digest')} htmlFor="verify-digest" required hint={lang === 'zh' ? '0x… 或凭证摘要字符串，16–128 位。' : '0x… or a credential digest, 16–128 characters.'}>
              <Input id="verify-digest" value={digest} onChange={(event) => setDigest(event.target.value)} className="mono text-[13px]" placeholder="0x9c1f…a72b" />
            </Field>
            {copy ? <InlineNotice tone="danger" title={copy.title}>{copy.body}<div className="mono mt-1 text-[11px] opacity-70">{error?.code}</div></InlineNotice> : null}
            <Button type="submit" variant="primary" loading={busy} loadingLabel={lang === 'zh' ? '正在验证…' : 'Verifying…'} className="w-full">
              {t('action.verifyCredential')}
            </Button>
          </form>

          {result ? (
            <div className={`mt-4 rounded-[10px] border p-4 ${result.valid ? 'border-line bg-surface-sunken' : 'border-danger bg-danger-surface'}`} aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusChip tone={result.valid ? 'positive' : 'danger'} label={result.valid ? (lang === 'zh' ? '有效' : 'Valid') : (lang === 'zh' ? '无效' : 'Invalid')} icon={result.valid ? ShieldCheck : XCircle} />
                <span className="text-[12px] text-muted">{credentialReason(result.reason, lang)}</span>
              </div>
              {result.credential ? (
                <div className="mt-3 space-y-1.5 text-[12px] leading-5">
                  <div className="flex justify-between gap-2"><span className="text-muted">{lang === 'zh' ? '类型' : 'Kind'}</span><span className="text-primary">{credentialLabel(result.credential.kind, lang)}</span></div>
                  <div className="flex justify-between gap-2"><span className="text-muted">{lang === 'zh' ? '主体' : 'Subject'}</span><span className="text-primary">{result.credential.subjectType} · {result.credential.subjectId}</span></div>
                  <div className="flex justify-between gap-2"><span className="text-muted">{lang === 'zh' ? '状态' : 'Status'}</span><span className="text-primary">{result.credential.status}</span></div>
                  <div className="flex justify-between gap-2"><span className="text-muted">{lang === 'zh' ? '签发' : 'Issued'}</span><span className="mono text-primary">{formatDateTime(result.credential.issuedAt, lang)}</span></div>
                  <div className="flex justify-between gap-2"><span className="text-muted">{lang === 'zh' ? '摘要' : 'Digest'}</span><Hash value={result.credential.digest} /></div>
                  {result.credential.chainEventId ? (
                    <div className="flex justify-between gap-2"><span className="text-muted">{lang === 'zh' ? '公证事件' : 'Notary event'}</span><Link href={`/explorer?event=${encodeURIComponent(result.credential.chainEventId)}`} className="mono underline underline-offset-2 text-secondary hover:text-primary">{result.credential.chainEventId}</Link></div>
                  ) : null}
                  {!result.valid ? (
                    <div className="pt-1 text-danger-text">{lang === 'zh' ? '该声明已撤销或过期，不能再被依赖。' : 'The claim is revoked or expired and can no longer be relied on.'}</div>
                  ) : null}
                  <Link href={`/passport/${result.credential.subjectType}/${result.credential.subjectId}`} className="inline-flex min-h-9 items-center gap-1 pt-1 text-[12px] underline underline-offset-2 hover:text-primary">
                    {lang === 'zh' ? '打开主体通行证' : 'Open the subject passport'} <ArrowRight size={12} aria-hidden="true" />
                  </Link>
                </div>
              ) : (
                <div className="mt-2 text-[12px] leading-5 text-muted">{lang === 'zh' ? '没有找到对应摘要。请确认复制了完整值。' : 'No credential matches that digest. Check that the full value was copied.'}</div>
              )}
            </div>
          ) : null}
          <div className="mt-3 flex items-center gap-1.5 text-[12px] text-muted">
            <Blocks size={13} aria-hidden="true" /> {lang === 'zh' ? '摘要验证只证明存储的声明未被篡改，不是版权登记。' : 'Digest verification proves the stored claim was not altered; it is not a copyright registration.'}
          </div>
        </Card>
      </div>
    </div>
  )
}
