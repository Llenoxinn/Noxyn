// Posters are drawn on a canvas, then saved as PNG, or wrapped in a one-page PDF. Nothing leaves this computer.
const SIZES = { story: ['Story', 1080, 1920], post: ['Post', 1080, 1350], square: ['Square', 1080, 1080], wide: ['Wide', 1920, 1080], a4: ['A4', 1588, 2246] };
const CLASS_H = CLASSES.reduce((a, [, , f, t]) => a + t - f, 0), DUE_N = TASKS.filter(t => !t.done && t.d >= 0 && t.d < 7).length, SOLVED = RACK.reduce((a, r) => a + r[3].length, 0), HARD = RACK.flatMap(r => r[3]).filter(d => d === 5).length;
const CAREER_N = s => Object.values(CAREER).flat().filter(i => i[3] === s).length;
const POSTERS = {
  semester: { name: 'Everything', head: 'Eight weeks in,\nstill standing.', sub: '2nd Semester, AY 2026-27. Week 8 of 20.', stats: [[CLASS_H + ' h', 'of class a week'], ['220', 'cards kept'], [String(SOLVED), 'challenges solved'], ['3', 'certificates']], parts: ['week', 'piles', 'belt', 'map'] },
  calendar: { name: 'Week', head: CLASS_H + ' hours of class,\n10 hours of focus.', sub: '8 to 14 Mar 2027', stats: [[CLASS_H + ' h', 'in class'], ['10 h', 'of focus'], [String(DUE_N), 'deadlines'], ['1', 'midterm']], parts: ['week'] },
  review: { name: 'Review', head: '220 cards.\n25 of them for good.', sub: 'Each sheet is three cards. Further right means better known.', stats: [['220', 'cards'], ['25', 'in the last box'], ['14', 'due today'], ['82', 'next 14 days']], parts: ['piles', 'coming'] },
  dojo: { name: 'Dojo', head: '12 days\non the mat.', sub: 'Eighteen more and the belt changes. Longer plaques fought back.', stats: [['12', 'days in a row'], [String(SOLVED), 'solved'], ['14', 'in Web'], [String(HARD), 'at level 5']], parts: ['belt', 'rack'] },
  focus: { name: 'Focus', head: '10 hours.\nOne thing at a time.', sub: 'Every building is a block of focus. Every lit window is a minute.', stats: [['10 h', 'in seven days'], [String(BLOCKS.length), 'blocks'], ['3 h 15 m', 'on CMSC 127'], ['+2 h 10 m', 'on the week before']], parts: ['city'] },
  career: { name: 'Career', head: 'Three stops done,\nthree trains moving.', sub: 'Four lines. A solid stop is a certificate earned.', stats: [['3', 'earned'], ['3', 'in progress'], ['4', 'planned'], ['4', 'lines']], parts: ['map'] },
};
const PART = { week: ['week/', '8 to 14 Mar', 2.5], piles: ['boxes/', '1, 2, 4, 8 and 16 days', 5], coming: ['coming-up/', 'next 14 days', 4.5], belt: ['belt/', 'day 12 of 30', 4.06], rack: ['rack/', SOLVED + ' solves', 2.6], city: ['focus/', '10 h', 2.4], map: ['career/', 'four lines', 2.28] }; // name, note, width over height
const svgImg = s => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')); });

async function drawPoster(cv, o) {
  await Promise.all(['600 60px "Hubot Sans"', '500 30px "Hubot Sans"', '400 30px "Mona Sans"', '600 30px "Mona Sans"'].map(f => document.fonts.load(f)));
  const [, W, H] = SIZES[o.size], P = POSTERS[o.kind], pal = THEMES[o.theme], c = n => pal[n], x = cv.getContext('2d'); cv.width = W; cv.height = H;
  const wide = W > H * 1.3, a4 = o.size === 'a4', k = a4 ? 1.45 : 1, m = 76 * k;
  const type = (s, px, y, size, col, fam = 'Mona Sans', wt = 400, al = 'left', st) => { x.font = `${wt} ${size}px "${fam}"`; x.fontStretch = st || (fam === 'Hubot Sans' ? 'condensed' : 'normal'); x.letterSpacing = fam === 'Hubot Sans' ? `${-size * .01}px` : '0px'; x.fillStyle = c(col); x.textAlign = al; x.textBaseline = 'alphabetic'; x.fillText(s, px, y); return x.measureText(s).width; };
  const wrap = (s, max, size, fam, wt) => s.split('\n').flatMap(par => { x.font = `${wt} ${size}px "${fam}"`; x.fontStretch = fam === 'Hubot Sans' ? 'condensed' : 'normal'; const out = ['']; for (const w of par.split(' ')) { const t = (out.at(-1) + ' ' + w).trim(); if (x.measureText(t).width > max && out.at(-1)) out.push(w); else out[out.length - 1] = t; } return out; });
  x.fillStyle = c('bg'); x.fillRect(0, 0, W, H);
  // header
  x.fillStyle = c('text'); const s = 6.4 * k; MARKS.logo.forEach((r, j) => [...r].forEach((q, i) => q === '#' && x.fillRect(m + i * s * 1.18, m + j * s * 1.18, s, s)));
  type('noxyn', m + 52 * k, m + 28 * k, 32 * k, 'text', 'Hubot Sans', 700);
  type(o.name && o.show.name ? o.name : 'Mon 8 Mar 2027', W - m, m + 26 * k, 23 * k, 'muted', 'Mona Sans', 400, 'right');
  // headline
  const colW = wide ? W * .36 : W - m * 2; let hs = (wide ? 92 : o.size === 'square' ? 88 : 124) * k, lines;
  do { lines = wrap(o.head, colW, hs, 'Hubot Sans', 600); hs -= 4; } while (lines.length > (wide ? 4 : 3) && hs > 40); hs += 4;
  let y = m + (wide ? 170 : o.size === 'story' ? 150 : 96) * k + hs * .72;
  for (const l of lines) { type(l, m, y, hs, 'text', 'Hubot Sans', 600); y += hs * 1.03; }
  y -= hs * .42; for (const l of wrap(P.sub, colW, 28 * k, 'Mona Sans', 400)) { type(l, m, y, 28 * k, 'muted'); y += 40 * k; }
  // stats
  const foot = H - m, stats = o.show.stats ? P.stats : []; let bottom = foot - (o.show.credit ? 46 * k : 0);
  if (stats.length) {
    const cols = wide ? 2 : 4, sw = colW / cols, rows = Math.ceil(stats.length / cols), sy = bottom - rows * 118 * k + 30 * k;
    stats.forEach(([n, t], i) => { const px = m + (i % cols) * sw, py = sy + Math.floor(i / cols) * 118 * k; x.fillStyle = c('strong'); if (i % cols === 0) x.fillRect(m, py - 34 * k, colW, 2 * k); let z = 54 * k; x.font = `600 ${z}px "Mona Sans"`; x.fontStretch = 'condensed'; while (x.measureText(n).width > sw - 14 * k) { z -= 2; x.font = `600 ${z}px "Mona Sans"`; } type(n, px, py + 24 * k, z, 'text', 'Mona Sans', 600, 'left', 'condensed'); type(t, px, py + 58 * k, (wide ? 21 : 22) * k, 'muted'); });
    if (!wide) bottom = sy - 74 * k;
  } else if (!wide) bottom -= 30 * k;
  if (o.show.credit) type('made with noxyn', wide ? W - m : m, foot, 23 * k, 'faint', 'Mona Sans', 400, wide ? 'right' : 'left');
  // pictures
  const parts = P.parts, vx = wide ? W * .36 + m * 2 : m, vw = W - m - vx, vy = wide ? m + 90 * k : y + 26 * k, vh = (wide ? foot - 60 * k : bottom) - vy;
  const four = parts.length === 4, rows = four ? (wide || o.size === 'square' || o.size === 'post' ? [parts.slice(0, 2), parts.slice(2)] : [[parts[0]], [parts[1]], parts.slice(2)]) : parts.map(p => [p]), gap = 48 * k, lab = parts.length > 1 ? 46 * k : 0, cell = r => (vw - gap * (r.length - 1)) / r.length;
  const ideal = rows.map(r => Math.max(...r.map(p => cell(r) / PART[p][2]))), room = vh - gap * (rows.length - 1) - lab * rows.length, fit = parts.length === 1 ? room / ideal[0] : Math.min(1.25, room / ideal.reduce((a, b) => a + b)); let oy = vy;
  for (const [n, r] of rows.entries()) {
    const cw = cell(r), ih = ideal[n] * fit;
    for (const [q, p] of r.entries()) {
      const [name, note] = PART[p], cx = vx + q * (cw + gap), h = p === 'belt' || p === 'map' ? Math.min(ih, cw / PART[p][2]) : p === 'city' ? Math.min(ih, cw * .72) : ih;
      if (lab) { const lw = type(name, cx, oy + 24 * k, 32 * k, 'text', 'Hubot Sans', 500); x.font = `400 ${23 * k}px "Mona Sans"`; x.fontStretch = 'normal'; if (lw + x.measureText(note).width + 24 * k < cw) type(note, cx + cw, oy + 24 * k, 23 * k, 'muted', 'Mona Sans', 400, 'right'); }
      const im = await svgImg(VIZ[p](c, cw, h, p === 'rack' ? (h > cw * .75 ? 2 : 3) : undefined).replace('viewBox', `width="${cw}" height="${h}" preserveAspectRatio="xMinYMid meet" viewBox`)); x.drawImage(im, cx, oy + lab, cw, h);
    }
    oy += ih + lab + gap;
  }
}
const blobOf = (cv, t = 'image/png', q) => new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('no image')), t, q));
async function pdfOf(cv) { // the smallest valid PDF: one page holding one JPEG
  const img = new Uint8Array(await (await blobOf(cv, 'image/jpeg', .95)).arrayBuffer()), W = cv.width, H = cv.height, pw = W > H ? 842 : 595.28, ph = +(pw * H / W).toFixed(2), enc = new TextEncoder(), parts = [], off = []; let len = 0;
  const put = d => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); len += b.length; }, obj = (n, d) => { off[n] = len; put(`${n} 0 obj\n${d}\nendobj\n`); };
  put('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>'); obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pw} ${ph}]/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R>>`);
  const s = `q ${pw} 0 0 ${ph} 0 0 cm /I Do Q`; obj(4, `<</Length ${s.length}>>\nstream\n${s}\nendstream`);
  off[5] = len; put(`5 0 obj\n<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${img.length}>>\nstream\n`); put(img); put('\nendstream\nendobj\n');
  const xr = len; put(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map(i => String(off[i]).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
const saveAs = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
