import express from "express";
import cors from "cors";
import { pool as defaultPool } from "./db.js";
import { redis as defaultRedis } from "./redis.js";
import { createEventRouter } from "./routes/eventRoutes.js";

export function createApp({ pool = defaultPool, redis = defaultRedis } = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok", service: "booking-service" });
  });

  app.use("/api/events", createEventRouter(pool, redis));

  return app;
}
