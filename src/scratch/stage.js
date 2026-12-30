/* The stage of a Scratch project: plays it in the planner, with flag, keys, clicks and questions (the picture: stage-picture.js).

   new SgStage(box, project)                 the teacher tries it out himself
   new SgStage(box, project, { film })       shows what a check has seen; film = SkFilm */
const SG_KEYS = { ' ': 'space', ArrowLeft: 'left arrow', ArrowRight: 'right arrow', ArrowUp: 'up arrow', ArrowDown: 'down arrow', Enter: 'enter' }; // prettier-ignore

/* the buttons of Scratch (scratch-gui: green-flag, stop-all, question) */
const SG_FLAG =
  '<svg viewBox="0 0 16.63 17.5" aria-hidden="true"><g fill="#4cbf56" stroke="#45993d" stroke-linecap="round" stroke-linejoin="round"><path d="M.75,2A6.44,6.44,0,0,1,8.44,2h0a6.44,6.44,0,0,0,7.69,0V12.4a6.44,6.44,0,0,1-7.69,0h0a6.44,6.44,0,0,0-7.69,0"/><path stroke-width="1.5" d="M.75 16.75V.75"/></g></svg>';
const SG_STOP =
  '<svg viewBox="0 0 14 14" aria-hidden="true"><path fill="#ec5959" stroke="#b84848" stroke-linecap="round" stroke-linejoin="round" d="M4.3.5h5.4l3.8 3.8v5.4l-3.8 3.8H4.3L.5 9.7V4.3z"/></svg>';
const SG_ENTER =
  '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="#fff" d="M7.86 15.4c-.43 0-.85-.16-1.18-.49l-3.2-3.2a1.66 1.66 0 0 1 2.36-2.35l2.02 2.02 6.3-6.3a1.66 1.66 0 0 1 2.35 2.36l-7.47 7.47c-.33.33-.75.49-1.18.49"/></svg>';
/* the flag inside a line of text */
const sgFlagged = html => html.replaceAll('⚑', `<i class="sg-flag" title="${t('Flag')}">${SG_FLAG}</i>`);

/* the box around the canvas; keys = names of the keys the project listens to */
function sgHtml({ label = '', keys = [], demo = false } = {}) {
  const name = label ? `<small>${esc(label)}</small>` : '',
    chips = keys.map(k => `<button type="button" class="btn sm sg-key" data-sgkey="${esc(k)}">${esc(skKeyText(k))}</button>`).join('');
  const buttons = `<button type="button" class="sg-btn" data-sgflag title="${t('Start')}" aria-label="${t('Start')}">${SG_FLAG}</button><button type="button" class="sg-btn sg-stop" data-sgstop title="${t('Stop')}" aria-label="${t('Stop')}">${SG_STOP}</button>`;
  return `<div class="sg"><div class="sg-top">${demo ? '' : buttons}${name}</div><div class="sg-screen" tabindex="0" role="application" aria-label="${esc(label || t('The stage'))}"><canvas width="960" height="720"></canvas><form class="sg-ask" hidden><b hidden></b><span><input autocomplete="off" aria-label="${t('Answer')}"><button title="${t('Answer')}" aria-label="${t('Answer')}">${SG_ENTER}</button></span></form></div>${
    chips ? `<div class="sg-bar">${chips}</div>` : ''
  }<div class="sg-vars faint"></div></div>`;
} // prettier-ignore

class SgStage {
  constructor(box, project, { film = null, secs = 0, done = null } = {}) {
    Object.assign(this, { box, project, film, done, end: film ? film.from + skSecs(secs) : Infinity, player: film?.player || null, at: 0 });
    this.canvas = $('canvas', box);
    if (!film) {
      this.player = new SrPlayer(project, { seed: Date.now(), limit: { ...SR_LIMIT, ops: 60000 } });
      this.listen();
    }
    sgLoad(project).then(() => this.play());
  }

  play() {
    let last = performance.now(),
      over = 0;
    this.paint();
    const loop = now => {
      if (!this.box.isConnected || this.halted) return;
      over = Math.min(over + now - last, 200);
      last = now;
      let moved = false;
      while (over >= SR_FRAME && this.at < this.end) {
        over -= SR_FRAME;
        this.at++;
        if (this.film) this.film.upTo(this.at);
        else {
          this.player.ops = 0; // the limit is for one picture here, not for the whole game
          this.player.step();
        }
        moved = true;
      }
      if (moved) this.paint();
      if (this.at < this.end) requestAnimationFrame(loop);
      else this.done?.();
    };
    requestAnimationFrame(loop);
  }

  paint() {
    sgDraw(this.canvas, this.project, this.player);
    /* what Scratch does not show stands below */
    const shown = new Set(sgMonitors(this.project, this.player).map(m => m.label)),
      vars = this.player.originals.filter(Boolean).flatMap(o => [...o.vars.values()].filter(v => !shown.has(o.isStage ? v.name : `${o.name}: ${v.name}`)).map(v => `${v.name}: ${sgValue(v.value)}`)); // prettier-ignore
    const text = vars.slice(0, 8).join(' · '),
      out = $('.sg-vars', this.box);
    if (out.textContent !== text) out.textContent = text;
    const ask = $('.sg-ask', this.box),
      open = !this.film && this.player.questions.length > 0;
    if (ask.hidden === open) {
      ask.hidden = !open;
      if (open) $('input', ask).focus();
    }
    if (open) {
      const q = this.player.questions[0],
        text = q.bubble ? '' : q.text,
        line = $('b', ask);
      if (line.textContent !== text) line.textContent = text;
      line.hidden = !text;
    }
    if (!this.film) {
      const on = this.player.threads.length > 0;
      $('[data-sgflag]', this.box).classList.toggle('on', on);
      $('[data-sgstop]', this.box).classList.toggle('on', on);
    }
  }

  /* ---------- what the teacher does ---------- */
  listen() {
    const screen = $('.sg-screen', this.box),
      p = this.player;
    const place = e => {
      const b = this.canvas.getBoundingClientRect();
      p.mouse.x = Math.max(-240, Math.min(240, Math.round(((e.clientX - b.left) / b.width) * 480 - 240)));
      p.mouse.y = Math.max(-180, Math.min(180, Math.round(180 - ((e.clientY - b.top) / b.height) * 360)));
    };
    this.canvas.onpointermove = place;
    this.canvas.onpointerdown = e => {
      place(e);
      p.mouse.down = true;
      const hit = [...p.targets].reverse().find(o => !o.isStage && o.visible && srSolidAt(o)(p.mouse.x, p.mouse.y));
      p.click(hit || p.stage);
      this.canvas.setPointerCapture?.(e.pointerId);
    };
    this.canvas.onpointerup = this.canvas.onpointercancel = () => (p.mouse.down = false);
    const key = (e, down) => {
      if (e.target.closest('.sg-ask') || e.ctrlKey || e.metaKey || e.altKey) return;
      const name = SG_KEYS[e.key] || (e.key.length === 1 ? e.key.toUpperCase() : '');
      if (!name) return;
      e.preventDefault();
      e.stopPropagation();
      p.key(name, down);
    };
    screen.onkeydown = e => key(e, true);
    screen.onkeyup = e => key(e, false);
    $('.sg-ask', this.box).onsubmit = e => {
      e.preventDefault();
      const f = $('input', e.target);
      p.reply(f.value);
      f.value = '';
      screen.focus();
    };
    $('[data-sgflag]', this.box).onclick = () => (p.flag(), screen.focus());
    $('[data-sgstop]', this.box).onclick = () => p.stopAll();
    $$('[data-sgkey]', this.box).forEach(b => {
      const name = srKey(b.dataset.sgkey);
      b.onpointerdown = e => {
        e.preventDefault();
        p.key(name, true);
      };
      b.onpointerup = b.onpointerleave = b.onpointercancel = () => p.keys.has(name) && p.key(name, false);
      b.onkeydown = e => ['Enter', ' '].includes(e.key) && !e.repeat && (e.preventDefault(), p.key(name, true));
      b.onkeyup = e => ['Enter', ' '].includes(e.key) && p.key(name, false);
    });
  }

  halt() {
    this.halted = true;
  }
}
