import { jest } from "@jest/globals";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";

describe("My Bookings & Cancellation API", () => {
  let mockPool;
  let mockClient;
  let mockRedis;
  let app;
  let userToken;
  let otherUserToken;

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
    otherUserToken = jwt.sign(
      { id: 99, email: "other@example.com", role: "user" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );
  });

  describe("GET /api/bookings/me", () => {
    test("rejects unauthenticated request with 401", async () => {
      const res = await request(app).get("/api/bookings/me");
      expect(res.status).toBe(401);
    });

    test("returns logged-in user bookings", async () => {
      const bookings = [
        {
          id: 42,
          user_id: 10,
          event_id: 1,
          tickets: 2,
          status: "CONFIRMED",
          event_name: "Rock Concert",
        },
      ];
      mockPool.query.mockResolvedValueOnce({ rows: bookings });

      const res = await request(app)
        .get("/api/bookings/me")
        .set("Authorization", `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body.bookings).toEqual(bookings);
      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining("WHERE b.user_id = $1"),
        [10]
      );
    });
  });

  describe("POST /api/bookings/:id/cancel", () => {
    test("cancels booking, restores seats, and inserts outbox event in one transaction", async () => {
      const existingBooking = {
        id: 42,
        user_id: 10,
        event_id: 1,
        tickets: 2,
        status: "CONFIRMED",
      };
      const cancelledBooking = {
        ...existingBooking,
        status: "CANCELLED",
        cancelled_at: "2026-12-11T10:00:00.000Z",
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [existingBooking] }) // SELECT FOR UPDATE
        .mockResolvedValueOnce({ rows: [cancelledBooking] }) // UPDATE bookings
        .mockResolvedValueOnce({ rows: [{ id: 1, available_seats: 100 }] }) // restore seats
        .mockResolvedValueOnce({ rows: [{ id: 101 }] }) // INSERT outbox
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app)
        .post("/api/bookings/42/cancel")
        .set("Authorization", `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body.booking).toEqual(cancelledBooking);

      const restoreCall = mockClient.query.mock.calls.find(([sql]) =>
        sql.includes("available_seats = available_seats + $1")
      );
      expect(restoreCall[1]).toEqual([2, 1]);

      const outboxCall = mockClient.query.mock.calls.find(([sql]) =>
        sql.includes("INSERT INTO outbox")
      );
      expect(outboxCall[1][0]).toBe("booking");
      expect(outboxCall[1][1]).toBe("42");
      expect(outboxCall[1][2]).toBe("BOOKING_CANCELLED");

      expect(mockClient.query.mock.calls.at(-1)[0]).toBe("COMMIT");
      expect(mockClient.release).toHaveBeenCalled();
    });

    test("returns 404 when booking does not exist", async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // SELECT FOR UPDATE
        .mockResolvedValueOnce({}); // ROLLBACK

      const res = await request(app)
        .post("/api/bookings/999/cancel")
        .set("Authorization", `Bearer ${userToken}`);

      expect(res.status).toBe(404);
      expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
    });

    test("returns 403 when another user tries to cancel the booking", async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [{ id: 42, user_id: 10, event_id: 1, tickets: 2, status: "CONFIRMED" }],
        })
        .mockResolvedValueOnce({}); // ROLLBACK

      const res = await request(app)
        .post("/api/bookings/42/cancel")
        .set("Authorization", `Bearer ${otherUserToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/only cancel your own/i);
      expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
    });

    test("returns 409 when booking is already cancelled", async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [{ id: 42, user_id: 10, event_id: 1, tickets: 2, status: "CANCELLED" }],
        })
        .mockResolvedValueOnce({}); // ROLLBACK

      const res = await request(app)
        .post("/api/bookings/42/cancel")
        .set("Authorization", `Bearer ${userToken}`);

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/already cancelled/i);
      expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
    });
  });
});
