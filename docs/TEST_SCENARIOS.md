# AWAS: test scenarios and what they need

Last updated: 2026-11-28. Status: **draft, not agreed yet.** Written by the web side. Samira to review the device and citizen app parts.

Three scenarios the whole system must pass, the order the AI follows when it answers, and what each part still has to build. The plan is in [SPEC.md](SPEC.md). Progress is in [progress/web.md](progress/web.md) and [progress/citizen-app.md](progress/citizen-app.md). The device contract is in [HANDOVER.md](HANDOVER.md).

**For an AI agent building from this file:** follow [../AGENTS.md](../AGENTS.md) first. Build only in your own workstream's folder, and only what a scenario needs. A scenario is done when every line under "Passes when" is true. Section 7 lists changes that need both people to agree before any of it is built.

## 1. The three scenarios

| # | Name | Who starts it | Language | What it proves |
|---|---|---|---|---|
| 1 | Flood: water rises | The device (sensor) | BM, then English | The device senses, the AI speaks first, the operator is alerted |
| 2 | Small fire: "mana pemadam api?" | A person, by voice | BM | The AI answers from the site's plan and never guesses |
| 3 | Bigger fire: evacuate | A person, in another language | 中文 (repeat once in தமிழ்) | The AI moves to evacuation in the person's language and the operator takes over |

Scenarios 2 and 3 run as one story: the small fire grows.

## 2. Where they run (sample data already in `web/lib/sample-data.ts`)

| | Scenario 1 | Scenarios 2 and 3 |
|---|---|---|
| Device | `kiosk-1`, the real Mosaico | `kiosk-2`, on the laptop at `/kiosk/kiosk-2` |
| Site | Dewan Komuniti Taman Seri Aman (public) | Pangsapuri Mutiara, Blok B, 12 floors (private) |
| Where to go | Nearest reachable evacuation centre from the site's list | Assembly point: the badminton court beside the guardhouse |
| Exits | | Staircase 1 beside the lifts. Staircase 2 at the far end of the corridor |
| Fire extinguisher | | **Not in the plan yet.** Proposed sample: "Red cabinet beside the lifts, on every floor" |
| Thresholds | Empty = 200 mm, WATCH at 6 cm, EVACUATE at 12 cm | |

The "no guessing" check uses `kiosk-4` (Stesen Komuter Kenanga), whose plan stays without an extinguisher.

## 3. The scenarios

### Scenario 1: flood, water rises

**Setup:** Mosaico over the bottle, water below the first mark, kiosk page open with the agent running, dashboard open.

| Step | What happens | Device | Operator web | Citizen app |
|---|---|---|---|---|
| 1 | Water below the first mark | Green, SAFE | Taman Seri Aman SAFE, device online | Area SAFE |
| 2 | Pour to the first mark | After 3 readings: amber, WATCH, first step, countdown | Area turns WATCH, log entry | Area turns WATCH |
| 3 | The AI warns without being asked | Speaks the warning | | |
| 4 | Person asks "Ke mana saya perlu pergi?" | AI names the nearest reachable centre and its route | | |
| 5 | Pour to the second mark | After 3 readings: red, EVACUATE, siren | Incident opens `UNVERIFIED`, source `device`, sound alert | |
| 6 | Operator checks the feed and verifies | | `VERIFIED`, then hand to dispatch | Warning for the area |
| 7 | Pour out, reset | Green | Operator resolves | Area SAFE |

**Passes when:**

- The level changes after three matching readings, not one.
- The operator screen shows each change within a second, without refreshing.
- The AI starts its warning within about 8 s of the water crossing a mark.
- The centre and route the AI gives are the ones in the site's plan.
- The incident goes `UNVERIFIED` → `VERIFIED` → `DISPATCHED` → `RESOLVED`.
- With the backend stopped, the device keeps the last level and sounds the siren at EVACUATE.

**Works today** (branch `feat/web-foundation`): steps 1 to 5 on the device and kiosk page, using the simulator or the Mosaico. Not yet tried with the real Mosaico against `web/`.
**Missing:** the incident, the dashboard, the operator actions, the citizen app.

### Scenario 2: small fire, "mana pemadam api?"

**Setup:** `/kiosk/kiosk-2` open with the agent running, hazard flood, level SAFE.

| Step | What happens | Kiosk | Operator web | Citizen app |
|---|---|---|---|---|
| 1 | Person says "Ada api kecil di dapur. Mana pemadam api?" | | Incident opens `UNVERIFIED`, hazard fire, sound alert. Their words are on it | |
| 2 | AI asks the sorting question | "Api itu lebih kecil daripada tong sampah, dan laluan keluar anda selamat?" | | |
| 3 | Person says yes | AI reads the extinguisher location from the plan, then the small-fire steps | | |
| 4 | AI adds the fallback | "If it grows or there is smoke, leave by the stairs" | | |
| 5 | Operator checks the feed | | Verify, or join the call | |

The siren does not sound and the screen does not switch to full evacuation in this scenario. See section 7, change 1.

**Passes when:**

- The incident is on the operator screen within 3 s of the word "api".
- The AI asks the sorting question before any extinguisher steps.
- The location the AI gives is the one in the site's plan.
- **No guessing:** the same question at `kiosk-4`, which has no extinguisher in its plan, gets "I do not have that for this site" and "leave by the nearest exit". No invented location.
- The AI answers in BM.

**Works today:** nothing specific. Asked this now, the AI has no extinguisher location and no small-fire steps to read.

### Scenario 3: bigger fire, evacuate, in another language

**Setup:** continues from scenario 2. The person now speaks 中文.

| Step | What happens | Kiosk and device | Operator web | Citizen app |
|---|---|---|---|---|
| 1 | Person says "火越来越大了，我该怎么办？" | | Words on the incident, marked urgent | |
| 2 | Hazard becomes fire | Screen orange, FIRE, "Use the stairs, not the lift", assembly point, siren | Incident shows evacuation | Fire warning for Pangsapuri Mutiara, approved residents only |
| 3 | AI answers in 中文 | Leave now, stairs not lift, badminton court beside the guardhouse | | |
| 4 | Person asks "灭火器在哪里？" again | AI does not go back to the extinguisher. It repeats: leave now | | |
| 5 | Operator joins the call | AI goes quiet | Verify, hand to dispatch, talk to the person | |
| 6 | Operator resolves | Back to flood watch, SAFE | `RESOLVED`, timeline kept | Back to SAFE |

**Passes when:**

- The AI replies in 中文 with no language button pressed. Repeat once in தமிழ்.
- "Getting bigger", smoke, or "cannot put it out", in any of the four languages, moves the kiosk to fire evacuation every time.
- Once in evacuation, the AI gives no extinguisher steps again until the incident is resolved.
- The assembly point and exits the AI names are the ones in the site's plan.
- The device and kiosk screen show the fire state within 2 s.
- A citizen not approved for Pangsapuri Mutiara does not get its feed.

**Works today:** setting the hazard to fire (from the simulator or `POST /api/kiosk`) turns the screen and siren to fire and makes the agent speak the fire warning and steps from the site's plan.
**Missing:** the voice trigger, the lock on evacuation, the operator side, the citizen side.

## 4. How the AI decides what to say

The prompt in `web/lib/kiosk-agent.ts` and the server logic behind it follow this order every time.

```text
1. What language did the person use?         → answer in that language
2. Is it urgent?                             → alert the operator now, keep talking
   (help button, fire words, EVACUATE level, urgent words)
3. Which site is this kiosk at?              → use only that site's plan
4. What are the hazard and level right now?  → from the server's state
5. Fire only:
     hazard already FIRE                     → evacuation steps, exits, assembly point. Nothing else
     growing / smoke / cannot put it out     → set hazard to FIRE, then as above
     small fire, sorting question not asked  → ask it
     small AND way out clear                 → extinguisher location + small-fire steps + fallback
     any other answer                        → set hazard to FIRE, then as above
6. Is the answer in the plan?
     yes → say it, one to three short sentences
     no  → "I do not have that for this site" + the safe default (leave, assembly point)
7. Never promise a rescue or a time. Never say 999 has been called.
```

## 5. What to build, by part

Status is as of branch `feat/web-foundation`. "Phase" is the phase or stage in [SPEC.md](SPEC.md) the item belongs to.

### Web and backend, `web/` (Ashvinitha)

| # | Item | Where | Scenario | Phase | Status |
|---|---|---|---|---|---|
| W1 | Readings in, screen reply out, three in a row, per device | `app/api/level`, `lib/flood-state.ts` | 1 | 1 | Built |
| W2 | Kiosk controls: level, water, hazard, language, note, reset | `app/api/kiosk` | 1, 2, 3 | 1 | Built |
| W3 | Simulator for any device | `app/simulator` | 1, 2, 3 | 1 | Built |
| W4 | Prompt from the site's plan; agent speaks first on a level rise or fire | `lib/kiosk-agent.ts` | 1, 3 | 5 | Built early |
| W5 | Plan fields: extinguisher location, alarm call point, small-fire steps | `lib/types.ts` (`FirePlan`), `lib/sample-data.ts`, `GET /api/sites/[id]` | 2 | 5 | Missing. Changes [CONTRACT.md](CONTRACT.md) piece 3 |
| W6 | Fire steps in 中文 and தமிழ் (English and BM only today) | `lib/sample-data.ts`, `lib/flood-data.ts` | 3 | 5 | Missing |
| W7 | Fire words and "growing" words in four languages, checked on each thing the person says | `lib/flood-state.ts` beside `URGENT` | 2, 3 | 5 | Missing |
| W8 | Small-fire state: fire words open an incident without the siren; growing words or a non-yes answer set the hazard to fire | `lib/flood-state.ts`, `app/api/kiosk` (new action) | 2, 3 | 5 | Missing. Needs section 7, change 1 |
| W9 | Prompt section for small fire, following section 4. Left out of the prompt while the hazard is fire, which is what locks the AI on evacuation | `lib/kiosk-agent.ts` | 2, 3 | 5 | Missing |
| W10 | Warnings spoken in all four languages (chosen language plus one today) | `lib/kiosk-agent.ts` | 1, 3 | 5 | Missing |
| W11 | Incidents: opened by EVACUATE, the help button and fire words; verify, dismiss, hand to dispatch, resolve; timeline | `lib/db/schema.ts`, `app/api/incidents` | 1, 2, 3 | 3 | Missing |
| W12 | Help button alerts the operator (it rings the village contact page today) | `lib/flood-state.ts` `requestCall` | 2 | 3 | Missing |
| W13 | Operator dashboard with incident queue, device list, sound alert, live updates | `app/dashboard`, `GET /api/stream` | 1, 2, 3 | 2, 3 | Missing |
| W14 | Operator joins the kiosk's call and the AI goes quiet | `app/dashboard`, `lib/kiosk-agent.ts` | 3 | 4 | Missing |
| W15 | Contract checks for W5 to W12 | `scripts/verify-api-contracts.ts` | 1, 2, 3 | with each | Missing |

### Device, `device/` (Samira)

| # | Item | Scenario | Status |
|---|---|---|---|
| D1 | Post readings every 2 s, show the reply, siren, keep the last level with no reply | 1, 3 | Built |
| D2 | Bottle with two marks, a float, tinted water; thresholds calibrated with `POST /api/kiosk` action `config` | 1 | To do |
| D3 | Point the firmware at the `web/` backend and run scenario 1 once | 1 | Not tried yet |
| D4 | Fire on the device screen: the reply already carries the orange FIRE screen, so no firmware change is expected | 3 | To confirm on the device |
| D5 | If the rig uses the camera path (`POST /api/frame`), that route exists in `resident-app/` only and must be added to `web/` | 1 | To ask |

The Mosaico is `kiosk-1`. To show scenario 3 on its screen, run the fire scenarios on `kiosk-1` instead of `kiosk-2`.

### Citizen app, `resident-app/` (Samira)

| # | Item | Scenario | Stage | Needs from the backend |
|---|---|---|---|---|
| C-a | Area status in colour, word and icon, updating on its own | 1 | C1 | Contract pieces 1 and 2 |
| C-b | Warning when the operator verifies, with what to do and where to go | 1, 3 | C3 | Pieces 2, 3 and 5 |
| C-c | Site plan shown with the extinguisher location | 2 | C3 | Piece 3 with the new fields (W5) |
| C-d | Private site: only approved residents see the fire warning and feed | 3 | C4, C5 | Pieces 8 and 10 |

Reporting (stage C2) is not needed by these three scenarios.

## 6. Order to build

1. **W5 to W9, W15.** Scenarios 2 and 3 pass at the kiosk by voice, and on the laptop by sending the person's words as a `note`. Small, and all in files that exist.
2. **W11, W12.** Each scenario opens an incident and the operator actions work through the API.
3. **W13.** The operator sees and handles all three on one screen.
4. **W14, W10.** Operator call; four-language warnings.
5. **C-a to C-d**, as their backend pieces go live.

D2 and D3 can start now. They need nothing above.

## 7. Changes that need both people to agree first

1. **Small fire does not start the siren.** Decision 7 in the spec says saying "fire" starts the site's fire steps at once. Scenario 2 needs a softer first step: fire words always alert the operator at once, but full evacuation and the siren start on the "Report fire" button, the alarm input, growing words, or any answer to the sorting question that is not a clear yes.
2. **The site plan gains three fields:** extinguisher location, alarm call point, small-fire steps. This changes contract piece 3.
3. **The small-fire wording.** The sample steps are "pull the pin, aim at the base, squeeze, sweep". A real site's management or Bomba would supply them.

## 8. How to run the tests

| Layer | How | Covers |
|---|---|---|
| A. Laptop only | `/simulator`, or `curl` as below. `pnpm run verify:api` in `web/` | Server, screens, incidents |
| B. Voice | Kiosk page open, speak each scenario's lines | Language, plan answers, no guessing, speaks first |
| C. Device | Bottle rig and the Mosaico | Sensor, screen, siren, no-reply behaviour |
| D. Full run | All three back to back, three times, without touching the laptop | The demo |

Works today, with `web/` running (the address assumes port 3000):

```bash
curl -X POST localhost:3000/api/level -H 'content-type: application/json' -d '{"distance_mm":130}'
```

Send it three times: `kiosk-1` goes to WATCH (200 mm − 130 mm = 7 cm).

```bash
curl -X POST 'localhost:3000/api/kiosk?device=kiosk-2' -H 'content-type: application/json' -d '{"action":"hazard","hazard":"fire"}'
```

`kiosk-2` goes to fire evacuation, as in scenario 3, step 2.

## 9. Open points

1. 中文 or தமிழ் for scenario 3 in the demo? It depends on which the voice speaks clearly, which is still untested.
2. Run the fire scenarios on `kiosk-2` (laptop only) or on `kiosk-1` (the Mosaico shows it)?
3. Does the person press the help button before speaking in scenario 2, or only speak? The steps above assume speaking is enough.
