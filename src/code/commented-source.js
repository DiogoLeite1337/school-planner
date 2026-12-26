/* The project of a student with the comments inside */
const LINE_COMMENT = {
  sql: '--',
  haskell: '--',
  lua: '--',
  matlab: '%',
  erlang: '%',
  clojure: ';;',
  x86asm: ';',
  vbscript: "'",
  fortran: '!',
};

function codeComment(lang, s) {
  if (lang === 'xml' || lang === 'markdown') return `<!-- >>> ${s.replace(/--+/g, '-')} -->`;
  if (lang === 'css') return `/* >>> ${s.replace(/\*\//g, '* /')} */`;
  return `${LINE_COMMENT[lang] || (HASH_COMMENTS.includes(lang) ? '#' : '//')} >>> ${s.replace(/\*\//g, '* /').replace(/\\u/g, '\\ u')}`; // \u would be read by Java even in a comment
}

/* comments under their lines, remark and points on top; line breaks of the file stay as they are */
function commentedSource(file, ents, top = []) {
  const nl = file.text.includes('\r\n') ? '\r\n' : '\n',
    lang = langOf(file.name),
    out = [];
  const put = (s, ind) =>
    String(s)
      .split('\n')
      .forEach(x => {
        if (x.trim()) out.push(ind + codeComment(lang, x.trim()));
      });
  const lines = crOrig(file);
  top.forEach(s => put(s, ''));
  lines.forEach((l, i) => {
    out.push(l);
    ents
      .filter(e => e.n === i + 1)
      .forEach(e => put(e.s ? `"${crShort(e.s, 60)}"${e.note ? ': ' + e.note : ''}` : e.note, l.match(/^\s*/)[0]));
  });
  return out.join(nl);
}

const W1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';

/* in the encoding the file had: UTF-8 (with its mark, if any), UTF-16 or the old Windows one */
function encodeLike(text, old) {
  const wide = utf16Mark(old);
  if (wide) {
    const out = new DataView(new ArrayBuffer(2 * text.length + 2));
    ['\ufeff', ...text.split('')].forEach((c, i) => out.setUint16(2 * i, c.charCodeAt(0), wide === 'le'));
    return new Uint8Array(out.buffer);
  }
  let utf = true;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(old);
  } catch {
    utf = false;
  }
  if (utf) {
    const b = new TextEncoder().encode(text);
    if (old[0] !== 0xef || old[1] !== 0xbb || old[2] !== 0xbf) return b;
    const o = new Uint8Array(b.length + 3);
    o.set([0xef, 0xbb, 0xbf]);
    o.set(b, 3);
    return o;
  }
  return Uint8Array.from([...text], ch => {
    const c = ch.codePointAt(0),
      k = W1252.indexOf(ch);
    return k >= 0 ? 0x80 + k : c < 256 ? c : ch === '“' || ch === '”' ? 34 : 63;
  });
}

/* files of one project: { name, data }; a .umz stays a .umz with everything Unimozer put in it */
async function crCodeFiles(r, p, ents, raw) {
  const st = projState(r, p.name),
    out = [];
  const has = f => crEntries(st, f.path).length;
  const first = p.files.find(has) || p.files[0];
  const top = [hasPoints(st.points) ? t('Points: {n}', { n: pointsText(r, st) }) : '', (st.remark || '').trim()].filter(Boolean);
  const change = (f, old) => {
    const e = crEntries(st, f.path),
      h = f === first ? top : [];
    return e.length || h.length ? encodeLike(commentedSource(f, e, h), old) : old;
  };
  const packs = new Map();
  p.files.forEach(f => {
    const k = f.src.umz;
    if (k == null) return;
    if (!packs.has(k)) packs.set(k, []);
    packs.get(k).push(f);
  });
  for (const [k, files] of packs) {
    const outer = k ? ents.find(e => e.name === k) : null,
      name = k ? k.split('/').pop() : r.fileName;
    if (files[0].broken) {
      out.push({ name, data: await zipRead(outer) });
      continue;
    }
    const parts = [];
    for (const e of k ? zipList(await zipRead(outer)) : ents) {
      if (isJunkPath(e.name)) continue;
      const f = files.find(x => x.src.entry === e.name);
      const old = e.dir ? new Uint8Array(0) : await zipRead(e);
      parts.push({ name: e.name, data: f ? change(f, old) : old });
    }
    out.push({ name, data: new Uint8Array(await zipStore(parts).arrayBuffer()) });
  }
  for (const f of p.files.filter(x => x.src.umz == null)) {
    const e = f.src.entry && ents.find(x => x.name === f.src.entry);
    const seg = (f.src.entry || f.name).split('/').filter(Boolean);
    out.push({
      name: seg.slice(Math.min(r.level === 'auto' ? 1 : +r.level || 1, seg.length - 1)).join('/'),
      data: change(f, e ? await zipRead(e) : raw),
    });
  }
  return out;
}

async function crSaveCode(ps) {
  const r = curReview();
  const blob = await getBlob(r.fileId);
  if (!blob) {
    toast(t('The file is not on this device yet.'));
    return;
  }
  const raw = new Uint8Array(await blob.arrayBuffer()),
    ents = isSrc(r.fileName) ? [] : zipList(raw);
  const all = [],
    used = new Set();
  for (const p of ps) {
    let dir = cpFileName(projName(r, p));
    const b = dir;
    for (let i = 2; used.has(dir.toLowerCase()); i++) dir = `${b} (${i})`;
    used.add(dir.toLowerCase());
    (await crCodeFiles(r, p, ents, raw)).forEach(f => all.push({ dir, ...f }));
  }
  if (all.length === 1) {
    const f = all[0],
      n = f.name.split('/').pop();
    const own = normName(n.replace(/\.[^.]+$/, ''));
    await downloadBlob(
      new Blob([f.data], { type: 'application/octet-stream' }),
      cpFileName(own.includes(normName(f.dir)) ? n : `${f.dir} - ${n}`),
    );
    return;
  }
  const seen = new Set();
  await downloadBlob(
    zipStore(
      all.map(f => {
        let n = `${f.dir}/${f.name}`;
        for (let i = 2; seen.has(n.toLowerCase()); i++) n = `${f.dir}/${i}/${f.name}`;
        seen.add(n.toLowerCase());
        return { name: n, data: f.data };
      }),
    ),
    cpFileName(ps.length === 1 ? projName(r, ps[0]) : r.title) + '.zip',
  );
}

A.cpCode = () => crSaveCode(cpProjects(curReview()));
