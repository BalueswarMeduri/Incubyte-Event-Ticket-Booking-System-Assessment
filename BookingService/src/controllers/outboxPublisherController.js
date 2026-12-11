import { withTransaction } from "../utils/transaction.js";
import {
  fetchPendingOutbox,
  markOutboxProcessed,
  recordOutboxFailure,
} from "../repositories/outboxRepository.js";

const DEFAULT_QUEUE_NAME = "notifications:queue";
const DEFAULT_POLL_INTERVAL_MS = 5000;
const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_MAX_ATTEMPTS = 5;

function serializeOutboxMessage(row) {
  return JSON.stringify({
    outboxId: row.id,
    aggregateType: row.aggregate_type,
    aggregateId: row.aggregate_id,
    eventType: row.event_type,
    payload: row.payload,
    createdAt: row.created_at,
  });
}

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
      const pendingRows = await fetchPendingOutbox(client, batchSize);
      let published = 0;
      let failed = 0;

      for (const row of pendingRows) {
        try {
          await redis.rpush(queueName, serializeOutboxMessage(row));
          await markOutboxProcessed(client, row.id);
          published += 1;
        } catch {
          const nextStatus =
            row.attempts + 1 >= maxAttempts ? "FAILED" : "PENDING";
          await recordOutboxFailure(client, row.id, nextStatus);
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
