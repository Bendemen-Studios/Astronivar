"""Local speech-to-text worker. Input is validated mono WAV on stdin."""
import io
import json
import os
import sys
from faster_whisper import WhisperModel

if len(sys.argv) != 3 or sys.argv[2] not in ("nl", "en"):
    raise SystemExit(2)
model_path, language = sys.argv[1:]
if not os.path.isdir(model_path):
    raise SystemExit("A local Whisper model directory is required")
audio = sys.stdin.buffer.read(960045)
if len(audio) > 960044:
    raise SystemExit("Audio too large")
model = WhisperModel(model_path, device="cpu", compute_type="int8", local_files_only=True)
segments, _ = model.transcribe(io.BytesIO(audio), language=language, vad_filter=True)
print(json.dumps({"text": " ".join(s.text.strip() for s in segments)[:1000]}, ensure_ascii=False))
