// Stone physics: sliding friction, late curl from rotation, sweeping that
// cuts friction and straightens the line, and elastic stone-on-stone hits.
// Pure functions over plain stone objects, so the AI skip and the balance
// simulation in tools/ run exactly the physics the player sees.

import { BACK_X, CENTER_Y, HACK, HOG_X, HOUSE, SHEET, STONE_R } from "./config.js";

export const ICE = {
  friction: 58, // px/s^2 of deceleration on unswept ice
  sweptFriction: 0.78, // sweeping multiplies friction by this
  curl: 10.5, // peak lateral acceleration from rotation, px/s^2
  sweptCurl: 0.38, // sweeping multiplies curl by this: brooms visibly straighten the line
  restitution: 0.94, // stone-on-stone bounce
  stopSpeed: 4,
};

export function makeStone(team, x, y) {
  return { team, x, y, vx: 0, vy: 0, spin: 0, angle: 0, moving: false, dead: false, id: Math.random() };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - HOUSE.x, stone.y - HOUSE.y);
}

export function inHouse(stone) {
  return distanceToButton(stone) - STONE_R <= HOUSE.rings[0];
}

export function isGuard(stone) {
  return stone.x > HOG_X && stone.x < HOUSE.x - 90 && Math.abs(stone.y - CENTER_Y) < 105;
}

// Advance every stone by dt seconds. `sweeping` applies to the delivered
// stone only, the way a pair of brooms works the ice in front of it.
// Returns collision events [{x, y, strength}] for sound and sparks.
export function stepStones(stones, dt, delivered = null, sweeping = false) {
  const hits = [];
  for (const s of stones) {
    if (s.dead) continue;
    const v = speedOf(s);
    if (v <= 0) continue;
    s.moving = true;
    const swept = sweeping && s === delivered;
    // Curl grows as the stone slows: rotation bites late, so a draw bends
    // most in its last metres and a hard hit barely bends at all.
    const bite = Math.max(0, 1 - v / 640);
    const curlAccel = s.spin * ICE.curl * bite * (swept ? ICE.sweptCurl : 1);
    const px = -s.vy / v;
    const py = s.vx / v;
    s.vx += px * curlAccel * dt;
    s.vy += py * curlAccel * dt;
    const decel = ICE.friction * (swept ? ICE.sweptFriction : 1);
    const next = Math.max(0, v - decel * dt);
    if (next <= ICE.stopSpeed) {
      s.vx = 0;
      s.vy = 0;
      s.moving = false;
    } else {
      const scale = next / speedOf(s);
      s.vx *= scale;
      s.vy *= scale;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * dt * (0.6 + v / 220);
    if (s.x > BACK_X + STONE_R || s.y < SHEET.y + 6 || s.y > SHEET.y + SHEET.height - 6) {
      s.dead = true;
      s.vx = 0;
      s.vy = 0;
      s.moving = false;
    }
  }
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      if (a.dead || b.dead) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = STONE_R * 2;
      if (dist === 0 || dist >= minDist) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = (-(1 + ICE.restitution) * rel) / 2;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;
        // A glancing hit hands some rotation to the struck stone.
        b.spin = clampSpin(b.spin + a.spin * 0.25);
        a.spin = clampSpin(a.spin * 0.8);
        hits.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: Math.min(1, Math.abs(rel) / 320) });
      }
    }
  }
  return hits;
}

function clampSpin(spin) {
  return Math.max(-1, Math.min(1, spin));
}

export function anyMoving(stones) {
  return stones.some((s) => !s.dead && speedOf(s) > 0);
}

// Stones that never crossed the hog line are removed when play stops.
export function removeShortStones(stones) {
  for (const s of stones) {
    if (!s.dead && s.x < HOG_X) s.dead = true;
  }
  return stones.filter((s) => !s.dead);
}

// Curling scoring: the team with the stone nearest the button scores one
// for each of its stones nearer than the opponent's best.
export function scoreEnd(stones) {
  const live = stones.filter((s) => !s.dead && inHouse(s));
  if (!live.length) return { team: -1, points: 0, counting: [] };
  const ranked = [...live].sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const winner = ranked[0].team;
  const bestOther = ranked.find((s) => s.team !== winner);
  const limit = bestOther ? distanceToButton(bestOther) : Infinity;
  const counting = ranked.filter((s) => s.team === winner && distanceToButton(s) < limit);
  return { team: winner, points: counting.length, counting };
}

// How good the house looks for `team` if the end stopped right now, used by
// the AI to grade simulated shots. Counting stones dominate; guards and
// stones buried behind cover add a little; exposed shot stone is fragile.
export function positionValue(stones, team) {
  const live = stones.filter((s) => !s.dead);
  const score = scoreEnd(live);
  let value = 0;
  if (score.team === team) value += 100 * score.points;
  if (score.team === 1 - team) value -= 100 * score.points;
  for (const s of live) {
    const d = distanceToButton(s);
    let stoneValue = 0;
    if (inHouse(s)) stoneValue = 26 * Math.max(0, 1 - d / 190) + (d < 60 ? 14 : 0);
    else if (isGuard(s)) stoneValue = 11;
    else if (s.x > HOG_X) stoneValue = 3;
    // Cover: a friendly guard on the centre line in front of a house stone
    // makes it harder to remove, so it is worth a little more.
    if (inHouse(s) && live.some((g) => g.team === s.team && isGuard(g) && Math.abs(g.y - s.y) < 46)) {
      stoneValue += 7;
    }
    value += s.team === team ? stoneValue : -stoneValue;
  }
  return value;
}

// Throw a stone from the hack in a cloned world and let it settle.
// `sweepPlan(speed)` decides sweeping per step; the AI uses it to model its
// own brooms, the aim preview uses it to draw the predicted line.
export function simulateShot(stones, team, angle, speed, spin, options = {}) {
  const world = cloneStones(stones);
  const thrown = makeStone(team, HACK.x, HACK.y);
  thrown.vx = Math.cos(angle) * speed;
  thrown.vy = Math.sin(angle) * speed;
  thrown.spin = spin;
  world.push(thrown);
  const dt = options.dt ?? 1 / 60;
  const path = [];
  let crossingY = null;
  let prevX = thrown.x;
  for (let t = 0; t < 14; t += dt) {
    const sweeping = options.sweepPlan ? options.sweepPlan(speedOf(thrown), thrown) : false;
    stepStones(world, dt, thrown, sweeping);
    if (options.trackPath && Math.floor(t / dt) % 4 === 0) path.push({ x: thrown.x, y: thrown.y });
    if (options.crossX !== undefined && crossingY === null && prevX < options.crossX && thrown.x >= options.crossX) {
      crossingY = thrown.y;
    }
    prevX = thrown.x;
    if (!anyMoving(world)) break;
  }
  removeShortStones(world);
  return { stones: world.filter((s) => !s.dead), thrown, path, crossingY };
}

// Delivery speed that stops a stone near a target distance, unswept.
export function drawSpeedTo(distance) {
  return Math.sqrt(2 * ICE.friction * Math.max(60, distance));
}
