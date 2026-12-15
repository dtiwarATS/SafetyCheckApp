# React single-page application built with MSAL React and Microsoft identity platform

This sample demonstrates how to use [MSAL React](https://www.npmjs.com/package/@azure/msal-react) to login, logout, conditionally render components to authenticated users, and acquire an access token for a protected resource such as Microsoft Graph.

## Features

This sample demonstrates the following MSAL React concepts:

* Configuration
* Login
* Logout
* Conditionally rendering components for authenticated or unauthenticated users
* Acquiring an access token and calling Microsoft Graph

## Contents

| File/folder       | Description                                |
|-------------------|--------------------------------------------|
| `src`             | Contains sample source files               |
| `styles`          | Contains styling for the sample            |
| `components`      | Contains ui components such as sign-in button, sign-out button and navbar |
| `public`          | Contains static content such as images and the base html   |
| `authConfig.js`   | Contains configuration parameters for the sample.      |
| `App.jsx`         | Contains MSAL React Components and main sample content |
| `graph.js`       | Provides a helper function for calling MS Graph API.   |                      |
| `index.js`        | Contains the root component and MsalProvider |
| `.gitignore`      | Define what to ignore at commit time.      |
| `CHANGELOG.md`    | List of changes to the sample.             |
| `CONTRIBUTING.md` | Guidelines for contributing to the sample. |
| `package.json`    | Package manifest for npm.                  |
| `README.md`       | This README file.                          |
| `LICENSE`         | The license for the sample.                |

**Note:** This sample was bootstrapped using [Create React App](https://github.com/facebook/create-react-app).

## Getting Started

### Prerequisites

[Node.js](https://nodejs.org/en/) must be installed to run this sample.

### Setup

1. [Register a new application](https://docs.microsoft.com/azure/active-directory/develop/scenario-spa-app-registration) in the [Azure Portal](https://portal.azure.com). Ensure that the application is enabled for the [authorization code flow with PKCE](https://docs.microsoft.com/azure/active-directory/develop/v2-oauth2-auth-code-flow). This will require that you redirect URI configured in the portal is of type `SPA`.
1. Clone this repository `git clone https://github.com/Azure-Samples/ms-identity-javascript-react-spa.git`
1. Open the [/src/authConfig.js](./src/authConfig.js) file and provide the required configuration values.
1. On the command line, navigate to the root of the repository, and run `npm install` to install the project dependencies via npm.

## Running the sample

1. Configure authentication and authorization parameters:
   1. Open `src/authConfig.js`
   2. Replace the string `"Enter_the_Application_Id_Here"` with your app/client ID on AAD Portal.
   3. Replace the string `"Enter_the_Cloud_Instance_Id_HereEnter_the_Tenant_Info_Here"` with `"https://login.microsoftonline.com/common/"` (*note*: This is for multi-tenant applications located on the global Azure cloud. For more information, see the [documentation](https://docs.microsoft.com/azure/active-directory/develop/quickstart-v2-javascript-auth-code)).
   4. Replace the string `"Enter_the_Redirect_Uri_Here"` with the redirect uri you setup on AAD Portal.
2. Configure the parameters for calling MS Graph API:
   2. Replace the string `"Enter_the_Graph_Endpoint_Herev1.0/me"` with `"https://graph.microsoft.com/v1.0/me"` (*note*: This is for MS Graph instance located on the global Azure cloud. For more information, see the [documentation](https://docs.microsoft.com/en-us/graph/deployments))
3. To start the sample application, run `npm start`.
4. Finally, open a browser and navigate to [http://localhost:3000](http://localhost:3000).

## Contributing

This project welcomes contributions and suggestions.  Most contributions require you to agree to a
Contributor License Agreement (CLA) declaring that you have the right to, and actually do, grant us
the rights to use your contribution. For details, visit <https://cla.opensource.microsoft.com>.

When you submit a pull request, a CLA bot will automatically determine whether you need to provide
a CLA and decorate the PR appropriately (e.g., status check, comment). Simply follow the instructions
provided by the bot. You will only need to do this once across all repos using our CLA.

This project has adopted the [Microsoft Open Source Code of Conduct](https://opensource.microsoft.com/codeofconduct/).
For more information see the [Code of Conduct FAQ](https://opensource.microsoft.com/codeofconduct/faq/) or
contact [opencode@microsoft.com](mailto:opencode@microsoft.com) with any additional questions or comments.


## Tenant license server

`server/` is a small Express app that serves the built portal and talks to SQL Server directly.

### How access works

Nothing in the URL gives access to data: no tenant id, no email. A browser gets a portal session only by trading a one-time handoff key (60 s, single use; only its SHA-256 is stored in `dbo.SC_PORTAL_HANDOFF`), and the server creates a key only after it has checked who the user is:

1. **Teams tab:** the tab's own server calls `POST /api/session/handoff-context` with header `x-handoff-key: <PORTAL_HANDOFF_KEY>` and `{ teamId, userId }`. The portal looks up the tenant from the team in the DB, checks the user is an admin (installer or super user) of that team, and returns `{ code }`. The tab opens `/?code=<code>`.
2. **Direct visit:** "Sign in with Microsoft" (`/api/auth/login` → Microsoft → `/api/auth/callback`, authorization code flow with `APP_CLIENT_SECRET` and PKCE). The id_token is verified, the user must be a Safety Check admin in the tenant or the purchaser, then the browser is sent to `/?code=<code>`.
3. The page calls `POST /api/session/exchange` and keeps the session (HS256 JWT, 1 h) in sessionStorage. All `/api/me/*` calls send it as a Bearer token; the tenant comes from the session.

Cancelling the subscription needs a session from Microsoft sign-in (a tab session is asked to sign in first). License changes and cancel re-check admin rights and are written to the log as `[audit]` lines. The marketplace landing page (`?token=`) only activates the subscription.

| Route | Purpose |
|-------|---------|
| `GET /api/me/licenses` | Session's tenant: subscription (plan, dates, license count) and the distinct users across the tenant's teams |
| `POST /api/me/licenses` | Body `{ userList: [{ aadObjectId, hasLicense }] }`. Updates each user's `hasLicense` in every team of the tenant. Enforces the license limit and keeps admins licensed |
| `POST /api/me/cancel` | Cancels the tenant's subscription with Microsoft (the subscription id comes from the DB). Needs a Microsoft sign-in session |
| `POST /api/session/handoff-context`, `POST /api/session/exchange`, `GET /api/auth/login`, `GET /api/auth/callback` | Sign-in and handoff, see above. Rate limited |
| `POST /api/marketplace/activate` | Body `{ marketplaceToken }`. Landing page from the marketplace: resolves the one-time token, activates the subscription, saves it on every row of the tenant and emails the admin. Returns only `{ status }` |
| `POST /api/marketplace/webhook` (also `POST /managesafetybotsubscriptionwebhook`) | Marketplace connection webhook: Renew, ChangeQuantity, ChangePlan, Suspend, Reinstate, Unsubscribe. Each event is confirmed with Microsoft's operations API, then the tenant's subscription rows are updated by subscription id. Replies 200 only after the update succeeded |
| `/api/tenant/*` | Removed (410) |
| `GET /health` | `{ status: "ok" }` or 503 |

### Configuration

Set `DB_SERVER`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` (and optionally `DB_PORT`) as App Service application settings, or in a local `.env` (see `.env.example`). The marketplace flow also needs `MP_TENANT_ID`, `MP_CLIENT_ID`, `MP_CLIENT_SECRET`, and the admin email needs the `SC_*` SMTP values.

Sign-in and sessions need `APP_CLIENT_ID`, `APP_CLIENT_SECRET`, `PORTAL_BASE_URL`, `SESSION_SECRET` and `PORTAL_HANDOFF_KEY` (the last two at least 32 characters; `PORTAL_HANDOFF_KEY` is the same value on the Safety Check tab server). The server refuses to start without them. Register `${PORTAL_BASE_URL}/api/auth/callback` as a Web redirect URI on the `APP_CLIENT_ID` app, and run `server/sql/2026-12_sc_portal_handoff.sql` once on the database.

### Running

- Local: `npm run dev` (React dev server on 3000 proxying `/api` to the server on 3001).
- Production: `npm run build`, then `npm start` (`node server/index.js`). Set the Azure startup command to `node server/index.js` if it is not `npm start`.
- Schema check (read-only): `npm run verify-schema -- <tenantId>`.

### Testing the webhook with dummy data

Dummy Microsoft events live in `server/test-data/webhook/` (see the README there). With `.env` pointing at a **staging** database and `WEBHOOK_TEST_MODE=true`, run the server and then `npm run test-webhook -- renew --seed` (and `change-quantity`, `suspend`, `reinstate`, `unsubscribe`, `--cleanup`). Test mode is ignored unless `DB_NAME` contains `WEBHOOK_TEST_DB_PATTERN` (default `staging`). To go live, change the connection webhook URL in Partner Center to this server's `/managesafetybotsubscriptionwebhook`.
