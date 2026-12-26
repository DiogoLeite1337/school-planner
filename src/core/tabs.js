/* The planner open in several tabs. Every save says who made it (“stateBy”); a tab that finds the stamp of another one combines both
   data sets entry by entry (sync/merge.js) instead of writing over them, and shows the other changes as soon as nobody is typing. */
const TAB_ID = uid();
let bc = null,
  tabSeen = '', // stamp of the data this tab knows
  tabNews = false, // another tab has saved something that is not shown here yet
  tabSaves = 0;

async function saveNextToTabs() {
  const stamp = `${TAB_ID}:${++tabSaves}`;
  const combined = await store.saveState(S, stamp, tabNews ? 'other' : tabSeen, other => mergeStates(S, normalize(other)).state);
  if (combined) {
    tabNews = true;
    setTimeout(showTabNews, 50);
  } else tabSeen = stamp;
}

/* what the other tab saved, once it does not disturb */
let tabTimer = 0;

async function showTabNews() {
  clearTimeout(tabTimer);
  if (!tabNews) return;
  if (flags.dirty || flags.saving || modalStack.length || typingNow()) {
    tabTimer = setTimeout(showTabNews, 800);
    return;
  }
  const gen = changeGen;
  const stamp = await store.get('kv', 'stateBy'), // first the stamp: a save in between is then combined once more, never missed
    st = await store.get('kv', 'state');
  if (!st || gen !== changeGen || modalStack.length) return void (tabTimer = setTimeout(showTabNews, 200));
  S = normalize(st);
  tabSeen = stamp || '';
  tabNews = false;
  syncReindex(true);
  invalidateCaches();
  applyTheme();
  rerender();
}

function setupTabSync() {
  if (!('BroadcastChannel' in window)) return;
  bc = new BroadcastChannel('ifen-planner');
  bc.onmessage = ev => {
    const m = ev.data || {};
    if (m.tab === TAB_ID) return;
    if (m.type === 'hello') {
      bc.postMessage({ type: 'here', tab: TAB_ID });
      tabWarning();
    } else if (m.type === 'here') tabWarning();
    else if (m.type === 'saved') {
      tabNews = true;
      showTabNews();
    }
  };
  bc.postMessage({ type: 'hello', tab: TAB_ID });
}

function tabWarning() {
  if ($('#tabWarn')) return;
  const b = document.createElement('div');
  b.id = 'tabWarn';
  b.className = 'tab-warn';
  b.innerHTML = `${icon('alert', 'sm')}<span>${t('The planner is also open in another tab. Use one tab to be safe — changes are synced.')}</span><button>${t('Close')}</button>`;
  $('button', b).onclick = () => b.remove();
  document.body.appendChild(b);
}
