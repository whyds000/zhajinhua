import { test } from 'node:test'
import assert from 'node:assert/strict'
import { microphone, holdKeys } from '../src/voice.js'

test('T 键在文本输入、组合键、输入法与重复按下时不启用麦克风', () => {
  assert.ok(holdKeys({ code: 'KeyT' }))
  for (const event of [
    { repeat: true },
    { ctrlKey: true },
    { altKey: true },
    { metaKey: true },
    { isComposing: true },
    { target: { isContentEditable: true } },
    { target: { closest: () => true } },
  ]) {
    assert.equal(holdKeys({ ...event, key: 'T' }), false)
  }
})

test('授权未完成即松开不会误开麦，再次按下可正常使用，拒绝权限后可重试', async () => {
  let grant,
    published,
    failed = 0
  const mic = microphone(
    () =>
      new Promise((resolve, reject) => {
        grant = { resolve, reject }
      }),
    (track) => {
      published = track
    },
    () => failed++,
  )
  const track = {
    enabled: true,
    stop() {
      this.stopped = true
    },
  }
  const stream = (t) => ({ getAudioTracks: () => [t], getTracks: () => [t] })
  const pending = mic.start()
  mic.stop()
  grant.resolve(stream(track))
  await pending
  assert.equal(track.stopped, true)
  assert.equal(published, null)
  const denied = mic.start()
  grant.reject(Error('denied'))
  await denied
  assert.equal(failed, 1)
  assert.ok(!mic.active())
  const retry = mic.start()
  const next = { ...track, stopped: false }
  grant.resolve(stream(next))
  await retry
  assert.equal(published, next)
  mic.stop()
  assert.ok(next.stopped && !next.enabled && !published)
})
