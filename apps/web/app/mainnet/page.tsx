'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowLeft, CheckCircle2, Copy, FlaskConical, Network, ShieldCheck } from 'lucide-react'
import { useI18n } from '@/components/providers'
import { Card } from '@/components/ui/primitives'

interface Certificate {
  network: string
  chainId: string
  status: string
  funds: { custody: boolean; token: string | null; note: string }
  genesis: { hash: string; createdAt: string; quorum: number }
  firstBlock: {
    height: number
    hash: string
    prevHash: string
    merkleRoot: string
    validatorSetHash: string
    proposer: string
    timestamp: string
    txCount: number
    signatures: string[]
  }
  validators: Array<{ validatorId: string; nodeId: string; name: string; publicKey: string }>
  rpcUrls: string[]
  verification: { blockEndpoint: string; validatorsEndpoint: string; steps: string[] }
  issuedAt: string
  hash: string
  attestations: Array<{ validatorId: string; signature: string }>
}

export default function MainnetCandidatePage() {
  const { lang } = useI18n()
  const [certificate, setCertificate] = useState<Certificate | null>(null)
  const [error, setError] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)

  useEffect(() => {
    void fetch('/mainnet-candidate/first-block-certificate.json')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('not found'))))
      .then((data: Certificate) => setCertificate(data))
      .catch(() => setError(true))
  }, [])

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(value)
      window.setTimeout(() => setCopied(null), 1500)
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <div className="min-h-dvh bg-canvas text-primary">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
          <Link href="/nodes" className="flex items-center gap-2 text-[13px] text-secondary hover:text-primary">
            <ArrowLeft size={15} /> {lang === 'zh' ? '节点网络' : 'Node network'}
          </Link>
          <span className="mono text-[11px] text-muted">AEN / MAINNET CANDIDATE</span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-5 py-8 pb-16">
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-[6px] border border-warn bg-warn-surface px-2 py-0.5 text-[11px] text-warn-text">
              <FlaskConical size={12} /> candidate · testnet only
            </span>
            <span className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2 py-0.5 text-[11px] text-secondary">
              no funds · no token
            </span>
          </div>
          <h1 className="text-[30px] font-semibold leading-[1.1] tracking-tight sm:text-[38px]">
            {lang === 'zh' ? '主网候选节点，已完成第一块认证。' : 'Mainnet candidate node. First block certified.'}
          </h1>
          <p className="max-w-[70ch] text-[14px] leading-6 text-secondary">
            {lang === 'zh'
              ? '这是一条与 Work Engine 测试网隔离的无币候选链。它只锚定哈希，不托管资金、不发行代币，也不构成公开主网。证书由 3 个验证者签名。'
              : 'An isolated coinless candidate chain, separate from the Work Engine testnet. It anchors hashes only: no custody, no token, not a public mainnet. The certificate is signed by 3 validators.'}
          </p>
        </section>

        {error ? (
          <Card title={lang === 'zh' ? '证书未找到' : 'Certificate missing'}>
            <p className="text-[13px] text-secondary">
              {lang === 'zh'
                ? '运行 npm run mainnet:cluster 与 npm run mainnet:certify 生成证书。'
                : 'Run npm run mainnet:cluster and npm run mainnet:certify to generate it.'}
            </p>
          </Card>
        ) : !certificate ? (
          <Card title={lang === 'zh' ? '正在读取证书…' : 'Loading certificate…'}>
            <div className="h-20 animate-pulse rounded-[8px] bg-surface-sunken" />
          </Card>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Metric label={lang === 'zh' ? '链 ID' : 'Chain ID'} value={certificate.chainId} mono />
              <Metric label={lang === 'zh' ? '第一块' : 'First block'} value={`#${certificate.firstBlock.height}`} mono />
              <Metric label={lang === 'zh' ? '签名 / 法定' : 'Signatures / quorum'} value={`${certificate.firstBlock.signatures.length}/${certificate.validators.length} · ${certificate.genesis.quorum}`} mono />
              <Metric label={lang === 'zh' ? '资金' : 'Funds'} value={certificate.funds.token === null ? (lang === 'zh' ? '无托管 / 无代币' : 'No custody / no token') : certificate.funds.token} />
            </div>

            <Card
              title={lang === 'zh' ? '第一块证书' : 'First block certificate'}
              meta={`${certificate.firstBlock.timestamp} · ${lang === 'zh' ? '空区块心跳（无交易）' : 'heartbeat block (no transactions)'}`}
              actions={
                <button
                  type="button"
                  onClick={() => void copy(certificate.hash)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-[8px] border border-line px-2 text-[12px] text-secondary hover:border-line-strong"
                >
                  <Copy size={13} /> {copied === certificate.hash ? (lang === 'zh' ? '已复制' : 'copied') : (lang === 'zh' ? '复制证书哈希' : 'Copy hash')}
                </button>
              }
            >
              <dl className="grid gap-3 sm:grid-cols-2">
                <HashRow label={lang === 'zh' ? '区块哈希' : 'Block hash'} value={certificate.firstBlock.hash} onCopy={copy} />
                <HashRow label={lang === 'zh' ? '前一块哈希' : 'Prev hash'} value={certificate.firstBlock.prevHash} onCopy={copy} />
                <HashRow label={lang === 'zh' ? 'Merkle 根' : 'Merkle root'} value={certificate.firstBlock.merkleRoot} onCopy={copy} />
                <HashRow label={lang === 'zh' ? '验证者集哈希' : 'Validator set hash'} value={certificate.firstBlock.validatorSetHash} onCopy={copy} />
                <HashRow label={lang === 'zh' ? '创世哈希' : 'Genesis hash'} value={certificate.genesis.hash} onCopy={copy} />
                <HashRow label={lang === 'zh' ? '证书哈希' : 'Certificate hash'} value={certificate.hash} onCopy={copy} />
              </dl>
              <div className="mt-4 flex flex-wrap gap-2 text-[12px] text-secondary">
                <span className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2 py-1"><ShieldCheck size={13} className="text-accent-text" /> proposer <code className="mono">{certificate.firstBlock.proposer}</code></span>
                <span className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2 py-1"><Network size={13} className="text-accent-text" /> {certificate.firstBlock.txCount} tx</span>
                <span className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2 py-1"><CheckCircle2 size={13} className="text-accent-text" /> {certificate.attestations.length} attestations</span>
              </div>
            </Card>

            <Card title={lang === 'zh' ? '验证者' : 'Validators'} meta={lang === 'zh' ? '公钥可公开；私钥从不离开节点。' : 'Public keys are public; private keys never leave the node.'}>
              <div className="divide-y divide-line-subtle">
                {certificate.validators.map((validator) => (
                  <div key={validator.validatorId} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] font-medium">{validator.name}</span>
                      <code className="mono text-[11px] text-muted">{validator.validatorId}</code>
                    </div>
                    <div className="mono break-all text-[10px] leading-4 text-muted">{validator.publicKey}</div>
                    <div className="text-[11px] text-secondary">{validator.nodeId}</div>
                  </div>
                ))}
              </div>
            </Card>

            <Card title={lang === 'zh' ? '如何验证' : 'How to verify'} meta={lang === 'zh' ? '任何人可以独立验证签名与哈希链。' : 'Anyone can independently verify the signatures and hash chain.'}>
              <ol className="list-decimal space-y-2 pl-5 text-[13px] leading-6 text-secondary">
                {certificate.verification.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
              <pre className="mono mt-3 overflow-x-auto rounded-[8px] border border-line bg-surface-sunken p-3 text-[11px] leading-5 text-secondary">
{`curl ${certificate.verification.blockEndpoint}
curl ${certificate.verification.validatorsEndpoint}`}
              </pre>
              <p className="mt-2 text-[11px] text-muted">
                {lang === 'zh' ? 'RPC 仅绑定本机，未公开到互联网。' : 'RPC is bound to localhost and not exposed to the internet.'} {certificate.rpcUrls.join(' · ')}
              </p>
            </Card>

            <div className="rounded-[12px] border border-warn bg-warn-surface p-4 text-[12px] leading-5 text-warn-text">
              {lang === 'zh'
                ? '边界：不是公开主网。没有资金托管，没有代币，没有提现，没有生产结算。公网主网需要独立托管、外部审计、密钥托管与法律审查。'
                : 'Boundary: not a public mainnet. No custody, no token, no withdrawals, no production settlement. A public mainnet needs independent hosting, audit, key custody and legal review.'}
            </div>

            <div className="flex flex-wrap gap-3">
              <Link href="/nodes" className="inline-flex min-h-11 items-center rounded-[10px] border border-line px-4 text-[13px]">← {lang === 'zh' ? '节点网络' : 'Node network'}</Link>
              <Link href="/explorer" className="inline-flex min-h-11 items-center rounded-[10px] border border-line px-4 text-[13px]">{lang === 'zh' ? '测试网浏览器' : 'Testnet explorer'} →</Link>
            </div>
          </>
        )}
      </main>
    </div>
  )
}

function Metric({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-[12px] border border-line bg-surface p-3">
      <div className="text-[10px] uppercase tracking-[0.08em] text-muted">{label}</div>
      <div className={`mt-1 break-all text-[14px] leading-5 ${mono ? 'mono' : ''}`}>{value}</div>
    </div>
  )
}

function HashRow({ label, value, onCopy }: { label: string; value: string; onCopy: (value: string) => void }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="flex items-start gap-2">
        <code className="mono min-w-0 break-all text-[11px] leading-5 text-secondary">{value}</code>
        <button type="button" onClick={() => void onCopy(value)} className="shrink-0 rounded-[6px] border border-line px-1.5 py-0.5 text-[10px] text-muted hover:text-primary" aria-label={`Copy ${label}`}>copy</button>
      </dd>
    </div>
  )
}
