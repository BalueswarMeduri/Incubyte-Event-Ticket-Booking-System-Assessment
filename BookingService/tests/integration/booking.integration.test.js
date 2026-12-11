import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../../src/app.js";
import { createPool, initDb } from "../../src/db.js";

const connectionString = process.env.TEST_DATABASE_URL;

describe("BookingService Integration Tests (PostgreSQL)", () => {
  let pool;
  let app;
  let adminToken;
  let userOneToken;
  let userTwoToken;

  beforeAll(async () => {
    if (!connectionString) {
      throw new Error(
        "TEST_DATABASE_URL environment variable is required for integration tests"
      );
    }
    process.env.JWT_SECRET = process.env.JWT_SECRET || "integration_test_secret";

    pool = createPool(connectionString);
    await initDb(pool);

    // Pass redis: null in this integration test to also verify PG transaction safety without Redis lock
    app = createApp({ pool, redis: null });

    adminToken = jwt.sign(
      { id: 1, email: "admin@example.com", role: "admin" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    userOneToken = jwt.sign(
      { id: 10, email: "user1@example.com", role: "user" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    userTwoToken = jwt.sign(
      { id: 20, email: "user2@example.com", role: "user" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );
  });

  beforeEach(async () => {
    await pool.query(
      "TRUNCATE TABLE outbox, bookings, events RESTART IDENTITY CASCADE"
    );
  });

  afterAll(async () => {
    if (pool) {
      await pool.end();
    }
  });

  test("event lifecycle, idempotent booking, PG overbooking prevention, and cancellation", async () => {
    // 1. Admin creates an event with 3 seats
    const createRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        event_code: "EVT-INT-1",
        name: "Integration Summit",
        venue: "Convention Hall",
        category: "Tech",
        event_date: "2028-03-15T10:00:00.000Z",
        ticket_price: 75,
        total_seats: 3,
      });

    expect(createRes.status).toBe(201);
    const eventId = createRes.body.event.id;

    // 2. User 1 books 2 seats with Idempotency-Key
    const bookRes1 = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${userOneToken}`)
      .set("Idempotency-Key", "idem-int-1")
      .send({ tickets: 2 });
    expect(bookRes1.status).toBe(201);
    expect(bookRes1.body.booking.tickets).toBe(2);

    // 3. Retry same Idempotency-Key -> returns 200 without deducting seats again
    const retryRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${userOneToken}`)
      .set("Idempotency-Key", "idem-int-1")
      .send({ tickets: 2 });
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.idempotent).toBe(true);

    // 4. User 1 places a second separate booking for the remaining 1 seat -> 201
    const secondBookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${userOneToken}`)
      .set("Idempotency-Key", "idem-int-2")
      .send({ tickets: 1 });
    expect(secondBookRes.status).toBe(201);

    // 5. User 2 tries to book 2 seats (0 left) -> 409 even without Redis lock
    const overbookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${userTwoToken}`)
      .send({ tickets: 2 });
    expect(overbookRes.status).toBe(409);

    // 6. User 1 views bookings and cancels first booking -> restores 2 seats
    const myRes = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", `Bearer ${userOneToken}`);
    expect(myRes.status).toBe(200);
    expect(myRes.body.bookings).toHaveLength(2);

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookRes1.body.booking.id}/cancel`)
      .set("Authorization", `Bearer ${userOneToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe("CANCELLED");

    // 7. Verify seats restored (2 of 3 available) and outbox contains events
    const eventRow = await pool.query(
      "SELECT available_seats FROM events WHERE id = $1",
      [eventId]
    );
    expect(eventRow.rows[0].available_seats).toBe(2);

    const outboxRows = await pool.query(
      "SELECT event_type, status FROM outbox ORDER BY id ASC"
    );
    expect(outboxRows.rows).toEqual([
      { event_type: "BOOKING_CREATED", status: "PENDING" },
      { event_type: "BOOKING_CREATED", status: "PENDING" },
      { event_type: "BOOKING_CANCELLED", status: "PENDING" },
    ]);
  });
});
