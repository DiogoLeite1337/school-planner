/* Offline libraries (Excel, Word, PDF, formulas …): unpacked when they are first needed. Nothing is ever loaded from the internet. */
const LIB_GLOBAL = {
  fflate: () => window.fflate,
  hljs: () => window.hljs,
  qrcode: () => window.qrcode,
  jsqr: () => window.jsQR,
  xlsx: () => window.XLSX,
  mammoth: () => window.mammoth,
  pdfmake: () => window.pdfMake,
  pdffonts: () => (window.pdfMake?.vfs && Object.keys(window.pdfMake.vfs).length ? window.pdfMake : null),
  katex: () => window.katex,
  pdfread: () => window.pdfjsLib,
  pdfwork: () => window.pdfjsWorker,
  scratch: () => window.ScratchBlocks,
};

const libCache = {};

async function b64ToBuffer(b64) {
  try {
    return await (await fetch('data:application/octet-stream;base64,' + b64)).arrayBuffer();
  } catch {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
}

async function libFile(name) {
  const r = await fetch(`lib/${name}.bin`).catch(() => null);
  return r?.ok ? r.arrayBuffer() : null;
}

/* Offline first: every library is packed into this file (gzip + base64 in <script type="application/gzip" id="lib-…">)
   and only unpacked the first time a feature needs it, so start-up stays fast. In the app they are files of their own (lib/….bin).
   fflate is not packed: it unpacks the others where the browser cannot (older Linux WebKit). */
async function unpackLib(name) {
  if (name === 'fflate') return document.getElementById('lib-fflate')?.textContent || null;
  let el = document.getElementById('lib-' + name);
  if (!el && document.readyState === 'loading') {
    await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));
    el = document.getElementById('lib-' + name);
  }
  const buf = el ? await b64ToBuffer(el.textContent.trim()) : IS_APP ? await libFile(name) : null;
  if (!buf) return null;
  if (typeof DecompressionStream === 'undefined')
    return new TextDecoder().decode((await loadLib('fflate')).gunzipSync(new Uint8Array(buf)));
  return await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

const katexCssCache = { css: null };

async function katexCss() {
  if (katexCssCache.css == null) {
    try {
      katexCssCache.css = (await unpackLib('katexcss')) || '';
    } catch {
      katexCssCache.css = '';
    }
  }
  return katexCssCache.css;
}

/* The policy of the page (index.html) allows no script text put in later, only its own scripts and blobs made here */
function runScriptText(code) {
  return new Promise((res, rej) => {
    const s = document.createElement('script'),
      url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const end = fn => () => {
      URL.revokeObjectURL(url);
      s.remove();
      fn();
    };
    s.onload = end(res);
    s.onerror = end(() => rej(new Error('script blocked')));
    s.src = url;
    document.head.appendChild(s);
  });
}

function loadLib(name) {
  const got = LIB_GLOBAL[name];
  if (got()) return Promise.resolve(got());
  if (libCache[name]) return libCache[name];
  libCache[name] = (async () => {
    if (name === 'katex' && !document.querySelector('style[data-katex]')) {
      const css = await katexCss();
      if (css) {
        const st = document.createElement('style');
        st.dataset.katex = '1';
        st.textContent = css;
        document.head.appendChild(st);
      }
    }
    try {
      const code = await unpackLib(name);
      if (code) {
        await runScriptText(code);
        if (got()) return got();
      }
    } catch (e) {
      console.warn('offline library', name, e);
    }
    libCache[name] = null;
    throw new Error(t('This part of the planner could not be started. Close the planner and open it again.'));
  })();
  return libCache[name];
}

/* reads PDF files; its second half runs in the page too, a worker is not possible in a single file */
async function loadPdfReader() {
  await loadLib('pdfwork');
  return loadLib('pdfread');
}

async function loadPdfMake() {
  await loadLib('pdfmake');
  await loadLib('pdffonts');
  return window.pdfMake;
}
