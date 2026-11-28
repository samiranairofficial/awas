# AWAS progress: web and backend (Ashvinitha)

Last updated: 2026-11-28. The plan is in [../SPEC.md](../SPEC.md). What the citizen app gets from the backend is in [../CONTRACT.md](../CONTRACT.md). The other workstream's sheet is [citizen-app.md](citizen-app.md).

**Only the web and backend side edits this sheet.** The citizen app side reads it.

**Now:** phase 1, foundation, has started on branch `feat/web-foundation`: `web/` begins as a copy of the prototype. The checklist below was carried over from the sheet on Ashvinitha's laptop at 13:10 on 2026-11-28, and ticks made there since then are carried in when that branch picks up this sheet.
**Next:** the rest of phase 1.

## Phases

| # | Phase | Status |
|---|---|---|
| 0 | Spec and progress sheets | Done, waiting for approval |
| 1 | Foundation | Started |
| 2 | Operator dashboard | Not started |
| 3 | Incidents | Not started |
| 4 | Live feed and operator call | Not started |
| 5 | Talking device | Not started |
| 6 | Accounts and site management | Not started |
| 7 | Citizen app | Moved to Samira, see [citizen-app.md](citizen-app.md) |
| 8 | Recording and replay | Not started |
| 9 | Hosting and hardening | Not started |

## Notes for the other side

Newest first. Write here anything the citizen app side needs to know or do: a route that went live, a field that changed, a contract change, a change to the look or to the sample data.

- 2026-11-28: The plan now lives in `docs/`, shared by both of us. Your sheet is [citizen-app.md](citizen-app.md). It is a first draft of your stages written from the web plan, and it is yours to change. Nothing in `resident-app/` was touched.
- 2026-11-28: `web/` is being set up as a copy of `resident-app/` on branch `feat/web-foundation`. From here the two folders go their own ways: `web/` becomes the backend and authority web, `resident-app/` becomes the citizen app. No backend piece in the contract is live yet.
- 2026-11-28: To agree with you in your stage C0: how the two apps connect, and which port each uses. A suggestion is in the contract.

## Phase 0: spec and progress sheets

- [x] Read the quickstart, the handover and the earlier to-do
- [x] Read the `awas` repo: prototype in `resident-app/`, firmware in `device/`, empty `web/`
- [x] Ask the product questions and record the answers in [../SPEC.md](../SPEC.md) section 5
- [x] Write the spec and this sheet
- [ ] Plan approved by Ashvinitha

## Phase 1: foundation

- [ ] Branch `feat/web-foundation` in the `awas` repo
- [ ] Copy the prototype into `web/` and confirm it runs as it does today
- [x] Spec and progress sheets moved into `docs/` at the repo root, shared with the citizen app workstream (branch `docs/shared-plan`)
- [ ] Bring `docs/shared-plan` into `feat/web-foundation`, carry over any ticks made in the old sheet, and point `web/AGENTS.md` and `web/README.md` at `../docs/`
- [ ] Database set up (SQLite, Drizzle), with tables for districts, areas, sites, devices, readings and log
- [ ] Sample data in the Klang Valley: a taman, an apartment block, an office tower, a train station
- [ ] Level logic moved from one kiosk to per device, keeping the 3-in-a-row rule, rise rate and countdown
- [ ] `POST /api/level` unchanged for the firmware, with optional `device_id`
- [ ] Request bodies checked with Zod
- [ ] `/simulator` page: pick a device, send readings, pour water, report fire
- [ ] Entry page with a door per role, shared layout, colours and type from the design mock
- [ ] Contract checks for the new and changed routes
- [ ] `pnpm run lint`, `typecheck`, `verify:api`, `build` pass
- [ ] Tried in the browser: kiosk still works, simulator readings are stored, a restart keeps the data

## Phase 2: operator dashboard

- [ ] `/dashboard` layout: map first, incident queue down the side, device list, event log
- [ ] Map with areas, sites and devices coloured and labelled by level
- [ ] Device panel: level, water height, trend chart, last seen, site plan
- [ ] Live push (`GET /api/stream`), no refresh needed
- [ ] Offline devices shown with last seen time
- [ ] Central and district views
- [ ] English and BM switch
- [ ] Loading, empty, error and offline states
- [ ] Checks pass and tried in the browser at desktop and phone width

## Phase 3: incidents

- [ ] Incident tables and status flow
- [ ] Device alarms (EVACUATE, help button) open an unverified incident
- [ ] Fire reports from the kiosk button, from voice, and from `POST /api/alarm`
- [ ] `POST /api/reports`, with and without an account, marked by trust
- [ ] Repeat reports for one place join the same incident
- [ ] Incident panel with the actions verify, dismiss, widen or cancel warning, hand to dispatch, resolve
- [ ] Verifying warns every kiosk in the area
- [ ] Handover sheet for dispatch
- [ ] Rescue list of urgent cases
- [ ] Timeline, sound alert, site contact informed
- [ ] Checks pass and the whole flow tried in the browser

## Phase 4: live feed and operator call

- [ ] One Agora channel per device
- [ ] Kiosk page publishes camera and mic
- [ ] Still picture saved at intervals for calm periods
- [ ] Feed beside each incident, and a feed wall
- [ ] Operator joins the call, the AI goes quiet, and resumes when the operator leaves
- [ ] Tried with two browser windows

## Phase 5: talking device

- [ ] `/kiosk/[device]` screen per device, from the prototype's kiosk panel
- [ ] Prompt built only from the site's plan and live state
- [ ] Warnings spoken in four languages
- [ ] Replies in the language the person spoke
- [ ] "Report fire" button and voice trigger
- [ ] Urgent words alert the operator at once
- [ ] Conversation and summary on the incident
- [ ] Tried against a live agent in each language

## Phase 6: accounts and site management

- [ ] Sign-in with email and password
- [ ] Roles: central operator, district operator, site manager, citizen
- [ ] Sample accounts for each role in the seed data
- [ ] `/manage`: site details, plan editor with templates, devices, access requests, the site's incidents
- [ ] Each screen and route checks the role
- [ ] A plan change reaches the kiosk

## For the citizen app, alongside the phases above

The backend pieces the citizen app needs. Each is ticked when it is marked "Live" in [../CONTRACT.md](../CONTRACT.md).

- [ ] Agree with Samira how the two apps connect, and set the backend up for it (with phase 1)
- [ ] Areas and sites with their levels, readable by the citizen app (phase 1)
- [ ] Site plans readable by the citizen app (phase 1)
- [ ] Live updates reachable from the citizen app (phase 2)
- [ ] Reports from the citizen app open or join an incident (phase 3)
- [ ] Verifying an incident reaches followers in the citizen app (phase 3)
- [ ] Still pictures and permitted live feeds for citizens (phases 4 and 6)
- [ ] Citizen sign-in works from the citizen app (phase 6)
- [ ] Follow and unfollow, and access requests for private sites (phase 6, routes to agree)
- [ ] Phone notification sending (to agree and schedule)
- [ ] The entry page's citizen door leads to the citizen app
- [ ] The copied `/resident` page removed from `web/` once the citizen app is connected

## Phase 8: recording and replay

- [ ] Cloud storage account chosen
- [ ] Recording starts when an incident opens and stops when it closes
- [ ] Replay with video and timeline
- [ ] Incident report export

## Phase 9: hosting and hardening

- [ ] Postgres in place of SQLite
- [ ] Deployed over HTTPS
- [ ] README, `AGENTS.md` and `docs/ai` aligned
- [ ] Accessibility pass
- [ ] `pnpm run verify` passes

## Blocked or waiting

- Plan approval.

## Not verified yet

- Four-language speech recognition and voice quality (phase 5).
- That the chosen database driver, map tiles and sign-in library work with Next.js 16 as planned. Each is checked against its docs at the start of its phase.

## Log

- 2026-11-28 13:10: Work split with Samira. The citizen app (was phase 7) is now her workstream, built in `resident-app/` as its own app that uses this backend (SPEC decision 22). The spec and this sheet moved from the `lentils` folder on Ashvinitha's laptop into `docs/` in the team repo. Added the citizen app's sheet, the contract between the two apps, the shared rules in the root `AGENTS.md`, and `scripts/team-status.sh`.
- 2026-11-28: Plan rewritten around functionality and ease of use, with no deadline. Sixteen product questions answered and recorded in SPEC section 5. Code home set to `web/`, on a branch and pull request per phase.
- 2026-11-28 12:47: Cloned the private `samiranairofficial/awas` repo with GitHub Desktop. Its `resident-app/` holds the prototype from the handover (flood logic, `/api/level`, kiosk panel, `/contact`). Its `web/` folder is an empty placeholder for the web team. Nothing uploaded yet.
- 2026-11-28 12:25: Spec and progress sheets written. Found that the `lentils` folder on Ashvinitha's laptop is the unmodified Agora quickstart and that the prototype described in the handover is missing.
