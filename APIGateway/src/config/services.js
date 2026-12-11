export function getDefaultServices() {
  return {
    auth: process.env.AUTH_SERVICE_URL || "http://localhost:2000",
    booking: process.env.BOOKING_SERVICE_URL || "http://localhost:2001",
    notification: process.env.NOTIFICATION_SERVICE_URL || "http://localhost:2002",
  };
}

export function getProxyRoutes(services) {
  return [
    {
      pathFilter: "/api/auth",
      target: services.auth,
      serviceName: "auth-service",
    },
    {
      pathFilter: ["/api/events", "/api/bookings"],
      target: services.booking,
      serviceName: "booking-service",
    },
  ];
}
