import express from "express";
import cors from "cors";
import { getDefaultServices, getProxyRoutes } from "./config/services.js";
import { createServiceProxy } from "./middleware/proxyFactory.js";

export function createApp({ services = getDefaultServices() } = {}) {
  const app = express();
  app.use(cors());

  for (const route of getProxyRoutes(services)) {
    app.use(createServiceProxy(route));
  }

  app.use((_req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  return app;
}
