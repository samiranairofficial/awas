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
| [`resident-app/`](resident-app/) | Resident and village-contact app on the Agora Next.js quickstart, with the working flood logic and voice agent | Prototype |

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
- **Voice runs on the kiosk screen beside the device,** because there is no Agora library for the ESP32-S31 chip yet.

## Run it
See each folder's README. Quick start for the prototype:
```bash
cd resident-app
cp env.local.example .env.local   # add your Agora App ID and certificate
pnpm install && pnpm dev           # http://localhost:3000 (kiosk), /contact (village contact)
```
