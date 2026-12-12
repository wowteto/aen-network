'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, Copy, Target, Users, Trophy } from 'lucide-react'
import { api, useApi } from '@/lib/api'
import { useAuth, useI18n, useToast } from '@/components/providers'
import { Button, Card, EmptyState, Field, Input, PageHeader, Skeleton, StatusChip } from '@/components/ui/primitives'
import { AuthGate } from '@/components/AppStates'

interface VillageData {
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
}

const GOAL_XP = 500

export default function VillageAppPage() {
  const { lang } = useI18n()
  const { user } = useAuth()
  const { toast } = useToast()
  const daily = useApi<VillageData>(user ? '/daily' : null)
  const [name, setName] = useState('')
  const [invite, setInvite] = useState('')
  const [busy, setBusy] = useState(false)

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={lang === 'zh' ? 'AEN VILLAGE · 小队' : 'AEN VILLAGE'}
          title={lang === 'zh' ? '一个人开始，一群人形成网络。' : 'One person starts. A village makes a network.'}
          body={lang === 'zh' ? '创建或加入小队，邀请朋友，一起完成每日挑战，把团队 XP 推到目标。' : 'Create or join a village, invite people, finish daily challenges and push team XP to a goal.'}
        />
        <AuthGate next="/village" title={lang === 'zh' ? '一键开始你的小队' : 'Start your village'} body={lang === 'zh' ? '测试网不需要邮箱。一个账户只能在一个小队。' : 'No email needed. One account belongs to one village.'} />
      </div>
    )
  }

  const team = daily.data?.team
  const board = daily.data?.leaderboard.daily ?? []
  const progress = team ? Math.min(100, Math.round((team.xpToday / GOAL_XP) * 100)) : 0

  async function create() {
    if (!name.trim()) return
    setBusy(true)
    const result = await api('/daily/team', { method: 'POST', body: { name: name.trim() } })
    setBusy(false)
    if (result.error) {
      toast(result.error.message, 'error')
      return
    }
    setName('')
    toast(lang === 'zh' ? '小队已创建。把邀请码发给朋友。' : 'Village created. Share the invite code.', 'success')
    void daily.refetch()
  }

  async function join() {
    if (!invite.trim()) return
    setBusy(true)
    const result = await api('/daily/team/join', { method: 'POST', body: { inviteCode: invite.trim() } })
    setBusy(false)
    if (result.error) {
      toast(result.error.message, 'error')
      return
    }
    setInvite('')
    toast(lang === 'zh' ? '已加入小队。' : 'Joined the village.', 'success')
    void daily.refetch()
  }

  async function copy() {
    if (!team) return
    try {
      await navigator.clipboard.writeText(team.inviteCode)
      toast(lang === 'zh' ? '邀请码已复制' : 'Invite code copied', 'success')
    } catch {
      toast(lang === 'zh' ? '复制失败，请手动选择' : 'Copy failed; select it manually', 'error')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={lang === 'zh' ? 'AEN VILLAGE · 小队' : 'AEN VILLAGE'}
        title={lang === 'zh' ? '一起把今天的 XP 推过目标线。' : "Push today's XP past the line, together."}
        body={lang === 'zh' ? '小队只合计游戏 XP，不按 XP 分钱。真实收入仍按每笔订单合同结算。' : 'Villages add up game XP; they never split money by XP. Real earnings settle per order contract.'}
        actions={<Link href="/daily" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[14px] text-primary">{lang === 'zh' ? '去做每日挑战' : 'Do daily challenges'} <ArrowRight size={14} className="ml-1" /></Link>}
      />

      {daily.loading ? <Skeleton lines={5} /> : null}
      {daily.error ? <div className="rounded-[10px] border border-danger bg-danger-surface px-3 py-2 text-[12px] text-danger">{daily.error.message}</div> : null}

      {team ? (
        <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
          <Card
            title={<span className="flex items-center gap-2"><Users size={16} aria-hidden="true" /> {team.name}</span>}
            meta={team.description ?? (lang === 'zh' ? '一个小队，多个工作室。' : 'One village, many studios.')}
            actions={<StatusChip tone={team.members.length >= 3 ? 'positive' : 'warn'} label={`${team.members.length} ${lang === 'zh' ? '成员' : 'members'}`} />}
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-[12px] text-muted">{lang === 'zh' ? '今日团队 XP' : "Today's team XP"}</div>
                <div className="mono text-[32px] leading-9 text-primary">{team.xpToday}</div>
              </div>
              <div className="text-[12px] text-muted">{lang === 'zh' ? '本周' : 'Week'} <span className="mono text-primary">{team.xpWeek}</span></div>
            </div>
            <div className="mt-3" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={lang === 'zh' ? '团队今日目标' : 'Team daily goal'}>
              <div className="h-2 overflow-hidden rounded-full bg-surface-sunken"><div className="h-full rounded-full bg-accent" style={{ width: `${progress}%` }} /></div>
              <div className="mt-1 flex justify-between text-[11px] text-muted"><span>{lang === 'zh' ? '今日目标' : 'Daily goal'} {GOAL_XP} XP</span><span>{progress}%</span></div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-[8px] border border-line bg-surface-sunken px-3 py-2">
              <span className="text-[11px] text-muted">{lang === 'zh' ? '邀请码' : 'Invite'}</span>
              <code className="mono text-[13px] text-primary">{team.inviteCode}</code>
              <Button size="sm" variant="quiet" onClick={() => void copy()} icon={Copy}>{lang === 'zh' ? '复制' : 'Copy'}</Button>
            </div>
            <div className="mt-4 space-y-2">
              {team.members.map((member) => (
                <div key={member.userId} className="flex items-center justify-between gap-2 border-b border-line-subtle pb-1 text-[12px] last:border-0 last:pb-0">
                  <span className="text-primary">{member.displayName} <span className="text-muted">· {member.role}</span></span>
                  <span className="mono text-secondary">{member.xpToday} XP · Lv {member.level}</span>
                </div>
              ))}
            </div>
          </Card>

          <div className="space-y-4">
            <Card title={<span className="flex items-center gap-2"><Target size={16} aria-hidden="true" /> {lang === 'zh' ? '今日团队目标' : 'Daily team goal'}</span>} meta={lang === 'zh' ? '团队 XP 达到 500 即完成今日目标；不产生奖金或代币。' : 'Reach 500 team XP to complete the day. No cash or token reward.'}>
              <div className="mono text-[30px] text-primary">{team.xpToday} <span className="text-[13px] text-muted">/ {GOAL_XP} XP</span></div>
              <div className="mt-2 text-[13px] leading-6 text-secondary">
                {progress >= 100
                  ? (lang === 'zh' ? '今日目标已完成。明天 UTC 00:00 重新开始。' : 'Today’s goal is complete. It resets at 00:00 UTC.')
                  : (lang === 'zh' ? `还差 ${Math.max(0, GOAL_XP - team.xpToday)} XP。每个成员完成签到、学习和审核即可推进。` : `${Math.max(0, GOAL_XP - team.xpToday)} XP to go. Each member can check in, learn and review.`)}
              </div>
            </Card>
            <Card title={lang === 'zh' ? '小队规则' : 'Village rules'} meta={lang === 'zh' ? '一个账户只能在一个小队；邀请码由队长分享。' : 'One account, one village. The owner shares the invite code.'}>
              <div className="space-y-2 text-[12px] leading-5 text-secondary">
                <div>{lang === 'zh' ? 'XP 只用于团队进度与排名，不能兑换钱。' : 'XP is only team progress and rank. It cannot become money.'}</div>
                <div>{lang === 'zh' ? '收入按订单合同结算，不按团队 XP 平分。' : 'Earnings settle per order contract, never split by team XP.'}</div>
                <div>{lang === 'zh' ? '邀请朋友没有现金奖励。' : 'Inviting friends has no cash reward.'}</div>
              </div>
            </Card>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={lang === 'zh' ? '创建一个小队' : 'Create a village'} meta={lang === 'zh' ? '起一个名字，拿到邀请码，把朋友拉进来。' : 'Name it, get an invite code, bring people in.'}>
            <Field label={lang === 'zh' ? '小队名' : 'Village name'} htmlFor="village-app-name">
              <Input id="village-app-name" value={name} onChange={(event) => setName(event.target.value)} placeholder={lang === 'zh' ? '例如：大阪人家工作室' : 'e.g. Osaka Studio Village'} maxLength={40} />
            </Field>
            <Button variant="primary" size="md" className="mt-3" loading={busy} disabled={!name.trim()} onClick={() => void create()}>{lang === 'zh' ? '创建并获取邀请码' : 'Create & get invite code'}</Button>
          </Card>
          <Card title={lang === 'zh' ? '加入朋友的小队' : "Join a friend's village"} meta={lang === 'zh' ? '输入邀请码；一个账户只能在一个小队。' : 'Enter the invite code. One account belongs to one village.'}>
            <Field label={lang === 'zh' ? '邀请码' : 'Invite code'} htmlFor="village-app-code">
              <Input id="village-app-code" value={invite} onChange={(event) => setInvite(event.target.value)} placeholder="VIL-XXXXXXXX" maxLength={40} />
            </Field>
            <Button variant="secondary" size="md" className="mt-3" loading={busy} disabled={!invite.trim()} onClick={() => void join()}>{lang === 'zh' ? '加入小队' : 'Join village'}</Button>
          </Card>
        </div>
      )}

      <Card
        title={<span className="flex items-center gap-2"><Trophy size={16} aria-hidden="true" /> {lang === 'zh' ? '今日 XP 排行榜' : "Today's XP leaderboard"}</span>}
        meta={lang === 'zh' ? '只显示昵称、XP、等级和小队。' : 'Display name, XP, level and village only.'}
      >
        {board.length === 0 ? (
          <EmptyState title={lang === 'zh' ? '还没有人上榜' : 'No one on the board yet'} body={lang === 'zh' ? '完成今天的签到和挑战，成为第一个。' : 'Check in and finish a challenge to be first.'} />
        ) : (
          <div className="space-y-1">
            {board.slice(0, 10).map((row, index) => (
              <div key={row.userId} className="flex items-center gap-2 rounded-[6px] px-2 py-1.5 text-[12px]">
                <span className={`mono w-5 text-[11px] ${index < 3 ? 'text-accent-text' : 'text-muted'}`}>{index + 1}</span>
                <span className="min-w-0 flex-1 truncate text-primary">{row.displayName}{row.teamName ? <span className="text-muted"> · {row.teamName}</span> : null}</span>
                <span className="mono text-secondary">{row.xp} XP</span>
                <span className="text-[11px] text-muted">Lv {row.level}</span>
              </div>
            ))}
            <div className="mt-2 border-t border-line-subtle pt-2 text-[11px] text-muted">{lang === 'zh' ? '你的排名' : 'Your rank'}: <span className="mono text-primary">{daily.data?.leaderboard.myRankDaily ? `#${daily.data.leaderboard.myRankDaily}` : '—'}</span></div>
          </div>
        )}
      </Card>
    </div>
  )
}
