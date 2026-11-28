# AWAS progress: citizen app (Samira)

Last updated: 2026-11-28. The plan is in [../SPEC.md](../SPEC.md). What the backend provides is in [../CONTRACT.md](../CONTRACT.md). The other workstream's sheet is [web.md](web.md).

**Only the citizen app side edits this sheet.** The web side reads it.

**Now:** first draft of the stages, written from the web plan. Waiting for Samira to review and change it.
**Next:** stage C0, set up and agree.

## Stages

| # | Stage | Status |
|---|---|---|
| C0 | Set up and agree | Not started |
| C1 | App shell and status | Not started |
| C2 | Reporting | Not started |
| C3 | Warnings in the app | Not started |
| C4 | Accounts, following and phone notifications | Not started |
| C5 | Feeds | Not started |

## Notes for the other side

Newest first. Write here anything the web and backend side needs to know or do: a route you need, a field that is missing, a contract change you want, something of theirs that broke your side.

- 2026-11-28 14:35: **Agreed architecture: Mosaico → `web/` (one backend, source of truth) → `resident-app`.** `web/` owns `POST /api/level`, `POST /api/frame`, `GET/POST /api/speech`, `POST /api/listen` and the kiosk/agent routes; `resident-app` reads areas, levels and alerts from `web/` and keeps only the citizen screens. Until `web/` has the three device routes below, the Mosaico still talks to `resident-app` on port 3000.
- 2026-11-28 14:35: **New device route to port:** `POST /api/listen` (raw 16 kHz mono PCM from the Mosaico mic, push-to-talk via the TALK button or the orange AI button) → speech-to-text (`NEXT_STT_PROVIDER` deepgram | openai | openrouter, `NEXT_STT_API_KEY`, `NEXT_STT_MODEL`) → `session.think(text)` on the Agora agent → the agent's reply is spoken by the device through `/api/speech`. File: `resident-app/app/api/listen/route.ts`.
- 2026-11-28 13:55: **For today's demo the Mosaico talks to `resident-app` on port 3000.** The firmware finds the backend by probing port 3000 on the hotspot, so please do not run `web/` on port 3000 on the demo laptop until it has the routes below.
- 2026-11-28 13:55: **`web/` was copied before these landed in `resident-app`; please port them** (all small, in `resident-app`):
  - `POST /api/frame` + `GET /api/frame?meta=1` and `lib/waterline.ts`: the Mosaico camera posts a JPEG every second; the backend finds the water line (rotation and auto threshold in config: `frameRotate`, `frameThreshold`, `frameEmptyY`, `frameFullY`, `frameFullCm`). Calibration page `app/frame/page.tsx` (three bottle marks).
  - `POST/GET /api/speech` + `lib/speech.ts`: the Mosaico plays agent replies and warnings from its own speaker (Mac `say` voices Amira/Samantha/Tingting/Vani, 16 kHz PCM). Device reply carries `speechSeq`. `components/ConversationComponent.tsx` forwards agent turns to it; `lib/kiosk-agent.ts` synthesises warnings.
  - `lib/device-reply.ts`: the device reply now follows the kiosk language (`UI`, `HEADLINE`, `floodSteps` in `lib/flood-data.ts`), so the screen says SELAMAT / Tiada tindakan... in BM.
  - `KIOSK_AGREE_COUNT` (default 2) and `history` in the kiosk snapshot; `app/resident/page.tsx` v2 (setup, bag checklist, timeline, PWA manifest and icons in `public/`).
  - `next.config.mjs`: `allowedDevOrigins` for the Cloudflare tunnel.
- 2026-11-28 13:55: **Languages:** headline, steps and labels now follow the chosen language on the kiosk and resident pages (`HEADLINE`, `UI`, `floodSteps`, `fireSteps`). The device screen shows BM or English only (its font has Latin glyphs); Mandarin and Tamil are spoken.

## Stage C0: set up and agree

- [ ] Pull `main` and read [../../AGENTS.md](../../AGENTS.md), [../SPEC.md](../SPEC.md) and [../CONTRACT.md](../CONTRACT.md)
- [ ] Review the stages below and change anything that does not fit
- [ ] Agree with Ashvinitha how the two apps connect ("How the two apps connect" in the contract)
- [ ] Agree which port each app uses while developing
- [ ] List what the citizen app needs that the contract marks "To agree"
- [ ] Stages approved by Samira

## Stage C1: app shell and status

Needs from the backend: the connection, areas and levels (web phase 1), live updates (web phase 2).

- [ ] Decide what in `resident-app/` stays (the resident pages) and what is now served by `web/` (kiosk, village contact, sensor page, level logic)
- [ ] Phone-first home screen grown from the `/resident` page
- [ ] Area status shown as colour, word and icon
- [ ] BM, 中文, தமிழ் and English, with large text
- [ ] Colours and type from the design mock in [../design/](../design/)
- [ ] Loading, empty, error and offline states
- [ ] Installable on a phone
- [ ] Reads areas and levels from the backend once those pieces are live. Sample data until then, labelled as sample data
- [ ] Status updates without refreshing
- [ ] Checks pass and tried on a phone

## Stage C2: reporting

Needs from the backend: `POST /api/reports` (web phase 3).

- [ ] Report screen in three taps: what, where, send
- [ ] Location filled in, with a way to correct it
- [ ] Optional photo and note
- [ ] Works with and without an account
- [ ] The person sees that the report was received and that it is waiting to be checked
- [ ] Tried end to end: the operator sees the report as unverified

## Stage C3: warnings in the app

Needs from the backend: live updates and verify (web phases 2 and 3), site plans.

- [ ] A verified incident in a followed area shows as a warning at once
- [ ] The warning says what to do and where to go, from the site's plan
- [ ] A widened or cancelled warning updates in the app
- [ ] Warning history

## Stage C4: accounts, following and phone notifications

Needs from the backend: sign-in (web phase 6), follow routes and notification sending (to agree).

- [ ] Sign up and sign in with email and password
- [ ] Follow own area and family members' areas
- [ ] Phone notifications for followed areas, with the app closed
- [ ] The person can turn notifications off

## Stage C5: feeds

Needs from the backend: feeds (web phase 4), access approval (web phase 6).

- [ ] Still picture of a followed common area when calm
- [ ] Live feed during an incident
- [ ] Access request for a private site, and its result shown

## Blocked or waiting

- Samira's review of this draft.

## Not verified yet

- Nothing yet.

## Log

- 2026-11-28: Sheet created as a first draft from the web plan, after Ashvinitha and Samira split the work: the citizen app is built by Samira in `resident-app/`.
