/* examples.js — built-in circuits. Names are made up for training. */
(function (LS) {
  const E = LS.el, P = LS.par, R = LS.rung;

  // Shown when you are working on your own circuit
  LS.BUILD_STEPS = [
    'Tap <b>New circuit</b>. Rung 1 is empty, with a <b>+</b> in the middle.',
    'Tap the <b>+</b> and pick <b>Push button NC (stop)</b>. It is named PB-STOP.',
    'With PB-STOP selected, tap <b>Insert right</b> and pick <b>Push button NO (start)</b>.',
    'Tap PB-START, tap <b>Insert right</b>, pick <b>Coil</b>, and change its label to <b>M1</b>.',
    'With M1 selected, tap <b>Insert right</b> and pick <b>Overload (OL) contact</b>.',
    'Tap PB-START, tap <b>Branch around</b>, pick <b>NO contact</b>, then tap the <b>M1</b> chip. That is your seal-in.',
    'Tap <b>Run</b>, hold START, let go. M1 should stay on.'
  ];

  LS.EXAMPLES = [
    {
      id: 'ex1',
      title: '1. Three-wire stop/start with seal-in',
      build: () => ({
        name: 'Three-wire stop/start (Pump 1)',
        rungs: [
          R([
            E('PB_NC', 'PB-STOP', { color: 'red', tag: 'STOP' }),
            P([E('PB_NO', 'PB-START', { color: 'green', tag: 'START' })], [E('NO', 'M1')]),
            E('COIL', 'M1'),
            E('OL', 'OL1')
          ], 'Pump 1 starter: stop, start, M1 seal-in, overload'),
          R([E('NO', 'M1'), E('LIGHT', 'PL1', { color: 'R', tag: 'RUN' })], 'Run light'),
          R([E('NC', 'M1'), E('LIGHT', 'PL2', { color: 'G', tag: 'STOPPED' })], 'Stopped light')
        ]
      }),
      steps: [
        'Tap <b>Run</b>. The green <b>STOPPED</b> light is on, because the M1 NC contact on rung 3 is closed.',
        'Press and hold <b>START</b>. M1 picks up and the seal-in M1 contact on rung 1 closes. The red <b>RUN</b> light comes on and the STOPPED light goes out.',
        'Let go of START. M1 stays on, because current now flows through its own seal-in contact.',
        'Press <b>STOP</b>. M1 drops out and the seal-in opens, so it stays off when you let go.',
        'Start it again, then tap <b>OL1 Trip</b>. M1 drops out. It won’t start again until you tap <b>Reset</b>.'
      ]
    },
    {
      id: 'ex2',
      title: '2. Forward/reverse with interlocks',
      build: () => ({
        name: 'Forward/reverse (Gate motor drill)',
        rungs: [
          R([
            E('PB_NC', 'PB-STOP', { color: 'red', tag: 'STOP' }),
            P(
              [P([E('PB_NO', 'PB-FWD', { color: 'black', tag: 'FWD' })], [E('NO', 'F')]),
                E('PB_NC', 'PB-REV'), E('NC', 'R'), E('COIL', 'F')],
              [P([E('PB_NO', 'PB-REV', { color: 'black', tag: 'REV' })], [E('NO', 'R')]),
                E('PB_NC', 'PB-FWD'), E('NC', 'F'), E('COIL', 'R')]
            ),
            E('OL', 'OL1')
          ], 'Forward (F) and reverse (R) starters share STOP and OL1'),
          R([E('NO', 'F'), E('LIGHT', 'PL1', { color: 'R', tag: 'FWD' })], 'Forward light'),
          R([E('NO', 'R'), E('LIGHT', 'PL2', { color: 'A', tag: 'REV' })], 'Reverse light')
        ]
      }),
      steps: [
        'Tap <b>Run</b>. Press and let go of <b>FWD</b>. F seals in and the FWD light comes on.',
        'Look at the reverse line: the <b>NC F</b> contact is now open (electrical interlock), so R cannot pick up while F is on.',
        'Press and hold <b>REV</b>. Its NC block in the forward line opens first (push button interlock), F drops out, and on the next scan R picks up and seals in. On real equipment, stop the motor before reversing.',
        'Press <b>STOP</b>. Both stay off. Trip <b>OL1</b>: it opens the shared line, so neither direction will run.',
        'Try it without protection: in edit mode, delete all four interlock contacts (PB-REV and NC R from the forward line, PB-FWD and NC F from the reverse line). Run, press FWD, then press REV. Both coils pull in at once, which on a real reversing starter is a phase-to-phase short. Tap <b>Undo</b> four times to put them back.'
      ]
    },
    {
      id: 'ex3',
      title: '3. Timer starts motor 2 after 5 seconds',
      build: () => ({
        name: 'Delayed second motor (Booster pumps)',
        rungs: [
          R([
            E('PB_NC', 'PB-STOP', { color: 'red', tag: 'STOP' }),
            P([E('PB_NO', 'PB-START', { color: 'green', tag: 'START' })], [E('NO', 'M1')]),
            E('COIL', 'M1'),
            E('OL', 'OL1')
          ], 'Motor 1 starter'),
          R([E('NO', 'M1'), E('TON', 'TR1', { preset: 5 })], 'Timer starts timing when M1 runs'),
          R([E('SS', 'SS1', { tag: 'M2 ENABLE' }), E('TNO', 'TR1'), E('COIL', 'M2'), E('OL', 'OL2')], 'Motor 2 starts when TR1 times out (if enabled)'),
          R([E('NO', 'M1'), E('LIGHT', 'PL1', { color: 'R', tag: 'M1 RUN' })]),
          R([E('NO', 'M2'), E('LIGHT', 'PL2', { color: 'R', tag: 'M2 RUN' })]),
          R([E('NO', 'TR1'), E('TNC', 'TR1'), E('LIGHT', 'PL3', { color: 'A', tag: 'TIMING' })], 'Amber light only while TR1 is timing')
        ]
      }),
      steps: [
        'Tap <b>Run</b>, then turn the <b>M2 ENABLE</b> selector switch to ON. It stays where you put it.',
        'Press <b>START</b>. M1 runs and TR1 starts counting. Watch the seconds under the TR1 coil and the amber <b>TIMING</b> light.',
        'At 5.0 s the timed contact <b>TR1</b> on rung 3 closes and M2 starts. The TIMING light goes out because its NCTO contact opened.',
        'Press <b>STOP</b>. M1 drops, TR1 loses power and resets to 0 right away, its timed contact opens, and M2 stops too.',
        'Press START and then STOP before 5 s. M2 never starts, because an on-delay timer starts over every time it loses power.',
        'Turn M2 ENABLE to OFF and start again. TR1 still times out, but M2 stays off.',
        'To change the delay: tap <b>Stop</b> (edit mode), tap the TR1 coil, and type a new <b>Preset</b>.'
      ]
    },
    {
      id: 'ex4',
      title: '4. Slide gate: open, close, stop, limits, photo-eye',
      build: () => ({
        name: 'Yard Gate 1: slide gate (basic)',
        gateTravel: 12,
        power: { type: '1ph120', ctrl: 120 },
        rungs: [
          R([
            E('PB_NC', 'PB-STOP', { color: 'red', tag: 'STOP' }),
            P(
              [P([E('PB_NO', 'PB-OPEN', { color: 'green', tag: 'OPEN' })], [E('PE_NO', 'PE-1'), E('LS_NC', 'LS-CLOSE', { pos: 'closed' })], [E('NO', 'MO')]),
                E('LS_NC', 'LS-OPEN', { pos: 'open' }), E('NC', 'MC'), E('COIL', 'MO', { drive: 'open' })],
              [P([E('PB_NO', 'PB-CLOSE', { color: 'black', tag: 'CLOSE' })], [E('NO', 'MC')]),
                E('LS_NC', 'LS-CLOSE', { pos: 'closed' }), E('PE_NC', 'PE-1'), E('NC', 'MO'), E('COIL', 'MC', { drive: 'close' })]
            ),
            E('OL', 'OL1')
          ], 'MO opens, MC closes. Limits stop travel, PE-1 stops closing and reopens'),
          R([E('LS_NO', 'LS-OPEN', { pos: 'open' }), E('LIGHT', 'PL1', { color: 'R', tag: 'GATE OPEN' })], 'Open limit light'),
          R([E('LS_NO', 'LS-CLOSE', { pos: 'closed' }), E('LIGHT', 'PL2', { color: 'G', tag: 'CLOSED' })], 'Closed limit light')
        ]
      }),
      steps: [
        'Tap <b>Run</b>. The yard picture above the drawing shows the gate closed. <b>LS-CLOSE</b> is tripped (amber), so the CLOSED light is on.',
        'Press and let go of <b>OPEN</b>. MO seals in and the gate slides open. When it gets to the end, <b>LS-OPEN</b> trips, its NC contact opens, and MO drops out by itself.',
        'Press <b>CLOSE</b>. MC seals in and the gate closes until LS-CLOSE trips. The NC MO and NC MC contacts are the interlocks, so both directions can never be on at once.',
        'Start closing, then tap the beam of <b>PE-1</b> in the picture (or the Block PE-1 button). The PE-1 NC contact opens and MC drops. The PE-1 NO contact, with LS-CLOSE (gate not fully closed), picks MO up, so the gate reverses and opens all the way.',
        'Press <b>STOP</b> while it is moving. It stops where it is. Press OPEN or CLOSE to go again.',
        'Look at the <b>power circuit</b> under the yard: a 120 V PSC motor. MO feeds winding A, MC feeds winding B, and the run capacitor shifts the other winding, so the motor turns the other way.',
        'Variations: in edit mode tap an empty spot of the drawing, then change <b>Gate motor power</b> (208 V three-phase or 240 V single-phase) and <b>Control voltage</b> (24 VAC makes the rails X1 and X2). Try the power practice faults too: the contactor pulls in, but the motor hums and OL1 trips after a few seconds.',
        'Practice: in edit mode, tap LS-OPEN and set the fault <b>Limit won’t trip</b>. Run and open the gate. It reaches the end and MO stays on, driving into the stop. In the field the overload or a slipping clutch is all that saves the motor.'
      ]
    },
    {
      id: 'ex5',
      title: '5. Automatic gate: exit loop, auto-close, photo-eye',
      build: () => ({
        name: 'Yard Gate 2: automatic slide gate',
        gateTravel: 12,
        power: { type: '3ph208', ctrl: 24 },
        rungs: [
          R([
            E('PB_NC', 'PB-STOP', { color: 'red', tag: 'STOP' }),
            P(
              [P([E('PB_NO', 'PB-OPEN', { color: 'green', tag: 'OPEN' })], [E('LD_NO', 'LD-EXIT')],
                [E('PE_NO', 'PE-1'), E('LS_NC', 'LS-CLOSE', { pos: 'closed' })], [E('NO', 'MO')]),
                E('LS_NC', 'LS-OPEN', { pos: 'open' }), E('NC', 'MC'), E('COIL', 'MO', { drive: 'open' })],
              [P([E('PB_NO', 'PB-CLOSE', { color: 'black', tag: 'CLOSE' })], [E('TNO', 'TR-AC')], [E('NO', 'MC')]),
                E('LS_NC', 'LS-CLOSE', { pos: 'closed' }), E('PE_NC', 'PE-1'), E('LD_NC', 'LD-EXIT'), E('NC', 'MO'), E('COIL', 'MC', { drive: 'close' })]
            ),
            E('OL', 'OL1')
          ], 'Exit loop or OPEN opens. Timer, CLOSE closes. Eye or loop reopens'),
          R([E('LS_NO', 'LS-OPEN', { pos: 'open' }), E('PE_NC', 'PE-1'), E('LD_NC', 'LD-EXIT'), E('TON', 'TR-AC', { preset: 10 })],
            'Auto-close timer: times only while open and the way is clear'),
          R([E('LS_NO', 'LS-OPEN', { pos: 'open' }), E('LIGHT', 'PL1', { color: 'R', tag: 'GATE OPEN' })], 'Open limit light'),
          R([E('LS_NO', 'LS-CLOSE', { pos: 'closed' }), E('LIGHT', 'PL2', { color: 'G', tag: 'CLOSED' })], 'Closed limit light')
        ]
      }),
      steps: [
        'Tap <b>Run</b>. Tap the <b>EXIT</b> loop in the yard picture to park a car on it. Detector <b>LD-EXIT</b> (on-board) sees it, its NO contact closes and MO opens the gate.',
        'Tap the loop again to drive the car off. When the gate is fully open, <b>TR-AC</b> (auto-close) starts timing. At 10 s its timed contact closes and MC closes the gate.',
        'While it is closing, park a car on EXIT or block <b>PE-1</b>. MC drops and the gate reopens. The timer starts over once the way is clear, because an on-delay timer resets when it loses power.',
        'Leave PE-1 blocked with the gate open. The timer never starts. That is how a person standing in the opening holds the gate open.',
        'Practice: set the fault <b>Detector stuck on a call</b> on LD-EXIT. The gate opens by itself and never closes. That is a common real call-out: check the detector’s presence LED and the loop wires.',
        'This one is a <b>208 V three-phase</b> motor with <b>24 VAC</b> control from transformer CT. The meter on the ladder now reads 24 V, not 120 V. In the power circuit, MC swaps L1 and L3 to reverse the motor.',
        'Try it without interlocks: delete the NC MO and NC MC contacts in edit mode, run, then press OPEN and CLOSE together. Both contactors pull in, L1 shorts to L3 through them, and breaker CB1 trips. That also kills the control transformer, so the whole ladder goes dead. Undo, run, and tap <b>Reset CB1</b>.',
        'Power fault: set <b>Lost phase L3</b>. MO pulls in, but the motor single-phases: it hums, the gate does not move, and OL1 trips after about 4 seconds.',
        'Example 6 adds all three loops, and example 7 adds UL 325-style monitored safety devices.'
      ]
    },
    {
      id: 'ex6',
      title: '6. Three-loop gate: exit + reversing loops',
      build: () => ({
        name: 'Yard Gate 3: three loops',
        gateTravel: 12,
        power: { type: '1ph120', ctrl: 24 },
        detectors: {
          'LD-EXIT': { loops: ['EXIT'], wiring: 'series', fail: 'secure', loopFaults: {} },
          'LD-REV': { loops: ['INREV', 'OUTREV'], wiring: 'series', fail: 'safe', loopFaults: {} }
        },
        rungs: [
          R([
            E('PB_NC', 'PB-STOP', { color: 'red', tag: 'STOP' }),
            P(
              [P([E('PB_NO', 'PB-OPEN', { color: 'green', tag: 'OPEN' })], [E('LD_NO', 'LD-EXIT')],
                [E('PE_NO', 'PE-1'), E('LS_NC', 'LS-CLOSE', { pos: 'closed' })],
                [E('LD_NO', 'LD-REV'), E('LS_NC', 'LS-CLOSE', { pos: 'closed' })], [E('NO', 'MO')]),
                E('LS_NC', 'LS-OPEN', { pos: 'open' }), E('NC', 'MC'), E('COIL', 'MO', { drive: 'open' })],
              [P([E('PB_NO', 'PB-CLOSE', { color: 'black', tag: 'CLOSE' })], [E('TNO', 'TR-AC')], [E('NO', 'MC')]),
                E('LS_NC', 'LS-CLOSE', { pos: 'closed' }), E('PE_NC', 'PE-1'), E('LD_NC', 'LD-EXIT'), E('LD_NC', 'LD-REV'),
                E('NC', 'MO'), E('COIL', 'MC', { drive: 'close' })]
            ),
            E('OL', 'OL1')
          ], 'Exit loop opens. Reversing loops and eye hold it open and reverse it'),
          R([E('LS_NO', 'LS-OPEN', { pos: 'open' }), E('PE_NC', 'PE-1'), E('LD_NC', 'LD-EXIT'), E('LD_NC', 'LD-REV'), E('TON', 'TR-AC', { preset: 10 })],
            'Auto-close: times only while open and all loops and the eye are clear'),
          R([E('DET', 'LD-REV')], 'External plug-in detector LD-REV, powered from X1–X2'),
          R([E('LS_NO', 'LS-OPEN', { pos: 'open' }), E('LIGHT', 'PL1', { color: 'R', tag: 'GATE OPEN' })], 'Open limit light'),
          R([E('LS_NO', 'LS-CLOSE', { pos: 'closed' }), E('LIGHT', 'PL2', { color: 'G', tag: 'CLOSED' })], 'Closed limit light')
        ]
      }),
      steps: [
        'Three loops: <b>EXIT</b> (inside, away from the gate) on the on-board detector <b>LD-EXIT</b>, and the two reversing loops <b>INREV</b> and <b>OUTREV</b> wired in <b>series</b> to one channel of the external detector <b>LD-REV</b>. The status lines under the yard show what each detector says.',
        'Tap <b>Run</b>. Park a car on EXIT: the gate opens. Drive off: after 10 s it auto-closes.',
        'While it closes, park a car on <b>OUTREV</b> (street side) or <b>INREV</b>. LD-REV calls, MC drops, and the gate reopens. Either loop works because both are on the same channel.',
        'Series loops, broken wire: in edit mode tap an <b>LD-REV</b> contact and set <b>Loop INREV practice fault</b> to <b>Broken loop wire</b>. Run. The whole channel faults. LD-REV is set <b>fail-safe</b>, so it calls all the time: the gate stays open. Safe, but it is a service call.',
        'Series loops, shorted loop: change the fault to <b>Shorted loop</b>. Now INREV just drops out. OUTREV still works, so nothing looks wrong until a car stops on INREV and the gate closes on it. That is why reversing loops need testing.',
        'Switch <b>Loop wiring</b> to <b>Parallel</b> and try both faults again. It is the other way around: an open loop just drops out, a short kills the whole channel.',
        'External detector power: set fault <b>Detector failed</b> on the DET symbol (rung 3), or measure across it with the meter: 24 V at the DET means the problem is the detector, not its supply. Try <b>fail-secure</b> too: a dead reversing detector then gives no call, and the gate will close on a car.'
      ]
    },
    {
      id: 'ex7',
      title: '7. UL 325-style: monitored eye, obstruction reverse, lockout',
      build: () => ({
        name: 'Yard Gate 4: entrapment protection',
        gateTravel: 12,
        power: { type: '1ph120', ctrl: 24 },
        rungs: [
          R([
            E('PB_NC', 'PB-STOP', { color: 'red', tag: 'STOP' }),
            E('NC', 'CR-LOCK'),
            P(
              [P([E('PB_NO', 'PB-OPEN', { color: 'green', tag: 'OPEN' })], [E('LD_NO', 'LD-EXIT')],
                [E('PE_NO', 'PE-1'), E('LS_NC', 'LS-CLOSE', { pos: 'closed' })], [E('NO', 'CR-REV')], [E('NO', 'MO'), E('TNC', 'TR-REV')]),
                E('LS_NC', 'LS-OPEN', { pos: 'open' }), E('NC', 'MC'), E('COIL', 'MO', { drive: 'open' })],
              [P([E('PB_NO', 'PB-CLOSE', { color: 'black', tag: 'CLOSE' })], [E('TNO', 'TR-AC'), E('EM_NO', 'PE-1')], [E('NO', 'MC'), E('EM_NO', 'PE-1')]),
                E('LS_NC', 'LS-CLOSE', { pos: 'closed' }), E('PE_NC', 'PE-1'), E('LD_NC', 'LD-EXIT'), E('IES_NC', 'IES'), E('NC', 'CR-REV'),
                E('NC', 'MO'), E('COIL', 'MC', { drive: 'close' })]
            ),
            E('OL', 'OL1')
          ], 'Close seals in only while MON says PE-1 is good; STALL stops closing'),
          R([P([E('IES_NO', 'IES')], [E('NO', 'CR-REV')]), E('TNC', 'TR-REV'), E('LS_NC', 'LS-OPEN', { pos: 'open' }), E('COIL', 'CR-REV')],
            'Obstruction: reverse for TR-REV, then stop'),
          R([E('NO', 'CR-ENT1'), E('TON', 'TR-REV', { preset: 1 })], 'Back-off time, starts at the first hit'),
          R([P([E('IES_NO', 'IES'), E('NO', 'CR-ENT1')], [E('NO', 'CR-LOCK')]), E('PB_NC', 'PB-RESET', { color: 'blue', tag: 'RESET' }), E('COIL', 'CR-LOCK')],
            'Second hit before a limit: lock out until RESET'),
          R([P([E('IES_NO', 'IES')], [E('NO', 'CR-ENT1')]), E('LS_NC', 'LS-OPEN', { pos: 'open' }), E('LS_NC', 'LS-CLOSE', { pos: 'closed' }),
            E('PB_NC', 'PB-OPEN'), E('COIL', 'CR-ENT1')],
            'First hit: remembered until a limit, or until OPEN is pressed'),
          R([E('LS_NO', 'LS-OPEN', { pos: 'open' }), E('PE_NC', 'PE-1'), E('LD_NC', 'LD-EXIT'), E('EM_NO', 'PE-1'), E('TON', 'TR-AC', { preset: 10 })],
            'Auto-close only with a good, monitored eye'),
          R([E('NO', 'CR-LOCK'), E('LIGHT', 'PL1', { color: 'R', tag: 'ALARM' })], 'Lockout alarm'),
          R([E('EM_NC', 'PE-1'), E('LIGHT', 'PL2', { color: 'A', tag: 'EYE FAULT' })], 'Monitored eye failed its check')
        ]
      }),
      steps: [
        'This is a simplified training version of the usual UL 325 ideas: protection against entrapment from both the motor (<b>STALL</b>, inherent obstruction sensing) and an external device (photo-eye <b>PE-1</b>), with the eye <b>monitored</b> (<b>MON</b>). It is not a compliance check for a real installation.',
        'Tap <b>Run</b>, park a car on EXIT, then drive off. The gate opens and auto-closes as before.',
        'Obstruction: open the gate, tap <b>Car in gate path</b>, then press <b>CLOSE</b>. The gate hits the car, <b>STALL</b> trips, MC drops, and CR-REV backs the gate off for 1 s (TR-REV), then stops. CR-ENT1 remembers the hit. Its timed contact (TR-REV) also keeps MO from sealing in, so the gate only backs off.',
        'Press <b>CLOSE</b> again with the car still there. Second hit before a limit: <b>CR-LOCK</b> latches, the <b>ALARM</b> light comes on, and nothing moves, not even OPEN. Move the car, press <b>RESET</b>, then OPEN. Pressing OPEN (or reaching a limit) clears the first-hit memory.',
        'Monitored eye: in edit mode set PE-1’s fault to <b>Eye won’t see anything (failed or jumpered)</b>. Run. MON opens and the <b>EYE FAULT</b> light comes on. Auto-close stops working, and CLOSE only runs while you <b>hold</b> it (constant pressure), because the seal-in goes through MON.',
        'Why monitoring matters: delete the two <b>MON PE-1</b> contacts in the close line (and the one in the timer rung) and run with the same fault. The jumpered eye looks clear forever and the gate closes on its own with no working eye.',
        'No obstruction sensing: set the fault <b>Obstruction sensing failed</b> on STALL and close on the car. The gate pushes on the car until OL1 trips about 4 s later. That is what the inherent sensor is there to prevent.'
      ]
    },
    {
      id: 'ex8',
      title: '8. Duplex lift station: floats, alternator, HOA',
      build: () => ({
        name: 'Lift Station 7: duplex pumps',
        rungs: [
          R([E('FS_NO', 'FS-OFF', { level: 20 }), P([E('FS_NO', 'FS-LEAD', { level: 50 })], [E('NO', 'CR-RUN')]), E('COIL', 'CR-RUN')],
            'Pump-down: starts at LEAD float, runs until OFF float drops'),
          R([E('FS_NO', 'FS-OFF', { level: 20 }), P([E('FS_NO', 'FS-LAG', { level: 65 })], [E('NO', 'CR-LAG')]), E('COIL', 'CR-LAG')],
            'Lag: both pumps when one can’t keep up'),
          R([E('NO', 'CR-RUN'), E('ALT', 'ALT1')], 'Alternator flips the lead pump each time CR-RUN drops'),
          R([P([E('HOA_H', 'HOA-1')], [E('HOA_A', 'HOA-1'), P([E('NO', 'CR-RUN'), E('NO', 'ALT1')], [E('NO', 'CR-LAG')])]),
            E('COIL', 'M1', { pump: 1 }), E('OL', 'OL1')], 'Pump 1: HAND, or AUTO when it is lead (ALT1) or lag is called'),
          R([P([E('HOA_H', 'HOA-2')], [E('HOA_A', 'HOA-2'), P([E('NO', 'CR-RUN'), E('NC', 'ALT1')], [E('NO', 'CR-LAG')])]),
            E('COIL', 'M2', { pump: 2 }), E('OL', 'OL2')], 'Pump 2: HAND, or AUTO when it is lead (not ALT1) or lag is called'),
          R([E('FS_NO', 'FS-HIGH', { level: 82 }), E('LIGHT', 'PL1', { color: 'R', tag: 'HIGH LEVEL' })], 'High level alarm'),
          R([E('NO', 'M1'), E('LIGHT', 'PL2', { color: 'G', tag: 'P1 RUN' })]),
          R([E('NO', 'M2'), E('LIGHT', 'PL3', { color: 'G', tag: 'P2 RUN' })])
        ]
      }),
      steps: [
        'Tap <b>Run</b>. Both HOA switches are in <b>A</b> (auto). Inflow is 200 gpm, so the level rises. The well picture shows the floats at their trip heights. (Time is sped up.)',
        'When the water reaches <b>FS-LEAD</b>, CR-RUN picks up and seals in through its own contact, with FS-OFF in series. The lead pump (400 gpm) pumps the well down until FS-OFF drops.',
        'When CR-RUN drops, <b>ALT1</b> flips. Next cycle the other pump leads. Watch the P1 RUN and P2 RUN lights take turns. That evens out the wear on the pumps.',
        'Storm: drag <b>Inflow</b> to 600 gpm. One pump can’t keep up, the level reaches <b>FS-LAG</b>, CR-LAG picks up, and both pumps run. Above 800 gpm even two pumps lose, and the <b>HIGH LEVEL</b> alarm comes on.',
        '<b>HAND</b> runs a pump no matter what the floats say. Leave it in HAND and it will pump the well dry. In the field a pump running dry overheats and wrecks its seals. Switch it back to A.',
        'Practice faults (edit mode): set <b>Float stuck up</b> on FS-OFF (grease): the pumps never stop and run dry. Set <b>Float hung down</b> on FS-LEAD: the lead pump never starts on its own, and the station only pumps when the lag float comes up. Set <b>Alternator stuck</b> on ALT1: the same pump leads every time.',
        'Tap an empty spot of the drawing in edit mode and set the <b>Wet well practice fault</b> to a clogged pump: its contactor pulls in and the RUN light is on, but the level keeps rising. That is when you pull the pump.'
      ]
    },
    {
      id: 'ex9',
      title: '9. Well pump protection: pressure, phase, temp, seal leak',
      build: () => ({
        name: 'Well 3: pump protection and alarms',
        rungs: [
          R([E('PB_NC', 'PB-STOP', { color: 'red', tag: 'STOP' }), P([E('PB_NO', 'PB-START', { color: 'green', tag: 'START' })], [E('NO', 'M1')]),
            E('PMR_OK', 'PMR-1'), E('TS_NC', 'TS-M1'), E('NC', 'CR-LP'), E('COIL', 'M1'), E('OL', 'OL1')],
            'Well pump: stops on lost phase, hot motor or low-pressure trip'),
          R([E('NO', 'M1'), E('TON', 'TR-LP', { preset: 10 })], 'Low-pressure delay: pressure has 10 s to build after a start'),
          R([P([E('TNO', 'TR-LP'), E('PS_NC', 'PS-LO', { psi: 30 })], [E('NO', 'CR-LP')]), E('PB_NC', 'PB-RESET', { color: 'blue', tag: 'RESET' }), E('COIL', 'CR-LP')],
            'Still below 30 psi after the delay: lock out until RESET'),
          R([E('NO', 'M1'), E('SOL', 'SV-1')], 'Discharge valve solenoid opens with the pump'),
          R([E('ZS_NO', 'ZSO-1', { pos: 'open' }), E('LIGHT', 'PL1', { color: 'A', tag: 'VALVE OPEN' })], 'Valve open micro switch'),
          R([E('FLS_NO', 'FLS-1'), E('LIGHT', 'PL2', { color: 'G', tag: 'FLOW' })], 'Flow switch'),
          R([E('MLD', 'MLD-1')], 'Seal leak relay power'),
          R([E('LK_NO', 'MLD-1'), E('LIGHT', 'PL3', { color: 'R', tag: 'SEAL LEAK' })], 'Seal leak alarm only: the pump keeps running'),
          R([P([E('NO', 'CR-LP')], [E('PMR_F', 'PMR-1')], [E('TS_NO', 'TS-M1')], [E('LK_NO', 'MLD-1')]), E('BELL', 'BELL-1')],
            'Alarm bell: low pressure, phase loss, hot motor or seal leak')
        ]
      }),
      steps: [
        'A made-up well site with the usual protection devices. Until the well site picture is added, you work the field devices with the station buttons: <b>Raise psi</b>, <b>Flow</b>, <b>Trip</b> (valve micro switch), <b>Overheat</b>, <b>Lose phase</b> and <b>Leak</b>.',
        'Tap <b>Run</b>, press <b>START</b>. M1 runs, SV-1 opens the discharge valve and TR-LP starts timing. Like a real start: tap <b>Raise psi</b> on PS-LO, <b>Trip</b> on ZSO-1 and <b>Flow</b> on FLS-1. The VALVE OPEN and FLOW lights come on.',
        'Low pressure: stop, start again and DON’T raise the pressure. After 10 s, CR-LP latches, M1 drops and the bell rings. That is the protection for a broken column pipe or a pump running against nothing. Raise psi, press <b>RESET</b>, then START.',
        '<b>Lose phase</b> or <b>Overheat</b>: the pump stops right away and the bell rings. Restore it and START again.',
        '<b>Leak</b>: the seal leak light and bell come on, but the pump keeps running (alarm only). Schedule the pull before the motor fails.',
        'Practice faults: set <b>Leak relay failed (dead)</b> on the MLD symbol and tap Leak: nothing happens. Tap <b>Why?</b> and the leak contact: it tells you the relay has no power. Also try <b>Sensing line plugged</b> on PS-LO: the pump trips on low pressure even though you raised it.'
      ]
    }
  ];
})(window.LS = window.LS || {});
