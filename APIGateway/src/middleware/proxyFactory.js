import { createProxyMiddleware } from "http-proxy-middleware";

export function createServiceProxy({ pathFilter, target, serviceName }) {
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
