# Device Mechanism Mapper

F.Learning's seven-question quiz, server-side decision engine, evidence-based AI analysis, nine-section report, email delivery and Marketing Sheet sync. The interface uses the supplied brand assets and fonts. It opens on a short introduction, then leads into the quiz. Results use five scene cards and the report preserves all nine sections.

## Architecture

- Node.js 22+ serves the static UI and same-origin JSON API.
- PostgreSQL is required for analysis and durable reports/jobs; there is no in-memory production fallback.
- The web process also polls the durable job queue. Jobs use `FOR UPDATE SKIP LOCKED`, a 90-second lease and a per-claim fence. Email and Sheet are separate jobs so one failure does not resend the other. Keep one replica initially.
- OpenAI Responses API with Structured Outputs generates exact evidence quotes and the four-layer/five-card summary together, followed by a separate review. The server saves an evidence-only outline plan with that core. After email submission, one report draft and separate review expand only the missing report sections; new maps do not call an AI planner or regenerate the summary. The model cannot choose prices, verdict rules, references or case quotations.
- Report prose uses tailored scenarios and customer-facing summaries informed by the approved library concepts. Raw library excerpts and file citations are private. Device facts are rendered from verbatim evidence rather than unconstrained model paraphrases. Missing material remains bracketed.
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
- `npm run knowledge:build` produces four concept records and the two private library case records: UV Smart / Vocareum. Public case copy is separately curated in `src/client-cases.js` from the supplied prototype; this does not approve other library excerpts.
- Research topics are selected only from the supplied Concept Ownership Library and restated for the customer; no raw library prose, file names, page references, hashes or internal evidence IDs appear in customer output. The Transfer Failure section uses that library's Perkins & Salomon / situated-cognition material; it does not introduce Barnett & Ceci from the prototype sample because it is absent from the supplied library.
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

Uses the supplied F.Learning logo and locally hosted Rethink Sans/Inter with their OFL licenses. Design refinement used unslop by Damir Sokolovsky (https://heydamir.design/unslop, CC BY 4.0) and Ponytail (https://github.com/DietrichGebert/ponytail, MIT). The processing SVG uses the supplied cards-to-steps.html animation, with a matching static SVG for reduced-motion preferences.

### Report email branding

The sender display name is F.Learning Studio; EMAIL_FROM still controls the actual sending address. The original brand SVG is exported to public/assets/F-logo-email.png (640 × 140) and embedded as a CID inline attachment. The HTML uses email-safe tables, Arial fallbacks, inline styles, responsive width, and preserves all nine report sections. Plain text remains included.

Inbox avatars are controlled by the receiving mail client, not the HTML template. In Lark, inspect the received original message authentication results (SPF, DKIM, DMARC) before diagnosing a question-mark identity indicator. A verified Resend domain alone does not prove the received message passed every check. BIMI display also depends on receiver support; do not promise Lark will display a BIMI logo. Changing DMARC affects other senders on the domain and needs an inventory before enforcement.

### Report privacy and delivery target (2026-12-03)

The latest user instruction makes both knowledge libraries private inputs. `customerReport()` is the only outward report projection, used by the report API and both email formats, including when an older saved report is rendered. Provenance stays in the server-side saved report for audit. Customer research summaries retain only the bibliographic names already present in the library. Client names approved in chat may appear with authored summaries, never raw library entries or quotations. `publicMap()` removes raw client-library records from the map API.

The seven-answer popup opens and immediately POSTs `/api/maps`; the provider request starts after validation/rate checks. There is no animation timer gating the response. For new maps, one combined evidence/summary generation and one review share a 45-second request budget. Invalid evidence fails the request; rejected summary fields use grounded fallback text. The server saves the evidence-only plan without calling another model. Full report drafting and review start only after the email request is saved. Older maps without a saved plan retain the 45-second planner/fallback path. Previously saved maps with a full narrative still reuse it. Missing device details remain placeholders.

Delivery target: under 180 seconds from report request to recipient mail-server acceptance. This is an operational target, not an inbox delivery guarantee. Report lanes (2), email lanes (2) and a Sheet lane run independently every 500ms. Email API retries wait 5/15/30 seconds, reuse the same provider idempotency key and never create a second send to chase SMTP delays. Generated reports are available in the authenticated browser immediately, independent of email delivery. Google Sheets failures cannot delay email. Stale worker leases recover after 90 seconds.

Report status includes requested/generated/provider-accepted/delivered timestamps and an overdue flag. A 15-second check logs `delivery_sla_exceeded` once per overdue request, with no email address or report content. Signed webhook events are stored before provider matching and reconciled after receipt persistence and during the periodic check, so early or repeated events are not lost. A delayed event cannot regress confirmed delivery.

Resend may defer/retry messages after acceptance because of downstream SMTP or mailbox filtering. The historical test IDs show one message sent at 2026-12-03 09:10 UTC and delivered at 10:23 UTC, while another sent at 09:15 UTC was delivered at 09:16 UTC. The app cannot override a receiving provider's deferral. Inspect Resend's SMTP timeline and Lark Email Log for the specific rejection/deferral reason; do not change DNS or allowlists speculatively.

### Evidence-based editorial pass
New full reports run: saved reviewed core + evidence-only plan → grounded storyboard with locked web scenes → report-only editorial draft → independent claim/prose review → shared email/preview/TXT formatter.
The editor rewrites scene prose, device-specific visual proposals and clinical questions. It cannot change recommendations, prices, client cases, scene order, or turn missing facts into confirmed behavior. Unknown scene text stays bracketed; new numerical claims and private source names are rejected. The approved-claims question is always retained.

The report worker caps the editorial phase at 60 seconds within a 75-second report-generation budget. If generation, validation or claim review fails, delivery continues with the grounded storyboard; structured logs record `report_editorial_approved` or `report_editorial_fallback`. This does not guarantee inbox delivery time. Choose the model in Railway → DEVICE-MECHANISM-MAPPER → Variables → `OPENAI_MODEL`, then deploy the variable change. Every AI stage reads this environment variable through `process.env`; changing the model requires no source edit. There is no default model when the variable is absent. The chosen model must support Responses structured output and editorial `reasoning.effort=low`.

### Phase 1 prototype alignment

The supplied brief controls the eight decision steps; `Medical Device Map.html` controls scene presentation and public case selection. Its worked examples are editorial references, not additional device evidence.

- The five web-card roles remain fixed. The report frame is fixed at eight scenes for non-training and seven for training, beginning with Application, System and Structure. Process actions follow source order. Sales closes with the supplied difference in its actual evidence layer and an unconfirmed takeaway; training closes with the approved exception response and an unconfirmed takeaway.
- New maps use a server-built evidence plan; older maps can still use the AI planner. Proposed titles, visual goals and unknown descriptions cannot replace the server-owned frame. The editor writes concise scene prose and separate proposed visuals; unknown text stays bracketed. Missing web cards retain their original short input prompts.
- Reviewed repairs use the reviewer's `accepted` IDs, not an absent `approved` property. Invalid repair/review structures, private source names, unsupported numbers and filled placeholders fall back independently. One rejected field does not discard other accepted prose.
- Clinical questions share wording across scenes with the same gap. Every unresolved scene, missing layer, sales/training focus and approved-claims check remains covered after narrative and report editing. Additional unknowns can require more than five questions.
- Patients select ExEm Women's Health; procurement/management and investors select Cargoful; other audiences select UV Smart. Public copy/testimonials come only from the supplied prototype. ExEm has no invented testimonial. Saved Vocareum reports remain readable. Private library records are still excluded from customer surfaces.
- Research remains limited to the Concept Ownership Library. Training uses Perkins & Salomon / situated cognition, not the prototype's Barnett & Ceci citation. Animation continues to supersede inherent medium limitations in a mixed selection.

Acceptance fixtures keep the heart patch at False Certainty / Process priority / 3D Standard / two minutes / USD 9,540–14,800, with missing context and difference. The insulin pen stays Transfer Failure / Process priority / 3D Standard / three minutes / USD 13,310–21,200; Q6 remains a reported misunderstanding, while completion instructions and exception behavior remain unconfirmed.

Phase 1 established the content contract; phases 2–3 below now implement the request flow and presentation. Mocked regression tests verify the contract; live provider prose still requires evaluation with configured credentials.

### Phases 2–3: report flow and prototype presentation

- Creating a map never invokes full-outline planning or full-report editing. The map stores its reviewed short summary; the public response hides internal review/provenance fields. Report planning and claim review receive the saved web story, and the report preserves its layer summaries and outstanding confirmation questions.
- `requestReport()` atomically inserts the consented request plus independent report and Sheet jobs. Sheet syncing can finish before report generation. Report completion still ensures an email job and a Sheet job exist for compatibility with older queued requests; the unique job constraint prevents duplicate scheduling. Existing retry/lease/provider idempotency behavior is retained.
- Work-email validation is shared by browser and server. As in the prototype, Gmail, Yahoo, Hotmail, Outlook and iCloud domains are rejected for new requests. This is a domain filter, not proof of company ownership; old saved reports remain accessible with their original token.
- The introduction, five desktop cards, stacked mobile cards, three-state legend, compact format/price panel and outline teaser follow the prototype while retaining F.Learning branding. Preview and TXT share the report content; the HTML email retains all nine sections, the coverage caveat and bracketed unknowns. Email tables use fixed layout so the coverage table fits mobile widths.
- Brand PNGs are included in the Docker build context, including the CID email logo. No service credentials or provider configuration are embedded in the UI.

For local browser verification, use fixture-backed integrations that send no real email or Sheet data. Automated tests cover map-to-summary separation, deferred report generation, consent/work-email checks, atomic queue scheduling/rollback, independent lead syncing, legacy narratives, unchanged price rules and nine-section customer-safe output. Real provider access, PostgreSQL concurrency, mailbox rendering and receiving-server delivery must be checked in the configured deployment.

### Two-stage generation and writing quality

The normal new-map path uses two content-generation requests plus two review requests: combined evidence/summary and review before email, then report expansion and review after email. It does not make an additional outline-planning call. New maps skip repair/rewrite loops: an unsuccessful field or report draft falls back without another generation. Existing direct summary/planner helpers remain for older maps and diagnostics.

The stored version-2 core contains the four layers, five web cards, source-grounded outline plan and clinical questions. The report reuses layer text exactly. Confirmed opening, component, relationship, difference and exception cards are copied into matching full-report scenes; their text and visual direction are locked in both the model schema and server validation. Process cards can expand into distinct evidence-backed actions; the independent reviewer checks these against the saved story and original evidence. Bracketed unknowns and their questions remain unresolved until the user supplies information. Prices, verdicts, format and cases remain controlled by code.

Writing checks apply to newly generated copy, not the user's original brief. Summary text is capped at 45 words, report scenarios at 80, advice at 100, and scene text/directions and questions at 60. Common stock marketing phrases and duplicate scene/text-direction pairs are rejected. The separate reviewer also checks device specificity, distinct visual jobs, unsupported promises and consistency; a phrase list alone cannot determine prose quality. Failed report editing retains the grounded, locked storyboard and queues delivery.

`node scripts/live-check.js` now exercises the combined core and report-only editor, validates locked scenes and records total elapsed time for both supplied examples without sending emails. It fails if the report draft cannot pass review. Passing mocked tests verifies call counts and invariants, not live model quality or latency; evaluate both examples with the deployment's configured model before claiming a response-time improvement.

### Background report confirmation

After the report POST returns 202 (consented request and jobs committed), the email form shows a saved-request confirmation with the destination address and a return-to-map button. No AI or delivery polling starts automatically. Users can leave the page immediately; the server worker generates the report and sends the email independently. Reopening the popup keeps the confirmation. An optional status check enables the existing report preview/download and delivery polling while the popup remains open. The confirmation acknowledges the request, not successful email delivery.
