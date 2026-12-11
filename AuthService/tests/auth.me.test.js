import { jest } from "@jest/globals";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";

describe("GET /api/auth/me", () => {
  let mockPool;
  let app;

  beforeEach(() => {
    process.env.JWT_SECRET = "test_jwt_secret";
    mockPool = {
      query: jest.fn(),
    };
    app = createApp({ pool: mockPool });
  });

  test("returns 200 and user profile when valid Bearer token is provided", async () => {
    const token = jwt.sign(
      { id: 1, email: "alice@example.com", role: "user" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    mockPool.query.mockResolvedValueOnce({
      rows: [
        {
          id: 1,
          name: "Alice",
          email: "alice@example.com",
          role: "user",
          created_at: "2026-01-01T00:00:00.000Z",
        },
      ],
    });

    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: 1,
      name: "Alice",
      email: "alice@example.com",
      role: "user",
      created_at: "2026-01-01T00:00:00.000Z",
    });
    expect(mockPool.query).toHaveBeenCalledWith(
      expect.stringContaining("SELECT"),
      [1]
    );
  });

  test("returns 401 when Authorization header is missing or malformed", async () => {
    const missingRes = await request(app).get("/api/auth/me");
    expect(missingRes.status).toBe(401);

    const malformedRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", "Basic abc123");
    expect(malformedRes.status).toBe(401);
    expect(mockPool.query).not.toHaveBeenCalled();
  });

  test("returns 401 when JWT token is invalid or expired", async () => {
    const invalidRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", "Bearer invalid.token.here");
    expect(invalidRes.status).toBe(401);

    const expiredToken = jwt.sign(
      { id: 1, email: "alice@example.com", role: "user" },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expiredRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${expiredToken}`);
    expect(expiredRes.status).toBe(401);
    expect(mockPool.query).not.toHaveBeenCalled();
  });

  test("returns 404 when authenticated user is not found in database", async () => {
    const token = jwt.sign(
      { id: 999, email: "ghost@example.com", role: "user" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    mockPool.query.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/user not found/i);
  });
});
