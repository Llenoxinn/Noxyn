import { lazy } from 'react'
import type { ComponentType, LazyExoticComponent } from 'react'

export interface ToolDef {
  /** URL slug: /tools/:id */
  id: string
  name: string
  courseCode: string
  description: string
  /** Lazy-loaded, so a tool's code (and sql.js / mermaid) only downloads when it is opened. */
  component: LazyExoticComponent<ComponentType>
}

export const TOOLS: ToolDef[] = [
  {
    id: 'dfa',
    name: 'DFA simulator',
    courseCode: 'CMSC 141',
    description: 'Define a deterministic finite automaton, step through an input string and see its diagram.',
    component: lazy(() => import('../features/tools/dfa/DfaTool')),
  },
  {
    id: 'regex-lab',
    name: 'Regex lab',
    courseCode: 'CMSC 141',
    description: 'Turn a regular expression into an NFA, a DFA and the minimal DFA step by step, or check whether two are equivalent.',
    component: lazy(() => import('../features/tools/regex-lab/RegexLabTool')),
  },
  {
    id: 'grammar-lab',
    name: 'Grammar lab',
    courseCode: 'CMSC 141',
    description: 'Convert a context-free grammar to Chomsky normal form step by step, then test a string with the CYK table and see a parse tree.',
    component: lazy(() => import('../features/tools/grammar-lab/GrammarLabTool')),
  },
  {
    id: 'regex-practice',
    name: 'Regex practice',
    courseCode: 'CMSC 141',
    description: 'Write a regex for a generated DFA. Any correct regex passes; a wrong one gets a counterexample.',
    component: lazy(() => import('../features/tools/practice/PracticeTool').then((m) => ({ default: m.RegexPracticeTool }))),
  },
  {
    id: 'turing',
    name: 'Turing machine',
    courseCode: 'CMSC 141',
    description: 'Write a deterministic Turing machine as a rule table, then step through its run and watch the tape and head.',
    component: lazy(() => import('../features/tools/turing/TuringTool')),
  },
  {
    id: 'base-converter',
    name: 'Base converter',
    courseCode: 'CMSC 133',
    description: "Convert between binary, octal, decimal and hex, with two's complement and the steps shown.",
    component: lazy(() => import('../features/tools/base-converter/BaseConverterTool')),
  },
  {
    id: 'float',
    name: 'Float inspector',
    courseCode: 'CMSC 133',
    description: 'See how a number is stored as an IEEE 754 single and double: sign, exponent and fraction bits, hex and the exact value.',
    component: lazy(() => import('../features/tools/float/FloatTool')),
  },
  {
    id: 'sql',
    name: 'SQL playground',
    courseCode: 'CMSC 127',
    description: 'Run SQL against a sample student database in your browser.',
    component: lazy(() => import('../features/tools/sql/SqlTool')),
  },
  {
    id: 'normalization',
    name: 'Normalization lab',
    courseCode: 'CMSC 127',
    description: 'Enter attributes and functional dependencies to get closures, candidate keys, the normal form, a 3NF synthesis and a BCNF decomposition.',
    component: lazy(() => import('../features/tools/normalization/NormalizationTool')),
  },
  {
    id: 'keys-practice',
    name: 'Key practice',
    courseCode: 'CMSC 127',
    description: 'Find every candidate key of a generated relation, with feedback on wrong and missing keys.',
    component: lazy(() => import('../features/tools/practice/PracticeTool').then((m) => ({ default: m.KeysPracticeTool }))),
  },
  {
    id: 'apa',
    name: 'APA citation helper',
    courseCode: 'CMSC 106',
    description: 'Build an APA 7 reference for a journal article, book or website, then copy it.',
    component: lazy(() => import('../features/tools/apa/ApaTool')),
  },
]

export const getTool = (id: string) => TOOLS.find((t) => t.id === id)
export const toolsForCourse = (code: string) => TOOLS.filter((t) => t.courseCode === code)
