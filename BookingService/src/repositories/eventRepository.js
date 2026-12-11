export function createEventRepository(pool) {
  async function create(data) {
    const result = await pool.query(
      `INSERT INTO events
        (event_code, name, venue, category, event_date, ticket_price, total_seats, available_seats)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        data.event_code,
        data.name,
        data.venue,
        data.category,
        data.event_date,
        data.ticket_price,
        data.total_seats,
        data.total_seats,
      ]
    );
    return result.rows[0];
  }

  async function findUpcoming() {
    const result = await pool.query(
      `SELECT * FROM events
       WHERE event_date >= CURRENT_TIMESTAMP
       ORDER BY event_date ASC`
    );
    return result.rows;
  }

  async function search(filters) {
    const conditions = [];
    const params = [];

    const textFilters = [
      ["name", filters.name],
      ["venue", filters.venue],
      ["category", filters.category],
    ];
    for (const [col, val] of textFilters) {
      if (val) {
        params.push(`%${val}%`);
        conditions.push(`${col} ILIKE $${params.length}`);
      }
    }

    if (filters.startDate) {
      params.push(filters.startDate);
      conditions.push(`event_date >= $${params.length}`);
    }
    if (filters.endDate) {
      params.push(filters.endDate);
      conditions.push(`event_date <= $${params.length}`);
    }
    if (filters.minPrice !== undefined) {
      params.push(filters.minPrice);
      conditions.push(`ticket_price >= $${params.length}`);
    }
    if (filters.maxPrice !== undefined) {
      params.push(filters.maxPrice);
      conditions.push(`ticket_price <= $${params.length}`);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const result = await pool.query(
      `SELECT * FROM events ${whereClause} ORDER BY event_date ASC`,
      params
    );
    return result.rows;
  }

  async function updateById(eventId, fields) {
    const updates = [];
    const params = [];

    for (const [key, value] of Object.entries(fields)) {
      params.push(value);
      updates.push(`${key} = $${params.length}`);
    }

    params.push(eventId);
    const result = await pool.query(
      `UPDATE events
       SET ${updates.join(", ")}, updated_at = CURRENT_TIMESTAMP
       WHERE id = $${params.length}
       RETURNING *`,
      params
    );
    return result.rows[0] || null;
  }

  async function deleteById(eventId) {
    const result = await pool.query(
      "DELETE FROM events WHERE id = $1 RETURNING id",
      [eventId]
    );
    return result.rows[0] || null;
  }

  async function addSeats(eventId, seats) {
    const result = await pool.query(
      `UPDATE events
       SET total_seats = total_seats + $1,
           available_seats = available_seats + $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING *`,
      [seats, eventId]
    );
    return result.rows[0] || null;
  }

  return { create, findUpcoming, search, updateById, deleteById, addSeats };
}
