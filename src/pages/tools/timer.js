/* Classroom tools: timer */
const timer = { total: 300, left: 300, running: false, end: 0, iv: null, mode: 'down' };

TOOL_VIEWS.timer = (root, nav) => {
  root.innerHTML =
    nav +
    `<div class="tool-hero" style="min-height:360px"><div style="width:100%"><div class="seg mb-16"><button class="${timer.mode === 'down' ? 'on' : ''}" data-a="tmMode" data-v="down">${t('Countdown')}</button><button class="${timer.mode === 'up' ? 'on' : ''}" data-a="tmMode" data-v="up">${t('Stopwatch')}</button></div>
    <div class="timer-face" id="tmFace">${fmtTimer()}</div>
    ${timer.mode === 'down' ? `<div class="row wrap mt-16" style="justify-content:center">${[1, 2, 3, 5, 10, 15, 20, 30, 45].map(m => `<button class="chip ${timer.total === m * 60 ? 'on' : ''}" data-a="tmSet" data-v="${m * 60}">${m} min</button>`).join('')}<input type="number" min="1" max="180" placeholder="${t('min')}" class="select-inline" style="width:80px;height:30px" data-c="tmCustom"></div>` : ''}
    <div class="row wrap mt-24" style="justify-content:center"><button class="btn primary lg" data-a="tmToggle">${icon(timer.running ? 'pause' : 'play')}${timer.running ? t('Pause') : t('Start the timer')}</button><button class="btn lg" data-a="tmReset">${icon('reset')}${t('Reset')}</button><button class="btn lg" data-a="tmFull">${icon('max')}${t('Full screen')}</button></div></div></div>`;
};

function fmtTimer() {
  const s = Math.max(0, Math.round(timer.mode === 'down' ? timer.left : timer.left));
  return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
}

/* one sound output for all timers: a browser only allows a few, and it wants a click before the first sound */
let timerSound = null;

function beepReady() {
  try {
    timerSound ||= new (window.AudioContext || window.webkitAudioContext)();
    if (timerSound.state !== 'running') timerSound.resume();
  } catch {}
  return timerSound;
}

function beep() {
  try {
    const ac = beepReady();
    [0, 0.35, 0.7].forEach(d => {
      const o = ac.createOscillator(),
        g = ac.createGain();
      o.frequency.value = 880;
      o.connect(g);
      g.connect(ac.destination);
      g.gain.setValueAtTime(0.0001, ac.currentTime + d);
      g.gain.exponentialRampToValueAtTime(0.4, ac.currentTime + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d + 0.3);
      o.start(ac.currentTime + d);
      o.stop(ac.currentTime + d + 0.32);
    });
  } catch {}
}

function tmTick() {
  if (timer.mode === 'down') {
    timer.left = (timer.end - Date.now()) / 1000;
    if (timer.left <= 0) {
      timer.left = 0;
      timer.running = false;
      clearInterval(timer.iv);
      beep();
      toast(t('Time is up!'), { ms: 6000 });
      if (route.page === 'tools') rerender();
    }
  } else timer.left = (Date.now() - timer.end) / 1000;
  $$('#tmFace, #tmFull').forEach(el => {
    el.textContent = fmtTimer();
    el.classList.toggle('ending', timer.mode === 'down' && timer.left <= 10 && timer.running);
  });
}

A.tmToggle = () => {
  if (timer.running) {
    timer.running = false;
    clearInterval(timer.iv);
  } else {
    if (timer.mode === 'down' && timer.left <= 0) timer.left = timer.total;
    timer.running = true;
    beepReady();
    timer.end = timer.mode === 'down' ? Date.now() + timer.left * 1000 : Date.now() - timer.left * 1000;
    timer.iv = setInterval(tmTick, 200);
  }
  rerender();
};

A.tmReset = () => {
  timer.running = false;
  clearInterval(timer.iv);
  timer.left = timer.mode === 'down' ? timer.total : 0;
  rerender();
};

A.tmSet = el => {
  timer.total = +el.dataset.v;
  A.tmReset();
};

C.tmCustom = el => {
  const m = +el.value;
  if (m > 0) {
    timer.total = Math.round(m * 60);
    A.tmReset();
  }
};

A.tmMode = el => {
  timer.mode = el.dataset.v;
  A.tmReset();
};

A.tmFull = () => {
  const ov = document.createElement('div');
  ov.className = 'full-tool';
  ov.innerHTML = `<button class="icon-btn bordered" style="position:fixed;top:16px;right:16px" data-x aria-label="${t('Close')}">${icon('x')}</button><div style="text-align:center"><div class="timer-face" id="tmFull" style="font-size:min(30vw,40vh)">${fmtTimer()}</div><div class="row mt-24" style="justify-content:center"><button class="btn lg" data-tg>${icon('play')}/${icon('pause')}</button></div></div>`;
  document.body.appendChild(ov);
  $('[data-x]', ov).onclick = () => {
    ov.remove();
    document.fullscreenElement && document.exitFullscreen();
  };
  $('[data-tg]', ov).onclick = () => A.tmToggle();
  ov.requestFullscreen?.().catch(() => {});
};
