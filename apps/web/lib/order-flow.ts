import type { Lang } from './i18n'
import type { Order, OrderCan } from './types'

export interface NextStep {
  zh: string
  en: string
  yours: boolean
  actor: 'buyer' | 'seller' | 'platform' | 'none'
}

export function nextStep(order: Order, can: OrderCan | undefined, viewer: { ownsBuyer?: boolean; ownsSeller?: boolean } | undefined, lang: Lang): NextStep {
  const zh = (z: string, e: string, yours = false, actor: NextStep['actor'] = 'none'): NextStep => ({
    zh: z,
    en: e,
    yours,
    actor,
  })

  if (order.disputeStatus === 'open' || order.disputeStatus === 'reviewing') {
    return zh('等待平台裁决 · 资金保持托管', 'Awaiting platform ruling · funds stay held', false, 'platform')
  }
  if (order.status === 'completed') return zh('交易已结束 · 收据与凭证已签发', 'Order finished · receipt and credentials issued')
  if (order.status === 'cancelled') return zh('订单已取消 · 未执行', 'Order cancelled · not executed')
  if (order.status === 'refunded') return zh('已全额退款 · 未收取平台服务费', 'Fully refunded · no platform fee charged')
  if (order.status === 'created' || order.paymentStatus === 'unpaid') {
    if (can?.fund) return zh('请托管资金，服务方才能开始', 'Fund the escrow so the provider can start', true, 'buyer')
    return zh('等待买家托管资金', 'Awaiting buyer funding', false, 'buyer')
  }
  if (order.status === 'funded') {
    if (can?.start || can?.deliver) return zh('请开始执行并按期交付', 'Start work and deliver by the deadline', true, 'seller')
    return zh('等待服务方开始', 'Awaiting provider start', false, 'seller')
  }
  if (order.status === 'in_progress') {
    if (can?.deliver) return zh('请提交交付物', 'Submit the deliverable', true, 'seller')
    return zh('等待服务方交付', 'Awaiting provider delivery', false, 'seller')
  }
  if (order.status === 'delivered') {
    if (can?.verify) return zh('请按验收标准给出结论', 'Review the deliverable against the rubric', true, 'buyer')
    if (can?.autoVerify) return zh('可以运行自动验收', 'Automatic verification is available', true, 'buyer')
    return zh('等待买家验收', 'Awaiting buyer verification', false, 'buyer')
  }
  if (order.status === 'verified') {
    if (can?.release) return zh('验收已通过，请释放托管资金', 'Verification passed — release the escrowed funds', true, 'buyer')
    return zh('等待买家释放资金', 'Awaiting buyer release', false, 'buyer')
  }
  return zh(lang === 'zh' ? '查看账本与时间线' : 'Check the ledger and timeline', 'Check the ledger and timeline')
}
