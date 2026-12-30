/* The window on the beamer (app on the computer). It shows what the planner sends (pages/projector.js) and sends back the keys. */
(() => {
  const p = document.getElementById('p');
  let last = '';
  window.__proj = msg => {
    if (msg.html !== last) p.innerHTML = last = msg.html;
    p.querySelectorAll('[data-tk]').forEach(e => {
      const [text, cls] = msg.tk[e.dataset.tk] || ['', ''];
      if (e.textContent !== text) e.textContent = text;
      e.classList.toggle('over', cls === 'over');
      e.classList.toggle('soon', cls === 'soon');
    });
  };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    window.__TAURI__?.core.invoke('projector_key', { key: e.key });
  });
  addEventListener('contextmenu', e => e.preventDefault());
})();
