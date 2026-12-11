import dotenv from "dotenv";
import { createApp } from "./src/app.js";
import { redis } from "./src/redis.js";
import { transporter } from "./src/mailer.js";
import { createNotificationWorker } from "./src/services/notificationWorker.js";

dotenv.config({ quiet: true });

const port = process.env.PORT || 2002;
const app = createApp();
const worker = createNotificationWorker({ redis, transporter });

async function start() {
  worker.start();
  app.listen(port, () => {
    console.log(`NotificationService running on port ${port}`);
  });
}

start().catch((err) => {
  console.error("Failed to start NotificationService:", err);
  process.exit(1);
});
