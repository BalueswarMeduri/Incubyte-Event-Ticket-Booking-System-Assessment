export function createEventController(pool) {
  async function createEvent(req, res) {
    try {
      const {
        event_code,
        name,
        venue,
        category,
        event_date,
        ticket_price,
        total_seats,
      } = req.body ?? {};

      const price = Number(ticket_price);
      const seats = Number(total_seats);

      if (
        typeof event_code !== "string" ||
        !event_code.trim() ||
        typeof name !== "string" ||
        !name.trim() ||
        typeof venue !== "string" ||
        !venue.trim() ||
        typeof category !== "string" ||
        !category.trim() ||
        !event_date ||
        Number.isNaN(Date.parse(event_date)) ||
        Number.isNaN(price) ||
        price < 0 ||
        !Number.isInteger(seats) ||
        seats <= 0
      ) {
        return res.status(400).json({ error: "Invalid or missing event fields" });
      }

      const result = await pool.query(
        `INSERT INTO events
          (event_code, name, venue, category, event_date, ticket_price, total_seats, available_seats)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          event_code.trim(),
          name.trim(),
          venue.trim(),
          category.trim(),
          event_date,
          price,
          seats,
          seats,
        ]
      );

      return res.status(201).json({ event: result.rows[0] });
    } catch (err) {
      if (err.code === "23505") {
        return res.status(409).json({ error: "Event code already exists" });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  async function listUpcomingEvents(_req, res) {
    try {
      const result = await pool.query(
        `SELECT * FROM events
         WHERE event_date >= CURRENT_TIMESTAMP
         ORDER BY event_date ASC`
      );
      return res.status(200).json({ events: result.rows });
    } catch {
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  async function searchEvents(req, res) {
    try {
      const { name, venue, category, startDate, endDate, minPrice, maxPrice } =
        req.query;

      const conditions = [];
      const params = [];

      if (name) {
        params.push(`%${name}%`);
        conditions.push(`name ILIKE $${params.length}`);
      }
      if (venue) {
        params.push(`%${venue}%`);
        conditions.push(`venue ILIKE $${params.length}`);
      }
      if (category) {
        params.push(`%${category}%`);
        conditions.push(`category ILIKE $${params.length}`);
      }
      if (startDate) {
        params.push(startDate);
        conditions.push(`event_date >= $${params.length}`);
      }
      if (endDate) {
        params.push(endDate);
        conditions.push(`event_date <= $${params.length}`);
      }
      if (minPrice !== undefined && minPrice !== "") {
        const min = Number(minPrice);
        if (Number.isNaN(min)) {
          return res.status(400).json({ error: "Invalid minPrice" });
        }
        params.push(min);
        conditions.push(`ticket_price >= $${params.length}`);
      }
      if (maxPrice !== undefined && maxPrice !== "") {
        const max = Number(maxPrice);
        if (Number.isNaN(max)) {
          return res.status(400).json({ error: "Invalid maxPrice" });
        }
        params.push(max);
        conditions.push(`ticket_price <= $${params.length}`);
      }

      const whereClause =
        conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

      const result = await pool.query(
        `SELECT * FROM events ${whereClause} ORDER BY event_date ASC`,
        params
      );
      return res.status(200).json({ events: result.rows });
    } catch {
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  async function updateEvent(req, res) {
    try {
      const eventId = Number(req.params.id);
      if (!Number.isInteger(eventId) || eventId <= 0) {
        return res.status(400).json({ error: "Invalid event ID" });
      }

      const allowed = [
        "event_code",
        "name",
        "venue",
        "category",
        "event_date",
        "ticket_price",
      ];
      const updates = [];
      const params = [];

      for (const field of allowed) {
        if (req.body?.[field] !== undefined) {
          params.push(req.body[field]);
          updates.push(`${field} = $${params.length}`);
        }
      }

      if (updates.length === 0) {
        return res.status(400).json({ error: "No valid fields provided for update" });
      }

      params.push(eventId);
      const result = await pool.query(
        `UPDATE events
         SET ${updates.join(", ")}, updated_at = CURRENT_TIMESTAMP
         WHERE id = $${params.length}
         RETURNING *`,
        params
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Event not found" });
      }

      return res.status(200).json({ event: result.rows[0] });
    } catch (err) {
      if (err.code === "23505") {
        return res.status(409).json({ error: "Event code already exists" });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  async function deleteEvent(req, res) {
    try {
      const eventId = Number(req.params.id);
      if (!Number.isInteger(eventId) || eventId <= 0) {
        return res.status(400).json({ error: "Invalid event ID" });
      }

      const result = await pool.query(
        "DELETE FROM events WHERE id = $1 RETURNING id",
        [eventId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Event not found" });
      }

      return res.status(200).json({ message: "Event deleted", id: result.rows[0].id });
    } catch {
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  return {
    createEvent,
    listUpcomingEvents,
    searchEvents,
    updateEvent,
    deleteEvent,
  };
}
