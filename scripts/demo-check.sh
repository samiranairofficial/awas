#!/usr/bin/env bash
# Checks a Mac is ready to run the AWAS demo backend (resident-app). Run from the repo root.
ok() { printf "  \033[32m✓\033[0m %s\n" "$1"; }
no() { printf "  \033[31m✗\033[0m %s\n" "$1"; }
echo "AWAS demo laptop check"
command -v node >/dev/null && ok "node $(node -v)" || no "node missing: install Node 22+"
command -v pnpm >/dev/null && ok "pnpm $(pnpm -v)" || no "pnpm missing: npm i -g pnpm"
command -v python3 >/dev/null && ok "python3 $(python3 --version | cut -d' ' -f2)" || no "python3 missing"
python3 -c "import faster_whisper" 2>/dev/null && ok "faster-whisper installed (local speech-to-text)" || no "faster-whisper missing: python3 -m pip install faster-whisper"
command -v cloudflared >/dev/null && ok "cloudflared (public link for the resident QR)" || no "cloudflared missing: brew install cloudflared"
for v in Amira Samantha Tingting Vani; do say -v "$v" "" 2>/dev/null && ok "voice $v" || no "voice $v missing: System Settings > Accessibility > Spoken Content > System Voice > Manage Voices"; done
[ -f resident-app/.env.local ] && ok "resident-app/.env.local present" || no "resident-app/.env.local missing: copy it from Samira's laptop (AirDrop), never commit it"
ip=$(ipconfig getifaddr en0 2>/dev/null); [ -n "$ip" ] && ok "Wi-Fi IP $ip (must be on Samira's iPhone hotspot for the Mosaico)" || no "no Wi-Fi IP: join Samira's iPhone hotspot"
echo "Then: cd resident-app && pnpm install && pnpm dev   (port 3000)"
