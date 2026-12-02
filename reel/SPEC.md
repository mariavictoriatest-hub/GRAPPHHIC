GOAL:    que quien mire se pregunte cuántas de sus consultas terminan en clientes, y retenga que
         el problema suele estar en la conexión marketing ↔ ventas, no en los anuncios.
OUTPUT:  HyperFrames, 1080 x 1920 (Reels 9:16), 30 fps
TIME:    65.0 s x 30 = 1950 frames. Voz en off = reloj (vo1 hook 0-4.3 s, vo2 desde 3.7 s).
LOOK:    papel recortado (cutout collage). Fondos de papel plano: cian #00C4CC, verde #9AFD7F,
         rosa papel #FDD3CB, verde azulado #016C7A. Tinta #016C7A, crema de sticker #FBF6EA.
         Acento: rosa #F7B9CF solo en la palabra clave de cada escena.
         Recortes semitono (halftone) con borde crema de 10-14 px y sombra de papel
         drop-shadow(5px 9px 7px rgba(0,40,40,.28)).
         Tipografía: Archivo Black, minúsculas, -1% tracking; subtítulos 58 px en tiras de papel crema.
         Textura de tela de la placa (fabric.png) sobre TODO el video, blend overlay, opacidad 0.9.
OBJECTS: placa original; libros, mano con bombilla, caballo de ajedrez, mano escribiendo, cronómetro,
         apretón de manos, clip, mano con papel, choque de manos, estallido rosa, cinta (recortes de
         las referencias); tabla de optotipos, ojo de papel, burbujas de chat, checklist (dibujados
         en papel con semitono porque no hay fuente).
MOTION:  stop-motion a 12 fps (tiempo cuantizado floor(t*12)/12) para todo lo recortado;
         "boil" de ±1.5 px / ±0.7° cada 2 pasos. Entradas expo.out / back.out(1.6) 0.4-0.6 s,
         salidas power2.in 40% más cortas. Sin fades genéricos.
SHOTS:   0.0-4.4 placa (gancho, parpadeo de la lámpara) → rasgado vertical 4.4-5.25
         4.3-10.8 clínica: tabla de optotipos + ojo que parpadea → hoja levantada (peel)
         9.8-16.3 leads: burbujas llueven, "ninguno" → caen, estallido "0 consultas" → rasgado horizontal
         15.4-20.85 análisis: caballo salta en L, signos "?" → hoja se desliza
         20.1-30.9 sin sistema: mano con hoja en blanco, respuestas, sello "sin registro", cronómetro → hoja arrugada lanzada
         30.0-42.7 sistema: checklist + clip + libros + mano escribe + bombilla + ticks → rasgado diagonal
         41.8-53.95 conexión: "anuncios"/"campaña" tachados, apretón de manos, marketing ↔ ventas → doblez de página
         53.1-65.0 final: lámpara y haz (casa), consultas → clientes, choque de manos, cierre con texto bicolor
BANNED:  fondo oscuro vacío, glow, partículas, degradados, todo entrando con fade+slide-up,
         títulos que se mueven después de aterrizar, logo en una esquina, tres tarjetas en fila.
QA:      2.0 placa nítida; 4.8 rasgado con borde crema; 13.8 estallido "0"; 18.0 caballo;
         25.6 sello; 40.5 ticks; 49.0 apretón; 63.5 cierre bicolor.
