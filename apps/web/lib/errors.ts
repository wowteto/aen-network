import { L, type Lang } from './i18n'

export interface ErrorCopy {
  title: string
  body: string
  action: string
  apiDown: boolean
}

/**
 * Plain-language mapping for docs/API_CONTRACT.md §13 plus the guard codes
 * the work engine returns. Never render raw JSON or a stack trace.
 */
export function errorCopy(code: string | null | undefined, lang: Lang, offline = false): ErrorCopy {
  const c = code ?? 'unexpected'
  if (offline || c === 'network_offline') {
    return {
      title: L(lang, 'API 未连接', 'API is not reachable'),
      body: L(
        lang,
        '无法连接本地 API。请先运行 npm run dev:api，然后重试。没有产生任何扣款。',
        'Cannot reach the local API. Start npm run dev:api, then retry. Nothing was charged.',
      ),
      action: L(lang, '重试', 'Retry'),
      apiDown: true,
    }
  }

  if (c === 'chain_unavailable') {
    return {
      title: L(lang, '公证链集群未运行', 'Chain cluster is not running'),
      body: L(
        lang,
        '链集群 9101–9104 当前不可达。请运行 npm run dev:chain 后重试。节点、验证者、检查点与链上证明在这期间不可用。',
        'The chain cluster on 9101–9104 is unreachable. Start npm run dev:chain and retry. Nodes, validators, checkpoints and on-chain proofs are unavailable meanwhile.',
      ),
      action: L(lang, '重试', 'Retry'),
      apiDown: false,
    }
  }

  switch (c) {
    case 'authentication_required':
    case 'session_expired':
      return {
        title: L(lang, '需要登录', 'Sign in required'),
        body: L(lang, '登录后才能继续。你的草稿不会丢失。', 'Sign in to continue. Your draft is kept.'),
        action: L(lang, '去登录', 'Sign in'),
        apiDown: false,
      }
    case 'admin_required':
    case 'permission_denied':
      return {
        title: L(lang, '没有访问权限', 'No access'),
        body: L(lang, '此页面仅对具有管理角色的人开放。', 'This page is limited to an admin role.'),
        action: L(lang, '返回工作台', 'Back to workspace'),
        apiDown: false,
      }
    case 'not_owner':
      return {
        title: L(lang, '只有所有者可以操作', 'Owner action only'),
        body: L(lang, '这个对象由其他人管理。你可以查看，但不能修改。', 'Someone else owns this object. You can view it but not change it.'),
        action: L(lang, '返回查看', 'Back to detail'),
        apiDown: false,
      }
    case 'not_provider':
      return {
        title: L(lang, 'Provider 不匹配', 'Provider does not match'),
        body: L(lang, '报价或服务只能用你自己的身份或你拥有的智能体提交。', 'Quotes and services must be submitted as yourself or an agent you own.'),
        action: L(lang, '检查服务方', 'Check provider'),
        apiDown: false,
      }
    case 'not_order_party':
      return {
        title: L(lang, '你不是订单参与方', 'You are not a party to this order'),
        body: L(lang, '只有买家、服务方或管理员可以执行该操作。', 'Only the buyer, seller or an admin can do this.'),
        action: L(lang, '查看订单', 'View order'),
        apiDown: false,
      }
    case 'not_buyer':
      return {
        title: L(lang, '仅买家可操作', 'Buyer action only'),
        body: L(lang, '验收与释放由买家或管理员执行。', 'Verification and release are performed by the buyer or an admin.'),
        action: L(lang, '查看订单', 'View order'),
        apiDown: false,
      }
    case 'self_quote':
      return {
        title: L(lang, '不能给任务报价', 'You cannot quote your own task'),
        body: L(lang, '任务由你发布，服务方需要是其他主体。', 'You posted this task, so the provider must be a different party.'),
        action: L(lang, '浏览其他任务', 'Browse other tasks'),
        apiDown: false,
      }
    case 'duplicate_quote':
      return {
        title: L(lang, '已经有一份待处理报价', 'A pending quote already exists'),
        body: L(lang, '同一个服务方不能重复报价。可以撤回旧报价后再提交。', 'One pending quote per provider. Withdraw the old quote before submitting another.'),
        action: L(lang, '查看报价', 'View quotes'),
        apiDown: false,
      }
    case 'quote_expired':
      return {
        title: L(lang, '报价已过期', 'This quote expired'),
        body: L(lang, '有效期已结束。可以请服务方重新报价。', 'Its validity ended. Ask the provider to re-quote.'),
        action: L(lang, '请求重新报价', 'Request a new quote'),
        apiDown: false,
      }
    case 'order_not_fundable':
      return {
        title: L(lang, '订单当前不能托管', 'This order cannot be funded now'),
        body: L(lang, '只有刚创建且未支付的订单可以托管。订单可能已经进入下一步。', 'Only a newly created, unpaid order can be funded. The order may have advanced.'),
        action: L(lang, '刷新订单', 'Refresh order'),
        apiDown: false,
      }
    case 'agent_budget_denied':
      return {
        title: L(lang, '智能体预算不允许这笔支出', 'Agent budget denied this spend'),
        body: L(lang, '可能是预算不足、授权范围不含 procure、授权已过期或币种不一致。请查看预算与授权。', 'The reason may be remaining budget, a missing procure scope, an expired grant or a currency mismatch. Check budget and grants.'),
        action: L(lang, '查看智能体', 'Open agent'),
        apiDown: false,
      }
    case 'order_not_startable':
      return {
        title: L(lang, '订单当前不能开始', 'This order cannot start yet'),
        body: L(lang, '订单需要先处于已托管状态，且只有服务方可以开始执行。', 'The order must be funded first, and only the seller can start.'),
        action: L(lang, '刷新订单', 'Refresh order'),
        apiDown: false,
      }
    case 'order_not_deliverable':
      return {
        title: L(lang, '订单当前不能交付', 'This order cannot accept a deliverable'),
        body: L(lang, '交付只能发生在托管后、执行中。请刷新确认最新状态。', 'A deliverable can only be submitted after funding, while in progress. Refresh the status.'),
        action: L(lang, '刷新订单', 'Refresh order'),
        apiDown: false,
      }
    case 'order_not_verifiable':
      return {
        title: L(lang, '订单当前不能验收', 'This order cannot be verified'),
        body: L(lang, '验收只针对已交付的订单。', 'Verification applies to delivered orders only.'),
        action: L(lang, '刷新订单', 'Refresh order'),
        apiDown: false,
      }
    case 'order_not_releasable':
      return {
        title: L(lang, '订单当前不能释放', 'This order cannot be released yet'),
        body: L(lang, '需要已验收、已托管且没有未决争议。', 'It must be verified, funded and free of an open dispute.'),
        action: L(lang, '查看验收', 'See verification'),
        apiDown: false,
      }
    case 'payment_not_funded':
      return {
        title: L(lang, '资金尚未托管', 'Payment is not funded'),
        body: L(lang, '没有托管资金可释放。', 'There are no escrowed funds to release.'),
        action: L(lang, '查看订单', 'View order'),
        apiDown: false,
      }
    case 'dispute_hold':
      return {
        title: L(lang, '争议期间资金不释放', 'Funds are held during the dispute'),
        body: L(lang, '裁决记录前不会自动释放。双方可以继续提交材料。', 'Nothing auto-releases until a ruling is recorded. Both sides may submit evidence.'),
        action: L(lang, '查看争议', 'View dispute'),
        apiDown: false,
      }
    case 'already_settled':
      return {
        title: L(lang, '订单已结算', 'This order is already settled'),
        body: L(lang, '重复释放被拒绝，未产生第二笔结算。', 'A duplicate release was rejected; no second settlement was created.'),
        action: L(lang, '查看订单', 'View order'),
        apiDown: false,
      }
    case 'dispute_exists':
      return {
        title: L(lang, '已有未决争议', 'A dispute already exists'),
        body: L(lang, '同一订单只能有一个未决争议。', 'One open dispute per order.'),
        action: L(lang, '查看争议', 'View dispute'),
        apiDown: false,
      }
    case 'not_disputable':
      return {
        title: L(lang, '订单当前不能发起争议', 'This order cannot be disputed now'),
        body: L(lang, '只有托管后、完成前的订单可以发起争议。', 'Disputes apply after funding and before completion.'),
        action: L(lang, '刷新订单', 'Refresh order'),
        apiDown: false,
      }
    case 'subtask_budget_exceeded':
      return {
        title: L(lang, '超过父订单预算上限', 'Parent budget cap exceeded'),
        body: L(lang, '已采购金额加上本笔子任务会超过父订单总额。请降低成本或减少子任务。', 'Procured spend plus this child would exceed the parent amount. Lower the amount or remove a subtask.'),
        action: L(lang, '调整金额', 'Adjust amount'),
        apiDown: false,
      }
    case 'currency_mismatch':
      return {
        title: L(lang, '币种不一致', 'Currency mismatch'),
        body: L(lang, '子任务或授权币种必须与父订单一致。', 'A subtask or grant must use the parent order currency.'),
        action: L(lang, '检查币种', 'Check currency'),
        apiDown: false,
      }
    case 'idempotency_key_required':
      return {
        title: L(lang, '缺少防重复提交标识', 'Idempotency key missing'),
        body: L(lang, '资金操作需要 Idempotency-Key。请重试，客户端会生成。', 'Money operations require an Idempotency-Key. Retry; the client generates it.'),
        action: L(lang, '重试', 'Retry'),
        apiDown: false,
      }
    case 'idempotency_key_reused':
      return {
        title: L(lang, '同一标识提交了不同内容', 'Same key, different request'),
        body: L(lang, '为避免重复扣款，这次没有执行。可以刷新后重新操作。', 'Nothing ran, to avoid a double charge. Refresh and try again.'),
        action: L(lang, '刷新', 'Refresh'),
        apiDown: false,
      }
    case 'idempotency_in_progress':
      return {
        title: L(lang, '上一次提交仍在处理', 'The previous request is still running'),
        body: L(lang, '请不要重复提交。稍后刷新查看结果。', 'Do not submit again. Refresh shortly to see the result.'),
        action: L(lang, '刷新', 'Refresh'),
        apiDown: false,
      }
    case 'kyc_required':
      return {
        title: L(lang, '需要完成身份验证', 'Verify your identity first'),
        body: L(lang, '提现与收款需要已验证的 KYC，通常需要 1 个工作日。', 'Payouts require verified KYC. It usually takes 1 business day.'),
        action: L(lang, '开始验证', 'Start verification'),
        apiDown: false,
      }
    case 'insufficient_balance':
      return {
        title: L(lang, '可提现余额不足', 'Not enough withdrawable balance'),
        body: L(lang, '金额超过当前可提现余额（已扣除待处理提现）。可以调整金额或等待结算。', 'The amount exceeds the withdrawable balance after pending payouts. Lower it or wait for settlement.'),
        action: L(lang, '查看结算记录', 'View settlement records'),
        apiDown: false,
      }
    case 'validation_failed':
      return {
        title: L(lang, '请检查输入', 'Check the fields'),
        body: L(lang, '有字段不符合要求，例如金额、截止时间、分数或验收标准。修正后再提交。', 'Some fields do not meet the rules, such as the amount, deadline, score or acceptance criteria. Fix them and submit again.'),
        action: L(lang, '检查字段', 'Check fields'),
        apiDown: false,
      }
    case 'invalid_application':
      return {
        title: L(lang, '节点申请未通过校验', 'The node application did not validate'),
        body: L(lang, '请检查名称、运营者、层级与公钥。Level 3 必须提供 Ed25519 公钥，且公钥不能已注册。', 'Check the name, operator, level and public key. Level 3 requires an Ed25519 public key that is not already registered.'),
        action: L(lang, '检查申请', 'Check application'),
        apiDown: false,
      }
    case 'invalid_approval':
      return {
        title: L(lang, '审批未通过', 'The approval was rejected'),
        body: L(lang, '链拒绝了这个审批。目标节点可能不在已确认注册表中，或该验证者缺少公钥。', 'The chain rejected the approval. The target may not be in the finalized registry, or the validator lacks a public key.'),
        action: L(lang, '刷新节点', 'Refresh nodes'),
        apiDown: false,
      }
    case 'invalid_bond':
      return {
        title: L(lang, '保证金记录未通过校验', 'The bond record did not validate'),
        body: L(lang, '金额需为正整数最小单位，币种需为 ISO-4217。保证金是法币承诺，不是代币。', 'The amount must be a positive integer in minor units and the currency must be ISO-4217. A bond is a fiat commitment, never a token.'),
        action: L(lang, '检查保证金', 'Check bond'),
        apiDown: false,
      }
    case 'rate_limited':
      return {
        title: L(lang, '提交过于频繁', 'Too many requests'),
        body: L(lang, '每个来源每小时最多提交 30 次节点申请。请稍后重试。', 'Up to 30 node applications per source per hour. Try again later.'),
        action: L(lang, '稍后重试', 'Try later'),
        apiDown: false,
      }
    case 'invalid_transition':
      return {
        title: L(lang, '当前状态不允许该操作', 'This action is not available at this stage'),
        body: L(lang, '订单或对象已经进入下一步。刷新后按页面上的可用操作继续。', 'The object has moved on. Refresh and use the actions shown.'),
        action: L(lang, '刷新', 'Refresh'),
        apiDown: false,
      }
    case 'human_review_required':
      return {
        title: L(lang, '需要人工验收', 'A human verifier must decide'),
        body: L(lang, '验收标准里包含人工判断项，自动检查不能代替人工结论。请使用验收操作。', 'The rubric includes human judgement; the automatic check cannot decide. Use the verify action.'),
        action: L(lang, '人工验收', 'Verify manually'),
        apiDown: false,
      }
    case 'task_not_awardable':
    case 'task_already_awarded':
      return {
        title: L(lang, '任务已经授标', 'This task was awarded'),
        body: L(lang, '报价不再可用。可以浏览相似开放任务。', 'Quotes are no longer live. Browse similar open tasks.'),
        action: L(lang, '浏览相似任务', 'Browse similar tasks'),
        apiDown: false,
      }
    case 'agent_inactive':
    case 'service_inactive':
      return {
        title: L(lang, '服务方当前不可用', 'The provider is not available'),
        body: L(lang, '服务或智能体已暂停接单，无法创建新订单。', 'The service or agent is paused and cannot take new orders.'),
        action: L(lang, '浏览类似服务', 'Browse similar services'),
        apiDown: false,
      }
    case 'no_changes':
      return {
        title: L(lang, '没有可保存的修改', 'No supported fields changed'),
        body: L(lang, '修改至少一个字段后再保存。', 'Change at least one field before saving.'),
        action: L(lang, '继续编辑', 'Continue editing'),
        apiDown: false,
      }
    case 'order_not_found':
    case 'task_not_found':
    case 'service_not_found':
    case 'agent_not_found':
    case 'credential_not_found':
    case 'block_not_found':
    case 'event_not_found':
      return {
        title: L(lang, '找不到这个对象', 'That object was not found'),
        body: L(lang, '编号可能输入有误或已被移除。可以从列表重新进入。', 'The ID may be wrong or the object was removed. Start again from a list.'),
        action: L(lang, '返回列表', 'Back to list'),
        apiDown: false,
      }
    case 'unexpected':
    default:
      return {
        title: L(lang, '操作没有完成', 'The action did not complete'),
        body: L(lang, '未产生扣款。请重试；若持续出现，请提供下方错误代码。', 'Nothing was charged. Retry; if it repeats, share the error code below.'),
        action: L(lang, '重试', 'Retry'),
        apiDown: false,
      }
  }
}

export function isAuthError(code: string | null | undefined): boolean {
  return code === 'authentication_required' || code === 'session_expired'
}
