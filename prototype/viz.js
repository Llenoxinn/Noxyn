// Every place has its own picture, so you can tell them apart without reading the title:
// time = square cells, review = piles of paper, dojo = someone unrolling a belt and a plaque rack, focus = a skyline, career = a transit map.
// Each function returns SVG shapes. `c` turns a token name into a colour, so the page and the posters share one drawing.
const cssC = n => `var(--${n})`;
const seed = n => { const x = Math.sin(n * 127.1) * 43758.5; return x - Math.floor(x); };
const R = (x, y, w, h, f, o = '') => `<rect x="${+x.toFixed(2)}" y="${+y.toFixed(2)}" width="${+w.toFixed(2)}" height="${+h.toFixed(2)}" fill="${f}" ${o}/>`;
function pixels(rows, x, y, s, f, o = '') { // merge each row into runs so no hairlines show between pixels
  let out = '';
  rows.forEach((r, j) => { for (const m of r.matchAll(/#+/g)) out += R(x + m.index * s, y + j * s, m[0].length * s, s, f, o); });
  return out;
}
const svg = (w, h, body, cls = '', label = '') => `<svg class="${cls}" viewBox="0 0 ${w} ${h}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} shape-rendering="${cls.includes('soft') ? 'auto' : 'crispEdges'}">${body}</svg>`;
const mark = (id, size = 21, color) => `<svg class="mark" width="${size}" height="${size}" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true">${pixels(MARKS[id], 0, 0, 1, color || (LIGHTC[id] ? cssC(id) : 'currentColor'))}</svg>`;
// Phone tabs only. Outline when resting, solid with a cut-out when you are there. The calendar shows the real date.
const TABI = {
  today: ['<path d="M6.2 16.2a5.8 5.8 0 0 1 11.6 0z"/><path d="M2.5 20.2h19M12 3.6v2.9M4.3 7.2l2 2M19.7 7.2l-2 2"/>', '<path d="M10 13.4v.9M14 13.4v.9"/>'],
  tasks: ['<path d="M19.6 12.4v5a3 3 0 0 1-3 3H6.4a3 3 0 0 1-3-3V7.2a3 3 0 0 1 3-3h7.4"/>', '<path class="h" d="m8 11 3.600 3.800L21.200 4.200"/><path class="t" d="m8 11 3.600 3.800L21.200 4.200"/>'],
  calendar: ['<path d="M3.4 8a3 3 0 0 1 3-3h11.2a3 3 0 0 1 3 3v9.4a3 3 0 0 1-3 3H6.4a3 3 0 0 1-3-3z"/><path d="M8 2.8v4M16 2.8v4"/>', '<text x="12" y="17.4" text-anchor="middle">8</text>'],
  study: ['<path d="M12 6.6C9.8 4.9 6.700 4.300 2.800 4.500v13.300c3.900-.2 7 .5 9.200 2.200 2.200-1.700 5.300-2.400 9.200-2.200V4.500c-3.900-.2-7 .4-9.200 2.100z"/>', '<path d="M12 6.8v12.600M16 8.700v5l1.600-1.300 1.600 1.200V8.400"/>'],
  dojo: ['<path d="M2.400 4.200c3 1.300 6.200 1.800 9.600 1.800s6.600-.5 9.600-1.800l-.6 4.300H3z"/><path d="M6.600 8.500v12M17.400 8.500v12M4.600 13h14.800"/>', ''],
};
const tabIcon = (id, on) => `<svg class="tabi ${on ? 'on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><g class="a">${TABI[id][0]}</g><g class="z">${TABI[id][1]}</g></svg>`;
// a speaker whose bars stand up when sound is on and lie flat when it is off
const soundIcon = on => `<svg class="sndi ${on ? 'on' : ''}" viewBox="0 0 26 20" width="26" height="20" aria-hidden="true"><path d="M1 7.200h3.400L9.600 2.600c.6-.5 1.400-.1 1.400.7v13.400c0 .8-.8 1.200-1.400.7L4.400 12.800H1c-.5 0-1-.4-1-1V8.200c0-.6.5-1 1-1z"/>${[[14, 6], [18, 12], [22, 17]].map(([x, h], i) => on ? `<rect style="--i:${i}" x="${x}" y="${10 - h / 2}" width="2.400" height="${h}" rx="1.200"/>` : `<rect x="${x}" y="8.800" width="2.400" height="2.400" rx="1.200"/>`).join('')}</svg>`;

const VIZ = {
  belt(c, w = 0, h = 0, lab = 0, crop = '') { // the roll is what is left before the next belt; pushing it lays one stitch a day
    const D = STREAK.length, G = 30, X = d => 24 + d * 25, F = 168, xr = X(D), r = 20 + 34 * Math.sqrt((G - D) / G), cx = xr + r * .3, cy = F - r, T = (x, y, t, o = '') => lab ? `<text x="${x}" y="${y}" fill="${c('muted')}" font-size="13" text-anchor="middle" ${o}>${t}</text>` : '';
    let b = `<circle cx="742" cy="112" r="92" fill="${c('f1')}"/><path d="M0 ${F + 1}H830" stroke="${c('text')}" stroke-width="2.500"/>`;
    for (let i = 0; i < 9; i++) b += `<path d="M${30 + i * 96} ${F + 34 - (i % 2) * 12}h58" stroke="${c('strong')}" stroke-width="2" stroke-linecap="round" ${lab ? 'opacity="0"' : ''}/>`;
    for (let d = 0; d <= G; d++) if (d > D) b += `<path d="M${X(d)} ${F + 2}v${d % 5 ? 6 : 12}" stroke="${c('strong')}" stroke-width="2"/>`;
    for (const d of [5, 10, 15, 20, 25]) b += T(X(d), F + 30, d);
    // the gate at day 30 with the next belt on it
    b += `<g fill="${c('accent')}"><path d="M716 66c18 7 38 8 58 8s40-1 58-8l-4 15H720z"/><path d="M724 92h100v9H724zM736 80h10v88h-10zM802 80h10v88h-10z"/></g><path d="M752 101v34M796 101v34" stroke="${c('text')}" stroke-width="2"/><path d="M748 128h52v12h-52z" fill="${c('f3')}"/><path d="M768 124h13v20h-13zM767 142l-9 22h10l8-20zM782 142l9 22h-10l-8-20z" fill="${c('f3')}" stroke="${c('bg')}" stroke-width="1.500"/>` + T(774, F + 30, 'day 30, next belt', `style="font-weight:600;fill:${c('text')}"`);
    // belt already unrolled
    b += R(8, F - 15, xr - 8 + r * .3, 15, c('belt'), 'rx="2"');
    STREAK.forEach((n, i) => { const x = X(i) + 5, hh = 3 + n * 1.5; b += `<path class="stitch" style="--i:${i}" d="M${x + 3} ${F - 7.5 - hh}h8l-4 ${hh * 2}h-8z" fill="${c(i === D - 1 ? 'pop' : 'f3')}" stroke="${c('belt')}" stroke-width="1"/>`; });
    // stripes earned on the way
    for (const [d, t] of [[7, '7 days'], [14, '14 days'], [21, '21 days']]) if (D - d > 7 || d - D > 4) b += `<path d="M${X(d)} ${F}v-93" stroke="${c('text')}" stroke-width="2.500"/><path d="M${X(d)} ${F - 93}h-34l7 9-7 9h34z" fill="${c(d < D ? 'accent' : 'bg')}" stroke="${c('text')}" stroke-width="2.500" stroke-linejoin="round"/>` + T(X(d) - 17, F - 100, t);
    // roll
    let sp = ''; for (let a = 0, k = 0; k < 90; k++, a += .3) { const q = 5 + (r - 8) * k / 90; sp += (k ? 'L' : 'M') + (cx + Math.cos(a) * q).toFixed(1) + ' ' + (cy + Math.sin(a) * q).toFixed(1); }
    b += `<g class="roll" style="transform-origin:${cx}px ${cy}px"><circle cx="${cx}" cy="${cy}" r="${r}" fill="${c('belt')}"/><path d="${sp}" fill="none" stroke="${c('f3')}" stroke-width="2" stroke-opacity=".75"/><circle cx="${cx}" cy="${cy}" r="4" fill="${c('pop')}"/></g>`;
    // the one pushing it
    const o = xr - 324, P = (d, a, q, col = c('surface')) => `<path d="${d}" fill="none" stroke="${c('text')}" stroke-width="${a}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${q}" stroke-linecap="round" stroke-linejoin="round"/>`;
    b += `<g class="pusher"><g transform="translate(${o} 0)">` + P('M262 74Q276 88 293 100', 15, 10) + P('M222 112L200 130 178 143', 20, 15) + P('M222 112L246 126 236 143', 20, 15) + P('M222 108L254 72', 31, 26) + `<path d="M207 99l27 18" stroke="${c('text')}" stroke-width="8"/><path d="M212 104l-20 3M212 106l-15 13" stroke="${c('text')}" stroke-width="5" stroke-linecap="round"/><path d="M243 62l3 20 14 5" fill="none" stroke="${c('text')}" stroke-width="2"/>` + P('M256 74Q272 80 290 84', 15, 10)
      + `<circle cx="273" cy="49" r="16" fill="${c('surface')}" stroke="${c('text')}" stroke-width="2.500"/><path d="M258 44a16 16 0 0 1 27-7l-4 5z" fill="${c('text')}"/><circle cx="262" cy="30" r="5.500" fill="${c('text')}"/><path d="M257 45l31 1" stroke="${c('accent')}" stroke-width="5"/><path d="M258 45q-12-6-22 1M258 47q-10 2-16 10" fill="none" stroke="${c('accent')}" stroke-width="3.500" stroke-linecap="round"/><path d="M279 52l5 2-5 2.500M283 60h-6" fill="none" stroke="${c('text')}" stroke-width="2" stroke-linecap="round"/><circle cx="293" cy="92" r="5" fill="${c('surface')}" stroke="${c('text')}" stroke-width="2.500"/><path d="M172 148.500h18M230 148.500h18" stroke="${c('text')}" stroke-width="9" stroke-linecap="round"/><path d="M296 26l5-7M302 36l8-4" stroke="${c('text')}" stroke-width="2" stroke-linecap="round"/></g></g>`;
    return `<svg class="soft belt-scene" viewBox="${crop || `0 0 836 ${lab ? 206 : 206}`}" role="img" aria-label="Day ${D} of 30 towards the next belt">${b}</svg>`;
  },
  rack(c, w = 640, h = 210, cols = 3) { // each plaque is one solve, longer for harder ones, like the name boards in a real dojo
    const cw = w / cols, rows = Math.ceil(RACK.length / cols), rh = h / rows; let b = '';
    RACK.forEach(([id, , , d], i) => {
      const x = (i % cols) * cw, y = Math.floor(i / cols) * rh + rh * .24, max = 14, st = (cw - rh * .16) / max, u = rh * .62 / 5;
      b += pixels(MARKS[id], x, y - rh * .22, rh * .17 / 7, c('text')) + R(x, y, cw - rh * .16, rh * .028, c('text'));
      for (let k = 0; k < max; k++) {
        const px = x + k * st + st * .16, pw = st * .68, lv = d[k];
        if (!lv) { b += R(px + pw * .38, y, pw * .24, rh * .06, c('strong')); continue; }
        const ph = u * (lv * .74 + 1.1);
        b += `<g class="plaque" style="--i:${k + i * 2}">${R(px + pw * .42, y, pw * .16, rh * .09, c('text'))}<rect x="${px}" y="${y + rh * .08}" width="${pw}" height="${ph}" rx="${pw * .16}" fill="${c(lv > 3 ? 'f4' : lv > 1 ? 'f3' : 'f2')}"/>${R(px + pw * .4, y + rh * .115, pw * .2, pw * .2, c('bg'))}</g>`;
      }
    });
    return svg(w, h, b, 'soft', 'Solved challenges by category. Longer plaques were harder.');
  },
  piles(c, w = 560, h = 150, hot = -1) { // each sheet is three cards, seen from the side
    const cw = w / 5, pw = cw * .72, sh = h / 24; let b = '';
    BOXES.forEach((n, i) => {
      for (let k = 0; k < Math.round(n / 3); k++) b += `<rect class="sheet" style="--i:${k}" x="${(i * cw + 4 + (seed(i * 31 + k) - .5) * cw * .1).toFixed(1)}" y="${(h - (k + 1) * sh).toFixed(1)}" width="${pw.toFixed(1)}" height="${(sh * .68).toFixed(1)}" rx="${(sh * .2).toFixed(1)}" fill="${c(i === hot ? 'text' : ['f2', 'f2', 'f3', 'f3', 'f4'][i])}"/>`;
    });
    return svg(w, h, b, 'soft', 'Cards in each of the five boxes');
  },
  coming(c, w = 560, h = 130) {
    const cw = w / 14, sh = h / 13; let b = '';
    COMING.forEach((n, i) => { for (let k = 0; k < n; k++) b += `<rect x="${(i * cw + (seed(i * 7 + k) - .5) * 3 + 2).toFixed(1)}" y="${(h - (k + 1) * sh).toFixed(1)}" width="${(cw * .72).toFixed(1)}" height="${(sh * .62).toFixed(1)}" rx="1.5" fill="${c(i ? 'f3' : 'accent')}"/>`; });
    return svg(w, h, b, 'soft', 'Cards due over the next 14 days');
  },
  city(c, w = 560, h = 210, lab = 0, dark = 0) { // a block of focus is a building, and every lit window is one minute
    const G = [...new Set(BLOCKS.map(b => b[2]))], n = BLOCKS.length, gap = w * .022, bw = (w - gap * (G.length - 1)) / n * .9, gp = bw / 9, floor = h - (lab ? 24 : 3), fh = (floor - bw * .8) / 15.5; let b = '', x = 0;
    G.forEach((d, gi) => {
      const x0 = x; BLOCKS.filter(k => k[2] === d).forEach(([id, m], i) => {
        const fl = Math.ceil(m / 5), bh = fl * fh + fh * .5, y = floor - bh, k = Math.floor(seed(gi * 9 + i * 5 + m) * 4), col = c(id), wn = bw / 5, sg = bw * .5 / 7;
        b += `<g class="bldg" style="--i:${gi * 2 + i}">` + R(x, y, bw, bh, col) + (k === 0 ? R(x + bw * .2, y - bw * .16, bw * .6, bw * .17, col) + R(x + bw * .47, y - bw * .62, bw * .06, bw * .5, col) : k === 1 ? `<path d="M${x} ${y + .3}L${x + bw / 2} ${y - bw * .36}L${x + bw} ${y + .3}Z" fill="${col}"/>` : k === 2 ? R(x + bw * .16, y - bw * .34, bw * .3, bw * .26, col, `rx="${bw * .04}"`) + R(x + bw * .2, y - bw * .1, bw * .05, bw * .12, col) + R(x + bw * .37, y - bw * .1, bw * .05, bw * .12, col) : R(x, y - bw * .22, bw * .55, bw * .23, col));
        for (let q = 0; q < m; q++) b += R(x + (q % 5) * wn + wn * .24, floor - (Math.floor(q / 5) + 1) * fh + fh * .16, wn * .52, fh * .56, dark ? '#ffe9a8' : c('bg'));
        b += '</g>'; x += bw + gp;
      });
      if (lab) b += `<text x="${(x0 + x - gp) / 2}" y="${h - 5}" font-size="13" text-anchor="middle" fill="${c('muted')}">${d}</text>`;
      x += gap - gp;
    });
    b += R(0, floor, w, 2.5, c(dark ? 'bartext' : 'text'), dark ? 'opacity=".4"' : '');
    return svg(w, h, b, 'soft', 'Focus over the last seven days. Each building is one block, each window one minute.');
  },
  map(c, w = 1344, h = 560, live = 0) { // four lines, one stop per certificate; a solid stop is earned, the train is what you are on now
    const M = MAPG, cols = { offensive: c('f4'), defensive: c('f3'), networking: c('text'), ai: c('accent') }, sc = live ? 1 : 1.5; let b = '';
    if (live) for (const [x, t] of [[M.x(0) - 48, 'starter'], [M.x(3) - 48, 'intermediate'], [M.x(6) - 48, 'advanced']]) b += `<path d="M${x} 0V${M.H}" stroke="${c('strong')}" stroke-width="1.500" stroke-dasharray="3 7"/><text x="${x + 10}" y="14" fill="${c('muted')}" font-size="13.500">${t}</text>`;
    M.keys.forEach((k, i) => {
      const st = M.stops(k), last = st.at(-1), far = Math.max(-1, ...st.map((s, j) => s.it[3] >= 2 ? j : -1)), tx = 26 + i * 9, oy = M.H / 2, y0 = M.y(i, 0), dir = y0 < oy ? -1 : 1, path = upto => { let d = `M${tx} ${oy}V${y0 - dir * 18}Q${tx} ${y0} ${tx + 18} ${y0}`, z = 0; for (const s of st) { if (s.slot > upto) break; const nz = M.zone(s.slot); if (nz > z) { const bx = M.x(M.first[nz]) - 58; for (; z < nz; z++) d += `H${bx - (nz - z - 1) * 24}l24 -24`; } d += `H${s.x}`; } return d; };
      b += `<path d="${path(9)}" fill="none" stroke="${cols[k]}" stroke-width="${4 * sc}" stroke-dasharray="${1.5 * sc} ${8 * sc}" stroke-linecap="round" opacity=".75"/>`; if (far >= 0) b += `<path class="line" pathLength="1" d="${path(st[far].slot)}" fill="none" stroke="${cols[k]}" stroke-width="${9 * sc}" stroke-linejoin="round"/>`;
      b += `<path d="M${last.x} ${last.y - 11 * sc}v${22 * sc}" stroke="${cols[k]}" stroke-width="${5 * sc}"/>`;
      for (const s of st) { const z = s.it[3], C = (r, f, e = '') => `<circle cx="${s.x}" cy="${s.y}" r="${r * sc}" fill="${f}" ${e}/>`;
        b += z === 3 ? C(14, cols[k]) + `<path d="M${s.x - 6 * sc} ${s.y}l${4.5 * sc} ${4.5 * sc} ${8 * sc} ${-9 * sc}" fill="none" stroke="${c('bg')}" stroke-width="${3 * sc}" stroke-linecap="round" stroke-linejoin="round"/>` : z === 1 ? C(10, c('bg'), `stroke="${cols[k]}" stroke-width="${4 * sc}"`) : z === 0 ? C(6.5, c('bg'), `stroke="${cols[k]}" stroke-width="${2.5 * sc}"`) : `<g class="train" transform="translate(${s.x} ${s.y}) scale(${sc})"><rect x="-31" y="-14" width="56" height="26" rx="7" fill="${cols[k]}" stroke="${c('bg')}" stroke-width="3"/><path d="M11-11h6q5 0 6 5l1 6H11z" fill="${c('bg')}"/><path d="M-25-8h8v8h-8zM-13-8h8v8h-8zM-1-8h8v8h-8z" fill="${c('bg')}"/><circle cx="-20" cy="13" r="4" fill="${cols[k]}"/><circle cx="14" cy="13" r="4" fill="${cols[k]}"/></g>`; }
    });
    b += `<rect x="14" y="${M.H / 2 - 17}" width="50" height="34" rx="17" fill="${c('bg')}" stroke="${c('text')}" stroke-width="4"/>` + (live ? `<text x="39" y="${M.H / 2 + 5}" text-anchor="middle" font-size="14" font-weight="600" fill="${c('text')}">you</text>` : '');
    return svg(M.W, M.H, b, 'soft', 'Career map: four lines of certificates');
  },
  week(c, w = 560, h = 300) {
    const cw = w / 7, u = h / 15; let b = '';
    for (let d = 0; d < 7; d++) for (let t = 0; t < 15; t++) for (let q = 0; q < 3; q++) b += R(d * cw + q * (cw * .31), t * u, cw * .28, u * .86, c('f0'), 'rx="1.5"');
    PLANS.forEach(([, d, a, z]) => { b += R(d * cw, (a - 7) * u, cw * .9, (z - a) * u - u * .14, c('f2'), 'rx="2.5"'); });
    CLASSES.forEach(([id, d, a, z]) => { const s = Math.min(cw * .34, (z - a) * u * .7) / 7; b += R(d * cw, (a - 7) * u, cw * .9, (z - a) * u - u * .14, c(id), 'rx="2.5"') + pixels(MARKS[id], d * cw + cw * .07, (a - 7) * u + u * .13, s, c('on-' + id)); });
    TASKS.filter(t => t.d >= 0 && t.d < 7).forEach(t => { b += R(t.d * cw + cw * .74, (t.h - 7) * u - u * .3, u * .56, u * .56, c('text'), `rx="1" stroke="${c('bg')}" stroke-width="1.5"`); });
    return svg(w, h, b, 'soft', 'The week of 8 March');
  },
};

// where every stop on the career map sits
const MAPG = { W: 1344, H: 590, first: [0, 3, 6], keys: ['offensive', 'defensive', 'networking', 'ai'], x: n => 128 + n * 174, zone: n => n < 3 ? 0 : n < 6 ? 1 : 2, y(i, slot) { return 92 + i * 138 - this.zone(slot) * 24; },
  stops(k) { const n = { starter: 0, intermediate: 3, advanced: 6 }, i = this.keys.indexOf(k); return CAREER[k].map((it, j) => { const slot = n[it[4]]++; return { it, j, slot, x: this.x(slot), y: this.y(i, slot) }; }); } };
