import express from "express";
import cors from "cors";
import { createProxyMiddleware } from "http-proxy-middleware";

function getDefaultServices() {
  return {
    auth: process.env.AUTH_SERVICE_URL || "http://localhost:2000",
    booking: process.env.BOOKING_SERVICE_URL || "http://localhost:2001",
    notification: process.env.NOTIFICATION_SERVICE_URL || "http://localhost:2002",
  };
}

function buildProxy({ pathFilter, target, serviceName }) {
  return createProxyMiddleware({
    pathFilter,
    target,
    changeOrigin: true,
    on: {
      error(_err, _req, res) {
        if (!res.headersSent) {
          res.status(502).json({
            error: "Upstream service unavailable",
            service: serviceName,
          });
        }
      },
    },
  });
}

export function createApp({ services = getDefaultServices() } = {}) {
  const app = express();
  app.use(cors());

  app.use(
    buildProxy({
      pathFilter: "/api/auth",
      target: services.auth,
      serviceName: "auth-service",
    })
  );

  app.use(
    buildProxy({
      pathFilter: ["/api/events", "/api/bookings"],
      target: services.booking,
      serviceName: "booking-service",
    })
  );

  app.use((_req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  return app;
}
