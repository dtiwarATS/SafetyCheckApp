const path = require("path");
const fs = require("fs");
const express = require("express");
const cookieParser = require("cookie-parser");
const {
  auth,
  getAuthConfigProblems,
  getMissingMarketplaceEnv,
  getMissingSmtpEnv,
  getWebhookTestMode,
} = require("./config");
const { getMissingEnv } = require("./db");

// Without these settings the license APIs could not be protected, so do not start at all.
const authProblems = getAuthConfigProblems();
if (authProblems.length) {
  console.error(`Portal sign-in is not configured: ${authProblems.join("; ")}. Refusing to start.`);
  process.exit(1);
}

const routes = require("./routes");
const authRoutes = require("./authRoutes");

const app = express();
const PORT = process.env.PORT || 3001;
const BUILD_DIR = path.join(__dirname, "..", "build");

app.disable("x-powered-by");
// Azure App Service sits behind a proxy; needed for the rate limiter to see client IPs.
app.set("trust proxy", 1);
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    // Keeps the one-time ?code= out of Referer headers.
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
  });
  next();
});
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser(auth.sessionSecret));

app.get("/health", (req, res) => {
  // Public endpoint: only says whether the service is usable, not which settings are missing.
  const ok = getMissingEnv().length === 0;
  res.status(ok ? 200 : 503).json({ status: ok ? "ok" : "unavailable" });
});

// Same path the old AnnounceBotService used for the marketplace webhook.
app.post("/managesafetybotsubscriptionwebhook", routes.webhookHandler);
app.use("/api", authRoutes);
app.use("/api", routes);
app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

if (fs.existsSync(BUILD_DIR)) {
  app.use(express.static(BUILD_DIR));
  // Single page app fallback (everything that is not an API call).
  app.get("*", (req, res) => res.sendFile(path.join(BUILD_DIR, "index.html")));
}

app.listen(PORT, () => {
  const missing = getMissingEnv();
  console.log(`Safety Check subscription server listening on port ${PORT}`);
  if (missing.length) {
    console.warn(`Database not configured. Missing: ${missing.join(", ")}`);
  }
  const mpMissing = getMissingMarketplaceEnv();
  if (mpMissing.length) {
    console.warn(`Marketplace not configured. Missing: ${mpMissing.join(", ")}`);
  }
  const smtpMissing = getMissingSmtpEnv();
  if (smtpMissing.length) {
    console.warn(`Admin email not configured. Missing: ${smtpMissing.join(", ")}`);
  }
  const testMode = getWebhookTestMode();
  if (testMode.enabled) {
    console.warn("WEBHOOK TEST MODE is ON: webhook events are NOT verified with Microsoft.");
  } else if (testMode.refused) {
    console.warn(
      `WEBHOOK_TEST_MODE ignored: DB_NAME does not contain "${testMode.pattern}". Full verification stays on.`
    );
  }
});
