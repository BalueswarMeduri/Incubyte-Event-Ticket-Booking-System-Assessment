import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool as defaultPool } from "./db.js";

export function createApp({ pool = defaultPool } = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.post("/api/auth/register", async (req, res) => {
    try {
      const { name, email, password, key } = req.body ?? {};

      if (
        typeof name !== "string" ||
        !name.trim() ||
        typeof email !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== "string" ||
        password.length < 6
      ) {
        return res.status(400).json({
          error: "Valid name, email, and password (min 6 characters) are required",
        });
      }

      let role = "user";
      if (key !== undefined) {
        const expectedKey = process.env.ADMIN_KEY || "admin";
        if (key !== expectedKey) {
          return res.status(403).json({ error: "Invalid admin key" });
        }
        role = "admin";
      }

      const normalizedEmail = email.trim().toLowerCase();
      const existing = await pool.query(
        "SELECT id FROM users WHERE email = $1",
        [normalizedEmail]
      );

      if (existing.rows.length > 0) {
        return res.status(409).json({ error: "User with this email already exists" });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const inserted = await pool.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, email, role, created_at`,
        [name.trim(), normalizedEmail, passwordHash, role]
      );

      const user = inserted.rows[0];
      const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: "7d" }
      );

      return res.status(201).json({ user, token });
    } catch (err) {
      if (err.code === "23505") {
        return res.status(409).json({ error: "User with this email already exists" });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  return app;
}
