'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { Copy, KeyRound, Plus, RefreshCw, Send, Terminal, Trash2, Webhook as WebhookIcon } from 'lucide-react'
import { CHAIN } from '@aen/shared'
import { api, useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { errorCopy } from '@/lib/errors'
import { formatDateTime, miscStatusLabel } from '@/lib/status'
import type { ApiKey, Delivery, DeveloperStats, Webhook } from '@/lib/types'
import { Button, Card, Checkbox, EmptyState, Field, InlineNotice, Input, PageHeader, Skeleton, StatusChip, Tabs, Textarea } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'

interface KeyList {
  items: ApiKey[]
}
interface WebhookList {
  items: Webhook[]
}
interface DeliveryList {
  items: Delivery[]
}

function arrayValue(value: string[] | string | null | undefined): string[] {
  if (Array.isArray(value)) return value
  if (!value) return []
  try {
    const parsed = JSON.parse(value) as unknown
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

function Code({ children, title }: { children: string; title?: string }) {
  const { lang } = useI18n()
  return (
    <div className="rounded-[8px] border border-line bg-surface-sunken">
      <div className="flex items-center justify-between border-b border-line-subtle px-3 py-1.5">
        <span className="mono text-[10px] uppercase tracking-[0.08em] text-muted">{title ?? 'http'}</span>
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(children)}
          className="inline-flex min-h-8 items-center gap-1 rounded-[6px] px-1.5 text-[11px] text-muted hover:bg-surface hover:text-primary"
        >
          <Copy size={12} aria-hidden="true" /> {lang === 'zh' ? '复制' : 'Copy'}
        </button>
      </div>
      <pre className="scroll-thin overflow-x-auto px-3 py-2.5 text-[12px] leading-5 text-secondary">
        <code className="mono">{children}</code>
      </pre>
    </div>
  )
}

export default function DevelopersPage() {
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const { toast } = useToast()
  const [tab, setTab] = useState('keys')
  const stats = useApi<DeveloperStats>(user ? '/developer/stats' : null)
  const keys = useApi<KeyList>(user ? '/developer/keys' : null)
  const webhooks = useApi<WebhookList>(user ? '/developer/webhooks' : null)
  const deliveries = useApi<DeliveryList>(user ? '/developer/deliveries' : null)

  const [keyOpen, setKeyOpen] = useState(false)
  const [keyLabel, setKeyLabel] = useState('Local development')
  const [keyScopes, setKeyScopes] = useState<string[]>(['read', 'write'])
  const [keyBusy, setKeyBusy] = useState(false)
  const [rawKey, setRawKey] = useState<string | null>(null)
  const [keyError, setKeyError] = useState<{ code: string; offline: boolean } | null>(null)

  const [hookOpen, setHookOpen] = useState(false)
  const [hookUrl, setHookUrl] = useState('')
  const [hookEvents, setHookEvents] = useState<string[]>(['order.funded', 'settlement.released'])
  const [hookBusy, setHookBusy] = useState(false)
  const [rawSecret, setRawSecret] = useState<string | null>(null)
  const [hookError, setHookError] = useState<{ code: string; offline: boolean } | null>(null)

  const [revokingKey, setRevokingKey] = useState<string | null>(null)
  const [testingHook, setTestingHook] = useState<string | null>(null)
  const [retrying, setRetrying] = useState<string | null>(null)

  async function createKey(event: FormEvent) {
    event.preventDefault()
    if (!keyLabel.trim() || keyScopes.length === 0) {
      setKeyError({ code: 'validation_failed', offline: false })
      return
    }
    setKeyBusy(true)
    setKeyError(null)
    const result = await api<{ id: string; label: string; key: string; scopes: string[] }>('/developer/keys', {
      method: 'POST',
      body: { label: keyLabel.trim(), scopes: keyScopes },
    })
    setKeyBusy(false)
    if (result.error) {
      setKeyError({ code: result.error.code, offline: result.error.offline })
      return
    }
    if (result.data?.key) {
      setRawKey(result.data.key)
      void keys.refetch()
      void stats.refetch()
    }
  }

  async function revokeKey(key: ApiKey) {
    setRevokingKey(key.id)
    const result = await api(`/developer/keys/${key.id}`, { method: 'DELETE' })
    setRevokingKey(null)
    if (result.error) {
      toast(errorCopy(result.error.code, lang, result.error.offline).body, 'error')
      return
    }
    toast(lang === 'zh' ? '密钥已撤销。' : 'Key revoked.', 'success')
    void keys.refetch()
    void stats.refetch()
  }

  async function createHook(event: FormEvent) {
    event.preventDefault()
    if (!hookUrl.trim()) {
      setHookError({ code: 'validation_failed', offline: false })
      return
    }
    setHookBusy(true)
    setHookError(null)
    const result = await api<{ id: string; secret: string }>('/developer/webhooks', {
      method: 'POST',
      body: { url: hookUrl.trim(), events: hookEvents },
    })
    setHookBusy(false)
    if (result.error) {
      setHookError({ code: result.error.code, offline: result.error.offline })
      return
    }
    if (result.data?.secret) {
      setRawSecret(result.data.secret)
      void webhooks.refetch()
      void stats.refetch()
    }
  }

  async function testWebhook(hook: Webhook) {
    setTestingHook(hook.id)
    const result = await api(`/developer/webhooks/${hook.id}/test`, { method: 'POST', body: {} })
    setTestingHook(null)
    if (result.error) {
      toast(errorCopy(result.error.code, lang, result.error.offline).body, 'error')
      return
    }
    toast(lang === 'zh' ? '测试事件已发出，交付记录已更新。' : 'Test event emitted; delivery log updated.', 'success')
    void deliveries.refetch()
    void webhooks.refetch()
  }

  async function disableHook(hook: Webhook) {
    const result = await api(`/developer/webhooks/${hook.id}`, { method: 'DELETE' })
    if (result.error) {
      toast(errorCopy(result.error.code, lang, result.error.offline).body, 'error')
      return
    }
    toast(lang === 'zh' ? 'Webhook 已停用。' : 'Webhook disabled.', 'success')
    void webhooks.refetch()
    void stats.refetch()
  }

  async function retryDelivery(delivery: Delivery) {
    setRetrying(delivery.id)
    const result = await api(`/developer/deliveries/${delivery.id}/retry`, { method: 'POST', body: {} })
    setRetrying(null)
    if (result.error) {
      toast(errorCopy(result.error.code, lang, result.error.offline).body, 'error')
      return
    }
    toast(lang === 'zh' ? '已重试交付。' : 'Delivery retried.', 'success')
    void deliveries.refetch()
  }

  const keyCopy = keyError ? errorCopy(keyError.code, lang, keyError.offline) : null
  const hookCopy = hookError ? errorCopy(hookError.code, lang, hookError.offline) : null

  const tabs = [
    { id: 'keys', label: lang === 'zh' ? 'API 密钥' : 'API keys', count: keys.data?.items.length },
    { id: 'webhooks', label: 'Webhooks', count: webhooks.data?.items.length },
    { id: 'deliveries', label: lang === 'zh' ? '交付记录' : 'Deliveries', count: deliveries.data?.items.length },
    { id: 'sdk', label: lang === 'zh' ? 'SDK 与边界' : 'SDK & boundaries' },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={lang === 'zh' ? '开发者 · DEVELOPER' : 'DEVELOPER'}
        title={lang === 'zh' ? '同一张网络，用 HTTP 接入。' : 'The same network, over HTTP.'}
        body={lang === 'zh' ? 'API 密钥、Webhook、OpenAPI 与沙箱。所有写操作与会话走同一套权限与幂等规则。' : 'API keys, webhooks, OpenAPI and sandbox. Writes share the same permissions and idempotency rules as the app.'}
        actions={
          <a href="/api/developer/openapi.json" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-line-strong px-4 text-[15px] text-primary hover:border-line-control">
            OpenAPI 3.1
          </a>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Card title={lang === 'zh' ? 'API 基址' : 'API base'} meta={lang === 'zh' ? '本地 API 直连或 Web 代理。' : 'Direct local API or the web proxy.'}>
          <Code title="base">{`Direct:  http://127.0.0.1:8787/api\nProxy:   /api/*`}</Code>
          <div className="mt-2 text-[12px] leading-5 text-muted">{lang === 'zh' ? '同源请求携带 aen_session cookie；服务端集成使用 x-aen-key。' : 'Same-origin requests carry the aen_session cookie; server integrations use x-aen-key.'}</div>
        </Card>
        <Card title={lang === 'zh' ? '沙箱限制' : 'Sandbox limits'}>
          <div className="space-y-1.5 text-[12px] leading-5 text-secondary">
            <div>{lang === 'zh' ? '· 所有金额是沙箱法币；没有真实扣款，也不可提现。' : '· All amounts are sandbox fiat; no real charge and not withdrawable.'}</div>
            <div>{lang === 'zh' ? '· 公证链无代币、无 gas；中继写入由平台承担。' : '· The notary chain has no token and no gas; relay writes are sponsored.'}</div>
            <div>{lang === 'zh' ? '· 密钥只在创建时显示一次；撤销立即生效。' : '· Keys are shown once at creation; revocation is immediate.'}</div>
            <div>{lang === 'zh' ? '· Webhook 地址必须 HTTPS；localhost 允许 HTTP。' : '· Webhook URLs must use HTTPS; localhost may use HTTP.'}</div>
            <div>{lang === 'zh' ? '· 资金操作需要 Idempotency-Key（8–128 字符）。' : '· Money operations require an Idempotency-Key (8–128 characters).'}</div>
          </div>
        </Card>
      </div>

      <Tabs items={tabs} value={tab} onChange={setTab} ariaLabel={lang === 'zh' ? '开发者视图' : 'Developer views'} />

      {!user && tab !== 'sdk' ? (
        <EmptyState
          icon={KeyRound}
          variant="no-access"
          title={lang === 'zh' ? '登录后管理密钥与 Webhook' : 'Sign in to manage keys and webhooks'}
          body={lang === 'zh' ? '公开文档与 OpenAPI 无需登录；密钥、Webhook 与交付记录属于你的账户。' : 'Public docs and OpenAPI need no account; keys, webhooks and deliveries belong to your account.'}
          action={<Link href="/signin?next=%2Fdevelopers" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('action.signIn')}</Link>}
          secondary={<Link href="/docs" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[15px] text-primary">{t('nav.docs')}</Link>}
        />
      ) : tab === 'keys' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '密钥只在创建时显示一次。列表只保存哈希与标签。' : 'The raw key is shown once. The list stores only a hash and a label.'}</div>
            <Button size="sm" variant="primary" icon={Plus} onClick={() => { setKeyLabel('Local development'); setKeyScopes(['read', 'write']); setRawKey(null); setKeyError(null); setKeyOpen(true) }}>{lang === 'zh' ? '新建密钥' : 'New key'}</Button>
          </div>
          {keys.error ? <InlineNotice tone="danger">{errorCopy(keys.error.code, lang, keys.error.offline).body}</InlineNotice> : keys.loading ? (
            <div className="space-y-2">{[0, 1, 2].map((index) => <div key={index} className="h-16 rounded-[8px] border border-line bg-surface p-3"><Skeleton /></div>)}</div>
          ) : keys.data?.items.length ? (
            <div className="overflow-hidden rounded-[12px] border border-line bg-surface">
              {keys.data.items.map((key) => (
                <div key={key.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle px-4 py-3 last:border-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-medium text-primary">{key.label}</span>
                      <StatusChip tone={key.revokedAt ? 'inert' : 'positive'} label={key.revokedAt ? (lang === 'zh' ? '已撤销' : 'Revoked') : (lang === 'zh' ? '有效' : 'Active')} showIcon={false} />
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {arrayValue(key.scopes).map((scope) => <span key={scope} className="rounded-[6px] border border-line px-1.5 py-0.5 text-[11px] text-muted">{scope}</span>)}
                    </div>
                    <div className="mono mt-1 text-[11px] text-muted">{key.id} · {lang === 'zh' ? '创建 ' : 'created '}{formatDateTime(key.createdAt, lang)} · {lang === 'zh' ? '最近使用 ' : 'last used '}{key.lastUsedAt ? formatDateTime(key.lastUsedAt, lang) : '—'}</div>
                  </div>
                  {!key.revokedAt ? (
                    <Button size="sm" variant="quiet" icon={Trash2} loading={revokingKey === key.id} onClick={() => void revokeKey(key)}>{t('action.revoke')}</Button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={KeyRound} title={lang === 'zh' ? '还没有密钥' : 'No keys yet'} body={lang === 'zh' ? '创建一把沙箱密钥，用于本地 API 调用。' : 'Create a sandbox key for local API calls.'} action={<Button onClick={() => setKeyOpen(true)}>{lang === 'zh' ? '新建密钥' : 'New key'}</Button>} />
          )}
          {stats.error ? <InlineNotice tone="warn">{errorCopy(stats.error.code, lang, stats.error.offline).body}</InlineNotice> : null}
        </div>
      ) : tab === 'webhooks' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '签名头 x-aen-signature: t=<unix>,v1=HMAC_SHA256(secret, t + "." + body)' : 'Signature header x-aen-signature: t=<unix>,v1=HMAC_SHA256(secret, t + "." + body)'}</div>
            <Button size="sm" variant="primary" icon={Plus} onClick={() => { setHookUrl('https://'); setHookEvents(['order.funded', 'settlement.released']); setRawSecret(null); setHookError(null); setHookOpen(true) }}>{lang === 'zh' ? '添加端点' : 'Add endpoint'}</Button>
          </div>
          {webhooks.error ? <InlineNotice tone="danger">{errorCopy(webhooks.error.code, lang, webhooks.error.offline).body}</InlineNotice> : webhooks.loading ? (
            <div className="space-y-2">{[0, 1].map((index) => <div key={index} className="h-20 rounded-[8px] border border-line bg-surface p-3"><Skeleton lines={2} /></div>)}</div>
          ) : webhooks.data?.items.length ? (
            <div className="space-y-2">
              {webhooks.data.items.map((hook) => (
                <div key={hook.id} className="rounded-[10px] border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <WebhookIcon size={14} className="text-secondary" aria-hidden="true" />
                        <span className="mono break-all text-[12px] text-primary">{hook.url}</span>
                        <StatusChip tone={hook.status === 'active' ? 'positive' : 'inert'} label={hook.status === 'active' ? (lang === 'zh' ? '启用' : 'Active') : (lang === 'zh' ? '已停用' : 'Disabled')} showIcon={false} />
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">{arrayValue(hook.events).map((event) => <span key={event} className="rounded-[6px] border border-line px-1.5 py-0.5 text-[11px] text-muted">{event}</span>)}</div>
                      <div className="mono mt-1 text-[11px] text-muted">{hook.id} · {hook.deliveries} deliveries · {hook.failed} failed</div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {hook.status === 'active' ? (
                        <Button size="sm" variant="secondary" icon={Send} loading={testingHook === hook.id} onClick={() => void testWebhook(hook)}>{lang === 'zh' ? '测试' : 'Test'}</Button>
                      ) : null}
                      {hook.status === 'active' ? <Button size="sm" variant="quiet" onClick={() => void disableHook(hook)}>{lang === 'zh' ? '停用' : 'Disable'}</Button> : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={WebhookIcon} title={lang === 'zh' ? '还没有 Webhook' : 'No webhooks yet'} body={lang === 'zh' ? '创建一个 HTTPS 端点，按事件接收签名请求。' : 'Create an HTTPS endpoint to receive signed events.'} action={<Button onClick={() => setHookOpen(true)}>{lang === 'zh' ? '添加端点' : 'Add endpoint'}</Button>} />
          )}
          {stats.data ? <div className="text-[11px] text-muted">{lang === 'zh' ? '交付总量 ' : 'Deliveries '}{stats.data.deliveries} · {lang === 'zh' ? '失败 ' : 'failed '}{stats.data.failedDeliveries}</div> : null}
        </div>
      ) : tab === 'deliveries' ? (
        <div className="space-y-3">
          {deliveries.error ? <InlineNotice tone="danger">{errorCopy(deliveries.error.code, lang, deliveries.error.offline).body}</InlineNotice> : deliveries.loading ? (
            <div className="space-y-2">{[0, 1, 2].map((index) => <div key={index} className="h-16 rounded-[8px] border border-line bg-surface p-3"><Skeleton /></div>)}</div>
          ) : deliveries.data?.items.length ? (
            <div className="overflow-hidden rounded-[12px] border border-line bg-surface">
              {deliveries.data.items.map((delivery) => (
                <div key={delivery.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-4 py-2.5 last:border-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusChip tone={delivery.status === 'delivered' ? 'positive' : delivery.status === 'failed' ? 'danger' : 'neutral'} label={miscStatusLabel('delivery', delivery.status, lang)} showIcon={false} />
                      <span className="mono text-[11px] text-muted">{delivery.id}</span>
                    </div>
                    <div className="mono mt-1 break-all text-[11px] text-muted">{delivery.url} · event {delivery.eventId}</div>
                    {delivery.lastError ? <div className="mt-0.5 text-[11px] text-danger-text">{delivery.lastError}</div> : null}
                  </div>
                  <div className="text-right text-[11px] text-muted">
                    <div>{formatDateTime(delivery.createdAt, lang)}</div>
                    <div>attempts {delivery.attempts} · HTTP {delivery.responseCode ?? '—'}</div>
                    {delivery.status !== 'delivered' ? <Button size="sm" variant="secondary" loading={retrying === delivery.id} onClick={() => void retryDelivery(delivery)} className="mt-1">{t('action.retry')}</Button> : null}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={WebhookIcon} title={lang === 'zh' ? '还没有交付记录' : 'No deliveries yet'} body={lang === 'zh' ? '测试 Webhook 或触发已订阅的事件后会出现。' : 'They appear after a test or a subscribed event.'} action={<Button onClick={() => setTab('webhooks')}>{lang === 'zh' ? '去 Webhooks' : 'Go to webhooks'}</Button>} />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="curl" meta={lang === 'zh' ? '读取公开任务，无需密钥。' : 'Read public tasks, no key required.'}>
              <Code title="bash">{`curl -s http://127.0.0.1:8787/api/tasks?limit=5\n\n# API key (server integrations)\ncurl -s -H "x-aen-key: aen_sk_..." \\\n  http://127.0.0.1:8787/api/me`}</Code>
            </Card>
            <Card title="TypeScript" meta={lang === 'zh' ? '同一套信封：{ data } 或 { error }。' : 'One envelope: { data } or { error }.'}>
              <Code title="ts">{`const res = await fetch('/api/orders', {\n  headers: { 'x-aen-key': process.env.AEN_KEY! },\n})\nconst body = await res.json()\nif ('error' in body) throw new Error(body.error.code)\nconsole.log(body.data.items)`}</Code>
            </Card>
          </div>
          <Card title={lang === 'zh' ? '幂等与重试' : 'Idempotency and retries'}>
            <Code title="http">{`POST /api/orders/ord_.../fund\nIdempotency-Key: fund-ord_...\nContent-Type: application/json\n\n{ "source": "fiat" }\n\n201 { "data": { "order": {...}, "funded": true } }`}</Code>
            <div className="mt-2 text-[12px] leading-5 text-muted">{lang === 'zh' ? '同一键与相同内容会返回原始响应；不同内容返回 409 idempotency_key_reused。' : 'The same key and body return the original response; a different body returns 409 idempotency_key_reused.'}</div>
          </Card>
          <Card title={lang === 'zh' ? 'A2A / MCP / x402 / ERC-8004 边界' : 'A2A / MCP / x402 / ERC-8004 boundaries'}>
            <div className="space-y-3 text-[13px] leading-6 text-secondary">
              {(Object.entries(stats.data?.integration ?? {
                a2a: 'Agent-to-agent task handoff over the Work Engine HTTP API; no separate money rail.',
                mcp: 'Tool access is granted per agent scope; MCP servers are tools, not settlement.',
                x402: 'Studied for machine HTTP payments; fiat-first build uses sandbox PSP instead.',
                'erc8004': 'Identity/reputation research only; AEN does not depend on it for trust.',
              }) as Array<[string, string]>).map(([key, value]) => (
                <div key={key}>
                  <div className="mono text-[11px] uppercase tracking-[0.06em] text-muted">{key}</div>
                  <div>{value}</div>
                </div>
              ))}
            </div>
            <div className="mt-3 border-t border-line-subtle pt-2 text-[12px] leading-5 text-muted">{lang === 'zh' ? '这些是边界说明，不是兼容性承诺。' : 'These are boundaries, not compatibility promises.'}</div>
          </Card>
        </div>
      )}

      <Dialog open={keyOpen} onClose={() => { setKeyOpen(false); setRawKey(null) }} title={lang === 'zh' ? '新建 API 密钥' : 'Create an API key'} description={rawKey ? undefined : (lang === 'zh' ? '密钥只在创建时显示一次；列表只保存哈希。' : 'The raw key is shown once; the list stores only a hash.')} size="sm" footer={<Button variant="secondary" onClick={() => { setKeyOpen(false); setRawKey(null) }}>{t('action.close')}</Button>}>
        {rawKey ? (
          <div className="space-y-3">
            <InlineNotice tone="warn" title={lang === 'zh' ? '现在复制，关闭后不再显示' : 'Copy now; it will not be shown again'}>
              <div className="mono mt-1 break-all text-[12px] text-primary">{rawKey}</div>
            </InlineNotice>
            <Button variant="primary" icon={Copy} onClick={() => void navigator.clipboard.writeText(rawKey)} className="w-full">{lang === 'zh' ? '复制密钥' : 'Copy key'}</Button>
            <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '把它放在服务端环境变量，不要放进前端代码或版本库。' : 'Keep it in a server-side environment variable, never in frontend code or version control.'}</div>
          </div>
        ) : (
          <form onSubmit={createKey} className="space-y-4">
            {keyCopy ? <InlineNotice tone="danger" title={keyCopy.title}>{keyCopy.body}</InlineNotice> : null}
            <Field label={t('field.label')} htmlFor="key-label" required>
              <Input id="key-label" value={keyLabel} onChange={(event) => setKeyLabel(event.target.value)} maxLength={80} />
            </Field>
            <Field label={lang === 'zh' ? '范围' : 'Scopes'} htmlFor="key-scopes" required>
              <div id="key-scopes" className="flex flex-wrap gap-1.5">
                {['read', 'write', 'admin'].map((scope) => {
                  const active = keyScopes.includes(scope)
                  return <button key={scope} type="button" aria-pressed={active} onClick={() => setKeyScopes((current) => (current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope]))} className={`min-h-9 rounded-full border px-3 text-[12px] ${active ? 'border-primary bg-primary text-canvas' : 'border-line text-secondary'}`}>{scope}</button>
                })}
              </div>
            </Field>
            <Button type="submit" variant="primary" loading={keyBusy} loadingLabel={lang === 'zh' ? '正在创建…' : 'Creating…'} className="w-full" disabled={keyScopes.length === 0} disabledReason={keyScopes.length === 0 ? (lang === 'zh' ? '至少选择一个范围' : 'Choose at least one scope') : undefined}>{lang === 'zh' ? '创建密钥' : 'Create key'}</Button>
          </form>
        )}
      </Dialog>

      <Dialog open={hookOpen} onClose={() => { setHookOpen(false); setRawSecret(null) }} title={lang === 'zh' ? '添加 Webhook' : 'Add a webhook'} description={rawSecret ? undefined : (lang === 'zh' ? '地址必须 HTTPS（localhost 可 HTTP）。签名密钥只显示一次。' : 'The URL must be HTTPS (HTTP is allowed for localhost). The signing secret is shown once.')} size="md" footer={<Button variant="secondary" onClick={() => { setHookOpen(false); setRawSecret(null) }}>{t('action.close')}</Button>}>
        {rawSecret ? (
          <div className="space-y-3">
            <InlineNotice tone="warn" title={lang === 'zh' ? '现在复制签名密钥' : 'Copy the signing secret now'}>
              <div className="mono mt-1 break-all text-[12px] text-primary">{rawSecret}</div>
            </InlineNotice>
            <Code title="verify">{`const expected = HMAC_SHA256(secret, timestamp + "." + rawBody)\nx-aen-signature: t=<timestamp>,v1=<expected>`}</Code>
            <Button variant="primary" icon={Copy} onClick={() => void navigator.clipboard.writeText(rawSecret)} className="w-full">{lang === 'zh' ? '复制密钥' : 'Copy secret'}</Button>
          </div>
        ) : (
          <form onSubmit={createHook} className="space-y-4">
            {hookCopy ? <InlineNotice tone="danger" title={hookCopy.title}>{hookCopy.body}</InlineNotice> : null}
            <Field label={t('field.url')} htmlFor="hook-url" required hint={lang === 'zh' ? '必须是 https://；localhost 可用 http://。' : 'Must be https://; http:// is allowed for localhost only.'}>
              <Input id="hook-url" type="url" value={hookUrl} onChange={(event) => setHookUrl(event.target.value)} placeholder="https://example.com/aen/webhook" />
            </Field>
            <Field label={lang === 'zh' ? '订阅事件' : 'Events'} htmlFor="hook-events" hint={lang === 'zh' ? '不选则订阅全部事件。' : 'Leave empty to subscribe to all events.'}>
              <div id="hook-events" className="flex flex-wrap gap-1.5">
                {[...CHAIN.anchorEvents, 'webhook.test'].map((event) => {
                  const active = hookEvents.includes(event)
                  return <button key={event} type="button" aria-pressed={active} onClick={() => setHookEvents((current) => (current.includes(event) ? current.filter((item) => item !== event) : [...current, event]))} className={`min-h-9 rounded-full border px-2.5 text-[11px] ${active ? 'border-primary bg-primary text-canvas' : 'border-line text-secondary'}`}>{event}</button>
                })}
              </div>
            </Field>
            <Button type="submit" variant="primary" loading={hookBusy} loadingLabel={lang === 'zh' ? '正在创建…' : 'Creating…'} className="w-full">{lang === 'zh' ? '创建端点' : 'Create endpoint'}</Button>
          </form>
        )}
      </Dialog>
    </div>
  )
}
