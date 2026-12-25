# Guía de arquitectura

## Stack
| Capa | Elección |
|---|---|
| Framework | Angular 22.2 (componentes standalone, signals, `resource()`, control flow `@if/@for`, rutas lazy, zoneless) |
| Estilos | SCSS: tokens globales en `src/styles.scss` + estilos por componente |
| Backend (BaaS) | Firebase: Firestore + Firebase Auth (Google), plan **Spark** (gratis) |
| Imágenes | Supabase Storage, bucket público `vengajusti` (Firebase Storage exige Blaze). Ver [imagenes-supabase.md](imagenes-supabase.md) |
| Modo sin credenciales | `LocalBackend` sobre `localStorage` |
| Pruebas | Vitest (builder `@angular/build:unit-test`) |
| Hosting | Firebase Hosting en `https://vengajustilolisalvz.web.app/` (plan Spark). GitHub Pages redirige ahí |
| Node | 24 LTS (Angular 22 exige `^22.22.3 || ^24.15 || >=26`) |

## Estructura de carpetas
```
├─ .github/workflows/      deploy.yml (main → Pages) y ci.yml (PRs)
├─ docs/files/             guías de arquitectura, diseño, imágenes y MCP
├─ docs/screenshots/       capturas actuales sin prefijo, más a-*/b-* (sitios viejos) y new-* (pase anterior)
├─ legacy/awards/          sitio original de premios (HTML/CSS/JS)
├─ legacy/lore/            sitio original de lore (copia de FeithNoir/vengajustilolisalvz)
├─ public/                 favicon, iconos de la app, manifiesto y og-image.png (se copian tal cual)
├─ scripts/                spa-404.mjs, serve-dist.mjs y smoke-prod.mjs (CSP del build)
├─ supabase/               config.toml (verify_jwt = false) y functions/vengajusti-upload (subida de imágenes)
├─ src/environments/       environment.ts (config de Firebase VACÍA en el repo, se inyecta en el deploy + año de votación + URL de la función)
├─ src/app/
│  ├─ app.ts / app.routes.ts / app.config.ts
│  ├─ core/backend/        backend.ts (interfaz + token), local-backend.ts, firebase-backend.ts, backend.provider.ts, models.ts
│  ├─ core/data/           image-optimize.data.ts (preset WebP). lore.data.ts y awards-2025.data.ts solo siembran el modo demo
│  ├─ core/services/media/ optimización en canvas y subida a la Edge Function
│  ├─ shared/              tabla, tarjetas, paginación, filtros, medallas, 404, fallbacks, alertas, sello y meta
│  ├─ medals/              modelo y servicio de medallas
│  └─ pages/               home, lore, posts, cuenta, foro, admin, not-found
├─ firestore.rules · firestore.indexes.json · firebase.json
```

## Rutas
El menú tiene **Inicio**, **Posts**, **Lore**, **Foro** y **Entrar**. Dentro de Lore se navega a La Grieta, Elenco y Grupos. Esas páginas leen Firestore.

| Ruta | Contenido |
|---|---|
| `/` | Hero, intro y ganadores, desde `site_config` y `awards_archive` |
| `/posts`, `/posts/:id` | Posts del grupo. Si el post tiene `contestYear`, muestra la votación o los resultados de ese año |
| `/posts/premios-2025` | Post del año 2025: resultados, gráficos y "La voz del pueblo" |
| `/posts/premios-2026` | Post del año en curso (`environment.votingYear`): categorías abiertas se votan; las cerradas muestran el conteo |
| `/votar` | Redirige a `/posts/premios-{votingYear}` |
| `/premios` y `/premios/:año` | Redirigen a `/posts/premios-:año` (`/premios` cae en 2025) |
| `/lore` | Sinopsis, gameplay, Ciudad Nueva McOndo |
| `/lore/elenco`, `/lore/grupos` | Elenco y grupos. `/personajes` redirige a `/lore/elenco` |
| `/foro` | Tableros, temas y respuestas. Solo cuentas aprobadas |
| `/cuenta` | Apodo, cumpleaños, firma del foro, grupo organizado y medallas |
| `/admin` | Panel con tablas, paginación y filtros: usuarios, blog, votaciones, archivo, lore, sitio y foro |
| `**` | 404 temático |

## ¿Por qué Firebase y no otra cosa?
Requisitos: gratis, sin servidor propio (GitHub Pages es estático), login sencillo para gente de un grupo de WhatsApp, reglas que garanticen "un voto por persona". Los datos y el login siguen en Firebase. Las imágenes no: Firebase Storage exige el plan Blaze, así que van a Supabase Storage ([imagenes-supabase.md](imagenes-supabase.md)). No se usa Supabase Auth.

| Opción | Pros | Contras |
|---|---|---|
| **Firebase (Firestore + Auth)** ✅ | Spark gratis sin tarjeta; Auth con Google en 5 min; reglas declarativas que validan el voto en el servidor; SDK web modular; cuota diaria (50 000 lecturas, 20 000 escrituras) sobra para un grupo | Vendor lock-in de Google; consultas limitadas |
| PocketBase | Open source, SQL | Necesita un servidor encendido 24/7 (no es gratis ni estático) |
| Appwrite Cloud | Free tier, Auth + DB | Proyectos gratis se pausan por inactividad; menos material en español |
| Cloudflare Workers + D1 | Muy generoso | Hay que programar y mantener la API y la autenticación a mano |

Conclusión: Firebase es la opción gratuita con menos piezas móviles para este caso.

## Capa de backend (desacoplada)
`src/app/core/backend/backend.ts` define la interfaz `Backend` y el token `BACKEND`. `provideBackend()`:
1. Si `environment.firebase.apiKey` tiene valor → importa **de forma diferida** `firebase-backend.ts` (chunk aparte de ~147 KB gzip que solo se descarga si hay config).
2. Si no → `LocalBackend` (todo en `localStorage`). "Entrar como admin de prueba" es admin aprobado; "Entrar como cuenta pendiente" entra como Kevin, que empieza en `pending`. La app muestra la barra "Modo demo".

Los componentes solo inyectan `BACKEND`; nunca importan Firebase.

## Modelo de datos (Firestore)
| Colección | Id del documento | Campos | Quién escribe |
|---|---|---|---|
| `admins` | `{uid}` | (vacío o `{ name }`) | Solo consola de Firebase |
| `users` | `{uid}` | `email, displayName, nickname, birthday, photoURL, status: pending\|approved\|rejected, role: user\|editor\|admin, createdAt, approvedAt, approvedBy` | El usuario crea el suyo en `pending`; solo un admin cambia `status`, `role`, `approvedAt` y `approvedBy` |
| `categories` | `{year}_{slug}` | `year:int, slug, title, description, nominees:string[], open:bool, order:int`, opcionales `choiceMode` (`single`, `multiple` o `text`), `archived`, `image` y `nomineeImages`. Las fechas viven en la encuesta | Admins |
| `votes` | `{year}_{categoryId}_{uid}` | `year, categoryId, uid, nominee` o `nominees[]`, o `text` + `displayName` + `showName` si la pregunta es libre, `createdAt` | Usuario aprobado (o admin), una vez. Índice compuesto `uid ASC, year ASC` |
| `tallies` | `{year}_{categoryId}` | `year, categoryId, counts: { [nominado]: int }` | En la misma transacción del voto (+1), solo si la cuenta puede votar |
| `posts` | auto, o `premios-{año}` | `title, body, tags[], authorUid, authorName, createdAt:number`, opcionales `image` (URL), `contestYear:int` y `template` (`awards-results`) | Admins y editores |
| `site_config`, `lore`, `awards_archive` | fijos o año | Textos, elenco y archivo histórico | Admin (lore: también editor) |
| `polls` | `premios-{año}` o propio | Título, descripción, fechas, estado y `questionIds` | Admins. Lectura pública |
| `forum_*`, `public_profiles` | varios | Tableros, temas, mensajes, perfiles públicos (`groupId` opcional) y reportes | Cuentas aprobadas; moderación del equipo |

No hay colección de comentarios. La única escritura de una cuenta que todavía no está aprobada es crear su propio `users/{uid}` en `pending`. Votar (y el +1 del conteo) exige `approved` o ser admin.

**Cuentas que ya existen.** Al iniciar sesión, si no hay `users/{uid}`, la app lo crea en `pending`. Así las 3 cuentas actuales quedan pendientes en el próximo ingreso. Quien tiene documento en `admins/{uid}` se trata como aprobada aunque el doc de `users` diga otra cosa. Hoy el admin de la consola es `dragonscuro@gmail.com`, uid `KSYfIlDs4BXmIUyQq1r4zbIk3a52`. Ese doc no se crea desde la app.

**Post de premios.** El admin publica un post con el año (id fijo `premios-2026`, campo `contestYear`). Ese post lista la votación de ese año: si la pregunta sigue abierta, la UI de voto; si cerró, el resultado con el gráfico. 2025 se lee solo de `awards_archive/2025`. El lore público se lee de `lore/world` y `lore/cast`.

**Por qué `tallies`:** los votos son privados (cada quien solo lee el suyo), pero los conteos son públicos. El voto y el +1 se escriben en una transacción; las reglas comprueban con `existsAfter/getAfter` que el +1 corresponde a un voto nuevo del mismo usuario.

## Reglas de seguridad (resumen de `firestore.rules`)
Cada push a `main` publica estas reglas si el repo tiene el secret `FIREBASE_SERVICE_ACCOUNT`. Si ese secret no está, el job falla y hay que publicarlas a mano, contra `vengajustilolisalvz`, después de revisarlas:

```bash
npx firebase-tools deploy --only firestore:rules,firestore:indexes
```

- **Un voto por usuario, categoría y año:** el id del voto debe ser exactamente `{year}_{categoryId}_{auth.uid}`; `create` solo si el documento no existe (Firestore trata una segunda escritura como `update`, que está prohibido). El voto no se puede editar ni borrar.
- El nominado debe estar en `categories/{year}_{categoryId}.nominees` y la categoría debe tener `open == true`.
- **Votar y sumar el conteo exige cuenta aprobada** (`users/{uid}.status == 'approved'`) **o admin**. Una cuenta pendiente o rechazada no escribe votos ni tallies.
- `tallies`: solo se puede sumar 1 al nominado del voto recién creado, en la misma transacción.
- `users`: cada quien crea solo su doc, con `status == 'pending'`, `role == 'user'` y `approvedAt`/`approvedBy` en null, y el email tiene que coincidir con el token. No puede cambiar el estado ni el rol. `get` del propio doc; `list` solo admins. El admin actualiza `status`, `role`, `approvedAt` y `approvedBy`.
- `categories` y `posts`: lectura pública; escritura solo si existe `admins/{auth.uid}`. En un post, `contestYear` si viene es un entero.
- `admins`: cada usuario autenticado lee solo su propio documento (la Edge Function de imágenes usa esa lectura con el ID token). No se escribe desde el cliente.
- Cualquier otra colección (comentarios incluidos) queda negada.

Pruebas con el emulador, sin tocar el proyecto real: `npm run test:rules` (`firestore.rules.spec.ts`, `@firebase/rules-unit-testing`, proyecto `demo-vengajusti`).

## Crear el proyecto Firebase (paso a paso)
1. Entra a https://console.firebase.google.com con tu cuenta de Google → **Agregar proyecto** → nombre `vengajusti` → puedes desactivar Google Analytics. El plan por defecto es **Spark** (gratis); no agregues tarjeta.
2. **Build → Firestore Database → Crear base de datos** → modo producción → región `southamerica-east1` (São Paulo) o `us-central1`.
3. **Build → Authentication → Comenzar → Método de acceso → Google → Habilitar** (elige el email de soporte).
4. **Authentication → Configuración → Dominios autorizados → Agregar dominio:** `vengajustilolisalvz.web.app` y `vengajustilolisalvz.firebaseapp.com` (y `localhost` ya viene).
5. **Configuración del proyecto (⚙️) → Tus apps → Web (`</>`)** → apodo `vengajusti-web` → *no* marques Firebase Hosting → copia el objeto `firebaseConfig`.
6. **No pegues la config en el repo.** Ve a GitHub → repo → **Settings → Secrets and variables → Actions → New repository secret** y crea: `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_APP_ID`. El workflow `deploy.yml` ejecuta `scripts/inject-firebase-env.mjs`, que escribe esos valores en `src/environments/environment.ts` **solo dentro del runner** antes de `npm run build`; el archivo del repo se queda con valores vacíos. Luego relanza el workflow (**Actions → Deploy → Run workflow**).
   - La `apiKey` web de Firebase **no es un secreto** (termina dentro del JS público): la seguridad la dan las reglas de Firestore y Auth. Se deja fuera del repo para no atarla al historial, poder rotarla sin commits y evitar alertas de escáneres. Si restringes la key en **Google Cloud Console → APIs y servicios → Credenciales**, incluye `https://vengajustilolisalvz.web.app/*`, `https://vengajustilolisalvz.firebaseapp.com/*` y `http://localhost:*`.
   - Para probar en tu PC: copia `.env.example` a `.env`, completa las variables y corre `npm run env:local && npm start`. Eso escribe `src/environments/environment.ts`; **no lo commitees con valores reales** (`git restore src/environments/environment.ts`).
   - **Nunca** subas archivos de *service account* (`*-firebase-adminsdk-*.json`, `serviceAccount*.json`) ni `.env*`: están en `.gitignore`. Esos sí son secretos.
7. Despliega reglas e índices desde tu PC:
   ```bash
   npx firebase-tools login
   npx firebase-tools use --add        # elige el proyecto
   npx firebase-tools deploy --only firestore:rules,firestore:indexes
   ```
8. En **Firestore → Iniciar colección** crea `admins` con el documento `KSYfIlDs4BXmIUyQq1r4zbIk3a52` (cuenta `dragonscuro@gmail.com`; campo opcional `name`). La app no escribe esa colección.
9. Ya como admin, ve a `/admin`: en **Votaciones** crea las preguntas del año (selección única o múltiple, fechas de inicio y fin), en **Blog** publica o edita el post de premios con el año (queda en `/posts/premios-2026`) y, en **Usuarios**, aprueba a quien corresponda. Las cuentas que ya existen entran en `pending` la primera vez que vuelven a iniciar sesión.
10. Publica el sitio con `npx -y firebase-tools@latest deploy --only hosting --project vengajustilolisalvz`. Commit + push a `main` deja en Pages la redirección y, si existe `FIREBASE_SERVICE_ACCOUNT`, también las reglas y los índices.

## Flujo de despliegue
1. El sitio se publica en Firebase Hosting con `npx -y firebase-tools@latest deploy --only hosting --project vengajustilolisalvz`, después de `npm run env:local` y `npm run build` (`baseHref /`).
2. `push` a `main` (o *Run workflow* manual) dispara `.github/workflows/deploy.yml`.
3. Node 24 → `npm ci` → `npm test` → `npm run build` → `scripts/pages-redirect.mjs`.
4. GitHub Pages publica la redirección hacia `https://vengajustilolisalvz.web.app/`.
5. Si existe `FIREBASE_SERVICE_ACCOUNT`, el mismo workflow publica reglas e índices.

En los PR corre `ci.yml` (tests + build) sin desplegar.

## Comandos útiles
```bash
npm ci
npm start              # dev server en http://localhost:4200
npm test -- --watch=false
npm run test:rules     # emulador Firestore; no despliega reglas
npm run build          # build de producción + 404.html
npm run serve:dist     # sirve el build en http://localhost:4300/
```
