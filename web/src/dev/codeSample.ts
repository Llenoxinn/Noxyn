/** Sample questions for /dev/code, copied from the prototype's ASK. Sample words live only here. */
import type { Question } from '../features/code/types'

const students = "CREATE TABLE students (id INTEGER, name TEXT); INSERT INTO students VALUES (1,'Ana'),(2,'Ben'),(3,'Cy'); CREATE TABLE loans (student_id INTEGER, book TEXT, returned TEXT); INSERT INTO loans VALUES (1,'Sipser',NULL),(1,'Codd',NULL),(2,'Knuth','3 Mar'),(3,'Date',NULL);"

export const SAMPLES: Question[] = [
  {
    kind: 'trace', courseCode: 'CMSC 133', topic: 'x86 loops and flags', lang: 'asm', file: 'lab5.asm', question: 'What is in EAX when this stops?', box: 2, out: 'eax',
    src: '        mov eax, 0\n        mov ecx, 4\nagain:\n        add eax, ecx\n        dec ecx\n        cmp ecx, 0\n        jne again\n        ret',
    why: 'It adds 4, 3, 2 and 1. DEC brings ECX to 0, CMP sets the zero flag, and JNE stops jumping.',
  },
  {
    kind: 'code', courseCode: 'CMSC 141', topic: 'DFA minimization', question: 'Accept strings with an even number of 0s.', box: 2, lang: 'js', fn: 'accepts',
    prompt: 'Write accepts(w). It gets a string of 0s and 1s and returns true when the machine ends in an accepting state.',
    src: "// two states: even (accepting) and odd\nfunction accepts(w) {\n  let state = 'even';\n  for (const ch of w) {\n    if (ch === '0') state = 'odd';\n  }\n  return state === 'even';\n}",
    fix: "// two states: even (accepting) and odd\nfunction accepts(w) {\n  let state = 'even';\n  for (const ch of w) {\n    if (ch === '0') state = state === 'even' ? 'odd' : 'even';\n  }\n  return state === 'even';\n}",
    tests: [
      { in: [''], show: 'the empty string', want: true },
      { in: ['1011'], show: '1011', want: false },
      { in: ['1001'], show: '1001', want: true },
      { in: ['0000'], show: '0000', want: true },
      { in: ['10'.repeat(501)], show: '10 repeated 501 times', want: false },
    ],
  },
  {
    kind: 'trace', courseCode: 'CMSC 127', topic: 'Joins', lang: 'sql', file: 'late.sql', question: 'How many rows come back?', box: 1, answer: '2',
    src: 'SELECT s.name, COUNT(*) AS n\nFROM students s\nJOIN loans l ON l.student_id = s.id\nWHERE l.returned IS NULL\nGROUP BY s.name;',
    tables: [
      ['students', ['id', 'name'], [[1, 'Ana'], [2, 'Ben'], [3, 'Cy']]],
      ['loans', ['student_id', 'book', 'returned'], [[1, 'Sipser', 'NULL'], [1, 'Codd', 'NULL'], [2, 'Knuth', '3 Mar'], [3, 'Date', 'NULL']]],
    ],
    why: 'Ben returned his book, so WHERE drops him. Ana has two loans but GROUP BY folds them into one row.',
  },
  {
    kind: 'code', courseCode: 'CMSC 133', topic: 'x86 loops and flags', question: 'Add up every number from 1 to ECX.', box: 1, lang: 'asm', out: 'eax',
    prompt: 'ECX already holds the number. Leave the total in EAX. Any loop is fine.',
    src: '; ECX comes in, EAX goes out\n        mov eax, 0\nnext:\n        add eax, ecx\n        dec ecx\n        ',
    fix: '; ECX comes in, EAX goes out\n        mov eax, 0\nnext:\n        add eax, ecx\n        dec ecx\n        jnz next\n        ret',
    tests: [{ regs: { ecx: 1 }, show: 'ecx = 1', want: 1 }, { regs: { ecx: 4 }, show: 'ecx = 4', want: 10 }, { regs: { ecx: 100 }, show: 'ecx = 100', want: 5050 }],
  },
  {
    kind: 'code', courseCode: 'CMSC 127', topic: 'Joins', question: 'Name everyone with a book still out.', box: 1, lang: 'sql',
    prompt: 'Return one row for each student with a loan that has not been returned.',
    src: 'SELECT s.name\nFROM students s\n',
    fix: 'SELECT DISTINCT s.name\nFROM students s\nJOIN loans l ON l.student_id = s.id\nWHERE l.returned IS NULL;',
    tests: [{ show: 'the library', setup: students, want: [['Ana'], ['Cy']] }],
  },
]
