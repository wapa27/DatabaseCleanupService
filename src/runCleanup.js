import pg from "pg";
import {
  resolveConnectionString,
  resolvePgSsl,
  stripSslQueryParamsFromConnectionString,
} from "./dbConfig.js";
import { SITES } from "./sites.js";

const { Client } = pg;

/**
 * Runs the configured cleanup statement against each site (shared PROD_HOST or per-site URL).
 * @param {{ sql: string; logger?: Pick<Console, "info" | "warn" | "error"> }} opts
 */
export async function runCleanup(opts) {
  const log = opts.logger ?? console;
  const sql = opts.sql.trim();
  if (!sql) {
    throw new Error("CLEANUP_SQL is empty");
  }

  const results = [];
  const ssl = resolvePgSsl();

  for (const site of SITES) {
    const resolved = resolveConnectionString(site);

    if (!resolved.connectionString) {
      log.warn(`[${site}] skip: ${resolved.skipReason}`);
      results.push({ site, ok: false, skipped: true, reason: resolved.skipReason });
      continue;
    }

    const connectionString = ssl
      ? stripSslQueryParamsFromConnectionString(resolved.connectionString)
      : resolved.connectionString;

    const client = new Client({
      connectionString,
      ...(ssl && { ssl }),
    });
    const started = Date.now();

    try {
      await client.connect();
      await client.query(sql);
      const ms = Date.now() - started;
      log.info(`[${site}] ok (${ms}ms)`);
      results.push({ site, ok: true, ms });
    } catch (err) {
      const ms = Date.now() - started;
      log.error(`[${site}] error (${ms}ms):`, err.message);
      results.push({ site, ok: false, ms, error: err.message });
    } finally {
      await client.end().catch(() => {});
    }
  }

  return results;
}
