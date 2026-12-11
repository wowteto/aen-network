import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import type { Db } from './db.ts'

export const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations', import.meta.url))

/** Applies numbered .sql migrations once, tracked in schema_migrations. */
export function migrate(db: Db, migrationsDir = MIGRATIONS_DIR): { applied: number[]; current: number } {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`)

  const files = readdirSync(migrationsDir)
    .filter((f) => /^\d+_.+\.sql$/.test(f))
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10))

  const applied = new Set(
    db.all<{ version: number }>('SELECT version FROM schema_migrations').map((r) => r.version),
  )
  const newlyApplied: number[] = []

  for (const file of files) {
    const version = parseInt(file.split('_')[0] ?? '0', 10)
    if (applied.has(version)) continue
    const sql = readFileSync(join(migrationsDir, file), 'utf8')
    db.tx(() => {
      db.exec(sql)
      db.run('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', version, new Date().toISOString())
    })
    newlyApplied.push(version)
  }

  const rows = db.all<{ version: number }>('SELECT version FROM schema_migrations ORDER BY version')
  return { applied: newlyApplied, current: rows.length ? (rows[rows.length - 1]!.version ?? 0) : 0 }
}
