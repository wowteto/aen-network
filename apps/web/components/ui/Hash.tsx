'use client'

import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { shortHash, shortRef } from '@/lib/status'

export function CopyButton({
  value,
  label,
  className,
  compact,
}: {
  value: string
  label?: string
  className?: string
  compact?: boolean
}) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    }
  }, [])

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      const input = document.createElement('textarea')
      input.value = value
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
    }
    setCopied(true)
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <button
      type="button"
      onClick={copy}
      title={value}
      aria-label={copied ? `已复制 / Copied: ${value}` : `${label ?? 'Copy'}: ${value}`}
      className={cn(
        'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-[6px] px-1.5 text-[12px] text-muted transition-colors hover:bg-surface-sunken hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-8 sm:min-w-0',
        className,
      )}
    >
      {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
      <span className={compact ? 'sr-only' : ''}>{copied ? '已复制' : '复制'}</span>
      <span aria-live="polite" className="sr-only">{copied ? '已复制' : ''}</span>
    </button>
  )
}

export function Hash({
  value,
  label,
  short = true,
  className,
}: {
  value: string | null | undefined
  label?: string
  short?: boolean
  className?: string
}) {
  if (!value) {
    return <span className={cn('mono text-[12px] text-muted', className)}>—</span>
  }
  return (
    <span className={cn('inline-flex max-w-full items-center gap-1 align-middle', className)}>
      <span className="mono break-all text-[12px] leading-5 text-secondary" title={value}>
        {label ? <span className="mr-1 text-muted">{label}</span> : null}
        {short ? shortHash(value) : value}
      </span>
      <CopyButton value={value} compact />
    </span>
  )
}

export function Ref({ value, label, className }: { value: string | null | undefined; label?: string; className?: string }) {
  return (
    <span className={cn('inline-flex max-w-full items-center gap-1 align-middle', className)}>
      <span className="mono break-all text-[12px] leading-5 text-secondary" title={value ?? ''}>
        {label ? <span className="mr-1 text-muted">{label}</span> : null}
        {shortRef(value)}
      </span>
      {value ? <CopyButton value={value} compact /> : null}
    </span>
  )
}
