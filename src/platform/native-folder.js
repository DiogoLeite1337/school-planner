/* A folder of the computer or phone, used like the folder handles of the browser */
/* the app's folder access, shaped like the browser's FileSystemDirectoryHandle so the backup code works unchanged */
function tauriJoin(a, b) {
  const sep = a.includes('\\') && !a.includes('/') ? '\\' : '/';
  return a.replace(/[\\/]+$/, '') + sep + b;
}

function tauriFile(path, name) {
  return {
    kind: 'file',
    name,
    tauriPath: path,
    /* size and time without reading the content */
    async info() {
      const st = await tinvoke('fs_stat', { path });
      if (!st) throw Object.assign(new Error('not found'), { name: 'NotFoundError' });
      return { size: st.size, lastModified: st.mtime };
    },
    async getFile() {
      const st = await tinvoke('fs_stat', { path });
      if (!st) throw Object.assign(new Error('not found'), { name: 'NotFoundError' });
      return new File([b64ToBytes(await tinvoke('fs_read_b64', { path }))], name, { lastModified: st.mtime });
    },
    async createWritable() {
      const parts = [];
      return {
        write: async d => {
          parts.push(d);
        },
        close: async () => {
          if (parts.every(p => typeof p === 'string')) return tinvoke('fs_write_text', { path, text: parts.join('') });
          return tinvoke('fs_write_b64', { path, data: await blobToB64(new Blob(parts)) });
        },
      };
    },
  };
}

function tauriDir(path) {
  const name =
    path
      .replace(/[\\/]+$/, '')
      .split(/[\\/]/)
      .pop() || path;
  const list = () => tinvoke('fs_list', { path });
  return {
    kind: 'directory',
    name,
    tauriPath: path,
    async getFileHandle(n, opts = {}) {
      const p = tauriJoin(path, n);
      const st = await tinvoke('fs_stat', { path: p });
      if (!st && !opts.create) throw Object.assign(new Error('not found'), { name: 'NotFoundError' });
      return tauriFile(p, n);
    },
    async getDirectoryHandle(n, opts = {}) {
      const p = tauriJoin(path, n);
      const st = await tinvoke('fs_stat', { path: p });
      if (!st) {
        if (!opts.create) throw Object.assign(new Error('not found'), { name: 'NotFoundError' });
        await tinvoke('fs_mkdir', { path: p });
      }
      return tauriDir(p);
    },
    async removeEntry(n) {
      await tinvoke('fs_remove', { path: tauriJoin(path, n) });
    },
    async *keys() {
      for (const e of await list()) yield e.name;
    },
    async *entries() {
      for (const e of await list()) yield [e.name, e.dir ? tauriDir(tauriJoin(path, e.name)) : tauriFile(tauriJoin(path, e.name), e.name)];
    },
    // Android: the folder needs file access, which the teacher can take back in the phone settings
    async queryPermission() {
      return !AND_BRIDGE || androidStorage().granted ? 'granted' : 'prompt';
    },
    async requestPermission() {
      return !AND_BRIDGE || (await androidAskStorage()) ? 'granted' : 'denied';
    },
  };
}
