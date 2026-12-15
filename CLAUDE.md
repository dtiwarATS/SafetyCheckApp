# SafetyCheckApp – monorepo guide

Safety Check ("Are You Safe?") sends safety-check incidents to employees and collects
"I'm safe / I need help" replies, SOS requests and reports. There are **two products**
in this repo, plus one shared webhook receiver:

| Product | Folder | Platform |
|---|---|---|
| Safety Check for **Microsoft Teams** | `SCTeams/` | Teams bot + tab, portal, desktop agent, Android app |
| Safety Check for **Slack** | `SCSlack/` | Slack bot + .NET API |
| Shared Twilio/WhatsApp receiver | `NotificaitionReceiverAPI/` (sic) | Node |

Every app is a copy of a repo that used to live on its own (see "Origin" below). The two products
share **no code** and use **separate databases**.

---

## Folder map

### SCTeams/ – Teams product

| Folder | What it is | Tech / entry | Run locally |
|---|---|---|---|
| `SCTeams/BOTAPI` | **Teams bot + main REST API + socket server.** Everything else in SCTeams talks to it. | Node 20, Express, Bot Framework. `server/index.js` (port `PORT` or 3978) | `npm install` → `node server/index.js` |
| `SCTeams/Tab` | **Teams tab** (React dashboard: create incidents, reports, settings, SOS) + a small Node server that serves it and proxies API calls | React + TypeScript, gulp/webpack → `dist/server.js` | `npm install` → `npm run build` → `npm start` |
| `SCTeams/SubscriptionManagement` | **Receiver API** (`receiver-api-prod.yml`, `SafetyCheckReceiverAPI`, secret `AZURE_RECEIVER_PROD_WEB_APP_PUBLISH_PROFILE`), **Subscription portal** (seats, licences, Azure Marketplace SaaS webhook) | CRA React (`src/`) + Express (`server/index.js`) | `npm install --legacy-peer-deps` → `npm run build` → `node server/index.js` |
| `SCTeams/DesktopApp` | **Windows desktop agent** (tray app that pops full-screen alerts, SOS hotkey) | Tauri 2 (Rust `src-tauri/`) + Vite/TS (`src/`) | `npm install` → `npm run tauri dev` |
| `SCTeams/MobileApp` | **Android app** (alerts via FCM, respond, SOS) | React Native, Gradle (`android/`). `backend/` = FCM helper | `npm install` → `npx react-native run-android` |
| `SCTeams/SchemaScript` | SQL schema scripts for the Teams DB (reference only, nothing deploys from here) | SQL | – |

Key places inside **BOTAPI** (`SCTeams/BOTAPI/server/`):
- `index.js` – Express app, mounts `/api` (`api/`), the bot endpoint, socket.io and the tab handler.
- `AreYouSafeTabHandler.js` – all REST routes the Tab, desktop and mobile apps call: `/areyousafetabhandler/*`.
- `bot/` – Teams bot (`bot.js`, `botActivityHandler.js`): adaptive cards, proactive messages, SMS/WhatsApp/voice sends.
- `services/incidentService.js` – incident/response/SOS queries. `services/devices/` – Cisco/speaker/signage/alarm integrations.
- `db/` – `dbConn`/`cronDbConn` (mssql), `dbOperations.js`, `repos/` (tenantRepo, tenantUserRepo, teamRepo, incidentRepo, sosRepo, accessRepo).
- `socket/socketService.js` – socket.io; namespace **`/desktop`** for the desktop agent.
- `store/desktopDeviceStore.js` – desktop pairing/devices. `tab/areYouSafeTab.js` – tab-side helpers (SOS cards, maps).
- `jobs/` – cron jobs (reminders, recurring incidents, expiry). `travelServices/` – travel/weather advisories.
- `migrations/tenant-v1/` – the tenant-model migration scripts 01–07 (+ `test/`).

Key places inside **Tab** (`SCTeams/Tab/src/`):
- `client/areYouSafeTab/` – React app: `DashboardNew`, `components/` (CreateIncidentUI, Settings, RecipientSelector, DataGridData, UserResponseDialog…), `service/botService.tsx` (all API calls), `locale/translations.json`.
- `server/server.ts` – serves the tab, Teams SSO (`teamsAuth.ts`), blob upload, and proxies `/sc-api/*` to BOTAPI.

### SCSlack/ – Slack product

| Folder | What it is | Tech / entry | Run locally |
|---|---|---|---|
| `SCSlack/Bot` | **Slack bot** (slash commands, interactions, events, jobs) + static HTML pages in `AreYouSafe/` | Node, Bolt. `index.js` (+ `commands.js`, `events.js`, `interactions.js`) | `npm install` → `node index.js` |
| `SCSlack/API` | **Slack .NET API** used by the Slack bot for DB work | .NET 6. `AreYouSafeAPI/` (web API) + `AreYouSafe.Common` + `Company.Data`, `Incident.Data`, `TeamMember.Data` | `dotnet run --project AreYouSafeAPI` |
| `SCSlack/SchemaScript` | SQL schema scripts for the Slack DB (reference only) | SQL | – |

Inside `SCSlack/Bot/lib/`: `bot.js` (main logic), `api.js` (calls the .NET API at `API_END_POINT`),
`db.js`, `sendProactiveMessage.js`. `jobs/` holds recurring/follow-up/trial-expiry jobs and the Workday sync.

### NotificaitionReceiverAPI/ – shared receiver
Node app that receives Twilio (SMS, voice) and WhatsApp (Meta) webhooks and forwards them to the right product
(see "How the apps link").

---

## How the apps link

```
                    Teams client
          ┌───────────┴────────────┐
     Teams Tab ──/sc-api/* proxy──► BOTAPI (Teams bot + API) ◄── Bot Framework (bot messages)
          │                          ▲   ▲   ▲        │
          │ portal handoff           │   │   │        ├─► Twilio SMS/voice, WhatsApp, FCM, Graph
          ▼                          │   │   │        └─► Azure SQL (Teams DB, tenant model)
  SubscriptionManagement ────────────┘   │   │
  (Marketplace webhook, seats)           │   └── MobileApp (REST + FCM push)
                                         └────── DesktopApp (REST + socket.io /desktop)

  NotificaitionReceiverAPI ──WhatsApp/voice──► BOTAPI      ──SMS replies──► Slack Bot /smsredirect

  Slack ──► SCSlack/Bot ──API_END_POINT──► SCSlack/API (.NET) ──► Azure SQL (Slack DB)
```

- **Tab → BOTAPI**: `SC_SERVICE_URL` is the API base URL. With `SC_API_PROXY` (default true) the browser calls
  `/sc-api/...` on the tab host and `Tab/src/server/server.ts` forwards to BOTAPI `/areyousafetabhandler/*`.
- **Tab → Portal**: "Manage subscription" hands off with a signed token (`PORTAL_HANDOFF_KEY`, `SUBSCRIPTION_PORTAL_URL`).
  The portal shares the Teams DB (`TenantSubscription` etc.) and receives the Azure Marketplace webhook at `/api/marketplace/webhook`.
- **DesktopApp → BOTAPI**: pairs with `verify-desktop-pairing-code`, then connects socket.io namespace `/desktop`
  for live incidents and replies with `submit-desktop-incident-response`. URLs come from `VITE_*` build vars.
- **MobileApp → BOTAPI**: `verify-login-code`, `registerFcmToken`, `requestAssistance`, `getEmergencyContactUsers`;
  base URL in `src/config/sosConfig` (prod `https://api-teams.safetycheck.in`). Push via FCM.
- **SMS for Teams**: links in the SMS hit BOTAPI directly (`/posresp`, `/negresp`, `/smscomment`).
- **Receiver**: WhatsApp → BOTAPI `/handleWhatsappResponse`; voice → `/voicecall`, `/callstatus` (prod URL);
  SMS replies → Slack bot `/smsredirect` (Slack only).
- **Slack Bot → .NET API**: `lib/api.js` with `API_END_POINT`. Twilio status callbacks come back to the bot at `BOT_END_POINT/twilio-status`.

---

## Teams database: tenant model

The Teams DB has been redesigned around the **tenant** (an M365 org) instead of the team.
- Core tables: `Tenant`, `TenantUser`, `Team`, `TeamMember`, `TenantAdmin`, `TenantSetting`, `Incident`,
  `IncidentRecipient`, `SosResponderRule`/`SosResponderRuleUser`, `TenantSubscription`.
- Old code still uses the legacy names through **compat views with INSTEAD OF triggers**: `vw_LegacyTeamsUser`,
  `vw_LegacyInstallation`, `vw_LegacyIncident`, `vw_LegacyAssistance`, `vw_LegacySOSResponder`, … When you touch a query
  that reads an old `MSTeams*` table, point it at the matching `vw_Legacy*` view.
- `vw_LegacyTeamsUser` = one row per user **per team** (`team_id` NULL if the user is in no team) → de-duplicate.
  `vw_LegacyInstallation` = one row per team (one row with NULL `team_id` for a tenant with no teams).
- Look things up **by tenant**, not by team: incident recipients can be outside the incident's team. Resolve the tenant like this:
  ```sql
  DECLARE @tid nvarchar(64);
  SELECT @tid = TenantId FROM dbo.Team WHERE TeamId = @teamId;
  IF @tid IS NULL SELECT TOP 1 @tid = TenantId FROM dbo.TenantUser WHERE AadObjectId = @aad ORDER BY IsActive DESC, TenantUserId;
  ```
- Dev DB: `DevelopmentAreYouSafeTeamsApp`. **Never change the production DB.**
- `MessageActivityLog` (read through `vw_MessageActivityLogWithUser`) feeds the per-incident export sheet 2 ("User responses"), the Reports tab detailed report and SOS channels. The view's `MessageSendDateTime` is **text** `dd-MM-yyyy  HH:mm:ss`: never compare or sort it as text. Use `TRY_CONVERT(datetime, MessageSendDateTime, 105)`.
- Dev DB note: `MessageActivityLog` was emptied during a restore. Rows start on 2026-12-14, so older dev incidents export an empty sheet 2 (expected, not a bug).

The Slack product has its own, unrelated DB (accessed only by `SCSlack/API`).

---

## Config & secrets

- **No secrets in code.** Every app reads config from env. Each app has a sample file listing its keys:
  `SCTeams/BOTAPI/.env.sample`, `SCTeams/Tab/.env.example`, `SCTeams/SubscriptionManagement/.env.example`,
  `SCSlack/Bot/.env.sample`, `SCSlack/API/AreYouSafeAPI/.env.example`, `NotificaitionReceiverAPI/.env.example`.
  When you add a new `process.env.X`, add `X=` to that app's sample file and to `DEPLOYMENT.md`.
- Real values live in **Azure App Service settings** (apps run from package; config is read at runtime, not baked into the build)
  and in local `.env` files, which are git-ignored. Never print `.env` values; mask them.
- .NET API: environment variables override `appsettings.json` (keys `DB_SERVER`, `DB_NAME`, `DB_USR_NAME`, `DB_PASSWORD`,
  `ERROR_EMAIL_SMTP_*`). Keep `appsettings.json` values blank.
- GitHub push protection is on: a hard-coded key blocks the push.

## Deployment
- Workflows are in `.github/workflows/`, one file per app **per environment** (`<app>-test.yml`, `<app>-prod.yml`; mobile is a single `teams-mobile-android.yml`), **manual only** (`workflow_dispatch`, no inputs).
- Each file deploys to one GitHub Environment with `vars.AZURE_WEBAPP_NAME` + `secrets.AZURE_WEBAPP_PUBLISH_PROFILE`.
- Exception, **Teams Tab** (`teams-tab-test.yml` / `teams-tab-prod.yml`): keeps the old tab repo setup on purpose: App Service name in the file, repo secrets `AZURE_TAB_TEST_WEB_APP_PUBLISH_PROFILE` / `AZURE_TAB_PROD_WEB_APP_PUBLISH_PROFILE`, `slot-name: Production`, deploys the whole built `SCTeams/Tab` folder (run from package). Don't convert it to the environment-vars pattern. Same for **Teams Bot/API** (`teams-botapi-test/prod.yml`: `stagingSafetyCheckTeamsAPI` / `ProductionAreYouSafeTeamsAPI`, secrets `AZURE_BOTAPI_<TEST|PROD>_WEB_APP_PUBLISH_PROFILE`, uploads source without node_modules/.env, Azure runs npm install), **Subscription portal** (`teams-subscription-prod.yml`, prod only, secret `AZURE_PORTAL_PROD_WEB_APP_PUBLISH_PROFILE`) and **Slack .NET API** (`slack-api-dotnet-test/prod.yml`, app name in the file, secrets `SLACK_API_<TEST|PROD>_PUBLISH_PROFILE`, publish-output secret check).
- Desktop builds an MSI/NSIS artifact; mobile builds an AAB/APK artifact. Full details: `DEPLOYMENT.md`.

## Origin of each folder (old repos)
| Folder | Copied from |
|---|---|
| `SCTeams/BOTAPI` | `D:\Projects\AIS_Products\SC_Teams\BotandAPI\areyousafeteamsapp` (git, branch TenantRedesign) |
| `SCTeams/Tab` | `D:\Projects\AIS_Products\SC_Teams\Tab\safetyBotTab` (git, branch TenantRedesign) |
| `SCTeams/SubscriptionManagement` | `D:\Projects\ATS\GIT\SafetyBotSubscriptionPage` |
| `SCTeams/MobileApp` | `D:\Projects\ATS_Products\SafetyCheckMobileApp` |
| `SCTeams/DesktopApp` | `D:\Projects\AIS_Products\SOSDesktopApp\SafetyCheckDesktopAgent` |
| `NotificaitionReceiverAPI` | `D:\Projects\AIS_Products\SafetyCheckReceiverAPI` |
| `SCSlack/Bot` | `D:\Projects\AIS_Products\SC_Slack\SafetyBot` |
| `SCSlack/API` | `D:\Projects\ATS_Products\AreYouSafeAPISlack` (**TFS**: still the source of truth; re-copy after Get Latest) |

## Working rules
- **Commit or push only when asked.**
- Don't touch the production DB; test SQL on `DevelopmentAreYouSafeTeamsApp` inside a transaction and roll back.
- Many files use **CRLF** line endings: keep them (don't use `sed -i` from git bash on them).
- Tab type-check: `npx tsc -p src/client --noEmit` (run in `SCTeams/Tab`). The baseline is 255 errors, all in `node_modules`;
  any error in `src/` is new.
- Keep existing behaviour unless asked to change it; for bigger changes agree a design first.
- `SCSlack/API` targets net6.0 (end of life); `SCTeams/MobileApp/android/android` is a stray duplicate folder.
