import { jest } from "@jest/globals";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";

describe("Events API (Protected & Admin RBAC)", () => {
  let mockPool;
  let mockRedis;
  let app;
  let userToken;
  let adminToken;

  beforeEach(() => {
    process.env.JWT_SECRET = "test_jwt_secret";
    mockPool = {
      query: jest.fn(),
      connect: jest.fn(),
    };
    mockRedis = {
      set: jest.fn(),
      eval: jest.fn(),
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

  test("rejects unauthenticated access to /api/events with 401", async () => {
    const res = await request(app).get("/api/events");
    expect(res.status).toBe(401);
  });

  test("POST /api/events rejects non-admin users with 403", async () => {
    const res = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        event_code: "EVT-101",
        name: "Rock Concert",
        venue: "Main Arena",
        category: "Music",
        event_date: "2027-05-01T19:00:00.000Z",
        ticket_price: 50,
        total_seats: 100,
      });

    expect(res.status).toBe(403);
    expect(mockPool.query).not.toHaveBeenCalled();
  });

  test("POST /api/events allows admin to create an event", async () => {
    const createdEvent = {
      id: 1,
      event_code: "EVT-101",
      name: "Rock Concert",
      venue: "Main Arena",
      category: "Music",
      event_date: "2027-05-01T19:00:00.000Z",
      ticket_price: "50.00",
      total_seats: 100,
      available_seats: 100,
    };

    mockPool.query.mockResolvedValueOnce({ rows: [createdEvent] });

    const res = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        event_code: "EVT-101",
        name: "Rock Concert",
        venue: "Main Arena",
        category: "Music",
        event_date: "2027-05-01T19:00:00.000Z",
        ticket_price: 50,
        total_seats: 100,
      });

    expect(res.status).toBe(201);
    expect(res.body.event).toEqual(createdEvent);
    expect(mockPool.query).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO events"),
      [
        "EVT-101",
        "Rock Concert",
        "Main Arena",
        "Music",
        "2027-05-01T19:00:00.000Z",
        50,
        100,
        100,
      ]
    );
  });

  test("POST /api/events validates input (400) and handles duplicate event_code (409)", async () => {
    const invalidRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Incomplete" });
    expect(invalidRes.status).toBe(400);

    const dupError = new Error("duplicate");
    dupError.code = "23505";
    mockPool.query.mockRejectedValueOnce(dupError);

    const dupRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        event_code: "EVT-101",
        name: "Rock Concert",
        venue: "Main Arena",
        category: "Music",
        event_date: "2027-05-01T19:00:00.000Z",
        ticket_price: 50,
        total_seats: 100,
      });
    expect(dupRes.status).toBe(409);
  });

  test("GET /api/events returns upcoming events for authenticated users", async () => {
    const events = [
      { id: 1, name: "Tech Conf", event_date: "2027-06-01T09:00:00.000Z" },
    ];
    mockPool.query.mockResolvedValueOnce({ rows: events });

    const res = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toEqual(events);
    expect(mockPool.query).toHaveBeenCalledWith(
      expect.stringContaining("event_date >= CURRENT_TIMESTAMP")
    );
  });

  test("GET /api/events/search filters by name, venue, category, date range, and price range", async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [{ id: 2, name: "Jazz Night" }] });

    const res = await request(app)
      .get("/api/events/search")
      .query({
        name: "Jazz",
        venue: "Blue Note",
        category: "Music",
        startDate: "2027-01-01",
        endDate: "2027-12-31",
        minPrice: "20",
        maxPrice: "100",
      })
      .set("Authorization", `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toEqual([{ id: 2, name: "Jazz Night" }]);
    const [sql, params] = mockPool.query.mock.calls[0];
    expect(sql).toContain("name ILIKE");
    expect(sql).toContain("venue ILIKE");
    expect(sql).toContain("category ILIKE");
    expect(sql).toContain("event_date >=");
    expect(sql).toContain("event_date <=");
    expect(sql).toContain("ticket_price >=");
    expect(sql).toContain("ticket_price <=");
    expect(params).toEqual([
      "%Jazz%",
      "%Blue Note%",
      "%Music%",
      "2027-01-01",
      "2027-12-31",
      20,
      100,
    ]);
  });

  test("PUT /api/events/:id updates an event (admin only) and returns 404 when missing", async () => {
    const forbiddenRes = await request(app)
      .put("/api/events/1")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ name: "Hacked" });
    expect(forbiddenRes.status).toBe(403);

    mockPool.query.mockResolvedValueOnce({
      rows: [{ id: 1, name: "Updated Concert", venue: "New Arena" }],
    });

    const okRes = await request(app)
      .put("/api/events/1")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Updated Concert", venue: "New Arena" });
    expect(okRes.status).toBe(200);
    expect(okRes.body.event.name).toBe("Updated Concert");

    mockPool.query.mockResolvedValueOnce({ rows: [] });
    const notFoundRes = await request(app)
      .put("/api/events/999")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Missing" });
    expect(notFoundRes.status).toBe(404);
  });

  test("DELETE /api/events/:id deletes an event (admin only) and returns 404 when missing", async () => {
    const forbiddenRes = await request(app)
      .delete("/api/events/1")
      .set("Authorization", `Bearer ${userToken}`);
    expect(forbiddenRes.status).toBe(403);

    mockPool.query.mockResolvedValueOnce({ rows: [{ id: 1 }] });
    const okRes = await request(app)
      .delete("/api/events/1")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(okRes.status).toBe(200);

    mockPool.query.mockResolvedValueOnce({ rows: [] });
    const notFoundRes = await request(app)
      .delete("/api/events/999")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(notFoundRes.status).toBe(404);
  });
});
