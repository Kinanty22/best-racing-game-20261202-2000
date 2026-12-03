// ASHFALL CIRCUIT — main: screens, game loop, records, feats, shots.
// Fixed 1/60 s steps, seeded races, all state in one place. The canvas is a
// logical 1280x720 field scaled to the window; the game never touches the
// network and never loads anything outside game/.

import { TRACKS, CARS, WEATHERS, MODES, LAP_CHOICES, FEATS } from './config.js';
import { buildTrack, createRace, stepRace, racePoints, playerPosition, standings, DT } from './world.js';
import { drawFrame, getTitleButtons, getOverButtons } from './render.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';
import { simulateSeconds, simulateUntil } from './shots.js';
import { fmtTime } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 1280;
canvas.height = 720;

function fitCanvas() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  canvas.style.width = `${Math.floor(1280 * scale)}px`;
  canvas.style.height = `${Math.floor(720 * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function loadJSON(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    return v === null || v === undefined ? fallback : v;
  } catch {
    return fallback;
  }
}

const G = {
  screen: 'title',
  sel: { trackIdx: 0, carIdx: 0, weatherIdx: 0, lapsIdx: 0, modeIdx: 0 },
  race: null,
  champ: null,
  pointsBreakdown: null,
  newFeats: [],
  toasts: [],
  time: 0,
  muted: false,
  shotMode: false,
  titleTrack: buildTrack(TRACKS[0], 101),
  records: { best: loadJSON('ashfall.best', {}) },
  featsUnlocked: loadJSON('ashfall.feats', []),
  stats: loadJSON('ashfall.stats', { wins: 0, races: 0, overtakes: 0, driftMeters: 0 }),
  audio: new GameAudio(),
  input: new Input(canvas),
  prevLapCount: 0,
  prevBoostT: 0,
  prevSpinT: 0,
  prevCountdown: 0,
};

function saveAll() {
  try {
    localStorage.setItem('ashfall.best', JSON.stringify(G.records.best));
    localStorage.setItem('ashfall.feats', JSON.stringify(G.featsUnlocked));
    localStorage.setItem('ashfall.stats', JSON.stringify(G.stats));
  } catch {
    // Storage may be unavailable (private mode); records just don't persist.
  }
}

function toast(text) {
  G.toasts.push({ text, t: 3 });
  if (G.toasts.length > 3) G.toasts.shift();
}

function seedForRace() {
  return (Math.random() * 0xffffffff) >>> 0;
}

function currentLaps(sel) {
  return LAP_CHOICES[sel.lapsIdx];
}

function newRace(sel, seed, modeId) {
  const race = createRace({
    trackIdx: sel.trackIdx,
    carIdx: sel.carIdx,
    weatherIdx: sel.weatherIdx,
    laps: currentLaps(sel),
    mode: modeId || MODES[sel.modeIdx].id,
    seed,
  });
  G.race = race;
  G.pointsBreakdown = null;
  G.newFeats = [];
  G.screen = 'countdown';
  G.prevLapCount = 0;
  G.prevBoostT = 0;
  G.prevSpinT = 0;
  G.prevCountdown = race.countdown;
  return race;
}

function startChampionship() {
  const drivers = [
    { name: 'You', isPlayer: true, points: 0 },
    ...['Sari', 'Bimo', 'Raka', 'Dewi', 'Agus', 'Laras', 'Joko'].map((n) => ({ name: n, isPlayer: false, points: 0 })),
  ];
  G.champ = { raceIdx: 0, table: drivers, done: false, results: [] };
  G.sel.trackIdx = 0;
  newRace(G.sel, seedForRace(), 'race');
}

function startSelected() {
  const mode = MODES[G.sel.modeIdx].id;
  if (mode === 'champ') startChampionship();
  else newRace(G.sel, seedForRace());
}

// ---- feats ----

function evaluateFeats(race, pts, isNewBest, bestCountAfter) {
  const s = race.stats;
  const p = race.player;
  const competitive = race.mode !== 'time';
  const have = new Set(G.featsUnlocked);
  const newly = [];
  const check = (id, ok) => {
    if (ok && !have.has(id)) {
      have.add(id);
      newly.push(FEATS.find((f) => f.id === id));
    }
  };
  check('first-win', competitive && pts.pos === 1);
  check('clean-lap', p.lapTimes.length > 0 && s.lavaHits === 0);
  check('no-lava-race', s.lavaHits === 0);
  check('drift-1000', G.stats.driftMeters + s.driftMeters >= 1000);
  check('speed-240', s.maxKmh >= 240);
  check('best-lap', isNewBest);
  check('hat-trick', competitive && G.stats.wins + (pts.pos === 1 ? 1 : 0) >= 3);
  check('comeback', competitive && pts.pos === 1 && s.lap1Pos === 8);
  check('survivor', race.laps >= 5 && race.lavaLevel >= 5 && p.finished);
  check('night-win', competitive && pts.pos === 1 && race.weather.id === 'night');
  check('fog-win', competitive && pts.pos === 1 && race.weather.id === 'fog');
  check('overtake-20', G.stats.overtakes + s.overtakes >= 20);
  check('iron', p.finished && s.lavaHits >= 3);
  check('time-lord', bestCountAfter >= 3);
  return newly;
}

function onRaceOver() {
  const race = G.race;
  const pts = racePoints(race);
  G.pointsBreakdown = pts;
  // Records — work out "new best" BEFORE writing, feats need the old value.
  const trackId = race.track.def.id;
  const hadBest = !!G.records.best[trackId];
  const isNewBest = race.bestLap > 0 && (!hadBest || race.bestLap < G.records.best[trackId]);
  const bestCountAfter = Object.keys(G.records.best).length + (isNewBest && !hadBest ? 1 : 0);
  if (isNewBest) {
    G.records.best[trackId] = race.bestLap;
  }
  G.stats.races += 1;
  if (pts.pos === 1 && race.mode !== 'time') G.stats.wins += 1;
  G.stats.overtakes += race.stats.overtakes;
  G.stats.driftMeters += race.stats.driftMeters;
  // Feats.
  const newly = evaluateFeats(race, pts, isNewBest, bestCountAfter);
  G.newFeats = newly;
  for (const f of newly) {
    G.featsUnlocked.push(f.id);
    toast(`FEAT UNLOCKED — ${f.name}`);
  }
  saveAll();
  // Championship bookkeeping.
  if (G.champ && !G.champ.done) {
    const order = standings(race);
    order.forEach((car, i) => {
      const row = G.champ.table.find((r) => (car.isPlayer && r.isPlayer) || (!car.isPlayer && r.name === car.name));
      if (row) row.points += [25, 18, 15, 12, 10, 8, 6, 4][i] || 0;
    });
    G.champ.table.sort((a, b) => b.points - a.points);
    G.champ.raceIdx += 1;
    G.champ.results.push({ track: race.track.def.id, pos: pts.pos });
    if (pts.pos === 1 && G.champ.raceIdx === 6 && G.champ.table[0].isPlayer && !G.featsUnlocked.includes('champion')) {
      G.featsUnlocked.push('champion');
      G.newFeats.push(FEATS.find((f) => f.id === 'champion'));
      toast('FEAT UNLOCKED — Ashfall Champion');
    }
    if (G.champ.raceIdx >= 6) G.champ.done = true;
    saveAll();
  }
  G.screen = 'over';
  G.audio.fanfare();
}

function nextAfterOver() {
  if (G.champ && !G.champ.done) {
    G.sel.trackIdx = G.champ.raceIdx;
    newRace(G.sel, seedForRace(), 'race');
  } else if (G.champ && G.champ.done) {
    G.screen = 'standings';
  } else {
    newRace(G.sel, seedForRace());
  }
}

// ---- per-screen input ----

function titleClick(x, y) {
  for (const b of getTitleButtons(G)) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      const [kind, idx] = b.id.split(':');
      if (kind === 'track') {
        G.sel.trackIdx = Number(idx);
        G.titleTrack = buildTrack(TRACKS[G.sel.trackIdx], 101);
      } else if (kind === 'car') G.sel.carIdx = Number(idx);
      else if (kind === 'weather') G.sel.weatherIdx = Number(idx);
      else if (kind === 'laps') G.sel.lapsIdx = Number(idx);
      else if (kind === 'mode') G.sel.modeIdx = Number(idx);
      else if (kind === 'start') startSelected();
      return true;
    }
  }
  return false;
}

function overClick(x, y) {
  for (const b of getOverButtons(G)) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      if (b.id === 'next') nextAfterOver();
      else if (b.id === 'retry') newRace(G.sel, seedForRace());
      else if (b.id === 'title') {
        G.champ = null;
        G.race = null;
        G.screen = 'title';
      }
      return true;
    }
  }
  return false;
}

function handleKeys() {
  const inp = G.input;
  if (inp.wasPressed('m', 'M')) {
    G.muted = !G.muted;
    G.audio.setMuted(G.muted);
  }
  if (G.screen === 'title') {
    if (inp.wasPressed('ArrowLeft', 'a', 'A')) {
      G.sel.trackIdx = (G.sel.trackIdx + TRACKS.length - 1) % TRACKS.length;
      G.titleTrack = buildTrack(TRACKS[G.sel.trackIdx], 101);
    }
    if (inp.wasPressed('ArrowRight', 'd', 'D')) {
      G.sel.trackIdx = (G.sel.trackIdx + 1) % TRACKS.length;
      G.titleTrack = buildTrack(TRACKS[G.sel.trackIdx], 101);
    }
    if (inp.wasPressed('ArrowUp', 'w', 'W')) G.sel.carIdx = (G.sel.carIdx + CARS.length - 1) % CARS.length;
    if (inp.wasPressed('ArrowDown', 's', 'S')) G.sel.carIdx = (G.sel.carIdx + 1) % CARS.length;
    if (inp.wasPressed('q', 'Q')) G.sel.weatherIdx = (G.sel.weatherIdx + WEATHERS.length - 1) % WEATHERS.length;
    if (inp.wasPressed('e', 'E')) G.sel.weatherIdx = (G.sel.weatherIdx + 1) % WEATHERS.length;
    if (inp.wasPressed('l', 'L')) G.sel.lapsIdx = (G.sel.lapsIdx + 1) % LAP_CHOICES.length;
    if (inp.wasPressed('Tab')) {
      G.sel.modeIdx = (G.sel.modeIdx + 1) % MODES.length;
    }
    if (inp.wasPressed('Enter')) startSelected();
    for (const c of inp.clicks) titleClick(c.x, c.y);
  } else if (G.screen === 'race' || G.screen === 'countdown') {
    if (inp.wasPressed('p', 'P', 'Escape')) G.screen = 'paused';
  } else if (G.screen === 'paused') {
    if (inp.wasPressed('p', 'P', 'Escape')) G.screen = 'race';
    if (inp.wasPressed('r', 'R')) newRace(G.sel, seedForRace());
    if (inp.wasPressed('t', 'T')) {
      G.champ = null;
      G.race = null;
      G.screen = 'title';
    }
  } else if (G.screen === 'over') {
    if (inp.wasPressed('Enter')) nextAfterOver();
    if (inp.wasPressed('r', 'R')) newRace(G.sel, seedForRace());
    for (const c of inp.clicks) overClick(c.x, c.y);
  } else if (G.screen === 'standings') {
    if (inp.wasPressed('Enter') || inp.clicks.length > 0) {
      const c = inp.clicks[0];
      if (!c || (c.x >= 490 && c.x <= 790 && c.y >= 560 && c.y <= 614)) {
        G.champ = null;
        G.race = null;
        G.screen = 'title';
      }
    }
  }
}

// ---- main loop ----

let last = 0;
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (G.shotMode) {
    // Staged screenshot: render the frozen scene, nothing advances.
    drawFrame(ctx, view());
    return;
  }
  const dt = Math.min(0.1, (now - last) / 1000 || 0.016);
  last = now;
  G.time += dt;
  for (const t of G.toasts) t.t -= dt;
  G.toasts = G.toasts.filter((t) => t.t > 0);

  handleKeys();
  // Audio starts only on a real gesture (autoplay policy).
  if (G.input.pressed.size > 0 || G.input.clicks.length > 0) G.audio.init();

  acc += dt;
  let steps = 0;
  while (acc >= DT && steps < 5) {
    acc -= DT;
    steps++;
    if ((G.screen === 'race' || G.screen === 'countdown') && G.race) {
      const race = G.race;
      const prevLaps = race.player.lapTimes.length;
      const prevCd = Math.ceil(race.countdown);
      stepRace(race, G.input.raceInput(), DT);
      // Sounds on events.
      if (race.player.lapTimes.length > prevLaps) G.audio.chime();
      if (Math.ceil(race.countdown) !== prevCd && race.countdown > 0) G.audio.countdown(false);
      if (race.countdown <= 0 && prevCd > 0) G.audio.countdown(true);
      if (race.player.boostT > 0 && G.prevBoostT <= 0) G.audio.boost();
      if (race.player.spinT > 0 && G.prevSpinT <= 0) G.audio.spin();
      G.prevBoostT = race.player.boostT;
      G.prevSpinT = race.player.spinT;
      if (race.countdown <= 0 && G.screen === 'countdown') G.screen = 'race';
      if (race.over && G.screen !== 'over') onRaceOver();
    }
  }
  if (acc > DT * 5) acc = 0;

  // Engine hum follows speed.
  if (G.race && (G.screen === 'race' || G.screen === 'countdown')) {
    const spd = Math.hypot(G.race.player.vx, G.race.player.vy);
    G.audio.engine(Math.min(1, spd / 380), G.race.player.boostT > 0, G.race.player.drifting);
  } else {
    G.audio.engine(0, false, false);
  }

  drawFrame(ctx, view());
  G.input.endFrame();
}

function view() {
  return {
    screen: G.screen,
    race: G.race,
    sel: G.sel,
    champ: G.champ,
    titleTrack: G.titleTrack,
    records: G.records,
    featsUnlocked: G.featsUnlocked,
    newFeats: G.newFeats,
    toasts: G.toasts,
    time: G.time,
    pos: G.race ? playerPosition(G.race) : 8,
    pointsBreakdown: G.pointsBreakdown,
    stats: G.stats,
  };
}

// ---- debug hook for local verification (not used by the game itself) ----
window.__game = {
  get state() {
    return {
      screen: G.screen,
      sel: { ...G.sel },
      race: G.race
        ? {
            time: G.race.time,
            lap: G.race.player.lap,
            pos: playerPosition(G.race),
            kmh: Math.round(Math.hypot(G.race.player.vx, G.race.player.vy) * 0.648),
            speed: Math.hypot(G.race.player.vx, G.race.player.vy),
            lavaLevel: G.race.lavaLevel,
            roadW: G.race.roadW,
            lavaHits: G.race.player.lavaHits,
            boost: G.race.player.boost,
            drifting: G.race.player.drifting,
            finished: G.race.player.finished,
            over: G.race.over,
            lapTimes: [...G.race.player.lapTimes],
            bestLap: G.race.bestLap,
            driftMeters: G.race.stats.driftMeters,
            overtakes: G.race.stats.overtakes,
            track: G.race.track.def.id,
            weather: G.race.weather.id,
            laps: G.race.laps,
          }
        : null,
      points: G.pointsBreakdown,
      feats: [...G.featsUnlocked],
      stats: { ...G.stats },
    };
  },
  startRace(sel, seed) {
    if (sel) Object.assign(G.sel, sel);
    newRace(G.sel, seed === undefined ? seedForRace() : seed);
  },
};

// ---- ?shot= staging (screenshots) ----
function stageShot(shot, seed) {
  G.shotMode = true;
  if (shot === 'start') {
    G.screen = 'title';
    G.time = 4.2;
  } else if (shot === 'play') {
    const race = newRace({ ...G.sel, trackIdx: 0, carIdx: 0, weatherIdx: 0, lapsIdx: 0, modeIdx: 0 }, seed);
    simulateSeconds(race, 30);
    G.screen = 'race';
    G.time = race.time;
  } else if (shot === 'lava') {
    const race = newRace({ ...G.sel, trackIdx: 0, carIdx: 0, weatherIdx: 0, lapsIdx: 2, modeIdx: 0 }, seed);
    simulateUntil(race, (r) => r.player.lap >= 4, 120);
    G.screen = 'race';
    G.time = race.time;
  } else if (shot === 'end') {
    const race = newRace({ ...G.sel, trackIdx: 0, carIdx: 0, weatherIdx: 0, lapsIdx: 0, modeIdx: 0 }, seed);
    simulateUntil(race, (r) => r.over, 240);
    G.pointsBreakdown = racePoints(race);
    G.newFeats = [];
    G.screen = 'over';
    G.time = race.time;
  }
  // Paint twice, then signal readiness (starter pattern).
  drawFrame(ctx, view());
  drawFrame(ctx, view());
  window.__shotReady = true;
}

const params = new URLSearchParams(location.search);
const shotParam = params.get('shot');
if (shotParam) {
  const seed = parseInt(params.get('seed') || '1', 10) >>> 0;
  stageShot(shotParam, seed);
} else {
  requestAnimationFrame((t) => {
    last = t;
    requestAnimationFrame(frame);
  });
}
