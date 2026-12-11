import { Router } from "express";
import { authenticate, requireAdmin } from "../middleware/authMiddleware.js";
import { createEventController } from "../controllers/eventController.js";

export function createEventRouter(pool) {
  const router = Router();
  const controller = createEventController(pool);

  router.use(authenticate);

  router.get("/", controller.listUpcomingEvents);
  router.get("/search", controller.searchEvents);
  router.post("/", requireAdmin, controller.createEvent);
  router.put("/:id", requireAdmin, controller.updateEvent);
  router.delete("/:id", requireAdmin, controller.deleteEvent);

  return router;
}
