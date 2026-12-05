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
| `js/faults.js` | Practice fault types for each symbol, and the voltmeter math. **New fault types start here.** |
| `js/gate.js` | The yard picture: slide gate, photo-eyes and loops you can tap |
| `js/power.js` | Gate motor power circuits (208 V 3-phase, 120 V and 240 V single-phase), breaker CB1, power faults |
| `js/loops.js` | Vehicle loops and loop detectors: series/parallel loops, fail-safe/secure, external or on-board |
| `js/well.js` | The wet well picture: level, floats, pumps and the inflow slider |
| `js/sheet.js` | The print/export sheet: ladder in black and white (split into columns when tall), device list, power circuit, title block |
| `js/simulator.js` | The PLC-style scan, about 50 times a second, including faults and the control fuse FU1 |
| `js/render.js` | Draws the ladder (SVG) and colors energized wires |
| `js/editor.js` | The edit panel: insert, move, branch, label, delete, undo |
| `js/examples.js` | Built-in example circuits |
| `js/storage.js` | My circuits on this device, backup file format, import checks |
| `js/files.js` | The My circuits window |
| `js/explain.js` | The *Why?* helper: traces a rung and says, in plain words, what is closed and what is open |
| `js/trouble.js` | The Voltmeter, *Why?* and the Troubleshoot challenge shown above the drawing in Run mode |
| `js/app.js` | Connects everything: Run/Stop, operator station, settings |
| `js/pwa.js`, `sw.js`, `manifest.webmanifest`, `icons/` | Installing and offline use |

## Look and layout

A dark SCADA-console look: the drawing on the left and a tabbed panel on the right
(**Edit** or **Station**, **Steps**, **Checks**, **Settings**). Energized wires are amber,
closed contacts and energized coils green, alarms red. In **Settings** you can switch to a
light theme for bright sun and pick the energized wire color. On a phone the drawing comes
first, the editor or station is a bar at the bottom, and the other tabs sit under the drawing.
Printed and exported sheets stay black on white.

## Troubleshooting practice

- **Practice faults:** in edit mode, tap a device (or fuse FU1) and pick a *Practice fault*:
  open coil, shorted coil, contact won't close, welded contact, burned-out bulb, blown fuse.
  A red badge marks it, and it is saved with the circuit until you set it back to *None*.
- **Voltmeter:** in Run mode tap *Voltmeter*. The black lead sits on L2; tap a wire or either
  side of a device to place the red lead. *Move black lead* lets you measure across a device.
- **Why?:** in Run mode tap *Why?*, then tap a coil, light, timer or contact. It traces the rung
  from L1 to the device and from the device to L2 and lists every contact: closed or open, and why
  (button pressed, coil on rung 2 is ON, float is down at 3.1 ft, detector sees no car...).
  Open contacts are outlined red on the drawing, the closed path green. It updates live while
  you operate the circuit. It is hidden during a challenge, so it can't give the answer away.
- **Troubleshoot challenge:** hides one random fault and the wire colors. Measure, then tap
  *I found it* and name the device and the fault.
- A real short circuit (L1 straight to L2) blows FU1. Fix the rung, then tap *Replace fuse*.

## Gate circuits

- Symbols: limit switch, photo-eye and loop detector contacts (NO and NC).
- Mark a coil as **opens the gate** or **closes the gate** in edit mode. The gate then moves
  while that coil is on, and limit switches set to *fully open* / *fully closed* trip by themselves.
- Examples 4 and 5: a basic slide gate, and an automatic gate with exit loop, auto-close timer
  and photo-eye reversing.

- **Gate motor power:** in edit mode tap an empty spot on the drawing, then pick the motor supply
  (208 V three-phase, 120 V PSC, 240 V capacitor-start) and control voltage (120 or 24 VAC).
  The power circuit drawing shows both contactors and the motor. Both contactors in at once
  trips breaker CB1. Power practice faults: lost phase, bad capacitor, burned contactor pole.
- **Loops:** three loops (EXIT, INREV, OUTREV). Tap a loop's LD contact in edit mode to choose which loops
  its detector watches, series or parallel wiring, fail-safe or fail-secure, and loop practice faults.
  A **DET** symbol with the same label makes it an external plug-in detector that needs power from its rung.
- **UL 325-style entrapment protection (example 7):** STALL contacts (inherent obstruction sensing),
  MON contacts (photo-eye monitoring: a failed or jumpered eye drops the gate to hold-to-close),
  short back-off after a hit, and lockout with alarm after a second hit before a limit. This is a
  simplified training model, not a compliance check.

## Lift stations

- Symbols: float switch (NO/NC, each with its own trip level), HOA switch contacts (HAND and AUTO),
  and the alternator relay (ALT: flips each time its coil drops out; NO/NC contacts with its label follow it).
- Mark a coil as **runs pump 1 / pump 2**. The wet well picture then fills from the inflow slider and
  each running pump removes 400 gpm (time is sped up).
- Example 8: duplex lift station with lead/lag, alternation, HOA and high-level alarm.
  Practice faults: float stuck up / hung down, alternator dead or stuck, clogged pump.

## Printing and exporting

Open **Circuits** → *Print or export this drawing*. Fill in *Drawn by* (remembered) and an optional drawing number, then:
**Print / Save PDF** (choose *Save as PDF* in the print menu), **Save picture (PNG)**, or **Save SVG**.
All three use the same sheet. Practice faults and live colors are not printed.

## Publishing a new version

Upload the changed files to the same GitHub repository, then open `sw.js` on GitHub
and raise the number in `ladderlab-v8` by one (v3, v4… each time).
Phones pick up the new version the next time the app is opened twice.

## Water district symbols

The *Water district* group in the symbol palette has: pressure switches (with a psi setpoint),
flow switches, valve micro switches (open or closed end of stroke), motor thermostats,
phase monitor contacts, seal leak contacts with their relay power (MLD), solenoid valves (SV)
and an alarm bell. Each has its own practice faults (plugged sensing line, broken paddle,
micro switch out of adjustment, dead leak relay...). In Run mode the station has a button for
each field device: *Raise psi*, *Flow*, *Trip*, *Overheat*, *Lose phase*, *Leak*.
Example 9 is a made-up well with low-pressure lockout, phase and temperature protection,
and an alarm-only seal leak.

## Planned next

- Well site picture: well pump, surge tank, blow-off valve (normally open, closed by a solenoid
  after a time delay), a second valve that opens as pressure builds, its fully-open micro switch
  enabling chlorination, and live psi for the pressure switches.
- Sonic and bubbler level for the lift station, with setpoint relays and their faults.
- PRV station with a solenoid pilot, position switch and high/low pressure alarm.
