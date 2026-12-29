/* “Take photo” on phones and tablets: the board, the copy of a student. The picture is made smaller (a page stays easy to read, the backup
   small) and loses what the camera wrote into it, like the place. */
const PHOTO_MAX = 2200;

function takePhoto(use) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.setAttribute('capture', 'environment');
  inp.onchange = async () => {
    if (inp.files[0]) await use(await smallerPhoto(inp.files[0]));
  };
  inp.click();
}

async function smallerPhoto(file) {
  const at = `${t('Photo')} ${todayISO()} ${hm(nowMins()).replace(':', '.')}`,
    used = new Set(S.files.map(f => f.name));
  let name = at;
  for (let i = 2; used.has(name + '.jpg'); i++) name = `${at} (${i})`;
  try {
    const b = await createImageBitmap(file, { imageOrientation: 'from-image' }),
      k = Math.min(1, PHOTO_MAX / Math.max(b.width, b.height)),
      c = document.createElement('canvas');
    c.width = Math.round(b.width * k);
    c.height = Math.round(b.height * k);
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    b.close();
    const out = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    if (out) return new File([out], name + '.jpg', { type: 'image/jpeg' });
  } catch {} // a format this device cannot open: as it is
  return new File([file], name + (file.name.match(/\.\w+$/)?.[0] || '.jpg'), { type: file.type });
}

const photoButton = (owner, cls = 'btn sm') =>
  TOUCH_ONLY
    ? `<button type="button" class="${cls}" data-a="photoTo" data-owner="${esc(owner)}">${icon('camera', 'sm')}${t('Take photo')}</button>`
    : '';

/* owner: “lesson:id”, “student:id”; nothing = ask where it belongs */
A.photoTo = el => {
  const owner = el.dataset.owner || '';
  takePhoto(async f => {
    if (!owner) return openShareIn({ files: [f], text: '' });
    const [kind, id] = owner.split(':');
    const of = kind === 'student' ? studentOf(id) : S.lessons.find(x => x.id === id);
    await addFiles([f], { owner, classId: of?.classId || '' });
    commit();
    if (kind === 'student' && modalStack.length) {
      modalStack.at(-1).close();
      openStudentProfile(id);
    }
    toast(t('Photo saved'));
  });
};
