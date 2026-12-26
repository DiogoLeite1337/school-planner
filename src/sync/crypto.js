/* Password for backups and the sync folder (AES-256).

   Password protection for backups (WebCrypto, nothing leaves the browser)
   PBKDF2-SHA-256 (600 000 rounds, older backups keep their own number) → AES-GCM 256. Data is gzip-compressed before it is encrypted.
   - JSON container: { format: 'school-planner-encrypted', v: 1, kdf: { name, hash, iter, salt }, iv, gz, data }
     carries its own salt, so it opens on any computer with the password alone.
   - Binary files in the backup folder: 'SPENC1' + iv(12) + ciphertext, keyed like the folder's planner-data.
   The derived key is kept in this browser (IndexedDB, not extractable) so automatic backups need no typing. */
const ENC_FORMAT = 'school-planner-encrypted',
  ENC_ITER = 600000,
  ENC_MAGIC = 'SPENC1';

let cryptKey = null; // CryptoKey for S.settings.crypt
const hasCrypto = () => !!window.crypto?.subtle;
const cryptOn = () => !!(S.settings.crypt && cryptKey);
/* a password is set, but this device does not know it yet: no backup may be written, it would be readable */
const cryptLocked = () => !!S.settings.crypt && !cryptKey;

function bytesToB64(bytes) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(s);
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function gzipBytes(bytes) {
  if (typeof CompressionStream === 'undefined') return (await loadLib('fflate')).gzipSync(bytes);
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}

async function gunzipBytes(bytes) {
  if (typeof DecompressionStream === 'undefined') return (await loadLib('fflate')).gunzipSync(bytes);
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

async function deriveKey(password, salt, iter = ENC_ITER) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function aesEncrypt(key, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  return { iv, ct };
}

async function aesDecrypt(key, iv, ct) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct));
}

async function loadCryptKey() {
  try {
    if (S.settings.crypt) cryptKey = (await store.get('kv', 'cryptKey')) || null;
  } catch {
    cryptKey = null;
  }
}

/* text → encrypted container (JSON string) */
async function encryptText(text, key = cryptKey, c = S.settings.crypt, meta = {}) {
  const { iv, ct } = await aesEncrypt(key, await gzipBytes(new TextEncoder().encode(text)));
  return JSON.stringify({
    format: ENC_FORMAT,
    v: 1,
    app: 'school-planner',
    created: new Date().toISOString(),
    device: deviceId(),
    changed: lastLocalChange(),
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iter: c.iter, salt: c.salt },
    hint: c.hint || '',
    ...meta,
    iv: bytesToB64(iv),
    gz: true,
    data: bytesToB64(ct),
  });
}

const isEncrypted = d => d && typeof d === 'object' && d.format === ENC_FORMAT && d.data && d.iv && d.kdf;

/* container → text; uses this browser's key when the salt matches, otherwise asks for the password */
async function decryptContainer(d, { title } = {}) {
  const tryKey = async key => {
    const plain = await aesDecrypt(key, b64ToBytes(d.iv), b64ToBytes(d.data));
    return new TextDecoder().decode(d.gz ? await gunzipBytes(plain) : plain);
  };
  if (cryptKey && S.settings.crypt?.salt === d.kdf.salt) {
    try {
      return { text: await tryKey(cryptKey), key: cryptKey };
    } catch {}
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const pw = await askPassword({ title: title || t('Password-protected backup'), hint: d.hint, wrong: attempt > 0 });
    if (pw == null) return null;
    try {
      const key = await deriveKey(pw, b64ToBytes(d.kdf.salt), d.kdf.iter || ENC_ITER);
      return { text: await tryKey(key), key };
    } catch {}
  }
  toast(t('Wrong password.'));
  return null;
}

async function encryptBlob(blob, key = cryptKey) {
  const { iv, ct } = await aesEncrypt(key, new Uint8Array(await blob.arrayBuffer()));
  return new Blob([ENC_MAGIC, iv, ct], { type: 'application/octet-stream' });
}

async function decryptBlob(blob, key, type = '') {
  const buf = new Uint8Array(await blob.arrayBuffer());
  if (new TextDecoder().decode(buf.subarray(0, 6)) !== ENC_MAGIC) return blob;
  return new Blob([await aesDecrypt(key, buf.subarray(6, 18), buf.subarray(18))], { type });
}

function askPassword({ title, hint, wrong, confirm } = {}) {
  return new Promise(res => {
    let done = false;
    const m = modal({
      title,
      size: 'sm',
      body: `<form class="stack" autocomplete="off" data-pwf>${wrong ? `<div class="callout danger">${icon('alert', 'sm')}<div>${t('Wrong password — try again.')}</div></div>` : ''}
      <div class="field"><label>${t('Password')}</label><input type="password" data-pw autocomplete="current-password" required></div>
      ${
        confirm
          ? `<div class="field"><label>${t('Repeat the password')}</label><input type="password" data-pw2 autocomplete="new-password" required></div>
      <div class="field"><label>${t('Reminder (optional, not secret)')}</label><input data-hint maxlength="80" placeholder="${t('e.g. the name of my first school')}"></div>`
          : hint
            ? `<div class="hint">${t('Reminder')}: ${esc(hint)}</div>`
            : ''
      }
      </form>`,
      foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-ok>${t('OK')}</button>`,
      onClose: () => {
        if (!done) res(null);
      },
    });
    const go = () => {
      const pw = $('[data-pw]', m.root).value;
      if (confirm) {
        if (pw.length < 8) return toast(t('Use at least 8 characters.'));
        if (pw !== $('[data-pw2]', m.root).value) return toast(t('The two passwords are not the same.'));
      }
      if (!pw) return;
      done = true;
      m.close('ok');
      res(confirm ? { pw, hint: $('[data-hint]', m.root).value.trim() } : pw);
    };
    $('[data-ok]', m.root).onclick = go;
    $('[data-pwf]', m.root).onsubmit = e => {
      e.preventDefault();
      go();
    };
    focusSoon(m, () => $('[data-pw]', m.root));
  });
}

A.setBackupPassword = async () => {
  if (!hasCrypto()) return toast(t('This browser cannot encrypt. Use a current Chrome, Edge, Firefox or Safari.'));
  const had = !!S.settings.crypt;
  if (
    had &&
    !(await confirmBox(t('Set a new password? New backups use the new password; older backup files still need the old one.'), {
      ok: t('Continue'),
      danger: false,
    }))
  )
    return;
  const r = await askPassword({ title: had ? t('New backup password') : t('Protect backups with a password'), confirm: true });
  if (!r) return;
  /* documents that are only in the folder, locked with the old password: get them while it is still known */
  for (const f of S.files) await getBlob(f.id).catch(() => {});
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(r.pw, salt);
  const check = await aesEncrypt(key, new TextEncoder().encode('school-planner-ok'));
  S.settings.crypt = {
    salt: bytesToB64(salt),
    iter: ENC_ITER,
    hint: r.hint,
    check: { iv: bytesToB64(check.iv), ct: bytesToB64(check.ct) },
    epoch: (S.settings.crypt?.epoch || 0) + 1,
    since: new Date().toISOString(),
  };
  cryptKey = key;
  await store.put('kv', 'cryptKey', key);
  commit();
  toast(t('Backups are now protected with your password. Keep it safe — without it a backup cannot be opened.'), { ms: 8000 });
  if (typeof writeFolderBackup === 'function' && backupDir) writeFolderBackup();
};

A.removeBackupPassword = async () => {
  if (
    !(await confirmBox(t('Stop protecting backups with a password? New backups will be readable by anyone who has the file.'), {
      ok: t('Stop protecting'),
      danger: true,
    }))
  )
    return;
  S.settings.crypt = null;
  cryptKey = null;
  await store.del('kv', 'cryptKey');
  commit();
  toast(t('New backups are no longer encrypted.'));
  if (typeof writeFolderBackup === 'function' && backupDir) writeFolderBackup();
};

/* check that the stored key still matches (e.g. after restoring an old backup with another password) */
async function cryptSelfCheck() {
  const c = S.settings.crypt;
  if (!c) {
    cryptKey = null;
    return true;
  }
  if (!cryptKey) return false;
  try {
    await aesDecrypt(cryptKey, b64ToBytes(c.check.iv), b64ToBytes(c.check.ct));
    return true;
  } catch {
    cryptKey = null;
    return false;
  }
}

A.unlockBackups = async () => {
  const c = S.settings.crypt;
  if (!c) return;
  for (let i = 0; i < 5; i++) {
    const pw = await askPassword({ title: t('Enter your backup password'), hint: c.hint, wrong: i > 0 });
    if (pw == null) return;
    const key = await deriveKey(pw, b64ToBytes(c.salt), c.iter);
    try {
      await aesDecrypt(key, b64ToBytes(c.check.iv), b64ToBytes(c.check.ct));
      cryptKey = key;
      await store.put('kv', 'cryptKey', key);
      toast(t('Backups unlocked'));
      if (folderHold?.password) folderHold = null;
      if (backupDir) {
        const r = await checkFolderNewer();
        if (r === false || r === 'merged' || r === 'loaded') writeFolderBackup();
      }
      rerender();
      return;
    } catch {}
  }
};
