import { describe, it, expect } from 'vitest'
import { generateInviteCode, INVITE_ALPHABET } from './generate'

describe('generateInviteCode', () => {
  it('returns a 6-character string', () => {
    expect(generateInviteCode()).toHaveLength(6)
  })

  it('uses only characters from the safe alphabet', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateInviteCode()
      for (const ch of code) {
        expect(INVITE_ALPHABET).toContain(ch)
      }
    }
  })

  it('never contains 0, o, 1, or l', () => {
    for (let i = 0; i < 500; i++) {
      const code = generateInviteCode()
      expect(code).not.toMatch(/[0ol1OI]/)
    }
  })

  it('produces different codes on repeated calls (probabilistic)', () => {
    const codes = new Set(Array.from({ length: 50 }, () => generateInviteCode()))
    expect(codes.size).toBeGreaterThan(40)
  })
})
