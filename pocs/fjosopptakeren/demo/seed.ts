import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { transact } from '../src/db.server.ts'

// For `pnpm demo stille`: eight nights where somebody looked for lambs, in the receiver's folder and in the app's database, before either starts.
// All of it is made up, and no picture stands behind it.
const folder = process.argv[2], HOUR = 3_600_000, MINUTE = 60_000
const now = Date.now(), text = (at: number) => new Date(at).toISOString(), id = (i: number) => i.toString(16).padStart(32, '0')
const morning = Math.floor(now / (24 * HOUR)) * 24 * HOUR + 2 * HOUR // 03:00 or 04:00 in Norway, today
const days = now - morning > 2 * HOUR ? 0 : 1
const night = (back: number, hours: number) => morning - (back + days) * 24 * HOUR + hours * HOUR

mkdirSync(join(folder, 'data'), { recursive: true })
const looks = new DatabaseSync(join(folder, 'data', 'looks.db'))
looks.exec(`create table looks (number integer primary key autoincrement, camera text not null, picture text not null, picture_at text not null, asked_at text not null, answered_at text, lambs integer, posture text, price real not null, why text); begin`)
const add = looks.prepare(`insert into looks (camera, picture, picture_at, asked_at, answered_at, lambs, posture, price) values ('cam-1', ?, ?, ?, ?, 0, 'upright', 0)`)
for (let at = night(8, -8), i = 1; at < now; at += 5 * MINUTE, i++) {
  if (at > night(3, 8) && at < night(3, 11)) continue // nobody could look
  add.run(id(i), text(at), text(at), text(at))
}
looks.exec('commit')
looks.close()

process.env.DATABASE_URL = `memory:${folder}/app`
const LAMBS = [0, 1, 1, 2, 3, 4, 4, 5, 6, 7].map((back, i) => night(back + 1, i % 3)) // ten, and the last one was not seen
const key = (i: number) => `00000000-0000-4000-8000-${i.toString().padStart(12, '0')}`
const saw = (i: number, at: number) => [`insert into sighting (key, camera, from_at, at, picture_before, picture, lambs, told, made_at) values ($1, 'cam-1', $2, $3, $4, $5, 1, false, $3)`, [key(i), text(at - MINUTE), text(at), id(i), id(i)]] as [string, unknown[]]
await transact([
  ...LAMBS.map((at) => [`insert into mark (camera, kind, at, made_at) values ('cam-1', 'lamb', $1, $1)`, [text(at + 4 * MINUTE)]] as [string, unknown[]]),
  ...LAMBS.slice(0, 9).map((at, i) => saw(i + 1, at)),
  ...[2, 4, 7].map((back, i) => saw(20 + i, night(back + 1, -3))), // wrong
  saw(30, night(0, 0.23)), // the last night's note, which nobody has answered
])
process.exit()
