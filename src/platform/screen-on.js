/* The screen stays on during a lesson in teach mode: with the app on the phone, with a wake lock in browsers that know it */
let screenWant = false,
  screenLock = null;

function screenOn(want) {
  if (want === screenWant) return;
  screenWant = want;
  if (window.SPAndroid?.keepOn) {
    try {
      window.SPAndroid.keepOn(want);
    } catch {}
    return;
  }
  screenAsk();
}

async function screenAsk() {
  if (!navigator.wakeLock) return;
  try {
    if (!screenWant) {
      await screenLock?.release();
      screenLock = null;
    } else if ((!screenLock || screenLock.released) && document.visibilityState === 'visible') {
      const l = await navigator.wakeLock.request('screen');
      if (screenWant) screenLock = l;
      else await l.release();
    }
  } catch {} // battery saver
}

/* the browser lets go when the page is hidden */
document.addEventListener('visibilitychange', () => {
  if (screenWant && !window.SPAndroid?.keepOn) screenAsk();
});
