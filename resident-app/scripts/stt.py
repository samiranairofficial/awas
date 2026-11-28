#!/usr/bin/env python3
"""Local speech-to-text with open-source Whisper (faster-whisper).
Usage: python3 scripts/stt.py clip.wav  -> prints JSON {"text": ..., "language": ...}
Model: STT_MODEL env (default "small"); first run downloads it."""
import json, os, sys
from faster_whisper import WhisperModel

path = sys.argv[1]
model_name = os.environ.get("STT_MODEL", "small")
device = os.environ.get("STT_DEVICE", "cpu")
model = WhisperModel(model_name, device=device, compute_type="int8")
# Vocabulary hint: place names and flood words the small model would otherwise mangle.
hint = os.environ.get("STT_HINT", "Taman Mutiara, Taman Seri Aman, Taman Sungai Jernih, Taman Bukit Permai, banjir, pindah, pusat pemindahan, air naik, kebakaran, selamat, bahaya, tolong, flood, evacuate, evacuation centre")
segments, info = model.transcribe(path, beam_size=2, vad_filter=True, initial_prompt=hint)
text = " ".join(s.text.strip() for s in segments).strip()
print(json.dumps({"text": text, "language": info.language, "prob": round(info.language_probability, 2)}))
