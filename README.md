# CRM 1122

CRM de leads de 1122 (GuíaMóvil). Cada comercio interesado queda como **un solo lead**, con su origen exacto y todos sus ingresos (touchpoints), sin cargar nada dos veces.

**Estado:** Fase 1 terminada (base, bandeja, ficha, carga rápida, importación de la planilla). Siguen la Fase 2 (formularios de Meta) y la Fase 3 (WhatsApp). La especificación y las decisiones están en [`CLAUDE.md`](CLAUDE.md).

---

## Cómo funciona

```
Celular / compu ──► Panel (React, estático) en Cloudflare Workers ── gratis
                         │  login con link por mail (sin contraseña)
                         ▼
                    Supabase (Postgres + Auth + Edge Functions) ── gratis
                         ▲
Google Apps Script (digital@1122.com.uy): backup semanal a Drive + alerta si se cae
```

- **Todo lead entra por un solo lugar** (`ingest_touchpoint` en la base): la carga rápida, la importación y, en las próximas fases, los webhooks de Meta y WhatsApp.
- **Deduplicación:** por teléfono normalizado (+598, +54, +56; cualquier formato: `099 123 456`, `+598 99 123 456`, `2901 2345`, `+54 11 15…`). Si el mismo teléfono vuelve a entrar, se suma un ingreso al lead existente. El origen principal es siempre el **primer** ingreso.
- **Mismo mail o nombre de negocio parecido:** el sistema sugiere unificar, nunca unifica solo.
- **Estados:** Nuevo → Filtro enviado → Respondió / No respondió → Asignado a vendedor → Venta / No venta (con motivo) / Ya es cliente / Descartado (con motivo). Elegir un vendedor pasa el lead a “Asignado”.
- **Roles:** `admin` (Vicky: todo, incluido importar, exportar, borrar y Config) y `ventas` (Jefa: bandeja, fichas y carga).
- **Ley 18.331:** solo entran usuarios invitados; queda registro de quién abre cada ficha, quién cambia qué y quién exporta; un admin puede borrar un lead completo.

### Pantallas

| Pantalla | Qué tiene |
|---|---|
| **Bandeja** | Vistas rápidas (Abiertos, Para escribir, Asignados +15 días sin resultado, Cerrados, Todos), buscador por teléfono/nombre/negocio/mail, filtros por estado, origen, vendedor, departamento y fechas. En el celular, tarjetas; en la compu, tabla. Exportar CSV (admin). |
| **Ficha** | Botones grandes de estado, vendedor, datos editables, botones de WhatsApp y llamar, historial de ingresos y cambios, corrección de origen “sin identificar” con un clic, sugerencias de unificación, borrado completo (admin). |
| **Cargar** | Carga rápida en menos de 10 segundos: pegar el número, elegir el origen, guardar. Recuerda el último origen usado. Se puede instalar en la pantalla de inicio del celular; en Android también recibe números “compartidos” desde otras apps. |
| **Importar** | Sube un CSV, propone qué es cada columna y cómo traducir orígenes, estados y vendedores; muestra un resumen antes de guardar. Reimportar el mismo archivo no duplica nada. |
| **Config** | Vendedores (nombre y teléfono), orígenes, usuarios (invitar, rol, activar/desactivar), ajustes. |

---

## Puesta en marcha (una sola vez)

> Si preferís que lo haga yo (Claude) en vez de hacer los clics: creá la cuenta de Supabase (paso A1) y pedime que te muestre el formulario seguro para cargar un *token de acceso*. Con eso creo el proyecto y corro la base sin que me pases ninguna clave por el chat.

### A. Supabase (base de datos y login)

1. Entrá a **supabase.com** → *Start your project* → registrate con `digital@1122.com.uy`.
2. *New project* → nombre `crm-1122` → **Region: South America (São Paulo)** → generá una contraseña y guardala en un lugar seguro → *Create new project*. Esperá 1–2 minutos.
3. Menú izquierdo → **SQL Editor** → *New query* → pegá todo el contenido de [`supabase/migrations/20261129000000_init.sql`](supabase/migrations/20261129000000_init.sql) → **Run**. Tiene que decir *Success*.
4. **Authentication → Sign In / Providers → Email**: dejá *Email* activado y **desactivá “Allow new users to sign up”** (solo entra quien invitemos).
5. **Authentication → URL Configuration**: en *Site URL* poné la dirección del panel (la obtenés en el paso C; podés volver a completarla después) y agregala también en *Redirect URLs*.
6. **Mails por Gmail** (el envío de Supabase gratis solo llega a los miembros del proyecto):
   1. En la cuenta `digital@1122.com.uy`: *Gestionar tu cuenta de Google → Seguridad* → activá la **verificación en 2 pasos** → buscá **Contraseñas de aplicaciones** → creá una llamada “CRM 1122” y copiá las 16 letras. Si la opción no aparece, la tiene bloqueada el administrador del Workspace de 1122: pedile que la habilite.
   2. En Supabase: **Authentication → Emails → SMTP Settings** → *Enable custom SMTP*: Host `smtp.gmail.com`, Port `465`, Username `digital@1122.com.uy`, Password = las 16 letras, Sender email `digital@1122.com.uy`, Sender name `CRM 1122`.
   3. (Opcional) En **Emails → Templates → Magic Link** podés traducir el texto del mail al español.
7. **Primer usuario (vos):** **Authentication → Users → Add user → Send invitation** con tu mail. El primer usuario queda como **admin** automáticamente. A los demás los invitás desde el panel (Config → Usuarios).
8. Anotá para el paso C: **Project Settings → API** → *Project URL* y la clave **anon public**.

### B. Funciones (invitar usuarios y backup)

1. Supabase → **Edge Functions → Deploy a new function → Via Editor**.
2. Nombre `invite-user` → pegá el contenido de [`supabase/functions/invite-user/index.ts`](supabase/functions/invite-user/index.ts) → *Deploy*.
3. Repetí con `export-data` ([`supabase/functions/export-data/index.ts`](supabase/functions/export-data/index.ts)). Después, en sus *Settings*, **desactivá “Enforce JWT verification”** (esta función se protege con su propia clave).
4. **Edge Functions → Secrets → Add new secret**: nombre `EXPORT_TOKEN`, valor = una clave larga al azar (40 caracteres o más; podés generarla en un gestor de contraseñas). Guardala: la usa el paso D.

### C. Cloudflare (el panel)

1. Entrá a **dash.cloudflare.com** → registrate con `digital@1122.com.uy`.
2. **Workers & Pages → Create → Import a repository** → conectá GitHub y elegí este repositorio.
3. Configuración del build:
   - *Root directory*: `web`
   - *Build command*: `npm ci && npm run build`
   - *Deploy command*: `npx wrangler deploy`
   - *Variables de build*: `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` con los valores del paso A8.
4. *Deploy*. Al terminar te da una dirección tipo `https://crm-1122.<tu-cuenta>.workers.dev`: cargala en Supabase (paso A5).

### D. Backup semanal y alerta (Google Apps Script)

1. En **drive.google.com** (con `digital@1122.com.uy`) creá una carpeta **“Backups CRM 1122”**, compartida solo con vos. Copiá el id: lo que sigue a `/folders/` en la dirección.
2. Entrá a **script.google.com** → *Nuevo proyecto* → borrá lo que hay y pegá [`ops/apps-script.gs`](ops/apps-script.gs).
3. ⚙️ *Configuración del proyecto* → *Propiedades del script* → agregá: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `EXPORT_TOKEN` (el del paso B4), `ALERT_EMAIL` (tu mail) y `BACKUP_FOLDER_ID`.
4. En el editor elegí la función **installTriggers** → *Ejecutar* → aceptá los permisos.
5. Para probar ya: ejecutá **weeklyBackup** y fijate que aparezca un archivo `crm-1122-AAAA-MM-DD.json.gz` en la carpeta.

### E. En el celular de la Jefa

Abrí la dirección del panel en **Chrome** (Android) o **Safari** (iPhone) → entrá con el link del mail → menú ⋮ (o *Compartir* en iPhone) → **Agregar a la pantalla principal**. Queda como una app más.

---

## Cómo probar la Fase 1 (10 minutos)

1. **Login:** entrá al panel con tu mail; te llega un link; al abrirlo quedás adentro.
2. **Config → Vendedores:** cargá 2 vendedores con su teléfono.
3. **Carga rápida:** *Cargar* → escribí `091208962` → aparece “✓ +598 91 208 962” → elegí *Instagram orgánico* → *Guardar*. Sale “Lead nuevo”.
4. **Duplicado:** cargá de nuevo `+598 91 208 962` con origen *Web*. Tiene que decir “Ya existía: se sumó el ingreso por Web” y en la ficha verse **2 ingresos**, con origen principal Instagram.
5. **Ficha:** tocá *Filtro enviado* → elegí un vendedor (pasa solo a *Asignado*) → *No venta* (pide motivo). El historial muestra cada cambio con hora y usuario.
6. **Origen sin identificar:** cargá otro número con *Directo / sin identificar* → en la ficha, *Corregir origen…* → elegí uno. La bandeja lo muestra con el origen nuevo.
7. **Unificar:** cargá dos números distintos con negocio “Panadería La Espiga” y “Panaderia La Espiga SRL”. En la segunda ficha aparece “¿Es el mismo comercio?” → *Unificar en esta ficha*.
8. **Importar:** *Importar* → subí la planilla en CSV → revisá el mapeo → *Importar*. Volvé a importar el mismo archivo: el resumen dice que ya estaban (no se duplica).
9. **Borrar:** en una ficha de prueba → *Borrar lead* → escribí BORRAR.
10. **Usuarios:** *Config → Usuarios* → invitá a la Jefa con rol *Ventas*. Ella no ve Importar ni Config.

---

## Si algo deja de andar

| Síntoma | Qué hacer |
|---|---|
| Mail “[CRM 1122] El CRM 1122 no responde” | Probablemente Supabase pausó el proyecto. Entrá a supabase.com → el proyecto → **Restore project**. Tarda unos minutos y no se pierde nada. |
| Mail “Falló el backup semanal” | Abrí el script en script.google.com → *Ejecuciones* para ver el error. Lo más común: cambió `EXPORT_TOKEN` en Supabase y no en el script. |
| No llega el mail para entrar | Revisá spam. Si sigue sin llegar, la contraseña de aplicación de Gmail pudo haberse revocado: generá otra (paso A6) y actualizala en Supabase. |
| “Ese mail no está habilitado” | La persona no fue invitada: Config → Usuarios → Invitar. |
| El panel no carga después de un cambio | Cloudflare → Workers & Pages → el proyecto → *Deployments* → mirá si el último build falló. |

**Restaurar un backup:** los archivos `.json.gz` de Drive tienen todas las tablas. Si hiciera falta, Claude puede regenerar la base desde la migración y cargar el backup.

---

## Costos

| Servicio | Hoy | Nota |
|---|---|---|
| Supabase | USD 0 | Plan gratis: 500 MB, sin backups automáticos (los cubre el Apps Script), pausa tras 7 días sin actividad (la evita el chequeo horario). |
| Cloudflare Workers | USD 0 | Panel estático; 100.000 pedidos/día gratis. |
| Google Apps Script, Gmail, Drive | USD 0 | Cuenta `digital@1122.com.uy`. |
| WhatsApp (Fase 3) | USD 0 | YCloud plan gratis, a confirmar con la prueba. El CRM no envía mensajes. |
| IA | USD 0 | Apagada. |
| **Total** | **USD 0/mes** | |

### Qué conviene pasar a pago al salir a producción

| Orden | Qué | USD/mes | Por qué | Cuándo |
|---|---|---|---|---|
| 1 | **Supabase Pro** | 25 | Backups diarios, nunca se pausa, más recursos y soporte. Con el plan gratis un error grave puede costar hasta una semana de datos. | Cuando se abandone la planilla y el CRM sea la única fuente. |
| 2 | **Subdominio de 1122** (ej. `crm.1122.com.uy`) | 0 | URL confiable para el mail de login y estable para los webhooks de Meta. | Antes de sumar más usuarios. |
| 3 | **Plan pago de WhatsApp** (YCloud o 360dialog) | ~39–55 | Solo si el plan gratis pierde funciones (ecos de mensajes, historial) o se necesita soporte con tiempos garantizados. | Si aparece el problema. |
| 4 | **IA** (tope de USD 10 → más) | 10+ | Enriquecimiento y etiquetas de intención (“cree que es gratis”). | Cuando se decida activarla. |
| 5 | **Cloudflare Workers Paid** | 5 | Solo si el panel supera los límites del plan gratis. | Si el monitoreo lo muestra. |

---

## Desarrollo

```bash
cd web
npm install
cp .env.example .env.local   # completar con los datos de Supabase
npm run dev                  # http://localhost:5173
npm run test:all             # tipos + tests unitarios + tests de la base (Postgres 16 local)
```

| Carpeta | Qué hay |
|---|---|
| `supabase/migrations/` | Esquema, reglas de seguridad por fila (RLS) y funciones de la base. |
| `supabase/tests/` | Tests SQL que corren sobre un Postgres local descartable (`run.sh`). |
| `supabase/functions/` | Edge Functions: `invite-user`, `export-data`. |
| `web/` | Panel React + Vite (PWA). Lógica pura en `web/src/lib/` con tests. |
| `ops/apps-script.gs` | Backup semanal a Drive y alerta de caída. |

Código, tablas y variables en inglés; interfaz en español rioplatense. Ningún secreto va en el código: ver `web/.env.example` y los secretos de Supabase.

## Pendientes

- [ ] Subir `/material` (planilla, mails, CSV de Meta, vendedores, rubros, textos de `wa.me`) para ajustar el importador y preparar la Fase 2.
- [ ] Puesta en marcha (pasos A–E).
- [ ] Prueba de YCloud con el número de prueba (antes de la Fase 3).
- [ ] Fase 2: webhook de formularios de Meta + histórico de 90 días.
- [ ] Fase 3: WhatsApp en Coexistencia (origen por referral / código).
- [ ] Consultas al abogado sobre la Ley 18.331 (inscripción en la URCDP, transferencias internacionales, aviso al titular).
