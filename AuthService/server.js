import dotenv from "dotenv";
import { createApp } from "./src/app.js";
import { initDb, pool } from "./src/db.js";

dotenv.config({ quiet: true });

const port = process.env.PORT || 2000;
const app = createApp({ pool });

async function start() {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET environment variable is required");
  }
  await initDb(pool);
  app.listen(port, () => {
    console.log(`AuthService running on port ${port}`);
  });
}

start().catch((err) => {
  console.error("Failed to start AuthService:", err);
  process.exit(1);
});
