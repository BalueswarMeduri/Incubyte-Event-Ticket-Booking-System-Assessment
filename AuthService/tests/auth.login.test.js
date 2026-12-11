import { jest } from "@jest/globals";
import request from "supertest";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";

describe("POST /api/auth/login", () => {
  let mockPool;
  let app;

  beforeEach(() => {
    process.env.JWT_SECRET = "test_jwt_secret";
    mockPool = {
      query: jest.fn(),
    };
    app = createApp({ pool: mockPool });
  });

  test("logs in a user with valid credentials and returns JWT", async () => {
    const passwordHash = await bcrypt.hash("password123", 10);
    mockPool.query.mockResolvedValueOnce({
      rows: [
        {
          id: 1,
          name: "Alice",
          email: "alice@example.com",
          password_hash: passwordHash,
          role: "user",
          created_at: "2026-01-01T00:00:00.000Z",
        },
      ],
    });

    const res = await request(app).post("/api/auth/login").send({
      email: "  Alice@Example.com ",
      password: "password123",
    });

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: 1,
      name: "Alice",
      email: "alice@example.com",
      role: "user",
      created_at: "2026-01-01T00:00:00.000Z",
    });
    expect(res.body.user.password_hash).toBeUndefined();
    expect(typeof res.body.token).toBe("string");

    const decoded = jwt.verify(res.body.token, process.env.JWT_SECRET);
    expect(decoded.id).toBe(1);
    expect(decoded.email).toBe("alice@example.com");
    expect(decoded.role).toBe("user");
    expect(mockPool.query).toHaveBeenCalledWith(
      expect.stringContaining("SELECT"),
      ["alice@example.com"]
    );
  });

  test("rejects login with 400 when email or password is missing", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: "alice@example.com",
    });

    expect(res.status).toBe(400);
    expect(mockPool.query).not.toHaveBeenCalled();
  });

  test("rejects login with 401 when user does not exist", async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [] });

    const res = await request(app).post("/api/auth/login").send({
      email: "nobody@example.com",
      password: "password123",
    });

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid email or password/i);
  });

  test("rejects login with 401 when password is incorrect", async () => {
    const passwordHash = await bcrypt.hash("correctpassword", 10);
    mockPool.query.mockResolvedValueOnce({
      rows: [
        {
          id: 1,
          name: "Alice",
          email: "alice@example.com",
          password_hash: passwordHash,
          role: "user",
          created_at: "2026-01-01T00:00:00.000Z",
        },
      ],
    });

    const res = await request(app).post("/api/auth/login").send({
      email: "alice@example.com",
      password: "wrongpassword",
    });

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid email or password/i);
  });
});
