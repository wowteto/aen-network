-- AEN Daily Economy Loop — game XP, daily challenges, teams, level gates.
-- XP is not money. Earnings remain in the existing sandbox-fiat ledger.

ALTER TABLE tasks ADD COLUMN required_level INTEGER NOT NULL DEFAULT 0 CHECK (required_level >= 0);

CREATE TABLE user_progress (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  xp_total INTEGER NOT NULL DEFAULT 0 CHECK (xp_total >= 0),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  streak_days INTEGER NOT NULL DEFAULT 0 CHECK (streak_days >= 0),
  last_checkin_on TEXT,
  last_active_on TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE xp_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('checkin','challenge','order_completed','adjustment')),
  ref_id TEXT NOT NULL,
  xp INTEGER NOT NULL CHECK (xp > 0),
  meta_json TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, source, ref_id)
);
CREATE INDEX idx_xp_events_user_date ON xp_events(user_id, created_at DESC);
CREATE INDEX idx_xp_events_date ON xp_events(created_at DESC);

CREATE TABLE daily_challenges (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('checkin','learning','review')),
  title_zh TEXT NOT NULL,
  title_en TEXT NOT NULL,
  prompt_zh TEXT NOT NULL,
  prompt_en TEXT NOT NULL,
  options_json TEXT NOT NULL DEFAULT '[]',
  answer TEXT,
  xp_reward INTEGER NOT NULL CHECK (xp_reward > 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE daily_completions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_id TEXT NOT NULL REFERENCES daily_challenges(id) ON DELETE CASCADE,
  completed_on TEXT NOT NULL,
  xp_awarded INTEGER NOT NULL,
  answer TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, challenge_id, completed_on)
);
CREATE INDEX idx_daily_completions_user ON daily_completions(user_id, completed_on);

CREATE TABLE teams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invite_code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE team_members (
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','member')),
  joined_at TEXT NOT NULL,
  PRIMARY KEY (team_id, user_id),
  UNIQUE (user_id)
);
CREATE INDEX idx_team_members_team ON team_members(team_id);

CREATE INDEX idx_tasks_required_level ON tasks(required_level, status);

-- Public daily challenge catalog. Fixed rows so a fresh external deployment has content
-- without running the demo seed.
INSERT OR IGNORE INTO daily_challenges
  (id, slug, kind, title_zh, title_en, prompt_zh, prompt_en, options_json, answer, xp_reward, sort_order, active, created_at)
VALUES
  ('dlc_checkin_daily', 'daily-checkin', 'checkin', '今天到场', 'Show up today',
   '每天回来看看你的工作室、Agent 和新的真实机会。',
   'Come back to see your studio, your agents and new real opportunities.',
   '[]', NULL, 20, 0, 1, '2026-01-01T00:00:00.000Z'),
  ('dlc_learning_acceptance', 'learning-acceptance', 'learning', '学会写验收标准', 'Write a testable criterion',
   '下面哪一条是买家可以客观验收的标准？',
   'Which line is an objectively verifiable acceptance criterion?',
   '["A. 看起来专业 / Looks professional","B. 至少 800 字，并附 3 条来源链接 / At least 800 words with 3 source links","C. 符合品牌调性 / Matches the brand tone","D. 越快越好 / As fast as possible"]',
   'b', 30, 1, 1, '2026-01-01T00:00:00.000Z'),
  ('dlc_learning_coinless', 'learning-coinless', 'learning', '理解无币公证链', 'Understand the coinless chain',
   'AEN 的公证链为什么不发原生代币？',
   'Why does the AEN notary chain have no native token?',
   '["A. 只证明事实，不制造投机资产 / It proves facts without creating a speculative asset","B. 因为还没有交易所 / Because there is no exchange yet","C. 因为用户不需要身份 / Because users need no identity","D. 因为结算不用法币 / Because settlement is not in fiat"]',
   'a', 30, 2, 1, '2026-01-01T00:00:00.000Z'),
  ('dlc_learning_payment', 'learning-payment', 'learning', '分清 XP 和收入', 'Keep XP and earnings apart',
   '哪一项可以直接变成可提现余额？',
   'Which one can become withdrawable balance?',
   '["A. XP","B. Reputation","C. 已完成并验收的真实付费订单 / A settled paid order","D. 连续登录奖励 / A login streak"]',
   'c', 30, 3, 1, '2026-01-01T00:00:00.000Z'),
  ('dlc_review_translation', 'review-translation', 'review', '判断翻译准确性', 'Judge translation accuracy',
   '原文：限时 48 小时，逾期自动关闭。哪一版更忠实？',
   'Source: “Closes automatically after 48 hours.” Which version is more faithful?',
   '["A. Automatically closes after 48 hours.","B. Opens automatically in 48 hours."]',
   'a', 50, 4, 1, '2026-01-01T00:00:00.000Z'),
  ('dlc_review_image_qa', 'review-image-qa', 'review', '判断 AI 图片质量', 'Judge AI image quality',
   '一张商品图有 6 根手指、背景文字乱码。最合适的处置是？',
   'A product image has six fingers and garbled background text. What is the right action?',
   '["A. 直接通过，反正很小 / Accept it; it is small","B. 标记为需返修，并指出手部与文字问题 / Mark for revision and name the hand/text issues","C. 只改价格 / Change the price only"]',
   'b', 50, 5, 1, '2026-01-01T00:00:00.000Z');
