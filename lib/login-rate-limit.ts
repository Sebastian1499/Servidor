const WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 5
const MAX_ENTRIES = 10000
const attempts = new Map<string, { count: number; expiresAt: number }>()

export function reserveLoginAttempt(email: string, now = Date.now(), limit = MAX_ATTEMPTS): boolean {
  for (const [key, entry] of attempts) {
    if (entry.expiresAt <= now) attempts.delete(key)
  }
  const entry = attempts.get(email)
  if (entry) {
    if (entry.count >= limit) return false
    entry.count++
    return true
  }
  if (attempts.size >= MAX_ENTRIES) return false
  attempts.set(email, { count: 1, expiresAt: now + WINDOW_MS })
  return true
}

export function clearLoginAttempts(email: string) {
  attempts.delete(email)
}
