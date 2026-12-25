import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { getAccount, getPost, listAwardCategories, listCharacters, listPosts, loreSummary } from './read.mjs';
import { deleteImage, uploadImage } from './media.mjs';
import {
  createPostDraft, deletePostDraft, getPostDraft, getWriteStatus, listPostDrafts,
  publishPostDraft, saveAwardCategory, setAwardCategoryOpen, unpublishPost, updatePostDraft,
} from './write.mjs';

const server = new McpServer({ name: 'vengajusti', version: '1.1.0' });

function ok(data) {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}

function fail(error) {
  const message = error instanceof Error ? error.message : 'No se pudo leer.';
  return { isError: true, content: [{ type: 'text', text: message }] };
}

const dryRun = z.boolean().optional().describe('Si es true, valida y muestra el resultado sin escribir.');
const httpsBucketUrl = z.string().url().refine(
  u => u.startsWith('https://ebhxbmtmrayolmlkdsom.supabase.co/storage/v1/object/public/vengajusti/'),
  'La imagen tiene que ser un enlace https del almacenamiento del grupo.',
);
const postFields = {
  title: z.string().trim().min(1).max(140),
  body: z.string().trim().min(1).max(20000),
  tags: z.array(z.string().trim().min(1)).optional(),
  image: httpsBucketUrl.nullable().optional(),
  contest_year: z.number().int().min(2000).max(2100).nullable().optional(),
};

server.registerTool('list_posts', {
  description: 'Lista los posts públicos: id, título, fecha, etiquetas y si es un post de premios. No escribe nada.',
}, async () => {
  try { return ok(await listPosts()); } catch (error) { return fail(error); }
});

server.registerTool('get_post', {
  description: 'Devuelve título, cuerpo, apodo del autor y año de premios de un post. No escribe nada.',
  inputSchema: z.object({ id: z.string().describe('Id del post, por ejemplo premios-2026.') }),
}, async ({ id }) => {
  try { return ok(await getPost(id)); } catch (error) { return fail(error); }
});

server.registerTool('list_characters', {
  description: 'Lista el elenco: id, nombre y bio. Sale de lore.data.ts.',
}, async () => ok(listCharacters()));

server.registerTool('get_lore_summary', {
  description: 'Sinopsis de la Grieta y el texto de los lugares, sin HTML.',
}, async () => ok(loreSummary()));

server.registerTool('list_award_categories', {
  description: 'Categorías de un año: título, si está abierta y nominados. Los conteos solo vienen si la categoría está cerrada.',
  inputSchema: z.object({ year: z.number().int().optional().describe('Año, por ejemplo 2026. Si se omite, devuelve todos.') }),
}, async ({ year }) => {
  try { return ok(await listAwardCategories(year)); } catch (error) { return fail(error); }
});

server.registerTool('get_account', {
  description: 'Perfil de quien presenta un ID token de Firebase: correo, apodo, cumpleaños y estado. Sin token no hay perfil. No vota ni escribe.',
  inputSchema: z.object({ token: z.string().describe('Firebase ID token de la persona.') }),
}, async ({ token }) => {
  try { return ok(await getAccount(token)); } catch (error) { return fail(error); }
});

server.registerTool('get_write_status', {
  description: 'Dice si la escritura MCP está encendida, si hay token, el uid, si es admin y si las reglas de post_drafts responden.',
}, async () => {
  try { return ok(await getWriteStatus()); } catch (error) { return fail(error); }
});

server.registerTool('list_post_drafts', {
  description: 'Lista borradores privados de posts. Por defecto omite los ya publicados. No publica nada.',
  inputSchema: z.object({ include_published: z.boolean().optional() }),
}, async (input) => {
  try { return ok(await listPostDrafts(input)); } catch (error) { return fail(error); }
});

server.registerTool('get_post_draft', {
  description: 'Devuelve un borrador privado completo, o null. No publica nada.',
  inputSchema: z.object({ draft_id: z.string() }),
}, async (input) => {
  try { return ok(await getPostDraft(input)); } catch (error) { return fail(error); }
});

server.registerTool('create_post_draft', {
  description: 'Crea un borrador privado. Nunca lo publica. dry_run por defecto es false.',
  inputSchema: z.object({
    ...postFields,
    target_post_id: z.string().min(1).optional()
      .describe('Si se indica, el borrador es una edición de ese post publicado.'),
    draft_id: z.string().regex(/^d-[a-z0-9-]{1,80}$/).optional()
      .describe('Id fijo para reintentos idempotentes.'),
    dry_run: dryRun,
  }),
}, async (input) => {
  try { return ok(await createPostDraft(input)); } catch (error) { return fail(error); }
});

server.registerTool('update_post_draft', {
  description: 'Actualiza un borrador. Si ya se publicó, hace falta reopen: true. dry_run por defecto es false.',
  inputSchema: z.object({
    draft_id: z.string(),
    title: postFields.title.optional(),
    body: postFields.body.optional(),
    tags: postFields.tags,
    image: postFields.image,
    contest_year: postFields.contest_year,
    reopen: z.boolean().optional(),
    dry_run: dryRun,
  }),
}, async (input) => {
  try { return ok(await updatePostDraft(input)); } catch (error) { return fail(error); }
});

server.registerTool('delete_post_draft', {
  description: 'Borra un borrador. Exige confirm: true. No toca posts publicados.',
  inputSchema: z.object({
    draft_id: z.string(),
    confirm: z.boolean(),
    dry_run: dryRun,
  }),
}, async (input) => {
  try { return ok(await deletePostDraft(input)); } catch (error) { return fail(error); }
});

server.registerTool('publish_post_draft', {
  description: 'Publica un borrador. Es el único camino a posts públicos. dry_run por defecto es true; confirm: true es obligatorio.',
  inputSchema: z.object({
    draft_id: z.string(),
    confirm: z.literal(true).describe('Obligatorio: publicar hace visible el post.'),
    overwrite_existing: z.boolean().optional()
      .describe('Para premios-AÑO o un post destino que ya existe: permite reemplazar su contenido.'),
    dry_run: dryRun,
  }),
}, async (input) => {
  try { return ok(await publishPostDraft(input)); } catch (error) { return fail(error); }
});

server.registerTool('unpublish_post', {
  description: 'Copia un post publicado a un borrador y lo borra de posts. dry_run por defecto es true.',
  inputSchema: z.object({
    post_id: z.string(),
    confirm: z.literal(true),
    allow_contest: z.boolean().optional(),
    dry_run: dryRun,
  }),
}, async (input) => {
  try { return ok(await unpublishPost(input)); } catch (error) { return fail(error); }
});

server.registerTool('save_award_category', {
  description: 'Crea o reemplaza una categoría. Las nuevas nacen cerradas. dry_run por defecto es true.',
  inputSchema: z.object({
    year: z.number().int().min(2000).max(2100),
    title: z.string().trim().min(1),
    id: z.string().regex(/^[a-z0-9-]+$/).optional().describe('Slug. Si se omite, se genera del título.'),
    description: z.string().optional(),
    nominees: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
    choice_mode: z.enum(['single', 'multiple', 'text']).optional(),
    order: z.number().int().optional(),
    open: z.boolean().optional(),
    image: httpsBucketUrl.nullable().optional(),
    nominee_images: z.array(z.object({ name: z.string(), image: httpsBucketUrl })).optional(),
    overwrite_existing: z.boolean().optional(),
    dry_run: dryRun,
  }),
}, async (input) => {
  try { return ok(await saveAwardCategory(input)); } catch (error) { return fail(error); }
});

server.registerTool('set_award_category_open', {
  description: 'Abre o cierra la votación de una categoría. Cerrar exige confirm: true. dry_run por defecto es true.',
  inputSchema: z.object({
    year: z.number().int(),
    id: z.string(),
    open: z.boolean(),
    confirm: z.boolean().optional(),
    dry_run: dryRun,
  }),
}, async (input) => {
  try { return ok(await setAwardCategoryOpen(input)); } catch (error) { return fail(error); }
});

server.registerTool('upload_image', {
  description: 'Sube una imagen local (WebP, JPEG, PNG o AVIF, ≤ 3 MB) con el token de admin. dry_run por defecto es true.',
  inputSchema: z.object({
    file_path: z.string().describe('Ruta absoluta local de la imagen (WebP, JPEG, PNG o AVIF, ≤ 3 MB).'),
    folder: z.enum(['posts', 'categories', 'nominees']).default('posts'),
    dry_run: dryRun,
  }),
}, async (input) => {
  try { return ok(await uploadImage(input)); } catch (error) { return fail(error); }
});

server.registerTool('delete_image', {
  description: 'Borra una imagen del bucket si ningún post, borrador o categoría la usa. dry_run por defecto es true.',
  inputSchema: z.object({
    url_or_path: z.string(),
    confirm: z.literal(true),
    dry_run: dryRun,
  }),
}, async (input) => {
  try { return ok(await deleteImage(input)); } catch (error) { return fail(error); }
});

const transport = new StdioServerTransport();
await server.connect(transport);
