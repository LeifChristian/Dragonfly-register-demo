# DragonFly Athletics

Athlete registration demo with staff and parent workflows, document signing, payment status, and school-scoped records.

**Stack:** React · TypeScript · Express · MongoDB · Vite · Cloudflare Workers

> Independent sandbox. Signing, payments, and notifications use mock providers; no money or messages are sent. Use fictional data only.

## Run locally

Requires **Node 22.18+**.

1. Install: `npm ci`
2. Build: `npm run build`
3. Start: `MOCK_LOGIN_BYPASS=true LOCAL_MONGO=1 npm start`
4. Open **http://localhost:4173** and select **Explore demo schools**.

Local MongoDB downloads on first use and persists data between runs. To use an existing database, set `MONGODB_URI` instead of `LOCAL_MONGO`.

**Docker alternative:** `docker compose up --build -d` starts the app and MongoDB at the same URL.

## Registration flow

![Invite, sign, pay, settle and register](docs/diagrams/registration.svg)

Registration requires **completed signing and settled payment**. Payment confirmation alone is not completion.

## Project layout

| Area | Responsibility |
| --- | --- |
| [client/src/main.tsx](client/src/main.tsx) | React desk, registration UI, API explorer |
| [server/api.ts](server/api.ts) | Shared API handler; authentication and workflow rules |
| [server/index.ts](server/index.ts) | Express entry point for local and container use |
| [server/worker.ts](server/worker.ts) | Cloudflare Worker entry point |
| [shared/contract.ts](shared/contract.ts) | API explorer and Postman contract |
| [scripts/export-postman.mjs](scripts/export-postman.mjs) | Postman collection generation during build |

## Checks

| Command | Purpose |
| --- | --- |
| `npm run build` | Generate Postman collection and bundle the client |
| `npm test` | Unit, HTTP, contract, workflow, and recovery tests |
| `npm run test:e2e` | Headless browser tests |
| `npm run coverage` | Combined suites with an 85% coverage threshold |
| `npm run walkthrough` | Visible staff-and-parent browser walkthrough |

Browser tests require `npx playwright install chromium`. Tests use disposable MongoDB instances, not the configured application database. These commands describe available checks, not their latest pass status.

## Documentation

- [User guide](docs/guide.md)
- [Configuration, deployment, API, and security reference](docs/technical-reference.md)
- [Postman collection](client/public/athletics.postman_collection.json)

Cloudflare hosts the app and API; MongoDB must be provisioned separately. See the technical reference before deploying.
