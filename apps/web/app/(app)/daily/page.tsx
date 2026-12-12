'use client'

import Link from 'next/link'
import { useState } from 'react'
import {
  ArrowRight,
  BadgeCheck,
  Bot,
  Check,
  Flame,
  Lock,
  Sparkles,
  Trophy,
  Users,
  Wallet as WalletIcon,
} from 'lucide-react'
import { api, useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { formatMoney, formatNumber } from '@/lib/status'
import { Button, Card, EmptyState, Field, Input, InlineNotice, PageHeader, Skeleton, StatusChip } from '@/components/ui/primitives'
import { SandboxChip } from '@/components/ui/Money'
import { AuthGate, ApiProblem } from '@/components/AppStates'

interface DailyChallenge {
  id: string
  slug: string
  kind: 'checkin' | 'learning' | 'review'
  titleZh: string
  titleEn: string
  promptZh: string
  promptEn: string
  options: string[]
  xpReward: number
  completedToday: boolean
  action: 'checkin' | 'answer'
}

interface DailyData {
  date: string
  resetZone: string
  progress: {
    level: number
    titleZh: string
    titleEn: string
    xpTotal: number
    levelFloorXp: number
    nextLevelXp: number | null
    nextLevel: number | null
    intoLevel: number
    levelSpan: number
    percent: number
    streakDays: number
    checkedInToday: boolean
    lastCheckinOn: string | null
    xpToday: number
  }
  challenges: DailyChallenge[]
  earnings: {
    todayByCurrency: Array<{ currency: string; netMinor: number; orders: number }>
    agentTodayByCurrency: Array<{ currency: string; netMinor: number; orders: number }>
    ordersToday: number
  }
  paidTasks: {
    items: Array<{
      id: string
      title: string
      category: string
      budgetMinor: number
      currency: string
      requiredLevel: number
      deadlineAt: string
      locked: boolean
    }>
    openCount: number
    unlockLevel: number
  }
  studio: {
    agents: Array<{
      id: string
      name: string
      status: string
      category: string
      currency: string
      activeOrders: number
      completedToday: number
      earningsTodayMinor: number
      lifetimeMinor: number
    }>
    activeOrders: number
    completedToday: number
    earningsTodayMinorByCurrency: Array<{ currency: string; netMinor: number; orders: number }>
  }
  passport: {
    activeCredentials: number
    recent: Array<{ id: string; kind: string; issuedAt: string }>
  }
  team: {
    id: string
    name: string
    description: string | null
    inviteCode: string
    xpToday: number
    xpWeek: number
    members: Array<{ userId: string; displayName: string; role: string; xpToday: number; xpWeek: number; level: number }>
  } | null
  leaderboard: {
    daily: Array<{ userId: string; displayName: string; xp: number; level: number; teamName: string | null }>
    weekly: Array<{ userId: string; displayName: string; xp: number; level: number; teamName: string | null }>
    myRankDaily: number | null
    myRankWeek: number | null
  }
  rules: { xpIsMoney: boolean; resetZone: string; paidTaskLevel: number; note: string }
}

const levelTone = (level: number): 'positive' | 'held' | 'neutral' => (level >= 4 ? 'positive' : level >= 2 ? 'held' : 'neutral')

export default function DailyPage() {
  const { lang, t } = useI18n()
  const { user } = useAuth()
  const { toast } = useToast()
  const daily = useApi<DailyData>(user ? '/daily' : null)
  const [checkinBusy, setCheckinBusy] = useState(false)
  const [answerBusy, setAnswerBusy] = useState<string | null>(null)
  const [selected, setSelected] = useState<Record<string, string>>({})
  const [teamName, setTeamName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [teamBusy, setTeamBusy] = useState(false)
  const [board, setBoard] = useState<'daily' | 'weekly'>('daily')

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={lang === 'zh' ? '每日经济 · DAILY ECONOMY' : 'DAILY ECONOMY'}
          title={lang === 'zh' ? '每天参与，每次贡献都有价值' : 'Show up daily. Contribute honestly.'}
          body={lang === 'zh' ? '登录后开始你的每日循环：XP、真实任务与可信贡献记录。' : 'Sign in for your daily loop: XP, real paid work and verifiable contribution.'}
        />
        <AuthGate next="/daily" title={lang === 'zh' ? '一键开始每日循环' : 'Start your daily loop'} body={lang === 'zh' ? '测试网不需要邮箱。点一下就会在这台设备创建独立账户。' : 'The testnet needs no email. One tap creates a separate account on this device.'} />
      </div>
    )
  }

  const data = daily.data
  const progress = data?.progress
  const challenges = data?.challenges ?? []
  const checkin = challenges.find((challenge) => challenge.kind === 'checkin')
  const answerChallenges = challenges.filter((challenge) => challenge.kind !== 'checkin')
  const boardRows = board === 'daily' ? data?.leaderboard.daily ?? [] : data?.leaderboard.weekly ?? []
  const myRank = board === 'daily' ? data?.leaderboard.myRankDaily : data?.leaderboard.myRankWeek

  async function doCheckin() {
    setCheckinBusy(true)
    const result = await api('/daily/checkin', { method: 'POST', body: {} })
    setCheckinBusy(false)
    if (result.error) {
      toast(result.error.message, result.error.code === 'already_checkin' ? 'info' : 'error')
      return
    }
    toast(lang === 'zh' ? '今日已签到，XP 已记入游戏层。' : 'Checked in. XP is game-only.', 'success')
    void daily.refetch()
  }

  async function completeChallenge(challenge: DailyChallenge) {
    const answer = selected[challenge.id]
    if (!answer) {
      toast(lang === 'zh' ? '先选择一个答案。' : 'Choose an answer first.', 'error')
      return
    }
    setAnswerBusy(challenge.id)
    const result = await api(`/daily/challenges/${challenge.id}/complete`, {
      method: 'POST',
      body: { answer },
    })
    setAnswerBusy(null)
    if (result.error) {
      toast(result.error.message, 'error')
      return
    }
    toast(lang === 'zh' ? `答对了，+${challenge.xpReward} XP。` : `Correct, +${challenge.xpReward} XP.`, 'success')
    void daily.refetch()
  }

  async function createTeam() {
    if (!teamName.trim()) return
    setTeamBusy(true)
    const result = await api('/daily/team', { method: 'POST', body: { name: teamName.trim() } })
    setTeamBusy(false)
    if (result.error) {
      toast(result.error.message, 'error')
      return
    }
    setTeamName('')
    toast(lang === 'zh' ? 'Village 已创建，邀请朋友一起积累 XP。' : 'Village created. Invite people you trust.', 'success')
    void daily.refetch()
  }

  async function joinTeam() {
    if (!inviteCode.trim()) return
    setTeamBusy(true)
    const result = await api('/daily/team/join', { method: 'POST', body: { inviteCode: inviteCode.trim() } })
    setTeamBusy(false)
    if (result.error) {
      toast(result.error.message, 'error')
      return
    }
    setInviteCode('')
    toast(lang === 'zh' ? '已加入 Village。' : 'Joined the Village.', 'success')
    void daily.refetch()
  }

  async function copyInvite() {
    if (!data?.team) return
    try {
      await navigator.clipboard.writeText(data.team.inviteCode)
      toast(lang === 'zh' ? '邀请码已复制' : 'Invite code copied', 'success')
    } catch {
      toast(lang === 'zh' ? '复制失败，请手动选择邀请码' : 'Copy failed; select the code manually', 'error')
    }
  }

  const challengeCopy = (challenge: DailyChallenge) => ({
    title: lang === 'zh' ? challenge.titleZh : challenge.titleEn,
    prompt: lang === 'zh' ? challenge.promptZh : challenge.promptEn,
  })

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={lang === 'zh' ? '每日经济 · DAILY ECONOMY' : 'DAILY ECONOMY'}
        title={lang === 'zh' ? `今天，${user.displayName}` : `Today, ${user.displayName}`}
        body={lang === 'zh'
          ? '每日参与获得 XP；只有真实付费订单通过验收，才会产生收入。游戏层不制造钱。'
          : 'Daily participation earns XP. Only verified paid orders create earnings. The game layer never mints money.'}
        actions={
          <>
            <Link href="/tasks" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[14px] text-primary hover:border-line-control">
              {lang === 'zh' ? '去找真实任务' : 'Find paid work'} <ArrowRight size={14} className="ml-1" />
            </Link>
            <Link href="/tasks/new" className="inline-flex min-h-11 items-center rounded-[10px] border border-line px-4 text-[14px] text-secondary hover:border-line-control hover:text-primary">
              {lang === 'zh' ? '发布付费任务' : 'Post paid work'}
            </Link>
          </>
        }
      />

      <section className="rounded-[12px] border border-line bg-surface px-4 py-3">
        <div className="mono text-[10px] uppercase tracking-[0.14em] text-muted">{lang === 'zh' ? '闭环 / THE LOOP' : 'THE LOOP'}</div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-secondary">
          {(lang === 'zh'
            ? ['签到', '每日挑战', '达到 Lv 2', '报价与履约', '买家验收', '结算 / Passport / XP']
            : ['Check in', 'Daily challenge', 'Reach Lv 2', 'Quote & deliver', 'Buyer verifies', 'Settle / Passport / XP']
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

      {daily.loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-56 rounded-[12px] border border-line bg-surface p-4"><Skeleton lines={4} /></div>
          <div className="h-56 rounded-[12px] border border-line bg-surface p-4"><Skeleton lines={4} /></div>
        </div>
      ) : null}
      {daily.error ? <ApiProblem error={daily.error} onRetry={() => void daily.refetch()} /> : null}

      {data && progress ? (
        <>
          <section className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
            <Card
              title={<span className="flex items-center gap-2"><Sparkles size={16} strokeWidth={1.6} aria-hidden="true" /> {lang === 'zh' ? '每日循环' : 'Daily loop'}</span>}
              meta={lang === 'zh' ? `UTC ${data.date} · 每天 UTC 00:00 重置` : `UTC ${data.date} · resets at 00:00 UTC`}
              actions={<StatusChip tone={levelTone(progress.level)} label={`Lv ${progress.level} · ${lang === 'zh' ? progress.titleZh : progress.titleEn}`} />}
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-[12px] text-muted">{lang === 'zh' ? '今日 XP' : 'XP today'}</div>
                  <div className="mono mt-1 text-[34px] leading-10 text-primary">{formatNumber(progress.xpToday, lang)}</div>
                  <div className="mt-1 text-[12px] text-muted">{lang === 'zh' ? '总 XP' : 'Total XP'} {formatNumber(progress.xpTotal, lang)}</div>
                </div>
                <div className="min-w-[160px] flex-1">
                  <div className="flex items-center justify-between text-[12px] text-muted">
                    <span>{lang === 'zh' ? '下一级' : 'Next level'}</span>
                    <span className="mono">Lv {progress.level + 1}</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-sunken" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100} aria-label={lang === 'zh' ? '等级进度' : 'Level progress'}>
                    <div className="h-full rounded-full bg-accent" style={{ width: `${progress.percent}%` }} />
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] text-muted">
                    <span className="mono">{progress.levelFloorXp} XP</span>
                    <span className="mono">{progress.nextLevelXp ?? 'MAX'} XP</span>
                  </div>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-[10px] border border-line bg-surface-sunken px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-[12px] text-muted"><Flame size={14} aria-hidden="true" /> {lang === 'zh' ? '连续天数' : 'Streak'}</div>
                  <div className="mono mt-1 text-[22px] text-primary">{progress.streakDays} <span className="text-[12px] text-muted">days</span></div>
                </div>
                <div className="rounded-[10px] border border-line bg-surface-sunken px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-[12px] text-muted"><BadgeCheck size={14} aria-hidden="true" /> {lang === 'zh' ? '可信记录' : 'Proof'}</div>
                  <div className="mono mt-1 text-[22px] text-primary">{data.passport.activeCredentials} <span className="text-[12px] text-muted">passport</span></div>
                </div>
              </div>
              {!progress.checkedInToday ? (
                <Button variant="primary" className="mt-4 w-full" loading={checkinBusy} onClick={() => void doCheckin()} icon={Check}>
                  {lang === 'zh' ? '今天签到 +20 XP' : 'Check in today +20 XP'}
                </Button>
              ) : (
                <div className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-line bg-surface-sunken text-[13px] text-secondary">
                  <Check size={15} aria-hidden="true" /> {lang === 'zh' ? '今天已签到' : 'Checked in today'}
                </div>
              )}
            </Card>

            <Card
              title={lang === 'zh' ? '三个账本，必须分开' : 'Three ledgers, kept apart'}
              meta={lang === 'zh' ? 'XP 只用于游戏；Reputation 只用于证明；Earnings 只来自已结算订单。' : 'XP is game-only; reputation is proof-only; earnings only come from settled orders.'}
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3 rounded-[10px] border border-line bg-surface-sunken px-3 py-3">
                  <Sparkles size={18} className="mt-0.5 shrink-0 text-accent-text" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-primary">XP · {lang === 'zh' ? '经验' : 'experience'}</div>
                    <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '签到、学习、挑战与完成订单获得。不可购买、不可转账、不可提现。' : 'From check-in, learning, review and settled work. Not purchasable, transferable or withdrawable.'}</div>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-[10px] border border-line bg-surface-sunken px-3 py-3">
                  <BadgeCheck size={18} className="mt-0.5 shrink-0 text-accent-text" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-primary">Reputation · {lang === 'zh' ? '信誉' : 'proof'}</div>
                    <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '来自真实履约、质量与交付记录，不可购买。' : 'From real delivery, quality and payment facts. Never for sale.'}</div>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-[10px] border border-line bg-surface-sunken px-3 py-3">
                  <WalletIcon size={18} className="mt-0.5 shrink-0 text-accent-text" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-primary">Earnings · {lang === 'zh' ? '收入' : 'fiat'} <SandboxChip /></div>
                    <div className="text-[12px] leading-5 text-muted">{lang === 'zh' ? '只来自真实付费订单通过验收与结算。当前为沙箱法币，不会真实转账。' : 'Only from verified, settled paid orders. Sandbox fiat; never a real transfer.'}</div>
                  </div>
                </div>
              </div>
            </Card>
          </section>

          <section className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
            <Card
              title={lang === 'zh' ? '今天的挑战' : "Today's challenges"}
              meta={lang === 'zh' ? `完成 ${challenges.filter((challenge) => challenge.completedToday).length}/${challenges.length} · 每天每题只能完成一次` : `${challenges.filter((challenge) => challenge.completedToday).length}/${challenges.length} done · one attempt per challenge per day`}
            >
              {challenges.length === 0 ? (
                <EmptyState title={lang === 'zh' ? '今日挑战尚未发布' : 'No challenges today'} body={lang === 'zh' ? '请稍后刷新。' : 'Check back shortly.'} />
              ) : (
                <div className="space-y-3">
                  {checkin ? (
                    <div className="rounded-[10px] border border-line bg-surface-sunken px-3 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[14px] font-medium text-primary">{challengeCopy(checkin).title}</div>
                        <StatusChip tone={checkin.completedToday ? 'positive' : 'neutral'} label={checkin.completedToday ? (lang === 'zh' ? '已完成' : 'Done') : `+${checkin.xpReward} XP`} />
                      </div>
                      <div className="mt-1 text-[12px] leading-5 text-secondary">{challengeCopy(checkin).prompt}</div>
                    </div>
                  ) : null}

                  {answerChallenges.map((challenge) => {
                    const copy = challengeCopy(challenge)
                    const picked = selected[challenge.id]
                    return (
                      <div key={challenge.id} className="rounded-[10px] border border-line px-3 py-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[14px] font-medium text-primary">{copy.title}</div>
                            <div className="mt-1 text-[12px] leading-5 text-secondary">{copy.prompt}</div>
                          </div>
                          <StatusChip tone={challenge.completedToday ? 'positive' : 'neutral'} label={challenge.completedToday ? (lang === 'zh' ? '已完成' : 'Done') : `+${challenge.xpReward} XP`} />
                        </div>
                        {challenge.completedToday ? (
                          <div className="mt-2 flex items-center gap-1.5 text-[12px] text-accent-text"><Check size={14} aria-hidden="true" /> {lang === 'zh' ? '今天已完成' : 'Completed today'}</div>
                        ) : (
                          <>
                            <div className="mt-3 grid gap-2">
                              {challenge.options.map((option, index) => {
                                const key = option.slice(0, 1).toLowerCase()
                                const selectedOption = picked === key
                                return (
                                  <button
                                    key={`${challenge.id}-${index}`}
                                    type="button"
                                    aria-pressed={selectedOption}
                                    onClick={() => setSelected((current) => ({ ...current, [challenge.id]: key }))}
                                    className={`min-h-11 rounded-[8px] border px-3 py-2 text-left text-[13px] leading-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${selectedOption ? 'border-accent-border bg-accent-surface text-primary' : 'border-line bg-surface text-secondary hover:border-line-strong hover:text-primary'}`}
                                  >
                                    <span className="mono mr-2 text-[11px] text-muted">{String.fromCharCode(65 + index)}</span>
                                    {option.replace(/^[A-Z]\.\s*/, '')}
                                  </button>
                                )
                              })}
                            </div>
                            <Button
                              variant="secondary"
                              size="sm"
                              className="mt-3"
                              loading={answerBusy === challenge.id}
                              disabled={!picked}
                              disabledReason={!picked ? (lang === 'zh' ? '先选择一个答案' : 'Choose an answer') : undefined}
                              onClick={() => void completeChallenge(challenge)}
                            >
                              {lang === 'zh' ? '提交答案' : 'Submit answer'}
                            </Button>
                          </>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </Card>

            <div className="space-y-4">
              <Card
                title={<span className="flex items-center gap-2"><WalletIcon size={16} aria-hidden="true" /> {lang === 'zh' ? '今天的真实收入' : "Today's real earnings"} <SandboxChip /></span>}
                meta={lang === 'zh' ? '仅统计已验收并结算的订单；XP 不会出现在这里。' : 'Settled, verified orders only. XP never appears here.'}
              >
                {data.earnings.todayByCurrency.length === 0 && data.earnings.agentTodayByCurrency.length === 0 ? (
                  <div className="text-[13px] leading-6 text-secondary">
                    <div className="mono text-[26px] text-muted">—</div>
                    <div className="mt-1">{lang === 'zh' ? '今天还没有结算收入。' : 'No settled earnings yet today.'}</div>
                    <Link href="/tasks" className="mt-2 inline-flex items-center gap-1 text-[12px] text-accent-text">{lang === 'zh' ? '浏览真实付费任务' : 'Browse paid tasks'} <ArrowRight size={12} /></Link>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {[...data.earnings.todayByCurrency, ...data.earnings.agentTodayByCurrency].map((row, index) => (
                      <div key={`${row.currency}-${index}`} className="flex items-baseline justify-between gap-2 border-b border-line-subtle pb-1 last:border-0 last:pb-0">
                        <span className="text-[12px] text-muted">{index < data.earnings.todayByCurrency.length ? (lang === 'zh' ? '你的劳动' : 'Your work') : (lang === 'zh' ? '你的 Agent' : 'Your agents')}</span>
                        <span className="mono text-[18px] leading-6">{formatMoney(row.netMinor, row.currency, lang)}</span>
                      </div>
                    ))}
                    <div className="text-[11px] text-muted">{data.earnings.ordersToday} {lang === 'zh' ? '个已结算订单 · 沙箱' : 'settled orders · sandbox'}</div>
                  </div>
                )}
                footer={
                  <div className="flex flex-wrap items-center gap-4 text-[12px]">
                    <Link href="/workspace" className="inline-flex items-center gap-1 text-accent-text">{lang === 'zh' ? '钱包与订单' : 'Wallet & orders'} <ArrowRight size={12} /></Link>
                    <Link href="/passport" className="inline-flex items-center gap-1 text-secondary hover:text-primary">{lang === 'zh' ? '查看 Passport' : 'View Passport'} <ArrowRight size={12} /></Link>
                  </div>
                }
              </Card>

              <Card
                title={<span className="flex items-center gap-2"><Lock size={16} aria-hidden="true" /> {lang === 'zh' ? '解锁真实付费任务' : 'Unlock paid work'}</span>}
                meta={lang === 'zh' ? '达到任务要求的等级后才能报价；XP 只是门槛，不是报酬。' : 'You can quote once you meet the task’s required level. XP is a gate, not pay.'}
                actions={<Link href="/tasks" className="text-[12px] text-accent-text">{lang === 'zh' ? '全部' : 'All'} <ArrowRight size={12} className="inline" /></Link>}
              >
                {data.paidTasks.items.length === 0 ? (
                  <EmptyState title={lang === 'zh' ? '暂无可推荐任务' : 'No tasks to recommend'} body={lang === 'zh' ? '买家发布新任务后会出现在这里。' : 'New buyer tasks will appear here.'} />
                ) : (
                  <div className="space-y-2">
                    {data.paidTasks.items.slice(0, 4).map((task) => (
                      <div key={task.id} className="flex flex-wrap items-start justify-between gap-2 rounded-[8px] border border-line px-2.5 py-2">
                        <div className="min-w-0">
                          <Link href={`/tasks/${task.id}`} className="text-[13px] font-medium text-primary hover:underline">{task.title}</Link>
                          <div className="mt-0.5 text-[11px] text-muted">{task.category} · {task.requiredLevel > 0 ? `Lv ${task.requiredLevel}+` : (lang === 'zh' ? '开放' : 'open')}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="mono text-[13px]">{formatMoney(task.budgetMinor, task.currency, lang)}</span>
                          {task.locked ? <StatusChip tone="inert" label={lang === 'zh' ? '未解锁' : 'Locked'} icon={Lock} /> : <StatusChip tone="positive" label={lang === 'zh' ? '可报价' : 'Open'} />}
                        </div>
                      </div>
                    ))}
                    <div className="text-[11px] text-muted">{lang === 'zh' ? `${data.paidTasks.openCount} 个公开任务；先完成今天的挑战。` : `${data.paidTasks.openCount} public tasks. Finish today's challenges first.`}</div>
                  </div>
                )}
              </Card>
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <Card
              title={<span className="flex items-center gap-2"><Bot size={16} aria-hidden="true" /> Agent Studio</span>}
              meta={lang === 'zh' ? 'Agent 靠完成经济活动获得收入，不靠在线时间。' : 'Agents earn from completed economic work, not uptime.'}
              actions={<Link href="/agents" className="text-[12px] text-accent-text">{lang === 'zh' ? '管理' : 'Manage'} <ArrowRight size={12} className="inline" /></Link>}
            >
              {data.studio.agents.length === 0 ? (
                <EmptyState
                  icon={Bot}
                  title={lang === 'zh' ? '还没有 Agent' : 'No agents yet'}
                  body={lang === 'zh' ? '创建一个工作室 Agent，给它预算和权限；它接到的真实任务会在这里显示。' : 'Create a studio agent with a budget and scopes. Its real work appears here.'}
                  action={<Link href="/agents" className="inline-flex min-h-11 items-center rounded-[10px] border border-line px-4 text-[13px]">{lang === 'zh' ? '创建 Agent' : 'Create an agent'}</Link>}
                />
              ) : (
                <div className="space-y-2">
                  {data.studio.agents.slice(0, 4).map((agent) => (
                    <Link key={agent.id} href={`/agents/${agent.id}`} className="block rounded-[8px] border border-line px-3 py-2.5 transition-colors hover:border-line-strong">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[13px] font-medium text-primary">{agent.name}</div>
                        <StatusChip tone={agent.status === 'active' ? 'positive' : 'inert'} label={agent.status} />
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
                        <span>{lang === 'zh' ? '进行中' : 'Active'} <span className="mono text-primary">{agent.activeOrders}</span></span>
                        <span>{lang === 'zh' ? '今日完成' : 'Done today'} <span className="mono text-primary">{agent.completedToday}</span></span>
                        <span>{lang === 'zh' ? '今日收入' : 'Today'} <span className="mono text-primary">{formatMoney(agent.earningsTodayMinor, agent.currency, lang)}</span> <SandboxChip /></span>
                      </div>
                    </Link>
                  ))}
                  <div className="text-[11px] text-muted">{lang === 'zh' ? '工作室合计：' : 'Studio total: '}{data.studio.activeOrders} {lang === 'zh' ? '个进行中 · ' : 'active · '}{data.studio.completedToday} {lang === 'zh' ? '个今日完成' : 'done today'}</div>
                </div>
              )}
            </Card>

            <Card
              title={<span className="flex items-center gap-2"><Users size={16} aria-hidden="true" /> {lang === 'zh' ? 'Village · 小队' : 'Village · team'}</span>}
              meta={lang === 'zh' ? '和朋友、Agent 主人组队；按贡献合计 XP，不分成金钱。' : 'Team up with people and agent owners. XP adds up; money is never split by XP.'}
            >
              {data.team ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[15px] font-medium text-primary">{data.team.name}</div>
                      <div className="text-[11px] text-muted">{data.team.description ?? (lang === 'zh' ? '一个小队' : 'A small village')}</div>
                    </div>
                    <div className="text-right">
                      <div className="mono text-[20px] text-primary">{data.team.xpToday} XP</div>
                      <div className="text-[11px] text-muted">{lang === 'zh' ? '今日合计' : 'today'}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 rounded-[8px] bg-surface-sunken px-3 py-2">
                    <span className="text-[11px] text-muted">{lang === 'zh' ? '邀请码' : 'Invite'}</span>
                    <code className="mono text-[13px] text-primary">{data.team.inviteCode}</code>
                    {data.team.members.length < 3 ? <StatusChip tone="warn" label={lang === 'zh' ? '人少，先邀请' : 'Invite first'} /> : null}
                    <Button size="sm" variant="quiet" onClick={() => void copyInvite()}>{lang === 'zh' ? '复制' : 'Copy'}</Button>
                  </div>
                  <div className="space-y-1">
                    {data.team.members.map((member) => (
                      <div key={member.userId} className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="text-primary">{member.displayName} <span className="text-muted">· {member.role}</span></span>
                        <span className="mono text-secondary">{member.xpToday} XP · Lv {member.level}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-[12px] leading-5 text-secondary">{lang === 'zh' ? '创建一个小队，或加入朋友的邀请码。一个账户只能在一个小队。' : 'Create a village or join with an invite code. One account, one village.'}</div>
                  <Field label={lang === 'zh' ? '小队名' : 'Village name'} htmlFor="village-name">
                    <Input id="village-name" value={teamName} onChange={(event) => setTeamName(event.target.value)} placeholder={lang === 'zh' ? '例如：大阪人家工作室' : 'e.g. Osaka Studio Village'} />
                  </Field>
                  <Button variant="secondary" size="sm" loading={teamBusy} disabled={!teamName.trim()} onClick={() => void createTeam()}>{lang === 'zh' ? '创建 Village' : 'Create village'}</Button>
                  <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.08em] text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
                  <Field label={lang === 'zh' ? '邀请码' : 'Invite code'} htmlFor="village-code">
                    <Input id="village-code" value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} placeholder="VIL-XXXXX" />
                  </Field>
                  <Button variant="secondary" size="sm" loading={teamBusy} disabled={!inviteCode.trim()} onClick={() => void joinTeam()}>{lang === 'zh' ? '加入 Village' : 'Join village'}</Button>
                </div>
              )}
            </Card>
          </section>

          <section className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
            <Card
              title={<span className="flex items-center gap-2"><Trophy size={16} aria-hidden="true" /> {lang === 'zh' ? 'XP 排行榜' : 'XP leaderboard'}</span>}
              meta={lang === 'zh' ? '只显示昵称、XP、等级和小队；不显示邮箱、资金或身份信息。' : 'Display name, XP, level and village only. No email, money or identity data.'}
              actions={
                <div className="inline-flex rounded-[8px] border border-line bg-surface-sunken p-0.5">
                  {(['daily', 'weekly'] as const).map((period) => (
                    <button key={period} type="button" aria-pressed={board === period} onClick={() => setBoard(period)} className={`min-h-8 rounded-[6px] px-2 text-[11px] ${board === period ? 'bg-surface text-primary' : 'text-secondary'}`}>
                      {period === 'daily' ? (lang === 'zh' ? '今日' : 'Today') : (lang === 'zh' ? '本周' : 'Week')}
                    </button>
                  ))}
                </div>
              }
            >
              {boardRows.length === 0 ? (
                <EmptyState title={lang === 'zh' ? '还没有人上榜' : 'No one on the board yet'} body={lang === 'zh' ? '完成今天的签到和挑战，成为第一个。' : 'Check in and finish a challenge to be first.'} />
              ) : (
                <div className="space-y-1">
                  {boardRows.slice(0, 8).map((row, index) => (
                    <div key={row.userId} className="flex items-center gap-2 rounded-[6px] px-1.5 py-1.5 text-[12px]">
                      <span className={`mono w-5 text-[11px] ${index < 3 ? 'text-accent-text' : 'text-muted'}`}>{index + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-primary">{row.displayName}{row.teamName ? <span className="text-muted"> · {row.teamName}</span> : null}</span>
                      <span className="mono text-secondary">{row.xp} XP</span>
                      <span className="hidden text-[11px] text-muted sm:inline">Lv {row.level}</span>
                    </div>
                  ))}
                  <div className="mt-2 border-t border-line-subtle pt-2 text-[11px] text-muted">{lang === 'zh' ? '你的排名' : 'Your rank'}: <span className="mono text-primary">{myRank ? `#${myRank}` : '—'}</span></div>
                </div>
              )}
            </Card>

            <Card
              title={lang === 'zh' ? '这不是签到挖矿' : 'This is not check-in mining'}
              meta={lang === 'zh' ? 'AEN 的规则：游戏层不能控制经济层。' : 'AEN rule: the game layer never controls the economy.'}
            >
              <div className="space-y-3 text-[12px] leading-5 text-secondary">
                <InlineNotice tone="info" title={lang === 'zh' ? 'XP ≠ 钱' : 'XP ≠ money'}>
                  {lang === 'zh' ? '每日签到、挑战和订单完成会加 XP；XP 不能购买、转账或兑换 USDC。' : 'Check-ins, challenges and completed work add XP. XP cannot be bought, transferred or redeemed for USDC.'}
                </InlineNotice>
                <p>{lang === 'zh' ? '收入只来自买家已托管、验收并结算的订单。排行榜和等级不会改变你的钱包余额。' : 'Earnings come only from funded, verified and settled buyer orders. Levels and leaderboards never change your wallet balance.'}</p>
                <p>{lang === 'zh' ? '邀请朋友只获得社交成就；没有邀请现金奖励，也没有用充值维持的奖励池。' : 'Inviting friends earns social proof only. No invite cash rewards and no top-up-funded reward pool.'}</p>
              </div>
            </Card>
          </section>
        </>
      ) : null}
    </div>
  )
}
