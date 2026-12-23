# Code questions in notes

## Goal

Trace and code questions on `/review`, written inside notes beside the `Q:`/`A:` cards, scheduled in the same Leitner boxes. Decided by the owner on 2026-12-22.

Built: the server reads them where it reads `Q:`/`A:` lines. `ReviewCards` has two more columns, `Kind` (`card`, `trace` or `code`) and `Payload` (the question as JSON, empty for a card). Export and restore carry both; an export from before them restores as plain cards.

## The block

A fenced block (three or more backticks or tildes), so the note still renders. The first line says what it is: `review code js`, `review code asm`, `review code sql`, `review trace asm` or `review trace sql`. The first line inside is the title; the lines up to the first section are the text. A section starts at a line `--- name`.

| Kind | Sections |
| --- | --- |
| code, `js` and `asm` | `start`, `tests`, `solution` |
| code, `sql` | `start`, `tables`, `tests`, `solution` |
| trace, `asm` | `code`, `answer`, `why` |
| trace, `sql` | `code`, `answer`, `why`, and `tables` if wanted |

- `tables` is the SQL that sets up the tables. Each test gets a fresh database made from it.
- Tests, one per line, with JSON values. A `# label` after a `js` or `asm` test names it.
  - `js`: `accepts("1011") = false`, the same function on every line.
  - `asm`: `ecx = 4 -> eax = 10`, registers before and the one register read after, the same on every line. Registers are `eax`, `ebx`, `ecx`, `edx`, `esi`, `edi`.
  - `sql`: `the library = [["Ana"],["Cy"]]`, a label and the rows. The row order counts when the solution has `ORDER BY`.
- A trace `answer` is `eax = 10` for x86, and the number of rows for SQL.

### One of each

````markdown
```review code js
Accept strings with an even number of 0s.
Write accepts(w). It gets a string of 0s and 1s and returns true when it has an even number of 0s.
--- start
function accepts(w) {
}
--- tests
accepts("") = true # the empty string
accepts("1011") = false
--- solution
function accepts(w) {
  return (w.split("0").length - 1) % 2 === 0;
}
```

```review code asm
Add up every number from 1 to ECX.
ECX already holds the number. Leave the total in EAX.
--- start
        mov eax, 0
--- tests
ecx = 1 -> eax = 1
ecx = 4 -> eax = 10
--- solution
        mov eax, 0
next:
        add eax, ecx
        dec ecx
        jnz next
```

```review code sql
Name everyone with a book still out.
Return one row for each student with a loan that has not been returned.
--- start
SELECT s.name
FROM students s
--- tables
CREATE TABLE students (id INTEGER, name TEXT);
INSERT INTO students VALUES (1,'Ana'),(2,'Ben');
CREATE TABLE loans (student_id INTEGER, returned TEXT);
INSERT INTO loans VALUES (1,NULL),(2,'3 Mar');
--- tests
the library = [["Ana"]]
--- solution
SELECT DISTINCT s.name FROM students s
JOIN loans l ON l.student_id = s.id
WHERE l.returned IS NULL;
```

```review trace asm
What is in EAX when this stops?
--- code
        mov eax, 0
        mov ecx, 4
again:
        add eax, ecx
        dec ecx
        jne again
--- answer
eax = 10
--- why
It adds 4, 3, 2 and 1, and stops when DEC brings ECX to 0.
```

```review trace sql
How many rows come back?
--- code
SELECT * FROM t WHERE n > 1;
--- answer
2
--- why
1 is not greater than 1.
--- tables
CREATE TABLE t (n INTEGER);
INSERT INTO t VALUES (1),(2),(3);
```
````

## Expected behaviors (checkable)

- A question's card key is the note and its title, as for `Q:`. Editing anything but the title keeps its box; changing the title or deleting the block removes the card.
- Two blocks with the same title are two cards. The second and later ones are keyed by the title and their order among the blocks with that title, so deleting or moving an earlier one hands its progress to the next. `Q:`/`A:` cards behave as before; a block with the same title as a `Q:` is not a card, whether it stands before or after it.
- `Q:` lines inside a block are not cards.
- A block with an unknown language or kind, a missing, repeated or extra section, no title, no closing fence, or a test or answer that cannot be read is not a card. The note still saves.
- A broken block costs no progress. While its title matches a stored card of that note and kind, the card keeps its box, due date and last good question. With no title or no closing fence it is unclear which question is broken, so every code and trace card of the note that no readable block claims is kept. The same holds at startup and on restore. A card goes when its block is really gone or its title changes.
- A block that is never closed hides the rest of the note, as any unclosed fence does, `Q:` cards there included. Another `review` fence inside it starts the next block.
- `GET /api/notes/{id}` and the answers to `POST` and `PUT /api/notes` carry `cardProblems`: the line and one sentence for each broken block. No screen shows them yet; the rebuilt Notes page will.
- Stored code runs only in the JavaScript worker (no network), the x86 emulator, or an in-memory SQLite in a worker. The page never evaluates it.
- `GET /api/review/stats` also answers `boxes` (every card in boxes 1 to 5), `coming` (cards due on each of the next 14 Manila days, from tomorrow) and `questions` (how many code and trace questions there are). `?course=` limits all its numbers.

## Out of scope

- Python and C.
- A trace question in JavaScript.
- An editor form for writing blocks.
