// Code questions: a small highlighter, an editor, and two runners that really run (JavaScript in a worker, x86 in a tiny emulator).
// The real app would run SQL with sql.js, which it already has, and Python or C with the tools installed on this computer.
const LANG = {
  js: { n: 'JavaScript', f: 'accepts.js', c: '//', kw: 'function return let const var if else for while of in new true false null break continue' },
  py: { n: 'Python', f: 'accepts.py', c: '#', kw: 'def return if elif else for while in not and or is None True False import from class lambda break continue pass range len print' },
  c: { n: 'C', f: 'main.c', c: '//', kw: 'int char void return if else for while struct sizeof const unsigned long float double break continue include printf' },
  asm: { n: 'x86', f: 'sum.asm', c: ';', kw: 'mov add sub inc dec cmp jmp je jne jz jnz jg jge jl jle loop imul xor and or test push pop nop ret' },
  sql: { n: 'SQL', f: 'query.sql', c: '--', kw: 'select from where group by order having join left right inner on as and or not null count sum avg min max distinct insert into values create table limit' },
};
function tokens(src, lang) {
  const L = LANG[lang], kw = new Set(L.kw.split(' ')), cm = L.c.replace(/[/\-*]/g, '\\$&'), re = new RegExp(`(${cm}.*)|("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*')|\\b(\\d+(?:\\.\\d+)?|0x[\\da-f]+)\\b|([A-Za-z_]\\w*)|(\\s+)|(.)`, 'gi');
  return src.split('\n').map(l => [...l.matchAll(re)].map(m => {
    const w = m[0]; if (m[1]) return ['cm', w]; if (m[2]) return ['st', w]; if (m[3]) return ['nu', w];
    if (m[4]) { if (kw.has(lang === 'sql' || lang === 'asm' ? w.toLowerCase() : w)) return ['kw', w]; if (lang === 'asm' && /^e?(ax|bx|cx|dx|si|di)$/i.test(w)) return ['rg', w]; const next = l.slice(m.index + w.length); return [/^\s*\(/.test(next) || (lang === 'asm' && /^:/.test(next)) ? 'fn' : 'id', w]; }
    return [m[5] ? '' : 'op', w];
  }));
}
const paintCode = (src, lang) => tokens(src, lang).map(l => l.map(([k, w]) => k ? `<span class="k-${k}">${esc(w)}</span>` : w).join('') || ' ').map(l => `<div>${l}</div>`).join('');
const minimap = (src, lang) => { const t = tokens(src, lang); let b = ''; t.forEach((l, y) => { let x = 0; for (const [k, w] of l) { if (k) b += `<rect class="k-${k}" x="${x}" y="${y * 3}" width="${w.length}" height="1.7"/>`; x += w.length; } }); return `<svg class="mmap" viewBox="0 0 48 ${Math.max(60, t.length * 3)}" preserveAspectRatio="xMinYMin meet" aria-hidden="true">${b}</svg>`; };

// ---------- x86, the ten instructions a first lab needs ----------
function x86(src, start = {}) {
  const r = { eax: 0, ebx: 0, ecx: 0, edx: 0, esi: 0, edi: 0, ...start }, lines = src.split('\n'), at = {}, prog = [], stack = [], steps = [], fail = (line, msg) => ({ error: { line, msg }, regs: r, steps }); let z = false, s = false;
  lines.forEach((l, i) => { let t = l.split(';')[0].trim(); const m = t.match(/^(\w+):\s*(.*)$/); if (m) { at[m[1].toLowerCase()] = prog.length; t = m[2]; } if (t) { const [, op, a = ''] = t.match(/^(\w+)\s*(.*)$/) || []; prog.push({ i, op: (op || '').toLowerCase(), a: a.split(',').map(x => x.trim().toLowerCase()).filter(Boolean) }); } });
  const val = (x, i) => { if (x in r) return r[x]; const n = /^-?\d+$/.test(x) ? +x : /^0x[\da-f]+$/.test(x) ? parseInt(x) : NaN; if (Number.isNaN(n)) throw { line: i, msg: x ? `“${x}” is not a register or a number` : 'This one needs another operand' }; return n; };
  const set = (x, v, i) => { if (!(x in r)) throw { line: i, msg: `Cannot store into “${x || 'nothing'}”` }; r[x] = v | 0; }, flag = v => { z = v === 0; s = v < 0; };
  const J = { jmp: () => 1, je: () => z, jz: () => z, jne: () => !z, jnz: () => !z, jg: () => !z && !s, jge: () => !s, jl: () => s, jle: () => z || s };
  try {
    for (let p = 0, n = 0; p < prog.length; n++) {
      if (n > 5000) return fail(prog[p].i, 'This loop never ends. Does anything change the flag?');
      const { i, op, a } = prog[p]; let to = p + 1; const go = l => { if (!(l in at)) throw { line: i, msg: `There is no label “${l}”` }; return at[l]; };
      if (op === 'mov') set(a[0], val(a[1] ?? '', i), i); else if (['add', 'sub', 'imul', 'xor', 'and', 'or'].includes(op)) { const x = val(a[0], i), y = val(a[1] ?? '', i), v = { add: x + y, sub: x - y, imul: x * y, xor: x ^ y, and: x & y, or: x | y }[op]; set(a[0], v, i); flag(v | 0); }
      else if (op === 'inc' || op === 'dec') { const v = val(a[0] ?? '', i) + (op === 'inc' ? 1 : -1); set(a[0], v, i); flag(v); } else if (op === 'cmp') flag(val(a[0] ?? '', i) - val(a[1] ?? '', i)); else if (op === 'test') flag(val(a[0], i) & val(a[1] ?? '', i));
      else if (op === 'loop') { r.ecx--; if (r.ecx) to = go(a[0]); } else if (J[op]) { if (J[op]()) to = go(a[0]); else go(a[0]); } else if (op === 'push') stack.push(val(a[0], i)); else if (op === 'pop') set(a[0], stack.pop() ?? 0, i); else if (op === 'ret') { steps.push({ line: i, regs: { ...r }, z }); break; } else if (op !== 'nop') throw { line: i, msg: `“${op}” is not an instruction Noxyn knows` };
      if (steps.length < 400) steps.push({ line: i, regs: { ...r }, z }); p = to;
    }
  } catch (e) { if (!e.msg) throw e; return fail(e.line, e.msg); }
  return { regs: r, steps };
}
// ---------- JavaScript, in a worker that is thrown away after 1.5 seconds ----------
const runJs = (src, fn, tests) => new Promise(ok => {
  const url = URL.createObjectURL(new Blob([`${src}\n;(()=>{const T=${JSON.stringify(tests.map(t => t.in))},line=e=>{const m=/:(\\d+):\\d+\\)?$/m.exec(e.stack||'');return m?m[1]-1:0};postMessage(T.map(a=>{const out=[];console.log=(...x)=>out.push(x.join(' '));try{const g=${fn}(...a);return{got:g===undefined?'undefined':JSON.stringify(g),out}}catch(e){return{err:e.name+': '+e.message,line:line(e),out}}}))})()`], { type: 'text/javascript' })), w = new Worker(url), end = v => { clearTimeout(t); w.terminate(); URL.revokeObjectURL(url); ok(v); };
  const t = setTimeout(() => end({ error: { line: 0, msg: 'Still running after 1.5 seconds, so Noxyn stopped it. Look for a loop that never ends.' } }), 1500);
  w.onmessage = e => end({ res: e.data }); w.onerror = e => { e.preventDefault(); end({ error: { line: Math.min((e.lineno || 1) - 1, src.split('\n').length - 1), msg: e.message.replace('Uncaught ', '') } }); };
});
async function judge(q, lang, src) { // → {error} or {cases:[{in,want,got,ok,err}]}
  if (lang === 'asm') { const cases = []; for (const t of q.tests) { const o = x86(src, t.regs); if (o.error) return { error: o.error }; cases.push({ in: t.show, want: String(t.want), got: String(o.regs[q.out]), ok: o.regs[q.out] === t.want }); } return { cases }; }
  if (lang !== 'js') return { away: `${LANG[lang].n} runs in the real app. This prototype can only run JavaScript and x86.` };
  const r = await runJs(src, q.fn, q.tests); if (r.error) return r; const e = r.res.find(x => x.err); if (e) return { error: { line: e.line, msg: e.err } };
  return { cases: q.tests.map((t, i) => ({ in: t.show, want: JSON.stringify(t.want), got: r.res[i].got, ok: r.res[i].got === JSON.stringify(t.want) })) };
}

// ---------- the editor ----------
function editor(el, { lang, src, onRun, onType, name, readonly, langs, onLang }) {
  const RUN = '<svg viewBox="0 0 12 12" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M2 .8 11 6l-9 5.2z"/></svg>';
  el.className = `ed ${readonly ? 'ro' : ''}`;
  el.innerHTML = `<header class="ed-top"><span class="ed-tab">${name || LANG[lang].f}<i></i></span><span class="ed-sp"></span>${(langs || []).map(l => `<button class="ed-lang" data-l="${l}" aria-pressed="${l === lang}">${LANG[l].n}</button>`).join('')}${onRun ? `<button class="ed-run">${RUN}Run <kbd>Ctrl Enter</kbd></button>` : ''}</header>
  <div class="ed-body"><div class="ed-gut" aria-hidden="true"></div><div class="ed-code"><div class="ed-paint" aria-hidden="true"></div>${readonly ? '' : `<textarea class="ed-in" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Your ${LANG[lang].n} code. Press Escape, then Tab, to leave."></textarea>`}</div><div class="ed-map"></div></div><footer class="ed-foot"><span class="ed-pos">Line 1, column 1</span><span>Spaces: ${lang === 'asm' ? 8 : 2}</span><span>${LANG[lang].n}</span></footer>`;
  const ta = $('.ed-in', el), paint = $('.ed-paint', el), gut = $('.ed-gut', el); let err = null, line = readonly ? -1 : 0, free = false, owed = 0;
  const draw = () => {
    const s = ta ? ta.value : src, n = s.split('\n').length; paint.innerHTML = paintCode(s, lang); const ls = [...paint.children];
    gut.innerHTML = Array.from({ length: n }, (_, i) => `<span class="${i === line ? 'on' : ''} ${err?.line === i ? 'bad' : ''}">${i + 1}</span>`).join(''); ls[line]?.classList.add('cur');
    if (err && ls[err.line]) { ls[err.line].classList.add('bad'); ls[err.line].insertAdjacentHTML('beforeend', `<em>${esc(err.msg)}</em>`); }
    $('.ed-map', el).innerHTML = minimap(s, lang); if (ta) ta.style.height = n * 24 + 'px';
  };
  const pos = () => { if (!ta) return; const b = ta.value.slice(0, ta.selectionStart).split('\n'); line = b.length - 1; $('.ed-pos', el).textContent = `Line ${b.length}, column ${b.at(-1).length + 1}`; draw(); };
  const run = async () => { const b = $('.ed-run', el); if (!b || b.disabled) return; b.disabled = true; el.classList.add('busy'); try { await onRun(ta.value); } finally { b.disabled = false; el.classList.remove('busy'); } };
  if (ta) {
    ta.value = src; ta.oninput = () => { err = null; onType?.(ta.value); pos(); }; ta.onclick = ta.onkeyup = pos; ta.onfocus = () => { free = false; };
    ta.onkeydown = e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); return run(); } if (e.key === 'Escape') { free = true; return; }
      const tab = lang === 'asm' ? '        ' : '  ', put = s => { e.preventDefault(); if (!document.execCommand('insertText', false, s)) { ta.setRangeText(s, ta.selectionStart, ta.selectionEnd, 'end'); ta.oninput(); } };
      if (e.key === 'Tab' && !free && !e.shiftKey) put(tab); if (e.key === 'Enter') { const l = ta.value.slice(0, ta.selectionStart).split('\n').at(-1), ind = l.match(/^\s*/)[0]; const nx = ta.value[ta.selectionStart]; if (/\{\s*$/.test(l) && nx === '}') { put('\n' + ind + tab + '\n' + ind); ta.selectionStart = ta.selectionEnd = ta.selectionStart - ind.length - 1; } else put('\n' + ind + (/[{:]\s*$/.test(l) && lang !== 'asm' ? tab : '')); }
      if (/^[)\]}"]$/.test(e.key) && ta.selectionStart === ta.selectionEnd && ta.value[ta.selectionStart] === e.key) { e.preventDefault(); ta.selectionStart = ta.selectionEnd = ta.selectionStart + 1; return pos(); } // type over the bracket we added
      const pair = { '(': ')', '{': '}', '[': ']', '"': '"' }[e.key]; if (e.key === '}' && owed) { const at = ta.selectionStart, up = ta.value.lastIndexOf('\n', at - 1), next = ta.value.slice(at).match(/^\s*\}/); if (next && up >= 0 && !ta.value.slice(up, at).trim()) { owed--; ta.setSelectionRange(up, at + next[0].length); return put(next[0].includes('\n') ? next[0].slice(next[0].lastIndexOf('\n')) : '\n' + next[0]); } }
      if (pair && !e.ctrlKey && ta.selectionStart === ta.selectionEnd && /^\s*$|^[)\]}]/.test(ta.value[ta.selectionStart] || '')) { put(e.key + pair); if (pair === '}') owed++; ta.selectionStart = ta.selectionEnd = ta.selectionStart - 1; }
    };
    if (onRun) $('.ed-run', el).onclick = run;
  }
  $$('.ed-lang', el).forEach(b => b.onclick = () => onLang(b.dataset.l)); draw();
  return { run, setError(e) { err = e; draw(); }, goto(n) { line = n; draw(); }, get value() { return ta ? ta.value : src; } };
}

// ---------- today's questions: cards, trace questions and code questions share one queue ----------
const ASK = [
  { kind: 'card', c: 'cmsc127', n: 'Normalization: 1NF to BCNF', q: 'When is a relation in BCNF?', a: 'For every non-trivial dependency X → Y, X is a superkey. 3NF also allows Y to be part of a key; BCNF does not.', b: 3 },
  { kind: 'trace', c: 'cmsc133', n: 'x86 loops and flags', lang: 'asm', file: 'lab5.asm', q: 'What is in EAX when this stops?', b: 2, out: 'eax', src: '        mov eax, 0\n        mov ecx, 4\nagain:\n        add eax, ecx\n        dec ecx\n        cmp ecx, 0\n        jne again\n        ret', why: 'It adds 4, 3, 2 and 1. DEC brings ECX to 0, CMP sets the zero flag, and JNE stops jumping.' },
  { kind: 'code', c: 'cmsc141', n: 'DFA minimization', q: 'Accept strings with an even number of 0s.', p: 'Write accepts(w). It gets a string of 0s and 1s and returns true when the machine ends in an accepting state.', b: 2, fn: 'accepts', langs: ['js', 'py', 'c'],
    src: { js: "// two states: even (accepting) and odd\nfunction accepts(w) {\n  let state = 'even';\n  for (const ch of w) {\n    if (ch === '0') state = 'odd';\n  }\n  return state === 'even';\n}", py: "# two states: even (accepting) and odd\ndef accepts(w):\n  state = 'even'\n  for ch in w:\n    pass\n  return state == 'even'", c: '#include <stdbool.h>\n\nbool accepts(const char *w) {\n  int zeros = 0;\n  return true;\n}' },
    fix: "// two states: even (accepting) and odd\nfunction accepts(w) {\n  let state = 'even';\n  for (const ch of w) {\n    if (ch === '0') state = state === 'even' ? 'odd' : 'even';\n  }\n  return state === 'even';\n}",
    tests: [{ in: [''], show: 'the empty string', want: true }, { in: ['1011'], show: '1011', want: false }, { in: ['1001'], show: '1001', want: true }, { in: ['0000'], show: '0000', want: true }, { in: ['10'.repeat(501)], show: '10 repeated 501 times', want: false }] },
  { kind: 'trace', c: 'cmsc127', n: 'Joins', lang: 'sql', file: 'late.sql', q: 'How many rows come back?', b: 1, answer: '2', src: 'SELECT s.name, COUNT(*) AS n\nFROM students s\nJOIN loans l ON l.student_id = s.id\nWHERE l.returned IS NULL\nGROUP BY s.name;', tables: [['students', ['id', 'name'], [[1, 'Ana'], [2, 'Ben'], [3, 'Cy']]], ['loans', ['student_id', 'book', 'returned'], [[1, 'Sipser', 'NULL'], [1, 'Codd', 'NULL'], [2, 'Knuth', '3 Mar'], [3, 'Date', 'NULL']]]], why: 'Ben returned his book, so WHERE drops him. Ana has two loans but GROUP BY folds them into one row.' },
  { kind: 'code', c: 'cmsc133', n: 'x86 loops and flags', q: 'Add up every number from 1 to ECX.', p: 'ECX already holds the number. Leave the total in EAX. Any loop is fine.', b: 1, out: 'eax', langs: ['asm'], src: { asm: '; ECX comes in, EAX goes out\n        mov eax, 0\nnext:\n        add eax, ecx\n        dec ecx\n        ' }, fix: '; ECX comes in, EAX goes out\n        mov eax, 0\nnext:\n        add eax, ecx\n        dec ecx\n        jnz next\n        ret', tests: [{ regs: { ecx: 1 }, show: 'ecx = 1', want: 1 }, { regs: { ecx: 4 }, show: 'ecx = 4', want: 10 }, { regs: { ecx: 100 }, show: 'ecx = 100', want: 5050 }] },
  { kind: 'card', c: 'cmsc141', n: 'Pumping lemma', q: 'What does a pumping lemma proof need?', a: 'A string long enough, and every way to split it.', b: 1 },
];
const KIND = { card: ['Cards', 9], trace: ['Trace', 3], code: ['Code', 2] };
