# M4: Theory lab (F#)

## Goal

Add course tools that do real computer science, written in F#: compile a regex to a DFA, check two regexes for equivalence, parse with a grammar, run a Turing machine, normalize a database schema and inspect a float. Then use the same code to generate practice exercises and check the answers.

## Why F#

- The owner wants to try a less common stack, and F# allows it without a rewrite: it compiles to .NET, so the existing C# API calls it like any other library.
- Regexes, grammars and machines are tree-shaped data. F# discriminated unions and pattern matching describe them almost as the textbook does.
- PHP/Laravel was considered and rejected: it would duplicate or replace the working API and add a second runtime.
- Checked 2026-12-15 in a throwaway copy: the C# API builds against an F# library, `dotnet test` runs both test projects, and the repo path's apostrophe causes no problem.

## Architecture

```
React tool page -> POST /api/theory/... -> TheoryEndpoints.cs (C#: DTOs, limits, 400s) -> Noxyn.Theory (F#: pure logic)
```

- `src/Noxyn.Theory` (F# class library): pure functions only. No HTTP, database, clock or file access.
- `tests/Noxyn.Theory.Tests` (F#, xUnit): the same test package versions as `Noxyn.Api.Tests`.
- `src/Noxyn.Api/Endpoints/TheoryEndpoints.cs` (C#): one `MapTheoryEndpoints()`. It maps F# results to C# records, because `System.Text.Json` does not serialize F# unions.
- `web/src/features/tools/<tool>/`: one folder per tool, registered in `web/src/data/tools.ts`. Shared request code and types live in `web/src/features/tools/theory/`, not in `web/src/api/`.

## Shared rules

- **Stateless:** no new tables or migrations, so M4 can be built beside M3.
- **No new packages** except the F# test project's existing xUnit set.
- `dotnet format` skips F# projects. Both F# projects set `TreatWarningsAsErrors`, so an incomplete pattern match fails the build.
- Failures are values: F# returns `Result`, and the endpoint turns an error into a 400 field error.
- Every limit below is enforced on the server and tested.
- Each tool shows its steps, not only the answer, and opens with a working example.
- Each F# file starts with a short comment explaining its algorithm in plain words (P9).

## Tasks

### F0: Walking skeleton

Both F# projects in `Noxyn.slnx`, the project reference, and one endpoint with a test on each side.

### F1: Regex lab (CMSC 141, `/tools/regex-lab`)

- Syntax: single-character symbols, `|`, `*`, postfix `+`, `?`, parentheses, `ε` and `∅`. Syntax errors give the position.
- Pipeline: parse, Thompson NFA, subset construction, minimal DFA. Every DFA is complete: a missing transition goes to an explicit dead state. Each stage shows a diagram and a transition table.
- `POST /api/theory/regex/compile`. Limits: 200 characters and 512 DFA states. The state limit is checked during subset construction, which stops as soon as it is passed.

### F2: Equivalence checker (in the regex lab)

- `POST /api/theory/regex/compare` says whether two regexes describe the same language. If not, it returns a shortest string that only one of them accepts, and says which one.
- Method: breadth-first search over the product of the two DFAs, using the union of both alphabets.

### F3: Grammar lab (CMSC 141, `/tools/grammar-lab`)

- Enter a context-free grammar, convert it to Chomsky normal form step by step, then test a string with the CYK table and show one parse tree.
- `POST /api/theory/grammar/parse`. Limits: 30 productions and 30 input characters.

### F4: Turing machine simulator (CMSC 141, `/tools/turing`)

- Deterministic, single tape. Step, run, reset, and a view of the tape and head.
- `POST /api/theory/turing/run`. Limit: 10,000 steps. Reaching it reports "stopped at the step limit", never "loops forever".

### F5: Normalization lab (CMSC 127, `/tools/normalization`)

- Enter attributes and functional dependencies. Get attribute closures, all candidate keys, the highest normal form up to BCNF with the violating dependency, a 3NF synthesis and a BCNF decomposition that names any dependency it loses.
- `POST /api/theory/fd/analyze`. Limits: 10 attributes and 20 dependencies.

### F6: Float inspector (CMSC 133, `/tools/float`)

- Decimal to IEEE 754 single and double: sign, exponent and fraction bits, hex, and the exact stored value. Also hex back to decimal. Covers signed zero, subnormals, infinity and NaN.
- `POST /api/theory/float/inspect`.

### F7: Practice generator

- Exercises with checked answers: "write a regex for this DFA" (checked with F2, so any correct regex passes) and "find every candidate key" (checked with F5).
- A wrong regex gets a counterexample string instead of only "wrong".
- A seed makes each exercise repeatable. `POST /api/theory/practice/new` and `POST /api/theory/practice/check`. Progress is not saved in M4.

## Expected behaviors (checkable)

1. `(0|1)*01` compiles to a minimal DFA with 3 states.
2. `(a|b)*` and `(a*b*)*` are equivalent. `a*` and `a+` are not, with counterexample `ε`.
3. A regex that would exceed 512 DFA states returns a 400, not a hang.
4. The grammar `S -> aSb | ε` accepts `aabb` and the empty string, and rejects `aab`.
5. A sample machine for `a^n b^n` accepts `aabb` and rejects `abb`. A machine that never halts stops at 10,000 steps.
6. For R(A, B, C, D) with A→B and B→C, the closure of {A} is {A, B, C} and the only candidate key is {A, D}.
7. For R(Street, City, Zip) with {Street, City}→Zip and Zip→City, the result is 3NF but not BCNF, and the BCNF decomposition reports {Street, City}→Zip as lost.
8. `-6.25` as a single is `C0C80000`, and `0.1` is `3DCCCCCD`.
9. The same seed gives the same exercise, and a correct regex written differently from the stored answer passes.
10. Every tool works by keyboard and at 360 px wide, and all repo checks pass.

## Needs a syllabus first (not planned yet)

- **CMSC 133:** an assembly stepper, once the course's instruction set is known.
- **MATH 10, ARTS 1, PE 2:** a tool each only if the syllabus shows a real need.

## Out of scope

Pushdown automata, nondeterministic or multi-tape machines, saved practice progress, AI features and rewriting the existing TypeScript tools in F#.

## Work split

- [x] F0 Walking skeleton
- [x] F1 Regex lab
- [x] F2 Equivalence checker
- [x] F3 Grammar lab
- [x] F4 Turing machine simulator
- [x] F5 Normalization lab
- [x] F6 Float inspector
- [x] F7 Practice generator
- [x] Independent review (W5)
- [ ] Owner walkthrough
