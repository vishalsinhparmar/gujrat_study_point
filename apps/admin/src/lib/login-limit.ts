const windowMs = 15 * 60_000;
const attempts = new Map<string, {expiresAt: number; count: number}>();
let active = 0;

export function beginLogin(email: string) {
  if (active >= 4) return;
  const now = Date.now();
  const attempt = attempts.get(email);
  if (attempt && attempt.expiresAt > now && attempt.count >= 8) return;
  if (attempts.size >= 1024) {
    for (const [key, entry] of attempts) if (entry.expiresAt <= now) attempts.delete(key);
    if (attempts.size >= 1024 && !attempts.has(email)) return;
  }

  if (!attempt || attempt.expiresAt <= now) {
    attempts.set(email, {expiresAt: now + windowMs, count: 1});
  } else {
    attempt.count++;
  }
  active++;
  return (success: boolean) => {
    active--;
    if (success) attempts.delete(email);
  };
}
