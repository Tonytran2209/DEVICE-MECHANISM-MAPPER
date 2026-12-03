# Device Mechanism Mapper

A responsive frontend quiz for F.Learning Studio, based on the supplied Device Mechanism Mapper brief and prototype. The quiz opens directly without a site header, hero, supporting marketing sections or footer. Brand colors, Rethink Sans headings, Inter body text and the original orange/gray logo follow the supplied F.Learning brand guidelines.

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

- `public/index.html`: quiz-only semantic shell
- `public/style.css`: responsive visual system
- `public/app.js`: UI state, local drafts, result and download
- `public/mapper.js`: questions, rules, outline and clinical prompts
- `server.js`: static HTTP server and `/health`
- `test/mapper.test.js`: decision-rule regression checks

## Design workflow credit

Design refinement used unslop by Damir Sokolovsky (https://heydamir.design/unslop, https://x.com/heydamir), licensed CC BY 4.0. Brand and content are supplied for F.Learning Studio. The interface uses the supplied brand assets and locally hosted fonts; no external image generation or runtime font service is used. The Ponytail plugin (DietrichGebert/ponytail, MIT) guided the minimal implementation approach.

## Brand implementation notes

- Source: the user-supplied `Flearning-Brand-Identity-Guidelines.md` (1.0-draft, 2026-10-30) and `flearning-assets/`.
- Confirmed source values: orange `#FF9333`, orange pastel `#FFEADA`, Rethink Sans headings, Inter body, original `F-logo-h-b.svg` copied unchanged.
- Neutral 50 uses the label value `#FCF8F3`; the source document records an unresolved mismatch with the screenshot pixel color.
- Ink `#202833`, control border `#767676`, subtle border `#D9DDE3`, spacing and component values are adopted from the document’s proposed UI extension; they are not represented as independently approved brand rules.
- Heading/body fonts are hosted under `public/assets/fonts/`, with SIL Open Font License files. Runtime requests stay same-origin.
- Hero, global header, footer and the supporting marketing section have been removed. The SVG logo lives inside the quiz aside, not a global navigation/header.
- All quiz rules, local persistence, previews and text downloads remain frontend-only.

## Processing transition

After the final validated answer, a modal confirms completion and shows the a vector redraw of the user-supplied high-five illustration, animated as an SVG loop with independent hand movement, softly fading impact rays on a 3.2-second cycle. The frontend currently waits 2.6 seconds before rendering the local result; it does not send answers to an API. Replace the transition timer with the real API await when backend processing is connected. Closing the modal or pressing Escape cancels the timer and returns to the saved answers. Reduced-motion preferences disable the animation.
