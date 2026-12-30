# GoStudio Creative Agent

A Next.js creative agent chat app built on the `@fal-ai/client` Agent SDK (alpha). Users can describe an image or attach a reference photo to edit, pick an image model, track live progress, and manage their own personal chat history.

## Version 1 — shipped

- **Chat creative workspace**: Prompt composer with clickable examples, live SSE progress card, clarification questions, stop/cancel, retry, error/incomplete states, result cards with download, Before/After toggle for attached image edits, and change sigils.
- **Image model picker**: Dropdown placed beside the attach button, validated server-side against a single allowlist in `lib/models.ts`:
  - New image: `fal-ai/flux/schnell` (default), `fal-ai/flux/dev`, `google/nano-banana-2.1`, `openai/gpt-image-2`
  - Image edit: `google/nano-banana-2.1/edit` (default), `openai/gpt-image-2/edit`
  - Result cards show the model that actually ran and flag when it differs from the requested model. Retry keeps the same model.
- **Immediate runs**: Sending a prompt starts generation right away without a redundant local pre-run approval screen.
- **Video mode status**: Clearly informs users that video generation is not available at the moment and disables video submission.
- **Conversation history**: List, reopen, start new chats, and an Antigravity-style 3-dots menu on each chat with **Rename** and **Delete** (in-page confirmation; cancels active runs before deleting and keeps the chat if cancel fails).
- **Incognito mode**: Icon-only hat-and-glasses button in the header (`aria-pressed`, keyboard focus ring, visible on mobile). Turns the entire app into a dark violet theme (`data-incognito="true"`), keeps incognito chats in React state only (never in `localStorage` or Recent), warns when leaving an active run, and displays `"Not saved in this browser. Prompts are still sent to fal."`.
- **Login & per-user history**: Email/password registration and login using `node:crypto` salted `scrypt` hashes and an HMAC-signed `HttpOnly` cookie. Guests can type a prompt, attach an image, and hit Enter — the Login/Register modal opens and restores their prompt and image right back into the request box after signing in. Each user's history is scoped under their own `localStorage` key, and `/api/runs` returns `401` when unauthenticated.
- **Mock & live runners**: `RUNNER=mock` (default) lets you test the full UI without spending credits; `RUNNER=fal` connects to the fal Agent SDK on the server without exposing `FAL_KEY` to the browser.

## Version 2 — next, in priority order

1. **Video generation & video/URL references**: Enable live video generation and accept user video/URL inputs alongside image uploads.
2. **Server-backed conversation storage**: Persist chats and generated media in a database so history syncs across devices and browsers.
3. **Exact cost previews & strict model pinning**: Surface reliable per-model cost estimates before generation and pin edit models once supported by the fal Agent SDK request schema.
4. **Saved skills / reusable recipes**: One-click prompt + model presets for recurring creative workflows.
5. **Rich structured forms (OpenUI)**: Render richer interactive controls for agent questions and multi-step workflows.
6. **Audio & 3D generation**: Expand beyond images and video once the core media loop is mature.

## Run locally

Requires Node.js (v20+) and npm.

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `RUNNER` | No | `mock` (default) or `fal` |
| `FAL_KEY` | For `RUNNER=fal` | Server-only fal API credential. Never prefix with `NEXT_PUBLIC_`. |
| `AUTH_SECRET` | No | Secret used to sign session cookies. If omitted, a random secret is generated locally in `data/.session-secret`. |

### Testing in mock mode

With `RUNNER=mock`, no API key or credits are needed:
- Register an account (or type a prompt + attach an image first, press Enter, then register/log in to see the draft return to the request box).
- Try prompts containing `test:slow`, `test:question`, or `test:fail` to exercise slow progress, clarification questions, and error/retry states.
- Test the model picker (auto-switches between new/edit lists when an image is attached/removed).
- Test the 3-dots menu on Recent chats (**Rename** and **Delete**).
- Toggle the header **Incognito** icon to verify the dark violet theme and in-memory chat behavior.

### Testing with fal (`RUNNER=fal`)

Add `RUNNER=fal` and your `FAL_KEY` to `.env.local`, then restart the dev server.

## Commands

```powershell
npm run typecheck   # TypeScript check (tsc --noEmit)
npm run build       # Production Next.js build
npm run dev         # Start local dev server
```

## Notes on `@fal-ai/client` (1.11.0-alpha.4)

- `AgentGenerationTask` in the installed SDK types only includes `"text-to-image"`, `"text-to-video"`, `"image-to-video"`, `"music"`, `"text-to-speech"`, `"sound-effects"`, and `"image-to-3d"` (no dedicated image-edit task key).
- `lib/falRunner.ts` passes the chosen model through `fal.generation_settings_overrides.preferredModels["text-to-image"]` and `groups["text-to-image"].model`, and also names it in the instruction sent to the agent.

## File map

- `app/page.tsx` — Server component that passes `runnerMode` and `initialUser` to the client.
- `app/layout.tsx` — Root HTML shell and metadata.
- `app/globals.css` — Light and incognito dark-violet CSS variables, responsive layout, chat menus, and auth modal styles.
- `app/api/auth/register/route.ts` — Creates an account and sets the signed session cookie.
- `app/api/auth/login/route.ts` — Verifies credentials and sets the signed session cookie.
- `app/api/auth/logout/route.ts` — Clears the session cookie.
- `app/api/auth/me/route.ts` — Returns the currently signed-in user (or `null`).
- `app/api/runs/route.ts` — Requires login, validates model IDs, and starts mock or fal runs immediately.
- `app/api/runs/[id]/route.ts` — SSE stream for run snapshots.
- `app/api/runs/[id]/answer/route.ts` — Handles clarification answers and plan actions.
- `app/api/runs/[id]/cancel/route.ts` — Cancels an active mock or fal run.
- `app/api/runs/recover/route.ts` — Restores a pending run after a server restart.
- `components/CreativeApp.tsx` — Main workspace: auth state, guest draft preservation, per-user history, incognito mode, rename/delete menu, and SSE wiring.
- `components/PromptBox.tsx` — Image/Video tabs, unavailable-video notice, image attachment preview, model picker (left of send controls), and incognito privacy note.
- `components/AuthModal.tsx` — Login / Register modal styled for both themes.
- `components/ProgressCard.tsx` — Live run progress card with Stop action.
- `components/QuestionCard.tsx` — In-thread clarification/approval input card.
- `components/ResultCard.tsx` — Media display, Before/After toggle, download link, requested vs. actual model note, retry, and follow-up.
- `components/PlanCard.tsx` — Plan card component (kept for legacy/server approval views).
- `components/EditEdge.tsx` — Numbered change sigils linked to requested-change lines.
- `lib/models.ts` — Single source of truth for allowed new-image and edit-image model IDs.
- `lib/auth.ts` — Local user persistence (`data/users.json`), password hashing, and signed session cookies.
- `lib/types.ts` — Shared `RunSnapshot`, `PlanStep`, and `Artifact` types.
- `lib/runStore.ts` — In-memory run registry and SSE publisher.
- `lib/mockRunner.ts` — Credit-free mock runner for testing all UI states.
- `lib/falRunner.ts` — Server-only `@fal-ai/client` Agent SDK adapter.
- `public/placeholder.svg` — Labeled preview image returned by the mock runner.
