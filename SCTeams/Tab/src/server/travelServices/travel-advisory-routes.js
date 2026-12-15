/**
 * Travel Advisory API routes – same endpoints as the full project.
 * Uses travel-advisory-feed.js and an in-memory cache (30 min TTL).
 *
 * Dependencies: express, travel-advisory-feed (and rss-parser for the feed).
 *
 * In your other project:
 *   1. Copy travel-advisory-feed.js and this file.
 *   2. npm install express rss-parser
 *   3. Mount the router:
 *
 *   const express = require('express');
 *   const app = express();
 *   const travelAdvisoryRoutes = require('./travel-advisory-routes');
 *   app.use(express.json());
 *   app.use('/api', travelAdvisoryRoutes);
 *   app.use((err, req, res, next) => {
 *     res.status(500).json({ success: false, error: err.message, requestId: req.headers['x-request-id'] });
 *   });
 *   app.listen(3000);
 *
 * Endpoints (same as original API):
 *   GET  /api/advisories           ?level&country&countryCode&countryCodes&limit&offset&sortBy&sortOrder
 *   GET  /api/advisories/:country
 *   GET  /api/advisories/level/:level
 *   GET  /api/countries
 *   GET  /api/raw
 *   GET  /api/cache/stats
 *   POST /api/cache/refresh
 *   GET  /api/health
 */

const express = require("express");
const router = express.Router();
const travelAdvisory = require("./travel-advisory-feed");

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
let cachedAdvisories = null;
let cacheUpdatedAt = null;

function getRequestId(req) {
  return (
    req.headers["x-request-id"] ||
    `req_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`
  );
}

async function getAdvisoriesData() {
  if (
    cachedAdvisories &&
    cacheUpdatedAt &&
    Date.now() - cacheUpdatedAt < CACHE_TTL_MS
  ) {
    return cachedAdvisories;
  }
  cachedAdvisories = await travelAdvisory.getProcessedAdvisories();
  cacheUpdatedAt = Date.now();
  return cachedAdvisories;
}

function clearCache() {
  cachedAdvisories = null;
  cacheUpdatedAt = null;
}

function applyFilters(advisories, filters) {
  let out = [...advisories];
  if (filters.level) {
    out = out.filter((a) =>
      a.level.toLowerCase().includes(String(filters.level).toLowerCase()),
    );
  }
  if (filters.country) {
    out = out.filter((a) =>
      a.country.toLowerCase().includes(String(filters.country).toLowerCase()),
    );
  }
  if (filters.countryCode) {
    const code = String(filters.countryCode).toLowerCase();
    out = out.filter((a) => a.countryCode.toLowerCase() === code);
  }
  // countryCodes: comma-separated list for server-side filtering by selected countries
  if (filters.countryCodes) {
    const codes = String(filters.countryCodes)
      .split(",")
      .map((c) => c.trim().toUpperCase())
      .filter(Boolean);
    if (codes.length > 0) {
      const codesSet = new Set(codes);
      out = out.filter((a) =>
        codesSet.has(String(a.countryCode || "").toUpperCase()),
      );
    }
  }
  return out;
}

function applySorting(advisories, sortBy, sortOrder) {
  const order = (sortOrder || "desc").toLowerCase();
  const by = (sortBy || "pubDate").toLowerCase();
  const sorted = [...advisories];
  sorted.sort((a, b) => {
    let aVal, bVal;
    if (by === "country") {
      aVal = a.country.toLowerCase();
      bVal = b.country.toLowerCase();
    } else if (by === "level") {
      aVal = a.levelNumber;
      bVal = b.levelNumber;
    } else {
      aVal = new Date(a.pubDate).getTime();
      bVal = new Date(b.pubDate).getTime();
    }
    if (aVal < bVal) return order === "asc" ? -1 : 1;
    if (aVal > bVal) return order === "asc" ? 1 : -1;
    return 0;
  });
  return sorted;
}

// ----- GET /advisories -----
router.get("/advisories", async (req, res, next) => {
  try {
    const maxLimit = req.query.countryCodes ? 500 : 100;
    const limit = Math.min(
      maxLimit,
      Math.max(1, parseInt(req.query.limit, 10) || 50),
    );
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
    const sortBy = ["pubDate", "country", "level"].includes(req.query.sortBy)
      ? req.query.sortBy
      : "pubDate";
    const sortOrder = ["asc", "desc"].includes(req.query.sortOrder)
      ? req.query.sortOrder
      : "desc";

    let advisories = await getAdvisoriesData();
    advisories = applyFilters(advisories, {
      level: req.query.level,
      country: req.query.country,
      countryCode: req.query.countryCode,
      countryCodes: req.query.countryCodes,
    });
    advisories = applySorting(advisories, sortBy, sortOrder);

    const total = advisories.length;
    const data = advisories.slice(offset, offset + limit);

    res.json({
      data,
      pagination: {
        page: Math.floor(offset / limit) + 1,
        all: true,
        total,
      },
      timestamp: new Date().toISOString(),
      requestId: getRequestId(req),
    });
  } catch (err) {
    next(err);
  }
});

// ----- GET /advisories/level/:level (must be before /advisories/:country) -----
router.get("/advisories/level/:level", async (req, res, next) => {
  try {
    const level = req.params.level;
    if (!level || !String(level).trim()) {
      return res.status(400).json({
        success: false,
        error: "Validation failed",
        details: [{ msg: "Level parameter is required" }],
        timestamp: new Date().toISOString(),
        requestId: getRequestId(req),
      });
    }

    const advisories = await getAdvisoriesData();
    const q = String(level).toLowerCase();
    const data = advisories.filter((a) => a.level.toLowerCase().includes(q));

    res.json({
      success: true,
      data,
      message: `Found ${data.length} advisories with level containing "${level}"`,
      timestamp: new Date().toISOString(),
      requestId: getRequestId(req),
    });
  } catch (err) {
    next(err);
  }
});

// ----- GET /advisories/:country -----
// :country is comma-separated country codes (e.g. "AY,AO"). Returns all matching advisories (data always array).
router.get("/advisories/:country", async (req, res, next) => {
  try {
    const countryParam = req.params.country;

    if (!countryParam || !String(countryParam).trim()) {
      return res.status(400).json({
        success: false,
        error: "Validation failed",
        details: [{ msg: "Country parameter is required" }],
        timestamp: new Date().toISOString(),
        requestId: getRequestId(req),
      });
    }

    const advisories = await getAdvisoriesData();
    const codesSet = new Set(
      String(countryParam)
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean),
    );
    const data = advisories.filter((a) =>
      codesSet.has(String(a.countryCode || "")),
    );

    const result = {
      success: true,
      data,
      message:
        data.length > 0
          ? data.length === 1
            ? `Advisory found for ${data[0].country}`
            : `Advisories found for ${data.length} countries`
          : `No advisory found for "${countryParam}". Please check the country code(s) and try again.`,
      timestamp: new Date().toISOString(),
      requestId: getRequestId(req),
    };

    if (data.length === 0) return res.status(404).json(result);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// ----- GET /countries -----
router.get("/countries", async (req, res, next) => {
  try {
    const advisories = await getAdvisoriesData();
    const countries = advisories
      .map((a) => ({ name: a.country, code: a.countryCode, level: a.level }))
      .sort((a, b) => a.name.localeCompare(b.name));

    res.json({
      success: true,
      data: { countries },
      message: `Found ${countries.length} countries with travel advisories`,
      timestamp: new Date().toISOString(),
      requestId: getRequestId(req),
    });
  } catch (err) {
    next(err);
  }
});

// ----- GET /raw -----
router.get("/raw", async (req, res, next) => {
  try {
    const advisories = await getAdvisoriesData();
    const rawData = advisories.slice(0, 100).map((adv) => ({
      country: adv.country,
      countryCode: adv.countryCode,
      level: adv.level,
      levelNumber: adv.levelNumber,
      title: adv.title,
      summary: adv.summary,
      restrictions: adv.restrictions,
      recommendations: (adv.recommendations || []).slice(0, 5),
      link: adv.link,
      lastUpdated: adv.lastUpdated,
    }));

    res.json({
      success: true,
      data: rawData,
      message: `Raw data for ${rawData.length} countries`,
      timestamp: new Date().toISOString(),
      requestId: getRequestId(req),
    });
  } catch (err) {
    next(err);
  }
});

// ----- GET /cache/stats -----
router.get("/cache/stats", (req, res) => {
  const lastUpdated = cacheUpdatedAt
    ? new Date(cacheUpdatedAt).toISOString()
    : null;
  const ageSec = cacheUpdatedAt ? (Date.now() - cacheUpdatedAt) / 1000 : null;
  const remainingTTL =
    cachedAdvisories && cacheUpdatedAt
      ? Math.max(0, CACHE_TTL_MS / 1000 - ageSec)
      : 0;

  res.json({
    success: true,
    data: {
      keys: cachedAdvisories ? ["travel_advisories", "last_updated"] : [],
      count: cachedAdvisories ? cachedAdvisories.length : 0,
      lastUpdated,
      remainingTTL,
      isDataStale:
        !cachedAdvisories ||
        !cacheUpdatedAt ||
        Date.now() - cacheUpdatedAt >= CACHE_TTL_MS,
    },
    message: "Cache statistics retrieved successfully",
    timestamp: new Date().toISOString(),
    requestId: getRequestId(req),
  });
});

// ----- POST /cache/refresh -----
router.post("/cache/refresh", async (req, res, next) => {
  try {
    clearCache();
    const advisories = await getAdvisoriesData();

    res.json({
      success: true,
      data: true,
      message: `Cache refreshed successfully with ${advisories.length} advisories`,
      timestamp: new Date().toISOString(),
      requestId: getRequestId(req),
    });
  } catch (err) {
    next(err);
  }
});

// ----- GET /health -----
router.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "Travel Advisory API is healthy",
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || "1.0.0",
    uptime: process.uptime(),
    requestId: getRequestId(req),
  });
});

module.exports = router;
