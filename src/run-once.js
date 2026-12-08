import "dotenv/config";
import { runCleanup } from "./runCleanup.js";

const sql = process.env.CLEANUP_SQL ?? "CALL cleanup_map_tables()";

runCleanup({ sql })
  .then((results) => {
    const failed = results.filter((r) => !r.ok && !r.skipped);
    if (failed.length > 0) {
      process.exitCode = 1;
    }
  })
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
