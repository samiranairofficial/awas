# AWAS: what the citizen app gets from the backend

This is the meeting point between the two workstreams. The backend in `web/` (Ashvinitha) builds every route. The citizen app in `resident-app/` (Samira) uses them. The plan is in [SPEC.md](SPEC.md).

**Who edits this file:** the web and backend side keeps it current. The citizen app side asks for a new piece or a change under "Notes for the other side" in [progress/citizen-app.md](progress/citizen-app.md), or proposes the edit in a pull request.

## What each status means

| Status | Meaning | What the citizen app does |
|---|---|---|
| **In words** | Agreed in the spec, but the exact fields are not written yet | Builds the screen with its own prototype data or sample data, kept in one place and labelled as sample data |
| **Draft** | The exact request and reply are written below, but the route is not built | Builds against the draft. It may still change, and every change is noted in [progress/web.md](progress/web.md) |
| **Live** | Built, passing its contract check, and on `main` | Uses the real route and removes the sample data for it |
| **To agree** | The app needs it, but it is not decided yet | Waits until both have agreed it and it moves to "In words" |

A piece moves from "In words" to "Draft" when its web phase is planned. If the citizen app needs the exact fields sooner, Samira asks and they are written earlier.

## How the two apps connect

Status: **To agree** in citizen app stage C0. This is a suggestion, not a decision.

- **Addresses while developing.** `web/` keeps port 3000, because the device firmware posts its readings to port 3000. The citizen app runs on another port, for example 3001.
- **Suggested connection.** The citizen app passes its own `/api/...` calls on to the backend (a Next.js rewrite), with the backend's address kept in one setting. The phone then only ever talks to the citizen app's address, so sign-in and live updates work without cross-site rules.
- **The other way.** The phone calls the backend directly. The backend must then allow the citizen app's address, and sign-in has to work across two addresses.
- **Today.** `resident-app/` still has its own copies of the prototype's routes (`/api/kiosk`, `/api/level` and the Agora routes). The citizen app keeps using them until the pieces below are live, then switches over one piece at a time.

## The pieces

| # | The app needs | Route on the backend | Web phase | Status |
|---|---|---|---|---|
| 1 | Areas and sites with their current level | `GET /api/areas`, `GET /api/sites` | 1 | **Live** |
| 2 | Live updates, so status changes without refreshing | `GET /api/stream` (Server-Sent Events) | 2 | In words |
| 3 | A site's plan: what to do and where to go, per hazard and language | `GET /api/sites/[id]` | 1 | **Live**. English and BM for now |
| 4 | Send a report, with or without an account | `POST /api/reports` | 3 | In words |
| 5 | Warnings for a followed area when an operator verifies an incident | For now the `warning` field on `GET /api/areas`. Later through the live updates in piece 2 | 3 | **Draft**. Built on `feat/web-dashboard` |
| 6 | Sign up and sign in with email and password, citizen role | Routes from the sign-in library | 6 | In words |
| 7 | Follow and unfollow an area, own or a family member's | Not named yet | 6 | To agree |
| 8 | Ask for access to a private site's feed, and see whether it was approved | Not named yet | 6 | To agree |
| 9 | Still picture of an area when calm | Not named yet | 4 | In words |
| 10 | Watch the live feed during an incident, when permitted | `GET /api/generate-agora-token`, with a permission check | 4, permissions in 6 | In words |
| 11 | Phone notifications: the app registers the phone, the backend sends | Not named yet | To schedule | To agree |

## What the spec already fixes for these pieces

These come from [SPEC.md](SPEC.md) sections 5 and 8 and do not change without both people agreeing.

- **Levels** are `SAFE`, `WATCH` and `EVACUATE`. Hazards are flood and fire.
- **A report** carries the area, the hazard, an optional note, an optional photo, the location, and the reporter or "anonymous". It opens an incident as `UNVERIFIED`, or joins one that is already open for the same place. A report without an account is accepted and marked lower trust.
- **Incident status** runs `UNVERIFIED` → `VERIFIED` → `DISPATCHED` → `RESOLVED`, or `DISMISSED`.
- **Verifying** warns every citizen who follows the area at once. The operator can widen or cancel the warning.
- **Feeds:** for common areas, followers see a still picture when calm and the live feed during an incident. For private sites, the person asks for access and the site's management approves it.
- **Sample data** is set in the Klang Valley and is always labelled as sample data.

## Exact fields

Each piece gets its request and reply here, with an example, when it moves to "Draft". Pieces not listed have no fields written yet.

In every reply, `level` is `SAFE`, `WATCH` or `EVACUATE`, and `hazard` is `flood` or `fire`. Fire outranks the flood level: when `hazard` is `fire`, show fire. `sampleData: true` means the places are sample data and the screen must say so.

### Piece 1: `GET /api/areas`

No parameters. An area is as bad as its worst kiosk. `warning` is `null`, or `{ "hazard": "flood" | "fire" }` while an operator-verified warning covers the area. This is the first form of piece 5: until live updates exist, read it by asking again every few seconds. (`warning` is on branch `feat/web-dashboard`.)

```json
{
  "areas": [
    {
      "id": "seri-aman",
      "name": "Taman Seri Aman",
      "districtId": "petaling",
      "districtName": "Petaling",
      "lat": 3.0245,
      "lng": 101.5365,
      "level": "WATCH",
      "hazard": "flood",
      "sites": ["dewan-seri-aman"],
      "warning": null
    }
  ],
  "sampleData": true
}
```

### Piece 1: `GET /api/sites`

No parameters. `type` is `taman`, `apartment`, `office` or `station`. `access` is `public` or `private`.

```json
{
  "sites": [
    {
      "id": "dewan-seri-aman",
      "name": "Dewan Komuniti Taman Seri Aman",
      "type": "taman",
      "access": "public",
      "areaId": "seri-aman",
      "areaName": "Taman Seri Aman",
      "districtId": "petaling",
      "districtName": "Petaling",
      "lat": 3.0245,
      "lng": 101.5365,
      "hazard": "flood",
      "level": "WATCH",
      "devices": ["kiosk-1"]
    }
  ],
  "sampleData": true
}
```

### Piece 3: `GET /api/sites/[id]`

An unknown id returns `404` with `{ "error": "Unknown site: <id>" }`.

- `plan.flood.steps` has one list per level, in `en` and `ms`.
- `plan.fire.steps` is in `en` and `ms`. `assembly` is the assembly point (kawasan berkumpul).
- `centres` is nearest first. `reachable` is false while the route crosses an area at `EVACUATE`. `nearestCentreId` is the first reachable one, or `null` when every route is cut, in which case tell people to go to the highest floor and call 999.
- `devices` has one entry per kiosk at the site, with `waterCm`, `risePerMin`, `etaMin` (minutes to EVACUATE at the current rate, or `null`), `online` and `lastSeenAt`.

```json
{
  "site": {
    "id": "stesen-kenanga",
    "name": "Stesen Komuter Kenanga",
    "type": "station",
    "access": "public",
    "areaId": "kenanga-stesen",
    "areaName": "Kawasan Stesen Kenanga",
    "districtId": "klang",
    "districtName": "Klang",
    "lat": 3.0432,
    "lng": 101.4498,
    "hazard": "flood",
    "level": "SAFE",
    "contact": { "name": "Puan Siti (station master, sample)", "phone": "012-000 0003 (sample)" }
  },
  "plan": {
    "flood": {
      "steps": {
        "SAFE": { "en": ["No action needed now."], "ms": ["Tiada tindakan diperlukan sekarang."] },
        "WATCH": { "en": ["Pack your emergency bag now."], "ms": ["Kemas beg kecemasan anda sekarang."] },
        "EVACUATE": { "en": ["Leave now for the evacuation centre."], "ms": ["Berpindah sekarang ke pusat pemindahan."] }
      }
    },
    "fire": {
      "building": "Stesen Komuter Kenanga (2 platforms, 1 concourse)",
      "exits": "Exit A leads to the bus bay. Exit B leads over the footbridge to the car park.",
      "assembly": "The bus bay outside Exit A",
      "warden": "Station master on duty (sample)",
      "steps": { "en": ["Never go onto the tracks."], "ms": ["Jangan sekali-kali turun ke landasan."] }
    },
    "avoidRoads": ["Pedestrian subway under the tracks (floods first)"],
    "emergencyNumbers": "999 (all emergencies), 994 (Bomba)"
  },
  "centres": [
    {
      "id": "dewan-kenanga",
      "name": "Dewan Orang Ramai Kenanga",
      "areaId": "kenanga-bandar",
      "distanceKm": 0.9,
      "via": ["kenanga-stesen", "kenanga-bandar"],
      "route": "Leave by Exit A, follow Jalan Stesen to Jalan Kenanga 1, hall is beside the town field",
      "note": "Beside the town field. Only usable while Pusat Bandar Kenanga is not at EVACUATE.",
      "reachable": true
    }
  ],
  "nearestCentreId": "dewan-kenanga",
  "devices": [
    {
      "id": "kiosk-4",
      "name": "Stesen Kenanga concourse kiosk",
      "hazard": "flood",
      "level": "SAFE",
      "waterCm": null,
      "risePerMin": null,
      "etaMin": null,
      "powerOut": false,
      "siren": false,
      "online": false,
      "lastSeenAt": null,
      "updatedAt": 1795842000000
    }
  ],
  "sampleData": true
}
```

The step lists above are shortened. Each device entry also carries its `site`, the same shape as in `GET /api/sites` without `hazard`, `level` and `devices`.
