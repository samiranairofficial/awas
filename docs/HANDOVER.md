# AWAS: what's built so far (handover)

AWAS ("beware") is a flood and fire safety kiosk. A Mosaico device measures the water level; an Agora voice agent warns residents **before they ask**, answers questions in BM, 中文, தமிழ் and English, points them to the nearest evacuation centre that is still reachable, and calls the village contact at EVACUATE.

Track: **Social Impact**. Submission by 3:30 pm, build freeze 2 pm.

## Who does what
- **Samira:** Mosaico device (sensors, screen, LEDs, siren, sends readings).
- **Web teammate:** main web backend and kiosk app.
- **Already built (below):** a working prototype on the Agora Next.js quickstart. Treat it as the **resident app** version, and reuse any part you like for the main backend.

## What already works (tested)
- **Water level from the device:** distance → water cm → SAFE / WATCH / EVACUATE. The level changes only after **3 readings in a row agree**, so splashes and hands don't cause false alarms.
- **Countdown:** rise rate → "evacuate in ~N min at this rate". Demo time scale: 1 real second = 1 flood minute (`KIOSK_TIME_SCALE`, set to 1 for real time). Say this in the README.
- **Nearest reachable evacuation centre:** the nearest centre whose route doesn't pass through a taman at EVACUATE. If none: "go to the highest floor, call 999".
- **Neighbouring tamans:** each taman has a level (sample data), so residents can ask "is Taman Mutiara flooded?". Changing a neighbour's level can reroute.
- **Agent speaks first:** on a level rise, `session.update()` refreshes the prompt with live state, then `session.say()` warns in the chosen language, followed by English (or BM if English is chosen). Tested against a live Agora agent.
- **Fire profile:** stairs not lift, exits, assembly point, headcount.
- **Power cut:** light sensor dark 3 times in a row → night mode plus a spoken message.
- **Languages:** 4 buttons or device touch pads 0–3 (BM, 中文, தமிழ், EN).
- **Rescue list:** residents' words are sent to the server, and keywords flag them **URGENT** ("tak boleh jalan", "warga emas", "OKU", "bayi", "trapped"...).
- **Contact page `/contact`:** rings at EVACUATE, fire or a help-button press, shows the rescue list, and "Answer" joins the kiosk's Agora call.
- **AI model:** Amazon Bedrock if `NEXT_AWS_*` keys are set, otherwise Agora's built-in model. Speech recognition: Agora ARES multilingual (`ms-MY,en-US,zh-CN,ta-IN`), falling back to English if that fails.

## Device ⇄ backend contract (please keep this on the main backend)
Every 2 s the device sends:
```
POST /api/level
{ "distance_mm": 152, "light": 40, "pir": false, "touch": -1, "button": false }
```
- All fields are optional. It can also send `"water_cm": 6.5` or `"level": "WATCH"`.
- `touch`: 0 = BM, 1 = 中文, 2 = தமிழ், 3 = EN, -1 = none.
- `button` = help button pressed (rings the contact).

The reply tells the device what to show:
```
{ "level": "WATCH", "hazard": "flood", "siren": false, "powerOut": false,
  "screen": { "color": "#f59e0b", "title": "WATCH",
              "line": "Pack your emergency bag now.", "sub": "Evacuate in ~8 min", "night": false } }
```
If there is no reply, the device keeps the last level on screen and sounds the siren at EVACUATE.

## New at 14:20 (device side)
- **Push-to-talk on the Mosaico mic**: TALK button on the device screen or the orange AI button records 5 s and posts raw PCM to `POST /api/listen`. Speech-to-text runs **locally with open-source Whisper** (`scripts/stt.py`, `faster-whisper`, model `small`; `pip install faster-whisper`), no key needed. `NEXT_STT_PROVIDER=local` (default) | `deepgram` | `openai` | `openrouter`. The text goes to the Agora agent with `session.think()`; the agent's reply is spoken by the device via `/api/speech`. **The kiosk page conversation must be running** for the agent to answer.

## New at 13:30 (device side)
- **Mosaico camera reads the water level**: the firmware posts a JPEG to `POST /api/frame` every 2.5 s; the backend finds the water line (classic vision, `lib/waterline.ts`) and feeds the same level logic. Calibrate at `/frame` (Set EMPTY / Set FULL).
- **Mosaico speaks**: every agent reply and every warning is synthesised on the Mac (`say`: Amira BM, Samantha EN, Tingting 中文, Vani தமிழ்) and the device fetches `GET /api/speech` (16 kHz mono PCM) and plays it from its own speaker. The device reply carries `speechSeq`. Set `KIOSK_DEVICE_SPEECH=off` to disable.
- Screen rotated 90° (`AWAS_SCREEN_ROTATION` in `awas_config.h`).
- The microphone path into Agora is still the kiosk page on a phone or laptop beside the device (no Agora RTC library for the ESP32-S31 in our firmware yet; Agora's MyBot firmware builds from source and is the next integration step).

## New since the first handover
- `/resident`: installable resident phone app (setup, BM/EN, countdown, steps, centre, WhatsApp share, Call 999, emergency bag, I'm safe / I need help, nearby tamans, alert history). `#demo` skips setup.
- `/sensor`: camera water-level sensor (classic vision) that posts `water_cm` to `/api/level`. Use when there is no ToF module.
- `GET /api/kiosk` now includes `history` (level, hazard, power, route and help events with timestamps).
- Device firmware in `device/firmware` (ESP-IDF 6.2, pinned via mosaico-BotStation): sends readings every 2 s, shows the reply, LEDs, offline siren, backend auto-discovery on the subnet.
- Dev server allows tunnel hosts (`allowedDevOrigins`) so phones can open the pages over a Cloudflare tunnel.

## Other routes
| Route | What it does |
|---|---|
| `GET /api/kiosk` | Full state: level, water cm, rate, ETA, nearest centre, areas, notes, channel |
| `POST /api/kiosk` | Controls: `{action: "level" \| "water" \| "neighbour" \| "hazard" \| "language" \| "power" \| "presence" \| "call" \| "note" \| "config" \| "reset", ...}` |
| `POST /api/invite-agent` | Starts the agent (AWAS prompt, `Area.AP`, no idle timeout) and saves the session |
| `POST /api/stop-conversation` | Stops it |

Calibrate thresholds live without a restart:
`POST /api/kiosk {"action":"config","config":{"emptyMm":200,"watchCm":6,"evacuateCm":12,"darkBelow":10}}`

## Hidden demo keys (kiosk page)
`1` SAFE · `2` WATCH · `3` EVACUATE · `↑/↓` water ±1 cm · `4` fire · `5` flood · `p` power cut · `g` greet · `r` reset

## Key files (Agora Next.js quickstart)
- `lib/flood-data.ts`: sample tamans, evacuation centres, routes, steps, warnings in 4 languages
- `lib/flood-state.ts`: level logic, 3-in-a-row rule, rise rate, ETA, rerouting, power, notes
- `lib/kiosk-agent.ts`: builds the live prompt, `session.update` and `session.say` on events
- `app/api/level`, `app/api/kiosk`: routes above
- `app/api/invite-agent/route.ts`: agent setup (ARES, Bedrock or default, MiniMax voice)
- `components/KioskPanel.tsx`: level card, countdown, centre and route, areas, languages, keys
- `app/contact/page.tsx`: village contact phone page

## Env (`.env.local`, never commit)
```
NEXT_PUBLIC_AGORA_APP_ID=...
NEXT_AGORA_APP_CERTIFICATE=...
# optional, Amazon Bedrock
NEXT_AWS_ACCESS_KEY_ID=...
NEXT_AWS_SECRET_ACCESS_KEY=...
NEXT_AWS_REGION=us-east-1
NEXT_BEDROCK_MODEL=us.amazon.nova-pro-v1:0
```

## Still to check
- Spoken audio quality in **BM, Mandarin and Tamil** (MiniMax voice). Drop a language if it sounds bad.
- Whether ARES actually understands all 4 languages in one session.
- The contact phone needs **HTTPS** for its mic (use a tunnel such as ngrok or cloudflared).
- **All places, centres, roads and contacts are sample data.** Say so in the README and pitch.
