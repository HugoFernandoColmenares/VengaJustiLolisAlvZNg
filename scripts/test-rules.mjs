/**
 * Corre las pruebas de reglas con el emulador de Firestore.
 * firebase-tools 15 exige Java 21+. Si `java` del PATH es más viejo, busca un JDK 21+ instalado.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { delimiter, join } from 'node:path';

const javaName = process.platform === 'win32' ? 'java.exe' : 'java';

function javaMajor(bin) {
  const result = spawnSync(bin, ['-version'], { encoding: 'utf8' });
  const text = `${result.stderr ?? ''}${result.stdout ?? ''}`;
  const match = /version "(\d+)(?:\.(\d+))?/.exec(text);
  if (!match) return 0;
  const major = Number(match[1]);
  return major === 1 ? Number(match[2] ?? 0) : major;
}

function windowsJdks() {
  const roots = [
    'C:\\Program Files\\Java',
    'C:\\Program Files\\Eclipse Adoptium',
    'C:\\Program Files\\Microsoft',
    'C:\\Program Files\\Amazon Corretto',
    'C:\\Program Files\\JavaSoft',
  ];
  const found = [];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const name of readdirSync(root)) {
      const bin = join(root, name, 'bin', javaName);
      if (existsSync(bin)) found.push(bin);
    }
  }
  return found;
}

function unixJdks() {
  const roots = ['/usr/lib/jvm', '/usr/local/lib/jvm', '/Library/Java/JavaVirtualMachines'];
  const found = [];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const name of readdirSync(root)) {
      const home = join(root, name);
      const direct = join(home, 'bin', javaName);
      const mac = join(home, 'Contents', 'Home', 'bin', javaName);
      if (existsSync(direct)) found.push(direct);
      else if (existsSync(mac)) found.push(mac);
    }
  }
  return found;
}

function pickJava() {
  const current = javaMajor('java');
  if (current >= 21) return { bin: 'java', major: current, home: process.env.JAVA_HOME ?? '' };

  const candidates = [];
  if (process.env.JAVA_HOME) candidates.push(join(process.env.JAVA_HOME, 'bin', javaName));
  candidates.push(...(process.platform === 'win32' ? windowsJdks() : unixJdks()));

  let best = null;
  for (const bin of candidates) {
    if (!existsSync(bin)) continue;
    const major = javaMajor(bin);
    if (major >= 21 && (!best || major > best.major)) {
      best = { bin, major, home: join(bin, '..', '..') };
    }
  }
  return best;
}

const picked = pickJava();
if (!picked) {
  console.error('firebase-tools necesita Java 21 o superior para el emulador de Firestore.');
  console.error('Instala un JDK 21+ y deja java en el PATH, o define JAVA_HOME.');
  process.exit(1);
}

const env = { ...process.env };
if (picked.bin !== 'java') {
  env.JAVA_HOME = picked.home;
  env.PATH = `${join(picked.home, 'bin')}${delimiter}${env.PATH ?? ''}`;
  console.log(`Usando Java ${picked.major} en ${picked.home}`);
}

const firebaseBin = join('node_modules', 'firebase-tools', 'lib', 'bin', 'firebase.js');
const vitestBin = join('node_modules', 'vitest', 'vitest.mjs');
const command = `"${process.execPath}" "${vitestBin}" run --config vitest.rules.config.ts`;
const result = spawnSync(process.execPath, [
  firebaseBin,
  'emulators:exec',
  '--only', 'firestore',
  '--project', 'demo-vengajusti',
  command,
], { stdio: 'inherit', env });

process.exit(result.status ?? 1);
