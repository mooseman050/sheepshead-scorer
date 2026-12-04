// Group codes and invite links (SPEC 5.13).
//
// A group's ID is a random 12-character code, e.g. K7QM3XWP9TRB, shown as
// K7QM-3XWP-9TRB. The code IS the key to the group: anyone who knows it can
// open the group, so it has to be impossible to guess. 31 possible characters
// in 12 places = about 787 quadrillion codes.
//
// Characters that are easy to mix up (0/O, 1/I/L) are left out, so a code
// read out loud or typed from a text is hard to get wrong.
//
// The invite link puts the code after a # ("hash"):
//   https://mooseman050.github.io/sheepshead-scorer/#join=K7QM3XWP9TRB
// GitHub Pages only serves real files, and the part after # never reaches the
// server, so this always opens the app's own page.

export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const CODE_LENGTH = 12
const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`)

function cryptoBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n))
}

/** A new random group ID. Tests can pass their own source of random bytes. */
export function makeGroupId(randomBytes: (n: number) => Uint8Array = cryptoBytes): string {
  let id = ''
  while (id.length < CODE_LENGTH) {
    for (const b of randomBytes(CODE_LENGTH * 2)) {
      // 248 = 31 × 8. Skipping bytes 248–255 keeps every character equally likely.
      if (b < 248 && id.length < CODE_LENGTH) id += CODE_ALPHABET[b % CODE_ALPHABET.length]
    }
  }
  return id
}

export function isGroupId(text: string): boolean {
  return CODE_PATTERN.test(text)
}

/** "K7QM3XWP9TRB" → "K7QM-3XWP-9TRB" (easier to read and type). */
export function formatCode(id: string): string {
  return id.match(/.{1,4}/g)?.join('-') ?? id
}

/**
 * Finds the group ID in whatever was pasted or typed: the invite link (even
 * with other words around it, as texts often have), or the code with or
 * without dashes and spaces, in any letter case. Null if there's no valid code.
 */
export function parseInvite(text: string): string | null {
  const fromLink = text.match(/[#?&]join=([A-Za-z0-9-]+)/)
  const raw = fromLink ? fromLink[1] : text
  const cleaned = raw.toUpperCase().replace(/[\s-]/g, '')
  return isGroupId(cleaned) ? cleaned : null
}

/** The group ID from the address's "#join=…" part, or null. */
export function joinIdFromHash(hash: string): string | null {
  return hash.startsWith('#join=') ? parseInvite(hash) : null
}

/** The invite link for a group. `appAddress` is the app's own address, ending in "/". */
export function inviteLink(id: string, appAddress: string): string {
  return `${appAddress}#join=${id}`
}

export const BAD_CODE_MESSAGE =
  'That doesn’t look like an invite. Paste the whole link, or type the 12-character code (like K7QM-3XWP-9TRB).'
