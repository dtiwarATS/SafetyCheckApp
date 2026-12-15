# Dummy marketplace webhook events

These files look like the events Microsoft posts to the connection webhook, plus a `subscription`
object (needed in test mode because there is no Microsoft to ask). They are set up for the dev
tenant and subscription:

| Value | Used in the files |
|-------|-------------------|
| Tenant id | `b9328432-f501-493e-b7f4-3105520a1cd4` |
| Subscription id | `3a786c9e-fcfc-49ea-d8dc-e9b37b1f282d` |

To test another tenant or subscription, replace those two ids in the JSON files.

## Files and what each does to the subscription

The webhook updates the tenant's **current** `TenantSubscription` row (`IsCurrent = 1`) whose
`MarketplaceSubscriptionId` matches. Each operation is also logged once in `TenantSubscriptionEvent`
(by `OperationId`): a retried operation that already succeeded is acknowledged again but not
re-applied. Unknown actions are logged as `ignored`, errors as `failed`.

"Rebalance" means seats are re-assigned to the new limit: under the limit, admins first, then the
oldest users; over the limit, the most recently assigned seats go first (admins and the purchaser
keep theirs).

| File | Effect |
|------|--------|
| `renew.json` | `UserLimit 25`, dates `2027-01-01` to `2027-12-31`, `TermUnit P1Y`, `SubscriptionType 3`, `Status Active`, `LastAction Renew`, reminder flags reset, `SubJson` stored, rebalance |
| `change-quantity.json` | `UserLimit 40`, rebalance |
| `change-plan.json` | no change (single plan) |
| `suspend.json` | `Status Suspended`, `LastAction Suspend` |
| `reinstate.json` | `Status Active`, `LastAction Reinstate` |
| `unsubscribe.json` | `UserLimit 10`, `SubscriptionType 1`, `Status Unsubscribed`, `PreviousSubscriptionType` kept, rebalance |
| `wrapped-renew.json` | same as `renew.json`, sent as `{ "data": { ... } }` |

## Running against the dev database

1. `.env` points at the dev database with `WEBHOOK_TEST_MODE=true` and
   `WEBHOOK_TEST_DB_PATTERN=staging,development` (the database name must contain one of these).
2. Start the server: `npm run start:server`. `/health` must show `"webhookTestMode": true`.
3. In another terminal:

```
npm run test-webhook -- renew
npm run test-webhook -- change-quantity
npm run test-webhook -- suspend
npm run test-webhook -- reinstate
npm run test-webhook -- unsubscribe
npm run test-webhook -- renew --restore
```

Each run prints the matching row before and after, and the field-by-field changes. The first run
saves the original row to `server/test-data/.snapshots/<subscriptionId>.json`, and `--restore` puts
them back exactly and removes the snapshot. In test mode no Microsoft API is called and no admin
email is sent.

Each run also saves which users held a seat, and `--restore` puts those back too.

If no row has the subscription id yet, `npm run test-webhook -- renew --seed` puts it on the
tenant's current subscription row (the tenant must be installed). The seed happens after the
snapshot, so `--restore` undoes it. `--cleanup` is the same as `--restore`.

To check the result, `npm run verify-schema -- <tenantId>` shows the subscription, seat counts and
the last webhook operations.

You can also post a file yourself:

```
curl -X POST http://localhost:3001/managesafetybotsubscriptionwebhook \
  -H "Content-Type: application/json" --data @server/test-data/webhook/renew.json
```

Test mode is ignored on any database whose name does not match `WEBHOOK_TEST_DB_PATTERN`, so these
files cannot change production data.
