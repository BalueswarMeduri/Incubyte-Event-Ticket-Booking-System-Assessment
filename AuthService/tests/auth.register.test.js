import { jest } from "@jest/globals";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";

describe("POST /api/auth/register", () => {
  let mockPool;
  let app;

  beforeEach(() => {
    process.env.JWT_SECRET = "test_jwt_secret";
    process.env.ADMIN_KEY = "admin";
    mockPool = {
      query: jest.fn(),
    };
    app = createApp({ pool: mockPool });
  });

  test("registers a regular user with name, email, password and returns JWT", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // check existing user
      .mockResolvedValueOnce({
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

    const res = await request(app).post("/api/auth/register").send({
      name: "Alice",
      email: "alice@example.com",
      password: "password123",
    });

    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({
      id: 1,
      name: "Alice",
      email: "alice@example.com",
      role: "user",
      created_at: "2026-01-01T00:00:00.000Z",
    });
    expect(res.body.user.password).toBeUndefined();
    expect(res.body.user.password_hash).toBeUndefined();
    expect(typeof res.body.token).toBe("string");

    const decoded = jwt.verify(res.body.token, process.env.JWT_SECRET);
    expect(decoded.id).toBe(1);
    expect(decoded.email).toBe("alice@example.com");
    expect(decoded.role).toBe("user");

    const insertCall = mockPool.query.mock.calls[1];
    expect(insertCall[1][2]).not.toBe("password123"); // password must be hashed
    expect(insertCall[1][3]).toBe("user");
  });

  test("registers an admin when key is 'admin'", async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 2,
            name: "Bob Admin",
            email: "admin@example.com",
            role: "admin",
            created_at: "2026-01-01T00:00:00.000Z",
          },
        ],
      });

    const res = await request(app).post("/api/auth/register").send({
      name: "Bob Admin",
      email: "admin@example.com",
      password: "securepassword",
      key: "admin",
    });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("admin");

    const decoded = jwt.verify(res.body.token, process.env.JWT_SECRET);
    expect(decoded.role).toBe("admin");

    const insertCall = mockPool.query.mock.calls[1];
    expect(insertCall[1][3]).toBe("admin");
  });

  test("rejects registration with 403 when admin key is invalid", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "Fake Admin",
      email: "fake@example.com",
      password: "password123",
      key: "wrong-key",
    });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/invalid admin key/i);
    expect(mockPool.query).not.toHaveBeenCalled();
  });

  test("rejects registration with 400 when required fields are missing or invalid", async () => {
    const missingFieldsRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "alice@example.com" });

    expect(missingFieldsRes.status).toBe(400);

    const shortPasswordRes = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Alice",
        email: "alice@example.com",
        password: "123",
      });

    expect(shortPasswordRes.status).toBe(400);
    expect(mockPool.query).not.toHaveBeenCalled();
  });

  test("rejects duplicate email with 409", async () => {
    mockPool.query.mockResolvedValueOnce({
      rows: [{ id: 1, email: "alice@example.com" }],
    });

    const res = await request(app).post("/api/auth/register").send({
      name: "Alice",
      email: "alice@example.com",
      password: "password123",
    });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already exists/i);
  });
});
