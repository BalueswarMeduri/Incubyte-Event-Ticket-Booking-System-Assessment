async function probeService(url) {
  try {
    const res = await fetch(`${url}/health`, {
      signal: AbortSignal.timeout(2000),
    });
    return res.ok ? "up" : "down";
  } catch {
    return "down";
  }
}

export function createHealthController(services) {
  function getHealth(_req, res) {
    res.status(200).json({ status: "ok", service: "api-gateway" });
  }

  async function getServicesHealth(_req, res) {
    const [auth, booking, notification] = await Promise.all([
      probeService(services.auth),
      probeService(services.booking),
      probeService(services.notification),
    ]);

    const allUp = auth === "up" && booking === "up" && notification === "up";
    res.status(allUp ? 200 : 503).json({
      status: allUp ? "ok" : "degraded",
      services: { auth, booking, notification },
    });
  }

  return { getHealth, getServicesHealth };
}
