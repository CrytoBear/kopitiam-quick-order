const { loadConfig } = require("./config");
const { createPool, waitForDb } = require("./db");
const { createApp } = require("./app");

async function main() {
  let config;
  try {
    config = loadConfig();
  } catch (err) {
    console.error(`CONFIG ERROR: ${err.message}`);
    process.exit(1);
  }

  const pool = createPool(config.db);
  await waitForDb(pool);
  console.log(`[db] connected to ${config.db.host}:${config.db.port}/${config.db.database}`);

  const app = createApp(pool);
  const server = app.listen(config.port, () => {
    console.log(`Kopitiam Quick-Order API listening on port ${config.port}`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => pool.end().then(() => process.exit(0)));
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err) => {
  console.error(`Fatal startup error: ${err.message}`);
  process.exit(1);
});
