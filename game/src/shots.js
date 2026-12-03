// Shot staging: deterministic scene setup for screenshots. A shot is staged by
// running the real simulation with an autopilot driving the player car, so the
// screenshots show genuine gameplay, not a posed mock-up. Same seed -> same
// scene, every time.

import { stepRace, autopilotInput, DT } from './world.js';

export const SHOTS = [
  { name: '1-start.jpg', shot: 'start' },
  { name: '2-play.jpg', shot: 'play' },
  { name: '3-lava.jpg', shot: 'lava' },
  { name: '4-over.jpg', shot: 'end' },
];

// Step the race for `seconds` of simulated time with the autopilot driving.
export function simulateSeconds(race, seconds) {
  const steps = Math.ceil(seconds / DT);
  for (let i = 0; i < steps; i++) {
    stepRace(race, autopilotInput(race, race.player), DT);
    if (race.over) break;
  }
  return race;
}

// Step until `predicate(race)` is true or `maxSeconds` elapse.
export function simulateUntil(race, predicate, maxSeconds) {
  const steps = Math.ceil(maxSeconds / DT);
  for (let i = 0; i < steps; i++) {
    stepRace(race, autopilotInput(race, race.player), DT);
    if (predicate(race) || race.over) break;
  }
  return race;
}
