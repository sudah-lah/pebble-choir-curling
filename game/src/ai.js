// The opposing skip. It does not throw at random: it lists the shots a
// curler would call — draws to parts of the house, guards, take-outs,
// freezes, peels — solves each line against the real curl by simulating,
// grades the resting house each shot leaves, and plays the best one.
// Difficulty is execution error added after the plan, never a dumber plan.

import { CENTER_Y, HACK, HOUSE, STONE_R } from "./config.js";
import { distanceToButton, drawSpeedTo, inHouse, isGuard, positionValue, scoreEnd, simulateShot } from "./physics.js";

function candidateShots(stones, team) {
  const shots = [];
  const mine = stones.filter((s) => s.team === team && !s.dead);
  const theirs = stones.filter((s) => s.team !== team && !s.dead);
  const score = scoreEnd(stones);
  const add = (kind, x, y, speedScale, note) => shots.push({ kind, x, y, speedScale, note });

  // Draws: button, both wings of the four-foot, and a buried spot behind
  // any guard already standing.
  add("draw", HOUSE.x, HOUSE.y, 1.0, "draw to the button");
  add("draw", HOUSE.x - 34, CENTER_Y - 42, 0.99, "draw to the top wing");
  add("draw", HOUSE.x - 34, CENTER_Y + 42, 0.99, "draw to the bottom wing");
  add("draw", HOUSE.x + 42, CENTER_Y - 30, 1.02, "draw behind the tee");
  add("draw", HOUSE.x + 42, CENTER_Y + 30, 1.02, "draw behind the tee");
  for (const g of mine.filter(isGuard)) {
    add("draw", g.x + 118, g.y, 1.0, "draw in behind the guard");
  }
  // Guards in front of the house, centre and corner.
  if (mine.length < 6) {
    add("guard", 884, CENTER_Y, 1.0, "centre guard");
    add("guard", 902, CENTER_Y - 72, 1.0, "corner guard");
    add("guard", 902, CENTER_Y + 72, 1.0, "corner guard");
  }
  // Take-outs on the opponent stones that matter most, hardest on the
  // counting ones; a peel for a guard shielding their shot stone.
  const targets = theirs
    .filter((s) => inHouse(s) || isGuard(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b))
    .slice(0, 4);
  for (const t of targets) {
    if (inHouse(t)) {
      add("takeout", t.x, t.y, 1.52, "take-out");
      add("takeout", t.x, t.y, 1.34, "soft take-out, roll to the wing");
      add("freeze", t.x - STONE_R * 2 - 4, t.y, 1.06, "freeze onto their stone");
    } else {
      add("peel", t.x, t.y, 1.62, "peel the guard");
    }
  }
  // When already counting two or more late, a draw that sits on top of the
  // pile protects the end better than chasing another point.
  if (score.team === team && score.points >= 2) {
    add("draw", HOUSE.x - 12, CENTER_Y, 0.98, "sit on the pile");
  }
  return shots;
}

// Solve the delivery line for one candidate: simulate, read where the stone
// crosses the target's x, and nudge the angle until the curl lands it on
// the broom. Three passes settle within a few pixels.
function solveLine(stones, team, shot, spin) {
  const dist = Math.hypot(shot.x - HACK.x, shot.y - HACK.y);
  const speed = drawSpeedTo(dist) * shot.speedScale;
  let angle = Math.atan2(shot.y - HACK.y, shot.x - HACK.x);
  let result = null;
  for (let pass = 0; pass < 3; pass++) {
    result = simulateShot(stones, team, angle, speed, spin, { crossX: shot.x, dt: 1 / 50 });
    const seenY = result.crossingY ?? result.thrown.y;
    const miss = seenY - shot.y;
    if (Math.abs(miss) < 2) break;
    angle -= Math.atan2(miss, Math.max(240, shot.x - HACK.x));
  }
  return { angle, speed, result };
}

// Plan the best shot for `team`. `stonesLeft` counts this team's remaining
// stones including the one about to be thrown; with the last stone the skip
// values the final score far more than position.
export function planShot(stones, team, stonesLeft = 4) {
  let best = null;
  for (const shot of candidateShots(stones, team)) {
    for (const spin of [1, -1]) {
      const { angle, speed, result } = solveLine(stones, team, shot, spin);
      let value = positionValue(result.stones, team);
      if (stonesLeft <= 1) {
        const final = scoreEnd(result.stones);
        value += final.team === team ? 260 * final.points : final.team === 1 - team ? -260 * final.points : 0;
      }
      // A hair of preference for the called shot over an accidental one:
      // the thrown stone ending near its target means the plan held.
      const landed = Math.hypot(result.thrown.x - shot.x, result.thrown.y - shot.y);
      if (shot.kind === "draw" || shot.kind === "guard" || shot.kind === "freeze") {
        value -= Math.min(24, landed / 9);
      }
      // Playtest tuning: the skip reached for the take-out on almost every
      // stone. A small early-end tax keeps guards and draws in the plan
      // unless the hit is clearly worth more than the position it gives up.
      if ((shot.kind === "takeout" || shot.kind === "peel") && stonesLeft > 2) value -= 5;
      if (!best || value > best.value) {
        best = { ...shot, angle, speed, spin, value };
      }
    }
  }
  return best;
}

// Add execution error for the chosen difficulty. A seeded rng keeps the
// balance simulation reproducible; the game passes Math.random.
export function executeWithError(plan, difficulty, rng = Math.random) {
  const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
  return {
    angle: plan.angle + gauss() * difficulty.angleError,
    speed: plan.speed * (1 + gauss() * difficulty.weightError),
    spin: plan.spin,
    kind: plan.kind,
    note: plan.note,
  };
}

// The AI sweeps its own draws and guards when the stone is dying short of
// the hog line or the house; it never sweeps a hit, which would only
// straighten it off the target.
export function aiSweepPlan(kind) {
  return (speed, stone) => (kind === "draw" || kind === "guard" || kind === "freeze") && speed < 205 && stone.x < HOUSE.x - 30;
}
