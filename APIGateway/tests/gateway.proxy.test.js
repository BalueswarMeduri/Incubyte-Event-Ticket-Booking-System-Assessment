import http from "http";
import express from "express";
import request from "supertest";
import { createApp } from "../src/app.js";

function startMockService(handler) {
  return new Promise((resolve) => {
    const mockApp = express();
    mockApp.use(express.json());
    handler(mockApp);
    const server = http.createServer(mockApp);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${port}`,
      });
    });
  });
}

function stopServer(server) {
  return new Promise((resolve) => {
    server.close(() => resolve());
  });
}

describe("APIGateway Reverse Proxy", () => {
  let authMock;
  let bookingMock;
  let notificationMock;
  let app;

  beforeAll(async () => {
    authMock = await startMockService((mockApp) => {
      mockApp.post("/api/auth/register", (req, res) => {
        res.status(201).json({ proxiedTo: "auth", body: req.body });
      });
    });

    bookingMock = await startMockService((mockApp) => {
      mockApp.get("/api/events/search", (req, res) => {
        res.status(200).json({
          proxiedTo: "booking",
          query: req.query,
          auth: req.headers.authorization,
        });
      });

      mockApp.post("/api/events/:id/book", (req, res) => {
        res.status(201).json({
          proxiedTo: "booking",
          eventId: req.params.id,
          idempotencyKey: req.headers["idempotency-key"],
          auth: req.headers.authorization,
          body: req.body,
        });
      });

      mockApp.get("/api/bookings/me", (req, res) => {
        res.status(200).json({
          proxiedTo: "booking",
          path: "/api/bookings/me",
          auth: req.headers.authorization,
        });
      });

      mockApp.post("/api/bookings/:id/cancel", (req, res) => {
        res.status(200).json({
          proxiedTo: "booking",
          bookingId: req.params.id,
        });
      });
    });

    notificationMock = await startMockService((mockApp) => {
      mockApp.get("/health", (_req, res) => {
        res.status(200).json({ status: "ok", service: "notification-service" });
      });
    });

    app = createApp({
      services: {
        auth: authMock.url,
        booking: bookingMock.url,
        notification: notificationMock.url,
      },
    });
  });

  afterAll(async () => {
    await Promise.all([
      stopServer(authMock.server),
      stopServer(bookingMock.server),
      stopServer(notificationMock.server),
    ]);
  });

  test("proxies /api/auth/register to AuthService with JSON body", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "Alice",
      email: "alice@example.com",
      password: "password123",
    });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      proxiedTo: "auth",
      body: {
        name: "Alice",
        email: "alice@example.com",
        password: "password123",
      },
    });
  });

  test("proxies /api/events/search to BookingService preserving query params and Authorization", async () => {
    const res = await request(app)
      .get("/api/events/search")
      .query({ name: "Jazz", minPrice: "20" })
      .set("Authorization", "Bearer jwt-token");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      proxiedTo: "booking",
      query: { name: "Jazz", minPrice: "20" },
      auth: "Bearer jwt-token",
    });
  });

  test("proxies /api/events/:id/book preserving Idempotency-Key and body", async () => {
    const res = await request(app)
      .post("/api/events/1/book")
      .set("Authorization", "Bearer jwt-token")
      .set("Idempotency-Key", "idem-abc")
      .send({ tickets: 2 });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      proxiedTo: "booking",
      eventId: "1",
      idempotencyKey: "idem-abc",
      auth: "Bearer jwt-token",
      body: { tickets: 2 },
    });
  });

  test("proxies /api/bookings/me and /api/bookings/:id/cancel to BookingService", async () => {
    const meRes = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", "Bearer jwt-token");
    expect(meRes.status).toBe(200);
    expect(meRes.body.path).toBe("/api/bookings/me");

    const cancelRes = await request(app)
      .post("/api/bookings/42/cancel")
      .set("Authorization", "Bearer jwt-token");
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.bookingId).toBe("42");
  });

  test("returns 404 JSON for unknown routes", async () => {
    const res = await request(app).get("/api/unknown");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Route not found" });
  });

  test("returns 502 JSON when target upstream service is unreachable", async () => {
    const deadServer = http.createServer();
    await new Promise((resolve) => deadServer.listen(0, "127.0.0.1", resolve));
    const deadPort = deadServer.address().port;
    await stopServer(deadServer);

    const degradedApp = createApp({
      services: {
        auth: `http://127.0.0.1:${deadPort}`,
        booking: bookingMock.url,
        notification: notificationMock.url,
      },
    });

    const res = await request(degradedApp).post("/api/auth/login").send({
      email: "a@b.com",
      password: "password123",
    });

    expect(res.status).toBe(502);
    expect(res.body).toEqual({
      error: "Upstream service unavailable",
      service: "auth-service",
    });
  });
});
