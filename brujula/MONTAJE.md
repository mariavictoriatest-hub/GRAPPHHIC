# Brújula al 2027 — montaje v1 (vertical 1080×1920, 30 fps, 56.6 s)

| # | Tiempo | Guión | Fuente |
|---|--------|-------|--------|
| 1 | 0.0–7.8 | "Emprender muchas veces significa hacer de todo…" | IMG_2130 (desde 1.3 s) + chips animados Vender / Comunicar / Administrar / Resolver problemas |
| – | 7.5–8.1 | PAUSA / TRANSICIÓN | Wipe brújula |
| 2 | 7.8–13.5 | "Y muchas veces no tenés que trabajar más horas… parar…" | IMG_2138 (desde 1.1 s), punch-in en "parar" |
| 3 | 13.5–17.3 | "…mirar tu negocio desde otra perspectiva" | IMG_2142 cenital (toma 1: 1.5–3.1 s, toma 2: 4.5–6.7 s), sin audio, texto animado |
| 4 | 17.3–21.9 | VOZ EN OFF: "Por eso decidimos hacer algo especial…" | Animado (s4) |
| 5 | 21.9–28.1 | VOZ EN OFF: "Creamos Brújula al 2027… dos becas… sin costo" | Animado (s5) |
| 6 | 28.1–34.3 | VOZ EN OFF: "Dos espacios… claridad, dirección y un plan" | Animado (s6) |
| 7 | 34.3–41.3 | VOZ EN OFF: "Si tenés un emprendimiento… queremos conocerte" | Animado (s7) |
| 8 | 41.3–47.9 | "Las postulaciones están abiertas hasta el 14 de diciembre…" | IMG_2148 (desde 0.6 s) + tarjeta de fecha |
| 9 | 47.9–51.1 | VOZ EN OFF: "¡Queremos ayudarte a empezar el 2027 con dirección!" | Animado (s9) |
| 10 | 51.1–56.6 | Texto final | Animado (s10) |

- Las escenas animadas están cronometradas a un ritmo estimado de voz en off (~2.8 palabras/s). Cuando llegue la locución, se re-cronometran en `tools/build_scenes.py`.
- Subtítulos: `tools/build_captions.py` (tiempos por palabra de la transcripción, corregidos a mano).
- Tipografía de títulos: **Anybody Black Expanded** como reemplazo provisorio de *Extenda 100 Yotta* (licencia comercial). Para usar la original, poner el .woff2 en `assets/fonts/` y cambiar el `src` del `@font-face "Brand Display"`.
- Voz en cámara procesada "con micrófono" con `tools/voice_mic.sh` (limpieza de ruido, EQ, compresión, −16 LUFS): `assets/voice/*-mic.wav`; los videos van muteados.
- Tipografías: DM Sans (texto), DM Serif Display (títulos y resaltados), Anybody Black Expanded solo en las píldoras.
- Pendiente: voz en off, música, fecha a confirmar (en cámara dice 14/12, texto final 13/12).
