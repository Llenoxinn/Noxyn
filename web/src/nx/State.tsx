/** The prototype's STATES and state(): a picture, one line, one way out, for every empty or broken moment. */
import { Link } from 'react-router'
import { runs } from '../design/marks'
import { numberWord } from '../lib/words'

const ART = {
  sheet: ['.......############.........', '.......#..........#.........', '.......#.##.####..#.........', '.......#..........#.........', '.......#.##.######.#........', '.......#..........##........', '.......#.##.###..##.........', '.......#........##..........', '.......#.##....##.#.........', '.......############.........'],
  lost: ['............................', '..................#######...', '..................#.....#...', '..####............#.....#...', '..#...#...........#....##...', '..#...#...........#.....#...', '..#...#...........#.....#...', '..#...#..##..##...#######...', '............................', '############################'],
  asleep: ['....................####....', '......................#.....', '................###..#......', '.................#..####....', '................###.........', '............................', '...##############...........', '...#............#...........', '...#..##....##..#...........', '############################'],
  broke: ['............................', '.......#.........#..........', '....####....#...............', '....#...................#...', '....#...#......##...........', '........#.........#.........', '....#.......................', '....#...#...#......#....##..', '..#.....#..........#..#.....', '############################'],
  sun: ['.............##.............', '......#......##......#......', '.......#............#.......', '...........######...........', '..........########..........', '.........##########.........', '.....##..##########..##.....', '.........##########.........', '............................', '############################'],
  glass: ['.........######.............', '........#......#............', '.......#........#...........', '.......#........#...........', '.......#........#...........', '........#......#............', '.........#######............', '...............###..........', '.................###........', '...................###......'],
  page: ['.......###########..........', '.......#..........#.........', '.......#...........#........', '.......#...........#........', '.......#...##......#........', '.......#...##......#........', '.......#...........#........', '.......#...........#........', '.......#...........#........', '.......#############........'],
  rest: ['............................', '............................', '........############........', '.......##############.......', '............................', '......################......', '............................', '.....##################.....', '............................', '############################'],
  plug: ['............................', '........###.......####......', '........####......#..#......', '........####.###..#..#......', '############......#..#######', '############......#..#######', '........####.###..#..#......', '........####......#..#......', '........###.......####......', '............................'],
  gate: ['..##..............##...##...', '..##################..####..', '...################...####..', '.....##........##......##...', '.....##........##...........', '...################.........', '.....##........##...........', '.....##........##...........', '.....##........##...........', '############################'],
  file: ['.......#########............', '.......#.......##...........', '.......#.......###..........', '.......#.........#..........', '.......#..#...#..#..........', '.......#...#.#...#..........', '.......#....#....#..........', '.......#...#.#...#..........', '.......#..#...#..#..........', '.......###########..........'],
  lot: ['............################', '............#..#...........#', '...........##..#...........#', '............#..#............', '............#..#............', '............#..#............', '............#..#............', '..#.#.#.#...#..#.....##.....', '..#######...#..#....####....', '############################'],
  shelf: ['............................', '..................#.........', '.................##.........', '..###...##......##..........', '..#.#...##.....##...........', '..#.#...##....##............', '..#.#...##...##.............', '..###...##..##..............', '############################', '..##....................##..'],
  loop: ['............................', '.....#####........#####.....', '...##.....##....##.....##...', '..##........#..#........##..', '..##.........##.........##..', '..##.........##.........##..', '..##........#..#........##..', '...##.....##....##....####..', '.....#####........#####.##..', '............................'],
  hammock: ['....#..................#....', '..#####..............#####..', '.#######............#######.', '..#####..............#####..', '....#..................#....', '....###..............###....', '....#..####......####..#....', '....#.....########.....#....', '....#..................#....', '############################'],
  tray: ['............................', '............................', '............................', '......################......', '.....#................#.....', '....#..................#....', '...########......########...', '...#......########......#...', '...#....................#...', '...######################...'],
  map: ['............................', '..................########..', '.................#..........', '....####........#...........', '...#....########............', '...#........................', '..###.....................#.', '..###..............#######..', '..###.............#.........', '......############..........'],
  chip: ['.......##.##.##.##..........', '.......##.##.##.##..........', '.....################.......', '.....#..............#.......', '.....#..#..#..#..#..#.......', '.....#...##....##...#.......', '.....#..#..#..#..#..#.......', '.....#..............#.......', '.....################.......', '.......##.##.##.##..........'],
}

/** The values the sentences need, for the states that hold any. */
interface Values {
  clear: { next: string; when: string }
  first: { courses: number }
  search: { query: string }
  review: { cards: number; minutes: number; missed: number; tomorrow: number }
  dojo: { count: number }
  shelf: { course: string }
  moved: { file: string }
  weekend: { day: string }
  google: { time: string }
}

/** A button's words, and where it goes when it is a link. */
type Act = [string, string?]

interface Def {
  art: keyof typeof ART
  title: string
  text: string
  acts: Act[]
  /** The small card's name for the state. */
  label: string
}

const def = (art: keyof typeof ART, title: string, text: string, acts: Act[], label: string): Def => ({ art, title, text, acts, label })
const s = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

const STATES = {
  404: () => def('lost', 'This page cut class.', 'The link is wrong or the page moved. Everything you saved is still here.', [['Go to Today', '/'], ['Search for it']], '404'),
  asleep: () => def('asleep', 'Noxyn is asleep.', 'The app on this computer stopped. Nothing is lost. Run start.ps1 and this page wakes up by itself.', [['Try again']], 'API not running'),
  crash: () => def('broke', 'That fell apart.', 'This page hit a bug. Your tasks and notes are saved, so reloading is safe.', [['Reload'], ['Go to Today', '/']], 'page error'),
  clear: (v: Values['clear']) => def('sun', 'Nothing due. Suspicious.', `Next up is ${v.next}, ${v.when}. Start it now and tomorrow is free too.`, [[`Start ${v.next}`, '/focus'], ['Add a task']], 'no tasks today'),
  first: (v: Values['first']) => def('sun', `${numberWord(v.courses)} course${v.courses === 1 ? '' : 's'}. Zero excuses.`, 'Add the first thing you are worried about. Noxyn keeps count from there.', [['Add a task'], ['Bring in Classroom', '/classroom']], 'first run'),
  search: (v: Values['search']) => def('glass', `No sign of “${v.query}”.`, 'Three letters are enough. Search looks through tasks, notes, files and cards.', [['Try again']], 'no match'),
  notes: () => def('page', 'A blank page. Dangerous.', 'Write down the one thing you would forget first. Q: and A: lines turn into cards.', [['New note']], 'no notes'),
  review: (v: Values['review']) => {
    const next = `The next ${v.tomorrow} ${v.tomorrow === 1 ? 'comes' : 'come'} tomorrow.`
    // With nothing reviewed there is nothing to count: only tomorrow is left to say.
    const done = `${s(v.cards, 'card')} in ${s(v.minutes, 'minute')}, ${v.missed === 0 ? 'none' : numberWord(v.missed).toLowerCase()} missed. ${next}`
    return def('rest', 'Brain full. Go eat.', v.cards ? done : v.tomorrow ? next : '', [['Make a poster'], ['Back to Today', '/']], 'review finished')
  },
  classroom: () => def('plug', 'Your deadlines live in another tab.', 'Connect Google Classroom to see them here. Read-only: Noxyn can look, but it can never turn anything in.', [['Connect Classroom']], 'not connected'),
  dojo: (v: Values['dojo']) => def('gate', 'Hands off the keyboard.', `All ${numberWord(v.count).toLowerCase()} done. The next set opens at midnight.`, [['Make a poster'], ['See your map', '/dojo/career']], 'set finished'),
  backup: () => def('file', 'That file is not a Noxyn backup.', 'Nothing was changed. Choose a .json file made with Export.', [['Choose another file']], 'restore failed'),
  lot: () => def('lot', 'An empty lot.', 'Twenty-five minutes puts up the first building. Pick one thing and start.', [['Start 25 minutes', '/focus']], 'no focus yet'),
  files: () => def('shelf', 'Your modules are still in the portal.', 'Download them once and drop them here. After that you never have to log in just to read a syllabus.', [['Choose files']], 'no files'),
  shelf: (v: Values['shelf']) => def('shelf', `${v.course} came without paperwork.`, 'If a syllabus turns up, drop it here and Noxyn pulls out the dates and the grading.', [['Choose a file']], 'no syllabus for a course'),
  moved: (v: Values['moved']) => def('file', 'That file moved out.', `${v.file} is not where you left it. Point to it again, or take it off the shelf.`, [['Find it'], ['Take it off']], 'file missing'),
  weekend: (v: Values['weekend']) => def('hammock', `${v.day}. Nothing. Keep it that way.`, 'No class, nothing due. Noxyn will not tell anyone.', [['Ruin it with a task']], 'free day'),
  inbox: () => def('tray', 'Everything has a time.', 'Tasks you add without one wait here until you place them.', [['Open calendar', '/calendar']], 'inbox empty'),
  loop: () => def('loop', 'Round and round and round.', 'Your loop never ends, so Noxyn stopped it after 1.5 seconds. Look at what changes each time.', [['Back to the code', '/review']], 'code never stops'),
  nocode: () => def('chip', 'No code questions yet.', 'Write a question with test cases and Noxyn runs your answer against them.', [['Write one']], 'no code questions'),
  career: () => def('map', 'Pick a line, any line.', 'The first stop on all four is free. Plan one and the train leaves from there.', [['Open the map', '/dojo/career']], 'nothing planned'),
  google: (v: Values['google']) => def('plug', 'Google is not answering.', `You are looking at what came in at ${v.time}. Your own tasks are not affected.`, [['Try again']], 'Classroom offline'),
  exam: () => def('sheet', 'No exams on the horizon.', 'Add a task and choose Exam as its type. It gets a countdown, an answer sheet and a study plan here.', [['Add an exam']], 'no exams'),
  week: () => def('lost', 'That is not a week.', 'The date in the link is not one Noxyn can read.', [['Open this week', '/weekly']], 'bad week link'),
  save: () => def('broke', 'That did not save.', 'Your text is still on this page. Keep it open and try again.', [['Save again'], ['Copy my text']], 'save failed'),
}

export type StateKind = keyof typeof STATES
export const STATE_KINDS = Object.keys(STATES) as StateKind[]

export type StateProps = {
  [K in StateKind]: { kind: K; small?: boolean; on?: ((() => void) | undefined)[] } & (K extends keyof Values ? Values[K] : object)
}[StateKind]

export function State(props: StateProps) {
  const { kind, small, on = [] } = props
  const { art, title, text, acts, label } = (STATES[kind] as (values: object) => Def)(props)
  return (
    <section className={small ? 'state small' : 'state'} data-k={kind}>
      <div className={`art art-${art}`}>
        <svg viewBox="0 0 28 10" aria-hidden="true" shapeRendering="crispEdges">
          {ART[art].map((row, j) => (
            <g key={j} style={{ ['--j' as string]: j }}>
              {runs([row]).map((r) => (
                <rect key={r.x} x={r.x} y={j} width={r.w} height={1} fill="currentColor" />
              ))}
            </g>
          ))}
        </svg>
      </div>
      {small && <small className="lab">{label}</small>}
      <h1>{title}</h1>
      {text && <p>{text}</p>}
      <div className="acts">
        {acts.map(([words, to], i) => {
          const className = i ? 'btn sec' : 'btn pri'
          return to ? (
            <Link key={words} className={className} to={to} onClick={on[i]}>
              {words}
            </Link>
          ) : (
            <button key={words} type="button" className={className} onClick={on[i]}>
              {words}
            </button>
          )
        })}
      </div>
    </section>
  )
}
