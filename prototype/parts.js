// The component sheet, page two: the bigger parts, cut out of the real pages so they can never drift from them.
const cut = (html, q, all) => { const t = document.createElement('template'); t.innerHTML = html; return all ? [...t.content.querySelectorAll(q)].map(e => e.outerHTML) : t.content.querySelector(q)?.outerHTML || ''; };
const borrow = (o, set, fn) => { const was = { ...o }; Object.assign(o, set); try { return fn(); } finally { for (const k in o) if (!(k in was)) delete o[k]; Object.assign(o, was); } }; // draw with other state, then put it back
const sysBox = (id, t, s, h, cls = '') => `<section class="sys ${cls}" data-sys="${id}">${head(t + '/', s)}${h}</section>`;
const part = (l, h, cls = '') => `<div class="var ${cls}"><small>${l}</small>${h}</div>`;

// every text colour on every surface it may sit on, measured while you look at it
const readBox = () => {
  const t = THEMES[S.theme], v = n => getComputedStyle(document.documentElement).getPropertyValue('--' + n).trim() || t[n], n1 = r => r.toFixed(1), grounds = [['bg', 'page'], ['surface', 'surface'], ['surface2', 'surface 2']];
  const say = { text: 'Midterm reviewer', muted: 'CMSC 141, problem set', faint: 'Not connected', accent: 'Open calendar', danger: '2 days late', warning: '14:00' };
  const cell = (fg, bg, x) => { const r = ratio(v(fg), v(bg)); return `<td style="background:var(--${bg});color:var(--${fg})"><b>${x}</b><em>${n1(r)}</em></td>`; };
  const fills = [['accent', 'on', 'Add task'], ['text', 'bg', 'Focus'], ['bar', 'bartext', 'CMSC 133 lab'], ['bar', 'pop', '1 h 20 m'], ['danger', 'bg', 'MATH 10 is there'], ...Object.keys(C).map(c => [c, 'on-' + c, C[c].code])];
  return sysBox('Reading', 'reading', 'measured here, in this theme. Small text needs 4.5 or more', `<table class="readt"><tr><th></th>${grounds.map(g => `<th>${g[1]}</th>`).join('')}</tr>${Object.entries(say).map(([k, x]) => `<tr><th>${k}</th>${grounds.map(g => cell(k, g[0], x)).join('')}</tr>`).join('')}</table>
    <div class="fillt">${fills.map(([b, f, x]) => `<div style="background:var(--${b});color:var(--${f})"><b>${x}</b><em>${n1(ratio(v(f), v(b)))}</em></div>`).join('')}</div>`, 'full');
};

V.components = () => {
  const at = (h, mode = 'normal') => borrow(S, { h, mode }, () => { walk(); return $('#walk').outerHTML.replace(/ (id|role|data-key)="[^"]*"/g, ''); });
  const walks = [['two hours out', at(13 + 10 / 60)], ['ten minutes left', at(14 + 22 / 60)], ['in class', at(15.5)], ['semester break', at(12, 'break')]]; $('#walk').dataset.key = ''; walk();
  const blk = (l, c, cls, sub, tag = '', m = '') => part(l, `<div class="bkh"><div class="blk ${cls}" style="--c:var(--${c});--onc:var(--on-${c})">${mark(c, 14, m)}<b>${C[c].code}${tag}</b><small>${sub}</small></div></div>`);
  const flag = part('deadline', `<div class="bkh"><i class="flag" style="top:50%;--c:var(--pe2)"></i></div>`), now = part('now', `<div class="bkh"><div class="nowl me" style="top:50%"></div></div>`);
  const cal = borrow(S, { cal: 'week', mode: 'normal' }, () => V.calendar()), mon = borrow(S, { cal: 'month' }, () => V.calendar('month')), files = borrow(S, { binder: 'cmsc141', mode: 'normal' }, () => V.files('cmsc141')), dojo = V.dojo();
  const cardF = c => `<div class="card3 still"><span class="f" style="--c:var(--${c});--onc:var(--on-${c})"><i>${mark(c, 119, 'currentColor')}</i></span></div>`, cardB = `<div class="card3 still"><span class="b"><small>answer/</small><b>${ASK[0].a}</b></span></div>`;
  // the new-task form paints by id, so give it a scratch copy to paint into
  const box = document.createElement('div'); box.hidden = true; box.innerHTML = '<div class="pick" id="ntc"></div><div class="days" id="ntd"></div><div class="days rep" id="ntr"></div><div id="ntp"></div><button id="ntadd"></button><small id="nth"></small>'; document.body.append(box);
  borrow(N, { t: '', c: 'cmsc127', d: 1, time: '23:59', rep: [1, 3], skip: new Set([17]) }, paintNew); const nt = Object.fromEntries([...box.children].map(e => [e.id, e.outerHTML.replace(/ id="[^"]*"/, '')])); box.remove();
  const tests = (label, res) => { const d = document.createElement('div'); d.id = 'tests'; d.hidden = true; document.body.append(d); borrow(S, { seen: 2, q: { res } }, testsPanel); const h = `<div class="ed ts"><div class="${d.className}">${d.innerHTML}</div></div>`; d.remove(); return part(label, h); }, T = ASK[2].tests;
  const find = `<div class="find"><label>${lucide('search')}<span class="bigin">cmsc 141</span></label><ul>${[['cmsc141', 'CMSC 141 Automata and Language Theory', 'course'], ['cmsc141', 'DFA problem set 4', 'task'], ['cmsc141', 'Midterm reviewer', 'file']].map(([c, t, k], i) => `<li><a href="#course.${c}" class="${i ? '' : 'on'}">${mark(c, 21)}<b>${t}</b><small>${k}</small></a></li>`).join('')}</ul></div>`;
  const tow = (l, st, n, b) => `<div class="scene mini">${borrow(F, { st, pick: 3 }, () => tower(n, 25))}<small>${l}</small><div class="acts">${b}</div></div>`;
  const rest = borrow(SET, { restore: 1 }, () => cut(BODY.data(), '.rest')), edit = borrow(SET, { edit: 'cmsc106', draft: { code: 'CMSC 106', title: C.cmsc106.title, mark: 'talk', tint: THEMES[S.theme].cmsc106 } }, courseEdit);
  return `<div class="system parts">
  ${sysBox('Countdown', 'countdown', 'the next class is a door, and its mark is walking there', walks.map(([l, h]) => part(l, h)).join(''), 'full')}
  ${sysBox('Calendar blocks', 'calendar-blocks', 'class, plan, drag and deadline', `<div class="bks">${blk('coming up', 'cmsc106', '', '13:00 to 14:30<span class="rm">ICS Lec 3</span>')}${blk('happening now', 'cmsc133', 'on', '14:30 to 17:30<span class="rm">ICS Lab 2</span>', ' lab', 'currentColor')}${blk('already over', 'math10', 'past', '10:00 to 11:00')}${blk('planned by you', 'cmsc127', 'plan', '11:30 to 13:00')}${blk('dragging', 'cmsc141', 'ghost', '09:00 to 10:00')}${blk('dragging onto a class', 'arts1', 'ghost no', 'MATH 10 is there')}${flag}${now}</div>`, 'full')}
  ${sysBox('Calendar rail', 'calendar-rail', 'jump to a week, place what has no time', cut(cal, '.minim') + cut(cal, '.inbox'))}
  ${sysBox('Month days', 'month-days', 'past, today, later', `<div class="month few">${cut(mon, '.month button', 1).slice(5, 11).join('')}</div>${part('due that day', `<div class="lane few">${cut(cal, '.duec', 1).slice(0, 4).join('')}</div>`)}`)}
  ${sysBox('New task', 'new-task', 'course, day, repeat, time', `<div class="ntparts"><div>${nt.ntc}</div><div>${nt.ntd}${nt.ntr}</div><div>${nt.ntp}</div><div data-wheel></div></div>`, 'full')}
  ${sysBox('Binders', 'binders', 'one per course, thicker with every file', cut(files, '.shelf'), 'full')}
  ${sysBox('Syllabus', 'syllabus', 'weeks gone, this week, exams', `<div class="fparts" style="--c:var(--cmsc141);--onc:var(--on-cmsc141)">${cut(files, '.weeks')}${cut(files, '.grade2')}${cut(files, '.found')}</div>`)}
  ${sysBox('File rows', 'file-rows', 'the sheet fills up as you read', `<div class="fparts" style="--c:var(--cmsc141);--onc:var(--on-cmsc141)"><ul class="fl2">${cut(files, '.fl2 li', 1).slice(0, 3).join('')}<li>${cut(V.files('cmsc133'), '.fl2 li').replace(/^<li>|<\/li>$/g, '')}</li></ul></div>`)}
  ${sysBox('Index card', 'index-card', 'question side in the course colour, answer on paper', `<div class="cards3">${cardF('cmsc133')}${cardB}${cardF('arts1')}</div>`, 'full')}
  ${sysBox('Make a card', 'make-a-card', 'written on the card itself', maker().replace(/<header[\s\S]*?<\/header>/, '').replace(/ id="[^"]*"/g, ''))}
  ${sysBox('Challenge', 'challenge', 'level, what it takes, and one button', cut(dojo, '.chal', 1).join(''))}
  ${sysBox('Code editor', 'code-editor', 'always dark, in every theme', `<div class="edpair"><div data-ed="idle"></div><div data-ed="bad"></div>${tests('before you run', null)}${tests('some fail', { cases: T.map((t, i) => ({ want: t.want, got: i === 2 ? 'false' : String(t.want), ok: i !== 2 })) })}</div>`, 'full')}
  ${sysBox('Search', 'search', 'one box for everything', find)}
  ${sysBox('Switched off', 'switched-off', 'grey, but still readable', `<fieldset disabled>${toggle('demoTog', 1, 'Actions', 'Finishing a task, turning a card.')}${toggle('demoTog', 0, 'Keyboard', 'A soft click while you type.')}</fieldset><div class="acts" style="margin-top:20px"><button class="btn pri" disabled>Save semester</button><button class="btn sec" disabled>Added</button></div>`)}
  ${sysBox('Menu', 'menu', 'a drawer under the bar', `<div class="menud">${menuHtml()}</div>`, 'full')}
  ${sysBox('Belt', 'belt', 'he pushes the roll one step a day', VIZ.belt(cssC, 0, 0, 1))}
  ${sysBox('Rack', 'rack', 'a plaque per solve, longer means harder', VIZ.rack(cssC, 620, 230, 3))}
  ${sysBox('Boxes', 'boxes', 'one sheet is three cards', VIZ.piles(cssC, 560, 150, 1))}
  ${sysBox('Coming up', 'coming-up', 'cards due each day', VIZ.coming(cssC))}
  ${sysBox('Focus tower', 'focus-tower', 'a window lights up every minute', `<div class="towers">${tow('ready', 'ready', 0, '<button class="btn onink">Start</button>')}${tow('11 lit, 14 to go', 'run', 11, '<button class="btn onink">Pause</button><button class="btn inkline">Stop</button>')}${tow('that one is up', 'done', 25, '<button class="btn onink">Take 5</button>')}</div>`, 'full')}
  ${sysBox('Skyline', 'skyline', 'seven days of focus', VIZ.city(cssC, 1340, 230, 1), 'full')}
  ${sysBox('Transit map', 'transit-map', 'done, on the way, planned, open', cut(V.career(), wide.matches ? '.tmap' : '.vlines'), 'full')}
  ${sysBox('Theme and accent', 'theme-and-accent', 'course colours never move', BODY.appearance(), 'full')}
  ${sysBox('Course editor', 'course-editor', 'a mark and a colour', edit.replace(/ id="[^"]*"/g, ''), 'full')}
  ${sysBox('Restore', 'restore', 'look before anything changes', rest)}
  ${sysBox('Week plan', 'week-plan', 'tap a day to change it', cut(BODY.dojo(), '.catw') + cut(BODY.dojo(), '.kit'))}
  ${sysBox('Empty, broken, loading', 'states', 'a picture, one line, one way out', `<div class="allstates three">${state('weekend', 1)}${state('save', 1)}<section class="state small loading"><small class="lab">loading</small>${loading()}</section></div>`, 'full')}
  </div>`;
};
{ // wheel and editors need a live element
  const was = after; after = r => {
    was(r); if (r !== 'components') return; timeWheel($('[data-wheel]'), '14:30', () => { }, 1); const src = ASK[2].src.js;
    editor($('[data-ed=idle]'), { lang: 'js', langs: ['js', 'py', 'c'], src, onLang() { }, onRun() { } }); editor($('[data-ed=bad]'), { lang: 'js', langs: ['js', 'py', 'c'], src: src + '\nfoo bar', onLang() { }, onRun() { } }).setError({ line: 8, msg: 'Unexpected identifier' });
  };
}
theme(); tools(); render();
