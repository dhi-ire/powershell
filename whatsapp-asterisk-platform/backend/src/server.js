// Phase 1 server: only a health check and a list of loaded companies (no secrets shown).
import http from "node:http";
import { loadCompanies, defaultPaths } from "./config.js";

export function createServer({ companiesDir, schemaPath }) {
  const { companies, errors } = loadCompanies(companiesDir, schemaPath);
  const startedOk = errors.length === 0;

  return http.createServer((req, res) => {
    if (req.url === "/health") {
      const body = {
        status: startedOk ? "ok" : "bad_company_settings",
        companies: companies.map((c) => c.company_id),
        problems: errors,
      };
      res.writeHead(startedOk ? 200 : 503, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
      return;
    }
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  });
}

// Start the server only when this file is run directly (not when tests import it).
if (process.argv[1] && process.argv[1].endsWith("server.js")) {
  const port = Number(process.env.PORT || 3000);
  const server = createServer(defaultPaths);
  server.listen(port, () => console.log(`Backend listening on port ${port}`));
}
