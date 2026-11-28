import { describe, expect, test } from 'vitest'
import { createOutbox } from './outbox.js'

// A small stand-in for the browser's localStorage.
function memory() {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) }
}
const event = (id) => ({ id, method: 'card', cardNumber: '1000001' })
const down = () => Promise.reject(Object.assign(new Error('offline'), { permanent: false }))
const ids = (list) => list.map((e) => e.id)

describe('outbox', () => {
  test('keeps an event until the server confirms it', async () => {
    let online = false
    const outbox = createOutbox({ storage: memory(), send: async () => (online ? { outcome: 'recorded' } : down()) })
    outbox.add(event('a'))
    await outbox.flush()
    expect(ids(outbox.pending())).toEqual(['a'])
    online = true
    await outbox.flush()
    expect(outbox.pending()).toEqual([])
  })

  test('sends the oldest first and stops at the first failure', async () => {
    const tried = []
    const outbox = createOutbox({ storage: memory(), send: async (e) => { tried.push(e.id); return down() } })
    outbox.add(event('a'))
    outbox.add(event('b'))
    await outbox.flush()
    expect(tried).toEqual(['a'])
    expect(ids(outbox.pending())).toEqual(['a', 'b'])
  })

  test('does not lose an event added while sending', async () => {
    const sent = []
    let outbox
    outbox = createOutbox({ storage: memory(), send: async (e) => { sent.push(e.id); if (e.id === 'a') outbox.add(event('b')); return {} } })
    outbox.add(event('a'))
    await outbox.flush()
    expect(sent).toEqual(['a', 'b'])
    expect(outbox.pending()).toEqual([])
  })

  test('two flushes at the same moment send each event once', async () => {
    const sent = []
    const outbox = createOutbox({ storage: memory(), send: async (e) => { sent.push(e.id); await new Promise((r) => setTimeout(r, 5)); return {} } })
    outbox.add(event('a'))
    await Promise.all([outbox.flush(), outbox.flush()])
    expect(sent).toEqual(['a'])
  })

  test('sets a permanently refused event aside without blocking later ones', async () => {
    const outbox = createOutbox({
      storage: memory(),
      send: async (e) => { if (e.id === 'bad') throw Object.assign(new Error('refused'), { permanent: true }); return {} },
    })
    outbox.add(event('bad'))
    outbox.add(event('good'))
    await outbox.flush()
    expect(outbox.pending()).toEqual([])
    expect(ids(outbox.rejected())).toEqual(['bad'])
  })

  test('still has pending events after a restart', () => {
    const storage = memory()
    createOutbox({ storage, send: down }).add(event('a'))
    expect(ids(createOutbox({ storage, send: down }).pending())).toEqual(['a'])
  })

  test('fails loudly when the event cannot be saved', () => {
    const storage = { ...memory(), setItem: () => { throw new Error('disk full') } }
    expect(() => createOutbox({ storage, send: down }).add(event('a'))).toThrow('disk full')
  })

  test('keeps a copy of unreadable saved data instead of wiping it', () => {
    const storage = memory()
    storage.setItem('mas.outbox', '{not json')
    const outbox = createOutbox({ storage, send: down })
    expect(outbox.pending()).toEqual([])
    outbox.add(event('a'))
    expect(storage.getItem('mas.outbox.unreadable')).toBe('{not json')
  })
})
