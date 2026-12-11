import { migrate, Db } from '@aen/database'
import { config } from './config.ts'

export type AppDb = Db

export function openDb(path: string = config.dbPath): AppDb {
  const db = new Db(path)
  const result = migrate(db)
  if (result.applied.length > 0) {
    // eslint-disable-next-line no-console
    console.log(`[db] applied migrations: ${result.applied.join(', ')} (schema v${result.current})`)
  }
  return db
}

export const now = (): string => new Date().toISOString()

export function toJson(value: unknown): string {
  return JSON.stringify(value)
}

export function parseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined || value === '') return fallback
  if (typeof value === 'object') return value as T
  try {
    return JSON.parse(String(value)) as T
  } catch {
    return fallback
  }
}

export function bool(value: unknown): boolean {
  return value === 1 || value === true || value === '1'
}

export function count(db: AppDb, sql: string, ...params: unknown[]): number {
  const row = db.get<{ n: number }>(sql, ...params)
  return row?.n ?? 0
}

export function chunkAll<T>(db: AppDb, sql: string, params: unknown[] = []): T[] {
  return db.all<T>(sql, ...params)
}
