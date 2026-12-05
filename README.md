# Ladder Lab

A ladder diagram builder and simulator for learning motor controls.
Draw a circuit with NEMA-style symbols, press Run, and watch it work.
It works in a phone or computer browser, installs to a home screen, and works offline.
There is no login and no server: circuits are saved in the browser on each device,
with Export/Import backup files.

All example names are made up for training.

## What is in this folder

| File | What it does |
|---|---|
| `index.html` | The page itself |
| `css/style.css` | All colors and layout |
| `js/devices.js` | The list of symbols and when each one conducts. **New symbols start here.** |
| `js/model.js` | What a circuit is (rungs, series items, parallel branches), plus checks/warnings |
| `js/layout.js` | Turns a circuit into grid positions and an electrical network |
| `js/simulator.js` | The PLC-style scan, about 50 times a second |
| `js/render.js` | Draws the ladder (SVG) and colors energized wires |
| `js/editor.js` | The edit panel: insert, move, branch, label, delete, undo |
| `js/examples.js` | Built-in example circuits |
| `js/storage.js` | My circuits on this device, backup file format, import checks |
| `js/files.js` | The My circuits window |
| `js/app.js` | Connects everything: Run/Stop, operator station, settings |
| `js/pwa.js`, `sw.js`, `manifest.webmanifest`, `icons/` | Installing and offline use |

## Publishing a new version

Upload the changed files to the same GitHub repository, then open `sw.js` on GitHub
and change `ladderlab-v1` to `ladderlab-v2` (v3, v4… each time).
Phones pick up the new version the next time the app is opened twice.

## Planned later

Fault injection (open coil, welded contact, failed push button, blown fuse),
gate operator circuits, lift station and pump circuits, printable diagrams,
and an AI helper that explains why a rung is or isn't energized.
