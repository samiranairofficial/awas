# AWAS

**A flood and fire safety kiosk that warns you before you ask.**
Built for the Agora Physical AI Hackathon Malaysia 2026 · Track: **Social Impact**

> *AWAS* means "beware" in Bahasa Malaysia.

## The problem
Flash floods hit the Klang Valley again and again in 2026: eight vehicles were trapped in one afternoon in May, and roads in Setapak, Saujana Utama and Puncak Alam went under in November. Today's alerts tell people that an area within 5 km of a river is at risk. They don't say **how much time you have, where to go, or what to do**, and sirens only help if people understand them.

## What AWAS does
- **Senses:** an ESP-Mosaico device measures the water level in the drain and sends readings every 2 seconds.
- **Speaks first:** when the water crosses a threshold, the Agora voice agent warns everyone nearby without being asked, with a countdown ("at this rate, evacuate in about 8 minutes").
- **Converses:** residents ask in Bahasa Malaysia, Mandarin, Tamil or English: "Where do I go?", "Is Taman Mutiara flooded?". They can interrupt.
- **Routes:** it always points to the **nearest evacuation centre that is still reachable**. If a neighbouring taman floods and cuts the route, it reroutes.
- **Escalates:** at EVACUATE, the village contact's phone rings, shows a **rescue list** of urgent cases residents reported ("my mother cannot walk"), and can join the kiosk's live call.
- **Keeps working:** a power cut (light sensor) switches it to night mode on battery. The device keeps its last level and siren if the network drops.
- **Fire profile:** the same kiosk gives building fire instructions (stairs not lift, exits, assembly point, headcount).

## Repository layout
| Folder | What it is | Owner |
|---|---|---|
| [`web/`](web/) | Main backend and kiosk web app | Web team |
| [`device/`](device/) | ESP-Mosaico firmware: sensors, screen, LEDs, siren | Device team |
| [`resident-app/`](resident-app/) | Kiosk page, resident phone app, village-contact phone page and camera sensor on the Agora Next.js quickstart, with the flood logic and voice agent | Prototype, now growing into the citizen app |
| [`docs/`](docs/) | The shared plan: spec, progress sheets, the contract between the two apps, design mock, device handover | Shared |

## Plan and progress
- **The plan:** [docs/SPEC.md](docs/SPEC.md). One spec for the whole system.
- **Progress:** [docs/progress/web.md](docs/progress/web.md) for the web and backend, [docs/progress/citizen-app.md](docs/progress/citizen-app.md) for the citizen app. Each side updates only its own sheet.
- **Between the two apps:** [docs/CONTRACT.md](docs/CONTRACT.md) lists what the citizen app gets from the backend and whether each piece is ready.
- **Working with an AI agent:** [AGENTS.md](AGENTS.md) tells every agent to check the other side's updates first (`sh scripts/team-status.sh`) and to record its own.

### Pages in `resident-app`
| Path | Who opens it | What it does |
|---|---|---|
| `/` | The kiosk screen | Live level card, countdown, nearest reachable centre, nearby tamans, language buttons, QR code to the resident app, and the Agora voice conversation. Hidden keys `1 2 3` force SAFE/WATCH/EVACUATE, `4` fire, `5` flood, `↑ ↓` water ±1 cm, `p` power cut, `g` greet, `r` reset |
| `/resident` | Residents, on their phone (scan the kiosk QR) | Installable app: setup once (taman, house, household, BM/EN), then live status with countdown, what to do, where to go, WhatsApp share, Call 999, emergency-bag checklist, "I'm safe" / "I need help" (help rings the contact), nearby tamans, alert history. Add `#demo` to skip setup |
| `/contact` | The village contact / JKKK chairman | Rings at EVACUATE, fire or a help request; shows the rescue list (urgent cases first) and joins the kiosk's Agora call |
| `/sensor` | A phone or laptop pointed at the bottle | Camera water-level sensor using classic vision (no AI model). Two-tap calibration, then it feeds `POST /api/level` like the Mosaico's ToF module |

## How it uses Agora
- **Agora Conversational AI Engine:** the voice agent (speech recognition → LLM → speech).
  - `session.say()` makes it speak first when the level rises.
  - `session.update()` refreshes its knowledge (level, countdown, nearest centre, neighbouring tamans, urgent cases) every time the situation changes.
- **Agora ARES speech recognition:** multilingual (`ms-MY, en-US, zh-CN, ta-IN`).
- **Agora RTC:** the live call between the kiosk and the village contact's phone.
- **Agora RTM:** live transcripts, which also feed the rescue list.

## How it uses AWS
- **Amazon Bedrock:** the agent's language model when AWS keys are configured.

## Architecture
```
 ESP-Mosaico (ToF distance, light, motion, touch pads, button, screen, LEDs, siren)
        │  POST /api/level every 2 s  ─────────────►  Backend (Next.js)
        │  ◄─────────── level, colour, text, siren     • level rules (3 readings must agree)
                                                      • rise rate + countdown
                                                      • nearest reachable centre
                                                      • rescue list
                                                             │ session.update / session.say
                                                             ▼
 Kiosk screen + speaker  ◄──── Agora RTC ────►  Agora Conversational AI agent
                                                  (ARES ASR → Bedrock LLM → TTS)
 Village contact phone   ◄──── Agora RTC (joins the same channel at EVACUATE)
```

## Honest notes
- **Place names, evacuation centres, roads and contacts are sample data.** In a real deployment, centres would come from JKM's public evacuation centre list and flood-prone roads from the local council.
- **Demo time is compressed:** pouring a bottle takes seconds, so one real second counts as one flood minute in the countdown (`KIOSK_TIME_SCALE`).
- **Push-to-talk on the Mosaico's own microphone**: press TALK (or the orange AI button), speak, and the device answers. Speech-to-text runs locally with open-source Whisper on the laptop (`faster-whisper`), the Agora agent answers, and the Mosaico speaks the reply.
- **The Mosaico speaks** every agent reply and warning from its own speaker (audio synthesised by the backend in BM, English, Mandarin and Tamil). Continuous hands-free listening (no button) needs an Agora RTC client on the ESP32-S31, which our firmware does not include yet; merging Agora's MyBot audio stack is the next step.
- **The Mosaico's camera reads the water level** (`POST /api/frame`, classic vision on the backend). A phone camera page (`/sensor`) is the fallback.

## Run it
See each folder's README. Quick start for the prototype:
```bash
cd resident-app
cp env.local.example .env.local   # add your Agora App ID and certificate
pnpm install && pnpm dev           # http://localhost:3000 (kiosk), /contact (village contact)
```
