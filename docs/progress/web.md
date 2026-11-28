# AWAS progress: web and backend (Ashvinitha)

Last updated: 2026-11-28. The plan is in [../SPEC.md](../SPEC.md). What the citizen app gets from the backend is in [../CONTRACT.md](../CONTRACT.md). The other workstream's sheet is [citizen-app.md](citizen-app.md).

**Only the web and backend side edits this sheet.** The citizen app side reads it.

**Now:** phase 1 is on `main` (pull request 2). The map and warning slice of phases 2 and 3 is built and checked on branch `feat/web-dashboard`, committed on Ashvinitha's laptop, not yet published.
**Next:** publish `feat/web-dashboard` and open its pull request. Then the rest of phases 2 and 3: citizen reports, widening a warning, district views, the BM switch and live push.

## Phases

| # | Phase | Status |
|---|---|---|
| 0 | Spec and progress sheets | Done |
| 1 | Foundation | Done, on `main` |
| 2 | Operator dashboard | Map, kiosk list and record built on `feat/web-dashboard`. Rest not started |
| 3 | Incidents | Flags, verify and area warning built on `feat/web-dashboard`. Hand to dispatch and resolve built on `feat/web-dispatch`. Rest not started |
| 4 | Live feed and operator call | Not started |
| 5 | Talking device | Not started |
| 6 | Accounts and site management | Not started |
| 7 | Citizen app | Moved to Samira, see [citizen-app.md](citizen-app.md) |
| 8 | Recording and replay | Not started |
| 9 | Hosting and hardening | Not started |

## Notes for the other side

Newest first. Write here anything the citizen app side needs to know or do: a route that went live, a field that changed, a contract change, a change to the look or to the sample data.

- 2026-11-28 15:50: **One more sample site and kiosk** (on branch `feat/web-kiosk-search`). Taman Mutiara (`mutiara`) now has a second site, `surau-mutiara` (Surau Taman Mutiara), with kiosk `kiosk-6`, so one area has two kiosks. `GET /api/sites` now lists six sites, and `sites` for `mutiara` in `GET /api/areas` has two ids. Nothing was renamed or removed and no route or field changed. **For you:** nothing to do unless the citizen app assumes one site per area. An older database adds the new site and kiosk by itself at the next start. Still made-up sample data.
- 2026-11-28 14:45: **The real Mosaico is now the Hulu Langat kiosk** (on branch `feat/web-dispatch`). It is the working prototype; every other kiosk is driven from the simulator. What changed in the sample data: a third district `hulu-langat` with four areas (`seroja-hulu`, `seroja-pekan`, `seroja-tebing`, `seroja-bukit`), three centres and one site, `dewan-seroja-hulu` (Dewan Orang Ramai Kampung Seroja Hulu). `kiosk-1` moved to that site, so a reading sent with no device id now shows in Hulu Langat. Dewan Seri Aman is still there and its kiosk is now `kiosk-5`. **No firmware change is needed** and the device contract is the same. Nothing was renamed or removed: the Petaling and Klang ids are as before, and `GET /api/areas` now lists twelve areas and `GET /api/sites` five sites. **For you:** the citizen app's own sample data still has Taman Seri Aman as the home area, so it will not match what the live device shows until it reads areas from the backend or adds the Hulu Langat areas. If you run `web/` with an older database, it adds the new district by itself at the next start. All of it is still made-up sample data.
- 2026-11-28: **Area warnings are built** on branch `feat/web-dashboard`. `GET /api/areas` now has `warning` on every area: `null`, or `{ "hazard": "flood" | "fire" }` while an operator-verified warning covers it. Show it as the warning for people who follow that area. Ask again every few seconds for now; live push comes later. It is "Draft" in the contract (piece 5) until the branch is on `main`.
- 2026-11-28: **Pieces 1 and 3 are Live.** Phase 1 is on `main`, so `GET /api/areas`, `GET /api/sites` and `GET /api/sites/[id]` can be used for real.
- 2026-11-28: **A question for you:** `resident-app` gained `POST /api/frame` for the device camera. Will the device send frames to the main backend? If so, tell me the request and reply and I will add the route in `web/`.
- 2026-11-28: **Areas, sites and site plans are built** on branch `feat/web-foundation` (contract pieces 1 and 3, now "Draft" with exact fields in [../CONTRACT.md](../CONTRACT.md)): `GET /api/areas`, `GET /api/sites`, `GET /api/sites/[id]`. They become "Live" when the branch reaches `main`. Steps come in English and BM for now. Tell me if you need Mandarin and Tamil steps sooner than the plan editor in phase 6.
- 2026-11-28: **The backend now serves many kiosks.** Every kiosk route takes `?device=<id>`. Without it the request is for `kiosk-1`, the real Mosaico, so the firmware and your current calls to `/api/kiosk` and `/api/level` behave as before. The four sample kiosks are `kiosk-1` to `kiosk-4`. The reply of `GET /api/kiosk` keeps every field the prototype had and adds `deviceId`, `deviceName`, `site`, `fire`, `contact`, `avoidRoads`, `centres` and `lastSeenAt`.
- 2026-11-28: **Sample data grew.** Two districts (Petaling, Klang), eight areas, four sites. The four tamans from the prototype keep their ids (`seri-aman`, `mutiara`, `sungai-jernih`, `bukit-indah`). The list is in `web/lib/sample-data.ts`.
- 2026-11-28: **The look.** `web/components/awas/theme.ts` holds the colours and type taken from the design mock (Barlow, ink `#0f2a2e`, SAFE `#0b7a53`, WATCH `#f2b01e`, EVACUATE `#b4231a`, FIRE `#c2410c`). A level is always shown as colour, word and icon together. Copy the values if you want both apps to match exactly.
- 2026-11-28: The plan now lives in `docs/`, shared by both of us. Your sheet is [citizen-app.md](citizen-app.md). It is a first draft of your stages written from the web plan, and it is yours to change. Nothing in `resident-app/` was touched.
- 2026-11-28: `web/` is being set up as a copy of `resident-app/` on branch `feat/web-foundation`. From here the two folders go their own ways: `web/` becomes the backend and authority web, `resident-app/` becomes the citizen app. No backend piece in the contract is live yet.
- 2026-11-28: To agree with you in your stage C0: how the two apps connect, and which port each uses. A suggestion is in the contract.

## Phase 0: spec and progress sheets

- [x] Read the quickstart, the handover and the earlier to-do
- [x] Read the `awas` repo: prototype in `resident-app/`, firmware in `device/`, empty `web/`
- [x] Ask the product questions and record the answers in [../SPEC.md](../SPEC.md) section 5
- [x] Write the spec and this sheet
- [x] Plan approved by Ashvinitha

## Phase 1: foundation

- [x] Branch `feat/web-foundation` in the `awas` repo
- [x] Copy the prototype into `web/` and confirm it runs as it does today
- [x] Spec and progress sheets moved into `docs/` at the repo root, shared with the citizen app workstream (branch `docs/shared-plan`)
- [x] Bring `docs/shared-plan` into `feat/web-foundation`, carry over any ticks made in the old sheet, and point `web/AGENTS.md` and `web/README.md` at `../docs/`
- [x] Database set up (SQLite, Drizzle), with tables for districts, areas, sites, evacuation centres, devices, readings, events and notes
- [x] Sample data in the Klang Valley: a taman, an apartment block, an office tower, a train station
- [x] Level logic moved from one kiosk to per device, keeping the 3-in-a-row rule, rise rate and countdown
- [x] `POST /api/level` unchanged for the firmware, with optional `device_id`
- [x] Request bodies checked with Zod
- [x] `/simulator` page: pick a device, send readings, pour water, report fire
- [x] Entry page with a door per screen, shared layout, colours and type from the design mock. Doors per role come with sign-in in phase 6
- [x] Area and site routes for the citizen app: `GET /api/areas`, `GET /api/sites`, `GET /api/sites/[id]`
- [x] Contract checks for the new and changed routes
- [x] `pnpm run lint`, `typecheck`, `verify:api`, `build` pass
- [x] Tried in the browser: kiosk still works, simulator readings are stored, a restart keeps the data
- [x] Branch published to GitHub and pull request opened (Ashvinitha, with GitHub Desktop). Merged as pull request 2

## Phase 2: operator dashboard

- [x] `/dashboard` layout: map first, flags at the top, device list, event log
- [x] Map with areas, sites and devices coloured and labelled by level. Markers still show if the map tiles cannot load
- [ ] Device panel: level, water height, trend chart, last seen, site plan
- [ ] Live push (`GET /api/stream`), no refresh needed
- [x] Offline devices shown with last seen time
- [x] Search for a kiosk by place, area, district or kiosk id, and show the chosen one on the map (on `feat/web-kiosk-search`)
- [ ] Central and district views
- [ ] English and BM switch
- [ ] Loading, empty, error and offline states
- [ ] Checks pass and tried in the browser at desktop and phone width

## Phase 3: incidents

- [x] Flag table and status flow: caution, unverified, warning, dismissed, cleared. One open flag per site
- [x] WATCH flags a caution by itself, and it clears itself when the water drops (asked for by Ashvinitha on 2026-11-28)
- [x] Device alarms (EVACUATE, help button, fire report) open an unverified alert
- [x] Operator actions: verify, dismiss, clear, each written to the record
- [x] Sound for a new caution or alert, turned on by the operator
- [ ] Fire reports from the kiosk button, from voice, and from `POST /api/alarm`
- [ ] `POST /api/reports`, with and without an account, marked by trust
- [ ] Repeat reports for one place join the same incident
- [x] Hand to dispatch and resolve on a live warning, each written to the record (on `feat/web-dispatch`)
- [ ] Incident panel with the remaining actions: widen the warning
- [x] Verifying warns every kiosk in the area, and the area carries `warning` for the citizen app
- [x] Handover sheet for dispatch: place, hazard, level, times, assembly point, centre, site contact and the operator's note. The conversation summary joins it in phase 5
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
- [x] Areas and sites with their levels, readable by the citizen app (phase 1). Live
- [x] Site plans readable by the citizen app (phase 1). Live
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

- `feat/web-dashboard` needs publishing with GitHub Desktop, since the `git` command on this laptop is not signed in to GitHub.
- How the two apps connect, and which port each uses, is still to agree with Samira (contract, "How the two apps connect").

## Not verified yet

- A spoken conversation through the kiosk page with a microphone. The agent was started, updated, made to speak and stopped against live Agora through the routes, for one kiosk only, with no errors, but nobody talked to it.
- The real Mosaico posting to this backend. The firmware's exact message and the keys it reads back are covered by a contract check and by the simulator.
- Four-language speech recognition and voice quality (phase 5).
- That the map tiles and sign-in library work with Next.js 16 as planned. Each is checked against its docs at the start of its phase. The database driver (`@libsql/client` with Drizzle) is confirmed working in dev and in a production build.

## Log

- 2026-11-28 16:05: Every kiosk page now has a "Device camera" panel under the level card (on `feat/web-kiosk-search`). `kiosk-1`, the real Mosaico, keeps its real picture. Every other kiosk shows a simulated picture: a drawn street scene, as a fixed camera would see it (flats, shops, a parked car), with floodwater at that kiosk's reading, marked "Simulated" and "not a real camera". With no reading yet it is drawn at the kiosk's current level and says so. No route or field changed. Type check and lint pass; seen in the browser on `kiosk-2` at EVACUATE and `kiosk-3` at SAFE, both with no reading. Not seen: the water moving with simulator readings.
- 2026-11-28 15:50: A second sample site and kiosk in Taman Mutiara (`surau-mutiara`, `kiosk-6`), so the dashboard's area grouping can be seen with two kiosks. Seeding now also adds a sample site or kiosk that an older database is missing, not only a missing district; tried twice on a copy of the laptop's database (added once, nothing the second time). Contract checks updated for six sites and six kiosks and passing, with a new check that an area lists both of its sites. Type check and lint pass. After a restart of the dev server the laptop's database has all three districts and six kiosks, seen in the reply of `GET /api/devices`; the two-kiosk group has not been looked at on the dashboard screen.
- 2026-11-28 15:30: "Show on map" on any flag now also puts that area's kiosks first in the side list, under "In (area name)" with a count, with the rest under "Other kiosks" and a "Show all" link to go back to the plain list. The map frames every kiosk in the area together. Choosing a kiosk outside the area, from the list, the map or the search, goes back to the plain list. Tried in the browser with one kiosk per area.
- 2026-11-28 15:10: On the dashboard, a live warning now has a "Show on map" button like the alert and the caution. It chooses the kiosk the warning came from and moves the map to show that kiosk and its warned area, and brings the kiosk's card into view in the list. Pressing any "Show on map" twice moves the map again. Also fixed a styling warning on the kiosk cards, where the coloured stripe on the left could lose its colour after a card was chosen. This work was first made on `feat/web-dispatch`, was set aside by GitHub Desktop when the branch changed, and was brought back onto `feat/web-kiosk-search`.
- 2026-11-28 14:45: Hulu Langat added as the third sample district, with the real Mosaico (`kiosk-1`) moved to its one site as the working prototype, and Dewan Seri Aman moved to a new simulated `kiosk-5`. Twelve areas, five sites, five kiosks. Seeding now tops up a database made by an older version of the sample data (new district, areas, centres, site and kiosk added, `kiosk-1` pointed at its new site, stored readings and flags kept), tried on a copy of the laptop's database. Contract checks updated and passing. On branch `feat/web-dispatch`.
- 2026-11-28 14:55: Kiosk search on the dashboard, on branch `feat/web-kiosk-search` (from `main`). A "Search kiosks" button beside the sound button opens a box that finds a kiosk by its place, area, district or kiosk id, with every typed word having to match. Choosing a result, by click or by Enter, selects that kiosk and moves the map to it. Arrow keys move through the results and Escape closes it. Tried in the browser at desktop width; not tried at phone width. Type check and lint pass.
- 2026-11-28 14:30: Hand to dispatch and resolve, on branch `feat/web-dispatch` (branched from `feat/web-header-nav`). A live warning now has a "Hand to dispatch" button that opens a handover sheet filled in from the flag and the site's record, with a note box. Confirming records the time and the note and writes to the record; nothing is dialled. The warning stays live, so `warning` on `GET /api/areas` is unchanged and the citizen app is not affected. After the handover the button to end the warning reads "Resolve"; before it, "Cancel warning". New migration `0002` adds three columns to `flags`, so a running dev server needs a restart. Contract checks, lint and type check pass. Tried in the browser with a simulated flood at the sample station: verify, hand over with a note, view the sheet again, resolve. Not run: the production build.
- 2026-11-28: The header is now on every page, including the resident, contact and sensor pages, and the "Kiosk screen" link is gone from it: a kiosk's screen is reached from the list of kiosks, and that link is the one marked while you are on a kiosk. Checked in the browser.
- 2026-11-28: The header now has a link to every screen (kiosks, dashboard, kiosk screen, resident app, contact phone, camera sensor, simulator) with the current one marked, and the kiosk page has the header too. Checked in the browser at desktop and phone width.
- 2026-11-28: Moved the device camera on `/kiosk/kiosk-1` from the bottom left corner to directly under the level card, at the same width. Checked in the browser with no picture coming in; not tried with the real Mosaico.
- 2026-11-28 14:35: Device camera on the first kiosk's page, on branch `feat/web-device-feed`. The Mosaico posts frames to `resident-app` on port 3000 today, so `web/` (now run on port 3001, as Samira asked) reads the latest picture from there through `GET /api/device-feed` and shows it bottom left on `/kiosk/kiosk-1`, with a Live mark and the water line. Tried with a stand-in for the camera; not tried with the real Mosaico. Porting `/api/frame` and `/api/speech` into `web/` is still to do.
- 2026-11-28 14:05: Map and warning slice built on `feat/web-dashboard`, picked ahead of the rest of phases 2 and 3 because time is short. Added flags (caution by itself at WATCH, alert for an operator at EVACUATE, fire or help, warning once verified), the operator dashboard with a live map, the record route, and `warning` on areas. 20 contract checks, lint, type check and build pass. Tried in the browser: a caution, a flood alert and a fire alert appeared by themselves, and verifying put the area into warning on the map. Not tried: kiosks speaking the warning through a live agent (covered by a contract check with a stand-in agent).
- 2026-11-28 13:40: Merged `main` (with the shared plan, pull request 1, and Samira's camera water-level path) into `feat/web-foundation`. No conflicts, route checks still pass. The old sheets in the `lentils` folder are now pointers to `docs/`. Seen in that merge: `resident-app` gained `POST /api/frame`, a camera path for the device. If the device will send frames to this backend, it needs adding here; to ask Samira.
- 2026-11-28 13:25: Phase 1 built on `feat/web-foundation`. `web/` now stores every reading and event in a SQLite file, serves four sample kiosks from one backend with separate state and a separate voice agent each, restores everything after a restart, and reroutes a kiosk when a flood at another kiosk cuts its route. Added the entry page, `/kiosk/[device]`, the simulator, and the area and site routes. The agent's prompt is already built from each site's own plan (part of phase 5, done early because the per-device change needed it). 19 contract checks pass, and lint, type check and production build pass. GitHub Desktop stashed the uncommitted work once when the branch was switched; it was restored in full, and work is now committed as it goes.
- 2026-11-28 13:10: Work split with Samira. The citizen app (was phase 7) is now her workstream, built in `resident-app/` as its own app that uses this backend (SPEC decision 22). The spec and this sheet moved from the `lentils` folder on Ashvinitha's laptop into `docs/` in the team repo. Added the citizen app's sheet, the contract between the two apps, the shared rules in the root `AGENTS.md`, and `scripts/team-status.sh`.
- 2026-11-28: Plan rewritten around functionality and ease of use, with no deadline. Sixteen product questions answered and recorded in SPEC section 5. Code home set to `web/`, on a branch and pull request per phase.
- 2026-11-28 12:47: Cloned the private `samiranairofficial/awas` repo with GitHub Desktop. Its `resident-app/` holds the prototype from the handover (flood logic, `/api/level`, kiosk panel, `/contact`). Its `web/` folder is an empty placeholder for the web team. Nothing uploaded yet.
- 2026-11-28 12:25: Spec and progress sheets written. Found that the `lentils` folder on Ashvinitha's laptop is the unmodified Agora quickstart and that the prototype described in the handover is missing.
