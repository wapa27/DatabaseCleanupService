import fs from "fs";
import path from "path";
import { envKeyForSite } from "./sites.js";

const DEFAULT_CA_PATH = path.join(process.cwd(), "ca-certificate.crt");

function loadCaPem(caRaw) {
  if (
    caRaw.includes("BEGIN CERTIFICATE") ||
    caRaw.includes("BEGIN TRUSTED CERTIFICATE")
  ) {
    return caRaw;
  }
  return fs.readFileSync(caRaw, "utf8");
}

/**
 * Remove TLS query params so `pg` does not parse `ssl: {}` from the URL and overwrite an explicit `ssl` option.
 * @param {string} connectionString
 */
export function stripSslQueryParamsFromConnectionString(connectionString) {
  try {
    const u = new URL(connectionString);
    for (const key of ["sslmode", "ssl", "sslrootcert", "sslcert", "sslkey"]) {
      u.searchParams.delete(key);
    }
    let out = u.toString();
    if (out.endsWith("?")) {
      out = out.slice(0, -1);
    }
    return out;
  } catch {
    return connectionString;
  }
}

/**
 * SSL options for `pg` Client (DigitalOcean and similar: CA not in Node's default store).
 *
 * Order: `DB_SSL_CA` (path or PEM) → repo file `ca-certificate.crt` if present → `DB_SSL_REJECT_UNAUTHORIZED=false`.
 */
export function resolvePgSsl() {
  const caRaw = process.env.DB_SSL_CA?.trim();
  if (caRaw) {
    const ca = loadCaPem(caRaw);
    return { ca, rejectUnauthorized: true };
  }
  if (fs.existsSync(DEFAULT_CA_PATH)) {
    const ca = fs.readFileSync(DEFAULT_CA_PATH, "utf8");
    return { ca, rejectUnauthorized: true };
  }
  if (process.env.DB_SSL_REJECT_UNAUTHORIZED === "false") {
    return { rejectUnauthorized: false };
  }
  return undefined;
}

/**
 * Connection for each site: optional `DATABASE_URL_<SITE>` override, else built from `PROD_HOST` + `DB_*`.
 * @param {string} site
 * @returns {{ connectionString: string; source: "override" | "shared" } | { connectionString: null; skipReason: string }}
 */
export function resolveConnectionString(site) {
  const overrideKey = envKeyForSite(site);
  const override = process.env[overrideKey]?.trim();
  if (override) {
    return { connectionString: override, source: "override" };
  }

  const host = process.env.PROD_HOST?.trim();
  const user = process.env.DB_CLEANUP_USER?.trim();
  const port = (process.env.DB_PORT ?? "25060").trim();
  const dbNameEnv = process.env[`DB_NAME_${site.toUpperCase()}`]?.trim();
  const database = dbNameEnv || site;

  if (!host) {
    return {
      connectionString: null,
      skipReason: `set ${overrideKey} or PROD_HOST`,
    };
  }
  if (!user) {
    return {
      connectionString: null,
      skipReason: "DB_CLEANUP_USER is required when using PROD_HOST",
    };
  }
  if (process.env.DB_CLEANUP_PASSWORD === undefined) {
    return {
      connectionString: null,
      skipReason: "DB_CLEANUP_PASSWORD must be set when using PROD_HOST (can be empty)",
    };
  }

  const password = process.env.DB_CLEANUP_PASSWORD;
  const encUser = encodeURIComponent(user);
  const encPass = encodeURIComponent(password);
  const encDb = encodeURIComponent(database);
  // No `sslmode` here — TLS is applied via `Client({ ssl: resolvePgSsl() })` so CA / rejectUnauthorized are not
  // overwritten by pg-connection-string (it merges parsed URL after your options and would replace `ssl`).
  const url = `postgresql://${encUser}:${encPass}@${host}:${port}/${encDb}`;
  return { connectionString: url, source: "shared" };
}
