# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

A plain-JavaScript canvas Snake game. No build step, no package manager, no dependencies, no tests — `index.html` loads `css/style.css` and `js/script.js` directly. UI text is Russian.

## Running

Open `index.html` in a browser, or serve the directory:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

There is nothing to build, lint, or test. Changes take effect on page reload.

To eyeball a change headlessly:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu \
  --window-size=760,900 --virtual-time-budget=2500 --screenshot=out.png "file://$PWD/index.html"
```

That captures the start screen. For a mid-game frame, copy `index.html`, append a script that calls
`startGame()`, assigns `snake` / `food` / `score`, then sets `state = 'frozen'` — `draw()` runs every
frame regardless of state, while `step()` only runs while `state === 'playing'`, so the board renders
frozen with no overlay. Delete the copy afterwards.

## Version

The version number lives in exactly one place: the `<meta name="app-version">` tag in `index.html`.
`script.js` reads it at startup and writes it into the header. To bump the version, edit that meta tag
and nothing else — do not hardcode the number anywhere in JS or CSS.

## Architecture

### Where the UI lives

Score, record, overlay screens, and control hints are **HTML elements**, not canvas drawing. The canvas
renders only the playfield (grid, snake, food). When adding UI, add it to `index.html` + `css/style.css`
rather than `ctx.fillText`.

### State machine

`state` is one of `'start' | 'playing' | 'paused' | 'over'`, and it is the thing that gates everything:
`step()` only advances while `'playing'`, and every non-playing state shows the overlay via
`showOverlay({kicker, title, score, button, hint})`. The single `#action` button changes its label and
meaning per state through `onAction()`. Adding a screen means adding a state plus a `showOverlay` call,
not a new DOM node.

### Grid

`BOX = 32`, `CELLS = 19`, canvas 608×608 = `CELLS * BOX`. Snake and food coordinates are stored in
**cell units** (0..18), not pixels — pixels are computed only at draw time (`part.x * BOX`). Don't
reintroduce pixel-space coordinates; the whole grid is playable, so bounds are simply `0 <= n < CELLS`.

### Loop

`requestAnimationFrame` with an accumulator: steps fire at a fixed `tickMs`, drawing happens every frame
(needed for the food's pulse animation). `tickMs` shrinks by `TICK_STEP` per food down to `TICK_MIN`, so
the game speeds up as it goes. The accumulator is clamped (`> tickMs * 4`) so returning from a
backgrounded tab doesn't replay hundreds of steps at once.

### Input

Turns go through a `queued` buffer (max 2) rather than setting `dir` directly, so two fast key presses in
one tick aren't lost and can't be used to reverse into the body — `turn()` compares against the *last
queued* direction, not the current one. `KEY_TO_DIR` covers arrows, WASD, and the Cyrillic keys on those
same physical positions (ФЦЫВ). Touch: swipes on `.board` with a 24px threshold.

### Correctness details worth preserving

- Food is placed by collecting free cells and picking one, so it never spawns under the snake.
- Self-collision excludes the tail segment when not eating, because that tail moves away on the same step.
- `localStorage` access for the best score is wrapped in try/catch (private mode throws).
- Window `blur` auto-pauses, so you don't return to an already-lost game.

## Unused files, do not treat as reference

- `js/sss.js` — scratch file: three fully commented-out drafts of the *original* version of the game.
  Not referenced by `index.html`, and now two rewrites out of date.
- `img/` — `ground.jpg`, `food.png`, and two `photo_2020-12-25_*.jpg` backgrounds. The old version drew
  `ground.jpg` as the board and `food.png` as food; the current version draws both with canvas code and
  loads no images at all. Kept in the repo, referenced by nothing.
- `.idea/` — committed JetBrains IDE config.
