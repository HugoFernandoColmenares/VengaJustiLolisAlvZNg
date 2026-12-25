/**
 * Humo del build de producción: la CSP tiene que permitir el script de beasties
 * y apis.google.com, y la hoja global no puede quedarse en media="print".
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';

const root = 'dist/vengajusti/browser';
const htmlPath = join(root, 'index.html');

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!existsSync(htmlPath)) fail('Falta dist/vengajusti/browser/index.html. Corre npm run build primero.');

const html = readFileSync(htmlPath, 'utf8');
const csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '';
if (!csp) fail('El index.html publicado no trae CSP.');
if (/script-src[^;]*'unsafe-inline'/.test(csp)) fail('script-src no debe usar unsafe-inline.');
if (!csp.includes('https://apis.google.com')) fail('La CSP no permite https://apis.google.com.');

const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
if (!inline.length) fail('El build de producción no trae el script en línea de beasties.');
for (const script of inline) {
  const hash = `sha256-${createHash('sha256').update(script).digest('base64')}`;
  if (!csp.includes(`'${hash}'`)) {
    fail(`La CSP no incluye el hash del script en línea: ${hash}`);
  }
}

const styles = /href="(styles-[^"]+\.css)"[^>]*media="print"/.exec(html)
  ?? /media="print"[^>]*href="(styles-[^"]+\.css)"/.exec(html);
if (!styles) fail('No encontré la hoja global en media="print". ¿Cambió beasties?');

function findBrowser() {
  const named = [
    process.env.CHROME_PATH,
    process.env.EDGE_PATH,
    'google-chrome',
    'google-chrome-stable',
    'chromium',
    'chromium-browser',
    'msedge',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  for (const bin of named) {
    if (bin.includes('\\') || bin.includes('/')) {
      if (existsSync(bin)) return bin;
      continue;
    }
    const probe = spawnSync(bin, ['--version'], { encoding: 'utf8' });
    if (probe.status === 0) return bin;
  }
  return null;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(error => error ? reject(error) : resolve(port));
    });
    server.on('error', reject);
  });
}

async function waitFor(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch { /* still booting */ }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  fail(`No respondió ${url}`);
}

const browser = findBrowser();
if (!browser) {
  console.log('CSP estática OK. No hay Chrome/Edge para comprobar media="all" en vivo.');
  process.exit(0);
}

const port = await freePort();
const server = spawn(process.execPath, ['scripts/serve-dist.mjs'], {
  env: { ...process.env, PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe'],
});

const url = `http://127.0.0.1:${port}/VengaJustiLolisAlvZNg/`;
try {
  await waitFor(url);
  const dumped = spawnSync(browser, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--disable-extensions',
    `--virtual-time-budget=8000`,
    '--dump-dom',
    url,
  ], { encoding: 'utf8', timeout: 30000, maxBuffer: 10 * 1024 * 1024 });
  if (dumped.status !== 0) {
    fail(`El navegador sin cabeza falló: ${dumped.stderr || dumped.stdout || dumped.status}`);
  }
  const dom = dumped.stdout;
  if (/styles-[^"]+\.css"[^>]*media="print"/.test(dom) || /media="print"[^>]*styles-[^"]+\.css/.test(dom)) {
    fail('La hoja global sigue en media="print". El script de beasties no corrió.');
  }
  if (!/styles-[^"]+\.css/.test(dom)) fail('El DOM no incluye la hoja global.');
  if (/media="print"/.test(dom) && /data-beasties-media/.test(dom)) {
    fail('beasties dejó data-beasties-media: el script en línea no se ejecutó.');
  }
  console.log(`Humo OK: CSP, hash y hoja global en ${url}`);
} finally {
  server.kill();
}
