# AWAS: spec sheet

Last updated: 2026-11-28. This is the one plan for the whole system. Both workstreams read it and both follow it.

**Priority: functionality and ease of use.** No deadline shapes this plan. Each phase is built properly, with real storage, a real map and real sign-in, not stand-ins.

| What you want to know | Where it is |
|---|---|
| What is done and what is next, web and backend | [progress/web.md](progress/web.md) |
| What is done and what is next, citizen app | [progress/citizen-app.md](progress/citizen-app.md) |
| What the citizen app gets from the backend | [CONTRACT.md](CONTRACT.md) |
| The device contract | [HANDOVER.md](HANDOVER.md) |
| The look: colours, type, screens | [design/siaga-mock-kit.html](design/siaga-mock-kit.html) |
| How people and AI agents keep this in step | [../AGENTS.md](../AGENTS.md) |

## 1. What we are building

AWAS ("beware" in Malay) is a disaster response system in three parts that share one backend:

| # | Part | Who uses it | What it does | Built by |
|---|---|---|---|---|
| 1 | **Authority web** (built first) | Operators at the authority | Monitors every device, shows live feeds, keeps a record, and flags an area when a disaster is reported by a device or by citizens | Ashvinitha |
| 2 | **Device** (kiosk) | Victims and people on site | Senses the hazard, warns out loud, talks in BM, 中文, தமிழ் and English, gives the site's evacuation steps, and escalates to an operator | Samira (firmware), Ashvinitha (kiosk pages and backend) |
| 3 | **Citizen app** | Residents and family members | Watches their own area or a family member's area, gets warnings, reports a disaster, sees permitted feeds | Samira |

Team: Ashvinitha (authority web and backend), Samira (Mosaico device, the first prototype, and the citizen app). Context: Agora Physical AI Hackathon Malaysia, track Social Impact.

## 2. Where the code lives

Everything is in the team repo `samiranairofficial/awas`.

| Folder | What it is | Owner |
|---|---|---|
| `docs/` | The plan: this spec, the progress sheets, the contract, the design mock and the device handover | Shared |
| `web/` | **The main web and backend, one Next.js project.** It holds the authority web, the kiosk pages and the API that everything else talks to. It starts as a copy of the prototype, so everything that already works keeps working | Ashvinitha |
| `resident-app/` | **The citizen app, its own Next.js project.** It starts as Samira's working prototype: the resident phone page, plus the first kiosk, flood logic and village contact page that `web/` was copied from. It talks to the backend in `web/` | Samira |
| `device/` | Mosaico firmware. Posts readings to the backend. Not changed by this plan | Samira |

Each person builds in their own folder, so code changes do not collide. When the citizen app needs something from the backend, Samira writes it in her progress sheet's notes first, as [../AGENTS.md](../AGENTS.md) describes. Both apps take their colours and type from the design mock, so they look like one product.

Changes reach GitHub on one branch and one pull request per phase or stage. Changes to the plan alone (files in `docs/`) go in their own small pull request so they reach `main` quickly. Nothing is pushed without asking first.

## 3. Who uses it, and what "easy" means for each

| Person | Main jobs | Easy means |
|---|---|---|
| **Operator** (central or district) | See what is happening, decide if a report is real, talk to the person, hand over to dispatch | One screen with the map first. The most urgent incident is always on top. The live feed sits beside the report, so verifying takes one look and one click. A sound plays for anything urgent |
| **Person at the kiosk** | Understand the danger, know what to do, get help | Nothing to press or read first: the kiosk speaks. Text is readable across a room. Language buttons, one help button, one "Report fire" button. No sign-in |
| **Citizen** | Know if their area or a family member's area is safe, report a disaster | Status is one colour and one word. A report takes three taps and under 30 seconds, with or without an account. Works on a phone, in four languages, with large text |
| **Site manager** (village head or building management) | Keep the site's evacuation plan correct, decide who may see the feed, know when the site has an incident | A guided form with a template per building type. A plain list of access requests to approve or remove |

## 4. Experience rules for every screen

- Level is always shown three ways: colour, word and icon. Never colour alone.
- Plain words, no codes. "Water 14 cm, rising. Evacuate in about 8 minutes."
- Screens update on their own. Nobody has to refresh.
- Every screen has a designed state for loading, empty, error and offline. A device that stops reporting is shown as offline with the time it was last seen.
- Kiosk and citizen screens come in BM, 中文, தமிழ் and English. Operator and site manager screens come in English and BM.
- Touch targets are large, text contrast is high, and controls are labelled for screen readers.
- Sample data is always labelled as sample data.

## 5. Decisions that are fixed

**Escalation**
1. **999 goes through people.** The person talks to the AI first, the AI hands over to an operator, and the operator passes it to emergency dispatch. The device never dials 999 itself. The system prepares a handover sheet (place, hazard, people at risk, what was said) and logs when it was passed on.
2. **The AI sorts, it never blocks.** Urgent words, the help button, a fire report or the EVACUATE level alert the operator at once while the AI keeps talking.
3. **The operator gets the call. The site contact is informed.** The village head or building management is notified and can see the incident, but does not have to answer.
4. **When the operator joins the call, the AI goes quiet.** It resumes when the operator leaves.

**Hazards**
5. **Flood and fire from the start.** Landslide is added later as another profile.
6. **Flood is sensed.** Three levels, `SAFE`, `WATCH`, `EVACUATE`. A level changes only after three readings in a row agree.
7. **Fire is reported by people first.** The "Report fire" button on the kiosk, saying "fire" to the AI, or a citizen report raises it. The kiosk starts the site's fire steps at once without waiting for an operator. An alarm input lets a building's fire panel raise it too, and that source is trusted more than one person's press.

**Guidance**
8. **Evacuation steps come from the site.** Each site (kampung or taman, apartment, office, train station) has its own plan and assembly point (kawasan berkumpul). The AI only reads from that plan and never invents a route.
9. **Warnings are spoken in all four languages. Replies are in the language the person spoke.**

**Reports and warnings**
10. **Reports start unverified.** A device alarm or citizen report opens an incident as `UNVERIFIED`. An operator checks the feed and then verifies or dismisses it.
11. **Anyone can report.** A report without an account is accepted and marked lower trust.
12. **Verifying warns the area at once.** Every kiosk in the affected area speaks the warning and every citizen following it is notified. The operator can widen or cancel it.
13. **Citizens are warned in the app and by phone notification.**

**Feeds and recording**
14. **Common areas:** citizens who follow the area see a still picture when all is calm and the live feed during an incident.
15. **Private sites** (apartments, offices): a person requests access in the app and the site's management approves it.
16. **Recording runs during incidents only**, from the moment one opens until it is resolved or dismissed.

**People**
17. **Operators are central or district.** Central sees everything. District operators see and handle their own district.
18. **Citizens sign in with email and password.**

**Carried over from the prototype**
19. **The device contract stays as written** in the handover (`POST /api/level` every 2 s, reply tells the device what to show), so the firmware works unchanged.
20. **Voice and camera run on a laptop or phone beside the device**, because there is no Agora build for the ESP32-S31.
21. **Sample data is set in the Klang Valley** and stays labelled as sample data until real sites are supplied.

**Team and code**
22. **The citizen app is its own app in `resident-app/`, built by Samira alongside the web phases.** It uses the one backend in `web/` for data, sign-in, live updates and warnings, so there is one source of truth. How the two apps connect is written in [CONTRACT.md](CONTRACT.md).

## 6. How the parts connect

```text
Mosaico device ──POST /api/level every 2 s──▶ AWAS web (Next.js) ──live push──▶ Operator dashboard
                ◀── level, screen, siren ────   │  database       ──live push──▶ Citizen app
Building fire panel ──alarm input────────────▶  │                 ◀── reports ──┘
                                                │
Kiosk page (laptop or phone beside the device)  │
   ├─ voice with the AI agent ──▶ Agora Conversational AI (speech → language model → voice)
   └─ camera and mic ───────────▶ Agora RTC channel, one per device
                                      ├─▶ Operator watches the feed and joins the call
                                      ├─▶ Citizens with permission watch during an incident
                                      └─▶ Agora Cloud Recording during an incident
```

## 7. Tools

| Tool | Used for | Status |
|---|---|---|
| Next.js 16 (App Router), React 19, TypeScript | Web app and API routes in one project | In the prototype |
| Tailwind CSS 3, Radix UI, lucide-react | Interface styling, components, icons | In the prototype |
| Agora Conversational AI (`agora-agents`) | The talking agent: `session.say`, `session.update` | Working in the prototype for one kiosk |
| Agora ARES speech recognition | One session for `ms-MY, en-US, zh-CN, ta-IN` | In the prototype, quality still to be checked |
| MiniMax text to speech (Agora-managed) | The agent's voice | In the prototype, BM, Mandarin and Tamil quality still to be checked |
| Agora-managed LLM, or Amazon Bedrock if `NEXT_AWS_*` keys are set | The agent's language model and incident summaries | In the prototype |
| Agora RTC (`agora-rtc-react`, `agora-rtc-sdk-ng`) | Live video and audio from devices, operator call | Audio call works in the prototype. Video to add in phase 4 |
| Agora RTM (`agora-rtm`), `agora-agent-client-toolkit`, `agora-agent-uikit` | Transcript and voice interface on the kiosk page | In the prototype |
| `agora-token` | RTC and RTM tokens (`buildTokenWithRtm`) | In the prototype |
| SQLite file database with Drizzle ORM | Sites, devices, readings, incidents, reports, log. Survives restarts, needs no account | To add in phase 1 |
| Zod | Checking every request body | To add in phase 1 |
| Server-Sent Events | Pushing live updates to the dashboard and citizen app | To add in phase 2 |
| MapLibre GL with OpenStreetMap tiles | The live map. Needs no API key | To add in phase 2 |
| Sign-in library with roles (Better Auth is the first choice, to be confirmed against its docs) | Operator, site manager and citizen accounts | To add in phase 6 |
| Web Push with a service worker | Phone notifications for citizens | Citizen app stage C4, with the sending side on the backend |
| Agora Cloud Recording plus a cloud storage bucket | Video record of each incident | Phase 8. Needs a storage account |
| Postgres | Database for the hosted version | Phase 9 |
| ESP-Mosaico (ESP32-S31), ESP-IDF 6.2 | The physical device (Samira) | In `device/` |
| `pnpm run lint`, `typecheck`, `verify:api`, `build` | Checks before a phase is marked done | In the prototype |

## 8. The web app

### Screens in `web/` (Ashvinitha)

| Screen | For | Contents |
|---|---|---|
| `/` | Everyone | Entry page with a door per role, then sign-in once phase 6 lands. The citizen door leads to the citizen app |
| `/dashboard` | Operator | Live map first, incident queue ordered by urgency down the side, device list, event log |
| Incident panel | Operator | Report details and trust, live feed, conversation, rescue list, timeline, and the actions verify, dismiss, widen or cancel the warning, hand to dispatch, resolve |
| Device panel | Operator | Level, water height, trend, last seen, site plan, live feed, join call |
| `/kiosk/[device]` | Person on site | Full-screen level, steps from the site plan, where to go, voice agent, language, help and "Report fire" buttons |
| `/simulator` | The team | Sends readings and fire reports for any device without hardware. Labelled as a test tool |
| `/manage` | Site manager | Site details, evacuation plan editor, devices, access requests, the site's incidents |

The prototype's kiosk page and village contact page (`/contact`) keep working throughout inside `web/`. The kiosk page becomes `/kiosk` in phase 5 and `/contact` is folded into `/manage` in phase 6. The copy of the resident page inside `web/` (`/resident`) is removed once the citizen app in `resident-app/` is connected to this backend.

### Screens in the citizen app, `resident-app/` (Samira)

| Screen | Contents |
|---|---|
| Home (today `/resident`) | Followed areas with status, warnings, still pictures or live feeds as permitted |
| Report | Three-tap report: what, where (location filled in), send. Optional photo and note |

Page addresses inside the citizen app are Samira's to choose.

### Main API routes

All routes are built and owned by the web and backend workstream. What the citizen app uses, and whether each piece is ready, is tracked in [CONTRACT.md](CONTRACT.md).

| Route | Purpose |
|---|---|
| `POST /api/level` | Device reading in, screen instructions out. Handover contract unchanged, plus an optional `device_id` |
| `POST /api/alarm` | Alarm input for a building's fire panel |
| `GET /api/stream` | Live push of device, incident and log changes |
| `GET /api/devices`, `GET /api/devices/[id]` | Device list and detail |
| `GET /api/incidents`, `POST /api/incidents/[id]/actions` | Incident queue and operator actions |
| `POST /api/reports` | A citizen report. Opens or joins an unverified incident |
| `GET` and `PUT /api/sites/[id]` | Site profile and evacuation plan |
| `GET` and `POST /api/kiosk` | Kiosk state and controls from the prototype, now per device |
| `GET /api/generate-agora-token`, `POST /api/invite-agent`, `POST /api/stop-conversation` | From the quickstart and prototype. The prompt comes from the site plan in phase 5 |

### Data

- **District and area:** name, boundary on the map.
- **Site:** name, type, location, area, public or private, assembly point, evacuation steps per hazard and language, manager, contact.
- **Device:** site, channel, last seen, hazard, level, water height, rise rate, minutes to evacuate, language, thresholds.
- **Reading:** device, time, raw values, computed level. Kept for trends and replay.
- **Incident:** site, hazard, source (`device`, `help_button`, `fire_button`, `alarm_panel`, `citizen`), trust, status (`UNVERIFIED` → `VERIFIED` → `DISPATCHED` → `RESOLVED`, or `DISMISSED`), reports, conversation, rescue list, timeline, recording.
- **Report:** area, hazard, note, photo, location, reporter or anonymous.
- **Log event:** time, type, device, incident, who did it, text.
- **Account and access:** person, role, district, followed areas, approved sites, access requests.

## 9. Build phases

Two workstreams run side by side. The web and backend phases are numbered 1 to 9. The citizen app has its own stages, C0 to C5. They can begin now in `resident-app/`, and use the prototype's own data or sample data until the backend piece each one needs is live.

Each phase or stage ends with something a person can use. It is done only when its checks pass, it has been tried in the browser at desktop and phone width, the prototype's features still work, and its progress sheet is updated.

### Web and backend (Ashvinitha), tracked in [progress/web.md](progress/web.md)

| # | Phase | What it delivers | Done when |
|---|---|---|---|
| 1 | Foundation | `web/` set up from the prototype. One kiosk becomes many devices and sites. Database, Klang Valley sample sites (taman, apartment, office, station), simulator, entry page, shared look | The firmware contract still passes, readings are stored per device, data survives a restart, and the prototype's kiosk still works |
| 2 | Operator dashboard | Map-first dashboard, device list and panel, central and district views, live push, event log, English and BM | An operator sees a level change on the map within a second, without refreshing |
| 3 | Incidents | Unverified incidents from device alarms, fire reports, the alarm input and citizens. Trust marks, repeat reports merged, verify (warns the area), dismiss, hand to dispatch with handover sheet, resolve, timeline, rescue list, sound alert, site contact informed | An operator takes a report from first alert to resolved without leaving the screen |
| 4 | Live feed and operator call | Device camera and mic over Agora, still pictures when calm, feed beside each incident, feed wall, operator speaks through the device while the AI goes quiet | An operator verifies an incident by watching the feed and talks to the person there |
| 5 | Talking device | Kiosk screen per device, steps from the site plan, warnings in four languages, replies in the speaker's language, "Report fire" button and voice trigger, urgent words alert the operator, conversation and summary on the incident | A level rise or fire report makes the kiosk warn unprompted, and the operator sees what the person said |
| 6 | Accounts and site management | Sign-in, roles (central operator, district operator, site manager, citizen), site manager screens for the plan, devices and access requests | Each role sees only its own screens, and a plan change by a manager reaches the kiosk |
| 7 | Citizen app | Moved to its own workstream in `resident-app/`, below. The backend pieces it needs are built in the phases above and listed in [CONTRACT.md](CONTRACT.md) | See the stages below |
| 8 | Recording and replay | Cloud recording during incidents, replay with timeline, incident report export | A resolved incident can be replayed with its video and log |
| 9 | Hosting and hardening | Postgres, deployment over HTTPS, docs aligned, accessibility pass, full `pnpm run verify` | Deployed, documented and passing |

### Citizen app (Samira), tracked in [progress/citizen-app.md](progress/citizen-app.md)

The stages are a first draft for Samira to review and change.

| # | Stage | What it delivers | Needs from the backend | Done when |
|---|---|---|---|---|
| C0 | Set up and agree | Plan read, stages and contract reviewed, and the way the two apps connect agreed by both | Nothing | Both have agreed the stages, the contract and the connection |
| C1 | App shell and status | `resident-app/` trimmed to the citizen app. Phone-first home grown from the `/resident` page: areas with status in colour, word and icon, four languages, large text, loading, empty, error and offline states, installable | The connection between the two apps, areas and levels (phase 1), live push (phase 2) | A citizen opens the app on a phone and sees the status of an area update without refreshing |
| C2 | Reporting | Report screen: three taps, location filled in, optional photo and note, with or without an account | `POST /api/reports` (phase 3) | A citizen reports in under 30 seconds and the operator sees it as unverified |
| C3 | Warnings in the app | A verified incident in a followed area shows as a warning at once, with what to do and where to go from the site plan | Live push and verify (phases 2 and 3), site plan | A warning appears in the app within a second of the operator verifying |
| C4 | Accounts, following and phone notifications | Sign-in, follow own and family members' areas, phone notifications | Sign-in (phase 6), follow routes, push sending | A signed-in citizen with the app closed gets a notification for a followed area |
| C5 | Feeds | Still picture when calm, live feed during an incident, access request for private sites | Feeds (phase 4), access approval (phase 6) | A citizen with permission watches the feed during an incident |

## 10. Not in scope

Real 999 dialling, indoor navigation, computed route planning, on-device speech models, native phone apps (the citizen app is an installable phone website first), SMS and WhatsApp warnings, landslide (later profile).

## 11. Open questions

1. Does one ARES session understand all four languages, and does the MiniMax voice speak BM, Mandarin and Tamil clearly? Checked in phase 5.
2. Which real sites and areas replace the sample data, and when?
3. Which cloud storage account holds recordings (needed in phase 8)?
4. Which building fire panel signal is used for the alarm input in a real install? The route is built now and wired to hardware later.
5. How do the two apps connect (the citizen app passes its calls on to the backend, or the phone calls the backend directly)? A suggestion is in [CONTRACT.md](CONTRACT.md), to be agreed in stage C0.
6. Which backend routes does the citizen app need that are not in section 8 yet (areas a citizen can follow, follow and unfollow, access requests, notification sign-up)? They are listed as "to agree" in [CONTRACT.md](CONTRACT.md).

## 12. Working rules

- Each workstream updates **its own** progress sheet whenever a task is finished, started or blocked, in the same change as the work. Nobody edits the other workstream's sheet.
- Anything the other side needs to know goes under "Notes for the other side" in your own sheet.
- This spec and [CONTRACT.md](CONTRACT.md) are shared. Change them when a decision changes, after both people agree, in their own small pull request, and note it in your sheet's log.
- Building a phase or stage starts only after its plan is approved. A change to the plan is proposed before it is built.
- One branch and one pull request per phase or stage. Ask before pushing.
- Every AI agent follows [../AGENTS.md](../AGENTS.md): it checks the other side's updates at the start of a session and records its own at the end.
- Inside `web/` and `resident-app/`, also follow that folder's own `AGENTS.md` for the Agora patterns (StrictMode guard, hook ownership, `buildTokenWithRtm`) and the commit rules.
