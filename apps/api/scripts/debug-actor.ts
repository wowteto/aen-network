import { openDb } from '../src/db.ts'
import { USER_SELECT } from '../src/queries.ts'
import { actorOwnsParty } from '../src/auth.ts'

const db = openDb()
for (const handle of ['mei', 'aiko', 'devon', 'nora', 'kenji', 'lucia']) {
  const user = db.get<any>(`SELECT ${USER_SELECT} FROM users WHERE handle = ?`, handle)
  console.log(handle, user?.id, typeof user?.id)
  const actor = { type: 'user', via: 'session', userId: user.id, user }
  console.log('  owns', actorOwnsParty(db, actor as any, 'human', user.id))
}
db.close()
