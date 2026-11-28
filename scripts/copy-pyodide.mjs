/*
 * Python у браузері (демо на сторінці курсу Python): файли Pyodide кладемо поруч із сайтом,
 * щоб не тягнути їх зі сторонніх CDN (CSP дозволяє скрипти лише з нашого домену).
 * Запускається перед збіркою; тека client/public/pyodide не комітиться.
 */
import { copyFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const from = path.join(root, 'node_modules', 'pyodide');
const to = path.join(root, 'client', 'public', 'pyodide');
const FILES = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'];

mkdirSync(to, { recursive: true });
for (const f of FILES) {
  const src = path.join(from, f);
  const dst = path.join(to, f);
  if (existsSync(dst) && statSync(dst).size === statSync(src).size) continue;
  copyFileSync(src, dst);
}
console.log('pyodide: ready in client/public/pyodide');
