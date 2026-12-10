# DragonFly Athletics | Athletics registration sandbox

A working staff and parent walkthrough with a React desk, interactive API explorer, Postman collection and MongoDB persistence. Fictional athletes only. All provider activity is simulated: no card details, fees collected, legal signatures, emails, SMS or SNS publications. No provider credentials are required. This is not a school production system.

## Start here

See [the short user guide and delivery flowchart](docs/guide.md). Each new student record includes `athlete` (student name) and `parentName`. The signing room records the adopted demo signer separately. Checkout submits form-encoded Stripe-style fields and a stable Idempotency-Key, never card details. Raw mock resources live under `/api/mock/stripe/v1/` and `/api/mock/docusign/restapi/v2.1/accounts/sandbox/`; use the provider folder in Postman. This is a contract subset, not a drop-in SDK emulator. No live keys or provider hosts are used.

Server settings: `MOCK_STRIPE=true`, `MOCK_DOCUSIGN=true`, `MOCK_NOTIFICATIONS=true` are explicitly enabled in the sandbox Worker. Local Node defaults to true; set a variable to `false` to disable that adapter. Settling saves four pending jobs with the same Mongo write as the registered status. Delivery is attempted after commit: mock SNS stores a unique message receipt; acknowledgement marks the job delivered and adds its activity entry. If interrupted, repeat completion or use the staff dispatch endpoint to drain up to 20 registrations per request. Delivery is at-least-once with idempotent mock consumption, not exactly-once email/SMS delivery. There is no scheduled background drainer in this demo.

## Run and share

- Node 22.18+: `npm ci && npm run build && MOCK_LOGIN_BYPASS=true LOCAL_MONGO=1 npm start`. Visit `http://localhost:4173`. This downloads/starts a real loopback mongod and stores files in `.local/mongo`. Or set `MONGODB_URI` to use an existing sandbox MongoDB and omit `LOCAL_MONGO`.
- Local containers: `docker compose up --build -d`. Same URL. The app and MongoDB run in separate containers. Data survives `docker compose down` in a named volume. Do not use `down -v` unless you intend to erase it. Compose is for a private machine; do not publish the database port.
- Hosted: `npm ci && npm run build && npx wrangler deploy`. The Worker serves static assets and the API. It **does not host MongoDB**. Configure a dedicated TLS-enabled Atlas sandbox with database-scoped credentials and a network policy permitting the chosen Worker egress. Use `npx wrangler secret put MONGODB_URI` and enter the URI directly at the private prompt. Do not put it in source, Postman, chat or browser storage. See [Cloudflare MongoDB integration](https://developers.cloudflare.com/workers/databases/third-party-integrations/mongodb/). `GET /api/health` must return 200 and identify MongoDB before sharing the hosted workflow. A 503 means missing config or unreachable DB, never a silent fallback. Verify a full fictional registration after configuring the secret. The Worker continues running independently of the developer laptop. Use `npx wrangler rollback` for a bad Worker revision; this does not revert database writes.
- Tests: `npm test` runs an isolated real MongoDB instance. `npx wrangler deploy --dry-run` checks packaging, not Atlas connectivity. Express serves the local/container API; the Worker uses the same Fetch handler directly.

## Staff login and demo schools

Normal staff sign-in requires server settings `STAFF_EMAIL`, `STAFF_SCHOOL_ID` and `STAFF_PASSWORD_HASH` (`32 lowercase hex salt:64 lowercase hex PBKDF2-SHA256 digest`, 100000 iterations). Set the verifier privately, not a plaintext password in source. Cloudflare also needs its MongoDB secret. This is a single configured administrator for one school, not an identity-management service. Staff sessions expire after eight hours; signing out invalidates the active session. No production MFA, account recovery or throttling is provided.

`MOCK_LOGIN_BYPASS=true` permits **Explore demo schools**. Each visit creates a separate dataset with three schools, four teams and 24 fictional family records. The bypass cannot select an existing school. Set it to `false` or omit it to disable. Choose a school and use **Paid or settled** to see parent names and payment status. `paid` means a confirmed payment; `settled` means funds available in the simulation.

## Automated walkthrough

After `npm ci`, install the test browser with `npx playwright install chromium`. Run `npm run walkthrough` to watch the staff and parent journey in separate browser windows. The defaults are 650 ms per action plus 2000 ms at six milestones. For a slower presentation, run `PW_STEP_MS=1000 PW_HOLD_MS=3500 npm run walkthrough`. Both accept integers from 0 to 10000 ms. `npm run test:e2e` runs all browser scenarios headless without presentation delays. Tests use disposable MongoDB and local ports 42831 and 42832; they do not touch a hosted school.

## Running the test suite

Run `npm run coverage` after installing Chromium to execute both Mocha and Playwright and enforce 85% globally for statements, branches, functions and lines across application TS/TSX in `server/`, `client/src/` and `shared/`. An HTML report is generated in `coverage/`. For Mocha alone, run `npm ci` and `npm test` with Node 22.18+ and dev dependencies enabled. Mocha discovers TypeScript tests in `test/`. No Atlas URI, Docker daemon, provider account or Cloudflare login is needed. On first use, mongodb-memory-server obtains a matching mongod binary (network/cache access required); the machine must allow child processes and loopback sockets. Test fixtures start isolated MongoDB instances and the HTTP suite starts a separate Express process on an ephemeral port. They never use your hosted database.

| File | What it verifies |
| --- | --- |
| `test/unit.test.ts` | Registration gate and payment transitions, disabled-by-default mock guards, stable outbox IDs, and React escaping of harmless HTML-like labels in the actual signing and checkout components. |
| `test/http.test.ts` | HTTP bearer authentication, cookie-only rejection, staff/parent role checks, school and family record isolation, secret-field redaction, request validation, expired invitations, disabled adapters, browser origin checks and a bounded latency smoke test. |
| `test/workflow.test.ts` | Invite, accept, sign, pay, settle, complete and revoke against MongoDB. Includes rejected out-of-order actions and repeated completion. |
| `test/recovery.test.ts` | Concurrent identical payment requests, conflicting key reuse, duplicate mock notification delivery and recovery after a lost acknowledgement. |

For a focused run, use `npx mocha --timeout 30000 test/http.test.ts` (or another file above). The performance check times 32 successful HTTP roster reads including JSON decoding, four at a time, against a nine-record school. It prints p95 and fails above 2 seconds locally. This does not measure Atlas latency, large rosters, Worker cold starts or sustained capacity. The rendering checks are component regressions, not an all-page XSS audit. Cross-site protection supplements bearer authentication: explicit foreign Origins or cross-site Fetch Metadata are rejected on writes; non-browser API clients can omit those headers but cannot bypass scoped authorization. For Express behind TLS termination, configure the deployment's trusted external origin/proxy before serving browsers; the fixture uses direct loopback HTTP. Tests do not establish production identity, live-provider security or full code coverage.

## Walkthrough and flowchart

```mermaid
flowchart TD
    Workspace["Staff creates a private sandbox workspace"] --> Invite["Create athlete and team invitation"]
    Invite -->|Revoke before acceptance| Revoked["Invitation revoked"]
    Invite -->|Accept once| Form["Parent submits grade"]
    Form --> Sign["Mock DocuSign records completed signing"]
    Sign --> Intent["Create or reuse the $75 USD mock PaymentIntent"]
    Intent --> Paid["Simulate payment success: paid, not registered"]
    Paid --> Settled["Simulate funds available: settled"]
    Settled --> Gate{"Signed and settled?"}
    Gate -->|No| Pending["Registration remains in progress"]
    Gate -->|Yes| Registered["Atomic write: register athlete and queue parent/staff notices"]
    Registered --> Notices["Deliver simulated notifications with idempotent retries"]

    classDef complete fill:#dcfce7,stroke:#15803d,color:#14532d;
    classDef pending fill:#fef3c7,stroke:#b45309,color:#78350f;
    class Registered,Notices complete;
    class Paid,Pending pending;
```

Use **Create staff workspace**, enter a fictional name and pick a team. Send the generated invite link or use **Accept as parent**. Complete the form, signing, intent, confirmation, and settlement in order. Refreshing/reopening in the same browser resumes the current desk. Return to staff to see roster status. Invites expire after 24 hours. Tokens are browser-local bearer capabilities scoped to the staff workspace or one parent's registration. They are not production identity management. Clearing browser storage loses access; account recovery, password login and phone MFA are not implemented. A staff member acting as parent is a demo shortcut.

## API and data

The API explorer runs actual requests against the current origin with the active demo token. Import [client/public/athletics.postman_collection.json](client/public/athletics.postman_collection.json) into Postman, set `baseUrl`, then run from Readiness through Confirm registration in order. Tokens, invitation and registration ID are captured automatically. For revoke, use the saved `staffToken` as `token` and an unaccepted registration ID. Public routes: health, workspace creation, single-use invite acceptance. All other routes require `Authorization: Bearer <token>`.

| Method | `/api/` route | Purpose |
|---|---|---|
| GET | health | Check MongoDB connectivity |
| POST | workspace | Create isolated school and staff capability |
| POST | invites | Staff: store athlete and team, issue one-use invitation |
| PATCH | students/:id/revoke | Staff: invalidate outstanding invitation |
| POST | accept | Exchange invite for parent capability; record staff notice |
| GET | students, students/:id | Scoped roster or registration detail |
| POST | students/:id/form, students/:id/sign | Save grade or simulate completed signing |
| POST | students/:id/intent, students/:id/confirm | Create/reuse mock intent or simulate successful payment |
| POST | students/:id/settle, students/:id/complete | Simulate settlement or recheck completion |

Zod validates submitted form data. Authorization scopes queries by staff school or parent token hash. `400` invalid input; `401` invalid token; `403` wrong role; `404` unavailable resource; `409` invalid ordering, stale write or unusable invite; `503` database not ready. Authentication is enforced on the API, not just in React.

Mongo database `athletics_sandbox`: `schools` contains the school ID, staff capability hash and creation time. `registrations` contains school reference, athlete, team, grade, invitation digest/expiry, parent capability hash, document status/envelope ID, fee in integer minor units, currency, intent ID, payment status, registration state, notices and concurrency version. Signature, fee and notice state are embedded to support a single atomic MongoDB document update. No plaintext bearer token, card number, bank data or signature image is stored in MongoDB. Both mock notification recipients are recorded in the registration, not delivered externally.

## How Stripe would work beyond the mock

1. **Intent:** the authenticated parent asks the API to pay an assigned fee. The server looks up ownership, signed document, amount and currency. In production it would call `POST /v1/payment_intents` with a stable idempotency key for that registration and fee version. Persist the returned intent ID before trying to create another. The simulator instead generates a stable `pi_demo_` ID. Idempotency does not lock a bank transaction or establish settlement.
2. **Confirmation:** real card details would go from Stripe Elements directly to Stripe. The API returns only the client secret to the authorized payer. Additional authentication, failure or processing can occur. A browser success screen is not proof of payment. The mock Confirm button substitutes for provider confirmation; it is intentionally forbidden as an authority for real charges.
3. **Paid:** a production webhook would verify the Stripe signature over the untouched request body, match account, intent, amount and currency, persist the event ID with the state update, and acknowledge only after that write. Duplicate or out-of-order events must not reopen or double-complete a registration. This demo has no live webhook endpoints.
4. **Settled:** the school's proposed milestone is the charge's linked balance transaction becoming **available** in Stripe, not `payment_intent.succeeded`, not the expected `available_on` date alone, and not a bank payout. A real reconciler must retrieve the charge and balance transaction, check actual status and retry pending entries. If school policy requires bank payout reconciliation, implement that separately; available funds may later be refunded or disputed.
5. **Transactional completion:** there is no distributed transaction between Stripe, DocuSign and MongoDB. The sandbox verifies stored document and fee states, then atomically sets registered and queues the four recipient/channel jobs with a version check. Repeated completion returns the existing result. Concurrent changes can return 409; reread before retrying. A production SNS sender should consume a durable outbox and tolerate repeated deliveries. Final notices do not imply an irreversible payment.

## Production gates

Before handling actual families: introduce OIDC/phone MFA, school identity provisioning, invite recipient binding and recovery, secure sessions, privacy/retention controls, rate limits and quotas, indexed scoped queries and pagination, monitoring, backups, authenticated DocuSign/Stripe callbacks, event receipts and reconciliation, refund/dispute policy, and a notification worker. The public sandbox is for short demonstrations, not unbounded use. Mock state transitions must be removed or isolated from live credentials before enabling real providers. Live DocuSign, Stripe, SendGrid and Twilio would run at their respective providers; SNS would live in the school's AWS account. No such services are provisioned here.
