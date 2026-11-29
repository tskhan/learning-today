/* A stand-in for Resend's batch endpoint, so browser tests never reach the real service.
   Playwright starts it for every run (playwright.config.ts) and points the dev server at it.

   POST /emails/batch       records the emails (or fails once after POST /control/fail-next)
   GET  /emails             everything recorded so far, oldest first
   DELETE /emails           forget everything
   GET  /                   health check */
import { createServer } from "node:http";

const PORT = Number(process.env.RESEND_STANDIN_PORT ?? 54399);
let emails = [];
let failNext = false;

createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const json = (status, data) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
    if (req.method === "POST" && req.url === "/emails/batch") {
      if (failNext) {
        failNext = false;
        return json(500, { message: "test failure" });
      }
      emails.push(...JSON.parse(body));
      return json(200, { data: [] });
    }
    if (req.method === "POST" && req.url === "/control/fail-next") {
      failNext = true;
      return json(200, {});
    }
    if (req.method === "GET" && req.url === "/emails") return json(200, emails);
    if (req.method === "DELETE" && req.url === "/emails") {
      emails = [];
      failNext = false;
      return json(200, {});
    }
    if (req.method === "GET" && req.url === "/") return json(200, { ok: true });
    json(404, {});
  });
}).listen(PORT, "127.0.0.1");
