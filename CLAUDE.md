# CRM 1122 — Especificación para Claude Code

> Guardá este archivo como `CLAUDE.md` en la carpeta del proyecto. Claude Code lo lee solo en cada sesión, así no tenés que repetir el contexto.

---

## 0. Cómo quiero que trabajes

- Sos un desarrollador full-stack senior. Yo (Vicky) soy especialista en paid media, **no soy programadora**: cada configuración externa (Meta, Google, WhatsApp, hosting) explicámela como checklist paso a paso, con dónde hacer clic, sin dar nada por sabido.
- **Antes de escribir código:** leé todo este documento y los archivos de `/material`, y devolveme UN plan con: arquitectura, modelo de datos, cuentas y credenciales que tengo que crear, costo mensual estimado por servicio y riesgos. **Hacé todas tus preguntas juntas en ese momento, en una sola tanda.** No codees hasta que apruebe el plan.
- Trabajá por fases (sección 10). Al cerrar cada fase: tests pasando, instrucciones para que yo lo pruebe con un lead de prueba, y lista de pendientes.
- Interfaz en español rioplatense. Código, tablas y variables en inglés.
- Cero secretos en el código: todo en variables de entorno, con `.env.example` documentado.
- Si algo de esta especificación es técnicamente inviable o hay una forma claramente mejor, decímelo en el plan, no a mitad de camino.

---

## 1. Contexto del negocio

1122 (GuíaMóvil) es una guía comercial de Uruguay. Vende registros/planes a comercios para que aparezcan en la guía. Un **lead = un comercio** interesado en estar en 1122.

**Usuarios del CRM**
- **Vicky** — admin. Gestiona la pauta de Meta Ads y Google Ads. Necesita ver origen, calidad y conversión por canal/campaña.
- **Jefa de Ventas** — operativa. Atiende el WhatsApp, hace el primer filtro y deriva a los vendedores. Lo usa mucho desde el celular.
- **Vendedores** — NO usan el CRM y NO pueden entrar en el flujo. Cada uno trabaja desde su propio WhatsApp.

**Flujo comercial actual**
1. Entra el contacto (por cualquiera de las vías de la sección 2).
2. La Jefa de Ventas le escribe como primer filtro: un video o post de las redes de 1122 + un ejemplo de perfil de su rubro.
3. Si no responde → no se asigna vendedor.
4. Si responde → la Jefa le manda el teléfono del vendedor que lo va a contactar.
5. El vendedor gestiona por fuera hasta la venta (o no).

Hoy todo se carga a mano en una planilla (`/material/planilla_actual.csv`). Objetivo: **que ningún lead se cargue a mano**, que cada uno quede con su origen exacto, enriquecido con datos del negocio y con un score de calidad.

---

## 2. Fuentes de leads (todas deben entrar solas)

### 2.1 WhatsApp de la Jefa de Ventas (un solo número)

**Captura:** WhatsApp Cloud API en **modo Coexistencia**: la Jefa sigue usando su app WhatsApp Business en el celular como siempre, y el CRM recibe copia de los mensajes entrantes (`messages`) y de los que ella manda desde la app (`smb_message_echoes`).
- Investigá y recomendame: onboarding directo con una app propia de Meta vs. a través de un BSP (ej. 360dialog u otro con buen soporte en Uruguay). Compará costos y complejidad.
- **El CRM solo lee. Nunca manda mensajes desde la API.**
- Documentá requisitos y riesgos (versión mínima de la app, que la app hay que abrirla cada tantos días, funciones que se desactivan, qué pasa con el historial).

**Origen dentro de WhatsApp** (registrar siempre `source` + `sub_source`):

| Vía | Cómo se identifica | Origen a registrar |
|---|---|---|
| Anuncio de Meta Click-to-WhatsApp | Objeto `referral` del primer mensaje (`source_id` = ID del anuncio, `ctwa_clid`, headline) | Meta Ads – WhatsApp → campaña / conjunto / anuncio |
| Botón a WhatsApp al final del formulario de Meta | Texto prellenado con código + cruce por teléfono con el lead del formulario | Meta Ads – Formulario + WhatsApp |
| Sitio web | Link `wa.me` con texto prellenado con código propio | Web |
| Instagram (link en bio) | Link `wa.me` con texto prellenado con código propio | Instagram orgánico |
| Búsqueda nativa / número agendado / sin código | No trae referral ni código | Directo / sin identificar |

- Diseñá los códigos de origen para que se vean naturales en el mensaje (ej. un texto distinto por canal) y no sean fáciles de borrar sin querer. Configurables desde el panel.
- Mapeo `source_id` → nombre de campaña/conjunto/anuncio: automático vía Marketing API si es viable; si no, tabla editable en Config.
- La Jefa puede corregir el origen a mano con un clic si quedó "sin identificar".

**Plan B si la Coexistencia no es viable:** formulario de carga rápida mobile-first para la Jefa (menos de 10 segundos: pegar número, elegir origen, listo) + un acceso directo en la pantalla de inicio del celular. Diseñalo igual en la Fase 1, porque sirve de respaldo.

### 2.2 Meta Lead Ads (2 campañas de formulario activas)

- Webhook `leadgen` de la Página de 1122 + Graph API para traer los campos del lead.
- Guardar: campaña, conjunto, anuncio, `form_id`, `leadgen_id` y **todas las respuestas de las preguntas filtro**.
- Al conectar: traer el histórico que Meta permita descargar.
- Alternativa si la app de Meta se complica: trigger "Facebook Lead Ads" de Zapier → webhook del CRM. Decime los pros y contras.

### 2.3 Gmail (formulario de la landing de empresas)

- Los leads llegan por mail desde el formulario nativo de la web (lo maneja un equipo de desarrollo externo; cualquier cambio tarda días).
- Leer con Gmail API (push con Pub/Sub, o polling cada 5 min si es más simple), **solo los mails que coincidan con el remitente/asunto del formulario** (ejemplos reales en `/material/mails_formulario/`). Parsear los campos.
- **Origen a distinguir:** Google Ads / Búsqueda orgánica de Google / Sitio oficial de 1122 / Otro. Hoy el mail **no trae UTMs ni gclid**, así que:
  - **Solución rápida (sin depender del equipo de dev):** un tag en Google Tag Manager (ya está instalado) que guarde `utm_*`, `gclid`, landing de entrada y referrer en una cookie desde la primera visita y, al enviarse el formulario, mande un POST al CRM con esos datos + email/teléfono. El CRM une ese evento con el mail por email/teléfono + ventana de tiempo. Dame el código del tag y los pasos para cargarlo en GTM.
  - **Solución definitiva:** redactame el pedido técnico para el equipo de desarrollo (campos ocultos con UTMs, gclid y página de origen que viajen en el mail o vayan directo al webhook del CRM).
- Si más adelante usamos formularios de clientes potenciales nativos de Google Ads, soportar su webhook.

### 2.4 Importación del histórico

- Importar `/material/planilla_actual.csv`: proponeme el mapeo de columnas antes de ejecutarlo, deduplicar y marcar esos registros como `imported`.

---

## 3. Deduplicación y unificación

- Clave principal: **teléfono normalizado E.164**. Contemplar formatos uruguayos (09X XXX XXX, 2XXX XXXX, con y sin +598) y también Argentina y Chile.
- Claves secundarias: email y nombre del negocio (coincidencia aproximada) → sugerir fusión, no fusionar solo.
- Un lead puede tener varios **touchpoints** (cada vez que entra por una vía). Origen principal = primer touchpoint; la ficha muestra todos. Entrar por más de un canal suma al score.

---

## 4. Pipeline y automatismos

**Estados:** `Nuevo` → `Filtro enviado` → `Respondió` / `No respondió` → `Asignado a vendedor` → `Venta` / `No venta` (con motivo) / `Ya es cliente` / `Descartado` (spam, particular, no es un negocio).

**Automatismos (con Coexistencia):**
- `Filtro enviado`: primer mensaje que la Jefa manda al lead desde la app.
- `Respondió`: mensaje entrante del lead posterior al filtro.
- `No respondió`: sin respuesta pasadas X horas (configurable, por defecto 72 h).
- `Asignado`: cuando un mensaje saliente de la Jefa contiene el teléfono o la tarjeta de contacto (vCard) de un vendedor de la tabla `sellers` → asignar ese vendedor automáticamente. La Jefa puede corregirlo.
- Para leads de formulario (Meta o Gmail) que todavía no escribieron por WhatsApp: estado `Nuevo` + aviso en la bandeja de la Jefa para que les escriba.

**Resultado final:** lo carga **[COMPLETAR: la Jefa de Ventas / Vicky / importación desde otro sistema]** con un clic. Vista "Asignados hace más de 15 días sin resultado" para que no queden leads colgados.

---

## 5. Enriquecimiento con IA

Al entrar un lead, en segundo plano (cola con reintentos, sin trabar la carga):

**Entrada:** nombre, nombre del negocio, teléfono, dominio del email, mensajes de WhatsApp, respuestas del formulario, localidad.

**Búsqueda:** Google Places API (Text Search) + API de Claude con búsqueda web.

**Salida (JSON validado con schema):**
- nombre comercial, rubro (de una **lista cerrada** de rubros: `/material/rubros.csv`; si no existe, proponeme una), subrubro
- departamento / localidad / dirección
- web, Instagram, Facebook, link de Google Maps
- rating y cantidad de reseñas en Google
- señales de actividad (publica seguido, tiene horario cargado, etc.)
- **¿ya figura en 1122?** (buscar en el sitio de 1122)
- nivel de confianza 0–1 por campo + **URLs de las fuentes**

**Reglas:**
- Nunca inventar. Si la confianza es menor a 0,6 → marcar "a verificar" y no usar ese dato en el score.
- Mostrar las fuentes en la ficha para verificar con un clic.
- Mandar a la IA solo los datos necesarios.
- Tope mensual de gasto en IA configurable; registrar el costo por lead.

**Análisis de la conversación de WhatsApp** (etiquetas automáticas, con la frase que lo justifica):
`pide precio` · `cree que es gratis` · `no entiende qué es 1122` · `es un particular, no un negocio` · `quiere buscar un servicio, no publicarse` · `ya es cliente` · `interesado claro`.
> Esto es clave: hoy sospecho que muchos leads creen que es gratis o no entienden qué es 1122. Quiero medirlo por anuncio y por canal.

---

## 6. Score de calidad (0–100) + etiqueta A / B / C

Pesos **editables desde Config**. Propuesta inicial:

| Bloque | Señal | Puntos |
|---|---|---|
| Intención (40) | Respondió al primer filtro | +25 |
| | Respondió en menos de 24 h | +5 |
| | Respuestas filtro del formulario favorables / pidió precio | +10 |
| Negocio verificable (30) | La IA encontró el negocio con confianza ≥ 0,6 | +15 |
| | Tiene web o ficha propia de Google | +5 |
| | Señales de actividad reciente | +5 |
| | Rubro prioritario (lista editable) | +5 |
| Calidad de datos (15) | Teléfono válido | +5 |
| | Email de dominio propio (no gmail/hotmail) | +5 |
| | Nombre de negocio real (no solo nombre de persona) | +5 |
| Origen (15) | Peso según la conversión histórica del canal (se recalcula) | 0–15 |
| Ajustes | Entró por 2 canales o más | +5 |
| | `cree que es gratis` / `no entiende qué es 1122` | −10 |
| | `es un particular` / spam | score = 0 → Descartado sugerido |
| | `ya es cliente` | no penaliza; aviso aparte |

- **A** ≥ 70 · **B** 40–69 · **C** < 40.
- Cada score lleva el desglose y una frase de la IA que lo explique ("Ferretería real en Canelones, 4,5★, respondió en 2 h, pidió precio").
- **Recalibración:** cuando haya 50 resultados (venta / no venta) o más, mostrame qué señales se relacionan de verdad con la venta y sugerime pesos nuevos. **No cambiarlos solo.**

---

## 7. Pantallas

1. **Bandeja** — lista con filtros por origen, campaña, estado, score, vendedor, rubro, departamento y fecha; buscador; versión mobile cómoda para la Jefa.
2. **Ficha del lead** — datos, enriquecimiento con fuentes, línea de tiempo de touchpoints y mensajes, score con desglose, botones de estado grandes.
3. **Tablero** (para Vicky y para reportar al dueño, lenguaje simple):
   - por origen y por campaña/anuncio: leads, % respondió, % asignado, ventas, tasa de conversión, tiempo hasta la primera respuesta
   - % de cada etiqueta de intención por anuncio y por canal
   - distribución A/B/C por canal
   - *(Fase 5)* gasto traído de Meta Marketing API y Google Ads API → costo por lead, **costo por lead que respondió** y **costo por venta**
4. **Config** — vendedores (nombre + teléfono), pesos del score, rubros prioritarios, códigos de origen de `wa.me`, mapeo de anuncios, usuarios y roles.
5. **Exportar** — CSV y una vista de solo lectura para compartir.

---

## 8. Devolver la calidad a las plataformas (Fase 6)

- **Meta Conversions API (CRM / leads de conversión):** mandar eventos de etapa (`Lead calificado` = respondió; `Venta`) usando `leadgen_id` para los formularios y `ctwa_clid` para WhatsApp, para que Meta optimice hacia leads que compran y no hacia leads que llenan formularios.
- **Google Ads:** importación de conversiones offline con `gclid` (calificado / venta).
- Explicame qué tengo que configurar en cada Administrador de anuncios.

---

## 9. Stack y requisitos técnicos

- Base recomendada (podés proponer otra si la justificás): **Next.js + Supabase** (Postgres, Auth, funciones, cron) + un hosting que **permita uso comercial**.
- Objetivo de infraestructura: **menos de USD 30/mes**, sin contar IA ni BSP de WhatsApp (estimá esos aparte).
- Auth: email + magic link. Roles `admin` y `ventas`.
- Webhooks: verificar firmas (`X-Hub-Signature-256` de Meta), idempotencia (el mismo evento dos veces no duplica nada), guardar el evento crudo para poder reprocesarlo.
- Zona horaria `America/Montevideo`.
- Alerta por mail a Vicky si alguna fuente pasa 24 h sin recibir eventos (para enterarme si se cortó una integración).
- Datos personales: tener en cuenta la Ley 18.331 de Uruguay (acceso restringido, poder borrar un lead completo, logs de acceso). Señalame lo que tenga que consultar con un abogado.

---

## 10. Fases

1. **Base:** modelo de datos, auth, importación de la planilla, bandeja, ficha, carga rápida manual (plan B).
2. **Formularios:** Meta Lead Ads + Gmail + tag de GTM + pedido técnico para el equipo de dev.
3. **WhatsApp:** Coexistencia, origen por referral/código, automatismos de estado y asignación automática de vendedor.
4. **IA:** enriquecimiento, análisis de conversación y score.
5. **Tablero:** métricas por canal/campaña + gasto de Meta y Google Ads.
6. **Retroalimentación:** Conversions API de Meta + conversiones offline de Google Ads.

---

## 11. Material adjunto (`/material`)

- `planilla_actual.csv` — export de la planilla actual de leads
- `mails_formulario/` — 2 o 3 mails reales del formulario de la landing (.eml o captura)
- `lead_meta_ejemplo.csv` — un export de leads de cada formulario de Meta
- `vendedores.csv` — nombre y teléfono de cada vendedor
- `rubros.csv` — rubros de 1122 (si existe)
- `textos_wame.txt` — links / textos prellenados de WhatsApp actuales (si hay)

---

## 12. Criterio de "terminado"

- Un lead de prueba por **cada vía** (CTWA, formulario Meta, formulario + WhatsApp, web, Instagram, directo, Gmail con Google Ads, Gmail orgánico) aparece en la bandeja en menos de 5 minutos, con el origen correcto y sin intervención manual.
- Un mismo comercio que entra por dos vías queda como un solo lead con dos touchpoints.
- La Jefa de Ventas puede operar todo desde el celular sin capacitación de más de 10 minutos.
- README con: cómo funciona, cómo renovar tokens, qué hacer si se corta una integración y costos mensuales reales.

---

## 13. Decisiones tomadas (prevalecen sobre lo anterior)

Acordadas con Vicky el 29/11/2026. Si algo de las secciones 0–12 contradice esto, vale esto.

**Alcance: opción B (CRM propio mínimo).** Se construye primero:
1. **Fase 1 — Base:** modelo de datos, auth con magic link, importación de la planilla, bandeja, ficha, carga rápida manual. ✅ hecha (ver README).
2. **Fase 2 — Formularios de Meta:** webhook `leadgen` + histórico de 90 días.
3. **Fase 3 — WhatsApp:** captura de contactos y origen (referral de CTWA / códigos `wa.me`) vía YCloud en Coexistencia.

Quedan **para después** (no se construyen hasta que Vicky lo pida): Gmail + tag de GTM, IA/enriquecimiento, score A/B/C, etiquetas de intención, tablero con gasto, Conversions API y conversiones offline. Los estados y el vendedor los marca la Jefa con un botón; los automatismos por mensajes salientes llegan con la Fase 3 si YCloud entrega los `smb_message_echoes`.

**Infraestructura en costo cero:**
- Supabase plan gratis (región São Paulo). Backup semanal a Google Drive con Apps Script (`ops/apps-script.gs`) y alerta por mail si el proyecto no responde.
- Panel = SPA estática React + Vite servida por Cloudflare Workers (plan gratis; los assets no cuentan para el límite de 3 MB). No se usa Next.js: no entra en el plan gratis de Workers.
- Webhooks y procesos en Supabase Edge Functions.
- Sin dominio: URL `*.workers.dev` (o un subdominio de 1122 más adelante).
- Mails (magic link y alertas) por el SMTP de Gmail de `digital@1122.com.uy`, no Resend.
- IA: apagada por ahora (Vicky eligió la opción gratuita). Cuando se active: tope de USD 10/mes e interruptor en Config.

**WhatsApp:** YCloud plan gratis con Coexistencia, sujeto a una prueba con el número de prueba +598 91 208 962 (entrantes, ecos de salientes, referral de CTWA, historial). Si falla, conexión directa con Meta (Tech Provider). El portfolio de Meta (Calitir Sociedad Anónima) ya está verificado desde el 22/07/2020.

**Cuenta de Google de operación:** `digital@1122.com.uy` (backup, alertas, SMTP).

**Material pendiente:** `/material` todavía no fue subido. El importador funciona con cualquier CSV y propone el mapeo de columnas en pantalla para que Vicky lo apruebe antes de importar.
