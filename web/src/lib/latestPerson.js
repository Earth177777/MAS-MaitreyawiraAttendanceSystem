// Whose photo shows beside the clock: the person who checked in last. While a newer
// check-in is still waiting to be sent, nobody shows, because its owner is not known yet.
export function latestPerson(recent, pending) {
  return pending.length > 0 ? null : recent[0] ?? null
}
