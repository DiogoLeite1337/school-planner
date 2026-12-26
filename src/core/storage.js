/* Storage: IndexedDB, with localStorage as fallback */
const store = {
  db: null,
  mem: { kv: {}, files: {} },
  async open() {
    if (!('indexedDB' in window)) return;
    try {
      await this.connect();
    } catch (e) {
      console.warn('IndexedDB unavailable', e);
      this.db = null;
      this.unavailable = true;
    }
  },
  async connect() {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('ifen-planner', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        ['kv', 'files'].forEach(n => {
          if (!d.objectStoreNames.contains(n)) d.createObjectStore(n);
        });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('blocked'));
    });
    this.db = db;
    this.lost = false;
    db.onclose = () => (this.lost = true);
    db.onversionchange = () => {
      db.close();
      flags.saveError = true;
      updateSaveState();
      toast(t('The planner was updated in another window — reload this page to keep saving.'), {
        ms: 60000,
        action: t('Reload'),
        onAction: () => location.reload(),
      });
    };
  },
  /* the browser may close the connection by itself (long sleep, storage service restarted): open it again, once */
  async _req(name, mode, fn) {
    if (this.lost) await this.connect();
    try {
      return await this._run(name, mode, fn);
    } catch (e) {
      if (!['InvalidStateError', 'UnknownError'].includes(e?.name)) throw e;
      await this.connect();
      return this._run(name, mode, fn);
    }
  },
  _run(name, mode, fn) {
    return new Promise((res, rej) => {
      /* the planner data itself: strict = on disk before “saved” is shown (Chrome's default may keep it in memory a moment) */
      const tx = this.db.transaction(name, mode, mode === 'readwrite' && name === 'kv' ? { durability: 'strict' } : undefined);
      const st = tx.objectStore(name);
      const r = fn(st);
      tx.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
      const fail = () => rej(tx.error || r?.error || new Error(t('The browser refused to store this (private window or storage full?)')));
      tx.onerror = fail;
      tx.onabort = fail;
    });
  },
  /* Saves the data. stamp = who saves, seen = the stamp this window saw last. When another window has saved in between, combine(its data) says
     what is written instead: read and written in one transaction, so nothing slips in between. → was something combined? */
  async saveState(st, stamp, seen, combine) {
    if (!this.db) return (await this.put('kv', 'state', st), false);
    let combined = false;
    await this._req('kv', 'readwrite', s => {
      combined = false;
      const last = s.get('stateBy');
      last.onsuccess = () => {
        const write = data => (s.put(data, 'state'), s.put(stamp, 'stateBy'));
        if (!seen || !last.result || last.result === seen) return write(st);
        const other = s.get('state');
        other.onsuccess = () => {
          combined = !!other.result;
          let both = st;
          try {
            if (combined) both = combine(other.result);
          } catch (e) {
            console.warn('combine', e);
          }
          write(both);
        };
      };
    });
    return combined;
  },
  async get(n, k) {
    if (!this.db) return n === 'kv' && k === 'state' ? JSON.parse(localStorage.getItem('ifen-planner-v7') || 'null') : this.mem[n][k];
    return this._req(n, 'readonly', s => s.get(k));
  },
  async put(n, k, v) {
    if (!this.db) {
      if (n === 'kv' && k === 'state') localStorage.setItem('ifen-planner-v7', JSON.stringify(v));
      else this.mem[n][k] = v;
      return;
    }
    return this._req(n, 'readwrite', s => s.put(v, k));
  },
  async del(n, k) {
    if (!this.db) {
      delete this.mem[n][k];
      return;
    }
    return this._req(n, 'readwrite', s => s.delete(k));
  },
  async keys(n) {
    if (!this.db) return Object.keys(this.mem[n]);
    return this._req(n, 'readonly', s => s.getAllKeys());
  },
};
