export const INVITE_ALPHABET =
  'abcdefghijkmnpqrstuvwxyz23456789' as const

export function generateInviteCode(length = 6): string {
  const chars: string[] = []
  const alphabet = INVITE_ALPHABET
  const alphabetLength = alphabet.length
  const buffer = new Uint32Array(length)
  crypto.getRandomValues(buffer)
  for (let i = 0; i < length; i++) {
    chars.push(alphabet[buffer[i] % alphabetLength])
  }
  return chars.join('')
}
