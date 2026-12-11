import express from "express";
import cors from "cors";
import { pool as defaultPool } from "./db.js";
import { createAuthRouter } from "./routes/authRoutes.js";

export function createApp({ pool = defaultPool } = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.use("/api/auth", createAuthRouter(pool));

  return app;
}
