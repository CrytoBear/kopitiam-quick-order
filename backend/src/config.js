// Reads all settings from environment variables. Nothing secret is hardcoded.
const REQUIRED = ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"];

function toPort(value, name, fallback) {
  const raw = value === undefined || value === "" ? fallback : value;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be a whole number between 1 and 65535, got "${value}"`);
  }
  return port;
}

function loadConfig(env = process.env) {
  const missing = REQUIRED.filter((key) => !env[key] || String(env[key]).trim() === "");
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}. Copy .env.example to .env and fill them in.`
    );
  }
  return {
    port: toPort(env.PORT, "PORT", 3000),
    db: {
      host: env.DB_HOST,
      port: toPort(env.DB_PORT, "DB_PORT", 5432),
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
    },
  };
}

// `npm run check-config` runs this file directly and fails fast on bad config.
if (require.main === module) {
  try {
    loadConfig();
    console.log("Config OK: all required environment variables are set.");
  } catch (err) {
    console.error(`CONFIG ERROR: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { loadConfig, REQUIRED };
