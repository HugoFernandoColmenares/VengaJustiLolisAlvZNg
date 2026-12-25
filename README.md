# VengaJustiLolis Alv Z — Premios, votación y lore de la Grieta

Sitio oficial del grupo **VengaJustiLolis Alv Z**: un chat de WhatsApp que se volvió partida de rol y luego metaficción compartida. Reúne en un solo lugar:

- 📝 **Posts** del grupo. La lista pública pagina y alterna tarjetas y tabla. Admins y editores publican desde `/admin/blog`. Cada año de premios es un post (`Premios VengaJusti 2026`).
- 🏆 **Premios 2025**: el post del año lee el archivo del backend y muestra resultados, gráficos y "La voz del pueblo".
- 🗳️ **Votación**: un objeto `polls` con título, descripción, fechas, estado y preguntas. Un voto por persona, por pregunta y por año. Hay que tener la cuenta aprobada y un apodo en `/cuenta`.
- 🌪️ **Lore**: la Grieta, el elenco y los grupos organizados viven en la pestaña Lore (`/lore`, `/lore/elenco`, `/lore/grupos`). El texto se edita en `/admin/lore` y se lee del backend.
- 💬 **Foro** en `/foro`: tableros, temas y respuestas para cuentas aprobadas.

Sitio publicado: https://vengajustilolisalvz.web.app/

## Orígenes
Este repo fusiona dos sitios anteriores de [FeithNoir](https://github.com/FeithNoir):
- Premios (de aquí se tomó el estilo cómic): [repo](https://github.com/FeithNoir/VengaJustiLolisAlvZAwards) · [sitio](https://feithnoir.github.io/VengaJustiLolisAlvZAwards/)
- Lore (de aquí se tomó el contenido): [repo](https://github.com/FeithNoir/vengajustilolisalvz) · [sitio](https://feithnoir.github.io/vengajustilolisalvz/)
 Los originales están intactos en [`legacy/`](legacy/).

## Stack
- **Angular 22** (standalone, signals, `resource()`, `@if/@for`, rutas lazy, zoneless) + SCSS
- **Firebase** (Firestore + Auth con Google, plan Spark gratis) detrás de una interfaz; sin credenciales funciona en **modo demo** con `localStorage`
- **Imágenes** en Supabase Storage (el plan Spark no incluye Firebase Storage). Solo admins suben, por una Edge Function
- **Vitest** para pruebas · **Firebase Hosting** (plan Spark) para publicar · GitHub Pages redirige a la URL nueva
- Node **24** (Angular 22 requiere `^22.22.3`, `^24.15` o `>=26`)

## Correr en local
```bash
npm ci
npm start            # http://localhost:4200
npm test -- --watch=false
npm run test:rules   # emulador de Firestore; pide Java 21+; no toca el proyecto real
npm run mcp          # conector para un agente (stdio). Lee siempre; escribe solo si MCP_WRITES_ENABLED=1
npm run test:mcp     # pruebas del conector (lectura y escritura)
npm run test:smoke   # CSP del build: hash de beasties, hoja global y apis.google.com
```

## Build
```bash
npm run build        # dist/vengajusti/browser (+ 404.html y rutas estáticas)
npm run serve:dist   # http://localhost:4300/ (igual que en Firebase Hosting)
npm run test:smoke   # falla si la CSP bloquea el CSS global o el acceso con Google
```

## Firebase en local (`.env`)

La config web no va en el historial. Para apuntar el dev server a tu proyecto:

```bash
cp .env.example .env
# Completa FIREBASE_API_KEY, FIREBASE_AUTH_DOMAIN, FIREBASE_PROJECT_ID,
# FIREBASE_STORAGE_BUCKET, FIREBASE_MESSAGING_SENDER_ID y FIREBASE_APP_ID.
npm run env:local    # node --env-file-if-exists=.env scripts/inject-firebase-env.mjs
npm start
```

`.env` está en `.gitignore` (`.env.example` sí se versiona, con valores vacíos). El script escribe en [`src/environments/environment.ts`](src/environments/environment.ts). **No commitees ese archivo con valores reales** después de correrlo: cuando termines de probar, vuelve a dejarlo vacío con `git restore src/environments/environment.ts`. Si no hay `.env` o falta `FIREBASE_API_KEY`, no toca nada y la app sigue en modo demo.

## Deploy
El sitio público es Firebase Hosting en el plan Spark:

```bash
npm run env:local
npm run build
npx -y firebase-tools@latest deploy --only hosting --project vengajustilolisalvz
git restore src/environments/environment.ts
```

Cada push a `main` ejecuta `.github/workflows/deploy.yml`: tests, build, reglas de Firestore y una redirección en GitHub Pages hacia `https://vengajustilolisalvz.web.app/`.
Los PR corren `ci.yml` sin desplegar.

## Configurar Firebase
1. Crea un proyecto en la consola de Firebase (plan Spark), activa Firestore y Authentication → Google, y agrega `vengajustilolisalvz.web.app` a los dominios autorizados.
2. Registra una app web y guarda los valores de su `firebaseConfig` como **secrets del repo** (`FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_APP_ID`). El workflow de deploy los inyecta en el build. En tu PC usa `.env` y `npm run env:local` (ver arriba). [`src/environments/environment.ts`](src/environments/environment.ts) queda **vacío en el repo** y, sin `apiKey`, la app usa el modo demo. **No lo commitees con valores reales.**
3. Cada push a `main` publica [`firestore.rules`](firestore.rules) y los índices si el repo tiene el secret `FIREBASE_SERVICE_ACCOUNT` (JSON de una cuenta de servicio con permiso para desplegar reglas). Si ese secret no está, el job falla y hay que publicarlas a mano: `npx firebase-tools deploy --only firestore:rules,firestore:indexes` contra `vengajustilolisalvz`. El índice `votes (uid ASC, year ASC)` no cambia.
4. Crea `admins/{tuUID}` en Firestore para tener permisos de admin. Hoy el admin es `dragonscuro@gmail.com` (`KSYfIlDs4BXmIUyQq1r4zbIk3a52`). Las otras cuentas quedan en `users/{uid}` con estado `pending` hasta que un admin las apruebe en `/admin/usuarios`. El rol (`user`, `editor` o `admin`) también se cambia ahí.

Paso a paso completo en la [guía de arquitectura](docs/files/guia-arquitectura.md#crear-el-proyecto-firebase-paso-a-paso). No se suben secretos: la config web de Firebase no es secreta (la seguridad la dan [`firestore.rules`](firestore.rules)), pero igual se mantiene fuera del repo; `.env*` y archivos de *service account* están en `.gitignore`.

## Imágenes (Supabase Storage)

Firebase Storage pide plan Blaze, así que las fotos de posts, categorías y nominados van al bucket público `vengajusti` del proyecto Supabase de feith-blog. El navegador las convierte a WebP (máx. 1920×1080) y una Edge Function, autorizada con el ID token de Firebase, las escribe con el service role. En modo demo el campo de subida queda deshabilitado.

La función **no se despliega** con este repo. Cuando toque publicarla:

```bash
supabase functions deploy vengajusti-upload --no-verify-jwt --project-ref ebhxbmtmrayolmlkdsom
```

Detalle de arquitectura, límites (1 GB en el plan gratis) y seguridad: [docs/files/imagenes-supabase.md](docs/files/imagenes-supabase.md).

## Conector para agentes

`npm run mcp` levanta un servidor MCP por stdio (`@modelcontextprotocol/sdk`). Lee siempre. Escribe solo si `MCP_WRITES_ENABLED=1` y hay un token de admin en `.env`. No vota.

Lectura: `list_posts`, `get_post`, `list_characters`, `get_lore_summary`, `list_award_categories`, `get_account`.

Escritura (apagada por defecto): `get_write_status`, `list_post_drafts`, `get_post_draft`, `create_post_draft`, `update_post_draft`, `delete_post_draft`, `publish_post_draft`, `unpublish_post`, `save_award_category`, `set_award_category_open`, `upload_image`, `delete_image`.

Los posts nuevos quedan en `post_drafts`, visibles solo para admins. Publicar es otra llamada con `confirm: true`. Las categorías nuevas nacen cerradas. Las reglas de Firestore siguen mandando: el proceso usa el ID token del admin, no una cuenta de servicio.

Sin `FIREBASE_PROJECT_ID` y `FIREBASE_API_KEY` la lectura usa el catálogo demo (posts, categorías y el elenco sembrado en el backend local) y la escritura se niega. Los conteos salen solo si la categoría está cerrada. `get_account` pide un ID token de Firebase y, sin proyecto configurado, no devuelve perfil. Cómo sacar el refresh token y el flujo de publicación: [docs/files/mcp-escritura.md](docs/files/mcp-escritura.md).

## Documentation
Current notes for the Angular app. Architecture and design stay in English; the operational guides stay in Spanish.

- [Architecture](docs/files/architecture.md) — routes, domain boundaries, folder layout, typing, MCP write path
- [Design](docs/files/design.md) — the comic system as implemented
- [Screenshots](docs/screenshots/) — this pass has no prefix (`home-desktop.png`, `posts-desktop.png`, `cuenta-desktop.png`, `foro-desktop.png`, `admin-signed-in-desktop.png`, `admin-votaciones-desktop.png`, `admin-lore-desktop.png`, `*-mobile.png`). Older shots stay: `a-*` / `b-*` legacy sites, `new-*` previous app pass

## Documentación
- [Imágenes en Supabase Storage](docs/files/imagenes-supabase.md)
- [Escritura de contenido por MCP](docs/files/mcp-escritura.md) — interruptor, refresh token, borradores y publicación
- [Guía de arquitectura](docs/files/guia-arquitectura.md) — checklist de Firebase en español; el mapa actual del código está en [architecture.md](docs/files/architecture.md)
- [Guía de diseño](docs/files/guia-diseno.md) — tokens en español; el sistema medido está en [design.md](docs/files/design.md)

## Créditos
Desarrollado con ♥ y caos por **[FeithNoir](https://github.com/FeithNoir)**. Código bajo licencia MIT ([LICENSE](LICENSE)). Las imágenes de terceros enlazadas en los premios pertenecen a sus autores.
