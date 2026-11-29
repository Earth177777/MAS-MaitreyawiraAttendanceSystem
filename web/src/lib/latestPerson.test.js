import { describe, expect, it } from 'vitest'
import { latestPerson } from './latestPerson.js'

const recent = [{ name: 'Newest', staffId: '2', photo: '123' }, { name: 'Older' }]

describe('whose photo shows beside the clock', () => {
  it('is the person who checked in last', () => {
    expect(latestPerson(recent, [])).toBe(recent[0])
  })

  it('is nobody before anyone has checked in', () => {
    expect(latestPerson([], [])).toBeNull()
  })

  // A tap saved on the computer is newer than the server's list, and its owner is not known yet.
  it('is nobody while a newer check-in is still waiting to be sent, so an earlier person is not shown as the latest', () => {
    expect(latestPerson(recent, [{ id: 'x' }])).toBeNull()
  })
})
