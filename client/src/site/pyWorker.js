/*
 * Python у браузері для демо «Спробуй сам» (курс Python). Окремий потік: нескінченний цикл не вішає сторінку,
 * а головний потік просто зупиняє worker за таймаутом. Pyodide лежить поруч із сайтом (/pyodide/, scripts/copy-pyodide.mjs).
 * Повідомлення: { code, stdin } → { type: 'ready' } один раз після завантаження, далі { type: 'done', out, error }.
 */
let py = null;

async function boot() {
  const url = '/pyodide/pyodide.mjs';
  const { loadPyodide } = await import(/* @vite-ignore */ url);
  py = await loadPyodide({ indexURL: '/pyodide/' });
  self.postMessage({ type: 'ready' });
}

const booting = boot().catch((e) => self.postMessage({ type: 'fail', error: String(e?.message || e) }));

self.onmessage = async (e) => {
  await booting;
  if (!py) return;
  const { code, stdin = '' } = e.data;
  const out = [];
  const lines = String(stdin).split('\n');
  py.setStdout({ batched: (s) => out.push(s) });
  py.setStderr({ batched: (s) => out.push(s) });
  py.setStdin({ stdin: () => (lines.length ? lines.shift() : undefined) });
  try {
    await py.runPythonAsync(code);
    self.postMessage({ type: 'done', out: out.join('\n') });
  } catch (err) {
    // Python-помилка: показуємо лише останній рядок («NameError: name 'x' is not defined»), як у справжньому Python
    const msg = String(err?.message || err).trim().split('\n').filter(Boolean).pop();
    self.postMessage({ type: 'done', out: out.join('\n'), error: msg });
  }
};
