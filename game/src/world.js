// ASHFALL CIRCUIT — world simulation. Pure logic: no DOM, no canvas, no
// network. A race is fully determined by its seed: the track is a closed
// Catmull-Rom loop around the volcano cone, cars drive it with arcade physics
// (velocity vector + grip lerp, so drifting slides), the lava rises every lap
// and narrows the road, and 7 AI rivals chase the centreline.
//
// The twist, mechanically: road half-width w = base - lavaPerLap * lavaLevel,
// where lavaLevel is the leading car's completed laps. Touch lava (dist from
// centreline > w) and the car spins out and is put back on the road. Cutting
// across the ash sea is slow and cannot skip a checkpoint, so laps only count
// when all 8 checkpoints are passed in order.

import { mulberry32, clamp, lerp, angleDiff, TAU } from './random.js';
import { TRACKS, CARS, WEATHERS, RIVAL_NAMES, POINTS_TABLE, PX_TO_KMH, PX_TO_M } from './config.js';

export const DT = 1 / 60;
export const CHECKPOINTS = 8;
export const LAVA_BAND = 30; // px of glowing lava outside the road edge
export const SAMPLES = 720;

function catmullRom(p0, p1, p2, p3, u) {
  const u2 = u * u;
  const u3 = u2 * u;
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * u +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * u3
  );
}

export function buildTrack(trackDef, seed) {
  const rng = mulberry32((seed ^ (trackDef.seed * 2654435761)) >>> 0);
  const K = trackDef.radii.length;
  const raw = [];
  for (let k = 0; k < K; k++) {
    const a = (k / K) * TAU + (rng() - 0.5) * 0.08;
    const f = trackDef.radii[k] * (0.97 + rng() * 0.06);
    raw.push([640 + Math.cos(a) * trackDef.rx * f, 360 + Math.sin(a) * trackDef.ry * f]);
  }
  // Normalise the loop to fill the playfield with a margin.
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [x, y] of raw) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const sx = 1080 / (maxX - minX);
  const sy = 540 / (maxY - minY);
  const s = Math.min(sx, sy);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const pts = raw.map(([x, y]) => [640 + (x - cx) * s, 352 + (y - cy) * s]);

  // Sample the closed Catmull-Rom spline.
  const xs = new Array(SAMPLES);
  const ys = new Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    const t = (i / SAMPLES) * K;
    const j = Math.floor(t) % K;
    const u = t - Math.floor(t);
    const p0 = pts[(j - 1 + K) % K];
    const p1 = pts[j];
    const p2 = pts[(j + 1) % K];
    const p3 = pts[(j + 2) % K];
    xs[i] = catmullRom(p0[0], p1[0], p2[0], p3[0], u);
    ys[i] = catmullRom(p0[1], p1[1], p2[1], p3[1], u);
  }
  // Tangent angle, cumulative length, curvature (smoothed).
  const angs = new Array(SAMPLES);
  const cum = new Array(SAMPLES + 1);
  cum[0] = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const a = xs[(i + 1) % SAMPLES] - xs[(i - 1 + SAMPLES) % SAMPLES];
    const b = ys[(i + 1) % SAMPLES] - ys[(i - 1 + SAMPLES) % SAMPLES];
    angs[i] = Math.atan2(b, a);
    const dx = xs[(i + 1) % SAMPLES] - xs[i];
    const dy = ys[(i + 1) % SAMPLES] - ys[i];
    cum[i + 1] = cum[i] + Math.hypot(dx, dy);
  }
  const length = cum[SAMPLES];
  const rawCurv = new Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    const d = Math.abs(angleDiff(angs[i], angs[(i + 1) % SAMPLES]));
    rawCurv[i] = d / Math.max(0.001, cum[i + 1] - cum[i]);
  }
  const curv = new Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    let sum = 0;
    for (let k = -6; k <= 6; k++) sum += rawCurv[(i + k + SAMPLES) % SAMPLES];
    curv[i] = sum / 13;
  }
  const checkpoints = [];
  for (let c = 0; c < CHECKPOINTS; c++) checkpoints.push(Math.floor((c * SAMPLES) / CHECKPOINTS));
  return {
    def: trackDef, seed, xs, ys, angs, curv, cum, length, checkpoints,
    startX: xs[0], startY: ys[0], startAng: angs[0],
  };
}

export function nearestSample(track, x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < SAMPLES; i++) {
    const dx = track.xs[i] - x;
    const dy = track.ys[i] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { idx: best, dist: Math.sqrt(bestD) };
}

function fwd(a, b) {
  return (b - a + SAMPLES) % SAMPLES;
}

function makeCar(def, name, isPlayer, slot, track, rng) {
  const idx = (SAMPLES - 10 - slot * 7 + SAMPLES) % SAMPLES;
  const lat = slot % 2 === 0 ? -13 : 13;
  const ang = track.angs[idx];
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  return {
    def, name, isPlayer, slot,
    x: track.xs[idx] + nx * lat,
    y: track.ys[idx] + ny * lat,
    angle: ang, speed: 0, vx: 0, vy: 0,
    idx, s: track.cum[idx], dist: Math.abs(lat),
    lap: 1, nextCp: 1, lapStart: 0, lapTimes: [],
    finished: false, finishTime: 0,
    // Distance covered, starting negative: the grid sits behind the line, so
    // slot 0 is ~35 px from it and slot 7 ~205 px. Progress is distance, not
    // lap*L + s, because s wraps from L to 0 at the line and would rank a car
    // still behind the line ahead of one that just crossed it.
    distance: track.cum[idx] - track.length,
    lavaHits: 0, spinT: 0, noLavaT: 0, lavaT: 0,
    drifting: false, driftMeters: 0, boost: 35, boostT: 0,
    offAsh: false, onRoad: true,
    skill: 0.9 + rng() * 0.09,
    latBase: (rng() * 2 - 1) * 0.4,
    phase: rng() * TAU, phase2: rng() * TAU,
    maxKmh: 0, progress: 0,
  };
}

export function createRace(opts) {
  const trackDef = TRACKS[opts.trackIdx];
  const carDef = CARS[opts.carIdx];
  const weather = WEATHERS[opts.weatherIdx];
  const laps = opts.laps;
  const seed = opts.seed >>> 0;
  const rng = mulberry32(seed);
  const track = buildTrack(trackDef, seed);
  const cars = [];
  if (opts.mode !== 'time') {
    // Rivals take grid slots 0..6, the player starts last (slot 7).
    const used = new Set();
    for (let r = 0; r < 7; r++) {
      let ci = Math.floor(rng() * CARS.length);
      while (used.has(ci)) ci = (ci + 1) % CARS.length;
      used.add(ci);
      cars.push(makeCar(CARS[ci], RIVAL_NAMES[r], false, r, track, rng));
    }
  }
  const player = makeCar(carDef, 'You', true, opts.mode === 'time' ? 0 : 7, track, rng);
  cars.push(player);
  const race = {
    track, weather, laps, mode: opts.mode, seed,
    cars, player, rng,
    time: 0, countdown: 3.0, running: false,
    lavaLevel: 0, roadW: trackDef.halfWidth, roadWTarget: trackDef.halfWidth,
    over: false, overT: 0,
    particles: [], shake: 0,
    stats: { lavaHits: 0, driftMeters: 0, maxKmh: 0, overtakes: 0, lap1Pos: 0 },
    prevPos: 8, prevCp: 1, prevLap: 1, banner: '', bannerT: 0,
    bestLap: 0, finishedOrder: [],
  };
  updateProgress(race);
  return race;
}

export function roadHalfWidth(race) {
  return race.roadW;
}

function updateProgress(race) {
  for (const car of race.cars) {
    const ns = nearestSample(race.track, car.x, car.y);
    car.idx = ns.idx;
    car.dist = ns.dist;
    car.s = race.track.cum[ns.idx];
    car.progress = car.finished
      ? 1e9 - car.finishTime
      : car.distance;
  }
}

export function standings(race) {
  return [...race.cars].sort((a, b) => b.progress - a.progress);
}

export function playerPosition(race) {
  return standings(race).indexOf(race.player) + 1;
}

function checkpointStep(race, car, prevIdx) {
  const track = race.track;
  const delta = fwd(prevIdx, car.idx);
  if (delta === 0 || delta > SAMPLES / 2) return; // stood still or went backwards
  const cIdx = track.checkpoints[car.nextCp];
  const toCp = fwd(prevIdx, cIdx);
  if (toCp <= delta) {
    if (car.nextCp === 0) {
      // Crossed the start/finish line with all checkpoints done: lap complete.
      const lapTime = race.time - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.isPlayer) {
        if (race.bestLap === 0 || lapTime < race.bestLap) race.bestLap = lapTime;
        if (car.lap === 1) race.stats.lap1Pos = playerPosition(race);
      }
      car.lap += 1;
      car.lapStart = race.time;
      car.nextCp = 1;
      if (car.isPlayer) {
        if (car.lap > race.laps) {
          car.finished = true;
          car.finishTime = race.time;
          race.finishedOrder.push(car);
        }
      } else if (car.lap > race.laps) {
        car.finished = true;
        car.finishTime = race.time;
        race.finishedOrder.push(car);
      }
    } else {
      car.nextCp += 1;
      if (car.nextCp >= CHECKPOINTS) car.nextCp = 0;
    }
  }
}

// Autopilot: steer at a lookahead point on the centreline, brake for curves.
export function autopilotInput(race, car) {
  const track = race.track;
  const look = Math.floor(14 + car.speed * 0.05);
  const ti = (car.idx + look) % SAMPLES;
  const lat = clamp(car.latBase * (race.roadW - 12) + 6 * Math.sin(race.time * 0.45 + car.phase), -(race.roadW - 12), race.roadW - 12);
  const ang = track.angs[ti];
  const tx = track.xs[ti] - Math.sin(ang) * lat;
  const ty = track.ys[ti] + Math.cos(ang) * lat;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(angleDiff(car.angle, want) * 2.6, -1, 1);
  // Curve speed limit ahead: the tighter the bend, the slower you must go.
  // v = sqrt(a_lat / curvature) with a_lat ~ 430 px/s^2.
  let curvMax = 0;
  for (let k = 0; k < 55; k++) {
    const c = track.curv[(car.idx + k) % SAMPLES];
    if (c > curvMax) curvMax = c;
  }
  let target = Math.sqrt(430 / Math.max(curvMax, 0.0022));
  target = Math.min(target, car.def.top * car.skill);
  // Light rubber-banding against the player keeps the pack close.
  if (!car.isPlayer) {
    const gap = race.player.progress - car.progress;
    target *= 1 + clamp(gap / 9000, -0.05, 0.05);
  }
  let throttle = 1;
  let brake = false;
  if (car.speed > target * 1.08) { throttle = 0.1; brake = true; }
  else if (car.speed > target) { throttle = 0.3; }
  return { steer, throttle, brake, boost: false, drift: Math.abs(steer) > 0.85 && car.speed > 210 };
}

function stepCar(race, car, input, dt) {
  const track = race.track;
  const weather = race.weather;
  const prevIdx = car.idx;
  if (car.finished) return;
  if (car.spinT > 0) {
    car.spinT -= dt;
    car.angle += 8.5 * dt;
    car.speed = Math.max(0, car.speed - 500 * dt);
    car.vx *= 0.9; car.vy *= 0.9;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    if (car.spinT <= 0) {
      // Put the car back on the road, facing the right way.
      const ns = nearestSample(track, car.x, car.y);
      car.x = track.xs[ns.idx];
      car.y = track.ys[ns.idx];
      car.angle = track.angs[ns.idx];
      car.speed = 55;
      car.vx = Math.cos(car.angle) * 55;
      car.vy = Math.sin(car.angle) * 55;
      car.noLavaT = 1.2;
    }
    updateProgress(race);
    return;
  }
  if (car.noLavaT > 0) car.noLavaT -= dt;

  const onRoad = car.dist <= race.roadW + 2;
  const inAsh = car.dist > race.roadW + LAVA_BAND;
  car.onRoad = onRoad;
  car.offAsh = inAsh;

  // --- longitudinal ---
  let maxSpeed = car.def.top * weather.grip;
  if (car.boostT > 0) {
    car.boostT -= dt;
    maxSpeed *= 1.38;
  }
  if (inAsh) maxSpeed *= 0.45;
  const accel = car.def.accel * (car.boostT > 0 ? 1.7 : 1) * (inAsh ? 0.5 : 1);
  if (input.throttle > 0 && car.speed < maxSpeed) car.speed += accel * input.throttle * dt;
  // Boost is a burst, not just a higher cap: it shoves the car forward even
  // if the driver is off the throttle.
  if (car.boostT > 0 && car.speed < maxSpeed) car.speed += accel * 0.9 * dt;
  if (input.brake) car.speed -= 520 * dt;
  car.speed -= car.speed * 0.32 * dt + (inAsh ? 60 * dt : 8 * dt);
  if (car.speed < 0) car.speed = 0;
  if (car.speed > maxSpeed + 60) car.speed = maxSpeed + 60;

  // --- steering & drift (drifting is the player's mechanic; rivals brake
  // for corners instead, so they stay on the road) ---
  const wantDrift = car.isPlayer && Math.abs(input.steer) > 0.65 && car.speed > 170 && onRoad && !inAsh;
  car.drifting = wantDrift;
  const turn = 3.4 * (1 - 0.35 * (car.speed / car.def.top)) * (wantDrift ? 1.35 : 1);
  car.angle += input.steer * turn * dt * (car.speed > 5 ? 1 : 0);

  // Velocity follows heading with grip: low grip while drifting -> slide.
  const grip = wantDrift ? 3.2 : car.def.grip;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const k = Math.min(1, grip * dt);
  car.vx = lerp(car.vx, fx * car.speed, k);
  car.vy = lerp(car.vy, fy * car.speed, k);
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  if (wantDrift) {
    car.driftMeters += Math.hypot(car.vx, car.vy) * dt * PX_TO_M;
    if (car.isPlayer) car.boost = Math.min(100, car.boost + car.def.drift * dt);
  } else if (car.isPlayer && onRoad && car.speed > 120) {
    car.boost = Math.min(100, car.boost + 5 * dt);
  }
  if (car.isPlayer && input.boost && car.boostT <= 0 && car.boost >= 15) {
    car.boost -= 15;
    car.boostT = 1.2;
  }
  if (car.boostT > 0 && car.isPlayer) {
    car.boost = Math.max(0, car.boost - 30 * dt);
    if (car.boost <= 0) car.boostT = 0;
  }

  const kmh = Math.hypot(car.vx, car.vy) * PX_TO_KMH;
  if (kmh > car.maxKmh) car.maxKmh = kmh;
  if (car.isPlayer) {
    if (kmh > race.stats.maxKmh) race.stats.maxKmh = kmh;
    race.stats.driftMeters = car.driftMeters;
    race.stats.lavaHits = car.lavaHits;
  }

  // --- lava: a brief brush is survivable (the lava drags and warns), but
  // staying in it for more than a third of a second spins the car out. ---
  const inLava = !onRoad && !inAsh && car.noLavaT <= 0;
  if (inLava) {
    car.lavaT += dt;
    car.speed = Math.max(0, car.speed - 260 * dt);
    if (car.lavaT > 0.35) {
      car.lavaHits += 1;
      car.spinT = 0.9;
      car.speed *= 0.12;
      car.lavaT = 0;
      race.shake = Math.max(race.shake, 0.5);
      if (car.isPlayer) {
        race.banner = 'LAVA! SPUN OUT';
        race.bannerT = 1.4;
      }
    }
  } else {
    car.lavaT = Math.max(0, car.lavaT - dt * 3);
  }

  // --- progress & checkpoints ---
  const ns = nearestSample(track, car.x, car.y);
  car.idx = ns.idx;
  car.dist = ns.dist;
  car.s = track.cum[ns.idx];
  checkpointStep(race, car, prevIdx);
  // Accumulate forward arc travel so progress never wraps at the line.
  let dS = car.s - track.cum[prevIdx];
  if (dS < -track.length / 2) dS += track.length;
  else if (dS > track.length / 2) dS -= track.length;
  car.distance += dS;
  // Finished cars rank by finish time (earlier = higher), ahead of everyone
  // still racing; the rest rank by distance covered.
  car.progress = car.finished ? 1e9 - car.finishTime : car.distance;
}

function stepParticles(race, dt) {
  const rng = race.rng;
  const parts = race.particles;
  // Ambient ash motes / rain streaks / fog wisps.
  const spawnRate = race.weather.id === 'rain' ? 6 : race.weather.id === 'ashfall' ? 4 : 1;
  if (rng() < spawnRate * dt * 8) {
    parts.push({
      kind: race.weather.id === 'rain' ? 'rain' : race.weather.id === 'fog' ? 'fog' : 'ash',
      x: rng() * 1280, y: -10, vx: (rng() - 0.5) * 24, vy: 40 + rng() * 60,
      life: 4 + rng() * 2, size: 1 + rng() * 2.4,
    });
  }
  // Lava bubbles along the road edge.
  if (rng() < 10 * dt) {
    const i = Math.floor(rng() * SAMPLES);
    const side = rng() < 0.5 ? -1 : 1;
    const ang = race.track.angs[i];
    const w = race.roadW + 6 + rng() * 18;
    parts.push({
      kind: 'ember', x: race.track.xs[i] - Math.sin(ang) * side * w,
      y: race.track.ys[i] + Math.cos(ang) * side * w,
      vx: 0, vy: -14 - rng() * 20, life: 0.7 + rng() * 0.5, size: 1.5 + rng() * 2.5,
    });
  }
  // Drift smoke from the player.
  const p = race.player;
  if (p.drifting && rng() < 0.85) {
    parts.push({
      kind: 'smoke', x: p.x - Math.cos(p.angle) * 14, y: p.y - Math.sin(p.angle) * 14,
      vx: (rng() - 0.5) * 20, vy: -12 - rng() * 14, life: 0.8 + rng() * 0.5, size: 3 + rng() * 4,
    });
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const pt = parts[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0 || pt.y > 730 || pt.x < -20 || pt.x > 1300) parts.splice(i, 1);
  }
  if (parts.length > 220) parts.splice(0, parts.length - 220);
  if (race.shake > 0) race.shake = Math.max(0, race.shake - dt * 1.6);
  if (race.bannerT > 0) race.bannerT -= dt;
}

export function stepRace(race, playerInput, dt) {
  if (race.over) return;
  if (!race.running) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.running = true;
      race.countdown = 0;
      for (const car of race.cars) car.lapStart = 0;
    }
    return;
  }
  race.time += dt;
  // Lava rises with the leading car's lap; the road narrows toward it.
  let leadLap = 1;
  for (const car of race.cars) if (car.lap > leadLap) leadLap = car.lap;
  const newLevel = Math.min(5, leadLap - 1);
  if (newLevel !== race.lavaLevel) {
    race.lavaLevel = newLevel;
    race.banner = newLevel >= 5 ? 'LAVA AT MAXIMUM!' : 'THE LAVA RISES!';
    race.bannerT = 1.8;
    race.shake = Math.max(race.shake, 0.35);
  }
  race.roadWTarget = Math.max(16, race.track.def.halfWidth - race.track.def.lavaPerLap * race.lavaLevel);
  const dw = race.roadWTarget - race.roadW;
  race.roadW += clamp(dw, -26 * dt, 26 * dt);

  for (const car of race.cars) {
    const input = car.isPlayer ? playerInput : autopilotInput(race, car);
    stepCar(race, car, input, dt);
  }
  // Overtakes are counted only when the player passes a checkpoint, so
  // side-by-side jostling mid-corner does not inflate the count.
  const p = race.player;
  if (p.nextCp !== race.prevCp || p.lap !== race.prevLap) {
    const pos = playerPosition(race);
    if (pos < race.prevPos) race.stats.overtakes += race.prevPos - pos;
    race.prevPos = pos;
    race.prevCp = p.nextCp;
    race.prevLap = p.lap;
  }

  stepParticles(race, dt);

  if (race.player.finished && !race.over) {
    finishRace(race);
  }
}

// After the player finishes, fast-forward the rivals (no rendering) so the
// results table is final. Deterministic: same seed, same outcome.
export function finishRace(race) {
  let guard = 0;
  while (race.finishedOrder.length < race.cars.length && guard < 60 * 60) {
    race.time += DT;
    for (const car of race.cars) {
      if (car.finished) continue;
      stepCar(race, car, autopilotInput(race, car), DT);
    }
    guard++;
  }
  // Any rival still running is ranked by progress at the cutoff.
  race.over = true;
  race.overT = race.time;
}

export function racePoints(race) {
  const order = standings(race);
  const pos = order.indexOf(race.player) + 1;
  const posPts = POINTS_TABLE[pos - 1] || 0;
  const bestLapBonus = race.bestLap > 0 && race.bestLap < race.track.def.par ? 5 : 0;
  const driftBonus = Math.floor(race.stats.driftMeters / 100);
  const lavaPenalty = race.stats.lavaHits * 1;
  return {
    pos, posPts, bestLapBonus, driftBonus, lavaPenalty,
    total: Math.max(0, posPts + bestLapBonus + driftBonus - lavaPenalty),
  };
}
