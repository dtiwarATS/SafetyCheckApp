// Local development only (react-scripts start); not part of the production build.
// The package.json "proxy" setting only forwards fetch/XHR calls, not page navigations, so a
// click on "Sign in with Microsoft" (/api/auth/login) and Microsoft's redirect back to
// /api/auth/callback were answered by the React dev server with index.html.
// This forwards every /api request, navigations included, to the Express server.
const { createProxyMiddleware } = require("http-proxy-middleware");

module.exports = function setupProxy(app) {
  app.use(
    "/api",
    createProxyMiddleware({
      target: process.env.API_PROXY_TARGET || "http://localhost:3001",
      changeOrigin: false,
    })
  );
};
