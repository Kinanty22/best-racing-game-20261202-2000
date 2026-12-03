// ASHFALL CIRCUIT — game data: tracks, cars, weather, feats, points.
// No code here reads the network or the DOM; this is pure data the world and
// the renderer share. Track layouts are closed loops around the volcano cone
// at the centre of the ash sea: each track is 9 control points on an ellipse
// (rx/ry) with per-point radius factors that give it its own character.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const CENTER_X = 640;
export const CENTER_Y = 360;

// 1 px = 0.18 m, so km/h = px/s * 0.18 * 3.6 = px/s * 0.648.
export const PX_TO_KMH = 0.648;
export const PX_TO_M = 0.18;

export const POINTS_TABLE = [25, 18, 15, 12, 10, 8, 6, 4];
export const RIVAL_COUNT = 7;
export const CAR_COUNT = 8;

export const TRACKS = [
  {
    id: 'bromo', name: 'Bromo Ash Sea', sub: 'The classic loop around the cone',
    rx: 520, ry: 262, seed: 101,
    radii: [1.0, 0.92, 0.78, 0.88, 1.04, 0.96, 0.78, 0.9, 1.02],
    halfWidth: 36, lavaPerLap: 4.5, laps: 3, par: 10.2,
  },
  {
    id: 'ijen', name: 'Ijen Crater', sub: 'Tight, twisty, unforgiving',
    rx: 505, ry: 255, seed: 202,
    radii: [1.0, 0.8, 0.95, 0.78, 1.05, 0.82, 0.98, 0.8, 0.9],
    halfWidth: 30, lavaPerLap: 5.0, laps: 3, par: 11.5,
  },
  {
    id: 'semeru', name: 'Semeru Slope', sub: 'Long, fast, sweeping curves',
    rx: 535, ry: 270, seed: 303,
    radii: [1.0, 0.96, 0.9, 0.94, 1.02, 0.98, 0.88, 0.96, 1.0],
    halfWidth: 38, lavaPerLap: 4.0, laps: 3, par: 10.0,
  },
  {
    id: 'dieng', name: 'Dieng Plateau', sub: 'Rhythm section with a hairpin',
    rx: 510, ry: 258, seed: 404,
    radii: [1.0, 0.85, 1.02, 0.8, 0.92, 1.05, 0.8, 0.95, 0.88],
    halfWidth: 33, lavaPerLap: 4.5, laps: 4, par: 11.0,
  },
  {
    id: 'kelud', name: 'Kelud Ridge', sub: 'Wavy ridge, lava rises fastest',
    rx: 500, ry: 252, seed: 505,
    radii: [1.0, 0.78, 1.0, 0.85, 0.8, 1.02, 0.82, 0.95, 0.82],
    halfWidth: 31, lavaPerLap: 5.5, laps: 4, par: 11.0,
  },
  {
    id: 'rinjani', name: 'Rinjani Rim', sub: 'The long finale — five laps of ash',
    rx: 528, ry: 266, seed: 606,
    radii: [1.0, 0.9, 0.8, 1.0, 0.86, 0.78, 0.98, 0.84, 1.04],
    halfWidth: 34, lavaPerLap: 5.0, laps: 5, par: 10.8,
  },
];

export const CARS = [
  { id: 'dart', name: 'Bromo Dart', color: '#e63946', dark: '#8f1d27', top: 340, accel: 300, grip: 7.5, drift: 30, blurb: 'Balanced' },
  { id: 'flash', name: 'Ijen Flash', color: '#2ec4b6', dark: '#14685f', top: 362, accel: 265, grip: 6.0, drift: 30, blurb: 'Top speed' },
  { id: 'titan', name: 'Semeru Titan', color: '#f4841f', dark: '#8a4a08', top: 322, accel: 350, grip: 7.0, drift: 26, blurb: 'Launch king' },
  { id: 'mist', name: 'Dieng Mist', color: '#9b5de5', dark: '#4d2a7d', top: 330, accel: 290, grip: 9.5, drift: 24, blurb: 'Grip king' },
  { id: 'ember', name: 'Kelud Ember', color: '#ffd60a', dark: '#8a7200', top: 336, accel: 300, grip: 6.5, drift: 44, blurb: 'Drift king' },
  { id: 'storm', name: 'Rinjani Storm', color: '#4361ee', dark: '#1d2f7d', top: 355, accel: 275, grip: 6.8, drift: 30, blurb: 'Storm speed' },
  { id: 'fury', name: 'Merapi Fury', color: '#43aa8b', dark: '#1d5c48', top: 328, accel: 320, grip: 8.5, drift: 28, blurb: 'All-round +' },
  { id: 'spirit', name: 'Tengger Spirit', color: '#f8f9fa', dark: '#7a7d80', top: 338, accel: 305, grip: 7.8, drift: 32, blurb: 'All-round' },
];

// Rival names are original characters, not real drivers.
export const RIVAL_NAMES = ['Sari', 'Bimo', 'Raka', 'Dewi', 'Agus', 'Laras', 'Joko'];

export const WEATHERS = [
  { id: 'ashfall', name: 'Ashfall', grip: 1.0, blurb: 'Grey ash drifts down' },
  { id: 'rain', name: 'Rain', grip: 0.88, blurb: 'Slick road, less grip' },
  { id: 'night', name: 'Night', grip: 0.95, blurb: 'Headlights on, dark ash' },
  { id: 'fog', name: 'Fog', grip: 0.92, blurb: 'Thick haze, short sight' },
];

export const LAP_CHOICES = [3, 4, 5];

export const MODES = [
  { id: 'race', name: 'Single Race', blurb: 'One track, 8 cars' },
  { id: 'champ', name: 'Championship', blurb: 'All 6 tracks, points add up' },
  { id: 'time', name: 'Time Attack', blurb: 'Solo — chase the best lap' },
];

export const FEATS = [
  { id: 'first-win', name: 'First Blood on the Ash', desc: 'Win any race' },
  { id: 'champion', name: 'Ashfall Champion', desc: 'Win a championship' },
  { id: 'clean-lap', name: 'Clean Lap', desc: 'Finish a lap with no lava touch' },
  { id: 'no-lava-race', name: 'Lava Dodger', desc: 'Finish a race with no lava touch' },
  { id: 'drift-1000', name: 'Drift King', desc: 'Drift 1,000 m in total' },
  { id: 'speed-240', name: 'Speed Demon', desc: 'Reach 240 km/h' },
  { id: 'best-lap', name: 'Record Breaker', desc: 'Set a new best lap on any track' },
  { id: 'hat-trick', name: 'Hat Trick', desc: 'Win 3 races' },
  { id: 'comeback', name: 'Ash Phoenix', desc: 'Win after being 8th at the end of lap 1' },
  { id: 'survivor', name: 'Ash Survivor', desc: 'Finish a 5-lap race with lava at max' },
  { id: 'night-win', name: 'Night Owl', desc: 'Win a night race' },
  { id: 'fog-win', name: 'Fog Master', desc: 'Win a fog race' },
  { id: 'overtake-20', name: 'Rival Hunter', desc: 'Overtake 20 rivals in total' },
  { id: 'iron', name: 'Iron Chassis', desc: 'Finish a race after 3+ lava hits' },
  { id: 'time-lord', name: 'Time Lord', desc: 'Hold best laps on 3 different tracks' },
];
