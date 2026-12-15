const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const sql = require("mssql");

const REQUIRED_ENV = ["DB_SERVER", "DB_NAME", "DB_USER", "DB_PASSWORD"];

const getMissingEnv = () => REQUIRED_ENV.filter((key) => !process.env[key]);

const buildConfig = () => {
  const missing = getMissingEnv();
  if (missing.length) {
    throw new Error(
      `Missing database environment variables: ${missing.join(", ")}`
    );
  }
  return {
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: parseInt(process.env.DB_PORT || "1433", 10),
    connectionTimeout: parseInt(
      process.env.DB_CONNECTION_TIMEOUT_MS || "30000",
      10
    ),
    requestTimeout: 60000,
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
    options: {
      encrypt: true,
      trustServerCertificate: process.env.DB_TRUST_SERVER_CERT !== "false",
    },
  };
};

let poolPromise = null;

// Lazily creates one shared pool. A failed connection is not cached, so the
// next request retries instead of the server being stuck in a broken state.
const getPool = () => {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(buildConfig())
      .connect()
      .catch((err) => {
        poolPromise = null;
        throw err;
      });
  }
  return poolPromise;
};

module.exports = { sql, getPool, getMissingEnv };
