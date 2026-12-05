import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { getAccount, getPost, listAwardCategories, listCharacters, listPosts, loreSummary } from './read.mjs';

const server = new McpServer({ name: 'vengajusti', version: '1.0.0' });

function ok(data) {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}

function fail(error) {
  const message = error instanceof Error ? error.message : 'No se pudo leer.';
  return { isError: true, content: [{ type: 'text', text: message }] };
}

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

const transport = new StdioServerTransport();
await server.connect(transport);
