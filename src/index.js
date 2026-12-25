const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    // run_worker_first: ["/api/*"] guarantees API routes always reach this handler.
    if (pathname.startsWith("/api/")) {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }

      if (pathname === "/api/health" && request.method === "GET") {
        return json({
          ok: true,
          environment: env.APP_ENV ?? "production",
          colo: request.cf?.colo ?? "local",
          timestamp: new Date().toISOString(),
        });
      }

      if (pathname === "/api/echo" && request.method === "POST") {
        let body;
        try {
          body = await request.json();
        } catch {
          return json({ error: "Request body must be valid JSON" }, 400);
        }
        return json({ echo: body, receivedAt: new Date().toISOString() });
      }

      if (pathname === "/api/build" && request.method === "GET") {
        const asset = await env.ASSETS.fetch(new URL("/build-info.json", request.url));
        if (!asset.ok) {
          return json({ error: "build-info.json missing; run npm run build" }, 404);
        }
        const info = await asset.json();
        return json({ ...info, colo: request.cf?.colo ?? "local" });
      }

      return json({ error: "Not Found", path: pathname }, 404);
    }

    // Everything else is served from the static assets binding.
    return env.ASSETS.fetch(request);
  },
};
