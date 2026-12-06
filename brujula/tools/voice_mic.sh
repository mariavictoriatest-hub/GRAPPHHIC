#!/usr/bin/env bash
# Procesa la voz de los clips para que suene "con micrófono":
# limpia rumble y ruido de sala, quita la caja (250-350 Hz), suma cuerpo y presencia,
# reduce sibilancia, comprime y normaliza a -16 LUFS (estándar para Reels).
set -euo pipefail
cd "$(dirname "$0")/.."
FX="highpass=f=85,lowpass=f=14000,\
afftdn=nr=14:nf=-42:tn=1,\
agate=threshold=0.012:ratio=2.5:range=0.35:attack=8:release=180,\
equalizer=f=320:t=q:w=1.1:g=-3.5,\
equalizer=f=140:t=q:w=0.9:g=2,\
equalizer=f=3800:t=q:w=1.2:g=3,\
highshelf=f=9000:g=1.5,\
deesser=i=0.35,\
acompressor=threshold=-22dB:ratio=3.5:attack=6:release=90:makeup=4,\
loudnorm=I=-16:TP=-1.5:LRA=7"
for n in IMG_2130 IMG_2138 IMG_2142 IMG_2148; do
  ffmpeg -v error -y -i "assets/raw/$n.mp4" -vn -ac 1 -ar 48000 -af "$FX" "assets/voice/$n-mic.wav"
  echo "$n listo"
done
# Segunda pasada: ganancia exacta a -16 LUFS con limitador de picos.
for n in IMG_2130 IMG_2138 IMG_2142 IMG_2148; do
  f="assets/voice/$n-mic.wav"
  I=$(ffmpeg -v info -i "$f" -af ebur128 -f null - 2>&1 | grep -E "^\s+I:" | tail -1 | awk '{print $2}')
  G=$(python3 -c "print(round(-16 - ($I), 2))")
  ffmpeg -v error -y -i "$f" -af "volume=${G}dB,alimiter=limit=0.84:attack=3:release=50:level=disabled" "$f.tmp.wav" && mv "$f.tmp.wav" "$f"
  echo "$n: $I LUFS -> +$G dB"
done
