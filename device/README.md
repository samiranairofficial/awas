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
