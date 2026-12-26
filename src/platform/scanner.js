/* QR codes with the camera.

   QR scanner inside the planner page (v10.7)
   The camera runs in the page (getUserMedia) and the code is read by the browser's BarcodeDetector
   or the bundled jsQR decoder. No native plugin: the Android barcode plugin crashed the app when the
   camera opened, so it is gone. Works the same on Android, on a laptop webcam and in a phone browser.
   Fallbacks: a photo of the code (the phone's camera app) and typing the code. */
Object.assign(ICONS, {
  camera:
    '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/>',
  flash: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01M8 16h8"/>',
});

const QR = {
  /* BarcodeDetector when the system has it (fast, native), otherwise jsQR (bundled, offline) */
  async detector() {
    if (QR._det !== undefined) return QR._det;
    QR._det = null;
    try {
      if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code'))
        QR._det = new BarcodeDetector({ formats: ['qr_code'] });
    } catch {}
    return QR._det;
  },
  async decodeCanvas(cv, thorough = false) {
    const det = await QR.detector();
    if (det) {
      try {
        const r = await det.detect(cv);
        if (r[0]?.rawValue) return r[0].rawValue;
      } catch {}
    }
    const jsQR = await loadLib('jsqr');
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, cv.width, cv.height);
    const r = jsQR(img.data, img.width, img.height, { inversionAttempts: thorough ? 'attemptBoth' : 'dontInvert' });
    return r?.data || null;
  },
  /* a still image (photo of the screen): try several sizes, small codes in big photos need it */
  async decodeImage(file) {
    let bmp;
    try {
      bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      bmp = await new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = URL.createObjectURL(file);
      });
    }
    const W = bmp.width,
      H = bmp.height;
    for (const max of [1400, 1000, 700, 2000]) {
      const s = Math.min(1, max / Math.max(W, H)),
        cv = document.createElement('canvas');
      cv.width = Math.round(W * s);
      cv.height = Math.round(H * s);
      cv.getContext('2d', { willReadFrequently: true }).drawImage(bmp, 0, 0, cv.width, cv.height);
      const v = await QR.decodeCanvas(cv, true);
      if (v) return v;
    }
    return null;
  },
  cameraOk: () => !!navigator.mediaDevices?.getUserMedia && window.isSecureContext !== false,
};

/* Opens the scanner. accept(text) → true when the code is the one we want; other QR codes are ignored with a hint.
   Resolves with the text, or null when the user closes it. */
function scanQr({ title = t('Scan QR code'), hint = '', accept = () => true, wrongMsg = t('This is not a School Planner code.') } = {}) {
  return new Promise(resolve => {
    let stream = null,
      done = false,
      timer = 0,
      busy = false,
      track = null,
      torch = false;
    const m = modal({
      title,
      size: 'md',
      className: 'qr-modal',
      body: `<div class="qr-cam" data-cam><video playsinline muted autoplay></video><div class="qr-frame"><i></i><i></i><i></i><i></i></div><div class="qr-msg" data-msg>${icon('camera', 'lg')}<span>${t('Starting the camera…')}</span></div><div class="qr-note" data-note hidden></div></div>
        ${hint ? `<p class="faint qr-hint">${hint}</p>` : ''}`,
      foot: `<label class="btn">${icon('image', 'sm')}<span>${t('Photo of the code')}</span><input type="file" accept="image/*" capture="environment" hidden data-photo></label>
        <button class="btn hidden" data-torch>${icon('flash', 'sm')}<span>${t('Light')}</span></button>
        <button class="btn ghost" data-type>${icon('keyboard', 'sm')}<span>${t('Type the code')}</span></button><span class="spacer"></span>
        <button class="btn" data-close>${t('Cancel')}</button>`,
      onClose: () => {
        stop();
        document.removeEventListener('visibilitychange', onVis);
        if (!done) {
          done = true;
          resolve(null);
        }
      },
    });
    const video = $('video', m.root),
      msg = $('[data-msg]', m.root);
    const say = (html, cls = '') => {
      msg.className = 'qr-msg ' + cls;
      msg.innerHTML = html;
      msg.hidden = !html;
    };
    const finish = text => {
      if (done) return;
      done = true;
      try {
        navigator.vibrate?.(40);
      } catch {}
      stop();
      m.close('ok');
      resolve(text);
    };
    let wrongShown = 0;
    const found = text => {
      if (!text) return false;
      if (accept(text)) {
        finish(text);
        return true;
      }
      if (Date.now() - wrongShown > 2500) {
        wrongShown = Date.now();
        const n = $('[data-note]', m.root);
        n.textContent = wrongMsg;
        n.hidden = false;
        clearTimeout(n._t);
        n._t = setTimeout(() => {
          n.hidden = true;
        }, 2400);
      }
      return false;
    };
    function stop() {
      clearTimeout(timer);
      timer = 0;
      if (stream) {
        stream.getTracks().forEach(tr => {
          try {
            tr.stop();
          } catch {}
        });
        stream = null;
      }
      track = null;
      try {
        video.srcObject = null;
      } catch {}
    }
    const cv = document.createElement('canvas');
    async function tick() {
      timer = 0;
      if (done || !stream) return;
      if (!busy && video.readyState >= 2 && video.videoWidth) {
        busy = true;
        try {
          // the middle of the picture at ≤ 720 px: fast enough on older phones, sharp enough for a QR code on a screen
          const vw = video.videoWidth,
            vh = video.videoHeight,
            side = Math.min(vw, vh),
            crop = Math.round(side * 0.9);
          const s = Math.min(1, 720 / crop);
          cv.width = cv.height = Math.round(crop * s);
          cv.getContext('2d', { willReadFrequently: true }).drawImage(
            video,
            (vw - crop) / 2,
            (vh - crop) / 2,
            crop,
            crop,
            0,
            0,
            cv.width,
            cv.height,
          );
          if (found(await QR.decodeCanvas(cv))) return;
        } catch (e) {
          console.warn('qr', e);
        }
        busy = false;
      }
      timer = setTimeout(tick, 110);
    }
    async function start() {
      if (done) return;
      if (!QR.cameraOk()) {
        say(`${icon('alert', 'lg')}<span>${t('The camera cannot be used here. Take a photo of the code or type it.')}</span>`, 'err');
        return;
      }
      say(`${icon('camera', 'lg')}<span>${t('Starting the camera…')}</span>`);
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (done) {
          stop();
          return;
        }
        video.srcObject = stream;
        track = stream.getVideoTracks()[0] || null;
        await video.play().catch(() => {});
        say('');
        try {
          const caps = track?.getCapabilities?.() || {};
          if (caps.torch) $('[data-torch]', m.root).classList.remove('hidden');
        } catch {}
        tick();
      } catch (e) {
        const n = e?.name || '';
        say(
          `${icon('alert', 'lg')}<span>${
            n === 'NotAllowedError' || n === 'SecurityError'
              ? t(
                  'Camera access was refused. Allow the camera for School Planner in the phone settings (Apps → School Planner → Permissions), or take a photo of the code.',
                )
              : n === 'NotFoundError' || n === 'OverconstrainedError'
                ? t('No camera found on this device. Type the code instead.')
                : n === 'NotReadableError'
                  ? t('The camera is busy in another app. Close it and try again.')
                  : t('The camera could not be started ({e}).', { e: esc(String(e?.message || e)) })
          }</span><button class="btn sm" data-retry>${icon('refresh', 'sm')}${t('Try again')}</button>`,
          'err',
        );
        const r = $('[data-retry]', msg);
        if (r) r.onclick = start;
      }
    }
    const onVis = () => {
      if (done) return;
      if (document.visibilityState === 'hidden') stop();
      else if (!stream) start();
    };
    document.addEventListener('visibilitychange', onVis);
    $('[data-torch]', m.root).onclick = async e => {
      if (!track) return;
      torch = !torch;
      try {
        await track.applyConstraints({ advanced: [{ torch }] });
        e.currentTarget.classList.toggle('primary', torch);
      } catch {
        torch = !torch;
      }
    };
    $('[data-photo]', m.root).onchange = async e => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      say(`${icon('clock', 'lg')}<span>${t('Reading the photo…')}</span>`);
      let v = null;
      try {
        v = await QR.decodeImage(f);
      } catch (err) {
        console.warn(err);
      }
      if (v && found(v)) return;
      say(
        `${icon('alert', 'lg')}<span>${v ? wrongMsg : t('No QR code found in the photo. Hold the phone closer, keep the code sharp and fill most of the picture.')}</span>`,
        'err',
      );
      if (stream) setTimeout(() => !done && say(''), 3500);
    };
    $('[data-type]', m.root).onclick = async () => {
      const v = await promptText(t('Code from the other device'), t('Paste or type the code shown under the QR code on your computer.'));
      if (v) {
        if (accept(v)) finish(v);
        else toast(wrongMsg);
      }
    };
    start();
  });
}
