import http from "http";
import express from "express";
import request from "supertest";
import { createApp } from "../src/app.js";

function startHealthMock(statusCode = 200) {
  return new Promise((resolve) => {
    const mockApp = express();
    mockApp.get("/health", (_req, res) => {
      res.status(statusCode).json({ status: statusCode === 200 ? "ok" : "error" });
    });
    const server = http.createServer(mockApp);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

function stopServer(server) {
  return new Promise((resolve) => server.close(() => resolve()));
}

describe("APIGateway Health Endpoints", () => {
  test("GET /health returns 200 gateway status", async () => {
    const app = createApp();
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", service: "api-gateway" });
  });

  test("GET /health/services returns 200 when all upstream services are up", async () => {
    const [authMock, bookingMock, notificationMock] = await Promise.all([
      startHealthMock(200),
      startHealthMock(200),
      startHealthMock(200),
    ]);

    try {
      const app = createApp({
        services: {
          auth: authMock.url,
          booking: bookingMock.url,
          notification: notificationMock.url,
        },
      });

      const res = await request(app).get("/health/services");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        status: "ok",
        services: {
          auth: "up",
          booking: "up",
          notification: "up",
        },
      });
    } finally {
      await Promise.all([
        stopServer(authMock.server),
        stopServer(bookingMock.server),
        stopServer(notificationMock.server),
      ]);
    }
  });

  test("GET /health/services returns 503 degraded when any upstream service is down", async () => {
    const [authMock, notificationMock, deadBooking] = await Promise.all([
      startHealthMock(200),
      startHealthMock(200),
      startHealthMock(200),
    ]);

    const deadBookingUrl = deadBooking.url;
    await stopServer(deadBooking.server);

    try {
      const app = createApp({
        services: {
          auth: authMock.url,
          booking: deadBookingUrl,
          notification: notificationMock.url,
        },
      });

      const res = await request(app).get("/health/services");
      expect(res.status).toBe(503);
      expect(res.body).toEqual({
        status: "degraded",
        services: {
          auth: "up",
          booking: "down",
          notification: "up",
        },
      });
    } finally {
      await Promise.all([
        stopServer(authMock.server),
        stopServer(notificationMock.server),
      ]);
    }
  });
});
