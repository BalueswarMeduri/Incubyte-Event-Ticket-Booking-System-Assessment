import crypto from "crypto";

const RELEASE_LOCK_SCRIPT =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";

export async function acquireEventLock(redis, eventId, ttlSeconds = 10) {
  if (!redis) {
    return { acquired: true, token: null, lockKey: null };
  }

  const lockKey = `lock:event:${eventId}`;
  const token = crypto.randomUUID();

  try {
    const result = await redis.set(lockKey, token, { nx: true, ex: ttlSeconds });
    if (result !== "OK") {
      return { acquired: false, token: null, lockKey };
    }
    return { acquired: true, token, lockKey };
  } catch {
    // If Redis is unreachable, allow PostgreSQL transactional locking to guarantee correctness.
    return { acquired: true, token: null, lockKey };
  }
}

export async function releaseEventLock(redis, lockKey, token) {
  if (!redis || !lockKey || !token) {
    return;
  }

  try {
    await redis.eval(RELEASE_LOCK_SCRIPT, [lockKey], [token]);
  } catch {
    // Ignore release errors; the lock TTL guarantees eventual expiration.
  }
}
