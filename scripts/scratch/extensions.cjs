/* The blocks of the Scratch extensions as the real Scratch defines them → { icons, blocks }; used by build.mjs */
const { createRequire } = require('node:module');
const need = createRequire(require('node:path').join(process.argv[2], 'package.json'));
for (const k of ['log', 'warn', 'info', 'error']) console[k] = () => {};
process.on('unhandledRejection', () => {}); // no sound here
global.document = { createElement: () => ({ getContext: () => ({}) }), addEventListener() {} };
const VM = need('scratch-vm'),
  texts = need('scratch-l10n/locales/extensions-msgs.js');

(async () => {
  const vm = new VM();
  await vm.setLocale('de', (texts.default || texts).de);
  for (const id of ['pen', 'music', 'videoSensing', 'text2speech', 'translate', 'makeymakey']) vm.extensionManager.loadExtensionIdSync(id);
  await new Promise(r => setTimeout(r, 300));
  const icons = {},
    blocks = [];
  for (const c of vm.runtime._blockInfo)
    for (const b of [...c.blocks, ...c.menus]) {
      const json = b.json;
      if (!json?.type) continue;
      const pic = json.args0?.find(a => a.type === 'field_image' && a.src?.startsWith('data:'));
      if (pic) {
        icons[c.id] = pic.src;
        pic.src = '@' + c.id;
      }
      blocks.push(json);
    }
  process.stdout.write(JSON.stringify({ icons, blocks }), () => process.exit());
})();
