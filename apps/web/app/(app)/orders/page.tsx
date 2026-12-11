'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ReceiptText } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useAuth, useI18n } from '@/components/providers'
import { statusLabel } from '@/lib/status'
import type { Order } from '@/lib/types'
import { Amount } from '@/components/ui/Money'
import { Button, Card, EmptyState, PageHeader, Select, Skeleton, StatusChip, Tabs } from '@/components/ui/primitives'
import { AuthGate, ApiProblem } from '@/components/AppStates'

interface OrderList {
  items: Order[]
}

export default function OrdersPage() {
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const [role, setRole] = useState('all')
  const [status, setStatus] = useState('')

  const orders = useApi<OrderList>(user ? `/orders?role=${role}${status ? `&status=${status}` : ''}` : null)

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={lang === 'zh' ? '履约与结算 · ORDERS' : 'ORDERS'}
          title={lang === 'zh' ? '登录后查看订单' : 'Sign in to see your orders'}
          body={lang === 'zh' ? '订单按买家与服务方归属到你的账户。' : 'Orders belong to your account as buyer or seller.'}
        />
        <AuthGate next="/orders" title={lang === 'zh' ? '登录后查看订单' : 'Sign in to see your orders'} body={lang === 'zh' ? '订单按买家与服务方归属到你的账户。' : 'Orders belong to your account as buyer or seller.'} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={lang === 'zh' ? '履约与结算 · ORDERS' : 'ORDERS'}
        title={t('nav.orders')}
        body={lang === 'zh' ? '你作为买家或服务方的全部订单。四台状态机分别显示，不合并。' : 'Every order where you are buyer or seller. Four machines stay separate.'}
        actions={<Link href="/tasks/new" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] font-medium text-on-inverse">{t('action.postTask')}</Link>}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={[
            { id: 'all', label: lang === 'zh' ? '全部' : 'All' },
            { id: 'buyer', label: lang === 'zh' ? '我买' : 'Buying' },
            { id: 'seller', label: lang === 'zh' ? '我卖' : 'Selling' },
          ]}
          value={role}
          onChange={setRole}
          ariaLabel={lang === 'zh' ? '订单角色' : 'Order role'}
          className="max-w-[420px]"
        />
        <div className="flex items-center gap-2">
          <label htmlFor="order-status" className="text-[12px] text-muted">{t('common.status')}</label>
          <Select id="order-status" value={status} onChange={(event) => setStatus(event.target.value)} className="min-h-9 w-40 text-[12px]">
            <option value="">{t('common.all')}</option>
            {['created', 'funded', 'in_progress', 'delivered', 'verified', 'completed', 'cancelled', 'refunded'].map((value) => (
              <option key={value} value={value}>{statusLabel('order', value, lang)}</option>
            ))}
          </Select>
        </div>
      </div>

      {orders.error ? (
        <ApiProblem error={orders.error} onRetry={() => void orders.refetch()} />
      ) : orders.loading ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {[0, 1, 2, 3].map((index) => <div key={index} className="min-h-[180px] rounded-[12px] border border-line bg-surface p-5"><Skeleton lines={5} /></div>)}
        </div>
      ) : orders.data?.items.length ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {orders.data.items.map((order) => {
            const isBuyer = order.buyerId === user.id || order.buyerType === 'organization'
            const roleLabel = isBuyer ? t('common.buyer') : t('common.seller')
            return (
              <Card
                key={order.id}
                href={`/orders/${order.id}`}
                interactive
                title={<span className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 text-[15px] font-medium leading-6">{order.title ?? order.id}</span><Amount amountMinor={order.amountMinor} currency={order.currency} /></span>}
                meta={
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="mono">{order.id}</span>
                    <span className="text-line">·</span>
                    <span>{order.counterpartyName ?? '—'}</span>
                    <span className="text-line">·</span>
                    <span>{roleLabel}</span>
                    {order.parentOrderId ? <StatusChip tone="neutral" label={lang === 'zh' ? '子订单' : 'Subtask'} showIcon={false} /> : null}
                  </span>
                }
              >
                <div className="flex flex-wrap items-center gap-2">
                  <StatusChip
                    tone={order.status === 'completed' || order.status === 'verified' ? 'positive' : order.status === 'funded' ? 'held' : order.status === 'created' || order.status === 'cancelled' || order.status === 'refunded' ? 'inert' : 'neutral'}
                    label={statusLabel('order', order.status, lang)}
                    ariaLabel={`${lang === 'zh' ? '订单状态' : 'Order status'}: ${statusLabel('order', order.status, lang)}`}
                  />
                  <StatusChip
                    tone={order.paymentStatus === 'released' ? 'positive' : order.paymentStatus === 'funded' ? 'held' : order.paymentStatus === 'partially_refunded' ? 'warn' : 'inert'}
                    label={statusLabel('payment', order.paymentStatus, lang)}
                    ariaLabel={`${lang === 'zh' ? '支付状态' : 'Payment status'}: ${statusLabel('payment', order.paymentStatus, lang)}`}
                  />
                  {order.disputeStatus !== 'none' ? (
                    <StatusChip tone={order.disputeStatus === 'resolved' ? 'inert' : 'danger'} label={statusLabel('dispute', order.disputeStatus, lang)} />
                  ) : null}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2 text-[12px] text-muted">
                  <span>{lang === 'zh' ? '角色' : 'Role'}: <span className="text-primary">{roleLabel}</span></span>
                  <span className="mono">{order.status === 'completed' ? (lang === 'zh' ? '已完成' : 'Completed') : (lang === 'zh' ? '详情与下一步' : 'Detail & next step')} →</span>
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <EmptyState
          icon={ReceiptText}
          variant={role === 'all' && !status ? 'first-use' : 'nothing'}
          title={lang === 'zh' ? '还没有订单' : 'No orders yet'}
          body={role === 'buyer' ? (lang === 'zh' ? '你作为买家的订单会出现在这里。' : 'Orders you buy will appear here.') : role === 'seller' ? (lang === 'zh' ? '报价被授标后，订单会出现在这里。' : 'When your quote is awarded, the order appears here.') : (lang === 'zh' ? '下单或授标后会出现。' : 'They appear after you book or award.')}
          action={<Link href="/marketplace" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">{t('nav.marketplace')}</Link>}
          secondary={<Link href="/tasks" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[15px] text-primary">{t('nav.tasks')}</Link>}
        />
      )}
    </div>
  )
}
