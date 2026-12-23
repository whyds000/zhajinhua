import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { newTable } from './table.js'

export function database(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec(
    'CREATE TABLE IF NOT EXISTS guests(token TEXT PRIMARY KEY, id TEXT UNIQUE);' +
      'CREATE TABLE IF NOT EXISTS snapshot(slot INTEGER PRIMARY KEY, version INTEGER, body TEXT);' +
      'CREATE TABLE IF NOT EXISTS operations(player TEXT, op TEXT, PRIMARY KEY(player, op));' +
      'CREATE TABLE IF NOT EXISTS archives(id INTEGER PRIMARY KEY, reason TEXT, at INTEGER, body TEXT);',
  )
  const read = db.prepare('SELECT body FROM snapshot WHERE slot = 1')
  const write = db.prepare(
    'INSERT INTO snapshot VALUES (1, ?, ?) ON CONFLICT(slot) DO UPDATE SET version=excluded.version, body=excluded.body WHERE snapshot.version = ?',
  )
  const seen = db.prepare('SELECT 1 FROM operations WHERE player=? AND op=?')
  const guest = db.prepare('SELECT id FROM guests WHERE token=?')
  return {
    load: () => JSON.parse(read.get()?.body ?? 'null') ?? newTable(),
    identify: (token) => guest.get(token ?? '')?.id,
    register() {
      const token = randomBytes(32).toString('hex')
      db.prepare('INSERT INTO guests VALUES (?, ?)').run(token, randomUUID())
      return token
    },
    seen: (id, op) => !!seen.get(id, op),
    save(s, id, op, archive) {
      db.exec('BEGIN IMMEDIATE')
      try {
        if (archive)
          db.prepare('INSERT INTO archives(reason,at,body) VALUES (?,?,?)').run(
            archive.reason,
            archive.at,
            JSON.stringify(archive),
          )
        if (op) db.prepare('INSERT INTO operations VALUES (?,?)').run(id, op)
        // Private reveals advance storage without exposing a gap in the public version.
        const revision = s.revision ?? s.version
        if (!write.run(revision, JSON.stringify(s), revision - 1).changes)
          throw Error('已有其他进程更新牌桌')
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    list: () => db.prepare('SELECT id, reason, at FROM archives ORDER BY id DESC').all(),
    archive: (id) => JSON.parse(db.prepare('SELECT body FROM archives WHERE id=?').get(id)?.body ?? 'null'),
    close: () => db.close(),
  }
}
