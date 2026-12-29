// Pebble Choir match flow: four ends, eight stones a side, hammer to the
// team that did not score, an AI skip that plans by simulation, and the
// player's delivery — aim with the mouse, set weight by hold and release,
// choose the turn, then sweep the stone down the sheet.

import { CENTER_Y, DIFFICULTIES, ENDS_IN_MATCH, HACK, STONE_R, STONES_PER_END, TEAMS, speedForWeight, weightForSpeed } from "./config.js";
import { anyMoving, makeStone, removeShortStones, scoreEnd, simulateShot, speedOf, stepStones } from "./physics.js";
import { aiSweepPlan, executeWithError, planShot } from "./ai.js";
import { collisionSound, deliverySound, scoreSound, setSoundEnabled, slideSound, soundEnabled, stopSlideSound } from "./audio.js";
import { applyShotScene } from "./shots.js";
import {
  drawAimPreview, drawBanner, drawBroom, drawBrushTrail, drawControlStrip,
  drawCountingRings, drawIce, drawScoreboard, drawStone, roundRect,
} from "./render.js";

const canvas = document.getElementById("game");
const g = canvas.getContext("2d");

const state = {
  phase: "title", // title | aim | sliding | aiThink | endScore | gameOver
  stones: [],
  trail: [],
  sparks: [],
  end: 1,
  scores: [0, 0],
  endScores: [],
  hammer: 0,
  turnTeam: 1,
  stonesLeft: [STONES_PER_END, STONES_PER_END],
  thrownThisEnd: 0,
  aimAngle: 0,
  weight: 0.36,
  spin: 1,
  delivered: null,
  sweeping: false,
  sweepKind: "draw",
  callText: "",
  hintText: "",
  banner: null,
  difficulty: 1,
  difficultyName: DIFFICULTIES[1].name,
  paused: false,
  help: false,
  shotMode: false,
  aiTimer: 0,
  charge: null,
  time: 0,
};

const keys = new Set();
let mouseDown = false;

function stonesLeftFor(team) {
  return STONES_PER_END - state.stones.filter((s) => s.team === team).length -
    (state.delivered && state.delivered.team === team && !state.stones.includes(state.delivered) ? 1 : 0);
}

function refreshStonesLeft() {
  // Stones thrown this end are counted from the turn order, not the ice,
  // because removed stones still used up a throw.
  const thrown = [0, 0];
  for (let i = 0; i < state.thrownThisEnd; i++) thrown[teamForThrow(i)]++;
  state.stonesLeft = [STONES_PER_END - thrown[0], STONES_PER_END - thrown[1]];
}

function teamForThrow(index) {
  const first = 1 - state.hammer;
  return index % 2 === 0 ? first : state.hammer;
}

function countingText() {
  const score = scoreEnd(state.stones);
  if (score.team === -1) return "house empty — blank end so far";
  return `${TEAMS[score.team].name} counting ${score.points}`;
}

function startMatch() {
  state.end = 1;
  state.scores = [0, 0];
  state.endScores = [];
  state.hammer = 0;
  state.banner = null;
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.trail = [];
  state.thrownThisEnd = 0;
  state.delivered = null;
  state.banner = null;
  nextTurn();
}

function nextTurn() {
  refreshStonesLeft();
  if (state.thrownThisEnd >= STONES_PER_END * 2) return finishEnd();
  state.turnTeam = teamForThrow(state.thrownThisEnd);
  const lastStone = state.thrownThisEnd === STONES_PER_END * 2 - 1;
  if (state.turnTeam === 0) {
    // The skip's call: plan the shot the way the AI would, offer it as the
    // starting line and weight, and let the player overrule it.
    const plan = planShot(state.stones, 0, state.stonesLeft[0]);
    state.aimAngle = plan.angle;
    state.weight = Math.max(0.02, Math.min(0.98, weightForSpeed(plan.speed)));
    state.spin = plan.spin;
    state.callText = `Skip's call: ${plan.note}${lastStone ? " — hammer stone" : ""} · ${countingText()}`;
    state.hintText = "Mouse aims · hold & release delivers · Z/X turn · arrows fine-tune";
    state.phase = "aim";
  } else {
    state.callText = `Ember to play${lastStone ? " — hammer stone" : ""} · ${countingText()}`;
    state.hintText = "The Ember skip is reading the house…";
    state.phase = "aiThink";
    state.aiTimer = 0.9;
  }
}

function deliver(team, angle, speed, spin, kind) {
  const stone = makeStone(team, HACK.x, HACK.y);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  state.stones.push(stone);
  state.delivered = stone;
  state.sweepKind = kind;
  state.thrownThisEnd++;
  refreshStonesLeft();
  state.phase = "sliding";
  state.banner = null;
  deliverySound();
}

function deliverPlayer() {
  deliver(0, state.aimAngle, speedForWeight(state.weight), state.spin, "draw");
  state.callText = "Away she goes — sweep to carry it, leave it to curl";
  state.hintText = "Hold Space or mouse to sweep: less friction, straighter line";
}

function deliverAi() {
  const plan = planShot(state.stones, 1, state.stonesLeft[1]);
  const shot = executeWithError(plan, DIFFICULTIES[state.difficulty]);
  state.callText = `Ember calls: ${shot.note}`;
  state.hintText = "Watch the line — sweeping can still save their weight";
  deliver(1, shot.angle, shot.speed, shot.spin, shot.kind);
}

function finishEnd() {
  const score = scoreEnd(state.stones);
  const gained = [0, 0];
  if (score.team !== -1) {
    gained[score.team] = score.points;
    state.scores[score.team] += score.points;
    // Hammer passes to the team that did not score; a blank keeps it.
    state.hammer = 1 - score.team;
  }
  state.endScores.push(gained);
  scoreSound(score.points > 0);
  const matchDone = state.end >= ENDS_IN_MATCH && state.scores[0] !== state.scores[1];
  if (matchDone) {
    state.phase = "gameOver";
    const winner = state.scores[0] > state.scores[1] ? 0 : 1;
    state.banner = {
      title: `${TEAMS[winner].name.toUpperCase()} WINS ${state.scores[winner]} – ${state.scores[1 - winner]}`,
      subtitle: winner === 0 ? "Four ends, hammer used well. Press R for a rematch." : "Ember takes it this time. Press R and steal the hammer back.",
    };
    state.callText = "Full time";
    state.hintText = "R rematch · 1/2/3 difficulty · H help";
  } else {
    state.phase = "endScore";
    const title = score.team === -1 ? `END ${state.end} BLANKED` : `${TEAMS[score.team].name.toUpperCase()} SCORES ${score.points}`;
    state.banner = {
      title,
      subtitle: `Score ${state.scores[0]} – ${state.scores[1]} · hammer to ${TEAMS[state.hammer].name} · click or Enter for end ${state.end + 1}`,
    };
    state.callText = title.toLowerCase();
    state.hintText = "Click or press Enter to start the next end";
  }
}

function update(dt) {
  state.time += dt;
  for (const mark of state.trail) mark.life -= dt / 4.5;
  state.trail = state.trail.filter((m) => m.life > 0);
  for (const spark of state.sparks) {
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    spark.life -= dt * 2.2;
  }
  state.sparks = state.sparks.filter((s) => s.life > 0);
  if (state.paused || state.help || state.shotMode) return;

  if (state.phase === "aiThink") {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) deliverAi();
    return;
  }
  if (state.phase === "aim" && state.charge) {
    // The weight needle sweeps while held; release throws at that weight.
    state.charge.t += dt;
    const swing = Math.abs(((state.charge.t * 0.85) % 2) - 1);
    state.weight = 0.06 + swing * 0.9;
  }
  if (state.phase !== "sliding") return;

  const delivered = state.delivered;
  const playerSweeping = delivered && delivered.team === 0 && (keys.has(" ") || mouseDown);
  const aiSweeping = delivered && delivered.team === 1 && aiSweepPlan(state.sweepKind)(speedOf(delivered), delivered);
  state.sweeping = Boolean(playerSweeping || aiSweeping);

  const steps = 3;
  for (let i = 0; i < steps; i++) {
    const hits = stepStones(state.stones, dt / steps, delivered, state.sweeping);
    for (const hit of hits) {
      collisionSound(hit.strength);
      for (let k = 0; k < 8; k++) {
        const a = Math.random() * Math.PI * 2;
        state.sparks.push({ x: hit.x, y: hit.y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.7 });
      }
    }
  }
  if (delivered && !delivered.dead && speedOf(delivered) > 30) {
    slideSound(speedOf(delivered), state.sweeping);
    if (state.sweeping) {
      const v = speedOf(delivered);
      const ux = delivered.vx / v;
      const uy = delivered.vy / v;
      state.trail.push({
        x1: delivered.x + ux * (STONE_R + 6) - uy * 13,
        y1: delivered.y + uy * (STONE_R + 6) + ux * 13,
        x2: delivered.x + ux * (STONE_R + 6) + uy * 13,
        y2: delivered.y + uy * (STONE_R + 6) - ux * 13,
        life: 1,
      });
      if (state.trail.length > 220) state.trail.shift();
    }
  }
  if (!anyMoving(state.stones)) {
    stopSlideSound();
    state.stones = removeShortStones(state.stones);
    state.delivered = null;
    state.sweeping = false;
    nextTurn();
  }
}

function drawTitle() {
  g.fillStyle = "rgba(11,28,38,0.55)";
  g.fillRect(0, 83, 1280, 565);
  g.textAlign = "center";
  g.fillStyle = "#ffd166";
  g.font = "700 64px Georgia, serif";
  g.fillText("PEBBLE CHOIR", 640, 250);
  g.fillStyle = "#e8f3f8";
  g.font = "italic 22px Georgia, serif";
  g.fillText("curling in four ends — draw, guard, take out, and mind the hammer", 640, 292);
  g.font = "17px system-ui, sans-serif";
  g.fillStyle = "#cfe3ec";
  const lines = [
    "You skip the teal Choir against the Ember AI. Eight stones a side, four ends.",
    "Mouse aims, hold & release sets the weight, Z/X choose the turn (curl).",
    "While your stone slides, hold Space to sweep: it travels farther and straighter.",
    "Nearest the button scores; the team that did not score takes the hammer.",
  ];
  lines.forEach((text, i) => g.fillText(text, 640, 348 + i * 30));
  g.fillStyle = "#ffd166";
  roundRect(g, 520, 492, 240, 54, 12);
  g.fill();
  g.fillStyle = "#10222e";
  g.font = "700 21px Georgia, serif";
  g.fillText("STEP ONTO THE ICE", 640, 527);
  g.textAlign = "left";
}

function drawHelp() {
  g.fillStyle = "rgba(11,28,38,0.82)";
  g.fillRect(0, 83, 1280, 565);
  g.textAlign = "left";
  g.fillStyle = "#ffd166";
  g.font = "700 34px Georgia, serif";
  g.fillText("How to play Pebble Choir", 300, 170);
  g.fillStyle = "#e8f3f8";
  g.font = "17px system-ui, sans-serif";
  const lines = [
    "Aim — move the mouse; the dotted line previews the curl at the set weight.",
    "Weight — hold mouse or Space and release, or nudge with ↑ ↓. Guard, draw, hit, peel.",
    "Turn — Z curls up, X curls down. Curl bites late, hardest on slow draws.",
    "Sweep — hold Space or mouse while sliding: less friction, straighter line, brush trail.",
    "Scoring — nearest stone to the button counts; one point per stone inside the",
    "             opponent's best. Stones short of the hog line or out the back are removed.",
    "Hammer — last stone of the end. It passes to the team that did not score.",
    "Keys — 1/2/3 AI difficulty · P pause · M sound · R restart · H close help.",
  ];
  lines.forEach((text, i) => g.fillText(text, 300, 222 + i * 34));
}

function draw() {
  drawIce(g);
  drawBrushTrail(g, state.trail);
  if (state.phase === "aim" && !state.shotMode) {
    const preview = simulateShot(state.stones, 0, state.aimAngle, speedForWeight(state.weight), state.spin, { trackPath: true });
    drawAimPreview(g, preview.path, TEAMS[0].bright);
  }
  if (state.phase === "aim" && state.shotMode) {
    const preview = simulateShot(state.stones, 0, state.aimAngle, speedForWeight(state.weight), state.spin, { trackPath: true });
    drawAimPreview(g, preview.path, TEAMS[0].bright);
  }
  drawCountingRings(g, state.stones);
  for (const stone of state.stones) {
    if (!stone.dead) drawStone(g, stone, stone === state.delivered);
  }
  if (state.phase === "aim") {
    drawStone(g, { team: 0, x: HACK.x, y: CENTER_Y, angle: state.time * state.spin }, true);
  }
  if (state.sweeping && state.delivered && !state.delivered.dead) {
    const d = state.delivered;
    const v = Math.max(1, speedOf(d));
    const ux = d.vx / v;
    const uy = d.vy / v;
    drawBroom(g, d.x + ux * 34 - uy * 16, d.y + uy * 34 + ux * 16, state.time * 22, TEAMS[d.team].color);
    drawBroom(g, d.x + ux * 34 + uy * 16, d.y + uy * 34 - ux * 16, state.time * 22 + 2.4, TEAMS[d.team].color);
  }
  g.fillStyle = "rgba(255,255,255,0.9)";
  for (const spark of state.sparks) {
    g.globalAlpha = Math.max(0, spark.life);
    g.beginPath();
    g.arc(spark.x, spark.y, 2.2, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  drawScoreboard(g, state);
  drawControlStrip(g, state);
  if (state.phase === "title") drawTitle();
  if (state.banner && state.phase !== "title") drawBanner(g, state.banner.title, state.banner.subtitle);
  if (state.paused) drawBanner(g, "PAUSED", "Press P to resume");
  if (state.help) drawHelp();
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 720,
  };
}

canvas.addEventListener("pointermove", (event) => {
  if (state.phase !== "aim" || state.shotMode) return;
  const p = canvasPoint(event);
  if (p.x > HACK.x + 60) state.aimAngle = Math.atan2(p.y - CENTER_Y, p.x - HACK.x);
});

canvas.addEventListener("pointerdown", (event) => {
  mouseDown = true;
  if (state.shotMode) return;
  if (state.phase === "title") return startMatch();
  if (state.phase === "endScore") {
    state.end++;
    return startEnd();
  }
  if (state.phase === "gameOver") return;
  if (state.phase === "aim") state.charge = { t: 0.45 };
  void event;
});

window.addEventListener("pointerup", () => {
  const wasDown = mouseDown;
  mouseDown = false;
  if (state.phase === "aim" && state.charge && wasDown && !state.shotMode) {
    state.charge = null;
    deliverPlayer();
  }
});

canvas.addEventListener("wheel", (event) => {
  if (state.phase !== "aim") return;
  event.preventDefault();
  state.weight = Math.max(0.02, Math.min(0.98, state.weight - Math.sign(event.deltaY) * 0.02));
}, { passive: false });

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  keys.add(key);
  if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) event.preventDefault();
  if (state.shotMode) return;
  if (key === "h") state.help = !state.help;
  if (key === "p") state.paused = !state.paused;
  if (key === "m") setSoundEnabled(!soundEnabled());
  if (key === "r") startMatch();
  if (["1", "2", "3"].includes(key)) {
    state.difficulty = Number(key) - 1;
    state.difficultyName = DIFFICULTIES[state.difficulty].name;
  }
  if (state.phase === "title" && (key === "enter" || key === " ")) startMatch();
  else if (state.phase === "endScore" && key === "enter") {
    state.end++;
    startEnd();
  } else if (state.phase === "aim") {
    if (key === "z") state.spin = -1;
    if (key === "x") state.spin = 1;
    if (key === "arrowleft") state.aimAngle -= 0.0022;
    if (key === "arrowright") state.aimAngle += 0.0022;
    if (key === "arrowup") state.weight = Math.min(0.98, state.weight + 0.015);
    if (key === "arrowdown") state.weight = Math.max(0.02, state.weight - 0.015);
    if (key === "enter") deliverPlayer();
    if (key === " " && !state.charge) state.charge = { t: 0.45 };
  }
});

window.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  keys.delete(key);
  if (key === " " && state.phase === "aim" && state.charge && !state.shotMode) {
    state.charge = null;
    deliverPlayer();
  }
});

// Screenshot scenes for shots.json; otherwise a title over an empty sheet
// with a few stones already in the house to show the game at a glance.
const params = new URLSearchParams(location.search);
const shot = params.get("shot");
if (shot && applyShotScene(state, shot)) {
  state.difficultyName = DIFFICULTIES[state.difficulty].name;
} else {
  state.callText = "Four ends against the Ember skip";
  state.hintText = "Click to start · H help · 1/2/3 difficulty";
  state.turnTeam = 0;
  state.stones = [
    Object.assign(makeStone(0, 1012, CENTER_Y - 16), { angle: 0.8 }),
    Object.assign(makeStone(1, 1058, CENTER_Y + 30), { angle: 2.2 }),
    Object.assign(makeStone(0, 894, CENTER_Y - 52), { angle: 1.5 }),
  ];
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
