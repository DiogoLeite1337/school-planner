/* Phone ↔ computer: showing the code, connecting, exchanging */
/* everything for the other device; documents that are too many for one go come later through the folder */
async function transferData() {
  const fit = docsFit();
  if (!fit) toast(t('The documents ({s}) are too big to send this way: only the data goes over. Use a shared folder for the documents.', { s: formatBytes(docsSize()) }), { ms: 12000 }); // prettier-ignore
  return buildBackup(fit);
}

async function transferHost() {
  if (!IS_APP) return toast(t('Phone ↔ computer works in the School Planner app.'));
  const code = trNewCode();
  const steps = IS_ANDROID
    ? [
        t('Phone and computer on the same Wi-Fi. Keep this screen open.'),
        t('On the computer: School Planner → Settings → Data & backup → Phone ↔ computer → Connect to a device.'),
        t('Type the address and the code shown here, then choose what to do.'),
      ]
    : [
        t('Phone and computer on the same Wi-Fi.'),
        t('On the phone: School Planner → Settings → Data & backup → Phone ↔ computer → Connect to a device → Scan QR code.'),
        t('Choose on the phone what to do: sync both ways, take this computer’s data, or send the phone’s data here.'),
      ];
  const m = modal({
    title: IS_ANDROID ? t('Connect your computer') : t('Connect your phone'),
    size: 'md',
    body: `<div class="tr-wrap"><div class="tr-qr">${t('Preparing…')}</div><div class="tr-side stack">
      <div class="tr-codebox"><div class="tr-codeline"><span class="faint">${t('Address')}</span><strong data-traddr>…</strong></div><div class="tr-codeline"><span class="faint">${t('Code')}</span><strong class="tr-bigcode">${esc(trShowCode(code))}</strong></div></div>
      ${steps.map((s, i) => `<div class="tr-step"><b>${i + 1}</b><span>${s}</span></div>`).join('')}
      <div class="tr-status callout info" data-trs>${icon('clock', 'sm')}<div>${t('Waiting for the other device…')}</div></div>
      <details class="faint" style="font-size:12px" data-fw><summary>${t('The other device cannot connect?')}</summary><div class="stack" style="gap:6px;margin-top:6px">
        <span>${t('Both devices must be on the same Wi-Fi (not a guest network).')}</span>
        ${IS_ANDROID ? '' : `<span>${t('Easiest: show the code on the phone instead (Phone ↔ computer → Show code on the phone) and type it here with “Connect to a device” — that works even when this computer’s firewall blocks the phone.')}</span><span>${t('Or allow the port in this computer’s firewall:')}</span><code class="tr-code" data-fwcmd></code>`}
        <span>${t('School networks often block devices from talking to each other — then use a phone hotspot or your home Wi-Fi, or the Syncthing folder.')}</span></div></details>
    </div></div>`,
    foot: `<span class="faint" style="font-size:12px">${t('Valid for 10 minutes · encrypted · only on your network')}</span><span class="spacer"></span><button class="btn" data-close>${t('Close')}</button>`,
    onClose: () => {
      clearInterval(TR.timer);
      TR.session = null;
      tinvoke('transfer_stop').catch(() => {});
    },
  });
  try {
    const { key, token } = await trDerive(code);
    const payload = await trSeal(await transferData(), key);
    const info = await tinvoke('transfer_start', { payload, token, minutes: 10, port: TR_PORT });
    const fw = $('[data-fwcmd]', m.root);
    if (fw)
      fw.textContent = /Windows/i.test(navigator.userAgent)
        ? t('Windows: allow “School Planner” when Windows asks (private networks).')
        : /Mac/i.test(navigator.userAgent)
          ? t('macOS: allow incoming connections for School Planner when asked.')
          : `sudo ufw allow ${info.port}/tcp   # ufw (CachyOS, Ubuntu)\nsudo firewall-cmd --add-port=${info.port}/tcp   # firewalld`;
    if (!info.ips.length) {
      $('.tr-qr', m.root).innerHTML =
        `<div class="callout warn">${icon('alert', 'sm')}<div>${t('No network found. Connect this device to Wi-Fi first.')}</div></div>`;
      $('[data-traddr]', m.root).textContent = '—';
      return;
    }
    const hosts = info.ips.slice(0, 3).map(ip => (info.port === TR_PORT ? ip : ip + ':' + info.port));
    $('[data-traddr]', m.root).innerHTML = hosts
      .map((h, i) => (i ? `<span class="faint" style="font-weight:400;font-size:12px"> ${t('or')} ${esc(h)}</span>` : esc(h)))
      .join('');
    $('.tr-qr', m.root).innerHTML = await qrSvg(
      `sp2|${info.ips
        .slice(0, 3)
        .map(ip => ip + ':' + info.port)
        .join(',')}|${code}`,
    );
    TR.session = { key };
    let served = 0;
    const status = (cls, ic, text) => {
      const el = $('[data-trs]', m.root);
      if (el) {
        el.className = 'tr-status callout ' + cls;
        el.innerHTML = `${icon(ic, 'sm')}<div>${text}</div>`;
      }
    };
    TR.timer = setInterval(async () => {
      if (!m.root.isConnected) return clearInterval(TR.timer);
      let st;
      try {
        st = await tinvoke('transfer_poll');
      } catch {
        return;
      }
      if (st.served > served) {
        served = st.served;
        status('ok', 'check', t('Connected — {d} received the data of this device.', { d: trOther() }));
      }
      if (st.incoming) {
        clearInterval(TR.timer);
        let d;
        try {
          d = await trOpen(st.incoming, key);
        } catch {
          toast(t('The data from the other device could not be read.'));
          return;
        }
        m.close('done');
        tinvoke('transfer_stop').catch(() => {});
        if (d.syncMode === 'merge') {
          const r = await applyRemote(d, { preferRemote: false });
          toast(syncSummary(r.stats, trOther()), { ms: 9000 });
          return;
        }
        await importBackupData(d, {
          title: t('Data from your other device'),
          question: t(
            'Replace the data on this device with the data from the other device ({d})? The current data is kept in the version history.',
            { d: fmtDate(dayOf(d.exported)) + ' ' + (d.exported ? new Date(d.exported).toTimeString().slice(0, 5) : '') },
          ),
        });
      }
    }, 1000);
  } catch (e) {
    $('.tr-qr', m.root).innerHTML = `<div class="callout danger">${icon('alert', 'sm')}<div>${esc(errMsg(e))}</div></div>`;
  }
}

/* ---------- this device connects: scan the QR code, or type the address and the code ---------- */
function transferAsk() {
  return new Promise(res => {
    let done = false;
    let last = '';
    try {
      last = localStorage.getItem('sp-transfer-host') || '';
    } catch {}
    const canScan = !!navigator.mediaDevices?.getUserMedia || IS_ANDROID;
    const m = modal({
      title: t('Connect to a device'),
      size: 'sm',
      body: `<div class="stack">
      <p class="muted" style="margin:0;font-size:13px">${IS_ANDROID ? t('On the computer: Settings → Data & backup → Phone ↔ computer → Show code. Then scan it here, or type the address and the code.') : t('On the phone: School Planner → Settings → Data & backup → Phone ↔ computer → Show code. Type the address and the code you see there.')}</p>
      ${canScan ? `<button class="btn${IS_ANDROID ? ' primary' : ''}" data-scan>${icon('camera', 'sm')}${t('Scan QR code')}</button>` : ''}
      <div class="field"><label>${t('Address')}</label><input data-host inputmode="decimal" autocomplete="off" placeholder="192.168.1.23" value="${esc(last)}"></div>
      <div class="field"><label>${t('Code')}</label><input data-code autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX" style="font-family:var(--mono,monospace);letter-spacing:.08em;text-transform:uppercase"><div class="hint" data-err></div></div>
    </div>`,
      foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-go>${t('Connect')}</button>`,
      onClose: () => {
        if (!done) res(null);
      },
    });
    const err = msg => {
      $('[data-err]', m.root).textContent = msg;
      $('[data-err]', m.root).style.color = 'var(--danger-text)';
    };
    const go = async () => {
      const hv = $('[data-host]', m.root).value.trim(),
        cv = $('[data-code]', m.root).value.trim();
      // a whole code pasted into either field
      const pasted = [hv, cv].find(trLooksLikeCode);
      if (pasted) {
        const c = await trParse(pasted);
        if (!c) return err(t('This is not a School Planner code.'));
        done = true;
        m.close('ok');
        return res(c);
      }
      const hosts = trHosts(hv);
      if (!hosts.length) return err(t('Type the address shown on the other device, e.g. 192.168.1.23.'));
      const code = trCleanCode(cv);
      if (!trCodeOk(code)) return err(t('The code has 10 letters and digits, e.g. K7Q4M-2XPQ9.'));
      $('[data-go]', m.root).disabled = true;
      try {
        localStorage.setItem('sp-transfer-host', hv);
      } catch {}
      const c = { hosts, ...(await trDerive(code)) };
      done = true;
      m.close('ok');
      res(c);
    };
    $('[data-go]', m.root).onclick = go;
    $$('input', m.root).forEach(i =>
      i.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          go();
        }
      }),
    );
    const sb = $('[data-scan]', m.root);
    if (sb)
      sb.onclick = async () => {
        done = true;
        m.close('scan');
        // the camera runs in the page (scanner.js) — the native barcode plugin crashed the Android app when the camera opened
        const v = await scanQr({
          title: t('Scan the QR code'),
          hint: t('Scan the code shown on the other device. Same Wi-Fi on both.'),
          accept: trLooksLikeCode,
        });
        res(v ? await trParse(v) : null);
      };
    focusSoon(m, () => (last ? $('[data-code]', m.root) : $('[data-host]', m.root)));
  });
}

async function transferJoin(code) {
  if (!IS_APP) return toast(t('Phone ↔ computer works in the School Planner app.'));
  const c = code ? await trParse(code) : await transferAsk();
  if (!c) {
    if (code) toast(t('This is not a School Planner code.'));
    return;
  }
  const other = trOther(),
    key = c.key;
  const choice = await new Promise(res => {
    let done = false;
    const m = modal({
      title: t('Connected device found'),
      size: 'sm',
      body: `<div class="stack"><button class="list-row tr-choice" data-v="sync">${icon('refresh')}<div class="grow"><strong>${t('Sync both ways')} <span class="badge ok">${t('Recommended')}</span></strong><div class="sub">${t('Changes from both devices are combined — nothing is replaced. Both devices end up with the same data.')}</div></div></button><button class="list-row tr-choice" data-v="get">${icon('download')}<div class="grow"><strong>${t('Take the other device’s data')}</strong><div class="sub">${t('This device gets everything from the other device (replaces the data here).')}</div></div></button><button class="list-row tr-choice" data-v="send">${icon('upload')}<div class="grow"><strong>${t('Send this device’s data to the other device')}</strong><div class="sub">${t('The other device asks before it replaces its data.')}</div></div></button></div>`,
      onClose: () => {
        if (!done) res(null);
      },
    });
    $$('[data-v]', m.root).forEach(
      b =>
        (b.onclick = () => {
          done = true;
          m.close('ok');
          res(b.dataset.v);
        }),
    );
  });
  if (!choice) return;
  /* the first address that answers is used for the rest */
  let good = null;
  const tryHosts = async fn => {
    let last;
    for (const h of good ? [good] : c.hosts) {
      try {
        const r = await fn(`http://${h}/sp/${c.token}`);
        good = h;
        return r;
      } catch (e) {
        last = e;
      }
    }
    throw last || new Error('no host');
  };
  try {
    if (choice === 'sync') {
      /* 1. the other device's data is merged in here, 2. the merged data goes back and the other device merges it too */
      toast(t('Syncing…'), { ms: 30000, id: 'tr' });
      const d = await trOpen(await tryHosts(url => tinvoke('transfer_get', { url })), key);
      const first = freshData();
      const r = first ? null : await applyRemote(d, { preferRemote: (d.changed || d.exported || '') > lastLocalChange() });
      if (first) {
        await importBackupData(d, {
          title: t('Data from your other device'),
          question: t('This device has no data yet. Take everything from the other device ({d})?', {
            d: fmtDate(dayOf(d.exported)),
          }),
        });
      }
      const out = await transferData();
      out.syncMode = 'merge';
      await tryHosts(async url => tinvoke('transfer_post', { url, body: await trSeal(out, key) }));
      toast(
        r
          ? syncSummary(r.stats, other) + ' · ' + t('The other device gets this device’s changes now.')
          : t('Done — both devices have the same data.'),
        { ms: 9000, id: 'tr' },
      );
    } else if (choice === 'get') {
      toast(t('Receiving…'), { ms: 20000, id: 'tr' });
      const d = await trOpen(await tryHosts(url => tinvoke('transfer_get', { url })), key);
      await importBackupData(d, {
        title: t('Data from your other device'),
        question: t(
          'Replace the data on this device with the data from the other device ({d})? The current data is kept in the version history.',
          { d: fmtDate(dayOf(d.exported)) + ' ' + (d.exported ? new Date(d.exported).toTimeString().slice(0, 5) : '') },
        ),
      });
    } else {
      toast(t('Sending…'), { ms: 20000, id: 'tr' });
      const body = await trSeal(await transferData(), key);
      await tryHosts(url => tinvoke('transfer_post', { url, body }));
      toast(t('Sent — confirm on the other device.'), { ms: 8000, id: 'tr' });
    }
  } catch (e) {
    const msg = errMsg(e);
    const wrong = /HTTP 404/.test(msg)
      ? t('The code does not match — check it, or show a new code on the other device.')
      : IS_APP_DESKTOP
        ? t('No connection to the phone. Same Wi-Fi? Is the code still shown on the phone?')
        : t(
            'No connection to the computer. Same Wi-Fi? Is the code still open there? The computer’s firewall may block it — then show the code on this phone instead (Show code) and type it on the computer.',
          );
    toast(wrong + ` (${msg.slice(0, 80)})`, { ms: 14000, id: 'tr' });
  }
}

function promptText(title, hint) {
  return new Promise(res => {
    let done = false;
    const m = modal({
      title,
      size: 'sm',
      body: `<div class="field"><textarea rows="3" data-pt style="font-family:var(--mono,monospace);font-size:12px"></textarea>${hint ? `<div class="hint">${esc(hint)}</div>` : ''}</div>`,
      foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-ok>${t('OK')}</button>`,
      onClose: () => {
        if (!done) res(null);
      },
    });
    $('[data-ok]', m.root).onclick = () => {
      done = true;
      const v = $('[data-pt]', m.root).value.trim();
      m.close('ok');
      res(v || null);
    };
    focusSoon(m, () => $('[data-pt]', m.root));
  });
}

A.transferHost = () => transferHost();
A.transferJoin = () => transferJoin();
