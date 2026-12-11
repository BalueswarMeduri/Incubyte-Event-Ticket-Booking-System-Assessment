import { createEventRepository } from "../repositories/eventRepository.js";
import {
  parsePositiveInt,
  validateCreateEventPayload,
} from "../utils/validation.js";

const UPDATABLE_FIELDS = [
  "event_code",
  "name",
  "venue",
  "category",
  "event_date",
  "ticket_price",
];

export function createEventController(pool) {
  const events = createEventRepository(pool);

  async function createEvent(req, res) {
    try {
      const { data, error } = validateCreateEventPayload(req.body);
      if (error) {
        return res.status(400).json({ error });
      }
      const event = await events.create(data);
      return res.status(201).json({ event });
    } catch (err) {
      if (err.code === "23505") {
        return res.status(409).json({ error: "Event code already exists" });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  async function listUpcomingEvents(_req, res) {
    try {
      const upcoming = await events.findUpcoming();
      return res.status(200).json({ events: upcoming });
    } catch {
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  async function searchEvents(req, res) {
    try {
      const { name, venue, category, startDate, endDate, minPrice, maxPrice } =
        req.query;

      const parsedMin =
        minPrice !== undefined && minPrice !== "" ? Number(minPrice) : undefined;
      if (parsedMin !== undefined && Number.isNaN(parsedMin)) {
        return res.status(400).json({ error: "Invalid minPrice" });
      }

      const parsedMax =
        maxPrice !== undefined && maxPrice !== "" ? Number(maxPrice) : undefined;
      if (parsedMax !== undefined && Number.isNaN(parsedMax)) {
        return res.status(400).json({ error: "Invalid maxPrice" });
      }

      const matched = await events.search({
        name,
        venue,
        category,
        startDate,
        endDate,
        minPrice: parsedMin,
        maxPrice: parsedMax,
      });

      return res.status(200).json({ events: matched });
    } catch {
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  async function updateEvent(req, res) {
    try {
      const eventId = parsePositiveInt(req.params.id);
      if (!eventId) {
        return res.status(400).json({ error: "Invalid event ID" });
      }

      const fields = {};
      for (const field of UPDATABLE_FIELDS) {
        if (req.body?.[field] !== undefined) {
          fields[field] = req.body[field];
        }
      }

      if (Object.keys(fields).length === 0) {
        return res.status(400).json({ error: "No valid fields provided for update" });
      }

      const updated = await events.updateById(eventId, fields);
      if (!updated) {
        return res.status(404).json({ error: "Event not found" });
      }

      return res.status(200).json({ event: updated });
    } catch (err) {
      if (err.code === "23505") {
        return res.status(409).json({ error: "Event code already exists" });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  async function deleteEvent(req, res) {
    try {
      const eventId = parsePositiveInt(req.params.id);
      if (!eventId) {
        return res.status(400).json({ error: "Invalid event ID" });
      }

      const deleted = await events.deleteById(eventId);
      if (!deleted) {
        return res.status(404).json({ error: "Event not found" });
      }

      return res.status(200).json({ message: "Event deleted", id: deleted.id });
    } catch {
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  async function addSeats(req, res) {
    try {
      const eventId = parsePositiveInt(req.params.id);
      const seats = parsePositiveInt(req.body?.seats);
      if (!eventId || !seats) {
        return res
          .status(400)
          .json({ error: "Valid event ID and positive integer seats are required" });
      }

      const updated = await events.addSeats(eventId, seats);
      if (!updated) {
        return res.status(404).json({ error: "Event not found" });
      }

      return res.status(200).json({ event: updated });
    } catch {
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  return {
    createEvent,
    listUpcomingEvents,
    searchEvents,
    updateEvent,
    deleteEvent,
    addSeats,
  };
}
