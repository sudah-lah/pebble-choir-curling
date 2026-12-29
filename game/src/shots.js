// Deterministic screenshot scenes (?shot=cover|slide|house|final). Each one
// is a real position from a plausible match, set up through the same state
// the game plays with, so the screenshots are renders of the game itself:
// cover shows the whole sheet mid-end, slide catches sweeping in motion,
// house is a crowded end being counted, final is the match result.

import { CENTER_Y, HACK, HOUSE } from "./config.js";
import { makeStone } from "./physics.js";

function stone(team, x, y, angle = 0.6) {
  const s = makeStone(team, x, y);
  s.angle = angle;
  return s;
}

function trailArc(points) {
  const trail = [];
  for (let i = 1; i < points.length; i++) {
    trail.push({
      x1: points[i - 1][0],
      y1: points[i - 1][1],
      x2: points[i][0],
      y2: points[i][1],
      life: 0.35 + (i / points.length) * 0.65,
    });
  }
  return trail;
}

const SCENES = {
  // End 3, Choir to play with the hammer: guards up, both colours in the
  // house, a swept draw's brush trail still shining on the ice.
  cover(state) {
    state.end = 3;
    state.scores = [4, 3];
    state.endScores = [[2, 0], [0, 3], [2, 0]];
    state.hammer = 0;
    state.turnTeam = 0;
    state.stonesLeft = [3, 2];
    state.stones = [
      stone(0, 858, CENTER_Y - 64, 0.4),
      stone(1, 902, CENTER_Y + 84, 2.1),
      stone(0, HOUSE.x - 26, CENTER_Y - 18, 1.2),
      stone(1, HOUSE.x + 8, CENTER_Y + 34, 2.8),
      stone(0, HOUSE.x + 58, CENTER_Y - 52, 0.9),
      stone(1, HOUSE.x - 74, CENTER_Y + 88, 1.7),
      stone(1, HOUSE.x + 96, CENTER_Y + 20, 0.2),
      stone(0, HOUSE.x - 118, CENTER_Y - 96, 2.4),
    ];
    state.trail = trailArc([
      [430, CENTER_Y - 44], [560, CENTER_Y - 52], [690, CENTER_Y - 46],
      [810, CENTER_Y - 34], [920, CENTER_Y - 24], [1006, CENTER_Y - 19],
    ]);
    state.callText = "Skip's call: draw behind the guard, in-turn";
    state.hintText = "Mouse aims · hold & release sets weight · sweep with Space";
    state.weight = 0.36;
    state.spin = 1;
    state.phase = "aim";
    state.aimAngle = -0.012;
  },

  // A Choir draw halfway down the sheet, brooms working, trail behind it.
  slide(state) {
    state.end = 2;
    state.scores = [2, 0];
    state.endScores = [[2, 0]];
    state.hammer = 1;
    state.turnTeam = 0;
    state.stonesLeft = [5, 6];
    const sliding = stone(0, 742, CENTER_Y - 30, 1.9);
    sliding.vx = 196;
    sliding.vy = 9;
    sliding.spin = 1;
    state.stones = [
      stone(1, 908, CENTER_Y + 40, 0.8),
      stone(0, HOUSE.x - 18, CENTER_Y + 26, 2.2),
      stone(1, HOUSE.x + 44, CENTER_Y - 38, 1.1),
      stone(1, HOUSE.x - 88, CENTER_Y - 70, 2.9),
      sliding,
    ];
    state.delivered = sliding;
    state.sweeping = true;
    state.trail = trailArc([
      [300, CENTER_Y - 8], [420, CENTER_Y - 16], [540, CENTER_Y - 23],
      [650, CENTER_Y - 28], [738, CENTER_Y - 30],
    ]);
    state.callText = "SWEEP! Hard — carry it past the guard";
    state.hintText = "Holding Space sweeps: less friction, straighter line";
    state.weight = 0.38;
    state.spin = 1;
    state.phase = "sliding";
  },

  // Last stones of end 4: a crowded house, counting stones ringed in gold.
  house(state) {
    state.end = 4;
    state.scores = [5, 5];
    state.endScores = [[2, 0], [0, 3], [2, 0], [1, 2]];
    state.hammer = 0;
    state.turnTeam = 0;
    state.stonesLeft = [1, 0];
    state.stones = [
      stone(0, 886, CENTER_Y - 44, 0.5),
      stone(1, 928, CENTER_Y + 58, 2.6),
      stone(0, HOUSE.x - 14, CENTER_Y - 10, 1.4),
      stone(0, HOUSE.x + 30, CENTER_Y + 40, 0.1),
      stone(1, HOUSE.x + 4, CENTER_Y - 58, 2.0),
      stone(1, HOUSE.x - 62, CENTER_Y + 30, 1.8),
      stone(0, HOUSE.x + 84, CENTER_Y - 66, 2.9),
      stone(1, HOUSE.x + 104, CENTER_Y + 74, 0.7),
      stone(1, HOUSE.x - 104, CENTER_Y - 92, 1.3),
      stone(0, HOUSE.x - 40, CENTER_Y + 104, 2.3),
    ];
    state.trail = trailArc([
      [520, CENTER_Y + 30], [660, CENTER_Y + 26], [800, CENTER_Y + 18], [940, CENTER_Y + 8],
    ]);
    state.callText = "Last stone, hammer in hand — Choir counting 2";
    state.hintText = "Draw for three, or hit and stick: the end is yours to call";
    state.weight = 0.4;
    state.spin = -1;
    state.phase = "aim";
    state.aimAngle = 0.01;
  },

  // Match result over the final house.
  final(state) {
    SCENES.house(state);
    state.phase = "gameOver";
    state.scores = [7, 5];
    state.endScores = [[2, 0], [0, 3], [2, 0], [3, 2]];
    state.stonesLeft = [0, 0];
    state.banner = { title: "CHOIR WINS 7 – 5", subtitle: "Four ends, hammer used well. Press R for a rematch." };
    state.callText = "Full time — Choir takes the match";
    state.hintText = "R rematch · 1/2/3 difficulty · H help";
  },
};

export function applyShotScene(state, name) {
  const scene = SCENES[name];
  if (!scene) return false;
  scene(state);
  state.shotMode = true;
  return true;
}

export { HACK };
