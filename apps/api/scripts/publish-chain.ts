import { openDb } from '../src/db.ts'
import { config } from '../src/config.ts'
import { publishAllEventsFromDb, chainGet } from '../src/chain-client.ts'

const db = openDb()
const result = await publishAllEventsFromDb(db)
console.log(`[chain:publish] submitted ${result.published} events; ${result.failed} failed`)
for (let attempt = 0; attempt < 20; attempt += 1) {
  await new Promise((resolve) => setTimeout(resolve, 1200))
  const stats = await chainGet<{ height: number; anchoredEvents: number; pendingEvents: number }>('/rpc/stats')
  if (!stats) {
    console.error('[chain:publish] chain unreachable. Start it with `npm run dev:chain`.')
    process.exitCode = 1
    break
  }
  console.log(`[chain:publish] height=${stats.height} anchoredEvents=${stats.anchoredEvents} pending=${stats.pendingEvents}`)
  if (stats.pendingEvents === 0 && stats.anchoredEvents >= result.published) break
}
console.log(`[chain:publish] chain=${config.chainRpcUrls[0]}`)
db.close()
