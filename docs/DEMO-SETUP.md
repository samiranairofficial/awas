# AWAS demo setup on a laptop (Ash's or Samira's)

The demo backend is `resident-app/` on port 3000. The Mosaico finds it by itself on the hotspot. `web/` is the authority dashboard and is not needed for the device demo yet (it still lacks `/api/frame`, `/api/speech`, `/api/listen`).

## One-time (10 minutes)
1. `git clone https://github.com/samiranairofficial/awas && cd awas && ./scripts/demo-check.sh` and fix anything marked ✗.
2. `resident-app/.env.local`: get it from Samira privately (AirDrop). It holds the Agora App ID and certificate and `NEXT_STT_PROVIDER=local`. Never commit it.
3. Voices (for the Mosaico's own speech): System Settings → Accessibility → Spoken Content → System Voice → Manage Voices → download **Amira** (Malay), **Tingting** (Chinese), **Vani** (Tamil). Samantha (English) is built in. Missing voices fall back to the default English voice.
4. `python3 -m pip install faster-whisper` (open-source Whisper for push-to-talk). The first TALK downloads the model (~500 MB), so press TALK once before the demo.
5. `brew install cloudflared` for the public link the QR code points to.

## Every time you start the demo
1. Laptop on **Samira's iPhone hotspot** (Maximize Compatibility on). The Mosaico joins that hotspot and scans for port 3000.
2. `cd resident-app && pnpm install && pnpm dev` → http://localhost:3000
3. Public link for phones: `cloudflared tunnel --url http://localhost:3000` → copy the `https://….trycloudflare.com` address into `resident-app/.env.local` as `NEXT_PUBLIC_RESIDENT_URL=https://….trycloudflare.com/resident`, then restart `pnpm dev`. The kiosk page now shows the QR code. The link changes every time cloudflared restarts.
4. Power the Mosaico (POWER 3 s). Top line should read `iPhone ONLINE | CAM OK | sensors OK`.
5. Kiosk page: **Start conversation** (this is the agent; TALK on the device needs it running). Phone volume low; the Mosaico speaks the replies.
6. Camera calibration: http://localhost:3000/frame → bottle at the bottom mark → **1. Bottom mark**; fill to top mark → **3. Top mark**; fill to the middle mark → **2. Amber mark**. Pour out.
7. Open http://localhost:3000/contact on a second phone (village contact), **Tap to turn on alerts**.

## Showing the real water level on Ash's dashboard (two laptops)
The Mosaico talks to one backend (`resident-app` on port 3000, the demo laptop). That backend **forwards every reading and level** to Ash's web so her dashboard map shows the real device:
1. Ash's laptop on the same hotspot, running `cd web && pnpm dev -p 3001` (or 3000 if it is a different laptop).
2. On the demo laptop, in `resident-app/.env.local`: `FORWARD_LEVEL_URL=http://<ash-laptop-ip>:3001/api/level?device=kiosk-1` (her IP: `ipconfig getifaddr en0` on her Mac). Restart `pnpm dev`.
3. Her dashboard then shows kiosk-1's level and water height live; her `/api/device-feed` can point at `http://<demo-laptop-ip>:3000/api/frame` for the camera picture (`DEVICE_FEED_URL` in `web/.env.local`).

## Demo keys (kiosk page, if a sensor misbehaves)
`1` SAFE · `2` WATCH · `3` EVACUATE · `4` fire · `5` flood · `p` power cut · `g` greet · `r` reset

## If something fails
- Device `OFFLINE`: laptop not on the hotspot, or port 3000 not running.
- No voice from the device: check `say -v Amira "ujian"` works; check the kiosk page conversation is running.
- TALK does nothing: run `python3 resident-app/scripts/stt.py` on any wav once to download the model; check `[listen]` lines in the `pnpm dev` output.
- Live demo failure: play the recorded video and narrate.
