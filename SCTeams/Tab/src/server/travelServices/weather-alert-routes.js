/**
 * Weather Alerts API – proxy to Microsoft Azure Maps Weather API.
 * Mounted at root; endpoint: GET /weather/alerts?coords=lat1,lon1|lat2,lon2|...
 *
 * Each result includes `queryCoords` (array of "lat,lon" strings) for the
 * coordinate queries that returned it, so the client can map alerts back to
 * specific saved cities instead of filtering by country alone.
 */

const express = require("express");

// Azure Maps credentials come from App Service settings / .env
const AZURE_MAPS_SUBSCRIPTION_KEY = process.env.AZURE_MAPS_SUBSCRIPTION_KEY;
const AZURE_MAPS_CLIENT_ID = process.env.AZURE_MAPS_CLIENT_ID;
const axios = require("axios");
const router = express.Router();

const AZURE_WEATHER_BASE =
  "https://atlas.microsoft.com/weather/severe/alerts/json";

function getRequestId(req) {
  return (
    req.headers["x-request-id"] ||
    `req_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`
  );
}

async function fetchWeatherAlertsForCoords(latLon, language) {
  const response = await axios.get(AZURE_WEATHER_BASE, {
    params: {
      "api-version": "1.1",
      query: latLon,
      details: true,
      ...(language ? { language } : {}),
      "x-ms-client-id": AZURE_MAPS_CLIENT_ID,
      "subscription-key": AZURE_MAPS_SUBSCRIPTION_KEY,
    },
    timeout: 15000,
  });
  const results = response.data?.results || [];
  return results;
}

// ----- GET /weather/alerts -----
router.get("/weather/alerts", async (req, res, next) => {
  try {
    const coordsParam = req.query.coords || "";
    const language = String(req.query.language || "").trim();
    const coordPairs = coordsParam
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const parts = s.split(",").map((p) => p.trim());
        return parts.length === 2 ? `${parts[0]},${parts[1]}` : null;
      })
      .filter(Boolean);

    if (coordPairs.length === 0) {
      return res.json({
        success: true,
        results: [],
        timestamp: new Date().toISOString(),
        requestId: getRequestId(req),
      });
    }

    const byAlertId = new Map();

    // One Azure call per location, all in parallel (was sequential).
    const perCoord = await Promise.all(
      coordPairs.map(async (latLon) => {
        try {
          return {
            latLon,
            results: await fetchWeatherAlertsForCoords(latLon, language || undefined),
          };
        } catch (err) {
          console.warn(`[WeatherAPI] Weather fetch failed for ${latLon}:`, err?.message);
          return { latLon, results: [] };
        }
      }),
    );

    // Merge in the original location order, so results match the sequential version.
    for (const { latLon, results } of perCoord) {
      {
        for (const r of results || []) {
          const id = r.alertId;
          const existing = byAlertId.get(id);
          if (existing) {
            if (!existing.queryCoords.includes(latLon)) {
              existing.queryCoords.push(latLon);
            }
          } else {
            byAlertId.set(id, {
              ...r,
              queryCoords: [latLon],
            });
          }
        }
      }
    }

    const merged = Array.from(byAlertId.values());
    res.json({
      success: true,
      results: merged,
      timestamp: new Date().toISOString(),
      requestId: getRequestId(req),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
