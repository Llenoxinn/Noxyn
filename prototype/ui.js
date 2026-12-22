// Small interactive parts. No libraries: Web Animations, Web Audio and pointer events only.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad = n => String(n).padStart(2, '0');
const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('nx-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('nx-' + k, JSON.stringify(v)); } catch {} } };

// ---------- sounds: off until switched on, made in code, no audio files ----------
const Sound = {
  on: store.get('snd', false), kinds: store.get('sndk', { actions: true, keys: true, timer: true }), vol: store.get('sndv', 60), ctx: null,
  save() { store.set('snd', this.on); store.set('sndk', this.kinds); store.set('sndv', this.vol); },
  play(name, kind = 'actions', force) {
    if (!force && (!this.on || !this.kinds[kind])) return;
    try {
      const x = this.ctx ||= new AudioContext(); x.resume(); const t = x.currentTime, out = x.createGain(); out.gain.value = (this.vol / 100) ** 1.6; out.connect(x.destination);
      const tone = (f, at, len, v = .2, type = 'triangle', to = f) => { const o = x.createOscillator(), g = x.createGain(); o.type = type; o.frequency.setValueAtTime(f, t + at); o.frequency.exponentialRampToValueAtTime(to, t + at + len); g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(v, t + at + .004); g.gain.exponentialRampToValueAtTime(.0001, t + at + len); o.connect(g).connect(out); o.start(t + at); o.stop(t + at + len + .02); };
      const noise = (f, at, len, v = .3, q = 1.2, to = f) => { const b = x.createBuffer(1, x.sampleRate * len, x.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; const s = x.createBufferSource(), l = x.createBiquadFilter(), g = x.createGain(); s.buffer = b; l.type = 'bandpass'; l.Q.value = q; l.frequency.setValueAtTime(f, t + at); l.frequency.exponentialRampToValueAtTime(to, t + at + len); g.gain.value = v; s.connect(l).connect(g).connect(out); s.start(t + at); };
      ({
        key: () => { const p = .85 + Math.random() * .3; noise(2600 * p, 0, .028, .5); noise(420 * p, .002, .045, .55); },
        space: () => { noise(1500, 0, .035, .5); noise(240, .002, .07, .8); },
        tick: () => noise(3400, 0, .014, .4, 3),
        tap: () => { noise(900, 0, .03, .4); },
        done: () => { tone(523, 0, .16); tone(784, .07, .28); noise(2200, 0, .03, .3); },
        undo: () => { tone(620, 0, .12); tone(415, .07, .2); },
        flip: () => noise(1100, 0, .11, .55, .8, 3200),
        fly: () => noise(500, 0, .5, .5, .9, 4200),
        gong: () => { [98, 147, 233, 311].forEach((f, i) => tone(f, 0, 2.2 - i * .4, .2 / (i + 1), 'sine', f * .985)); noise(300, 0, .08, .4); },
        bell: () => { [880, 1320, 1760].forEach((f, i) => tone(f, i * .12, .9, .12, 'sine')); },
        no: () => { tone(180, 0, .12, .22, 'square', 150); },
      })[name]?.();
    } catch {}
  },
};
addEventListener('keydown', e => { if (e.isTrusted && e.target.matches?.('input:not([type=range]),textarea') && (e.key.length === 1 || /Backspace|Enter/.test(e.key))) Sound.play(e.key === ' ' || e.key === 'Enter' ? 'space' : 'key', 'keys'); }, true);

// ---------- time wheel: drag, scroll, flick, arrow keys or type the digits ----------
function timeWheel(root, value, onChange, step = 5) {
  let [h, m] = value.split(':').map(Number); m = Math.round(m / step) * step % 60;
  root.className = 'wheel'; root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'Time');
  root.innerHTML = '<div class="wheel-band"></div><div class="wheel-col" tabindex="0" role="spinbutton" aria-label="Hour"></div><b>:</b><div class="wheel-col" tabindex="0" role="spinbutton" aria-label="Minute"></div>';
  const cols = $$('.wheel-col', root), RH = 38, emit = () => onChange(`${pad(h)}:${pad(m)}`);
  const make = (el, count, get, set, mul) => {
    let pos = get() / mul, target = pos, raf = 0, vel = 0, last = Math.round(pos), typed = '', typedAt = 0; const mod = n => ((n % count) + count) % count;
    const draw = () => {
      const c = Math.round(pos);
      el.innerHTML = [-3, -2, -1, 0, 1, 2, 3].map(o => { const s = c + o, d = s - pos, a = Math.min(1, Math.abs(d) / 3); return `<span style="transform:translateY(${d * RH * (1 - a * .16)}px) rotateX(${-d * 19}deg) scale(${1 - a * .24});opacity:${Math.max(0, 1 - a * .45)}">${pad(mod(s) * mul)}</span>`; }).join('');
      el.setAttribute('aria-valuenow', mod(c) * mul); el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', (count - 1) * mul); el.setAttribute('aria-valuetext', pad(mod(c) * mul));
      if (c !== last) { last = c; Sound.play('tick'); }
    };
    const spring = () => { cancelAnimationFrame(raf); if (calm()) { pos = target; vel = 0; return draw(); } let t0 = performance.now(); const run = t => { const dt = Math.min(.032, (t - t0) / 1000); t0 = t; vel += ((target - pos) * 210 - vel * 24) * dt; pos += vel * dt; if (Math.abs(target - pos) < .002 && Math.abs(vel) < .02) { pos = target; vel = 0; draw(); return; } draw(); raf = requestAnimationFrame(run); }; raf = requestAnimationFrame(run); };
    const go = n => { target = Math.round(n); set(mod(target) * mul); emit(); spring(); };
    let d = null, acc = 0;
    el.onpointerdown = e => { el.setPointerCapture(e.pointerId); cancelAnimationFrame(raf); d = { y: e.clientY, from: pos, ly: e.clientY, lt: e.timeStamp, v: 0 }; };
    el.onpointermove = e => { if (!d) return; const dt = Math.max(8, e.timeStamp - d.lt); d.v = d.v * .5 + ((d.ly - e.clientY) / RH * 1000 / dt) * .5; d.ly = e.clientY; d.lt = e.timeStamp; pos = d.from + (d.y - e.clientY) / RH; draw(); };
    el.onpointerup = e => { if (!d) return; const moved = Math.abs(d.y - e.clientY) > 4; if (moved) { vel = d.v; go(pos + clamp(e.timeStamp - d.lt > 85 ? 0 : d.v * .15, -7, 7)); } else { const r = el.getBoundingClientRect(); go(pos + Math.round((e.clientY - r.top - r.height / 2) / RH)); } d = null; };
    el.onpointercancel = () => { d = null; go(pos); };
    el.addEventListener('wheel', e => { e.preventDefault(); acc += e.deltaY; if (Math.abs(acc) > 24) { go(target + Math.sign(acc)); acc = 0; } }, { passive: false });
    el.onkeydown = e => {
      const k = { ArrowDown: 1, ArrowUp: -1, PageDown: 3, PageUp: -3 }[e.key];
      if (k) { e.preventDefault(); go(target + k); }
      else if (/^\d$/.test(e.key)) { typed = e.timeStamp - typedAt < 900 ? (typed + e.key).slice(-2) : e.key; typedAt = e.timeStamp; const n = Math.round(Number(typed) / mul); if (n < count) go(target + (((n - mod(target)) + count * 1.5) % count) - count / 2); }
    };
    draw(); return n => { target = target + (((n / mul - mod(target)) + count * 1.5) % count) - count / 2; spring(); };
  };
  const sh = make(cols[0], 24, () => h, v => h = v, 1), sm = make(cols[1], 60 / step, () => m, v => m = v, step);
  return { set(v) { [h, m] = v.split(':').map(Number); sh(h); sm(m); } };
}

// ---------- fuse: an action you can take back until the fuse burns out ----------
function burn(el, ms, onEnd) { // el gets a line whose lit end carries a spark
  const f = document.createElement('i'); f.className = 'fuse'; f.innerHTML = '<u></u>'; el.append(f);
  const a = f.animate([{ width: '100%' }, { width: '0%' }], { duration: ms, easing: 'linear', fill: 'forwards' });
  const over = () => a.pause(), out = () => a.play(); el.addEventListener('pointerenter', over); el.addEventListener('pointerleave', out); el.addEventListener('focusin', over); el.addEventListener('focusout', out);
  a.onfinish = () => { stop(); onEnd(); }; const stop = () => { a.onfinish = null; a.cancel(); f.remove(); el.removeEventListener('pointerenter', over); el.removeEventListener('pointerleave', out); el.removeEventListener('focusin', over); el.removeEventListener('focusout', out); };
  return stop;
}
function fuseButton(btn, { done, onDo, onUndo, onEnd, ms = 5000 }) {
  const idle = btn.innerHTML; let stop = null;
  btn.onclick = () => {
    if (stop) { stop(); stop = null; btn.innerHTML = idle; btn.classList.remove('armed'); Sound.play('undo'); onUndo?.(); return; }
    btn.classList.add('armed'); btn.innerHTML = `<span>${done}</span><b>Undo</b>`; Sound.play('done'); onDo?.();
    stop = burn(btn, ms, () => { stop = null; btn.innerHTML = idle; btn.classList.remove('armed'); onEnd?.(); });
  };
}

// ---------- fold: the save button folds into a paper plane, then lands as a tick ----------
const FOLDS = [['M4 12 Q2 11 4 10.4 L26 3.8 Q29 3 28 6 L21 28 Q20.4 30 19.3 28 L14 18 Q13.8 17.5 13.2 17.2 Z', 'M4 9 Q2 7 5 7.4 L29 11 Q31 11.4 29 13 L9 27 Q7 28 8 26 L11 16 Q11.2 15.4 10.5 15 Z'], ['M14 18 L27.5 4.5', 'M11 15.5 L29 12']];
function foldButton(btn, label, run, doneLabel = 'Saved') {
  const face = (t, p = 0) => `<svg class="plane" viewBox="0 0 32 32" aria-hidden="true"><path d="${FOLDS[0][p]}"/><path d="${FOLDS[1][p]}"/></svg><span>${t}</span>`;
  btn.classList.add('fold'); btn.innerHTML = face(label); let busy = false;
  btn.onclick = async () => {
    if (busy) return; busy = true; btn.setAttribute('aria-busy', 'true'); const w = btn.offsetWidth; btn.style.width = w + 'px'; void btn.offsetWidth;
    btn.classList.add('pending'); const pl = $('.plane', btn); let ok = true;
    if (!calm()) pl.animate([{ transform: 'none' }, { transform: 'perspective(160px) rotate(-16deg) rotateX(58deg) scale(.86)' }, { transform: 'none' }], { duration: 420, easing: 'ease-in-out' });
    setTimeout(() => $$('path', pl).forEach((p, i) => p.setAttribute('d', FOLDS[i][1])), 200);
    try { await Promise.all([run(), new Promise(r => setTimeout(r, 460))]); } catch (e) { ok = false; console.error(e); }
    if (ok) { Sound.play('fly'); if (!calm()) await pl.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(-7px,2px) rotate(6deg)', opacity: 1, offset: .2 }, { transform: 'translate(40px,-34px) rotate(-23deg)', opacity: .9, offset: .72 }, { transform: 'translate(96px,-110px) rotate(-43deg) scale(.55)', opacity: 0 }], { duration: 560, easing: 'ease-in' }).finished; } else Sound.play('no');
    btn.classList.remove('pending'); btn.innerHTML = ok ? `<svg class="plane tickd" viewBox="0 0 32 32" aria-hidden="true"><path pathLength="1" d="M5.5 16 L12.5 23 L26.5 9"/></svg><span role="status">${doneLabel}</span>` : `<span role="status">That didn't save. Try again</span>`;
    setTimeout(() => { btn.innerHTML = face(btn.dataset.label || label); btn.style.width = ''; btn.removeAttribute('aria-busy'); busy = false; }, ok ? 1700 : 2600);
  };
}

// ---------- source stack: what this note leans on, fanned out when opened ----------
function sourceStack(el, list) {
  let open = false, at = 0;
  const tile = (s, i) => `<span class="src-tile" style="--i:${i}">${s.i ? lucide(s.i, 16) : mark(s.c, 14)}</span>`;
  const draw = () => {
    const s = list[at];
    el.className = 'src' + (open ? ' open' : '');
    el.innerHTML = `<button class="src-head" aria-expanded="${open}"><span class="src-tiles">${list.map(tile).join('')}</span><span><b>${list.length} sources</b><small>${open ? `${at + 1} of ${list.length}` : 'two of your notes, one page'}</small></span></button>` + (open ? `<div class="src-body"><b>${s.t}</b><small>${s.w}</small><p>${s.x}</p><div><button class="btn ghost sm" data-s="-1">Previous</button><button class="btn ghost sm" data-s="1">Next</button><button class="btn sec sm">Open</button></div></div>` : '');
    $('.src-head', el).onclick = () => { open = !open; Sound.play('flip'); draw(); $('.src-head', el).focus(); };
    $$('[data-s]', el).forEach(b => b.onclick = () => { at = (at + Number(b.dataset.s) + list.length) % list.length; Sound.play('tick'); const d = b.dataset.s; draw(); $(`[data-s="${d}"]`, el).focus(); });
    $$('.src-tile', el).forEach((t, i) => t.classList.toggle('on', open && i === at));
  }; draw();
}

const LU = {
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>', plus: '<path d="M5 12h14M12 5v14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', share: '<path d="M12 2v13"/><path d="m16 6-4-4-4 4"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>', prev: '<path d="m15 18-6-6 6-6"/>', next: '<path d="m9 18 6-6-6-6"/>', check: '<path d="M20 6 9 17l-5-5"/>', globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>', out: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>', set: '<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h8M16 18h4"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="14" cy="18" r="2"/>', snd: '<path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>', mute: '<path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6"/>',
};
const lucide = (n, s = 18) => `<svg class="lu" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">${LU[n]}</svg>`;
