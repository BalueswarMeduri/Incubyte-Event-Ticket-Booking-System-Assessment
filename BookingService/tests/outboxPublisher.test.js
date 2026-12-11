import { jest } from "@jest/globals";
import { createOutboxPublisherController } from "../src/controllers/outboxPublisherController.js";

describe("Outbox Publisher Controller", () => {
  let mockPool;
  let mockClient;
  let mockRedis;

  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
      release: jest.fn(),
    };
    mockPool = {
      connect: jest.fn().mockResolvedValue(mockClient),
    };
    mockRedis = {
      rpush: jest.fn().mockResolvedValue(1),
    };
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test("publishes pending outbox events to Redis queue and marks them PROCESSED", async () => {
    const pendingRows = [
      {
        id: 1,
        aggregate_type: "booking",
        aggregate_id: "42",
        event_type: "BOOKING_CREATED",
        payload: { bookingId: 42, userEmail: "alice@example.com", tickets: 2 },
        attempts: 0,
        created_at: "2026-12-11T10:00:00.000Z",
      },
    ];

    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: pendingRows }) // SELECT ... FOR UPDATE SKIP LOCKED
      .mockResolvedValueOnce({ rows: [] }) // UPDATE outbox SET status = 'PROCESSED'
      .mockResolvedValueOnce({}); // COMMIT

    const controller = createOutboxPublisherController({
      pool: mockPool,
      redis: mockRedis,
      queueName: "notifications:queue",
    });

    const result = await controller.publishPendingEvents();

    expect(result).toEqual({ published: 1, failed: 0 });
    expect(mockRedis.rpush).toHaveBeenCalledWith(
      "notifications:queue",
      JSON.stringify({
        outboxId: 1,
        aggregateType: "booking",
        aggregateId: "42",
        eventType: "BOOKING_CREATED",
        payload: { bookingId: 42, userEmail: "alice@example.com", tickets: 2 },
        createdAt: "2026-12-11T10:00:00.000Z",
      })
    );
    expect(mockClient.query).toHaveBeenCalledWith(
      expect.stringContaining("status = 'PROCESSED'"),
      [1]
    );
    expect(mockClient.query.mock.calls.at(-1)[0]).toBe("COMMIT");
    expect(mockClient.release).toHaveBeenCalled();
  });

  test("returns zero counts when there are no pending outbox events", async () => {
    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // SELECT pending
      .mockResolvedValueOnce({}); // COMMIT

    const controller = createOutboxPublisherController({
      pool: mockPool,
      redis: mockRedis,
    });

    const result = await controller.publishPendingEvents();

    expect(result).toEqual({ published: 0, failed: 0 });
    expect(mockRedis.rpush).not.toHaveBeenCalled();
  });

  test("increments attempts and keeps PENDING when Redis push fails below maxAttempts", async () => {
    const pendingRows = [
      {
        id: 2,
        aggregate_type: "booking",
        aggregate_id: "43",
        event_type: "BOOKING_CANCELLED",
        payload: { bookingId: 43 },
        attempts: 1,
        created_at: "2026-12-11T10:00:00.000Z",
      },
    ];

    mockRedis.rpush.mockRejectedValueOnce(new Error("Redis unavailable"));
    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: pendingRows }) // SELECT pending
      .mockResolvedValueOnce({ rows: [] }) // UPDATE attempts
      .mockResolvedValueOnce({}); // COMMIT

    const controller = createOutboxPublisherController({
      pool: mockPool,
      redis: mockRedis,
      maxAttempts: 5,
    });

    const result = await controller.publishPendingEvents();

    expect(result).toEqual({ published: 0, failed: 1 });
    expect(mockClient.query).toHaveBeenCalledWith(
      expect.stringContaining("attempts = attempts + 1"),
      ["PENDING", 2]
    );
  });

  test("marks event as FAILED when attempts reach maxAttempts", async () => {
    const pendingRows = [
      {
        id: 3,
        aggregate_type: "booking",
        aggregate_id: "44",
        event_type: "BOOKING_CREATED",
        payload: { bookingId: 44 },
        attempts: 4,
        created_at: "2026-12-11T10:00:00.000Z",
      },
    ];

    mockRedis.rpush.mockRejectedValueOnce(new Error("Redis down"));
    mockClient.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: pendingRows }) // SELECT pending
      .mockResolvedValueOnce({ rows: [] }) // UPDATE status = 'FAILED'
      .mockResolvedValueOnce({}); // COMMIT

    const controller = createOutboxPublisherController({
      pool: mockPool,
      redis: mockRedis,
      maxAttempts: 5,
    });

    const result = await controller.publishPendingEvents();

    expect(result).toEqual({ published: 0, failed: 1 });
    expect(mockClient.query).toHaveBeenCalledWith(
      expect.stringContaining("attempts = attempts + 1"),
      ["FAILED", 3]
    );
  });

  test("polls the outbox table every 5000ms when started and stops cleanly", async () => {
    jest.useFakeTimers();
    mockClient.query.mockResolvedValue({ rows: [] });

    const controller = createOutboxPublisherController({
      pool: mockPool,
      redis: mockRedis,
    });

    controller.start();
    await jest.advanceTimersByTimeAsync(5000);
    expect(mockPool.connect).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(5000);
    expect(mockPool.connect).toHaveBeenCalledTimes(2);

    controller.stop();
    await jest.advanceTimersByTimeAsync(5000);
    expect(mockPool.connect).toHaveBeenCalledTimes(2);
  });
});
