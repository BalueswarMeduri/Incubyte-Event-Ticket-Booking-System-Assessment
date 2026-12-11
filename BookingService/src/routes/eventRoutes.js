import { Router } from "express";
import { authenticate, requireAdmin } from "../middleware/authMiddleware.js";
import { createEventController } from "../controllers/eventController.js";
import { createBookingController } from "../controllers/bookingController.js";

export function createEventRouter(pool, redis) {
  const router = Router();
  const eventController = createEventController(pool);
  const bookingController = createBookingController(pool, redis);

  router.use(authenticate);

  router.get("/", eventController.listUpcomingEvents);
  router.get("/search", eventController.searchEvents);
  router.post("/", requireAdmin, eventController.createEvent);
  router.put("/:id", requireAdmin, eventController.updateEvent);
  router.delete("/:id", requireAdmin, eventController.deleteEvent);
  router.post("/:id/add-seats", requireAdmin, eventController.addSeats);
  router.post("/:id/book", bookingController.bookTickets);

  return router;
}
