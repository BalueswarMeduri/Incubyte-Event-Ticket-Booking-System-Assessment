import { Router } from "express";
import { createAuthController } from "../controllers/authController.js";

export function createAuthRouter(pool) {
  const router = Router();
  const controller = createAuthController(pool);

  router.post("/register", controller.register);
  router.post("/login", controller.login);

  return router;
}
