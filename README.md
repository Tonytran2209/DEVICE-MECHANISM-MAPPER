# Device Mechanism Mapper

A responsive frontend quiz for F.Learning Studio, based on the supplied Device Mechanism Mapper brief and prototype. Cream surfaces, orange actions, black outlines and a bespoke SVG device storyboard follow the supplied visual reference.

## Run locally

Requires Node.js 22 or later. There are no runtime dependencies and no frontend build step.

```sh
npm install
npm start
```

Open http://localhost:3000. `npm run dev` restarts the server when files change. `npm run check` checks JavaScript syntax; `npm test` runs the rule/outline tests.

## Deploy to Railway

1. Create a Railway project from this GitHub repository.
2. Railway can build the included Dockerfile; the application starts with `node server.js` (or `npm start` outside Docker).
3. Keep Railway's injected `PORT`; the server binds to `0.0.0.0`.
4. The included `railway.json` configures `/health` as the healthcheck endpoint.
5. Generate a public domain under service networking and test the quiz on desktop and mobile.

No database, API keys or persistent volume are required for this frontend. The Dockerfile runs as the non-root Node user. There is no deployment initiated by this repository setup.

## Implemented

- Seven-question quiz with progress, back navigation, optional questions and validation.
- Exclusive “Nothing yet” selection, local draft recovery, example device and start-over confirmation.
- Rule-based verdict and format, five-scene draft, eight-scene outline preview and text download.
- Responsive layouts, native form controls, keyboard focus, reduced-motion preference, modal Escape handling and print styles.
- Same-origin static server, health route and security headers.

## Frontend scope and next integration

The frontend does not send answers or an email address to a server. Drafts remain in browser localStorage, so users should leave out confidential information. When storage is unavailable, the current tab still works.

`public/mapper.js` is the domain boundary. The current extractor intentionally keeps only the supplied device text and marks unverified layers as missing. It does not infer clinical facts. Connect a validated AI extraction response before treating the map as a complete semantic analysis. Rule logic is deterministic; do not let the model choose price, format or diagnosis rules.

Recommended next API contracts:

- `POST /api/maps`: accept validated Q1–Q7, extract evidence-backed layer data, run rules and return a map ID plus the structured result.
- `POST /api/reports`: accept map ID and contact information, persist an idempotent queued report request; return 202.
- Worker: generate validated report JSON, render approved email template, send through the email provider, sync Google Sheet independently.
- Email webhook: verify provider signature before updating delivery status.

Do not put API keys in `public/`. Add rate limits, abuse controls and consent appropriate to collection when introducing email capture. Escape model output and keep research/client quotations restricted to approved content IDs.

### Content decisions still needed

- Brief vs prototype: this version selects Vocareum for procurement/investors and UV Smart for other audiences, following the written brief. Case details and quotes are withheld until approved library content is supplied.
- Live rates are absent. The calculator opens without prefilled options; the UI does not fabricate a price range.
- Mixed media containing animation is treated as having no inherent material gap, with conservative description-gap fallback.
- Research citations await the approved Concept Ownership Library. No outside research is generated.
- English interface copy matches the source prototype and intended audience.

## Files

- `public/index.html`: semantic shell and native SVG illustration
- `public/style.css`: responsive visual system
- `public/app.js`: UI state, local drafts, result and download
- `public/mapper.js`: questions, rules, outline and clinical prompts
- `server.js`: static HTTP server and `/health`
- `test/mapper.test.js`: decision-rule regression checks

## Design workflow credit

Design refinement used unslop by Damir Sokolovsky (https://heydamir.design/unslop, https://x.com/heydamir), licensed CC BY 4.0. Brand and content are supplied for F.Learning Studio. The interface follows the user's visual reference; no external image generation or remote font dependencies are used.
