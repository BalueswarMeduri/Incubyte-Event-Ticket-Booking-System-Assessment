export async function insertOutboxEvent(
  client,
  { aggregateType, aggregateId, eventType, payload }
) {
  const result = await client.query(
    `INSERT INTO outbox (aggregate_type, aggregate_id, event_type, payload, status)
     VALUES ($1, $2, $3, $4, 'PENDING')
     RETURNING id`,
    [aggregateType, String(aggregateId), eventType, JSON.stringify(payload)]
  );
  return result.rows[0];
}

export async function fetchPendingOutbox(client, batchSize) {
  const result = await client.query(
    `SELECT id, aggregate_type, aggregate_id, event_type, payload, attempts, created_at
     FROM outbox
     WHERE status = 'PENDING'
     ORDER BY id ASC
     LIMIT $1
     FOR UPDATE SKIP LOCKED`,
    [batchSize]
  );
  return result.rows;
}

export async function markOutboxProcessed(client, outboxId) {
  await client.query(
    `UPDATE outbox
     SET status = 'PROCESSED',
         attempts = attempts + 1,
         published_at = CURRENT_TIMESTAMP
     WHERE id = $1`,
    [outboxId]
  );
}

export async function recordOutboxFailure(client, outboxId, nextStatus) {
  await client.query(
    `UPDATE outbox
     SET status = $1,
         attempts = attempts + 1
     WHERE id = $2`,
    [nextStatus, outboxId]
  );
}
