import request from "supertest";
import { createApp } from "../../src/app.js";
import { createPool, initDb } from "../../src/db.js";

const connectionString = process.env.TEST_DATABASE_URL;

describe("AuthService Integration Tests (PostgreSQL)", () => {
  let pool;
  let app;

  beforeAll(async () => {
    if (!connectionString) {
      throw new Error(
        "TEST_DATABASE_URL environment variable is required for integration tests"
      );
    }
    process.env.JWT_SECRET = process.env.JWT_SECRET || "integration_test_secret";
    process.env.ADMIN_KEY = process.env.ADMIN_KEY || "admin";

    pool = createPool(connectionString);
    await initDb(pool);
    app = createApp({ pool });
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE TABLE users RESTART IDENTITY CASCADE");
  });

  afterAll(async () => {
    if (pool) {
      await pool.end();
    }
  });

  test("GET /health returns service status ok", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", service: "auth-service" });
  });

  test("full auth flow: register user, login, and fetch /me from PostgreSQL", async () => {
    const registerRes = await request(app).post("/api/auth/register").send({
      name: "Alice Integration",
      email: "Alice.Integration@Example.com",
      password: "password123",
    });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.user).toMatchObject({
      id: 1,
      name: "Alice Integration",
      email: "alice.integration@example.com",
      role: "user",
    });
    expect(registerRes.body.user.password_hash).toBeUndefined();
    expect(typeof registerRes.body.token).toBe("string");

    // Duplicate email enforced by PostgreSQL
    const duplicateRes = await request(app).post("/api/auth/register").send({
      name: "Alice Clone",
      email: "alice.integration@example.com",
      password: "password123",
    });
    expect(duplicateRes.status).toBe(409);

    // Login against persisted PostgreSQL record
    const loginRes = await request(app).post("/api/auth/login").send({
      email: "alice.integration@example.com",
      password: "password123",
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe("user");
    expect(typeof loginRes.body.token).toBe("string");

    // Wrong password rejected
    const badLoginRes = await request(app).post("/api/auth/login").send({
      email: "alice.integration@example.com",
      password: "wrongpassword",
    });
    expect(badLoginRes.status).toBe(401);

    // Protected /me endpoint fetches persisted user
    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${loginRes.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user).toMatchObject({
      id: 1,
      name: "Alice Integration",
      email: "alice.integration@example.com",
      role: "user",
    });
  });

  test("registers admin with key 'admin' and rejects invalid admin key", async () => {
    const badAdminRes = await request(app).post("/api/auth/register").send({
      name: "Bad Admin",
      email: "badadmin@example.com",
      password: "password123",
      key: "wrong",
    });
    expect(badAdminRes.status).toBe(403);

    const adminRes = await request(app).post("/api/auth/register").send({
      name: "Real Admin",
      email: "admin@example.com",
      password: "adminpassword",
      key: "admin",
    });
    expect(adminRes.status).toBe(201);
    expect(adminRes.body.user.role).toBe("admin");

    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${adminRes.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.role).toBe("admin");
  });
});
