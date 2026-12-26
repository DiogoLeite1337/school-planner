/* Back button of Android, system bars.

   Touch & phone layer (v10.7)
   - dropdowns (<select>) open an app-styled list — a popover under the field on a computer, a bottom sheet on a
     phone — instead of the system picker, so every menu looks like the planner (light, dark, glass)
   - Android back button / back gesture: closes the open sheet, menu or dialog first, then goes back a page
   - long-press drag on touch screens for everything that can be dragged with a mouse
   - the Android app gets the planner's background colour for its status and navigation bars */
const TOUCH = {
  coarse: matchMedia('(pointer: coarse)'),
  narrow: matchMedia('(max-width: 820px)'),
  dragging: false,
};

/* phones get bottom sheets; tablets and computers get popovers */
const useSheet = () => TOUCH.narrow.matches;

/* ---------- Android back button / gesture ----------
   Every sheet, menu and dialog that opens on a touch device adds a history entry with the same address.
   Back then closes the top layer instead of leaving the page. Entries of layers that were closed by a tap
   are skipped silently, so back never "does nothing". */
const backAware = () => IS_ANDROID || TOUCH.coarse.matches;

let layerSeq = 0;

function layerOpened() {
  if (!backAware()) return;
  try {
    history.pushState({ spLayer: ++layerSeq }, '');
  } catch {}
}

const isLayerState = st => !!(st && st.spLayer);

window.addEventListener('popstate', () => {
  if (openMenuEl) {
    closeMenu();
    skipDeadLayer();
    return;
  }
  syncModals();
  if (modalStack.length) {
    const top = modalStack[modalStack.length - 1];
    top.close('esc');
    // a dialog with unsaved changes asks first; if it stays open it gets its back entry again
    setTimeout(() => {
      if (top.root.isConnected && modalStack.includes(top) && !isLayerState(history.state)) layerOpened();
      else skipDeadLayer();
    }, 0);
    return;
  }
  skipDeadLayer();
});

// we landed on the entry of a layer that is already closed (same address as the page below): step over it
function skipDeadLayer() {
  if (openMenuEl || modalStack.length || !isLayerState(history.state)) return;
  setTimeout(() => {
    if (!openMenuEl && !modalStack.length && isLayerState(history.state)) history.back();
  }, 0);
}

/* ---------- system bars of the Android app ---------- */
function syncSystemBars() {
  try {
    const meta = $('meta[name=theme-color]');
    if (window.SPAndroid?.setBars && meta) window.SPAndroid.setBars(meta.content, currentTheme() === 'dark');
  } catch {}
}
