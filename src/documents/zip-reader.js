/* Reads big .zip files entry by entry.

   Lazy zip reader (lists entries without unpacking; reads one entry on demand).
   Used for class hand-ins (.zip, .umz, .sb3) that can be large. */
const CP850 =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0'; // names in zips made by the Windows Explorer

function zipList(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--)
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error(t('Not a valid zip file'));
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = [];
  const utf = new TextDecoder('utf-8');
  for (let n = 0; n < count && p + 46 <= u8.length; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const flags = dv.getUint16(p + 8, true),
      method = dv.getUint16(p + 10, true),
      csize = dv.getUint32(p + 20, true),
      usize = dv.getUint32(p + 24, true),
      nlen = dv.getUint16(p + 28, true),
      xlen = dv.getUint16(p + 30, true),
      clen = dv.getUint16(p + 32, true),
      lho = dv.getUint32(p + 42, true);
    const raw = u8.subarray(p + 46, p + 46 + nlen);
    let name;
    if (flags & 0x800) name = utf.decode(raw);
    else {
      try {
        name = new TextDecoder('utf-8', { fatal: true }).decode(raw);
      } catch {
        name = Array.from(raw, c => (c < 128 ? String.fromCharCode(c) : CP850[c - 128])).join('');
      }
    }
    out.push({ name: name.replace(/\\/g, '/'), method, csize, usize, lho, flags, dir: name.endsWith('/'), u8, dv });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

async function zipRead(e) {
  if (e.flags & 1) throw new Error(t('Encrypted zip entries cannot be opened'));
  const lnlen = e.dv.getUint16(e.lho + 26, true),
    lxlen = e.dv.getUint16(e.lho + 28, true);
  const start = e.lho + 30 + lnlen + lxlen;
  const raw = e.u8.subarray(start, start + e.csize);
  if (e.method === 0) return raw.slice();
  if (e.method === 8) return inflateRaw(raw);
  throw new Error(t('Unsupported zip compression'));
}

/* A zip with zips in it (one per student, as Teams, Moodle or a network folder give them): every inner zip counts as a folder.
   → { entries, nested, bad: [{ name, why: 'locked' | 'format' | 'broken' }] } */
async function zipDeep(u8, pre = '', depth = 3) {
  const out = { entries: [], nested: false, bad: [] };
  for (const e of zipList(u8)) {
    const name = pre + e.name;
    if (e.dir || isJunkPath(e.name)) continue;
    if (e.flags & 1) out.bad.push({ name, why: 'locked' });
    else if (OTHER_ZIP.test(name)) out.bad.push({ name, why: 'format' });
    else if (/\.zip$/i.test(name) && depth)
      try {
        const inner = await zipDeep(await zipRead(e), name.replace(/\.zip$/i, '') + '/', depth - 1);
        out.entries.push(...inner.entries);
        const locked = !inner.entries.length && inner.bad.length && inner.bad.every(b => b.why === 'locked');
        out.bad.push(...(locked ? [{ name, why: 'locked' }] : inner.bad)); // the whole zip of a student: its name says more
        out.nested = true;
      } catch {
        out.bad.push({ name, why: 'broken' });
      }
    else out.entries.push({ ...e, name });
  }
  return out;
}

const OTHER_ZIP = /\.(rar|7z|tar|gz|tgz)$/i;

/* says which files are missing now, and what to do about it */
function tellUnread(bad) {
  const names = why => {
    const l = bad.filter(b => b.why === why).map(b => b.name.split('/').slice(-2).join('/'));
    return l.slice(0, 4).join(', ') + (l.length > 4 ? ` … (${l.length})` : '');
  };
  const say = [
    ['locked', x => t('Protected with a password: {x}. Ask for it again without one.', { x })],
    ['format', x => t('{x}: only .zip can be opened here. Unpack it and drop the folder.', { x })],
    ['broken', x => t('Damaged, it cannot be opened: {x}', { x })],
  ];
  /* one message: of many at the same time only the last ones would stay on the screen */
  const text = say.map(([why, f]) => names(why) && f(names(why))).filter(Boolean);
  if (text.length) toast(text.join(' '), { ms: 12000 });
}

async function zipText(e) {
  const b = await zipRead(e);
  return decodeText(b);
}

/* Notepad's “Unicode”: 'le' | 'be' (which half of a letter comes first), '' = something else */
const utf16Mark = u8 => (u8[0] === 0xff && u8[1] === 0xfe ? 'le' : u8[0] === 0xfe && u8[1] === 0xff ? 'be' : '');

function decodeText(u8) {
  const wide = utf16Mark(u8);
  if (wide) return new TextDecoder('utf-16' + wide).decode(u8);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(u8);
  } catch {
    return new TextDecoder('windows-1252').decode(u8);
  }
}

const isJunkPath = p =>
  p.split('/').some(s => s.toLowerCase() === '__macosx' || s.startsWith('.')) || /(^|\/)(thumbs\.db|desktop\.ini)$/i.test(p);
