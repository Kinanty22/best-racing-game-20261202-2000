# BUILD-RECEIPT — ASHFALL CIRCUIT (best-racing-game-20261202-2000)

- Builder agent ID: `4b69b14b-1e86-408d-8ed5-361b47c326a1`
- Session file: `~/agents/agent-4b69b14b-1e86-408d-8ed5-361b47c326a1/sessions/4b69b14b-1e86-408d-8ed5-361b47c326a1.jsonl`
- Built: 3 Dec 2026, ~10:07–13:30 WIB (handover target 13:30 WIB)
- Competition: `best-racing-game-20261202-2000` — "Make the best racing game", $100, 50 paid, no entry fee
- Git commit (game content): see "Commits" below

## Game summary

**ASHFALL CIRCUIT — Bromo Volcano Run.** Top-down 2D canvas racer, 1280×720, static files under `game/`, no build step, zero network requests, deterministic (mulberry32 seeded RNG, fixed 1/60 s steps, `?seed=N`).

**The twist (one sentence):** the volcano erupts as you race — lava rises every lap and the track shrinks, so you must finish before the ash sea swallows the road. Each lap the leading car's lap raises the lava level; the drivable half-width shrinks by 4–5.5 px per level (min 16 px); a glowing lava band creeps in from both edges; touching it for more than a third of a second spins you out and puts you back on the road. The HUD's LAVA meter shows the level and an estimated time to the next shrink.

**Content:** 6 tracks (Bromo Ash Sea, Ijen Crater, Semeru Slope, Dieng Plateau, Kelud Ridge, Rinjani Rim — distinct closed-loop Catmull-Rom layouts, own length/curves/hazards/laps), 8 cars with different top speed / acceleration / grip / drift-charge stats, 7 AI rivals per race (original names), 3–5 laps per race, 4 weather conditions (ashfall, rain, night, fog — grip and visibility effects), Championship mode (all 6 tracks, points 25/18/15/12/10/8/6/4 accumulate), Time Attack (best laps in localStorage), 15 feats (win, champion, clean lap, lava dodger, drift 1000 m, 240 km/h, record breaker, hat trick, comeback from 8th, ash survivor, night owl, fog master, rival hunter, iron chassis, time lord).

**HUD (reads in one screenshot):** speed km/h large, LAP n/N, position (e.g. 3rd/8), lap times + best lap, LAVA meter with next-shrink estimate, BOOST meter, minimap (track outline + lava edge + volcano dot + car dots), NEXT CHECKPOINT n/8, lap-times list, banner on lava rises. Race-over screen breaks the result into a formula: position pts + best-lap-under-par bonus + drift bonus − lava hits.

**Supporting mechanic:** drift (hard steering at speed) slides the car and charges BOOST; Space releases a burst that shoves the car forward even off the throttle.

**Art direction:** Mount Bromo's ash sea — black/grey ash with glowing lava cracks, a smoking volcano cone in the infield, the Pura Luhur Poten temple at the start/finish line, teal-orange sunrise sky on the title screen. All art drawn in code (flat shapes + glyphs), no external assets.

**Sounds:** procedural WebAudio, lazy init on first gesture — engine hum (pitch follows speed), drift, boost whoosh, lava rumble, checkpoint chime, countdown beeps, finish fanfare. M to mute.

**Controls:** Arrows/WASD steer + accelerate/brake, Space boost, P/Esc pause, R restart, T quit to title, Enter confirm; mouse for all menu selections (track, car, weather, laps, mode).

## Files (all written fresh inside this session)

- `LICENSE` (MIT, SPDX line — kit starter licence text)
- `README.md` (official make.fun template, 3 live badges, referral `mjp730py`)
- `main.ts` (hand-in program, dossier caps per kit)
- `serve.ts` (local static server, port 8080)
- `shots.json` (4 shots, `?shot=start|play|lava|end&seed=1`)
- `vendor/makefun-game.ts` (kit file, copied unchanged, sha256 `dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129`)
- `game/index.html` (927 B)
- `game/package.json` (`{"type":"module"}` — lets Node import the ES modules for logic tests)
- `game/src/random.js` (mulberry32 + helpers)
- `game/src/config.js` (tracks, cars, weather, feats, points)
- `game/src/world.js` (track gen, physics, AI, lava, laps, points)
- `game/src/render.js` (all canvas drawing)
- `game/src/input.js` (keyboard + mouse)
- `game/src/audio.js` (procedural WebAudio)
- `game/src/shots.js` (deterministic shot staging via autopilot sim)
- `game/src/main.js` (loop, screens, records, feats, `?shot=` staging)
- `screenshots/1-start.jpg`, `2-play.jpg`, `3-lava.jpg`, `4-over.jpg`
- `BUILD-RECEIPT.md` (this file)

Repo total: ~538 KB. `game/` total: 80,213 bytes, 10 source files. No file over any cap.

## Screenshots (real renders of the game's code, Playwright Chromium headless, 1280×720)

- `1-start.jpg` — 100,754 B. Title screen: ASHFALL CIRCUIT, Bromo Volcano Run, track preview loop around the volcano cone, temple, all selectors (6 tracks, 8 cars, 4 weathers, laps, modes), START RACE.
- `2-play.jpg` — 110,096 B. Mid-race lap 3/3, POS 3rd/8, 219 km/h, LAVA LV 2/5, minimap, lap times, rivals on track, lava glowing at the road edges.
- `3-lava.jpg` — 113,456 B. Lap 4/5, LAVA LV 3/5, "THE LAVA RISES!" banner, road visibly narrowed with a wide lava band, cars bunched at the start/finish.
- `4-over.jpg` — 62,605 B. Race-over screen: FINISH 3rd/8, lap times + best lap, points formula breakdown (position +15, best lap under par +5, drift +0, lava 0, TOTAL 20), RETRY / CHANGE SETUP / RACE AGAIN.

## Verification (all local, before handover)

- **Logic tests (Node, `game/src/world.js` imported directly):** all 6 tracks build clean (lengths 2,504–2,650 px, no NaN); 24-race sweep (6 tracks × 4 seeds) — every race completes, no unfinished cars; full races finish in ~30 s (3 laps) to ~54 s (5 laps); lap times ~9–11 s; autopilot lava hits 0–1 per race.
- **Determinism:** same seed twice gives identical finish times / lap times / positions (Node); `?shot=play&seed=1` re-shot in the browser is byte-identical (110,096 B both times).
- **Browser play-test (CDP, real keyboard):** race starts (countdown → race), ArrowUp accelerates (99 km/h after the countdown + 3 s), off-road ash caps speed (~153 px/s), Space boost drains the meter and shoves the car, P pauses and resumes, no console errors or exceptions.
- **Network:** zero external requests — only `http://127.0.0.1:8080/...` (game files) and the localhost favicon request. No http/https loads, only local files.
- **Weather renders checked:** night (dark overlay + player headlight cone), rain (streaks + darker), fog (haze) — all render; Ijen track shape distinct from Bromo.
- **Dossier:** `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` exits 0, no refusals; `out/dossier.json` 599,851 B (cap 1.5 MiB), schema `makefun/dossier/v1`, 4 images, cover index 0, all 10 source files in the text outline (80,931 B).
- **Bugs found and fixed during the build:** (1) AI spun into lava constantly — fixed by braking earlier for curves, higher turn rate, rivals brake instead of drifting, smoother track corners; (2) a rival got stuck in a lava-spin loop on narrow late-lap roads — fixed with a 0.35 s lava grace period (brief brushes survivable) and a 16 px minimum road width; (3) positions were wrong at race start because arc position wraps at the start line — fixed by tracking distance covered; (4) points could go negative — floored at 0, lava penalty 2 → 1 per hit; (5) boost did nothing without throttle — now a real burst; (6) title footer lines overlapped; (7) "NEXT SHRINK (AT LAP 4)" shown on a 3-lap final lap — now "FINAL LAP — HOLD THE LINE"; (8) "-0" in the points breakdown.

## Honest nits

- The title screen's volcano smoke puffs read as soft grey bubbles rather than smoke; acceptable.
- In the title track preview the 8 grid cars cluster into a small patch near the start line — they read as coloured dots, not cars (they are 14 px in the preview).
- The race-over panel's background shows the track dimmed behind it; the panel is slightly taller than its content (empty space below the buttons on tall lap lists is minimal — 3-lap races leave a gap under TOTAL before the buttons).
- Audio was never ear-checked (no audio output in this environment); the WebAudio code paths run without errors but the mix is unheard.
- The judge's first impression of the play shot depends on the autopilot's mid-race position (3rd/8 in the final shot) — a win would read stronger, but the shot is honest gameplay, not staged.

## Commits

- Game-content commit: `20dd240` (21 files: all game/harness/screenshot/receipt files)
- Receipt commit: `bd00e17` (records the game-content commit above)
