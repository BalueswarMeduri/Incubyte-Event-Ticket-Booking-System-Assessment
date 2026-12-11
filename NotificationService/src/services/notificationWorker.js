import nodemailer from "nodemailer";
import { buildEmailContent } from "../templates/emailTemplates.js";

const DEFAULT_QUEUE_NAME = "notifications:queue";
const DEFAULT_POLL_INTERVAL_MS = 2000;
const DEFAULT_MAX_BATCH = 20;

function parseQueueMessage(raw) {
  if (!raw) {
    return null;
  }
  return typeof raw === "string" ? JSON.parse(raw) : raw;
}

export function createNotificationWorker({
  redis,
  transporter,
  queueName = process.env.NOTIFICATION_QUEUE || DEFAULT_QUEUE_NAME,
  from = process.env.EMAIL_FROM || "Event Booking <sadie.trantow84@ethereal.email>",
  intervalMs = DEFAULT_POLL_INTERVAL_MS,
  maxBatch = DEFAULT_MAX_BATCH,
}) {
  let timer = null;
  let isPolling = false;

  async function processQueue() {
    if (!redis || !transporter) {
      return { processed: 0, skipped: 0, failed: 0 };
    }

    let processed = 0;
    let skipped = 0;
    let failed = 0;

    for (let i = 0; i < maxBatch; i += 1) {
      const raw = await redis.lpop(queueName);
      if (!raw) {
        break;
      }

      let message;
      try {
        message = parseQueueMessage(raw);
      } catch {
        skipped += 1;
        continue;
      }

      const mail = buildEmailContent(message);
      if (!mail) {
        skipped += 1;
        continue;
      }

      try {
        const info = await transporter.sendMail({
          from,
          ...mail,
        });
        const previewUrl = nodemailer.getTestMessageUrl?.(info);
        if (previewUrl) {
          console.log(`Ethereal preview URL: ${previewUrl}`);
        }
        processed += 1;
      } catch {
        failed += 1;
      }
    }

    return { processed, skipped, failed };
  }

  function start() {
    if (timer) {
      return;
    }

    timer = setInterval(async () => {
      if (isPolling) {
        return;
      }
      isPolling = true;
      try {
        await processQueue();
      } catch (err) {
        console.error("Notification worker tick failed:", err.message);
      } finally {
        isPolling = false;
      }
    }, intervalMs);
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return { processQueue, start, stop };
}
