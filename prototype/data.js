// Sample data. Dates sit in week 10 of 2027, the same week as the Figma file.
const MARKS = {
  arts1: ['.......', '#######', '#....##', '#..#..#', '#.###.#', '#######', '.......'],
  math10: ['#######', '#.....#', '#.###.#', '#.#.#.#', '#.#...#', '#.#####', '#......'],
  cmsc106: ['.###...', '#...#..', '#.#.#..', '#...#..', '.###...', '....##.', '.....##'],
  cmsc127: ['.#####.', '#.....#', '#######', '#.....#', '#######', '#.....#', '.#####.'],
  cmsc133: ['.#.#.#.', '#######', '.#...#.', '##.#.##', '.#...#.', '#######', '.#.#.#.'],
  cmsc141: ['.#####.', '#.....#', '#.###.#', '#.#.#.#', '#.###.#', '#.....#', '.#####.'],
  pe2: ['.......', '##...##', '##...##', '#######', '##...##', '##...##', '.......'],
  web: ['.......', '..#.#..', '.#...#.', '#..#..#', '.#...#.', '..#.#..', '.......'],
  forensics: ['.###...', '#...#..', '#...#..', '#...#..', '.###...', '.....#.', '......#'],
  pwn: ['.......', '.#####.', '#.#.#.#', '#######', '.#####.', '..#.#..', '.......'],
  reversing: ['....#..', '#######', '....#..', '.......', '..#....', '#######', '..#....'],
  stego: ['.......', '#######', '#.....#', '#..#..#', '#.###.#', '#######', '.......'],
  osint: ['..###..', '.#...#.', '.#.#.#.', '.#...#.', '..#.#..', '...#...', '.......'],
  logo: ['####.', '#...#', '#...#', '#...#', '#...#'],
};

const SHORT = { 3: 'ER diagram', 4: 'Handout', 5: 'Quiz 3', 6: 'Paper', 7: 'Lab 5', 8: 'Midterm', 9: 'Slides', 10: 'Exercise 7', 11: 'Log' };
const DOOR = { shut: ['.#######.', '.#.....#.', '.#.....#.', '.#.....#.', '.#...#.#.', '.#.....#.', '.#.....#.', '.#.....#.', '#########'], open: ['.#######.', '.#...###.', '.#...####', '.#...####', '.#...#.##', '.#...####', '.#...####', '.#...###.', '#########'] };

const C = {
  arts1: { code: 'ARTS 1', title: 'Critical Perspectives in the Arts' }, math10: { code: 'MATH 10', title: 'Mathematics, Culture, and Society' },
  cmsc106: { code: 'CMSC 106', title: 'Social Issues in Computing' }, cmsc127: { code: 'CMSC 127', title: 'File Processing and Database Systems' },
  cmsc133: { code: 'CMSC 133', title: 'Computer Organization and Assembly' }, cmsc141: { code: 'CMSC 141', title: 'Automata and Language Theory' }, pe2: { code: 'PE 2', title: 'Physical Education' },
};
// day 0 is Monday
const CLASSES = [
  ['math10', 0, 10, 11, ''], ['cmsc133', 0, 14.5, 17.5, 'ICS Lab 2', 'lab'], ['arts1', 1, 8.5, 10, 'AS 101'], ['cmsc106', 1, 13, 14.5, 'ICS Lec 3'], ['cmsc141', 1, 15, 16.5, 'ICS Lec 2'],
  ['math10', 2, 10, 11, ''], ['cmsc133', 2, 11, 12, ''], ['cmsc127', 2, 15, 16.5, 'ICS Lec 1'], ['arts1', 3, 8.5, 10, 'AS 101'], ['cmsc106', 3, 13, 14.5, 'ICS Lec 3'],
  ['math10', 4, 10, 11, ''], ['cmsc127', 4, 13, 14.5, 'ICS Lec 1'], ['cmsc141', 4, 15, 16.5, 'ICS Lec 2'], ['pe2', 5, 7, 9, 'Gym'],
];
let PLANS = [['ER diagram', 0, 11.5, 13, 'cmsc127'], ['DFA problem set 4', 1, 19, 21, 'cmsc141'], ['Lab 5 prep', 2, 19.5, 21, 'cmsc133']];
let INBOX = [['Reading: Sipser ch. 2', 'cmsc141', 60], ['Presentation slides', 'arts1', 120], ['Fitness log', 'pe2', 30]];
let TASKS = [
  { id: 1, t: 'DFA problem set 4', c: 'cmsc141', k: 'problem set', d: -2, h: 23 }, { id: 2, t: 'Reading: Sipser ch. 2', c: 'cmsc141', k: 'reading', d: -1, h: 18 },
  { id: 3, t: 'ER diagram for library schema', c: 'cmsc127', k: 'project', d: 0, h: 14 }, { id: 4, t: 'Read the Lab 5 handout', c: 'cmsc133', k: 'before lab', d: 0, h: 14.5 },
  { id: 5, t: 'MATH 10 quiz 3', c: 'math10', k: 'quiz', d: 0, h: 19 }, { id: 6, t: 'Reflection paper: Baroque', c: 'arts1', k: 'paper', d: 0, h: 21.5 },
  { id: 7, t: 'Lab 5: assembly loops', c: 'cmsc133', k: 'lab', d: 1, h: 10 }, { id: 8, t: 'CMSC 141 midterm', c: 'cmsc141', k: 'exam', d: 2, h: 13 },
  { id: 9, t: 'Group presentation slides', c: 'arts1', k: 'group', d: 3, h: 15 }, { id: 10, t: 'Exercise 7: pointers', c: 'cmsc106', k: 'exercise', d: 4, h: 17 }, { id: 12, t: 'Submit Lab 4 report', c: 'cmsc133', k: 'lab', d: 0, h: 11, done: 1, at: '10:41' }, { id: 13, t: 'Print the Lab 5 handout', c: 'cmsc133', k: 'errand', d: 0, h: 13, done: 1, at: '12:58' },
  { id: 11, t: 'Fitness log', c: 'pe2', k: 'log, weekly', d: 6, h: 8 },
];
const ROOM = [{ t: 'Problem set 5: CFGs', c: 'cmsc141', s: 'Assigned', w: 'Mon 15 Mar' }, { t: 'Library schema, final', c: 'cmsc127', s: 'Assigned', w: 'Fri 19 Mar' }, { t: 'Lab 4 report', c: 'cmsc133', s: 'Turned in', w: 'today, 10:41' }, { t: 'Quiz 2', c: 'math10', s: 'Returned', w: 'Fri 5 Mar' }];
let CARDS = [
  { c: 'cmsc127', n: 'Normalization: 1NF to BCNF', q: 'When is a relation in BCNF?', a: 'For every non-trivial dependency X → Y, X is a superkey. 3NF also allows Y to be part of a key; BCNF does not.', b: 3 },
  { c: 'cmsc141', n: 'Pumping lemma', q: 'What does a pumping lemma proof need?', a: 'A string long enough, and every way to split it.', b: 1 },
  { c: 'cmsc133', n: 'x86 loops and flags', q: 'Which flag does JNE read?', a: 'ZF. It jumps when the zero flag is 0.', b: 2 },
];
const BOXES = [38, 52, 61, 44, 25], GAPS = [1, 2, 4, 8, 16], COMING = [9, 6, 11, 4, 3, 2, 5, 12, 7, 8, 4, 6, 2, 3];
const NOTES = [
  { t: 'Normalization: 1NF to BCNF', c: 'cmsc127', w: '2 h ago', s: 'Functional dependencies, keys, and when to split a table.', n: 4 }, { t: 'ER diagrams: weak entities', c: 'cmsc127', w: 'yesterday', s: 'Double rectangles, partial keys, identifying relationships.', n: 3 },
  { t: 'Pumping lemma', c: 'cmsc141', w: 'Sat', s: 'Pick s, split into xyz, pump until it leaves the language.', n: 6 }, { t: 'DFA minimization', c: 'cmsc141', w: 'Fri', s: 'Merge states that no string can tell apart.', n: 2 },
  { t: 'x86 loops and flags', c: 'cmsc133', w: 'Wed', s: 'CMP sets flags, JNE reads ZF, LOOP uses ECX.', n: 5 }, { t: 'Baroque: Caravaggio', c: 'arts1', w: '1 Mar', s: 'Tenebrism, The Calling of Saint Matthew, drama.', n: 1 },
];
const SOURCES = [
  { c: 'cmsc127', t: 'ER diagrams: weak entities', w: 'your note', x: 'A weak entity has no key of its own. It borrows one from its owner.' }, { c: 'cmsc127', t: 'Midterm reviewer', w: 'your note', x: 'Normal forms, keys, and three worked splits to redo before Wednesday.' },
  { i: 'globe', t: 'Database normalization', w: 'en.wikipedia.org', x: 'Codd introduced the first three normal forms between 1970 and 1971.' },
];
// a focus block: course, minutes, day, what it was, when
const BLOCKS = [['cmsc141', 50, 'Tue'], ['cmsc127', 25, 'Tue'], ['cmsc133', 50, 'Wed'], ['math10', 25, 'Wed'], ['arts1', 20, 'Wed'], ['cmsc141', 50, 'Thu'], ['cmsc106', 30, 'Thu'], ['cmsc127', 75, 'Fri'], ['cmsc133', 45, 'Fri'], ['cmsc127', 45, 'Sat'], ['cmsc141', 50, 'Sat'], ['math10', 35, 'Sun'], ['cmsc127', 25, 'Sun'], ['arts1', 25, 'Sun'], ['cmsc133', 25, 'today', 'Lab 4 report', '09:20'], ['cmsc127', 25, 'today', 'ER diagram', '11:35']];
const FOCUS = Object.entries(BLOCKS.reduce((a, [c, m]) => (a[c] = (a[c] || 0) + m, a), {})).sort((a, b) => b[1] - a[1]);
const STREAK = [1, 2, 1, 1, 3, 2, 1, 2, 1, 3, 2, 1]; // challenges solved on each day in a row
const RACK = [['web', 'Web', 67, [1, 2, 1, 3, 2, 2, 4, 1, 3, 2, 5, 3, 2, 1]], ['forensics', 'Forensics', 71, [2, 1, 3, 3, 4, 2]], ['pwn', 'Pwn', 86, [3, 4, 5]], ['reversing', 'Reversing', 68, [1, 2, 2, 4, 3]], ['stego', 'Stego', 30, [1, 1, 3, 2]], ['osint', 'OSINT', 43, [1, 2, 1, 3, 2, 1, 4, 2, 3]]];
let DOJO = [
  { t: 'Cookies', p: 'picoCTF', lv: 1, m: 20, s: "Change a cookie value to read another user's page.", done: 1 },
  { t: 'Blind SQL injection with conditional responses', p: 'PortSwigger Academy', lv: 3, m: 45, s: 'Pull data out one true or false question at a time.' },
  { t: 'Natas 11', p: 'OverTheWire', lv: 2, m: 25, s: 'Second attempt, so the writeup is open: XOR the cookie with known plaintext to get the key.', open: 1 },
];
// status: 0 open, 1 planned, 2 in progress, 3 earned
let CAREER = {
  offensive: [['Ethical Hacker', 'Cisco Networking Academy', 'Free', 2, 'starter'], ['eJPT: Junior Penetration Tester', 'INE Security', 'Paid', 1, 'starter'], ['APIsec University courses', 'APIsec University', 'Free', 0, 'starter'], ['Burp Suite Certified Practitioner', 'PortSwigger', 'Paid', 1, 'intermediate'], ['PJPT', 'TCM Security', 'Paid', 0, 'intermediate'], ['OSCP+ (PEN-200)', 'OffSec', 'Paid', 0, 'advanced']],
  defensive: [['Introduction to Cybersecurity', 'Cisco Networking Academy', 'Free', 3, 'starter'], ['Google Cybersecurity Professional', 'Google (Coursera)', 'Free with uni', 2, 'starter'], ['Cyber Threat Intelligence 101', 'arcX', 'Free', 0, 'starter'], ['Blue Team Level 1', 'Security Blue Team', 'Paid', 0, 'intermediate'], ['Security+', 'CompTIA', 'Paid', 0, 'intermediate'], ['Certified CyberDefender', 'CyberDefenders', 'Paid', 0, 'advanced']],
  networking: [['Networking Basics', 'Cisco Networking Academy', 'Free', 3, 'starter'], ['Linux Unhatched', 'Cisco Networking Academy', 'Free', 3, 'starter'], ['Google IT Support', 'Google (Coursera)', 'Free with uni', 0, 'starter'], ['CCNA: Introduction to Networks', 'Cisco Networking Academy', 'Paid', 1, 'intermediate'], ['Network+', 'CompTIA', 'Paid', 0, 'intermediate'], ['Wireshark Certified Analyst', 'Wireshark Foundation', 'Paid', 0, 'intermediate']],
  ai: [['Anthropic Academy courses', 'Anthropic', 'Free', 2, 'starter'], ['Gandalf: prompt injection game', 'Lakera', 'Free', 1, 'starter'], ['Model Context Protocol course', 'Hugging Face', 'Free', 0, 'starter'], ['Web LLM attacks', 'PortSwigger', 'Free', 0, 'intermediate'], ['Generative AI with LLMs', 'DeepLearning.AI + AWS', 'Free with uni', 0, 'intermediate']],
};
const APPS = [['BELaude', 'Plan your path to Latin honors at UP: the semester GWA you need.', 'https://belaude.vercel.app'], ['Sylvi', 'Lay out and print true-size ID photo packages.', 'https://github.com/Llenoxinn/sylvi']];

const THEMES = {
  green: { bg: '#e9edec', surface: '#f4f6f5', surface2: '#dde3e0', text: '#0f1411', muted: '#4f5a53', faint: '#5a665e', border: '#c9d1cc', strong: '#a4aea6', accent: '#017422', on: '#ffffff', danger: '#be2a05', warning: '#885b01', warnsoft: '#f3e3b8', f0: '#dde3e0', f1: '#bdefc9', f2: '#5fed83', f3: '#309a4d', f4: '#0d6731', bar: '#0f1411', bartext: '#e9edec', pop: '#5fed83', belt: '#0f1411' },
  dark: { bg: '#0b0d0c', surface: '#121614', surface2: '#1b201d', text: '#e9edec', muted: '#a4aea6', faint: '#7d8a81', border: '#262c28', strong: '#3a423d', accent: '#5fed83', on: '#0b0d0c', danger: '#ff8182', warning: '#e3b341', warnsoft: '#2d2410', f0: '#1b201d', f1: '#0d3b1e', f2: '#0d6731', f3: '#309a4d', f4: '#5fed83', bar: '#000000', bartext: '#e9edec', pop: '#5fed83', belt: '#1b201d' },
  midnight: { bg: '#070b14', surface: '#0e1422', surface2: '#172033', text: '#e6ecf7', muted: '#9aa7bd', faint: '#7b89a1', border: '#1e2a40', strong: '#33415e', accent: '#5fb9ff', on: '#04101f', danger: '#ff8182', warning: '#f0c060', warnsoft: '#2a2414', f0: '#172033', f1: '#0a2a5c', f2: '#0a50db', f3: '#3094ff', f4: '#8dd6ff', bar: '#02040a', bartext: '#e6ecf7', pop: '#8dd6ff', belt: '#172033' },
  rose: { bg: '#f6ecef', surface: '#fbf5f7', surface2: '#eedde3', text: '#1e1216', muted: '#5e4750', faint: '#765c66', border: '#e0c9d1', strong: '#c9a9b5', accent: '#b01c75', on: '#ffffff', danger: '#be2a05', warning: '#885a00', warnsoft: '#f6e2c4', f0: '#eedde3', f1: '#f9c8e5', f2: '#f67ed2', f3: '#ca2186', f4: '#6e0d46', bar: '#1e1216', bartext: '#f6ecef', pop: '#f9c8e5', belt: '#1e1216' },
  paper: { bg: '#eeede9', surface: '#f7f6f3', surface2: '#e2e1dc', text: '#1f2328', muted: '#55575b', faint: '#616366', border: '#d3d1ca', strong: '#aeaca4', accent: '#7b1f2e', on: '#f7f6f3', danger: '#be2a05', warning: '#7d5400', warnsoft: '#eee1c2', f0: '#e2e1dc', f1: '#e3c7c0', f2: '#c98b86', f3: '#9c4a4f', f4: '#5c1420', bar: '#1f2328', bartext: '#eeede9', pop: '#e8b7ae', belt: '#1f2328' },
};
const LIGHTC = { arts1: '#ca2186', math10: '#006ff0', cmsc106: '#8250df', cmsc127: '#008097', cmsc133: '#b57703', cmsc141: '#3d4ec2', pe2: '#ef4319' };
const DARKC = { arts1: '#f67ed2', math10: '#5fb9ff', cmsc106: '#b69cff', cmsc127: '#39c5dd', cmsc133: '#fabf21', cmsc141: '#8c9bff', pe2: '#ff7b56' };
// Contrast: every text colour must reach 4.5 to 1 on the page, a card and a tinted card. inkOn picks white or ink for text on a filled colour.
const lumOf = h => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const inkOn = h => ratio(h, '#ffffff') >= 4.5 ? '#ffffff' : '#0b0d0c';
const readable = (h, t, dark) => { const to = dark ? 255 : 0; for (let p = 0; p <= 1; p += .02) { const c = '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - p) + to * p).toString(16).padStart(2, '0')).join(''); if ([t.bg, t.surface, t.surface2].every(b => ratio(c, b) >= 4.5)) return c; } return t.accent; };
const setCourse = (k, id, h) => { THEMES[k][id] = h; THEMES[k]['on-' + id] = inkOn(h); };
for (const k in THEMES) { const set = k === 'dark' || k === 'midnight' ? DARKC : LIGHTC; for (const id in set) setCourse(k, id, set[id]); THEMES[k]['on-text'] = THEMES[k].bg; }

// Syllabus and modules per course. Sample text, not the real course guides. w = teaching week; week 8 is this week.
const FILES = {
  cmsc141: { grade: [['Problem sets', 25], ['Quizzes', 15], ['Midterm', 30], ['Final', 30]], weeks: ['Alphabets, strings, languages', 'Deterministic automata', 'Nondeterministic automata', 'Regular expressions', 'Closure properties', 'The pumping lemma', 'Minimization', 'Review and midterm', 'Context-free grammars', 'Pushdown automata', 'Chomsky normal form', 'CFL pumping lemma', 'Turing machines', 'Variants', 'Decidability', 'The halting problem', 'Reductions', 'Complexity: P and NP', 'Review', 'Final exam'],
    mods: [[8, 'Midterm reviewer', 'pdf', 12, 5], [7, 'Module 7: DFA minimization', 'pdf', 34, 34], [7, 'Minimization worked example', 'ppt', 18, 18], [6, 'Module 6: The pumping lemma', 'pdf', 28, 28], [6, 'Problem set 4', 'pdf', 3, 3], [5, 'Module 5: Closure properties', 'pdf', 22, 22]] },
  cmsc127: { grade: [['Exercises', 20], ['Project', 35], ['Midterm', 20], ['Final', 25]], weeks: ['Files and records', 'The relational model', 'ER diagrams', 'Weak entities', 'Mapping ER to tables', 'SQL: select', 'SQL: joins', 'Normalization', 'BCNF', 'Midterm', 'Transactions', 'Locking', 'Indexes', 'B-trees', 'Query plans', 'Project week', 'Views', 'Security', 'Review', 'Final exam'], mods: [[8, 'Module 8: Normalization', 'pdf', 41, 12], [7, 'Module 7: Joins', 'pdf', 26, 26], [5, 'Project brief: library schema', 'doc', 4, 4]] },
  cmsc133: { grade: [['Labs', 40], ['Midterm', 25], ['Final', 35]], weeks: ['Number systems', 'Registers', 'Moving data', 'Arithmetic', 'Flags', 'Jumps', 'Comparing', 'Loops', 'Arrays', 'The stack', 'Procedures', 'Midterm', 'Strings', 'Floating point', 'Interrupts', 'Pipelines', 'Caches', 'Virtual memory', 'Review', 'Final exam'], mods: [[8, 'Lab 5 handout: loops', 'pdf', 6, 0], [8, 'Module 8: Loops', 'ppt', 30, 9], [7, 'Lab 4 handout', 'pdf', 5, 5]] },
  math10: { grade: [['Quizzes', 40], ['Portfolio', 30], ['Final', 30]], weeks: [], mods: [[8, 'Patterns in weaving', 'pdf', 16, 0], [7, 'Quiz 2 answers', 'pdf', 2, 2]] },
  arts1: { grade: [['Papers', 50], ['Group work', 30], ['Attendance', 20]], weeks: [], mods: [[8, 'Baroque: reading list', 'pdf', 3, 3], [7, 'Caravaggio slides', 'ppt', 44, 20]] },
  cmsc106: { grade: [['Exercises', 40], ['Position paper', 30], ['Final', 30]], weeks: [], mods: [[8, 'Module 8', 'pdf', 24, 0]] },
  pe2: null,
};
