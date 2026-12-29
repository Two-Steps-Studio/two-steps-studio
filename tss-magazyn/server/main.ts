import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";
import { Db } from "./db.ts";

const config = readConfig(process.env);
mkdirSync(config.dataDir, { recursive: true });
const app = createApp(config, new Db(join(config.dataDir, "magazyn.db")));

const clean = () => {
  try { app.files.clean(); } catch (error) { console.error("[clean]", error); }
};
clean();
setInterval(clean, 6 * 3600_000).unref();

// requestTimeout: a 32 MB piece over a slow home connection takes minutes.
const server = createServer({ requestTimeout: 15 * 60_000 }, app.handle);
server.listen(config.port, () => console.log(`Magazyn: ${config.url} (port ${config.port})`));
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
