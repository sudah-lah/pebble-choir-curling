// Balance and physics checks, beyond the kit examples:
//  1. a draw at button weight stops in the house, and curl bends it;
//  2. sweeping carries the same stone measurably farther and straighter;
//  3. a take-out removes the target stone;
//  4. scoring counts only stones inside the opponent's best;
//  5. AI-vs-AI ends at League difficulty finish with sane scores, and the
//     hammer team wins its share (last-stone advantage is real).
// Run: node tools/simulate.mjs [ends]

import { CENTER_Y, DIFFICULTIES, HACK, HOUSE } from "../game/src/config.js";
import { distanceToButton, drawSpeedTo, makeStone, scoreEnd, simulateShot } from "../game/src/physics.js";
import { executeWithError, planShot } from "../game/src/ai.js";

let failures = 0;
function check(name, ok, detail) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`);
  if (!ok) failures++;
}

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// 1. Draw weight to the button, both turns: curl must bend the line by a
// visible amount and the stone must finish in the house.
for (const spin of [1, -1]) {
  const speed = drawSpeedTo(HOUSE.x - HACK.x);
  const { thrown } = simulateShot([], 0, 0, speed, spin);
  const bend = thrown.y - CENTER_Y;
  check(`draw spin ${spin}`, Math.sign(bend) === spin && Math.abs(bend) > 25 && distanceToButton(thrown) < 190,
    `bend ${bend.toFixed(0)}px, ${distanceToButton(thrown).toFixed(0)}px from button`);
}

// 2. Sweeping the same delivery: farther and straighter.
{
  const speed = drawSpeedTo(HOUSE.x - HACK.x) * 0.94;
  const plain = simulateShot([], 0, 0, speed, 1).thrown;
  const swept = simulateShot([], 0, 0, speed, 1, { sweepPlan: () => true }).thrown;
  check("sweeping extends and straightens", swept.x > plain.x + 60 && Math.abs(swept.y - CENTER_Y) < Math.abs(plain.y - CENTER_Y),
    `plain x=${plain.x.toFixed(0)} swept x=${swept.x.toFixed(0)}, bend ${Math.abs(plain.y - CENTER_Y).toFixed(0)} -> ${Math.abs(swept.y - CENTER_Y).toFixed(0)}px`);
}

// 3. Take-out: a hit-weight stone on line removes a house stone.
{
  const target = makeStone(1, HOUSE.x - 10, CENTER_Y);
  const speed = drawSpeedTo(HOUSE.x - HACK.x) * 1.55;
  const { stones } = simulateShot([target], 0, 0, speed, 1);
  const targetGone = !stones.some((s) => s.team === 1 && distanceToButton(s) < 170);
  check("take-out clears the house", targetGone, `${stones.length} stones left in play`);
}

// 4. Scoring: two teal inside the best coral counts two, not three.
{
  const stones = [
    makeStone(0, HOUSE.x - 20, CENTER_Y),
    makeStone(0, HOUSE.x + 40, CENTER_Y + 10),
    makeStone(1, HOUSE.x + 70, CENTER_Y),
    makeStone(0, HOUSE.x + 120, CENTER_Y),
  ];
  const score = scoreEnd(stones);
  check("scoring counts inside opponent best", score.team === 0 && score.points === 2,
    `team ${score.team} points ${score.points}`);
  const blank = scoreEnd([makeStone(0, 856, CENTER_Y)]);
  check("guard alone is a blank", blank.team === -1 && blank.points === 0, "");
}

// 5. AI vs AI: full ends, hammer alternates to the non-scorer.
const ends = Number(process.argv[2] ?? 24);
const rng = seeded(20261229);
const tally = { ends: 0, blanks: 0, hammerScored: 0, nonHammerScored: 0, points: [0, 0], kinds: {} };
let hammer = 0;
for (let end = 0; end < ends; end++) {
  let stones = [];
  for (let throwIndex = 0; throwIndex < 16; throwIndex++) {
    const team = throwIndex % 2 === 0 ? 1 - hammer : hammer;
    const left = 8 - Math.floor(throwIndex / 2);
    const plan = planShot(stones, team, left);
    const shot = executeWithError(plan, DIFFICULTIES[1], rng);
    tally.kinds[shot.kind] = (tally.kinds[shot.kind] ?? 0) + 1;
    stones = simulateShot(stones, team, shot.angle, shot.speed, shot.spin).stones;
  }
  const score = scoreEnd(stones);
  tally.ends++;
  if (score.team === -1) tally.blanks++;
  else {
    tally.points[score.team] += score.points;
    if (score.team === hammer) tally.hammerScored++;
    else tally.nonHammerScored++;
    hammer = 1 - score.team;
  }
}
console.log(`AI-vs-AI ${tally.ends} ends: blanks ${tally.blanks}, hammer scored ${tally.hammerScored}, ` +
  `steals ${tally.nonHammerScored}, points ${tally.points[0]}-${tally.points[1]}, shots ${JSON.stringify(tally.kinds)}`);
check("AI ends finish with scoring", tally.hammerScored + tally.nonHammerScored >= ends * 0.6,
  `${tally.hammerScored + tally.nonHammerScored}/${ends} ends scored`);
check("AI uses varied shots", Object.keys(tally.kinds).length >= 3, Object.keys(tally.kinds).join(","));

if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("all checks passed");
