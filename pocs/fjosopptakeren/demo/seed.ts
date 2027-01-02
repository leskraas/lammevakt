import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { transact } from '../src/db.server.ts'
import { picture } from './picture.ts'

// The day before the demo, in the receiver's folder and, for `pnpm demo stille`, in the app's database, before either starts. All of it is made up: the
// last day has drawn pictures, and the eight nights of the silent test have none.
const folder = process.argv[2], isQuiet = process.argv[3] === 'stille', HOUR = 3_600_000, MINUTE = 60_000
const now = Date.now(), text = (at: number) => new Date(at).toISOString(), id = (i: number) => i.toString(16).padStart(32, '0')
const morning = Math.floor(now / (24 * HOUR)) * 24 * HOUR + 2 * HOUR // 03:00 or 04:00 in Norway, today
const days = now - morning > 2 * HOUR ? 0 : 1
const night = (back: number, hours: number) => morning - (back + days) * 24 * HOUR + hours * HOUR

/* The last day: a picture every ten minutes, and every 15 seconds around the lamb of the night. It is there until the morning. Nothing came for a while. */
const BORN = night(0, 14 / 60), BEFORE = 200_000
mkdirSync(join(folder, 'data', 'pictures', 'cam-1'), { recursive: true, mode: 0o700 })
const store = new DatabaseSync(join(folder, 'data', 'pictures.db'))
store.exec(`create table pictures (number integer primary key autoincrement, camera text not null, id text not null unique, received_at text not null, camera_file_name text not null); begin`)
const keep = store.prepare(`insert into pictures (camera, id, received_at, camera_file_name) values ('cam-1', ?, ?, 'snap.jpg')`)
const times = new Set<number>([BORN, BORN - MINUTE])
for (let at = now - 26 * HOUR; at < now - 10_000; at += 5 * MINUTE) if (Math.abs(at - night(0, -2)) > 19 * MINUTE) times.add(at)
for (let at = BORN - 12 * MINUTE; at < BORN + 12 * MINUTE; at += 15_000) times.add(at)
/** The id of the picture of a moment. */
const shot = new Map<number, string>()
for (const [i, at] of [...times].sort((a, b) => a - b).entries()) {
  const own = id(BEFORE + i)
  shot.set(at, own)
  writeFileSync(join(folder, 'data', 'pictures', 'cam-1', `${own}.jpg`), picture(isQuiet && at >= BORN && at < night(0, 4) ? 1 : 0))
  keep.run(own, text(at))
}
store.exec('commit')
store.close()
if (!isQuiet) process.exit()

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
const saw = (i: number, at: number) => [`insert into sighting (key, camera, from_at, at, picture_before, picture, lambs, told, made_at) values ($1, 'cam-1', $2, $3, $4, $5, 1, false, $3)`, [key(i), text(at - MINUTE), text(at), shot.get(at - MINUTE) ?? id(i), shot.get(at) ?? id(i)]] as [string, unknown[]]
await transact([
  ...LAMBS.map((at) => [`insert into mark (camera, kind, at, made_at) values ('cam-1', 'lamb', $1, $1)`, [text(at + 4 * MINUTE)]] as [string, unknown[]]),
  ...LAMBS.slice(0, 9).map((at, i) => saw(i + 1, at)),
  ...[2, 4, 7].map((back, i) => saw(20 + i, night(back + 1, -3))), // wrong
  [`update sighting set answer = false where key >= $1`, [key(20)]], // somebody has said so
  saw(30, BORN), // the last night's note, which nobody has answered
])
process.exit()
