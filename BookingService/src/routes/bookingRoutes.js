import { Router } from "express";
import { authenticate } from "../middleware/authMiddleware.js";
import { createBookingController } from "../controllers/bookingController.js";

export function createBookingRouter(pool, redis) {
  const router = Router();
  const controller = createBookingController(pool, redis);

  router.use(authenticate);

  router.get("/me", controller.getMyBookings);
  router.post("/:id/cancel", controller.cancelBooking);

  return router;
}
