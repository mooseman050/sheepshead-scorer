// Turning database errors into plain English.

/** A database error in plain English. */
export function explainError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? ''
  const message = error instanceof Error ? error.message : String(error)
  if (code === 'permission-denied' || code === 'auth/admin-restricted-operation') {
    return 'The group database refused this phone. Check that the security rules are published and Anonymous sign-in is turned on (see FIREBASE.md).'
  }
  if (code === 'unavailable' || code === 'auth/network-request-failed' || /offline/i.test(message)) {
    return 'Can’t reach the internet. Joining or creating a group needs a connection; scoring works offline once you’re in.'
  }
  return `Something went wrong talking to the group database (${code || message}).`
}
