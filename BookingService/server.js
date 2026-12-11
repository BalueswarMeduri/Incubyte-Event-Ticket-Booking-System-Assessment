import dotenv from "dotenv";
import { createApp } from "./src/app.js";
import { initDb, pool } from "./src/db.js";
import { redis } from "./src/redis.js";
import { createOutboxPublisherController } from "./src/controllers/outboxPublisherController.js";

dotenv.config({ quiet: true });

const port = process.env.PORT || 2001;
const app = createApp({ pool, redis });
const outboxPublisher = createOutboxPublisherController({ pool, redis });

async function start() {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET environment variable is required");
  }
  await initDb(pool);
  outboxPublisher.start();

  app.listen(port, () => {
    console.log(`BookingService running on port ${port}`);
  });
}

start().catch((err) => {
  console.error("Failed to start BookingService:", err);
  process.exit(1);
});
