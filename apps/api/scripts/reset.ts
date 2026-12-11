import { existsSync, rmSync } from 'node:fs'
import { config } from '../src/config.ts'

for (const suffix of ['', '-wal', '-shm']) {
  const file = `${config.dbPath}${suffix}`
  if (existsSync(file)) {
    rmSync(file, { force: true })
    console.log(`[db:reset] removed ${file}`)
  }
}
console.log('[db:reset] done. Run `npm run seed` to rebuild the sandbox economy.')
