// Card check-ins made without a connection wait here until the server confirms them.
// Used by the desktop app only. Foundation limit: the list is saved unencrypted.
// The accepted design (P-05) replaces this storage with an encrypted SQLite store.
export function createOutbox({ storage, send, key = 'mas.outbox' }) {
  const rejectedKey = `${key}.rejected`
  let running = null

  const read = (name) => {
    const raw = storage.getItem(name)
    if (raw === null) return []
    try {
      const list = JSON.parse(raw)
      if (Array.isArray(list)) return list
    } catch {
      // handled below
    }
    // Keep unreadable data for recovery instead of overwriting it.
    storage.setItem(`${name}.unreadable`, raw)
    storage.removeItem(name)
    return []
  }
  const write = (name, list) => storage.setItem(name, JSON.stringify(list))
  // Re-read before removing: more events may have arrived while one was being sent.
  const remove = (id) => write(key, read(key).filter((e) => e.id !== id))

  async function drain() {
    for (let next = read(key)[0]; next; next = read(key)[0]) {
      try {
        await send(next)
      } catch (error) {
        if (!error.permanent) return // try again later, in the same order
        write(rejectedKey, [...read(rejectedKey), { ...next, problem: error.message }])
      }
      remove(next.id)
    }
  }

  return {
    // Throws if the event cannot be saved, so the screen never claims it was.
    add(event) {
      write(key, [...read(key), event])
    },
    flush() {
      running ??= drain().finally(() => {
        running = null
      })
      return running
    },
    pending: () => read(key),
    rejected: () => read(rejectedKey),
  }
}
