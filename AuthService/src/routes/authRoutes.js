import { Router } from "express";
import { createAuthController } from "../controllers/authController.js";
import { authenticate } from "../middleware/authMiddleware.js";

export function createAuthRouter(pool) {
  const router = Router();
  const controller = createAuthController(pool);

  router.post("/register", controller.register);
  router.post("/login", controller.login);
  router.get("/me", authenticate, controller.getMe);

  return router;
}
