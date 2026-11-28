# AWAS device (ESP-Mosaico)

Firmware for the ESP-Mosaico (ESP32-S31) with a ToF distance module and the Interaction module.

## What it does
Every 2 seconds it sends one reading to the backend:
```
POST /api/level
{ "distance_mm": 152, "light": 40, "pir": false, "touch": -1, "button": false }
```
It then shows the reply's `screen.color`, `screen.title` and `screen.line` on the 480×480 display, sets the LEDs, and sounds the siren when `siren` is true. With no reply, it keeps the last level and sounds the siren at EVACUATE.

| Part | Job |
|---|---|
| ToF distance module | Water level |
| Light sensor | Power-cut detection |
| Motion sensor (PIR) | Greets residents who walk up |
| Touch pads 0–3 | Language: BM, 中文, தமிழ், EN |
| AI button | Help: rings the village contact |
| Screen, LEDs | Level colour, next step, countdown |
| Speaker | Offline siren |

## Build and flash
Uses the pinned ESP-IDF 6.2 + Mosaico BSP installed by `mosaico-BotStation` (cloned next to this repo, then `python3 scripts/bootstrap.py --install-idf`).

```sh
cd device/firmware
cp main/awas_config.example.h main/awas_config.h   # Wi-Fi networks + backend URLs
./idf.sh --preview set-target esp32s31
./idf.sh build
# Put the Mosaico in download mode: hold BOOT, tap POWER, keep BOOT 2 s, release (screen stays black)
./idf.sh -p /dev/cu.usbmodemXXXX flash
# Then press POWER for 3 s to boot. This firmware replaces the stock one; mosaico.ai/en/firmware restores it.
```

## Networking
- Networks are tried in order; 5 failed joins or 20 s of an unreachable backend moves to the next one.
- **Backend auto-discovery:** if the configured laptop IP does not answer, the device probes its own subnet (`x.x.x.1-30`) for a server on port 3000 and locks onto it. Hotspots hand out new IPs often, so this avoids reflashing.
- Top line of the screen shows: network name, `NO WIFI` / `OFFLINE` / `ONLINE`, `ToF OK` / `no ToF`, `sensors OK` (Interaction board), `ON BATTERY` (power cut).

## Known limits
- 2.4 GHz Wi-Fi only. iPhone hotspots need "Maximize Compatibility" on.
- Office guest Wi-Fi with a browser login page will not work; use a hotspot.
- Right slot shares pins with the audio codec: check the siren after plugging a module there.
