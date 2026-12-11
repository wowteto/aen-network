'use client'

import Link from 'next/link'
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  Circle,
  Clock,
  Eye,
  FlaskConical,
  Loader2,
  Lock,
  type LucideIcon,
} from 'lucide-react'
import {
  cloneElement,
  forwardRef,
  isValidElement,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { cn } from '@/lib/cn'
import type { Tone } from '@/lib/status'

/* ------------------------------------------------------------------ */
/* Button                                                              */
/* ------------------------------------------------------------------ */

type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'link'
type ButtonSize = 'sm' | 'md' | 'lg'

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-inverse text-on-inverse border border-transparent hover:opacity-90 active:scale-[0.99]',
  secondary:
    'bg-transparent text-primary border border-line-strong hover:border-line-control hover:bg-surface-sunken active:scale-[0.99]',
  quiet:
    'bg-transparent text-secondary border border-transparent hover:bg-surface-sunken hover:text-primary active:scale-[0.99]',
  danger:
    'bg-[var(--danger-solid)] text-[var(--danger-on)] border border-transparent hover:opacity-90 active:scale-[0.99]',
  link: 'bg-transparent text-primary border-0 underline decoration-1 underline-offset-[3px] hover:decoration-2 px-0',
}

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-11 px-3 text-[13px] sm:h-8 sm:min-h-0',
  md: 'h-11 px-4 text-[15px] sm:h-10',
  lg: 'h-12 px-5 text-[15px]',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  loadingLabel?: string
  disabledReason?: string
  icon?: LucideIcon
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, loadingLabel, disabledReason, icon: Icon, className, children, disabled, ...rest },
  ref,
) {
  const isDisabled = Boolean(disabled || disabledReason || loading)
  return (
    <button
      ref={ref}
      type={rest.type ?? 'button'}
      aria-disabled={isDisabled || undefined}
      aria-busy={loading || undefined}
      title={disabledReason || rest.title}
      disabled={isDisabled}
      className={cn(
        'inline-flex min-w-0 items-center justify-center gap-2 rounded-[10px] font-medium transition-[background-color,border-color,color,transform,opacity] duration-[160ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-45',
        buttonVariants[variant],
        buttonSizes[size],
        loading && 'cursor-progress',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Loader2 size={15} className="animate-spin" aria-hidden="true" />
      ) : Icon ? (
        <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
      ) : null}
      <span className={cn('min-w-0', variant === 'link' && 'whitespace-normal text-left')}>
        {loading ? loadingLabel ?? children : children}
      </span>
    </button>
  )
})

/* ------------------------------------------------------------------ */
/* Chips                                                               */
/* ------------------------------------------------------------------ */

const toneClasses: Record<Tone, string> = {
  positive: 'bg-[var(--positive-solid)] text-[var(--positive-on)] border border-transparent',
  held: 'bg-transparent text-accent-text border border-accent-border',
  warn: 'bg-warn-surface text-warn-text border border-dashed border-warn',
  review: 'bg-warn-surface text-warn-text border border-warn',
  danger: 'bg-[var(--danger-solid)] text-[var(--danger-on)] border border-transparent',
  neutral: 'bg-surface-sunken text-secondary border border-line',
  inert: 'bg-transparent text-muted border border-line-subtle',
  sandbox: 'hatch bg-surface-sunken text-secondary border border-line',
}

const toneIcons: Record<Tone, LucideIcon> = {
  positive: BadgeCheck,
  held: Lock,
  warn: Clock,
  review: Eye,
  danger: AlertTriangle,
  neutral: Circle,
  inert: Circle,
  sandbox: FlaskConical,
}

export interface StatusChipProps {
  tone?: Tone
  label: string
  icon?: LucideIcon
  showIcon?: boolean
  ariaLabel?: string
  className?: string
  dot?: boolean
}

export function StatusChip({ tone = 'neutral', label, icon, showIcon = true, ariaLabel, className, dot }: StatusChipProps) {
  const Icon = icon ?? toneIcons[tone]
  return (
    <span
      aria-label={ariaLabel ?? label}
      className={cn(
        'inline-flex min-h-[24px] max-w-full items-center gap-1.5 rounded-[6px] px-2 py-0.5 align-middle text-[12px] font-medium leading-4',
        toneClasses[tone],
        className,
      )}
    >
      {dot ? (
        <span
          className={cn(
            'h-1.5 w-1.5 shrink-0 rounded-full',
            tone === 'positive' ? 'bg-current' : tone === 'warn' || tone === 'review' ? 'bg-warn' : 'bg-current',
          )}
          aria-hidden="true"
        />
      ) : showIcon ? (
        <Icon size={13} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
      ) : null}
      <span className="break-words">{label}</span>
    </span>
  )
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex max-w-full flex-wrap items-center gap-1 break-words rounded-[6px] border border-line bg-surface-sunken px-2 py-0.5 text-[12px] leading-4 text-secondary', className)}>
      {children}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Card                                                                */
/* ------------------------------------------------------------------ */

interface CardProps {
  children: ReactNode
  className?: string
  href?: string
  interactive?: boolean
  variant?: 'panel' | 'empty' | 'sandbox'
  title?: ReactNode
  meta?: ReactNode
  actions?: ReactNode
  footer?: ReactNode
  onClick?: () => void
  ariaLabel?: string
}

export function Card({ children, className, href, interactive, variant = 'panel', title, meta, actions, footer, onClick, ariaLabel }: CardProps) {
  const shell = cn(
    'min-w-0 rounded-[12px] border bg-surface',
    variant === 'empty' ? 'border-dashed border-line bg-transparent' : 'border-line',
    variant === 'sandbox' && 'hatch',
    interactive && 'card-hover transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
    onClick && 'cursor-pointer',
    className,
  )

  const body = (
    <>
      {title || meta || actions ? (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle px-4 py-3 sm:px-5">
          <div className="min-w-0">
            {title ? <div className="text-[15px] font-medium leading-6 text-primary">{title}</div> : null}
            {meta ? <div className="mt-0.5 break-words text-[12px] leading-5 text-muted">{meta}</div> : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className="px-4 py-4 sm:px-5 sm:py-5">{children}</div>
      {footer ? <div className="border-t border-line-subtle px-4 py-3 sm:px-5">{footer}</div> : null}
    </>
  )

  if (href) {
    return (
      <Link href={href} className={shell} aria-label={ariaLabel}>
        {body}
      </Link>
    )
  }
  if (onClick) {
    return (
      <div className={shell} onClick={onClick} role="button" tabIndex={0} aria-label={ariaLabel}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onClick()
          }
        }}
      >
        {body}
      </div>
    )
  }
  return <div className={shell}>{body}</div>
}

/* ------------------------------------------------------------------ */
/* Field family                                                         */
/* ------------------------------------------------------------------ */

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: string
  htmlFor: string
  hint?: ReactNode
  error?: string | null
  required?: boolean
  children: ReactNode
  className?: string
}) {
  const errorId = `${htmlFor}-error`
  const hintId = `${htmlFor}-hint`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<Record<string, unknown>>, {
        'aria-describedby': describedBy,
        ...(error ? { invalid: true, 'aria-invalid': true } : {}),
      })
    : children
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label htmlFor={htmlFor} className="flex flex-wrap items-baseline gap-x-2 text-[13px] font-medium leading-5 text-primary">
        {label}
        {required ? <span className="text-[12px] font-normal text-muted">必填 / Required</span> : null}
      </label>
      {control}
      {hint ? (
        <p id={hintId} className="text-[12px] leading-5 text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="flex items-start gap-1.5 text-[12px] leading-5 text-danger-text">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  )
}

function fieldClass(error?: string | null): string {
  return cn(
    'w-full min-h-11 rounded-[10px] border bg-surface px-3 text-[15px] text-primary placeholder:text-muted/70',
    'transition-[border-color,box-shadow] duration-[160ms] focus:outline-none focus:border-accent-border focus:ring-2 focus:ring-focus/20',
    'disabled:bg-surface-sunken disabled:text-muted',
    error ? 'border-danger' : 'border-line-control hover:border-line-strong',
  )
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input(
  { className, invalid, ...props },
  ref,
) {
  return <input ref={ref} className={cn(fieldClass(invalid ? 'x' : null), 'sm:min-h-10', className)} aria-invalid={invalid || undefined} {...props} />
})

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(function Select(
  { className, invalid, children, ...props },
  ref,
) {
  return (
    <select ref={ref} className={cn(fieldClass(invalid ? 'x' : null), 'pr-9', className)} aria-invalid={invalid || undefined} {...props}>
      {children}
    </select>
  )
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(function Textarea(
  { className, invalid, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      className={cn(fieldClass(invalid ? 'x' : null), 'min-h-24 resize-y py-2 leading-6', className)}
      aria-invalid={invalid || undefined}
      {...props}
    />
  )
})

export function Checkbox({ label, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className={cn('flex min-h-11 items-center gap-2.5 text-[14px] leading-6 text-primary sm:min-h-0', className)}>
      <input
        type="checkbox"
        className="h-4 w-4 shrink-0 rounded border-line-control accent-[var(--text-primary)]"
        {...props}
      />
      <span>{label}</span>
    </label>
  )
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

export interface TabItem {
  id: string
  label: string
  count?: number
}

export function Tabs({
  items,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  items: TabItem[]
  value: string
  onChange: (id: string) => void
  ariaLabel: string
  className?: string
}) {
  const list = useRef<HTMLDivElement>(null)
  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    const buttons = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [])
    const current = buttons.findIndex((button) => button.getAttribute('aria-selected') === 'true')
    const last = buttons.length - 1
    let next = current
    if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    else if (event.key === 'ArrowRight') next = current >= last ? 0 : current + 1
    else next = current <= 0 ? last : current - 1
    const target = buttons[next]
    if (target) {
      onChange(target.dataset.tabId ?? '')
      target.focus()
    }
  }

  return (
    <div
      ref={list}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={cn('scroll-thin flex max-w-full gap-0 overflow-x-auto border-b border-line', className)}
    >
      {items.map((item) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            data-tab-id={item.id}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            className={cn(
              'relative -mb-px inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2 text-[14px] font-medium transition-colors duration-[120ms] sm:min-h-10',
              active ? 'border-primary text-primary' : 'border-transparent text-secondary hover:text-primary',
            )}
          >
            {item.label}
            {typeof item.count === 'number' ? <span className="mono text-[12px] font-normal text-muted">{item.count}</span> : null}
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Structure                                                           */
/* ------------------------------------------------------------------ */

export function SectionHeading({
  eyebrow,
  title,
  body,
  actions,
  level = 2,
  className,
}: {
  eyebrow?: string
  title: string
  body?: ReactNode
  actions?: ReactNode
  level?: 1 | 2 | 3
  className?: string
}) {
  const Tag = level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3'
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-4', className)}>
      <div className="min-w-0 max-w-[720px]">
        {eyebrow ? <div className="mono mb-2 text-[12px] uppercase tracking-[0.08em] text-muted">{eyebrow}</div> : null}
        <Tag
          className={cn(
            'font-medium text-primary',
            level === 1 ? 'text-[32px] leading-[38px] sm:text-[44px] sm:leading-[48px]' : level === 2 ? 'text-[26px] leading-[34px] sm:text-[32px] sm:leading-[40px]' : 'text-[21px] leading-[30px] sm:text-[23px] sm:leading-[32px]',
          )}
        >
          {title}
        </Tag>
        {body ? <div className="mt-2 max-w-[62ch] text-[15px] leading-6 text-secondary">{body}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function PageHeader({
  eyebrow,
  title,
  body,
  actions,
}: {
  eyebrow?: string
  title: string
  body?: ReactNode
  actions?: ReactNode
}) {
  return <SectionHeading level={1} eyebrow={eyebrow} title={title} body={body} actions={actions} />
}

export function Stat({
  label,
  value,
  unit,
  caption,
  loading,
}: {
  label: string
  value: ReactNode
  unit?: ReactNode
  caption?: ReactNode
  loading?: boolean
}) {
  return (
    <div className="min-h-[96px] px-1 py-4">
      <div className={cn('text-[13px] leading-5 text-muted', loading && 'opacity-40')}>{label}</div>
      <div className="mt-1 flex flex-wrap items-baseline gap-2">
        <div className="mono text-[26px] leading-8 text-primary sm:text-[30px] sm:leading-9">{loading ? '—' : value}</div>
        {unit ? <div className="text-[13px] text-secondary">{unit}</div> : null}
      </div>
      {caption ? <div className="mt-1 text-[12px] leading-5 text-muted">{caption}</div> : null}
    </div>
  )
}

export function EmptyState({
  title,
  body,
  action,
  secondary,
  icon: Icon = Circle,
  variant = 'nothing',
  className,
  ariaBusy,
}: {
  title: string
  body?: ReactNode
  action?: ReactNode
  secondary?: ReactNode
  icon?: LucideIcon
  variant?: 'first-use' | 'nothing' | 'no-results' | 'no-access' | 'error'
  className?: string
  ariaBusy?: boolean
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-start gap-4 rounded-[12px] border border-dashed border-line px-5 py-8 sm:px-8 sm:py-10',
        variant === 'error' && 'border-solid border-danger',
        className,
      )}
      aria-busy={ariaBusy || undefined}
    >
      <div className="flex h-10 w-10 items-center justify-center border border-line text-secondary" aria-hidden="true">
        <Icon size={20} strokeWidth={1.5} />
      </div>
      <div className="max-w-[56ch]">
        <h2 className="text-[19px] font-medium leading-7 text-primary">{title}</h2>
        {body ? <div className="mt-1 text-[15px] leading-6 text-secondary">{body}</div> : null}
      </div>
      {action || secondary ? <div className="flex flex-wrap items-center gap-2">{action}{secondary}</div> : null}
    </div>
  )
}

export function Skeleton({ className, lines = 1 }: { className?: string; lines?: number }) {
  return (
    <div className={cn('animate-pulse space-y-2', className)} aria-hidden="true" aria-busy="true">
      {Array.from({ length: lines }).map((_, index) => (
        <div key={index} className="h-4 rounded-[4px] bg-surface-sunken" style={{ width: index === lines - 1 ? '72%' : '100%' }} />
      ))}
    </div>
  )
}

export function InlineNotice({
  tone = 'info',
  title,
  children,
  action,
}: {
  tone?: 'info' | 'warn' | 'danger'
  title?: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : undefined}
      className={cn(
        'rounded-[8px] border px-4 py-3 text-[13px] leading-5',
        tone === 'warn'
          ? 'border-warn bg-warn-surface text-warn-text before:absolute'
          : tone === 'danger'
            ? 'border-danger bg-danger-surface text-danger-text'
            : 'border-line bg-surface-sunken text-secondary',
      )}
      style={{ boxShadow: `inset 4px 0 0 ${tone === 'warn' ? 'var(--warn)' : tone === 'danger' ? 'var(--danger)' : 'var(--line-strong)'}` }}
    >
      {title ? <div className="mb-1 text-[14px] font-medium text-primary">{title}</div> : null}
      <div>{children}</div>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}

export function KeyValue({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-4 border-b border-line-subtle py-2 last:border-0', className)}>
      <div className="shrink-0 text-[13px] leading-5 text-muted">{label}</div>
      <div className="min-w-0 break-words text-right text-[13px] leading-5 text-primary">{children}</div>
    </div>
  )
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-muted" aria-busy="true">
      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
      {label}
    </span>
  )
}
