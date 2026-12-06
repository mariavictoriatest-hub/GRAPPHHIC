# Brújula al 2027 — montaje v3 (vertical 1080×1920, 30 fps, 55.16 s)

| # | Tiempo | Guión | Fuente |
|---|--------|-------|--------|
| 1 | 0.0–7.8 | "Emprender muchas veces significa hacer de todo…" | IMG_2130 (desde 1.3 s) + chips animados Vender / Comunicar / Administrar / Resolver problemas |
| – | 7.5–8.1 | PAUSA / TRANSICIÓN | Wipe brújula |
| 2 | 7.8–13.5 | "Y muchas veces no tenés que trabajar más horas… parar…" | IMG_2138 (desde 1.1 s), punch-in en "parar" |
| 3 | 13.5–15.86 | "Cambiá de perspectiva" (Nati, con su audio) | IMG_2142 4.98–7.34 s; Nati recortada (`assets/cutout/nati-cambia.webm`): "cambiá" pasa detrás de su cabeza, "de perspectiva" sobre su cuerpo; salida: el texto se da vuelta |
| 4 | 15.86–20.46 | VOZ EN OFF: "Por eso decidimos hacer algo especial…" | Animado (s4) |
| 5 | 20.46–26.66 | VOZ EN OFF: "Creamos Brújula al 2027… dos becas… sin costo" | Animado (s5) |
| 6 | 26.66–32.86 | VOZ EN OFF: "Dos espacios… claridad, dirección y un plan" | Animado (s6) |
| 7 | 32.86–39.86 | VOZ EN OFF: "Si tenés un emprendimiento… queremos conocerte" | Animado (s7) |
| 8 | 39.86–46.46 | "Las postulaciones están abiertas hasta el 14 de diciembre…" | IMG_2148 (desde 0.6 s) + tarjeta de fecha |
| 9 | 46.46–49.66 | VOZ EN OFF: "¡Queremos ayudarte a empezar el 2027 con dirección!" | Animado (s9) |
| 10 | 49.66–55.16 | Texto final | Animado (s10) |

- Las escenas animadas están cronometradas a un ritmo estimado de voz en off (~2.8 palabras/s). Cuando llegue la locución, se re-cronometran en `tools/build_scenes.py`.
- Subtítulos: `tools/build_captions.py` (tiempos por palabra de la transcripción, corregidos a mano).
- Tipografía de títulos: **Anybody Black Expanded** como reemplazo provisorio de *Extenda 100 Yotta* (licencia comercial). Para usar la original, poner el .woff2 en `assets/fonts/` y cambiar el `src` del `@font-face "Brand Display"`.
- Voz en cámara procesada "con micrófono" con `tools/voice_mic.sh` (limpieza de ruido, EQ, compresión, −16 LUFS): `assets/voice/*-mic.wav`; los videos van muteados.
- Tipografías: DM Sans (texto), DM Serif Display (títulos y resaltados), Anybody Black Expanded solo en las píldoras.
- Pendiente: voz en off, música, fecha a confirmar (en cámara dice 14/12, texto final 13/12).
