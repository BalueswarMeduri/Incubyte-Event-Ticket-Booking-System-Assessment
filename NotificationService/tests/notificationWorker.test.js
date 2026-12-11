import { jest } from "@jest/globals";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createNotificationWorker } from "../src/services/notificationWorker.js";

describe("NotificationService API & Worker", () => {
  let mockRedis;
  let mockTransporter;

  beforeEach(() => {
    mockRedis = {
      lpop: jest.fn(),
    };
    mockTransporter = {
      sendMail: jest.fn().mockResolvedValue({ messageId: "msg-123" }),
    };
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test("GET /health returns ok status", async () => {
    const app = createApp();
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", service: "notification-service" });
  });

  test("consumes BOOKING_CREATED from Redis queue and sends confirmation email", async () => {
    const message = {
      outboxId: 1,
      aggregateType: "booking",
      aggregateId: "42",
      eventType: "BOOKING_CREATED",
      payload: {
        bookingId: 42,
        userId: 10,
        userEmail: "alice@example.com",
        eventId: 1,
        eventName: "Rock Concert",
        tickets: 2,
        totalPrice: "100.00",
      },
    };

    mockRedis.lpop
      .mockResolvedValueOnce(JSON.stringify(message))
      .mockResolvedValueOnce(null);

    const worker = createNotificationWorker({
      redis: mockRedis,
      transporter: mockTransporter,
      queueName: "notifications:queue",
    });

    const result = await worker.processQueue();

    expect(result).toEqual({ processed: 1, skipped: 0, failed: 0 });
    expect(mockRedis.lpop).toHaveBeenCalledWith("notifications:queue");
    expect(mockTransporter.sendMail).toHaveBeenCalledTimes(1);

    const mailOptions = mockTransporter.sendMail.mock.calls[0][0];
    expect(mailOptions.to).toBe("alice@example.com");
    expect(mailOptions.subject).toMatch(/booking confirmed/i);
    expect(mailOptions.text).toContain("Rock Concert");
    expect(mailOptions.text).toContain("42");
    expect(mailOptions.text).toContain("2");
  });

  test("consumes BOOKING_CANCELLED (parsed object from Upstash) and sends cancellation email", async () => {
    const message = {
      outboxId: 2,
      aggregateType: "booking",
      aggregateId: "42",
      eventType: "BOOKING_CANCELLED",
      payload: {
        bookingId: 42,
        userId: 10,
        userEmail: "alice@example.com",
        eventId: 1,
        tickets: 2,
      },
    };

    mockRedis.lpop
      .mockResolvedValueOnce(message)
      .mockResolvedValueOnce(null);

    const worker = createNotificationWorker({
      redis: mockRedis,
      transporter: mockTransporter,
      queueName: "notifications:queue",
    });

    const result = await worker.processQueue();

    expect(result).toEqual({ processed: 1, skipped: 0, failed: 0 });
    expect(mockTransporter.sendMail).toHaveBeenCalledTimes(1);

    const mailOptions = mockTransporter.sendMail.mock.calls[0][0];
    expect(mailOptions.to).toBe("alice@example.com");
    expect(mailOptions.subject).toMatch(/booking cancelled/i);
    expect(mailOptions.text).toContain("42");
    expect(mailOptions.text).toContain("2");
  });

  test("handles empty queue and unsupported/incomplete messages gracefully", async () => {
    mockRedis.lpop
      .mockResolvedValueOnce(JSON.stringify({ eventType: "UNKNOWN_EVENT", payload: {} }))
      .mockResolvedValueOnce(null);

    const worker = createNotificationWorker({
      redis: mockRedis,
      transporter: mockTransporter,
    });

    const result = await worker.processQueue();
    expect(result).toEqual({ processed: 0, skipped: 1, failed: 0 });
    expect(mockTransporter.sendMail).not.toHaveBeenCalled();
  });

  test("records failed count when sendMail throws without crashing worker", async () => {
    mockRedis.lpop
      .mockResolvedValueOnce(
        JSON.stringify({
          eventType: "BOOKING_CREATED",
          payload: {
            bookingId: 99,
            userEmail: "bob@example.com",
            eventName: "Jazz Night",
            tickets: 1,
            totalPrice: "50.00",
          },
        })
      )
      .mockResolvedValueOnce(null);

    mockTransporter.sendMail.mockRejectedValueOnce(new Error("SMTP error"));

    const worker = createNotificationWorker({
      redis: mockRedis,
      transporter: mockTransporter,
    });

    const result = await worker.processQueue();
    expect(result).toEqual({ processed: 0, skipped: 0, failed: 1 });
  });

  test("polls queue on configured interval and stops cleanly", async () => {
    jest.useFakeTimers();
    mockRedis.lpop.mockResolvedValue(null);

    const worker = createNotificationWorker({
      redis: mockRedis,
      transporter: mockTransporter,
      intervalMs: 2000,
    });

    worker.start();
    await jest.advanceTimersByTimeAsync(2000);
    expect(mockRedis.lpop).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(2000);
    expect(mockRedis.lpop).toHaveBeenCalledTimes(2);

    worker.stop();
    await jest.advanceTimersByTimeAsync(2000);
    expect(mockRedis.lpop).toHaveBeenCalledTimes(2);
  });
});
