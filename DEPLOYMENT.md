# Safety Check: deployment

All deployments are **manual**: GitHub → **Actions** → pick the workflow for the app **and environment** (each test/prod has its own file, e.g. `teams-botapi-test.yml` / `teams-botapi-prod.yml`) → **Run workflow**.
Nothing deploys on push.

Each workflow deploys to a **GitHub Environment** (Settings → Environments). The environment holds:

| Kind | Name | Value |
|---|---|---|
| Variable | `AZURE_WEBAPP_NAME` | the Azure App Service name |
| Secret | `AZURE_WEBAPP_PUBLISH_PROFILE` | the publish profile XML (Azure Portal → App Service → Overview → *Download publish profile*) |

Tip: on every `*-prod` environment add **Required reviewers**, so prod deploys need approval.

**Runtime configuration (DB, keys, tokens) is never in the repo or in the build.** It lives in
Azure Portal → App Service → *Configuration / Environment variables*. Each app's `.env.example` /
`.env.sample` lists the keys (the .NET API has `SCSlack/API/AreYouSafeAPI/.env.example`; .NET does not load it, it is the key list).

---

## Workflows and environments

| Workflow (`.github/workflows/`) | App folder | Environments | Known App Service names (confirm before first run) |
|---|---|---|---|
| `teams-botapi-test.yml`<br>`teams-botapi-prod.yml` | `SCTeams/BOTAPI` | repo secrets `AZURE_BOTAPI_TEST_WEB_APP_PUBLISH_PROFILE` / `AZURE_BOTAPI_PROD_WEB_APP_PUBLISH_PROFILE`; prod job uses environment `production`. Uploads the folder without node_modules/.env; needs `SCM_DO_BUILD_DURING_DEPLOYMENT=true` | test `stagingSafetyCheckTeamsAPI`, prod `ProductionAreYouSafeTeamsAPI` |
| `teams-tab-test.yml`<br>`teams-tab-prod.yml` | `SCTeams/Tab` | none (same setup as the old tab repo): app name is in the file; repo secrets `AZURE_TAB_TEST_WEB_APP_PUBLISH_PROFILE` / `AZURE_TAB_PROD_WEB_APP_PUBLISH_PROFILE`; prod job uses environment `production` | test `StagingSafetyCheckTeamTabApp`, prod `AreYouSafeTeamsTabApp` (slot Production, run from package) |
| `teams-subscription-prod.yml` (prod only) | `SCTeams/SubscriptionManagement` | same setup as the old portal repo: repo secret `AZURE_PORTAL_PROD_WEB_APP_PUBLISH_PROFILE`, environment `production` | `SafetyCheckTeamsMySubscriptionPage` |
| `receiver-api-prod.yml` (prod only) | `NotificaitionReceiverAPI` | same setup as the old receiver repo (build job + artifact + deploy job, environment `Development`); repo secret `AZURE_RECEIVER_PROD_WEB_APP_PUBLISH_PROFILE` | prod `SafetyCheckReceiverAPI` |
| `slack-bot-test.yml`<br>`slack-bot-prod.yml` | `SCSlack/Bot` | `slack-bot-test`, `slack-bot-prod` | hostnames seen in code: `testareyousafeslackbotservice`, `areyousafeslackapp` |
| `slack-api-dotnet-test.yml`<br>`slack-api-dotnet-prod.yml` | `SCSlack/API` (.NET 6) | repo secrets `SLACK_API_TEST_PUBLISH_PROFILE` / `SLACK_API_PROD_PUBLISH_PROFILE` (same style as TeamBoard api-test/api-prod) | test `AreYouSafeSlackAppDevelopment`, prod `AreYouSafeSlackAppProductionAPI`. Old profiles `TestSlackAreYouSafeAPI` / `ProdAreYouSafeSlackAPI` are not used by any bot config |
| `teams-desktop-prod.yml` (prod only) | `SCTeams/DesktopApp` | `desktop-prod` | no App Service: builds the MSI/EXE installer as a run artifact |
| `teams-mobile-android.yml` | `SCTeams/MobileApp` | `mobile-android` | no App Service: builds a signed AAB/APK as a run artifact |

### Desktop agent (`desktop-test` / `desktop-prod`): variables, not secrets
These are compiled into the app (public values):
`VITE_APP_ENV`, `VITE_API_BASE_URL` (required), `VITE_SOCKET_PATH`, `VITE_SOCKET_NAMESPACE`,
`VITE_DASHBOARD_URL`, `VITE_LOG_LEVEL`, `VITE_AGENT_VERSION`.
After a build, upload the installer wherever the Tab's `SC_DESKTOP_MSI_URL` points.

### Mobile (`mobile-android`): secrets
| Secret | Value |
|---|---|
| `GOOGLE_SERVICES_JSON` | full contents of `android/app/google-services.json` |
| `ANDROID_KEYSTORE_BASE64` | release keystore, base64 (`base64 -w0 release.keystore`) |
| `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `ANDROID_STORE_PASSWORD` | release key details |

Bump `versionCode` / `versionName` in `android/app/build.gradle` before a Play Store upload.

---

## App Service settings added by the secret clean-up
These values were hard-coded and now come from settings. **Add them in Azure before deploying the
new code, or the feature stops working.**

| App | New setting(s) | Used for |
|---|---|---|
| Teams Bot/API | `GOOGLE_MAPS_API_KEY` | map image in SOS location card |
| Teams Bot/API | `AZURE_MAPS_SUBSCRIPTION_KEY`, `AZURE_MAPS_CLIENT_ID` | travel weather advisories (`server/travelServices/weather-advisory-feed.js`) |
| Teams Tab | `AZURE_MAPS_SUBSCRIPTION_KEY`, `AZURE_MAPS_CLIENT_ID` | weather alerts route (`src/server/travelServices/weather-alert-routes.js`; was placeholder text, so it never worked) |
| Teams Bot/API | `SMS_CONFIRMATION_URL` | page shown after an email/SMS reply link (I'm safe / I need help), where the user can add a comment. Set it to this API's own page: `<API base URL>/sms-confirmation` (prod `https://api-teams.safetycheck.in/sms-confirmation`). The page posts the comment back to the same API. |
| Teams Bot/API | `SOS_LOCATION_RULES_WHEN_LOCATION_OFF` | optional. `ignore` (default): for a tenant with location off, SOS city/country rules are not used (team rules, then emergency contacts, admins, installer). `use`: the old behaviour, city/country rules apply even with location off. |
| Teams Bot/API | `SOS_TEAM_RULES_WHEN_LOCATION_ON` | optional. `ignore` (default): for a tenant with location on, SOS team responder rules are not used (city/country rules only, as before). `use`: team rules apply too, together with the matching city/country rule. |
| Teams Bot/API | `EMAIL_SERVICE_AUTH_KEY` | auth key for emailservices.azurewebsites.net (incident emails, error emails, install/uninstall emails). **Required**: without it no email is sent. |
| Teams Bot/API | `WHATSAPP_VERIFY_TOKEN` | Meta webhook verification (`GET /whatsapp`) |
| Teams Bot/API | `DEVICE_SIMULATOR_USER`, `DEVICE_SIMULATOR_PASSWORD` | device simulator only (test) |
| Teams Bot/API | `SOS_REMINDERS_START_AT` | SOS reminder jobs: only SOS requests raised (after-ack: first responder replies) from this UTC time get reminders, e.g. `2027-01-10T18:00:00Z`. Open older requests are not reminded. Optional: not set (or invalid) = `2026-12-30T06:30:00Z` (30 Dec 2026, 12:00 PM IST). |
| Receiver API | `WHATSAPP_VERIFY_TOKEN` | Meta webhook verification |
| Slack Bot | `SLACK_USER_TOKEN` | `team.accessLogs` call in `commands.js` |
| Slack Bot | `SLACK_SPECIAL_WORKSPACE_BOT_TOKEN` | the one workspace that skips the full member fetch in `lib/bot.js` (if unset, that workspace just takes the normal, slower path) |
| Slack Bot | `WORKDAY_USERNAME`, `WORKDAY_PASSWORD` | Workday integration job |
| Slack .NET API | `DB_SERVER`, `DB_NAME`, `DB_USR_NAME`, `DB_PASSWORD` | database (were in `appsettings.json`) |
| Slack .NET API | `ERROR_EMAIL_SMTP_HOST`, `ERROR_EMAIL_SMTP_USER`, `ERROR_EMAIL_SMTP_PASSWORD` | error-alert emails (`AreYouSafe.Common/Email/SendErrorEmailEx.cs`, port 587) |

For local runs put the same keys in the app's `.env` (ignored by git). For the .NET API use
environment variables or `dotnet user-secrets`.

## Rotate these (they are in the old repos' history)
- Slack user token (`xoxp-…`) and the special-workspace bot token (`xoxb-…`)
- Workday integration password
- Google Maps API key
- Azure Maps subscription key (`weather-advisory-feed.js`)
- Teams bot app password (was hard-coded in two test helpers in `server/bot/bot.js`; they now use `MicrosoftAppId`/`MicrosoftAppPassword`)
- Firebase service-account private key (was in `MobileApp/src/config/serviceAccountKey.json`, now deleted)
- Slack .NET API SQL password
- SMTP password used by the Slack .NET API error emails (`AreYouSafe.Common`)
- WhatsApp verify token (if it is reused anywhere else)

---

## Database scripts to run before deploying
| App | Script | Why |
|---|---|---|
| Teams Bot/API | `SCTeams/BOTAPI/server/migrations/device-integrations-v5.sql` | adds `DEVICE_ALERT_LOG.source_ref` / `source_name` (Alarms & Sensors "Test" shows the alert's source). Additive, safe to re-run. Without it, incoming alarm alerts fail to log. |

## Known gaps
- **Slack .NET API source of truth is TFS.** `SCSlack/API` is a copy of the TFS workspace
  (`AreYouSafeAPISlack`, including `AreYouSafe.Common`). When re-copying, keep `appsettings.json` DB values
  and the SMTP credentials in `SendErrorEmailEx.cs` out of the repo (TFS still has them hard-coded).
- The .NET API targets **net6.0**, which is out of support. Plan a move to net8.0.
- `SCTeams/MobileApp/android/android/` is a stray nested copy of the Android project. It is not used by
  the build and can be deleted.
