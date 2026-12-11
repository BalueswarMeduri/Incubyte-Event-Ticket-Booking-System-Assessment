import bcrypt from "bcryptjs";
import { validateRegisterInput, resolveRole } from "../utils/validation.js";
import { signAuthToken } from "../utils/token.js";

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
      const token = signAuthToken(user);

      return res.status(201).json({ user, token });
    } catch (err) {
      if (err.code === "23505") {
        return res.status(409).json({ error: "User with this email already exists" });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  return { register };
}
