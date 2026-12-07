const test = require("node:test");
const assert = require("node:assert/strict");
const { loadConfig } = require("../src/config");

const goodEnv = { DB_HOST: "db", DB_USER: "kopitiam", DB_PASSWORD: "x", DB_NAME: "kopitiam" };

test("config: valid env loads with default ports", () => {
  const config = loadConfig(goodEnv);
  assert.equal(config.port, 3000);
  assert.equal(config.db.port, 5432);
});

test("config: missing DB_PASSWORD fails with a clear message", () => {
  const env = { ...goodEnv, DB_PASSWORD: "" };
  assert.throws(() => loadConfig(env), /Missing required environment variable\(s\): DB_PASSWORD/);
});

test("config: malformed PORT fails with a clear message", () => {
  assert.throws(() => loadConfig({ ...goodEnv, PORT: "abc" }), /PORT must be a whole number/);
});
