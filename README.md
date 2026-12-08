# Decodify: The Frozen Signal

**Decodify** is our entry for the **Decode December: Online Preliminary Hackathon**. We turned the 2-level starter into a winter puzzle-platformer. It has its own core mechanic (**Bit Flip**, a phase shift), seven zones in three worlds that ramp from gentle to brutal, a **boss fight with a second phase**, a **chase-sequence finale**, **terminals that open firewall gates**, **Pulse Orbs** for mid-air jumps, a **ghost replay of your best run**, **S-D ranks**, a **codebook meta-puzzle**, **13 achievements**, a calm **Frosted Glass Winter UI** (ice-glass panels, a crystal Signal Map, a pixel display font, steady HUD), accessibility options, synth audio, and an optional AI Oracle (with an **H hint** key) that keeps working when the model is offline.

> Winter froze the signal into bits. Byte, a courier in a teal parka, has to flip the world between **0** and **1**, find the hidden **cipher shards**, climb the Signal Tower, decode **the Kernel**, and then outrun the collapsing core.

![Title screen](docs/images/shot-title.png)

|                Bit Flip (2-1)                |       Firewall gate + terminal (2-2)       |
| :------------------------------------------: | :----------------------------------------: |
|  ![Bit Flip](docs/images/shot-bitflip.png)   | ![Firewall](docs/images/shot-firewall.png) |
|            **Signal Tower (2-3)**            |         **Boss: the Kernel (2-4)**         |
| ![Signal Tower](docs/images/shot-tower.png)  | ![Kernel boss](docs/images/shot-boss.png)  |
| **Core Escape (3-1): outrun the corruption** |         **Circuit-board zone map**         |
| ![Core Escape](docs/images/shot-escape.png)  |  ![Zone map](docs/images/shot-zones.png)   |
|       **Echo ghost of your best run**        |             **Cipher decoded**             |
|      ![Echo](docs/images/shot-echo.png)      |   ![Result](docs/images/shot-result.png)   |

## Quick start

Requires **Node 22.12+**.

```bash
npm install
npm run dev
```

Open the printed URL, press **Enter** twice and play. On Windows PowerShell use `npm.cmd install`, `npm.cmd run dev` and `npm.cmd run check` if scripts are blocked.

**Judges:** on the zone map, press **`U`** to unlock every level, **`G`** for a generated Glitch Room, **`C`** for the codebook, **`T`** for trophies, and **`O`** for settings and assist. On the title screen, typing the passphrase `SIGNALS` unlocks the Golden Byte skin straight away.

## Controls

| Action                             | Keys                                                            |
| :--------------------------------- | :-------------------------------------------------------------- |
| Move                               | `A` / `D` or `←` / `→`                                          |
| Jump (hold for higher)             | `Space`, `W`, `Z` or `↑`                                        |
| **Bit Flip / phase shift** _(new)_ | **`E`**, **`X`**, **`K`** or **`Shift`**                        |
| **Hint** _(new)_                   | **`H`** (stage-aware; AI-refined when online)                   |
| Pause / resume                     | `Esc` or `P` (then `Q` quits, `R` restarts, `O` opens settings) |
| Restart level                      | `R`                                                             |
| **Mute / unmute** _(new)_          | **`M`** (remembered)                                            |
| **Settings & assist** _(new)_      | **`O`** on the title, zone and pause screens                    |
| **Codebook** _(new)_               | **`C`** on the zone map                                         |
| **Trophies** _(new)_               | **`T`** on the zone map                                         |
| **Glitch Room** _(new)_            | **`G`** on the zone screen                                      |
| Unlock all levels (zone screen)    | `U`                                                             |
| Quick play                         | `1`-`9` on the zone screen                                      |
| Tuning panel                       | `~` (backtick)                                                  |
| Erase saved progress               | `R` twice on the title screen                                   |

Touch devices get on-screen buttons, including a `0|1` flip button.

## What makes it different

### 1. Bit Flip: one key changes the whole level

There are two new tile kinds, `bit0` (`0`) and `bit1` (`1`). Only blocks matching the world bit are solid; the rest are dashed ghosts. `X` flips the bit, so a 0-wall opens at the same moment a 1-bridge appears.

- A flip is **refused** (with a buzz) if you are standing inside a block that would turn solid. You can never trap or kill yourself.
- An enemy inside a ghost block when it turns solid is **crushed** (+150). Only enemies on screen count.
- **Phase enemies** (`"bit": 0 | 1`) are only real in their own bit. In the other bit they are harmless ghosts you can walk through.
- **The music flips too.** Bit 1 plays the loop a fifth higher on a softer wave.

### 2. Terminals, firewall gates and Pulse Orbs

- **Terminals and firewalls.** A red **firewall** gate blocks the path until you touch the **terminal** with the same link letter (`ACCESS GRANTED`). The 2-2 exit and the 2-3 summit are both behind one. Hacked terminals are part of the checkpoint snapshot, so the exit stays reachable after a death or restart.
- **Pulse Orbs.** Touch one in mid-air to bank one extra jump (a ring shows the charge; it is lost when you land). Orbs recharge, so you can chain them. In 2-2, two orbs and a laser make an optional speedrun route over the long pit. Glitch Rooms use orbs for gaps too wide to jump.

### 3. A difficulty ramp that ends hard

Every zone has a difficulty rating (★1-5) on the map, and they rise in order: 1, 1, 2, 3, 4, 4, 5.

- **2-3 Signal Tower** got spikes on its ledges, an extra laser and a phase walker beside the checkpoint.
- **2-4 Kernel Core** has a 4-HP boss with a second phase (below).
- **3-1 Core Escape** is the finale, a chase sequence. A wall of corruption sweeps the level from the left. You have to keep moving through a bit gate, lasers, an orb gap, **Terminal A → firewall**, phase walkers, mid-air stepping stones, a two-orb chain over a long pit, a spring to **Terminal B → firewall**, and a last gauntlet of alternating bits under a laser. The HUD shows how close the corruption is. After a death the wall restarts 12 tiles behind your checkpoint, so it stays hard but fair.

### 4. Boss fight: the Kernel (zone 2-4)

The Kernel hovers over you, telegraphs with a pink slam column, and slams down. The slam sends two shockwaves along the floor that you have to jump. Its **shield is made of one bit**: flip the world to the _other_ bit to break the shield, then stomp the Kernel while it is stunned. The shield swaps bit after every slam, so you have to flip again each round. It has **four hits** and a health bar, and it speeds up as it weakens. At half health it enters **phase 2 (ENRAGED)**: every slam sends a second pair of shockwaves, and the shield swaps bit once more mid-hover, so you have to read it right before the slam. It also calls phase minions that are real exactly while you are fighting it. When it falls, the sealed exit opens.

### 5. Echo: race your own best run

Every clear is recorded (position and animation frame every 50 ms). Your fastest run becomes a translucent teal **Echo** that replays next to you on the next attempt, in sync with the level timer. The HUD shows the Echo's time, and the result screen shows `NEW BEST -1.3s` or how far behind it you finished.

### 6. Ranks, the codebook (SIGNALS) and trophies

Every clear gets a **rank** from S to D. Three categories score 0-2 points each, giving 0-6 in total: time against the zone's par (≤ par / ≤ 1.5 × par), deaths (0 / 1-2), and shards (all / at least half). 6 is S, 5 is A, 3-4 is B, 1-2 is C and 0 is D. The tests cover these thresholds, and your best rank shows on the zone card.

Each zone hides 4 **cipher shards**. The HUD fills the word in (`CIPHER  G _ T _`) and the result screen flips the letters over. The seven words are **S**NOW, **I**CED, **G**ATE, **N**ODE, **A**URA, **L**INK and **S**AVE. Their first letters spell the passphrase **SIGNALS**. The codebook (`C`) tracks your progress. Decoding every word, or typing the passphrase on the title screen, unlocks the **Golden Byte** skin, a gold hero with a sparkle trail.

There are **13 achievements** (`T`): Bit Flipper, Crusher, Chain Reaction, Decoder, Hacker, Air Walker, Untouchable, Speed Decoder, Ghost Buster, Kernel Panic, Escape Artist, Glitch Tourist and SIGNALS. They pop up as toasts that survive scene changes.

### 7. The Frosted Glass Winter UI (v1.4)

Testers said the earlier "decoder terminal" look shook and flickered too much, so v1.4 replaced it with a calmer style that is still unlike the starter.

- **Ice-glass panels.** Every panel, button and HUD chip is a rounded, semi-transparent ice pane with a soft top sheen and a thin bit-coloured accent (`src/ui/frost.ts`). Nothing pulses, blinks or rotates.
- **Signal Map.** Zones are hexagonal ice crystals on a snaking line. Cleared zones fill with their world colour, the selected one gets a steady gold ring, and Byte walks between them. A glass side panel shows story, ★ difficulty, par, best time, best rank, shards with the decoded word, and the Echo time.
- **Title scene.** Aurora sky, falling snow, the frozen Signal Tower with one slow red beacon, a one-time typewriter story, and the **Pixelify Sans** pixel display font for headings.
- **Steady HUD.** Three glass pills (coins/score/deaths, zone + cipher, timer/lives) and a `BIT 0/1` chip in the current bit colour. Labels never move.
- **Soft transitions.** A short fade through deep winter blue between scenes, and a gentle frost vignette you can turn off. Reduced motion skips the fade.
- **No jitter.** Arcade physics now runs on the display's frame time (`fixedStep: false`), so sprites no longer shake on 120/144 Hz screens. Camera shake is halved, and the full-screen flash on every Bit Flip was replaced by a small ring around Byte.

### 8. Accessibility and assist (`O`)

- Game speed 100% / 85% / 70%
- Infinite lives
- Reduce motion (no shake, no flashes)
- Echo on/off
- Music on/off
- Frost vignette on/off
- Golden Byte on/off

All settings are remembered.

### 9. Game feel

- **Air combos.** Chain stomps or crushes without landing: x2, x3…
- **Hitstop** on hits, **landing dust**, floating score text, and colour flashes on every flip.
- **Synth audio, no files.** Web Audio sound effects (flips, terminals, firewalls, orbs, pickups, the boss…) and a chiptune loop that speeds up for the boss.
- **Clear refusals.** A refused flip buzzes, flashes the hero red and shows `BLOCKED: step out first`.

## Levels (R3)

| Zone | Name             | Theme  | Word | What it is                                                                                         |
| :--- | :--------------- | :----- | :--- | :------------------------------------------------------------------------------------------------- |
| 1-1  | First Snow       | frost  | SNOW | Starter layout, reworked: snow tiles, a story NPC, cipher shards                                   |
| 1-2  | Night Toolkit    | aurora | ICED | Starter layout, reworked: aurora night, the first checkpoint                                       |
| 2-1  | **Bit Flip**     | frost  | GATE | **New.** 0-walls, 1-bridges, mid-air flips, crushing, a phase walker, a flip staircase             |
| 2-2  | **Firewall**     | glitch | NODE | **New.** Timed laser corridor, teleporting Glitches, a laser over a bit bridge, a moving platform  |
| 2-3  | **Signal Tower** | aurora | AURA | **New.** A vertical climb: 3-tile ledges, alternating bit ledges, a spring launch, two checkpoints |
| 2-4  | **Kernel Core**  | glitch | LINK | **New.** Boss arena: the Kernel (4 HP, enraged phase 2)                                            |
| 3-1  | **Core Escape**  | glitch | SAVE | **New, hardest (★5).** Chase sequence with two terminals, two firewalls and two checkpoints        |
| G    | Glitch Room      | glitch | ?    | **New.** Generated: AI-designed with a gateway, seeded procedural offline                          |

All levels are JSON in `src/levels/` and pass `npm run validate`.

## Custom entities and mechanics (R4)

| Type (level JSON)   | What it does                                                                                                             |
| :------------------ | :----------------------------------------------------------------------------------------------------------------------- |
| `0` / `1` tiles     | Bit Flip blocks (`bit0` / `bit1`)                                                                                        |
| `shard`             | A cipher shard. Shards' letters, in object order, spell the zone's word                                                  |
| `checkpoint`        | A beacon. Respawn here; coins and score roll back, so dying can't farm points (fixes the starter's double-counted coins) |
| `enemy.glitch`      | Patrols, shivers, shows a ghost marker, then **teleports** ahead. Never into walls or off ledges                         |
| `hazard.laser`      | A ceiling laser on a timer, with a flickering warning line. Phase offsets make rhythm puzzles                            |
| `boss.kernel`       | The boss (above). Pair it with `"sealed": true` on the goal                                                              |
| `terminal`          | `link` letter. Touch to hack; opens every `firewall` with the same link                                                  |
| `firewall`          | `link`, `height`. A solid red gate (placed by its bottom tile) until its terminal is hacked                              |
| `orb.pulse`         | One extra mid-air jump. Recharges after 1.5 s                                                                            |
| `hazard.corruption` | `speed`, `delay`. The escape wall that chases you from the left                                                          |
| `"bit": 0 \| 1`     | On any enemy: a phase enemy                                                                                              |
| `"oracle": true`    | On an NPC: the AI Oracle may rewrite its lines                                                                           |

## Polish and flow (R5)

- **Winter identity.** New `frost`, `aurora` and `glitch` themes with snow, circuit and ice tiles, falling snow, stars, aurora ribbons and data rain. Tall levels get correct parallax.
- **Original procedural art.** Byte (teal parka, yellow scarf, red bobble hat), shards, beacons, Glitches, lasers, bit blocks and the Kernel.
- **HUD.** Stage id and name, coins, score, a **death counter**, the cipher word, a speedrun timer in **`00:00.00`**, the Echo time, lives (∞ in assist mode), a `BIT 0/1` chip, the Oracle status, and the boss bar.
- **Screens.** A title screen with the frozen Signal Tower, a crystal Signal Map with best time and shards per zone, the codebook, settings, a result screen with time, deaths, Echo and the decoded word, and a pause menu that lists every control.
- **Physics.** Jump velocity 650 → 680 and coyote time 110 → 120 ms, so three-tile ledges are fair.
- **Starter bug fixed.** The starter's `InputManager` called `preventDefault()` on arrows, Space and A/D/W/S, and Phaser ignores default-prevented events. That broke the arrow keys on Level Select. They now work.

## AI bonus track: the Oracle (optional, Track E)

| Feature                  | With a gateway (`.env.local`)                                                                                                                                                                                                                                       | Offline (the judging default)                                                                                 |
| :----------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------ |
| **Reactive NPC lines**   | NPCs marked ◆ get fresh lines about your deaths, the shards you found, your time and the zone's mechanic, in a lavender bubble.                                                                                                                                     | Authored lines on the first visit. After a death, **deterministic template lines** that still react.          |
| **H hint**               | The local hint shows at once. A refined tip (`◆ Oracle: …`) is then requested in the background, at most once per 8 s. Blank or oversized (> 160 chars) replies are rejected, and replies that arrive after another H press, a level change or a clear are ignored. | The local hint, picked from the zone's `hints` by checkpoint, deaths and presses.                             |
| **Adaptive hints**       | After 2 deaths in a zone (retries count), the model writes one specific tip.                                                                                                                                                                                        | The zone's authored `hints` cycle.                                                                            |
| **Checkpoint reactions** | NPCs refresh their lines when you light a beacon.                                                                                                                                                                                                                   | Template lines.                                                                                               |
| **Glitch Room** (`G`)    | The model designs a level. It must pass `validateLevel` plus our rules (size, one goal, known types, floor under the spawn).                                                                                                                                        | A **seeded procedural generator** builds a beatable zone with bit gates, springs, phase walkers and Glitches. |

How it stays safe:

- **No network unless configured.** The Oracle only probes `/v1/models` when a `VITE_AI_*` variable is set (or with `?oracle=1`). A judge's build makes **zero requests** and logs **zero console errors**.
- **Never blocks the game.** Authored or template content is always on screen first. Requests use `src/ai/client.ts` and time out after 25 s.
- **Every reply is untrusted.** Lines are stripped of markdown and filler and capped at 70 characters. Levels are validated before they load.
- **No keys in the repo.** `.env.local` is git-ignored, and `npm run check` scans `src/` for keys.

To try it, copy `.env.example` to `.env.local`, point it at FreeLLMAPI or any OpenAI-compatible `/v1` server, and restart `npm run dev`. See [docs/AI.md](docs/AI.md).

## Asset credits

- **Art:** all sprites, tiles and effects are drawn at runtime with the Canvas API (`src/core/textures.ts`, `src/core/background.ts`). They are original, made by our team, and use no external images. The unused starter demo PNGs in `public/assets/` are unchanged.
- **Audio:** all sound effects and music are synthesised at runtime with the Web Audio API (`src/systems/Sfx.ts`). They are original and use no audio files.
- **Fonts:** [Pixelify Sans](https://github.com/eifetx/Pixelify-Sans), © The Pixelify Sans Project Authors, SIL Open Font License 1.1 ([copy](docs/licenses/PixelifySans-OFL.txt)). It is bundled offline through `@fontsource/pixelify-sans`, so no web font is fetched. Body text uses system fonts.
- **Engine and starter:** [Phaser 3](https://phaser.io) (MIT), built on the Decodify starter kit from the Decode December organisers.
- **Tools:** AI coding assistants were used during development, as the rules allow.

## Tests and the check gate (R7)

```bash
npm run check      # identity + secret scan + validate + typecheck + test + build
npm run test:e2e   # Playwright: needs `npx playwright install chromium` once
```

- **72 unit tests.** The difficulty ramp (and that the finale is an escape with two terminals), achievements, Phase-collision decisions (refuse and crush), progression from 1-1 through 2-4 on a fresh save, hint selection and reply rejection, rank thresholds, terminal/firewall links and checkpoint persistence, cipher words, checkpoint rollback, laser timing, Echo recording, boss rules, the SIGNAL codebook, the rules every shipped level must follow, 60 procedural seeds (valid, deterministic, no unjumpable pits), Oracle sanitising, and save data.
- **4 E2E tests**, each failing on any console error. They cover boot, finishing 1-1, Bit Flip with X and E, the H hint, the offline Glitch Room, and settings, the codebook and the boss arena.

## Project map (new and changed files)

```text
src/
  ai/oracle.ts                Oracle: probe, NPC lines, hints, template fallbacks, sanitising
  ai/glitchRoom.ts            AI level with validation, falling back to procedural
  levels/procedural.ts        seeded, constructive level generator (pure TS, tested)
  levels/world2/*.json        2-1 Bit Flip, 2-2 Firewall, 2-3 Signal Tower, 2-4 Kernel Core
  entities/bosses/Kernel.ts   the boss
  entities/Shockwave.ts       slam shockwaves
  entities/CorruptionWall.ts  the escape chase wall
  entities/Terminal.ts        hackable terminal
  entities/Firewall.ts        firewall gate
  entities/PulseOrb.ts        mid-air jump orb
  entities/Shard.ts           cipher shard pickup
  entities/Beacon.ts          checkpoint beacon
  entities/Laser.ts           timed firewall laser
  entities/enemies/Glitch.ts  teleporting enemy (+ phase support in Enemy.ts)
  systems/Sfx.ts              Web Audio synth: effects, bit-reactive music, mute
  systems/Settings.ts         assist and accessibility options
  systems/GameState.ts        checkpoints, rollback, deaths, timer, Echo buffer
  systems/LevelManager.ts     themed tiles, Bit Flip bodies, object indices
  scenes/SettingsScene.ts     settings overlay
  scenes/OverlayScene.ts      frost vignette, fade transitions, achievement toasts
  scenes/LevelSelectScene.ts  crystal Signal Map, codebook, trophies
  systems/Achievements.ts     achievements store
  levels/world3/3-1.json      Core Escape
  scenes/*                    title, zone select (+ codebook), HUD, result, pause
  utils/ghost.ts              Echo encode/decode/playback
  utils/bossRules.ts          Kernel shield and timing rules
  utils/codebook.ts           SIGNAL passphrase logic
  utils/hints.ts              H-hint choice, reply rejection, rate limit
  utils/rank.ts               S-D rank thresholds
  utils/bits.ts               phase-collision decisions (refuse flip / crush)
  ui/frost.ts                 Frosted Glass UI kit (panels, pills, crystals)
  utils/cipher.ts             cipher word + time formatting
  utils/laserTiming.ts        pure laser phase timing
```

## Demo video

The 2-5 minute walkthrough script is in [docs/DEMO_VIDEO.md](docs/DEMO_VIDEO.md).

## Hackathon rules we kept

- The game is still named **Decodify** on the title screen, the browser tab, this README and `package.json`.
- `U` on the zone screen still calls `SaveManager.unlockAll(...)` for every level.
- No keys in `src/`. `.env.local` and `node_modules` are not committed.
- The game boots, plays and completes with the AI gateway switched off.
