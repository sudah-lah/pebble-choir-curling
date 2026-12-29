// Sheet geometry, teams and tuning for Pebble Choir.
// The whole sheet is on screen at once, seen from above: hack at the left,
// house at the right, scoreboard across the top, shot controls along the foot.

export const VIEW = { width: 1280, height: 720 };
export const SHEET = { x: 36, y: 92, width: 1208, height: 544 };
export const CENTER_Y = 364;
export const HOUSE = { x: 1036, y: CENTER_Y, rings: [148, 98, 52, 20] };
export const HACK = { x: 150, y: CENTER_Y };
export const HOG_X = 796;
export const BACK_X = 1206;
export const STONE_R = 16;
export const STONES_PER_END = 8;
export const ENDS_IN_MATCH = 4;

export const TEAMS = [
  { id: 0, name: "Choir", who: "You", color: "#0b7f8c", bright: "#19c2d1", dark: "#064e57" },
  { id: 1, name: "Ember", who: "AI skip", color: "#d94f30", bright: "#ff8a5c", dark: "#7e2712" },
];

export const DIFFICULTIES = [
  { name: "Club", angleError: 0.009, weightError: 0.030, label: "1 · Club" },
  { name: "League", angleError: 0.0045, weightError: 0.016, label: "2 · League" },
  { name: "Championship", angleError: 0.0016, weightError: 0.007, label: "3 · Championship" },
];

// Weight is shown to the player as 0..1 and mapped to a delivery speed.
export const WEIGHT = { minSpeed: 185, maxSpeed: 585 };
export function speedForWeight(weight) {
  return WEIGHT.minSpeed + (WEIGHT.maxSpeed - WEIGHT.minSpeed) * weight;
}
export function weightForSpeed(speed) {
  return (speed - WEIGHT.minSpeed) / (WEIGHT.maxSpeed - WEIGHT.minSpeed);
}

// Named weight zones drawn on the meter, in weight units.
export const WEIGHT_ZONES = [
  { to: 0.16, name: "GUARD", color: "#7fb3c8" },
  { to: 0.44, name: "DRAW", color: "#19c2d1" },
  { to: 0.62, name: "TEE / FREEZE", color: "#ffd166" },
  { to: 0.84, name: "HIT", color: "#ff8a5c" },
  { to: 1.01, name: "PEEL", color: "#d94f30" },
];
