# Escritura de contenido por MCP

El conector (`npm run mcp`) puede subir posts, categorías e imágenes. La escritura está **apagada** hasta que un admin la enciende en su `.env` local. Las seis herramientas de lectura no cambian.

No hay cuenta de servicio. El proceso usa el ID token de Firebase del admin, así que [`firestore.rules`](../../firestore.rules) sigue siendo la autoridad. Los posts nuevos nacen como borradores en `post_drafts` (solo admins). Publicar es otra llamada, con `confirm: true`.

## Encender la escritura

1. Copia `.env.example` a `.env` y completa `FIREBASE_PROJECT_ID` y `FIREBASE_API_KEY`.
2. Pon `MCP_WRITES_ENABLED=1`.
3. Configura **una** fuente de token:
   - `MCP_FIREBASE_REFRESH_TOKEN`: el refresh token de la sesión de Google del admin (recomendado).
   - `MCP_FIREBASE_ID_TOKEN`: un ID token de ~1 hora, útil para una prueba corta.
4. Publica las reglas si `post_drafts` todavía no está en el proyecto: `npx firebase-tools deploy --only firestore:rules,firestore:indexes`.
5. Arranca `npm run mcp`. `get_write_status` debe devolver `writesEnabled: true`, `isAdmin: true` y `draftsRulesReady: true`.

Nunca pegues el refresh token, el ID token ni una cuenta de servicio en el repo, en un issue o en la salida de una herramienta.

## Cómo sacar el refresh token

Entra al sitio con la cuenta admin. En las herramientas de desarrollo del navegador, Application → IndexedDB → `firebaseLocalStorageDb` → `firebaseLocalStorage`. El valor de la clave que empieza por `firebase:authUser:` es un JSON. El campo `stsTokenManager.refreshToken` es el secreto. Cópialo solo a `.env`.

Si el token vence o se revoca, vuelve a iniciar sesión y repite el paso.

## Herramientas de escritura

| Herramienta | Qué hace | Por defecto |
|---|---|---|
| `get_write_status` | Interruptor, token, uid, admin y reglas de borradores | Solo lectura |
| `list_post_drafts` / `get_post_draft` | Lista o lee borradores privados | — |
| `create_post_draft` / `update_post_draft` | Crea o edita un borrador. No publica | `dry_run: false` |
| `delete_post_draft` | Borra un borrador. Pide `confirm: true` | `dry_run: false` |
| `publish_post_draft` | Único camino a `posts`. Pide `confirm: true` | `dry_run: true` |
| `unpublish_post` | Pasa un post a borrador y lo quita de `posts` | `dry_run: true` |
| `save_award_category` | Crea o reemplaza una categoría. Las nuevas nacen **cerradas** | `dry_run: true` |
| `set_award_category_open` | Abre o cierra. Cerrar pide `confirm: true` | `dry_run: true` |
| `upload_image` | Sube un archivo local por la Edge Function | `dry_run: true` |
| `delete_image` | Borra una imagen si nadie la usa. Pide `confirm: true` | `dry_run: true` |

El lore, los resultados de 2025, los votos, los conteos, las cuentas y la lista de admins no se escriben por MCP.

## Flujo típico de un post

1. `upload_image` con `dry_run: true`, luego `dry_run: false`. Guarda la `url`.
2. `create_post_draft` con título, cuerpo y, si aplica, `image`.
3. `publish_post_draft` con `dry_run: true` para ver el diff.
4. `publish_post_draft` con `confirm: true` y `dry_run: false`.

Un post de premios usa `contest_year`. Si `premios-AÑO` ya existe, publicar pide `overwrite_existing: true` y conserva autor y fecha originales.

## Imágenes

El MCP no reescala. Manda WebP, JPEG, PNG o AVIF de hasta 3 MB. Si pesa más de 1 MB, la herramienta avisa. La URL devuelta es la que aceptan los borradores y las categorías.

## Pruebas

```bash
npm run test:mcp
npm run test:rules
```

`test:mcp` no toca Firebase. `test:rules` usa el emulador y no el proyecto real. El emulador pide Java 21 o superior.
