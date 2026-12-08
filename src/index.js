import "dotenv/config";
import cron from "node-cron";
import { runCleanup } from "./runCleanup.js";

const schedule = process.env.CRON_SCHEDULE ?? "0 2 * * *";
const sql = process.env.CLEANUP_SQL ?? "CALL cleanup_map_tables()";
const timezone = process.env.CRON_TIMEZONE;

function tick() {
  const label = new Date().toISOString();
  console.info(`--- cleanup run @ ${label} ---`);
  runCleanup({ sql }).catch((err) => {
    console.error("cleanup run failed:", err);
  });
}

if (!cron.validate(schedule)) {
  console.error(`Invalid CRON_SCHEDULE: ${schedule}`);
  process.exit(1);
}

const options = timezone ? { timezone } : {};
cron.schedule(schedule, tick, options);

console.info(`Scheduler started: ${schedule}${timezone ? ` (${timezone})` : ""}`);
console.info(`Statement: ${sql}`);

// Optional first run shortly after start (set RUN_ON_START=true)
if (process.env.RUN_ON_START === "true") {
  tick();
}
