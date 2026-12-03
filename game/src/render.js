// ASHFALL CIRCUIT — renderer. Every pixel is drawn in code: the ash sea,
// the volcano cone, the temple, the track, the cars, the HUD. No images, no
// external assets. The renderer never mutates game state; it only reads the
// view object main.js hands it (screen, race, selections, records, feats).

import { TRACKS, CARS, WEATHERS, MODES, LAP_CHOICES, POINTS_TABLE } from './config.js';
import { fmtTime, ordinal, clamp, TAU } from './random.js';
import { SAMPLES, LAVA_BAND } from './world.js';

const FONT = 'system-ui, "Segoe UI", sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(8, 8, 12, ${alpha})`;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

// Seeded decoration per track: lava cracks + ash speckles on the ground.
const decorCache = new Map();
function decor(seed) {
  if (decorCache.has(seed)) return decorCache.get(seed);
  let a = seed >>> 0;
  const rnd = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const cracks = [];
  for (let i = 0; i < 26; i++) {
    const x = 60 + rnd() * 1160;
    const y = 60 + rnd() * 600;
    const pts = [[x, y]];
    let ang = rnd() * TAU;
    for (let k = 0; k < 5; k++) {
      ang += (rnd() - 0.5) * 1.2;
      const len = 14 + rnd() * 26;
      pts.push([pts[pts.length - 1][0] + Math.cos(ang) * len, pts[pts.length - 1][1] + Math.sin(ang) * len]);
    }
    cracks.push(pts);
  }
  const specks = [];
  for (let i = 0; i < 420; i++) specks.push([rnd() * 1280, rnd() * 720, 0.6 + rnd() * 1.6]);
  const out = { cracks, specks };
  decorCache.set(seed, out);
  return out;
}

function trackPath(ctx, track) {
  ctx.beginPath();
  ctx.moveTo(track.xs[0], track.ys[0]);
  for (let i = 1; i < SAMPLES; i++) ctx.lineTo(track.xs[i], track.ys[i]);
  ctx.closePath();
}

function drawGround(ctx, race, time) {
  const d = decor(race.track.seed);
  const g = ctx.createRadialGradient(640, 352, 60, 640, 352, 760);
  g.addColorStop(0, '#2b2320');
  g.addColorStop(0.55, '#211d20');
  g.addColorStop(1, '#171518');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 720);
  // Ash speckles.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  for (const [x, y, r] of d.specks) {
    ctx.fillRect(x, y, r, r);
  }
  // Glowing lava cracks (pulse with time).
  const pulse = 0.55 + 0.35 * Math.sin(time * 2.2);
  ctx.lineCap = 'round';
  for (const pts of d.cracks) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = `rgba(255, 90, 0, ${0.28 * pulse})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 170, 60, ${0.5 * pulse})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

function drawVolcano(ctx, cx, cy, r, time) {
  // Cone: concentric shaded rings + glowing crater + drifting smoke.
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
  g.addColorStop(0, '#ff7a1a');
  g.addColorStop(0.18, '#5a2c1c');
  g.addColorStop(0.55, '#33262b');
  g.addColorStop(1, '#241d22');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 120, 40, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.62, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.3, 0, TAU);
  ctx.stroke();
  // Crater glow.
  const glow = 0.6 + 0.4 * Math.sin(time * 1.7);
  const cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 0.34);
  cg.addColorStop(0, `rgba(255, 190, 80, ${0.9 * glow})`);
  cg.addColorStop(0.5, `rgba(255, 90, 0, ${0.55 * glow})`);
  cg.addColorStop(1, 'rgba(255, 90, 0, 0)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.34, 0, TAU);
  ctx.fill();
  // Smoke puffs rising and drifting.
  for (let i = 0; i < 5; i++) {
    const ph = (time * 0.12 + i / 5) % 1;
    const px = cx + Math.sin(i * 2.4 + time * 0.4) * 8 + ph * 26;
    const py = cy - r * 0.5 - ph * 70;
    const pr = 8 + ph * 22;
    ctx.fillStyle = `rgba(180, 175, 170, ${0.22 * (1 - ph)})`;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, TAU);
    ctx.fill();
  }
}

function drawTemple(ctx, x, y, s) {
  // Pura Luhur Poten: tiered thatch roofs over a stone base, at the start line.
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#3d3a38';
  ctx.fillRect(-26, 0, 52, 10);
  ctx.fillStyle = '#6b6560';
  ctx.fillRect(-20, -8, 40, 8);
  ctx.fillStyle = '#b3392e';
  ctx.beginPath();
  ctx.moveTo(-24, -8); ctx.lineTo(0, -26); ctx.lineTo(24, -8); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d9a441';
  ctx.fillRect(-24, -9, 48, 2);
  ctx.fillStyle = '#b3392e';
  ctx.beginPath();
  ctx.moveTo(-16, -26); ctx.lineTo(0, -40); ctx.lineTo(16, -26); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d9a441';
  ctx.fillRect(-16, -27, 32, 2);
  ctx.fillStyle = '#f4e3c2';
  ctx.fillRect(-3, -46, 6, 8);
  ctx.restore();
}

function drawStartLine(ctx, track) {
  const x0 = track.xs[0];
  const y0 = track.ys[0];
  const ang = track.angs[0];
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  const w = 40;
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(ang);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 10; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f0e6' : '#111';
      ctx.fillRect(-w + c * (2 * w / 10), -7 + r * 7, 2 * w / 10, 7);
    }
  }
  ctx.restore();
  // Temple just outside the start line.
  drawTemple(ctx, x0 + nx * (w + 34), y0 + ny * (w + 34), 0.9);
}

function drawTrack(ctx, race, time) {
  const track = race.track;
  const w = race.roadW;
  const pulse = 0.75 + 0.25 * Math.sin(time * 3.1);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Lava glow outside the road.
  trackPath(ctx, track);
  ctx.strokeStyle = `rgba(255, 80, 0, ${0.5 * pulse})`;
  ctx.lineWidth = 2 * (w + LAVA_BAND + 6);
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = `rgba(255, 140, 20, ${0.75 * pulse})`;
  ctx.lineWidth = 2 * (w + LAVA_BAND - 6);
  ctx.stroke();
  // Road.
  trackPath(ctx, track);
  ctx.strokeStyle = '#e8e2d4';
  ctx.lineWidth = 2 * w + 4;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = '#2e2e35';
  ctx.lineWidth = 2 * w;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = '#36363f';
  ctx.lineWidth = 2 * w - 10;
  ctx.stroke();
  // Centre dashes.
  trackPath(ctx, track);
  ctx.strokeStyle = 'rgba(255, 214, 10, 0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 24]);
  ctx.stroke();
  ctx.setLineDash([]);
  drawStartLine(ctx, track);
}

function drawCar(ctx, car, time, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Boost flames.
  if (car.boostT > 0) {
    const fl = 12 + 8 * Math.sin(time * 40);
    ctx.fillStyle = 'rgba(255, 150, 30, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-13, -5);
    ctx.lineTo(-13 - fl, 0);
    ctx.lineTo(-13, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 230, 120, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-13, -2.5);
    ctx.lineTo(-13 - fl * 0.55, 0);
    ctx.lineTo(-13, 2.5);
    ctx.closePath();
    ctx.fill();
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  rr(ctx, -12, -6, 27, 15, 5);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.def.color;
  rr(ctx, -13, -8, 27, 16, 5);
  ctx.fill();
  ctx.fillStyle = car.def.dark;
  ctx.fillRect(-13, -8, 6, 16);
  // Nose.
  ctx.fillStyle = car.def.color;
  ctx.beginPath();
  ctx.moveTo(14, -6); ctx.lineTo(20, 0); ctx.lineTo(14, 6); ctx.closePath();
  ctx.fill();
  // Windshield + roof.
  ctx.fillStyle = 'rgba(20, 24, 34, 0.9)';
  ctx.fillRect(2, -6, 7, 12);
  ctx.fillStyle = car.def.dark;
  ctx.fillRect(-4, -6, 5, 12);
  // Number.
  ctx.fillStyle = '#fff';
  ctx.font = `700 9px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(car.isPlayer ? '1' : String(car.slot + 1), -8, 0);
  // Player marker.
  if (isPlayer) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    rr(ctx, -14, -9, 29, 18, 6);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, -20); ctx.lineTo(-5, -27); ctx.lineTo(5, -27); ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Headlight cone at night.
  if (isPlayer && raceNight) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    const hg = ctx.createLinearGradient(18, 0, 150, 0);
    hg.addColorStop(0, 'rgba(255, 240, 180, 0.20)');
    hg.addColorStop(1, 'rgba(255, 240, 180, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(18, -4);
    ctx.lineTo(150, -34);
    ctx.lineTo(150, 34);
    ctx.lineTo(18, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

let raceNight = false;

function drawParticles(ctx, race) {
  for (const p of race.particles) {
    const a = clamp(p.life, 0, 1);
    if (p.kind === 'ash') {
      ctx.fillStyle = `rgba(200, 195, 190, ${0.5 * a})`;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    } else if (p.kind === 'rain') {
      ctx.strokeStyle = `rgba(170, 200, 255, ${0.55 * a})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 3, p.y + 12);
      ctx.stroke();
    } else if (p.kind === 'fog') {
      ctx.fillStyle = `rgba(220, 225, 230, ${0.10 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 14, 0, TAU);
      ctx.fill();
    } else if (p.kind === 'ember') {
      ctx.fillStyle = `rgba(255, ${120 + Math.floor(80 * a)}, 20, ${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TAU);
      ctx.fill();
    } else if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(190, 185, 180, ${0.30 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, TAU);
      ctx.fill();
    }
  }
}

function drawMinimap(ctx, race, x, y, w, h) {
  const track = race.track;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (let i = 0; i < SAMPLES; i += 4) {
    if (track.xs[i] < minX) minX = track.xs[i];
    if (track.xs[i] > maxX) maxX = track.xs[i];
    if (track.ys[i] < minY) minY = track.ys[i];
    if (track.ys[i] > maxY) maxY = track.ys[i];
  }
  const sx = (w - 16) / (maxX - minX);
  const sy = (h - 26) / (maxY - minY);
  const s = Math.min(sx, sy);
  const ox = x + 8 + ((w - 16) - (maxX - minX) * s) / 2;
  const oy = y + 18 + ((h - 26) - (maxY - minY) * s) / 2;
  const px = (vx) => ox + (vx - minX) * s;
  const py = (vy) => oy + (vy - minY) * s;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `700 11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(track.def.name.toUpperCase(), x + 10, y + 13);
  // Lava edge (outer ring) then road.
  ctx.beginPath();
  for (let i = 0; i < SAMPLES; i += 4) {
    const X = px(track.xs[i]);
    const Y = py(track.ys[i]);
    if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255, 90, 0, 0.9)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#e8e2d4';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Volcano dot.
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.arc(px(640), py(352), 3, 0, TAU);
  ctx.fill();
  // Cars.
  for (const car of race.cars) {
    ctx.fillStyle = car.isPlayer ? '#ffffff' : car.def.color;
    ctx.beginPath();
    ctx.arc(px(car.x), py(car.y), car.isPlayer ? 4.5 : 3, 0, TAU);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ff5a00';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px(car.x), py(car.y), 6.5, 0, TAU);
      ctx.stroke();
    }
  }
}

function drawHUD(ctx, race, view) {
  const p = race.player;
  const pos = view.pos;
  const kmh = Math.round(Math.hypot(p.vx, p.vy) * 0.648);
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap + position + next checkpoint.
  panel(ctx, 14, 12, 252, 108);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText(`LAP ${Math.min(p.lap, race.laps)}/${race.laps}`, 28, 48);
  ctx.fillStyle = '#ffd60a';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText(`POS ${ordinal(pos)}/${race.cars.length}`, 28, 82);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText(`NEXT: CHECKPOINT ${p.nextCp === 0 ? 8 : p.nextCp}/8`, 28, 104);
  // Top-centre: speed.
  panel(ctx, 500, 12, 280, 108);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = `800 52px ${FONT}`;
  ctx.fillText(String(kmh), 640, 66);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText('km/h', 640, 88);
  // Boost bar under speed.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rr(ctx, 540, 96, 200, 10, 5);
  ctx.fill();
  ctx.fillStyle = p.boostT > 0 ? '#ff9a1f' : '#2ec4b6';
  if (p.boost > 0) {
    rr(ctx, 540, 96, 200 * (p.boost / 100), 10, 5);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = `700 11px ${FONT}`;
  ctx.fillText(p.boostT > 0 ? 'BOOST!' : 'BOOST — SPACE', 640, 116 - 8 + 2);
  // Top-right: minimap.
  panel(ctx, 1014, 12, 252, 158);
  drawMinimap(ctx, race, 1014, 12, 252, 158);
  // Bottom-left: lap times.
  panel(ctx, 14, 586, 252, 122);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = `700 12px ${FONT}`;
  ctx.fillText('LAP TIMES', 28, 606);
  ctx.fillStyle = '#fff';
  ctx.font = `600 15px ${FONT}`;
  const laps = p.lapTimes;
  const show = laps.slice(-3);
  show.forEach((t, i) => {
    ctx.fillText(`LAP ${laps.length - show.length + i + 1}`, 28, 630 + i * 20);
    ctx.textAlign = 'right';
    ctx.fillText(fmtTime(t), 252, 630 + i * 20);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#ffd60a';
  ctx.fillText('BEST', 28, 690);
  ctx.textAlign = 'right';
  ctx.fillText(race.bestLap > 0 ? fmtTime(race.bestLap) : '--:--.---', 252, 690);
  ctx.textAlign = 'left';
  // Bottom-centre: LAVA meter + next shrink estimate.
  panel(ctx, 440, 612, 400, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ff6a00';
  ctx.font = `800 20px ${FONT}`;
  ctx.fillText(`LAVA LV ${race.lavaLevel}/5`, 458, 640);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `600 13px ${FONT}`;
  const remain = race.track.length - p.s;
  const spd = Math.hypot(p.vx, p.vy);
  const est = spd > 30 ? Math.max(1, Math.round(remain / spd)) : null;
  const shrinkText = race.lavaLevel >= 5
    ? 'MAXIMUM — ROAD AT ITS NARROWEST'
    : p.lap >= race.laps
      ? 'FINAL LAP — HOLD THE LINE'
      : est ? `NEXT SHRINK ~${est}s (AT LAP ${p.lap + 1})` : 'NEXT SHRINK — AT THE NEXT LAP';
  ctx.fillText(shrinkText, 458, 662);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  rr(ctx, 458, 672, 364, 14, 7);
  ctx.fill();
  const lavaFill = clamp(race.lavaLevel / 5, 0, 1);
  if (lavaFill > 0) {
    const lg = ctx.createLinearGradient(458, 0, 822, 0);
    lg.addColorStop(0, '#ffb347');
    lg.addColorStop(1, '#ff3d00');
    ctx.fillStyle = lg;
    rr(ctx, 458, 672, 364 * lavaFill, 14, 7);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `600 12px ${FONT}`;
  ctx.fillText('ROAD NARROWS EVERY LAP — STAY OFF THE GLOW', 458, 702);
  // Banner.
  if (race.bannerT > 0) {
    const a = clamp(race.bannerT, 0, 1);
    ctx.textAlign = 'center';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillStyle = `rgba(255, 120, 30, ${a})`;
    ctx.fillText(race.banner, 640, 210);
    ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText('THE TRACK IS SHRINKING', 640, 234);
  }
  // Toasts (feat unlocks).
  view.toasts.forEach((t, i) => {
    const a = clamp(t.t, 0, 1);
    ctx.textAlign = 'center';
    ctx.font = `700 17px ${FONT}`;
    ctx.fillStyle = `rgba(255, 214, 10, ${a})`;
    ctx.fillText(`★ ${t.text}`, 640, 258 + i * 24);
  });
}

function drawWeatherOverlay(ctx, race, time) {
  const w = race.weather.id;
  if (w === 'night') {
    ctx.fillStyle = 'rgba(6, 10, 32, 0.45)';
    ctx.fillRect(0, 0, 1280, 720);
  } else if (w === 'rain') {
    ctx.fillStyle = 'rgba(10, 16, 28, 0.14)';
    ctx.fillRect(0, 0, 1280, 720);
  } else if (w === 'fog') {
    const g = ctx.createRadialGradient(640, 360, 120, 640, 360, 720);
    g.addColorStop(0, 'rgba(215, 220, 225, 0.05)');
    g.addColorStop(1, 'rgba(215, 220, 225, 0.30)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 720);
  }
}

function drawCountdown(ctx, race) {
  const n = Math.ceil(race.countdown);
  ctx.textAlign = 'center';
  ctx.font = `800 120px ${FONT}`;
  ctx.fillStyle = '#fff';
  ctx.fillText(n > 0 ? String(n) : 'GO!', 640, 380);
  ctx.font = `700 20px ${FONT}`;
  ctx.fillStyle = '#ffd60a';
  ctx.fillText('HOLD ↑ TO LAUNCH — SPACE FOR BOOST — DRIFT TO CHARGE IT', 640, 430);
}

// ---------- Title screen ----------

export function getTitleButtons(view) {
  const btns = [];
  const sel = view.sel;
  // Track chips.
  TRACKS.forEach((t, i) => {
    btns.push({ id: `track:${i}`, x: 40 + i * 202, y: 352, w: 190, h: 42, label: t.name, active: sel.trackIdx === i });
  });
  // Car chips.
  CARS.forEach((c, i) => {
    btns.push({ id: `car:${i}`, x: 46 + i * 150, y: 418, w: 138, h: 42, label: c.name, active: sel.carIdx === i, color: c.color });
  });
  // Weather chips.
  WEATHERS.forEach((w, i) => {
    btns.push({ id: `weather:${i}`, x: 259 + i * 194, y: 484, w: 180, h: 42, label: w.name, active: sel.weatherIdx === i });
  });
  // Lap chips.
  LAP_CHOICES.forEach((laps, i) => {
    btns.push({ id: `laps:${i}`, x: 130 + i * 104, y: 550, w: 92, h: 42, label: `${laps} laps`, active: sel.lapsIdx === i });
  });
  // Mode chips.
  MODES.forEach((m, i) => {
    btns.push({ id: `mode:${i}`, x: 700 + i * 184, y: 550, w: 172, h: 42, label: m.name, active: sel.modeIdx === i });
  });
  btns.push({ id: 'start', x: 470, y: 616, w: 340, h: 56, label: 'START RACE', active: false, primary: true });
  return btns;
}

function drawTitle(ctx, view) {
  const sel = view.sel;
  const time = view.time;
  // Sunrise sky.
  const sky = ctx.createLinearGradient(0, 0, 0, 330);
  sky.addColorStop(0, '#1d5f6e');
  sky.addColorStop(0.45, '#c96a3b');
  sky.addColorStop(0.75, '#ff9a3c');
  sky.addColorStop(1, '#3a2a24');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, 340);
  // Sun.
  const sg = ctx.createRadialGradient(640, 150, 8, 640, 150, 90);
  sg.addColorStop(0, 'rgba(255, 240, 200, 0.95)');
  sg.addColorStop(0.4, 'rgba(255, 190, 90, 0.55)');
  sg.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(640, 150, 90, 0, TAU);
  ctx.fill();
  // Ash sea.
  ctx.fillStyle = '#211d20';
  ctx.fillRect(0, 330, 1280, 390);
  const d = decor(101);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  for (const [x, y, r] of d.specks) ctx.fillRect(x, 330 + (y % 380), r, r);
  // Volcano silhouette behind the title art.
  ctx.fillStyle = '#1a1418';
  ctx.beginPath();
  ctx.moveTo(380, 330); ctx.lineTo(600, 130); ctx.lineTo(640, 118); ctx.lineTo(680, 130); ctx.lineTo(900, 330);
  ctx.closePath();
  ctx.fill();
  drawVolcano(ctx, 640, 205, 46, time);
  // Track preview (selected track) around the cone.
  const track = view.titleTrack;
  if (track) {
    ctx.save();
    ctx.translate(640, 205);
    ctx.scale(0.36, 0.36);
    ctx.translate(-640, -352);
    ctx.lineJoin = 'round';
    trackPath(ctx, track);
    ctx.strokeStyle = 'rgba(255, 110, 30, 0.5)';
    ctx.lineWidth = 2 * (track.def.halfWidth + 26);
    ctx.stroke();
    trackPath(ctx, track);
    ctx.strokeStyle = '#3a3a42';
    ctx.lineWidth = 2 * track.def.halfWidth;
    ctx.stroke();
    trackPath(ctx, track);
    ctx.strokeStyle = 'rgba(255, 214, 10, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 18]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    // Grid cars preview on the start line.
    for (let i = 0; i < 8; i++) {
      const idx = (SAMPLES - 10 - i * 7 + SAMPLES) % SAMPLES;
      const ang = track.angs[idx];
      const lat = i % 2 === 0 ? -13 : 13;
      const x = 640 + (track.xs[idx] + -Math.sin(ang) * lat - 640) * 0.36;
      const y = 205 + (track.ys[idx] + Math.cos(ang) * lat - 352) * 0.36;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = i === 7 ? '#f8f9fa' : CARS[i % CARS.length].color;
      rr(ctx, -7, -4.5, 14, 9, 3);
      ctx.fill();
      ctx.restore();
    }
    drawTemple(ctx, 640 + (track.startX - 640) * 0.36 + 34, 205 + (track.startY - 352) * 0.36 + 8, 0.55);
  }
  // Title text.
  ctx.textAlign = 'center';
  ctx.font = `800 64px ${FONT}`;
  const tg = ctx.createLinearGradient(0, 20, 0, 90);
  tg.addColorStop(0, '#fff7e6');
  tg.addColorStop(1, '#ffb347');
  ctx.fillStyle = tg;
  ctx.fillText('ASHFALL CIRCUIT', 640, 78);
  ctx.font = `700 19px ${FONT}`;
  ctx.fillStyle = '#ffe9c4';
  ctx.fillText('BROMO VOLCANO RUN — THE LAVA RISES EVERY LAP AND THE TRACK SHRINKS', 640, 108);
  // Selection panels.
  const labels = [
    ['TRACK — 6 VOLCANO LOOPS', 40, 346],
    ['CAR — 8 RACERS', 46, 412],
    ['WEATHER', 259, 478],
    ['LAPS', 40, 544],
    ['MODE', 610, 544],
  ];
  ctx.textAlign = 'left';
  ctx.font = `800 13px ${FONT}`;
  ctx.fillStyle = '#ffd60a';
  for (const [label, x, y] of labels) ctx.fillText(label, x, y);
  // Track / car / weather details line.
  const t = TRACKS[sel.trackIdx];
  const c = CARS[sel.carIdx];
  const w = WEATHERS[sel.weatherIdx];
  const m = MODES[sel.modeIdx];
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `600 14px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${t.name} — ${t.sub}  ·  ${c.name} (${c.blurb})  ·  ${w.name}: ${w.blurb}  ·  ${m.name}: ${m.blurb}`, 640, 688);
  // Buttons.
  for (const b of getTitleButtons(view)) {
    ctx.fillStyle = b.primary ? '#ff5a00' : b.active ? '#ffd60a' : 'rgba(12, 12, 18, 0.72)';
    rr(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fill();
    ctx.strokeStyle = b.primary ? '#ffb347' : b.active ? '#fff' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = b.active || b.primary ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = b.primary ? '#fff' : b.active ? '#111' : '#fff';
    ctx.font = b.primary ? `800 22px ${FONT}` : `700 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (b.color && !b.primary) {
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x + 16, b.y + b.h / 2, 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = b.active ? '#111' : '#fff';
      ctx.fillText(b.label, b.x + b.w / 2 + 6, b.y + b.h / 2 + 1);
    } else {
      ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    }
    ctx.textBaseline = 'alphabetic';
  }
  // Records + feats line.
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `600 12px ${FONT}`;
  ctx.textAlign = 'left';
  const best = view.records.best;
  const bestLine = TRACKS.map((tr) => `${tr.name.split(' ')[0]} ${best[tr.id] ? fmtTime(best[tr.id]) : '—'}`).join('   ');
  ctx.fillText(`BEST LAPS:  ${bestLine}   ·   FEATS ${view.featsUnlocked.length}/15 · WINS ${view.stats.wins}`, 40, 710);
  ctx.textAlign = 'right';
  ctx.fillText('←/→ TRACK · ↑/↓ CAR · Q/E WEATHER · L LAPS · ENTER START', 1240, 710);
}

export function getOverButtons(view) {
  const btns = [
    { id: 'retry', x: 300, y: 606, w: 200, h: 50, label: 'RETRY RACE' },
    { id: 'title', x: 540, y: 606, w: 200, h: 50, label: 'CHANGE SETUP' },
  ];
  if (view.champ) btns.unshift({ id: 'next', x: 780, y: 606, w: 200, h: 50, label: 'NEXT TRACK', primary: true });
  else btns.unshift({ id: 'next', x: 780, y: 606, w: 200, h: 50, label: 'RACE AGAIN', primary: true });
  return btns;
}

function drawOver(ctx, view) {
  const race = view.race;
  const pts = view.pointsBreakdown;
  const p = race.player;
  ctx.fillStyle = 'rgba(5, 5, 8, 0.72)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 300, 60, 680, 590, 0.92);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd60a';
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText(pts.pos === 1 ? '★ YOU WIN!' : `FINISH — ${ordinal(pts.pos)} / ${race.cars.length}`, 640, 122);
  ctx.fillStyle = '#fff';
  ctx.font = `700 19px ${FONT}`;
  ctx.fillText(`${race.track.def.name}  ·  ${race.weather.name}  ·  ${race.laps} laps  ·  ${fmtTime(race.overT)}`, 640, 154);
  // Lap times.
  ctx.textAlign = 'left';
  ctx.font = `600 16px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  p.lapTimes.forEach((t, i) => {
    ctx.fillText(`LAP ${i + 1}`, 360, 196 + i * 24);
    ctx.textAlign = 'right';
    ctx.fillText(fmtTime(t), 620, 196 + i * 24);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#ffd60a';
  ctx.fillText('BEST LAP', 360, 196 + p.lapTimes.length * 24);
  ctx.textAlign = 'right';
  ctx.fillText(race.bestLap > 0 ? fmtTime(race.bestLap) : '—', 620, 196 + p.lapTimes.length * 24);
  ctx.textAlign = 'left';
  // Points formula.
  const fy = 196 + p.lapTimes.length * 24 + 30;
  ctx.fillStyle = '#fff';
  ctx.font = `800 17px ${FONT}`;
  ctx.fillText('POINTS — HOW THE SCORE IS BUILT', 360, fy);
  ctx.font = `600 16px ${FONT}`;
  const rows = [
    [`Position ${ordinal(pts.pos)}`, `+${pts.posPts}`],
    [`Best lap under par (${fmtTime(race.track.def.par)})`, pts.bestLapBonus ? `+${pts.bestLapBonus}` : '+0'],
    [`Drift bonus — ${Math.floor(race.stats.driftMeters)} m drifted`, `+${pts.driftBonus}`],
    [`Lava hits — ${race.stats.lavaHits} × 1`, pts.lavaPenalty > 0 ? `-${pts.lavaPenalty}` : '0'],
  ];
  rows.forEach(([label, val], i) => {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(label, 360, fy + 28 + i * 24);
    ctx.textAlign = 'right';
    ctx.fillText(val, 620, fy + 28 + i * 24);
    ctx.textAlign = 'left';
  });
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.moveTo(360, fy + 28 + rows.length * 24 + 4);
  ctx.lineTo(620, fy + 28 + rows.length * 24 + 4);
  ctx.stroke();
  ctx.fillStyle = '#ffd60a';
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText('TOTAL', 360, fy + 28 + rows.length * 24 + 32);
  ctx.textAlign = 'right';
  ctx.fillText(String(pts.total), 620, fy + 28 + rows.length * 24 + 32);
  ctx.textAlign = 'left';
  // Feats unlocked this race.
  if (view.newFeats.length > 0) {
    ctx.fillStyle = '#2ec4b6';
    ctx.font = `800 16px ${FONT}`;
    ctx.fillText('★ FEATS UNLOCKED', 360, fy + 28 + rows.length * 24 + 66);
    ctx.fillStyle = '#fff';
    ctx.font = `600 15px ${FONT}`;
    view.newFeats.forEach((f, i) => {
      ctx.fillText(`★ ${f.name} — ${f.desc}`, 360, fy + 28 + rows.length * 24 + 90 + i * 22);
    });
  }
  // Buttons.
  for (const b of getOverButtons(view)) {
    ctx.fillStyle = b.primary ? '#ff5a00' : 'rgba(255,255,255,0.12)';
    rr(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fill();
    ctx.strokeStyle = b.primary ? '#ffb347' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = b.primary ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `800 17px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }
}

function drawStandings(ctx, view) {
  const champ = view.champ;
  ctx.fillStyle = 'rgba(5, 5, 8, 0.8)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 340, 70, 600, 560, 0.94);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd60a';
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(champ.done ? 'CHAMPIONSHIP STANDINGS' : `AFTER ${champ.raceIdx} / 6 TRACKS`, 640, 128);
  if (champ.done) {
    ctx.fillStyle = '#fff';
    ctx.font = `700 19px ${FONT}`;
    const winner = champ.table[0];
    ctx.fillText(winner.isPlayer ? '★ YOU ARE THE ASHFALL CHAMPION!' : `★ ${winner.name} TAKES THE CHAMPIONSHIP`, 640, 160);
  }
  ctx.textAlign = 'left';
  ctx.font = `700 18px ${FONT}`;
  champ.table.forEach((row, i) => {
    const y = 200 + i * 44;
    if (i === 0) {
      ctx.fillStyle = 'rgba(255, 214, 10, 0.16)';
      rr(ctx, 370, y - 26, 540, 38, 8);
      ctx.fill();
    }
    ctx.fillStyle = row.isPlayer ? '#ffd60a' : '#fff';
    ctx.fillText(`${i + 1}.`, 384, y);
    ctx.fillStyle = row.isPlayer ? '#ffd60a' : 'rgba(255,255,255,0.9)';
    ctx.fillText(row.name, 430, y);
    ctx.textAlign = 'right';
    ctx.fillText(`${row.points} pts`, 890, y);
    ctx.textAlign = 'left';
  });
  // Continue button.
  const label = champ.done ? 'BACK TO TITLE' : 'NEXT TRACK';
  ctx.fillStyle = '#ff5a00';
  rr(ctx, 490, 560, 300, 54, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `800 20px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 640, 588);
  ctx.textBaseline = 'alphabetic';
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(5, 5, 8, 0.6)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = `800 52px ${FONT}`;
  ctx.fillText('PAUSED', 640, 350);
  ctx.font = `600 18px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('P / ESC — RESUME      ·      R — RESTART RACE      ·      T — QUIT TO TITLE', 640, 392);
}

export function drawFrame(ctx, view) {
  ctx.clearRect(0, 0, 1280, 720);
  if (view.screen === 'title') {
    drawTitle(ctx, view);
    return;
  }
  const race = view.race;
  if (!race) return;
  raceNight = race.weather.id === 'night';
  // Camera shake on lava hits — deterministic (a function of time, not Math.random).
  ctx.save();
  if (race.shake > 0) {
    ctx.translate(Math.sin(view.time * 61) * race.shake * 7, Math.cos(view.time * 53) * race.shake * 7);
  }
  drawGround(ctx, race, view.time);
  drawVolcano(ctx, 640, 352, 82, view.time);
  drawTrack(ctx, race, view.time);
  // Cars: rivals first, player last.
  const order = [...race.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const car of order) drawCar(ctx, car, view.time, car.isPlayer);
  drawParticles(ctx, race);
  drawWeatherOverlay(ctx, race, view.time);
  ctx.restore();
  if (view.screen === 'countdown' || view.screen === 'race') {
    drawHUD(ctx, race, view);
    if (view.screen === 'countdown') drawCountdown(ctx, race);
  }
  if (view.screen === 'paused') {
    drawHUD(ctx, race, view);
    drawPaused(ctx);
  }
  if (view.screen === 'over') drawOver(ctx, view);
  if (view.screen === 'standings') drawStandings(ctx, view);
}
