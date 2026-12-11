import bcrypt from "bcryptjs";
import {
  validateRegisterInput,
  validateLoginInput,
  resolveRole,
  normalizeEmail,
} from "../utils/validation.js";
import { signAuthToken } from "../utils/token.js";

function sanitizeUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    created_at: row.created_at,
  };
}

export function createAuthController(pool) {
  async function register(req, res) {
    try {
      const { name, email, password, key } = req.body ?? {};
      const validationError = validateRegisterInput({ name, email, password });
      if (validationError) {
        return res.status(400).json({ error: validationError });
      }

      const { role, error: roleError } = resolveRole(key);
      if (roleError) {
        return res.status(403).json({ error: roleError });
      }

      const normalizedEmail = normalizeEmail(email);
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

      const user = sanitizeUser(inserted.rows[0]);
      const token = signAuthToken(user);

      return res.status(201).json({ user, token });
    } catch (err) {
      if (err.code === "23505") {
        return res.status(409).json({ error: "User with this email already exists" });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  async function login(req, res) {
    try {
      const { email, password } = req.body ?? {};
      const validationError = validateLoginInput({ email, password });
      if (validationError) {
        return res.status(400).json({ error: validationError });
      }

      const normalizedEmail = normalizeEmail(email);
      const result = await pool.query(
        `SELECT id, name, email, password_hash, role, created_at
         FROM users
         WHERE email = $1`,
        [normalizedEmail]
      );

      if (result.rows.length === 0) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      const row = result.rows[0];
      const isMatch = await bcrypt.compare(password, row.password_hash);
      if (!isMatch) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      const user = sanitizeUser(row);
      const token = signAuthToken(user);

      return res.status(200).json({ user, token });
    } catch {
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  async function getMe(req, res) {
    try {
      const result = await pool.query(
        `SELECT id, name, email, role, created_at
         FROM users
         WHERE id = $1`,
        [req.user.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: "User not found" });
      }

      return res.status(200).json({ user: sanitizeUser(result.rows[0]) });
    } catch {
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  return { register, login, getMe };
}
