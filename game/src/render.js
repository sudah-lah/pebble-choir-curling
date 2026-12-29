// Drawing the rink from above: pebbled ice, painted house, granite stones
// with coloured handles, brush trails where sweeping has polished the ice,
// and a scoreboard that always shows end, hammer, score and stones left.

import { CENTER_Y, ENDS_IN_MATCH, HACK, HOG_X, HOUSE, SHEET, STONE_R, TEAMS, VIEW, WEIGHT_ZONES } from "./config.js";
import { scoreEnd } from "./physics.js";

let iceLayer = null;

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Pre-render the ice once: gradient, pebble speckle, skate scratches,
// painted lines and the house rings, so each frame is one blit.
function buildIceLayer() {
  const c = document.createElement("canvas");
  c.width = VIEW.width;
  c.height = VIEW.height;
  const g = c.getContext("2d");
  const rand = seededRandom(20261229);

  // Wooden surround with plank seams.
  g.fillStyle = "#4a3220";
  g.fillRect(0, 0, VIEW.width, VIEW.height);
  for (let x = 0; x < VIEW.width; x += 64) {
    g.fillStyle = x % 128 === 0 ? "#523824" : "#452e1d";
    g.fillRect(x, 0, 64, VIEW.height);
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(x, 0, 2, VIEW.height);
  }

  // Ice sheet with a cold gradient, brighter toward the house.
  const grad = g.createLinearGradient(SHEET.x, 0, SHEET.x + SHEET.width, 0);
  grad.addColorStop(0, "#cfe3ec");
  grad.addColorStop(0.55, "#e8f3f8");
  grad.addColorStop(1, "#f4fafc");
  g.fillStyle = grad;
  roundRect(g, SHEET.x, SHEET.y, SHEET.width, SHEET.height, 18);
  g.fill();
  g.save();
  roundRect(g, SHEET.x, SHEET.y, SHEET.width, SHEET.height, 18);
  g.clip();

  // Pebble: thousands of frozen droplets catching the light.
  for (let i = 0; i < 5200; i++) {
    const x = SHEET.x + rand() * SHEET.width;
    const y = SHEET.y + rand() * SHEET.height;
    g.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.5)" : "rgba(150,180,200,0.28)";
    g.beginPath();
    g.arc(x, y, 0.8 + rand() * 1.5, 0, Math.PI * 2);
    g.fill();
  }
  // Faint skate scratches and old slide tracks.
  g.strokeStyle = "rgba(255,255,255,0.35)";
  for (let i = 0; i < 46; i++) {
    const y = SHEET.y + 30 + rand() * (SHEET.height - 60);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(SHEET.x + rand() * 500, y);
    g.quadraticCurveTo(SHEET.x + 600 + rand() * 300, y + (rand() - 0.5) * 60, SHEET.x + 900 + rand() * 300, y + (rand() - 0.5) * 40);
    g.stroke();
  }

  // House rings: blue twelve-foot, white eight, red four, white button.
  const ringColors = ["#2b6cb0", "#f7fafc", "#c53030", "#f7fafc"];
  HOUSE.rings.forEach((r, i) => {
    g.fillStyle = ringColors[i];
    g.beginPath();
    g.arc(HOUSE.x, HOUSE.y, r, 0, Math.PI * 2);
    g.fill();
  });
  g.strokeStyle = "rgba(30,60,90,0.55)";
  g.lineWidth = 2;
  for (const r of HOUSE.rings) {
    g.beginPath();
    g.arc(HOUSE.x, HOUSE.y, r, 0, Math.PI * 2);
    g.stroke();
  }

  // Centre line, tee line, back line and the red hog line.
  g.strokeStyle = "rgba(43,108,176,0.5)";
  g.lineWidth = 3;
  line(g, SHEET.x + 8, CENTER_Y, SHEET.x + SHEET.width - 8, CENTER_Y);
  line(g, HOUSE.x, SHEET.y + 8, HOUSE.x, SHEET.y + SHEET.height - 8);
  g.strokeStyle = "rgba(43,108,176,0.35)";
  line(g, HOUSE.x + HOUSE.rings[0], SHEET.y + 8, HOUSE.x + HOUSE.rings[0], SHEET.y + SHEET.height - 8);
  g.strokeStyle = "rgba(197,48,49,0.75)";
  g.lineWidth = 7;
  line(g, HOG_X, SHEET.y + 6, HOG_X, SHEET.y + SHEET.height - 6);

  // Hack: two footholds the delivery pushes from.
  g.fillStyle = "#2d3748";
  roundRect(g, HACK.x - 34, CENTER_Y - 30, 30, 16, 5);
  g.fill();
  roundRect(g, HACK.x - 34, CENTER_Y + 14, 30, 16, 5);
  g.fill();

  g.restore();
  g.strokeStyle = "#8fb6c9";
  g.lineWidth = 3;
  roundRect(g, SHEET.x, SHEET.y, SHEET.width, SHEET.height, 18);
  g.stroke();

  // Painted labels on the ice.
  g.fillStyle = "rgba(30,70,100,0.55)";
  g.font = "700 15px Georgia, serif";
  g.textAlign = "center";
  g.fillText("H O G   L I N E", HOG_X, SHEET.y + 26);
  g.fillText("T H E   H O U S E", HOUSE.x, SHEET.y + SHEET.height - 16);
  g.fillText("H A C K", HACK.x - 18, CENTER_Y + 58);
  return c;
}

function line(g, x1, y1, x2, y2) {
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function drawStone(g, stone, highlight = false) {
  const team = TEAMS[stone.team];
  // Soft shadow offset down-right, as if lit from the rafters.
  g.fillStyle = "rgba(20,40,60,0.28)";
  g.beginPath();
  g.ellipse(stone.x + 4, stone.y + 6, STONE_R, STONE_R * 0.92, 0, 0, Math.PI * 2);
  g.fill();
  // Granite body with a polished running band.
  const body = g.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, STONE_R + 2);
  body.addColorStop(0, "#e8e4da");
  body.addColorStop(0.55, "#b9b2a4");
  body.addColorStop(0.85, "#8d8676");
  body.addColorStop(1, "#6f695c");
  g.fillStyle = body;
  g.beginPath();
  g.arc(stone.x, stone.y, STONE_R, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(60,55,45,0.6)";
  g.lineWidth = 1.5;
  g.stroke();
  // Coloured handle, rotating with the stone so its turn is visible.
  g.save();
  g.translate(stone.x, stone.y);
  g.rotate(stone.angle);
  g.fillStyle = team.color;
  g.beginPath();
  g.arc(0, 0, STONE_R * 0.58, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = team.bright;
  roundRect(g, -STONE_R * 0.62, -3.2, STONE_R * 1.24, 6.4, 3.2);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.85)";
  g.beginPath();
  g.arc(STONE_R * 0.42, 0, 2.6, 0, Math.PI * 2);
  g.fill();
  g.restore();
  if (highlight) {
    g.strokeStyle = "#ffd166";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(stone.x, stone.y, STONE_R + 5, 0, Math.PI * 2);
    g.stroke();
  }
}

// A broom working the ice in front of a sliding stone.
export function drawBroom(g, x, y, phase, color) {
  g.save();
  g.translate(x, y);
  g.rotate(Math.sin(phase) * 0.35);
  g.strokeStyle = "#7a5230";
  g.lineWidth = 4;
  line(g, 0, 0, -26, -34);
  g.fillStyle = color;
  roundRect(g, -17, -4, 34, 9, 4);
  g.fill();
  g.strokeStyle = "rgba(255,255,255,0.8)";
  g.lineWidth = 1.4;
  for (let i = -14; i <= 14; i += 4) line(g, i, 5, i + Math.sin(phase * 2) * 2, 11);
  g.restore();
}

function drawHammerIcon(g, x, y, scale = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.6);
  g.scale(scale, scale);
  g.fillStyle = "#ffd166";
  roundRect(g, -11, -5, 22, 10, 3);
  g.fill();
  g.fillStyle = "#b7791f";
  roundRect(g, -2.5, 4, 5, 16, 2);
  g.fill();
  g.restore();
}

// Top scoreboard: title, both teams with score and stones left, the end
// being played, who holds the hammer, and the per-end tally.
export function drawScoreboard(g, state) {
  g.fillStyle = "#10222e";
  g.fillRect(0, 0, VIEW.width, 80);
  g.fillStyle = "#ffd166";
  g.fillRect(0, 80, VIEW.width, 3);
  g.textAlign = "left";
  g.fillStyle = "#f7fafc";
  g.font = "700 25px Georgia, serif";
  g.fillText("PEBBLE CHOIR", 22, 34);
  g.font = "italic 14px Georgia, serif";
  g.fillStyle = "#a8c6d8";
  g.fillText("curling in four ends", 24, 58);

  TEAMS.forEach((team, i) => {
    const x = 300 + i * 330;
    const active = state.turnTeam === i && state.phase !== "gameOver";
    g.fillStyle = active ? "rgba(255,209,102,0.16)" : "rgba(255,255,255,0.05)";
    roundRect(g, x, 10, 312, 60, 10);
    g.fill();
    if (active) {
      g.strokeStyle = "#ffd166";
      g.lineWidth = 2;
      roundRect(g, x, 10, 312, 60, 10);
      g.stroke();
    }
    g.fillStyle = team.bright;
    g.beginPath();
    g.arc(x + 24, 40, 13, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#f7fafc";
    g.font = "700 21px Georgia, serif";
    g.fillText(team.name.toUpperCase(), x + 46, 36);
    g.font = "13px system-ui, sans-serif";
    g.fillStyle = "#a8c6d8";
    g.fillText(team.who, x + 46, 56);
    g.textAlign = "right";
    g.fillStyle = "#ffffff";
    g.font = "700 38px Georgia, serif";
    g.fillText(String(state.scores[i]), x + 218, 52);
    g.textAlign = "left";
    // Stones still to throw this end, as pips.
    for (let s = 0; s < 8; s++) {
      g.fillStyle = s < state.stonesLeft[i] ? team.bright : "rgba(255,255,255,0.18)";
      g.beginPath();
      g.arc(x + 238 + (s % 4) * 17, 28 + Math.floor(s / 4) * 22, 6, 0, Math.PI * 2);
      g.fill();
    }
    if (state.hammer === i) {
      drawHammerIcon(g, x + 292, 60, 0.8);
    }
  });

  // End indicator and per-end tally at the right.
  const x = 982;
  g.fillStyle = "#ffd166";
  g.font = "700 22px Georgia, serif";
  g.fillText(state.end > ENDS_IN_MATCH ? "EXTRA END" : `END ${state.end} / ${ENDS_IN_MATCH}`, x, 34);
  g.font = "13px system-ui, sans-serif";
  g.fillStyle = "#a8c6d8";
  const hammerName = TEAMS[state.hammer].name;
  g.fillText(`hammer: ${hammerName} (last stone)`, x, 56);
  g.textAlign = "right";
  g.font = "12px system-ui, sans-serif";
  const tally = state.endScores.map((e, i) => `${i + 1}:${e[0]}–${e[1]}`).join("   ");
  g.fillText(tally, VIEW.width - 18, 34);
  g.fillText(state.difficultyName, VIEW.width - 18, 56);
  g.textAlign = "left";
}

// Bottom strip: the skip's call, the weight meter with named zones, the
// chosen turn, and the controls for the current phase.
export function drawControlStrip(g, state) {
  const y = VIEW.height - 72;
  g.fillStyle = "#10222e";
  g.fillRect(0, y, VIEW.width, 72);
  g.fillStyle = "#ffd166";
  g.fillRect(0, y, VIEW.width, 3);

  g.fillStyle = "#f7fafc";
  g.font = "700 17px Georgia, serif";
  g.textAlign = "left";
  g.fillText(state.callText, 22, y + 30);
  g.font = "13px system-ui, sans-serif";
  g.fillStyle = "#a8c6d8";
  g.fillText(state.hintText, 22, y + 54);

  // Weight meter with curling's own vocabulary on it.
  const mx = 560;
  const mw = 470;
  const my = y + 16;
  let start = 0;
  g.font = "700 10px system-ui, sans-serif";
  g.textAlign = "center";
  for (const zone of WEIGHT_ZONES) {
    const w = (Math.min(zone.to, 1) - start) * mw;
    g.fillStyle = zone.color;
    g.globalAlpha = 0.75;
    roundRect(g, mx + start * mw, my, w - 2, 18, 4);
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = "#10222e";
    if (w > 52) g.fillText(zone.name, mx + start * mw + w / 2, my + 13);
    start = zone.to;
  }
  const needleX = mx + state.weight * mw;
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.moveTo(needleX, my - 7);
  g.lineTo(needleX - 7, my - 16);
  g.lineTo(needleX + 7, my - 16);
  g.closePath();
  g.fill();
  g.fillRect(needleX - 1.5, my - 6, 3, 30);
  g.fillStyle = "#a8c6d8";
  g.font = "12px system-ui, sans-serif";
  g.fillText("WEIGHT — hold, release, arrow keys", mx + mw / 2, my + 44);

  // Turn (curl direction) indicator.
  const tx = 1090;
  g.fillStyle = "#f7fafc";
  g.font = "700 15px Georgia, serif";
  g.fillText(state.spin > 0 ? "TURN ↻ curls down" : "TURN ↺ curls up", tx + 80, y + 30);
  g.font = "12px system-ui, sans-serif";
  g.fillStyle = "#a8c6d8";
  g.fillText("Z / X to change", tx + 80, y + 52);
  g.textAlign = "left";
}

export function drawBanner(g, title, subtitle) {
  const w = 620;
  const x = (VIEW.width - w) / 2;
  const y = 150;
  g.fillStyle = "rgba(16,34,46,0.88)";
  roundRect(g, x, y, w, 118, 16);
  g.fill();
  g.strokeStyle = "#ffd166";
  g.lineWidth = 2.5;
  roundRect(g, x, y, w, 118, 16);
  g.stroke();
  g.textAlign = "center";
  g.fillStyle = "#ffd166";
  g.font = "700 34px Georgia, serif";
  g.fillText(title, VIEW.width / 2, y + 52);
  g.fillStyle = "#e8f3f8";
  g.font = "17px system-ui, sans-serif";
  g.fillText(subtitle, VIEW.width / 2, y + 86);
  g.textAlign = "left";
}

// Brush trail: polished streaks left where the brooms worked, fading over
// a few seconds. This is the visible signature of sweeping.
export function drawBrushTrail(g, trail) {
  for (const mark of trail) {
    const alpha = Math.max(0, mark.life) * 0.85;
    g.strokeStyle = `rgba(255,255,255,${alpha})`;
    g.lineWidth = 17;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(mark.x1, mark.y1);
    g.lineTo(mark.x2, mark.y2);
    g.stroke();
    g.strokeStyle = `rgba(70,150,200,${alpha * 0.75})`;
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(mark.x1, mark.y1 + 5);
    g.lineTo(mark.x2, mark.y2 + 5);
    g.stroke();
  }
}

export function drawAimPreview(g, path, color) {
  if (!path.length) return;
  g.strokeStyle = color;
  g.globalAlpha = 0.65;
  g.lineWidth = 3;
  g.setLineDash([2, 11]);
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(HACK.x, HACK.y);
  for (const p of path) g.lineTo(p.x, p.y);
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;
  const end = path[path.length - 1];
  g.strokeStyle = color;
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(end.x, end.y, STONE_R + 4, 0, Math.PI * 2);
  g.stroke();
}

// Counting stones get a gold ring so the score can be read off the ice.
export function drawCountingRings(g, stones) {
  const score = scoreEnd(stones);
  for (const s of score.counting) {
    g.strokeStyle = "rgba(255,209,102,0.95)";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(s.x, s.y, STONE_R + 6, 0, Math.PI * 2);
    g.stroke();
  }
  return score;
}

export function drawIce(g) {
  if (!iceLayer) iceLayer = buildIceLayer();
  g.drawImage(iceLayer, 0, 0);
}
