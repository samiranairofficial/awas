# AWAS web (main backend and authority web)

The one backend for AWAS, plus the screens that run beside each device. It takes readings from every kiosk, works out each kiosk's level, stores everything, and drives each kiosk's voice agent.

It started as a copy of [`../resident-app`](../resident-app) at commit `405491b` and has grown from one kiosk to many. The device contract in [`../docs/HANDOVER.md`](../docs/HANDOVER.md) is unchanged, so the Mosaico firmware works as it is.

The plan is in [`../docs/SPEC.md`](../docs/SPEC.md), progress in [`../docs/progress/web.md`](../docs/progress/web.md), and what the citizen app gets from this backend in [`../docs/CONTRACT.md`](../docs/CONTRACT.md).

**All places, evacuation centres, roads and contacts are sample data**, set in the Klang Valley.

## Run it

```bash
cp env.local.example .env.local   # add your Agora App ID and certificate
pnpm install
pnpm dev                          # http://localhost:3000
```

The database is a file at `data/awas.db`. It is created and filled with the sample sites the first time the app starts. Delete the file to start again from clean sample data.

## Screens

| Address | What it is |
|---|---|
| `/` | Entry page: every kiosk with its level, and a way into each screen |
| `/dashboard` | Operator dashboard: live map of every kiosk and area, flags at the top (caution, alert, warning), the handover sheet for dispatch on a live warning, kiosk list by urgency, and the record |
| `/kiosk/[device]` | The screen beside one device: level, steps, where to go, voice agent. `/kiosk` opens the first kiosk |
| `/simulator` | Test tool. Sends readings and fire reports for any kiosk with no hardware |
| `/contact?device=` | Site contact phone: rings at EVACUATE, fire or a help press, and joins the call |
| `/sensor?device=` | Camera water-level sensor, for when there is no distance module |
| `/resident?device=` | The prototype's resident page. The citizen app is being built in `../resident-app`; this copy is removed once that app is connected to this backend |

The six sample kiosks are `kiosk-1` (village hall in Hulu Langat, the real Mosaico and the working prototype), `kiosk-2` (apartment block), `kiosk-3` (office tower), `kiosk-4` (train station) `kiosk-5` (housing area) and `kiosk-6` (surau, in the same area as `kiosk-2`, so one area has two kiosks). Only `kiosk-1` has a real device; drive the others from the simulator. They sit in three sample districts: Hulu Langat, Petaling and Klang.

A database made before a sample district, site or kiosk was added picks it up at the next start. Nothing stored is removed.

## Routes

Every route that takes a device accepts `?device=<id>`. Without it, the request is for `kiosk-1`, which is how the firmware posts.

| Route | Purpose |
|---|---|
| `POST /api/level` | A reading from a device. The reply tells the device what to show. Contract in [`../docs/HANDOVER.md`](../docs/HANDOVER.md). Also accepts `device_id` in the body |
| `GET /api/level` | The same reply, without sending a reading |
| `GET /api/kiosk` | Full state of one kiosk: level, water, countdown, nearest reachable centre, areas, site plan, rescue list, record |
| `POST /api/kiosk` | Controls: `{action: "level" \| "water" \| "area" \| "hazard" \| "language" \| "power" \| "presence" \| "call" \| "note" \| "config" \| "reset", ...}` |
| `GET /api/devices` | Every device with its level, and every area's level |
| `GET /api/devices/[id]` | One device in full, with its stored readings, newest first (`?readings=120`, up to 500) |
| `GET /api/areas` | Every area: `id`, `name`, `districtId`, `districtName`, `lat`, `lng`, `level`, `hazard`, `sites` |
| `GET /api/sites` | Every site: `id`, `name`, `type`, `access`, `areaId`, `areaName`, `districtId`, `districtName`, `lat`, `lng`, `hazard`, `level`, `devices` |
| `GET /api/sites/[id]` | One site: `site` (with `contact`), `plan` (`flood.steps` per level in `en` and `ms`, `fire` with `building`, `exits`, `assembly`, `warden`, `steps` in `en` and `ms`, `avoidRoads`, `emergencyNumbers`), `centres` (nearest first, each with `reachable`), `nearestCentreId`, `devices` |
| `GET /api/device-feed` | The Mosaico camera's latest picture, passed on from the backend the device posts frames to (`DEVICE_FEED_URL`, default `http://127.0.0.1:3000/api/frame`). `?meta=1` gives its time, rotation and water line |
| `GET /api/flags` | Open flags, most urgent first (`flags`), and the last few closed (`closed`) |
| `POST /api/flags/[id]` | An operator's decision: `{action: "verify" \| "dismiss" \| "dispatch" \| "clear"}`. `dispatch` takes an optional `note` (up to 1000 characters), works once on a live warning, and records the handover without dialling anyone |
| `GET /api/events` | The record across every kiosk, newest first (`?limit=30`, up to 200) |
| `POST /api/invite-agent` | Starts the voice agent for one kiosk. Takes `device_id` |
| `POST /api/stop-conversation` | Stops it |
| `GET /api/generate-agora-token` | RTC and RTM token |

An unknown device or site returns 404. `POST /api/level` drops a field with a bad value instead of failing the reading, so a kiosk always gets its reply.

## How it works

- **Levels:** `SAFE`, `WATCH`, `EVACUATE`. A level changes only after three readings in a row agree.
- **Areas:** an area is as bad as its worst kiosk. A level can also be set by hand for an area.
- **Flags:** a kiosk reaching WATCH raises a caution by itself, which clears itself when the water drops. EVACUATE, a fire report or a help press raises an alert that waits for an operator. Verifying it puts the whole area under warning (`warning` on `GET /api/areas`), and every kiosk in the area speaks. One open flag per site.
- **Routes:** each site lists its evacuation centres, nearest first. A centre is skipped while its route crosses an area at EVACUATE, so a flood at one kiosk can reroute another.
- **Site plans:** fire exits, assembly point and steps come from each site's own plan. The agent's prompt is built from that plan and nothing else.
- **Storage:** every reading, level change, hazard change, reroute, help request and note is stored. Live state is kept in memory and restored from the database on start.

## Code map

| File | What it does |
|---|---|
| `lib/flood-state.ts` | Per-device state, the level rules, and writing through to the database. Routes call `ready()` first and `commit()` after a change |
| `lib/kiosk-agent.ts` | One agent session per kiosk, the prompt, and speaking first on a change |
| `lib/sites.ts`, `lib/site-views.ts` | Districts, areas, sites and centres, and what the area and site routes return |
| `lib/sample-data.ts` | The Klang Valley sample sites |
| `lib/flood-data.ts` | Steps and spoken warnings in four languages |
| `lib/db/schema.ts`, `lib/db/client.ts`, `lib/db/seed.ts` | Tables, connection, sample data seeding |
| `drizzle/` | Database migrations, applied on start |
| `lib/flags.ts` | Flag rules and the operator's verify, dismiss, hand to dispatch and clear |
| `components/awas/LiveMap.tsx`, `app/dashboard/page.tsx` | The live map (MapLibre with OpenStreetMap tiles, no key) and the dashboard. `public/maplibre-gl-worker.mjs` is a copy of the library's worker: copy it again after upgrading `maplibre-gl` |
| `components/awas/` | The shared AWAS look: type, colours, level badge, page frame |
| `app/simulator/page.tsx` | The simulator |

## Settings

Only the two Agora values are required. The rest are optional.

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_AGORA_APP_ID`, `NEXT_AGORA_APP_CERTIFICATE` | none | Agora project |
| `AWAS_DB_URL` | `file:./data/awas.db` | Where the database is |
| `DEVICE_FEED_URL` | `http://127.0.0.1:3000/api/frame` | Where the device camera's pictures are read from |
| `FLOOD_EMPTY_MM`, `FLOOD_WATCH_CM`, `FLOOD_EVACUATE_CM`, `FLOOD_DARK_BELOW` | 200, 6, 12, 10 | Thresholds for a new device |
| `KIOSK_TIME_SCALE` | 60 | Demo time: one real second counts as one flood minute. Set to 1 for real time |
| `NEXT_AWS_ACCESS_KEY_ID`, `NEXT_AWS_SECRET_ACCESS_KEY`, `NEXT_AWS_REGION`, `NEXT_BEDROCK_MODEL` | none | Use Amazon Bedrock as the agent's language model |
| `KIOSK_ASR`, `KIOSK_ASR_LANGUAGES`, `KIOSK_TTS_VOICE` | ARES, four languages, MiniMax English voice | Speech recognition and voice |

## Checks

```bash
pnpm run lint
pnpm run typecheck
pnpm run verify:api    # route contracts, against a throwaway database
pnpm run build
```

After changing `lib/db/schema.ts`, run `pnpm run db:generate` and commit the new file in `drizzle/`.

Agora patterns and commit rules are in [AGENTS.md](AGENTS.md).
