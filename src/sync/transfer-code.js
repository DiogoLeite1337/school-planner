/* Phone ↔ computer: the code and its key.

   Phone ↔ computer on the same Wi-Fi (School Planner app only)
   One device shows a code, the other connects to it — either way round:
   - The phone shows the code and the computer connects: works even when the computer's firewall blocks
     incoming connections (phones accept them, and the computer only connects out). Recommended.
   - The computer shows the code and the phone scans it: as before (needs port 47613 open on the computer).
   The code is 10 letters/digits (about 50 bits). PBKDF2 (150 000 rounds) turns it into the AES-256 key that
   encrypts the data and into the secret path the host answers. The host serves only for 10 minutes.
   QR content:  sp2|<ip>:<port>,…|<CODE>          (v10.8 and older: sp1|<ip>:<port>|<token>|<key>) */
const TR = { session: null, timer: null };
const TR_PORT = 47613; // fixed, so a firewall rule can allow it once (Rust falls back to any free port if it is taken)
const TR_ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0/O, 1/I/L — easy to read and type
const b64url = bytes => bytesToB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = s => b64ToBytes(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));

async function trKey(raw) {
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function trSeal(obj, key) {
  const { iv, ct } = await aesEncrypt(key, await gzipBytes(new TextEncoder().encode(JSON.stringify(obj))));
  return JSON.stringify({ format: 'school-planner-transfer', v: 1, iv: bytesToB64(iv), data: bytesToB64(ct) });
}

async function trOpen(text, key) {
  const d = JSON.parse(text);
  if (d.format !== 'school-planner-transfer') throw new Error('not a School Planner package');
  return JSON.parse(new TextDecoder().decode(await gunzipBytes(await aesDecrypt(key, b64ToBytes(d.iv), b64ToBytes(d.data)))));
}

/* ---------- the short code ---------- */
function trNewCode() {
  const r = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(r, b => TR_ALPHA[b % TR_ALPHA.length]).join('');
}

/* typed codes: spaces, dashes and lower case are fine */
function trCleanCode(s) {
  return String(s || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

const trCodeOk = c => c.length === 10 && [...c].every(ch => TR_ALPHA.includes(ch));
const trShowCode = c => c.slice(0, 5) + '-' + c.slice(5);

async function trDerive(code) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('school-planner-transfer-v2'), iterations: 150000 },
      base,
      512,
    ),
  );
  return { key: await trKey(bits.slice(0, 32)), token: b64url(bits.slice(32, 50)) };
}

/* host addresses: “192.168.1.23”, “192.168.1.23:47613”, several separated by commas */
function trHosts(s) {
  return String(s || '')
    .split(/[,\s]+/)
    .map(h =>
      h
        .trim()
        .replace(/^https?:\/\//i, '')
        .replace(/\/.*$/, ''),
    )
    .filter(Boolean)
    .map(h => (/:\d+$/.test(h) ? h : h + ':' + TR_PORT))
    .filter(h => /^[\w.-]+:\d{2,5}$/.test(h));
}

/* QR text or pasted text → { hosts, token, key } (key: CryptoKey) */
async function trParse(text) {
  const s = String(text || '').trim();
  let m = s.match(/^sp2\|([^|]+)\|([A-Za-z0-9-]{10,12})$/);
  if (m) {
    const code = trCleanCode(m[2]);
    if (!trCodeOk(code)) return null;
    return { hosts: trHosts(m[1]), ...(await trDerive(code)) };
  }
  m = s.match(/^sp1\|([^|]+)\|([A-Za-z0-9_-]{16,})\|([A-Za-z0-9_-]{40,})$/);
  if (m) return { hosts: m[1].split(','), token: m[2], key: await trKey(unb64url(m[3])) };
  return null;
}

const trLooksLikeCode = v => /^sp[12]\|/.test(String(v || '').trim());

async function qrSvg(text) {
  const qr = (await loadLib('qrcode'))(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(),
    q = 4,
    s = n + q * 2;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

const trOther = () => (IS_ANDROID ? t('the computer') : t('the other device'));
