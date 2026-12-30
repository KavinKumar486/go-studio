# GoStudio Creative Agent — One-Page Write-Up

## Version 1 — shipped

- **Core image workflow**: Chat-based creative agent with clickable examples, image upload/preview, live SSE progress updates, clarification questions, stop/cancel, retry, error/incomplete states, result cards with download, Before/After toggle for attached image edits, and change sigils.
- **Image model picker**: Mode-aware dropdown next to the attach button, backed by a single server-enforced allowlist in `lib/models.ts` (`fal-ai/flux/schnell` default for new images; `google/nano-banana-2.1/edit` default for edits). Result cards show the model that actually ran and flag mismatches with the requested model. Retry keeps the same model.
- **Immediate execution**: Removed the redundant local pre-run approval card so sending a prompt starts work right away without an extra click that repeated the user's own prompt.
- **Honest video state**: Video generation is disabled with a clear `"Video generation is not available at the moment."` notice instead of failing silently or faking output.
- **Conversation management**: Recent chats with a 3-dots menu for **Rename** and **Delete** (in-page confirmation that cancels any active run first and keeps the chat if cancel fails).
- **Incognito mode**: Header icon toggle (inline SVG, `aria-pressed`, visible focus ring, mobile-friendly) that shifts the entire app to a dark-violet theme (`data-incognito="true"`). Chats stay in React state only — never written to `localStorage` or Recent — with a confirmation prompt before leaving an active run and clear copy: `"Not saved in this browser. Prompts are still sent to fal."`
- **Accounts & personal history**: Email/password login and registration using Node's built-in `crypto` (salted `scrypt` + HMAC-signed `HttpOnly` cookie), per-user `localStorage` history, and protected `/api/runs` (`401` when logged out). Guests can write a prompt and attach an image before signing in; after login/register, their draft returns directly to the request box.
- **Dual runners**: `RUNNER=mock` (default) exercises the full UI credit-free; `RUNNER=fal` connects to `@fal-ai/client` (`1.11.0-alpha.4`) strictly on the server so `FAL_KEY` never reaches the browser.

## Version 2 — next, in priority order

1. **Video generation & video/URL references**: Add live video generation and accept video/URL inputs alongside image uploads so users can start from more source material.
2. **Database-backed persistence**: Move users and chat history from `data/users.json` + `localStorage` to Postgres/SQLite so history syncs across devices and survives serverless redeploys.
3. **Model-specific cost estimates & stricter edit pinning**: Surface accurate prices before paid runs and use strict edit-model pinning if/when supported by the fal Agent SDK request schema.
4. **Saved skills / reusable recipes**: One-click prompt + model presets for recurring creative workflows.
5. **Rich structured forms (OpenUI)**: Replace plain input prompts for multi-step agent clarifications with structured controls.
6. **Audio & 3D generation**: Expand modalities once image and video editing are rock-solid.

## User problems and product choices

I focused on four moments where creative tools lose user trust:

1. **Friction before the first result**: An extra local approval card that just echoed the prompt without verified pricing added a click with zero new information. Removing it let users get straight to live progress.
2. **Mystery around which model ran**: When an agent can choose or fall back to a different model, users need visibility. Passing the chosen model and displaying `actualModel` (flagging any mismatch) makes results predictable and retryable.
3. **Privacy and personal history**: Creative prompts and uploads are personal. Adding lightweight per-user login *plus* a guest-first flow (draft + image survive login/register and land back in the request box) avoids losing work on sign-in. Incognito gives users a clear, one-click way to keep experiments out of browser storage while remaining honest that prompts still go to fal.
4. **Graceful failure over fake capability**: Rather than mocking video output or adding fragile native dependencies (like `better-sqlite3`), I kept the mock honest about video limits and used built-in `node:crypto` + a local JSON store for V1.

## What I learned

- **SDK alpha constraints matter**: In `@fal-ai/client@1.11.0-alpha.4`, `AgentGenerationTask` has `"text-to-image"` but no dedicated image-edit task key, and strict step pinning (`model_pinned: true`) only exists on `agent.plans.update` rather than the initial `agent.stream()` call. Working directly against the installed `.d.ts` types kept the adapter honest instead of guessing unsupported fields.
- **State boundaries simplify reliability**: Keeping `FAL_KEY` server-only, enforcing one model allowlist on both client and server, using idempotent `requestKey`s, and keeping incognito chats isolated in React state prevented accidental leaks and made edge cases (delete during active run, refresh recovery, logout) easy to reason about.
- **Next steps before production**: Swap `data/users.json` and the in-memory `runStore.ts` for a persistent database when deploying to multi-instance/serverless hosting, and add human-friendly model labels alongside raw fal IDs.
