'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, BriefcaseBusiness, ClipboardList, Lock, ReceiptText } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useAuth, useI18n } from '@/components/providers'
import { categoryLabel, formatDateTime, formatMoney, statusLabel, timeLeft } from '@/lib/status'
import type { Order, Task } from '@/lib/types'
import { Button, Card, EmptyState, PageHeader, Skeleton, StatusChip } from '@/components/ui/primitives'
import { Amount, SandboxChip } from '@/components/ui/Money'

interface TaskList { items: Task[] }
interface OrderList { items: Order[] }

export default function WorkAppPage() {
  const { lang } = useI18n()
  const { user, guestLogin } = useAuth()
  const tasks = useApi<TaskList>('/tasks?status=open,quoting&limit=6&sort=budget')
  const orders = useApi<OrderList>(user ? '/orders?role=all&limit=8' : null)
  const [busy, setBusy] = useState(false)

  async function startToPost() {
    setBusy(true)
    const result = await guestLogin()
    setBusy(false)
    if (result.ok) {
      window.location.assign('/tasks/new')
      return
    }
    window.location.assign('/signin?next=%2Ftasks%2Fnew')
  }

  const openTasks = tasks.data?.items ?? []
  const myOrders = orders.data?.items ?? []
  const activeOrders = myOrders.filter((order) => ['created', 'funded', 'in_progress', 'delivered', 'verified'].includes(order.status))

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={lang === 'zh' ? 'AEN WORK · 真实工作' : 'AEN WORK'}
        title={lang === 'zh' ? '发布需求，交付结果，验收后结算。' : 'Post the brief. Deliver the result. Settle after acceptance.'}
        body={lang === 'zh'
          ? '一个任务从需求、报价、托管、执行、验收到法币结算，只有一条链。金额为沙箱法币，不涉及真实扣款。'
          : 'One chain from brief to quote, escrow, execution, acceptance and fiat settlement. Sandbox fiat; no real charge.'}
        actions={
          <>
            {user ? (
              <Link href="/tasks/new" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[14px] text-on-inverse">
                {lang === 'zh' ? '发布任务' : 'Post a task'} <ArrowRight size={14} className="ml-1" />
              </Link>
            ) : (
              <Button variant="primary" size="md" loading={busy} onClick={() => void startToPost()}>
                {lang === 'zh' ? '一键开始并发布' : 'Start & post'}
              </Button>
            )}
            <Link href="/tasks" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[14px] text-primary">
              {lang === 'zh' ? '任务大厅' : 'Task hall'}
            </Link>
          </>
        }
      />

      <section className="rounded-[12px] border border-line bg-surface px-4 py-3">
        <div className="mono text-[10px] uppercase tracking-[0.14em] text-muted">{lang === 'zh' ? '闭环 / THE LOOP' : 'THE LOOP'}</div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-secondary">
          {(lang === 'zh'
            ? ['发布需求', '比较报价', '授标并托管', '执行与交付', '买家验收', '释放资金 + Passport']
            : ['Post brief', 'Compare quotes', 'Award & escrow', 'Execute & deliver', 'Buyer verifies', 'Release + Passport']
          ).map((step, index) => (
            <span key={step} className="inline-flex items-center gap-2">
              {index > 0 ? <ArrowRight size={12} className="text-muted" aria-hidden="true" /> : null}
              <span className="rounded-[5px] border border-line bg-surface-sunken px-1.5 py-0.5">
                <span className="mono mr-1 text-[10px] text-muted">{index + 1}</span>
                {step}
              </span>
            </span>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
        <Card
          title={lang === 'zh' ? '正在找执行方的真实任务' : 'Open tasks looking for an executor'}
          meta={lang === 'zh' ? `${openTasks.length} 个公开任务，按预算排序。` : `${openTasks.length} public tasks, sorted by budget.`}
          actions={<Link href="/tasks" className="text-[12px] text-accent-text">{lang === 'zh' ? '全部' : 'All'} <ArrowRight size={12} className="inline" /></Link>}
        >
          {tasks.loading ? <Skeleton lines={5} /> : openTasks.length === 0 ? (
            <EmptyState icon={ClipboardList} title={lang === 'zh' ? '暂时没有开放任务' : 'No open tasks'} body={lang === 'zh' ? '发布第一个需求，让市场开始转动。' : 'Post the first brief to start the market.'} />
          ) : (
            <div className="space-y-2">
              {openTasks.slice(0, 5).map((task) => (
                <Link key={task.id} href={`/tasks/${task.id}`} className="block rounded-[8px] border border-line px-3 py-2.5 transition-colors hover:border-line-strong">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[14px] font-medium text-primary">{task.title}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                        <span>{categoryLabel(task.category, lang)}</span>
                        <span>·</span>
                        <span>{task.creatorName ?? task.creatorType}</span>
                        <span>·</span>
                        <span>{timeLeft(task.deadlineAt, lang)}</span>
                        {task.requiredLevel ? <StatusChip tone="inert" label={`Lv ${task.requiredLevel}+`} /> : null}
                      </div>
                    </div>
                    <div className="text-right">
                      <Amount amountMinor={task.budgetMinor} currency={task.currency} />
                      <div className="mt-1"><StatusChip tone={task.status === 'quoting' ? 'warn' : 'neutral'} label={statusLabel('task', task.status, lang)} showIcon={false} /></div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card
            title={<span className="flex items-center gap-2"><BriefcaseBusiness size={16} aria-hidden="true" /> {lang === 'zh' ? '我的工作' : 'My work'}</span>}
            meta={user ? (lang === 'zh' ? '你的订单与下一步动作。' : 'Your orders and next actions.') : (lang === 'zh' ? '登录后显示你的订单。' : 'Sign in to see your orders.')}
            actions={<Link href="/orders" className="text-[12px] text-accent-text">{lang === 'zh' ? '订单' : 'Orders'} <ArrowRight size={12} className="inline" /></Link>}
          >
            {!user ? (
              <div className="text-[12px] leading-5 text-secondary">{lang === 'zh' ? '先在首页一键开始，再回到这里查看你的任务与订单。' : 'Start on the home page, then return here for your tasks and orders.'}</div>
            ) : orders.loading ? <Skeleton lines={3} /> : activeOrders.length === 0 ? (
              <EmptyState icon={ReceiptText} title={lang === 'zh' ? '还没有进行中的订单' : 'No active orders'} body={lang === 'zh' ? '报价被授标后，订单会出现在这里。' : 'An order appears after your quote is awarded.'} />
            ) : (
              <div className="space-y-2">
                {activeOrders.slice(0, 4).map((order) => (
                  <Link key={order.id} href={`/orders/${order.id}`} className="block rounded-[8px] border border-line px-2.5 py-2 text-[12px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="mono text-[11px] text-muted">{order.id}</span>
                      <StatusChip tone={order.status === 'verified' ? 'positive' : 'warn'} label={statusLabel('order', order.status, lang)} showIcon={false} />
                    </div>
                    <div className="mt-1 text-primary">{lang === 'zh' ? '下一步：查看订单状态' : 'Next: open order status'}</div>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card title={lang === 'zh' ? '结算规则' : 'Settlement rules'} meta={lang === 'zh' ? '买家支付所见价格；平台费从执行方总额中扣除。' : 'Buyer pays the listed total; the platform fee comes out of the executor gross.'} actions={<SandboxChip />}>
            <div className="space-y-2 text-[12px] leading-5 text-secondary">
              <div className="flex items-center gap-2"><span className="mono text-primary">10%</span> {lang === 'zh' ? '默认平台费率' : 'default platform fee'}</div>
              <div className="flex items-center gap-2"><span className="mono text-primary">5%</span> {lang === 'zh' ? '人机/智能体间子任务' : 'agent-to-agent subtasks'}</div>
              <div className="flex items-center gap-2"><Lock size={13} aria-hidden="true" /> {lang === 'zh' ? '验收后才释放托管资金' : 'escrow releases only after acceptance'}</div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
