// The way from the check-in screen to the admin panel: tap the logo several times quickly.
// This only keeps the door out of sight. The admin sign-in is what protects it.
export function createTapGate({ onOpen, now = Date.now, taps = 8, maxGapMs = 2000 }) {
  let count = 0
  let last = -Infinity
  return {
    tap() {
      const time = now()
      count = time - last > maxGapMs ? 1 : count + 1
      last = time
      if (count < taps) return
      count = 0
      onOpen()
    },
  }
}
