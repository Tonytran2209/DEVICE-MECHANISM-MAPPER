# Device Mechanism Mapper

F.Learning's seven-question quiz, server-side decision engine, evidence-based AI analysis, nine-section report, email delivery and Marketing Sheet sync. The interface uses the supplied brand assets and fonts. It opens directly into the quiz without a global header, hero or footer.

## Architecture

- Node.js 22+ serves the static UI and same-origin JSON API.
- PostgreSQL is required for analysis and durable reports/jobs; there is no in-memory production fallback.
- The web process also polls the durable job queue. Jobs use `FOR UPDATE SKIP LOCKED`, a five-minute lease and a per-claim fence. Email and Sheet are separate jobs so one failure does not resend the other. Keep one replica initially.
- OpenAI Responses API with Structured Outputs classifies exact quotes from Q1/Q6/Q7. A second call chooses evidence IDs for a 6–8-scene outline. The model cannot choose prices, verdict rules, references or case quotations.
- Report prose uses tailored scenarios, source excerpts and the approved library concepts. Device facts are rendered from verbatim evidence rather than unconstrained model paraphrases. Missing material remains bracketed.
- Resend sends HTML and plain text. Google Sheets receives one lead row per report ID.

## Run locally

```sh
npm ci
# Copy .env.example to .env, then configure privately.
node --env-file=.env server.js
npm run check
npm test
```

No key belongs in `public/`, a commit, a screenshot or chat. An unconfigured server still serves the interface and calculator but returns an explicit configuration error for analysis. `/api/config` exposes only boolean availability.

## Railway setup — this project

Dashboard: https://railway.com/project/f9e3bb64-83de-43fa-a883-612725302a25

Select `DEVICE-MECHANISM-MAPPER` → **Variables** → **New Variable** (or Raw Editor), add values, then apply/deploy. Keep credentials private. The database service is `Postgres` in the same project; do not reuse databases from another project.

| Variable | Value or source |
| --- | --- |
| `DATABASE_URL` | Railway reference `${{Postgres.DATABASE_URL}}` |
| `PUBLIC_APP_URL` | `https://device-mechanism-mapper-production.up.railway.app` |
| `TRUST_PROXY` | `1` on Railway; `0` for direct local access |
| `OPENAI_API_KEY` | Project API key created at https://platform.openai.com/api-keys; API billing must be funded |
| `OPENAI_MODEL` | Exact model ID available to the account with Responses + Structured Outputs; verify in OpenAI model docs/account. No baked-in model name. |
| `RESEND_API_KEY` | API key created at https://resend.com/api-keys, authorized to send from your verified domain |
| `EMAIL_FROM` | `F.Learning <reports@YOUR-VERIFIED-DOMAIN>` — replace with an actual verified sender |
| `EMAIL_REPLY_TO` | The real Marketing inbox that should receive replies |
| `RESEND_WEBHOOK_SECRET` | Signing secret for the Resend webhook described below |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Full JSON credential for the Google service account, stored only as a Railway variable |
| `GOOGLE_SHEET_ID` | The ID between `/d/` and `/edit` in the Sheet URL |
| `GOOGLE_SHEET_TAB` | `Leads` (the tab must exist) |

Railway injects `PORT`; do not hardcode it. The Dockerfile installs locked production dependencies and runs as the Node user. Startup applies the additive SQL migration under an advisory lock before listening. `/health` confirms the process started; `/api/config` confirms analysis/email availability. If database initialization fails, startup fails rather than silently losing data.

### OpenAI

1. Open https://platform.openai.com/api-keys in the intended project and create a server key.
2. Ensure that project's API billing is active; a ChatGPT subscription does not supply API credits.
3. Set `OPENAI_API_KEY` and a supported `OPENAI_MODEL` in Railway.
4. Apply/deploy. Run the live verification command below to verify actual access and evidence extraction.

### Resend and domain

1. Add a sending domain/subdomain under https://resend.com/domains.
2. Add the DNS records shown by Resend to your domain provider; wait for verification.
3. Create a sending API key; set `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`.
4. In Resend → Webhooks, add `https://device-mechanism-mapper-production.up.railway.app/api/webhooks/resend`.
5. Subscribe to `email.delivered`, `email.bounced`, `email.complained`, `email.failed`, and copy the signing secret into `RESEND_WEBHOOK_SECRET`.
6. Apply/deploy. Request one report using an email you own, check the inbox and Resend dashboard.

The receiver verifies HMAC-SHA256 with the exact raw body, a five-minute timestamp tolerance and constant-time comparison, following Svix's documented protocol. Event IDs are deduplicated. Resend submission means `sent`, not guaranteed inbox delivery. Bounce/delivery states come from verified webhooks.

### Google Sheets

1. In Google Cloud Console, create/select a project and enable **Google Sheets API**.
2. Under IAM & Admin → Service Accounts, create a service account dedicated to this tool.
3. Create a JSON key, store the whole JSON in Railway `GOOGLE_SERVICE_ACCOUNT_JSON`; do not commit the downloaded file.
4. Create the Marketing spreadsheet in the intended team Drive location. Add a tab named `Leads`.
5. Share the spreadsheet with the JSON's `client_email` as **Editor**. The app does not need access to the whole Drive.
6. Set `GOOGLE_SHEET_ID` and `GOOGLE_SHEET_TAB`; apply/deploy.
7. If reports were requested before Sheets was configured, run `node scripts/retry-sheets.js` inside the deployed service.

The app creates these 20 headers automatically when the tab is empty (A:T):

```text
Report ID | Created at | First name | Email | Q1 | Q2 | Q3 | Q4 | Q5 | Q6 | Q7 | Main result | Missing parts | Style | Detail | Minutes | Price low USD | Price high USD | Request status | Consent at
```

Records use `appendCells` anchored at column A, so optional blank answers cannot shift later rows into another logical table. Text is written as literal strings, and minutes/prices as numeric cells. Report ID in column A is used to recover from append timeouts; keep this a dedicated append-only tab. The request row is a lead record, not an inbox-delivery guarantee.

## API

- `POST /api/maps`: JSON `{answers,requestKey}`; `Authorization: Bearer <64 lowercase hex characters>`. The browser generates and retains the token for its current map. Validates all seven answers, limits requests, extracts/validates evidence, runs rules, saves the map and returns `{id,result,emailAvailable}`. Repeat request keys are idempotent for unchanged answers and the same token.
- `POST /api/reports`: JSON `{mapId,email,firstName,consent:true}` with the same bearer token. Stores consent and returns `202 {id,state}`. `(mapId,email)` is unique.
- `GET /api/reports/:id`: same token required. Returns status and the generated report when ready. Closing the tab does not cancel queued jobs.
- `POST /api/webhooks/resend`: signed raw body; no browser bearer token.
- `GET /api/config`: non-secret booleans.
- `/calculator?style=3D&detail=Standard&minutes=2&script=1&voice=1`: same formula with preselected recommendations.

The processing popup waits for the real map API; cancellation aborts the browser request and provider call where possible. Errors preserve the local quiz draft. A map token is not persisted across a full reload, so reopening the page requires creating a new map; email jobs already queued still continue.

## Source fidelity and decisions

- `knowledge/` is server-only and never exposed by static routes. Two full Markdown libraries and the original extracted brief are retained with source/version hashes.
- `npm run knowledge:build` produces four concept records and the two audience-rule cases: UV Smart / Vocareum. Both names and quotations were explicitly approved by the user in the project chat on 2026-12-03. Broader library case approvals are not inferred.
- Research is copied only from the supplied Concept Ownership Library. The Transfer Failure section uses that library's Perkins & Salomon / situated-cognition material; it does not introduce Barnett & Ceci from the prototype sample because it is absent from the supplied library.
- The actual Concept Library maps **System → components** and **Structure → relationships**. This takes priority over reversed labels in prototype samples. UI labels remain What it is / How it connects / What happens / Why it matters.
- The eight-step brief controls results. When materials include Animation, it supersedes intrinsic static/video limitations; if necessary, fallback checks what Q1 does not describe. This resolves the brief's ambiguous mixed-media condition explicitly.
- Q6 is a reported misunderstanding; it is never accepted as a positive clinical fact. Unsupported correction, duration, dosage, efficacy, regulatory approval or failure-response content stays missing.
- The heart-patch/pen prototype illustrations contain assumptions absent from their input (chest location, continuous recording, review and dose-confirmation behavior). Production does not copy those assumptions.
- `public/pricing.js` mirrors the public F.Learning calculator's concept fee + duration × animation rate + duration × script/voice rates, retrieved 2026-12-03. Future rate updates must be reconciled against that source. The tool's own calculator supports the recommended styles and Standard/Premium tiers; it is not a rebuild of every style in the external calculator.

## Verification

```sh
npm run check
npm test
npm audit --omit=dev
```

For actual OpenAI + PostgreSQL checks **inside the Railway service**, with its configured variables:

```sh
node scripts/live-check.js
```

This runs the two brief examples through real extraction and outline generation, checks evidence/diagnosis/layer/price invariants and database connectivity. It does not send emails. It spends a small amount of API credit. Do not label mocked tests as live provider verification.

Email retries use a stable Resend idempotency key and a persistent job state. Automatic sending stops for requests older than 23 hours to avoid ambiguous replay beyond the provider's 24-hour key window. Such sends need manual receipt review. Failed Sheet jobs can be retried independently with the script above. Do not blindly reset failed email jobs.

## Design credits

Uses the supplied F.Learning logo and locally hosted Rethink Sans/Inter with their OFL licenses. Design refinement used unslop by Damir Sokolovsky (https://heydamir.design/unslop, CC BY 4.0) and Ponytail (https://github.com/DietrichGebert/ponytail, MIT). The processing SVG is traced from the user-supplied artwork.

### Report email branding

The sender display name is F.Learning Studio; EMAIL_FROM still controls the actual sending address. The original brand SVG is exported to public/assets/F-logo-email.png (640 × 140) and embedded as a CID inline attachment. The HTML uses email-safe tables, Arial fallbacks, inline styles, responsive width, and preserves all nine report sections. Plain text remains included.

Inbox avatars are controlled by the receiving mail client, not the HTML template. In Lark, inspect the received original message authentication results (SPF, DKIM, DMARC) before diagnosing a question-mark identity indicator. A verified Resend domain alone does not prove the received message passed every check. BIMI display also depends on receiver support; do not promise Lark will display a BIMI logo. Changing DMARC affects other senders on the domain and needs an inventory before enforcement.
