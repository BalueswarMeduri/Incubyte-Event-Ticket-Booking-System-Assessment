import { withTransaction } from "../utils/transaction.js";

const DEFAULT_QUEUE_NAME = "notifications:queue";
const DEFAULT_POLL_INTERVAL_MS = 5000;
const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_MAX_ATTEMPTS = 5;

export function createOutboxPublisherController({
  pool,
  redis,
  queueName = process.env.NOTIFICATION_QUEUE || DEFAULT_QUEUE_NAME,
  intervalMs = DEFAULT_POLL_INTERVAL_MS,
  batchSize = DEFAULT_BATCH_SIZE,
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
}) {
  let timer = null;
  let isPolling = false;

  async function publishPendingEvents() {
    if (!redis) {
      return { published: 0, failed: 0 };
    }

    return withTransaction(pool, async (client) => {
      const pending = await client.query(
        `SELECT id, aggregate_type, aggregate_id, event_type, payload, attempts, created_at
         FROM outbox
         WHERE status = 'PENDING'
         ORDER BY id ASC
         LIMIT $1
         FOR UPDATE SKIP LOCKED`,
        [batchSize]
      );

      let published = 0;
      let failed = 0;

      for (const row of pending.rows) {
        const message = JSON.stringify({
          outboxId: row.id,
          aggregateType: row.aggregate_type,
          aggregateId: row.aggregate_id,
          eventType: row.event_type,
          payload: row.payload,
          createdAt: row.created_at,
        });

        try {
          await redis.rpush(queueName, message);
          await client.query(
            `UPDATE outbox
             SET status = 'PROCESSED',
                 attempts = attempts + 1,
                 published_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [row.id]
          );
          published += 1;
        } catch {
          const nextStatus =
            row.attempts + 1 >= maxAttempts ? "FAILED" : "PENDING";
          await client.query(
            `UPDATE outbox
             SET status = $1,
                 attempts = attempts + 1
             WHERE id = $2`,
            [nextStatus, row.id]
          );
          failed += 1;
        }
      }

      return { published, failed };
    });
  }

  function start() {
    if (timer) {
      return;
    }

    timer = setInterval(async () => {
      if (isPolling) {
        return;
      }
      isPolling = true;
      try {
        await publishPendingEvents();
      } catch (err) {
        console.error("Outbox publisher tick failed:", err.message);
      } finally {
        isPolling = false;
      }
    }, intervalMs);
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return { publishPendingEvents, start, stop };
}
