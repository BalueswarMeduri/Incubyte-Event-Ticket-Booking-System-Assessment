import crypto from "crypto";
import { parsePositiveInt } from "../utils/validation.js";
import { acquireEventLock, releaseEventLock } from "../utils/redisLock.js";
import { withTransaction } from "../utils/transaction.js";
import { insertOutboxEvent } from "../repositories/outboxRepository.js";

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function computeRequestHash(eventId, tickets) {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify({ eventId, tickets }))
    .digest("hex");
}

export function createBookingController(pool, redis) {
  async function bookTickets(req, res) {
    const eventId = parsePositiveInt(req.params.id);
    const tickets = parsePositiveInt(req.body?.tickets);
    if (!eventId || !tickets) {
      return res
        .status(400)
        .json({ error: "Valid event ID and positive integer tickets are required" });
    }

    const userId = req.user.id;
    const idempotencyKey = req.get("Idempotency-Key")?.trim() || null;
    const requestHash = computeRequestHash(eventId, tickets);

    const lock = await acquireEventLock(redis, eventId);
    if (!lock.acquired) {
      return res.status(409).json({
        error: "Event is currently being booked by another request, please retry",
      });
    }

    try {
      const outcome = await withTransaction(pool, async (client) => {
        if (idempotencyKey) {
          const existingIdem = await client.query(
            "SELECT * FROM bookings WHERE user_id = $1 AND idempotency_key = $2",
            [userId, idempotencyKey]
          );
          if (existingIdem.rows.length > 0) {
            const existing = existingIdem.rows[0];
            if (existing.request_hash !== requestHash) {
              throw new HttpError(
                409,
                "Idempotency key reused with a different request payload"
              );
            }
            return { status: 200, body: { booking: existing, idempotent: true } };
          }
        }

        const duplicateBooking = await client.query(
          `SELECT id FROM bookings
           WHERE user_id = $1 AND event_id = $2 AND status = 'CONFIRMED'`,
          [userId, eventId]
        );
        if (duplicateBooking.rows.length > 0) {
          throw new HttpError(
            409,
            "You already have a confirmed booking for this event"
          );
        }

        const updatedEvent = await client.query(
          `UPDATE events
           SET available_seats = available_seats - $1,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $2 AND available_seats >= $1
           RETURNING id, name, ticket_price, available_seats`,
          [tickets, eventId]
        );

        if (updatedEvent.rows.length === 0) {
          const eventCheck = await client.query(
            "SELECT id, available_seats FROM events WHERE id = $1",
            [eventId]
          );
          if (eventCheck.rows.length === 0) {
            throw new HttpError(404, "Event not found");
          }
          throw new HttpError(409, "Not enough seats available");
        }

        const event = updatedEvent.rows[0];
        const ticketPrice = Number(event.ticket_price);
        const totalPrice = Number((ticketPrice * tickets).toFixed(2));

        const insertedBooking = await client.query(
          `INSERT INTO bookings
            (user_id, event_id, tickets, ticket_price, total_price, status, idempotency_key, request_hash)
           VALUES ($1, $2, $3, $4, $5, 'CONFIRMED', $6, $7)
           RETURNING *`,
          [userId, eventId, tickets, ticketPrice, totalPrice, idempotencyKey, requestHash]
        );

        const booking = insertedBooking.rows[0];

        await insertOutboxEvent(client, {
          aggregateType: "booking",
          aggregateId: booking.id,
          eventType: "BOOKING_CREATED",
          payload: {
            bookingId: booking.id,
            userId,
            userEmail: req.user.email,
            eventId,
            eventName: event.name,
            tickets,
            totalPrice: booking.total_price,
          },
        });

        return { status: 201, body: { booking } };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      if (err instanceof HttpError) {
        return res.status(err.status).json({ error: err.message });
      }
      if (err.code === "23505" && idempotencyKey) {
        return res.status(409).json({ error: "Duplicate idempotent request" });
      }
      return res.status(500).json({ error: "Internal server error" });
    } finally {
      await releaseEventLock(redis, lock.lockKey, lock.token);
    }
  }

  return { bookTickets };
}
