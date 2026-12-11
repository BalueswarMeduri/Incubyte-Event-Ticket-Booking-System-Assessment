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
