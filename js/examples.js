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
    }
  ];
})(window.LS = window.LS || {});
