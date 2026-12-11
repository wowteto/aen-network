import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export type Row = Record<string, unknown>

export interface RunResult {
  changes: number
  lastInsertRowid: number | bigint
}

/**
 * Thin, explicit SQL access layer over node:sqlite for local development and tests.
 * Production target is PostgreSQL; the canonical DDL lives in postgres/schema.sql.
 * Every query is parameterised; no string interpolation of user input.
 */
export class Db {
  readonly raw: DatabaseSync

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    this.raw = new DatabaseSync(path)
    this.raw.exec('PRAGMA foreign_keys = ON;')
    this.raw.exec('PRAGMA busy_timeout = 5000;')
    if (path !== ':memory:') this.raw.exec('PRAGMA journal_mode = WAL;')
  }

  get<T = Row>(sql: string, ...params: unknown[]): T | undefined {
    const stmt = this.raw.prepare(sql)
    return stmt.get(...(params as never[])) as T | undefined
  }

  all<T = Row>(sql: string, ...params: unknown[]): T[] {
    const stmt = this.raw.prepare(sql)
    return stmt.all(...(params as never[])) as T[]
  }

  run(sql: string, ...params: unknown[]): RunResult {
    const stmt = this.raw.prepare(sql)
    return stmt.run(...(params as never[])) as RunResult
  }

  exec(sql: string): void {
    this.raw.exec(sql)
  }

  tx<T>(fn: () => T): T {
    this.raw.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.raw.exec('COMMIT')
      return result
    } catch (error) {
      try {
        this.raw.exec('ROLLBACK')
      } catch {
        /* rollback best effort */
      }
      throw error
    }
  }

  close(): void {
    this.raw.close()
  }
}

export type DbLike = Pick<Db, 'get' | 'all' | 'run' | 'exec' | 'tx'>
