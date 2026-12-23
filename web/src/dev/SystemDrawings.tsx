import { Belt } from '../nx/viz/Belt'
import { CareerMap } from '../nx/viz/CareerMap'
import { City } from '../nx/viz/City'
import { Coming } from '../nx/viz/Coming'
import { Piles } from '../nx/viz/Piles'
import { Rack } from '../nx/viz/Rack'
import { Week } from '../nx/viz/Week'
import { Loading } from '../nx/icons'
import { State } from '../nx/State'
import { Box } from './Box'
import { BLOCKS, BOXES, CAREER, CLASSES, COMING, DUE, PLANS, RACK, STREAK } from './sample'

/** The drawing and state boxes of the prototype's component sheet (parts.js), with its sample values. */
export function SystemDrawings() {
  return (
    <>
      <Box id="Belt" title="belt" note="he pushes the roll one step a day">
        <Belt days={STREAK} labels />
      </Box>
      <Box id="Rack" title="rack" note="a plaque per solve, longer means harder">
        <Rack rows={RACK} width={620} height={230} />
      </Box>
      <Box id="Boxes" title="boxes" note="one sheet is three cards">
        <Piles boxes={BOXES} hot={1} />
      </Box>
      <Box id="Coming up" title="coming-up" note="cards due each day">
        <Coming counts={COMING} />
      </Box>
      <Box id="Skyline" title="skyline" note="seven days of focus" full>
        <div className="skyline">
          <City blocks={BLOCKS} width={1340} height={230} labels />
        </div>
      </Box>
      <Box id="Transit map" title="transit-map" note="done, on the way, planned, open" full>
        <div className="tmap">
          <CareerMap lines={CAREER} />
        </div>
      </Box>
      <Box id="Week" title="week" note="a class, a plan, a deadline" full>
        <Week classes={CLASSES} plans={PLANS} due={DUE} label="The week of 8 March" height={260} />
      </Box>
      <Box id="Empty, broken, loading" title="states" note="a picture, one line, one way out" full>
        <div className="allstates three">
          <State kind="weekend" day="Sunday" small />
          <State kind="save" small />
          <section className="state small loading">
            <small className="lab">loading</small>
            <Loading />
          </section>
        </div>
      </Box>
    </>
  )
}
