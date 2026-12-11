import express from "express";
import cors from "cors";
import { getDefaultServices, getProxyRoutes } from "./config/services.js";
import { createServiceProxy } from "./middleware/proxyFactory.js";
import { createHealthController } from "./controllers/healthController.js";

export function createApp({ services = getDefaultServices() } = {}) {
  const app = express();
  app.use(cors());

  const healthController = createHealthController(services);
  app.get("/health", healthController.getHealth);
  app.get("/health/services", healthController.getServicesHealth);

  for (const route of getProxyRoutes(services)) {
    app.use(createServiceProxy(route));
  }

  app.use((_req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  return app;
}
