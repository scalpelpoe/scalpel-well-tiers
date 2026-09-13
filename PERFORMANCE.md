# Region OCR development build

The rune reader samples the fixed parchment column before using the broad Well
scout. Recognized rewards confirm the routing hint. It scans the full column
from 13.5% to 70% of game height, rather than truncating to the currently visible
seven-row example. Coordinates are relative to game height to follow resolution
changes. Different game UI scales/layouts still need live validation.

Dark text bands determine actual row positions. Each gets one masked line OCR
pass; missing quantities or unknown catalog names get a normal grayscale retry.
The previous reader remains the fallback when the fast reader finds no rewards.
No fixed row-count limit or guessed row spacing is used on the fast path.

All OCR calls, including Well calls, now copy only their requested crop into a
canvas rather than allocating and copying the entire frame per pass. The host
still captures the game window once; this change optimizes plugin processing,
not the host capture API. Price retrieval is unchanged.

## Validation

Headless Chromium with the real Tesseract.js engine, on a captured 2400x1350
Runeshape screen:

| Reader | Warm recognition | Result |
| --- | --- | --- |
| Previous reader | 3.71 s | Seven rewards plus a spurious eighth row |
| Region reader | 0.27 s | All seven quantities and names correct |
| Region reader, constructed full panel | 0.51 s | All fourteen quantities and names correct |

The full panel was made by repeating the seven photographed reward strips into
fourteen rows extending to the bottom of the column. It is a synthetic stress
test, not a claim of live testing a full in-game panel. Timings exclude game
capture, price fetching, and overlay rendering. First-use worker initialization
is also slower than warm recognition.

Tests cover fourteen detected rows at 1080p, 1440p and 2160p, empty parchment,
dark-background routing, one-pass recognized rows, and selective retries.

Build with `npm ci`, `npm test`, `npm run typecheck`, and `npm run build`.
The installable files are `dist/plugin.js` and `dist/manifest.json`.
