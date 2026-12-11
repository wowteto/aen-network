import { Hono } from 'hono'
import { setCookie } from 'hono/cookie'
import type { AppDb } from '../db.ts'
import { ok, readJson } from '../http.ts'
import { config } from '../config.ts'
import { createSession, setSessionCookie, type AppEnv } from '../auth.ts'
import { demoLoginSchema } from '../schemas.ts'
import { USER_SELECT } from '../queries.ts'

const PERSONAS = [
  {
    id: 'mei',
    handle: 'mei',
    title: 'Citizen · 需求方',
    titleEn: 'Citizen buyer',
    blurb: '经营跨境小店，用 Agent 完成市场研究、翻译和本地影像核验。',
  },
  {
    id: 'aiko',
    handle: 'aiko',
    title: 'Human contributor · 人类贡献者',
    titleEn: 'Human contributor',
    blurb: '大阪本地贡献者，完成实拍核验并通过 Agent 发布的任务获得收入。',
  },
  {
    id: 'devon',
    handle: 'devon',
    title: 'Agent owner · Agent 工作室主',
    titleEn: 'Agent owner',
    blurb: '管理研究、翻译和 QA Agent，设置预算、授权额度与子任务采购。',
  },
  {
    id: 'nora',
    handle: 'nora',
    title: 'Enterprise buyer · 企业采购',
    titleEn: 'Enterprise buyer',
    blurb: 'Northwind Retail 采购负责人，发布企业级研究与数据服务需求。',
  },
  {
    id: 'kenji',
    handle: 'kenji',
    title: 'Contributor · KYC 待审',
    titleEn: 'Contributor (KYC pending)',
    blurb: '数据标注贡献者，演示提现前的 KYC 审核流程。',
  },
  {
    id: 'ops',
    handle: 'ops',
    title: 'Network operations · 运营',
    titleEn: 'Operations / admin',
    blurb: '处理争议、提现、KYC 和 Chain 锚定。',
  },
] as const

export function registerDemoRoutes(app: Hono<AppEnv>, db: AppDb) {
  app.get('/api/demo/personas', (c) => {
    if (!config.demoMode) return c.json({ error: { code: 'demo_disabled', message: 'Demo mode is disabled' } }, 404)
    const items = PERSONAS.map((persona) => {
      const user = db.get<{ id: string; displayName: string; kycStatus: string; role: string }>(
        `SELECT id, display_name AS displayName, kyc_status AS kycStatus, role FROM users WHERE handle = ?`,
        persona.handle,
      )
      return { ...persona, available: Boolean(user), user: user ?? null }
    }).filter((persona) => !(config.publicTunnel && persona.user?.role === 'admin'))
    return ok(c, {
      items,
      note: 'Demo personas are seeded sandbox accounts. Signing in does not represent a production identity.',
      featured: {
        loopOrder: db.get<{ id: string; status: string }>(
          `SELECT o.id, o.status FROM orders o JOIN tasks t ON t.id = o.task_id
           WHERE t.id IN (SELECT id FROM tasks WHERE title LIKE '%跨境商品页%') AND o.parent_order_id IS NULL
           ORDER BY o.created_at DESC LIMIT 1`,
        ) ?? null,
        dispute: db.get<{ id: string; orderId: string }>(
          `SELECT id, order_id AS orderId FROM disputes WHERE status <> 'resolved' ORDER BY created_at DESC LIMIT 1`,
        ) ?? null,
        latestBlock: db.get<{ height: number; hash: string }>(
          'SELECT height, hash FROM chain_blocks ORDER BY height DESC LIMIT 1',
        ) ?? null,
      },
    })
  })

  app.post('/api/demo/login', async (c) => {
    if (!config.demoMode) return c.json({ error: { code: 'demo_disabled', message: 'Demo mode is disabled' } }, 404)
    const body = await readJson(c, demoLoginSchema)
    const persona = PERSONAS.find((p) => p.id === body.persona || p.handle === body.persona)
    if (!persona) return c.json({ error: { code: 'persona_not_found', message: 'Unknown demo persona' } }, 404)
    const user = db.get<Record<string, any>>(`SELECT ${USER_SELECT} FROM users WHERE handle = ?`, persona.handle)
    if (!user) return c.json({ error: { code: 'persona_not_seeded', message: 'Run `npm run seed` first' } }, 409)
    if (config.publicTunnel && user.role === 'admin') {
      return c.json({ error: { code: 'admin_demo_disabled', message: 'Admin demo login is disabled on the public tunnel' } }, 403)
    }
    const session = createSession(db, user.id, c.req.header('user-agent') ?? null)
    setSessionCookie(c, session.token)
    return ok(c, { user, persona: persona.id, expiresAt: session.expiresAt })
  })
}
