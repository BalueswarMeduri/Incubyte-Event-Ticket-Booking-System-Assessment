import { jest } from "@jest/globals";
import crypto from "crypto";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";

describe("Seat Addition & Ticket Booking API", () => {
  let mockPool;
  let mockClient;
  let mockRedis;
  let app;
  let userToken;
  let adminToken;

  beforeEach(() => {
    process.env.JWT_SECRET = "test_jwt_secret";
    mockClient = {
      query: jest.fn(),
      release: jest.fn(),
    };
    mockPool = {
      query: jest.fn(),
      connect: jest.fn().mockResolvedValue(mockClient),
    };
    mockRedis = {
      set: jest.fn().mockResolvedValue("OK"),
      eval: jest.fn().mockResolvedValue(1),
    };
    app = createApp({ pool: mockPool, redis: mockRedis });

    userToken = jwt.sign(
      { id: 10, email: "user@example.com", role: "user" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    adminToken = jwt.sign(
      { id: 1, email: "admin@example.com", role: "admin" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );
  });

  describe("POST /api/events/:id/add-seats", () => {
    test("rejects non-admin users with 403", async () => {
      const res = await request(app)
        .post("/api/events/1/add-seats")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ seats: 50 });

      expect(res.status).toBe(403);
    });

    test("allows admin to add seats and updates total_seats and available_seats", async () => {
      mockPool.query.mockResolvedValueOnce({
        rows: [{ id: 1, total_seats: 150, available_seats: 120 }],
      });

      const res = await request(app)
        .post("/api/events/1/add-seats")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats: 50 });

      expect(res.status).toBe(200);
      expect(res.body.event).toEqual({
        id: 1,
        total_seats: 150,
        available_seats: 120,
      });
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining("total_seats = total_seats + $1"),
        [50, 1]
      );
    });

    test("rejects invalid seat count with 400 and missing event with 404", async () => {
      const badRes = await request(app)
        .post("/api/events/1/add-seats")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats: -5 });
      expect(badRes.status).toBe(400);

      mockPool.query.mockResolvedValueOnce({ rows: [] });
      const missingRes = await request(app)
        .post("/api/events/999/add-seats")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats: 10 });
      expect(missingRes.status).toBe(404);
    });
  });

  describe("POST /api/events/:id/book", () => {
    test("books tickets inside a transaction with Redis lock and outbox event", async () => {
      const bookingRow = {
        id: 42,
        user_id: 10,
        event_id: 1,
        tickets: 2,
        ticket_price: "50.00",
        total_price: "100.00",
        status: "CONFIRMED",
        idempotency_key: "idem-123",
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // idempotency lookup
        .mockResolvedValueOnce({
          rows: [{ id: 1, name: "Rock Concert", ticket_price: "50.00", available_seats: 98 }],
        }) // conditional seat deduction
        .mockResolvedValueOnce({ rows: [bookingRow] }) // INSERT INTO bookings
        .mockResolvedValueOnce({ rows: [{ id: 100 }] }) // INSERT INTO outbox
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app)
        .post("/api/events/1/book")
        .set("Authorization", `Bearer ${userToken}`)
        .set("Idempotency-Key", "idem-123")
        .send({ tickets: 2 });

      expect(res.status).toBe(201);
      expect(res.body.booking).toEqual(bookingRow);

      // Redis lock acquired & safely released
      expect(mockRedis.set).toHaveBeenCalledWith(
        "lock:event:1",
        expect.any(String),
        expect.objectContaining({ nx: true, ex: expect.any(Number) })
      );
      expect(mockRedis.eval).toHaveBeenCalled();

      // Outbox inserted inside the same transaction
      const outboxCall = mockClient.query.mock.calls.find(([sql]) =>
        sql.includes("INSERT INTO outbox")
      );
      expect(outboxCall).toBeDefined();
      expect(outboxCall[1][0]).toBe("booking");
      expect(outboxCall[1][1]).toBe("42");
      expect(outboxCall[1][2]).toBe("BOOKING_CREATED");

      expect(mockClient.query.mock.calls[0][0]).toBe("BEGIN");
      expect(mockClient.query.mock.calls.at(-1)[0]).toBe("COMMIT");
      expect(mockClient.release).toHaveBeenCalled();
    });

    test("returns 409 when Redis distributed lock is held by another request", async () => {
      mockRedis.set.mockResolvedValueOnce(null);

      const res = await request(app)
        .post("/api/events/1/book")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ tickets: 2 });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/currently being booked/i);
      expect(mockPool.connect).not.toHaveBeenCalled();
    });

    test("prevents overbooking in PostgreSQL even if Redis lock expires or is bypassed", async () => {
      // Simulate Redis lock acquired (e.g. expired on slow worker), PG conditional UPDATE finds 0 rows
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // conditional UPDATE returns 0 rows
        .mockResolvedValueOnce({ rows: [{ id: 1, available_seats: 1 }] }) // event exists, insufficient seats
        .mockResolvedValueOnce({}); // ROLLBACK

      const res = await request(app)
        .post("/api/events/1/book")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ tickets: 5 });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/not enough seats/i);
      expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
      expect(mockClient.release).toHaveBeenCalled();
    });

    test("allows the same user to place another booking for the same event with a new Idempotency-Key", async () => {
      const secondBooking = {
        id: 43,
        user_id: 10,
        event_id: 1,
        tickets: 5,
        ticket_price: "50.00",
        total_price: "250.00",
        status: "CONFIRMED",
        idempotency_key: "idem-456",
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // new idempotency key not seen before
        .mockResolvedValueOnce({
          rows: [{ id: 1, name: "Rock Concert", ticket_price: "50.00", available_seats: 93 }],
        }) // conditional seat deduction
        .mockResolvedValueOnce({ rows: [secondBooking] }) // INSERT INTO bookings
        .mockResolvedValueOnce({ rows: [{ id: 101 }] }) // INSERT INTO outbox
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app)
        .post("/api/events/1/book")
        .set("Authorization", `Bearer ${userToken}`)
        .set("Idempotency-Key", "idem-456")
        .send({ tickets: 5 });

      expect(res.status).toBe(201);
      expect(res.body.booking).toEqual(secondBooking);
      expect(mockClient.query.mock.calls.some(([sql]) =>
        sql.includes("status = 'CONFIRMED'")
      )).toBe(false);
    });

    test("returns existing booking on idempotent retry with same key and payload", async () => {
      const requestHash = crypto
        .createHash("sha256")
        .update(JSON.stringify({ eventId: 1, tickets: 2 }))
        .digest("hex");

      const existingBooking = {
        id: 42,
        user_id: 10,
        event_id: 1,
        tickets: 2,
        status: "CONFIRMED",
        idempotency_key: "idem-123",
        request_hash: requestHash,
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [existingBooking] }) // idempotency match
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app)
        .post("/api/events/1/book")
        .set("Authorization", `Bearer ${userToken}`)
        .set("Idempotency-Key", "idem-123")
        .send({ tickets: 2 });

      expect(res.status).toBe(200);
      expect(res.body.booking).toEqual(existingBooking);
      expect(res.body.idempotent).toBe(true);
    });

    test("rejects idempotency key reuse with different payload with 409", async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [
            {
              id: 42,
              idempotency_key: "idem-123",
              request_hash: "different_hash",
            },
          ],
        })
        .mockResolvedValueOnce({}); // ROLLBACK

      const res = await request(app)
        .post("/api/events/1/book")
        .set("Authorization", `Bearer ${userToken}`)
        .set("Idempotency-Key", "idem-123")
        .send({ tickets: 3 });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/idempotency key/i);
      expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
    });

    test("rolls back transaction and releases Redis lock if outbox insert fails", async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [{ id: 1, name: "Rock Concert", ticket_price: "50.00", available_seats: 98 }],
        }) // seat update
        .mockResolvedValueOnce({
          rows: [{ id: 42, user_id: 10, event_id: 1, tickets: 2, total_price: "100.00" }],
        }) // booking insert
        .mockRejectedValueOnce(new Error("outbox failure")) // outbox insert fails
        .mockResolvedValueOnce({}); // ROLLBACK

      const res = await request(app)
        .post("/api/events/1/book")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ tickets: 2 });

      expect(res.status).toBe(500);
      expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
      expect(mockRedis.eval).toHaveBeenCalled();
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
});
