import nodemailer from "nodemailer";

const DEFAULT_QUEUE_NAME = "notifications:queue";
const DEFAULT_POLL_INTERVAL_MS = 2000;
const DEFAULT_MAX_BATCH = 20;

function parseQueueMessage(raw) {
  if (!raw) {
    return null;
  }
  if (typeof raw === "string") {
    return JSON.parse(raw);
  }
  return raw;
}

function buildEmailContent(message) {
  const payload = message?.payload ?? {};
  if (!payload.userEmail) {
    return null;
  }

  if (message.eventType === "BOOKING_CREATED") {
    return {
      to: payload.userEmail,
      subject: `Booking Confirmed (#${payload.bookingId})`,
      text: `Your booking #${payload.bookingId} for ${payload.eventName || "your event"} is confirmed. Tickets: ${payload.tickets}. Total: $${payload.totalPrice ?? "0.00"}.`,
    };
  }

  if (message.eventType === "BOOKING_CANCELLED") {
    return {
      to: payload.userEmail,
      subject: `Booking Cancelled (#${payload.bookingId})`,
      text: `Your booking #${payload.bookingId} has been cancelled and ${payload.tickets} ticket(s) have been released.`,
    };
  }

  return null;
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
