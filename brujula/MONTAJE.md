# Brújula al 2027 — montaje v8 (vertical 1080×1920, 30 fps, 61.7 s)

| # | Tiempo | Contenido | Fuente |
|---|--------|-----------|--------|
| 1 | 0.00–7.80 | "Emprender muchas veces significa hacer de todo…" | IMG_2130 (desde 1.3 s) + píldoras Vender / Comunicar / Administrar / Resolver problemas |
| 2 | 7.80–13.55 | "Y muchas veces no tenés que trabajar más horas… parar…" | IMG_2138 (desde 1.1 s) |
| 4 | 13.55–18.25 | VO "Por eso decidimos hacer algo especial para el próximo año." | Animado + `vo-especial` |
| 5 | 18.25–27.15 | VO "Creamos Brújula al 2027. Vamos a otorgar dos becas…" | Animado + `vo-creamos`, `vo-becas` (sin "porque sabemos que emprender no es fácil") |
| 6 | 27.15–36.15 | VO "Dos espacios… claridad, dirección y un plan para avanzar." | Animado + `vo-espacios` |
| 7 | 36.15–44.05 | VO "¿Tenés un emprendimiento?… Queremos conocerte." | Animado + `vo-tenes`, `vo-sentis`, `vo-conocerte` |
| 8 | 44.05–50.65 | "Las postulaciones están abiertas hasta el 14 de diciembre…" | IMG_2148 (desde 0.6 s) + tarjeta de fecha |
| 9 | 50.65–53.85 | "¡Queremos ayudarte a empezar el 2027 con dirección!" (sin VO grabada) | Animado |
| 3 | 53.85–56.21 | Nati: "Cambiá de perspectiva" | IMG_2142 4.64–7.00 s, toma original con su zoom de cámara, reencuadrada para sacar el pie de abajo (`assets/cutout/cambia-plate.mp4`). Anillo de texto alrededor de Nati: "cambiá" (arco lima) nace grande sobre su cabeza y se achica con el zoom siguiéndola; "de perspectiva" (arco rosa) cierra el anillo debajo; el anillo gira y a la salida la toma se vuelve tarjeta, se inclina y se da vuelta |
| 10 | 56.21–61.71 | Placa final | Animado |

## Audio — `tools/audio_match.py`
Todas las voces (4 clips en cámara + locución) pasan por la misma cadena: limpieza (rumble, ruido, sala; más fuerte en la toma cenital), EQ de igualación al timbre promedio de todas, presencia "de micrófono", compresión y −16 LUFS por tramo. Resultado en `assets/voice/`. Los videos van muteados.

## Color — `tools/grade/*.json` (aplicado con `hyperframes media-treatment`)
Igualación por clip (exposición, negros, temperatura medidos en el tramo usado) + look común: sombras con tinte teal de marca, altas luces crema, curva suave tipo película, verdes apenas hacia el verde de marca. La placa y el recorte de la toma cenital llevan el mismo grade.

## Tipografías
DM Sans (texto y subtítulos), DM Serif Display (títulos y resaltados), Anybody Black Expanded (reemplazo de Extenda 100 Yotta) solo en las píldoras.

## Pendiente
Música. Fecha corregida: postulaciones hasta el 14/12 en todas las placas.
