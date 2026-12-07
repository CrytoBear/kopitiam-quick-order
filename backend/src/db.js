const { Pool } = require("pg");

function createPool(dbConfig) {
  const pool = new Pool({ ...dbConfig, max: 10 });
  // Without this, a stopped database would crash the whole API process.
  pool.on("error", (err) => console.error(`[db] connection error: ${err.message}`));
  return pool;
}

async function waitForDb(pool, { retries = 15, delayMs = 2000 } = {}) {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await pool.query("SELECT 1");
      return;
    } catch (err) {
      console.warn(`[db] not ready (attempt ${attempt}/${retries}): ${err.message}`);
      if (attempt === retries) throw err;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

module.exports = { createPool, waitForDb };
