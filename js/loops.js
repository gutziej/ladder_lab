/* loops.js — vehicle loops and loop detectors.

   A LOOP is wire cut into the pavement. A DETECTOR channel watches one or
   more loops and closes its output (the LD contacts on the ladder) when a
   car is over any of them. Settings live in circuit.detectors[label]:
     { loops: ['INREV', 'OUTREV'], wiring: 'series' | 'parallel',
       fail: 'safe' | 'secure', loopFaults: { INREV: 'open' | 'short' } }

   On-board or external: if the ladder has a DET (detector power) symbol with
   the detector's label, it is an EXTERNAL plug-in detector and only works
   while that rung is powered. Otherwise it is ON-BOARD and runs whenever
   the control circuit has power.

   Loop wiring rule of thumb (the reason series vs parallel matters):
     series   — an OPEN loop breaks the whole channel; a SHORTED loop just drops out
     parallel — a SHORTED loop kills the whole channel; an OPEN loop just drops out */
(function (LS) {
  LS.LOOP_NAMES = ['EXIT', 'INREV', 'OUTREV'];
  LS.LOOP_INFO = {
    EXIT: 'Free-exit loop (inside, away from the gate)',
    INREV: 'Inside reversing loop (next to the gate, yard side)',
    OUTREV: 'Outside reversing loop (next to the gate, street side)'
  };
  LS.LOOP_FAULTS = [['open', 'Broken loop wire (open)'], ['short', 'Shorted loop (wire nicked to ground)']];

  // Loops a detector watches when nothing has been set yet, guessed from its label
  function defaultLoops(label) {
    const n = String(label).toUpperCase().replace(/^LD-?/, '');
    if (/REV|SAF|OBS/.test(n)) return ['INREV', 'OUTREV'];
    if (/OUT/.test(n)) return ['OUTREV'];
    if (/IN/.test(n)) return ['INREV'];
    if (LS.LOOP_NAMES.includes(n) || !n) return [n || 'EXIT'];
    return ['EXIT'];
  }

  // Every detector in the circuit with its full settings
  LS.detectorsOf = (c) => {
    const out = {}, ext = new Set();
    LS.allDevices(c).forEach(({ el }) => {
      if (!el.label) return;
      if (el.type === 'DET') ext.add(el.label);
      if (el.type === 'DET' || el.type === 'LD_NO' || el.type === 'LD_NC') out[el.label] = true;
    });
    Object.keys(out).forEach((lab) => {
      const d = (c.detectors && c.detectors[lab]) || {};
      const loops = Array.isArray(d.loops) && d.loops.length ? d.loops : defaultLoops(lab);
      out[lab] = {
        label: lab, ext: ext.has(lab), loops,
        wiring: d.wiring === 'parallel' ? 'parallel' : 'series',
        fail: d.fail === 'safe' ? 'safe' : 'secure',
        loopFaults: d.loopFaults || {}
      };
    });
    return out;
  };
  LS.allLoops = (c) => [...new Set(Object.values(LS.detectorsOf(c)).flatMap((d) => d.loops))];

  // What one detector channel says right now: {call, powered, fault}
  LS.detectorState = (d, powered, carOn) => {
    if (!powered) return { call: d.fail === 'safe', powered: false, fault: 'no power' };
    const lf = (n) => d.loopFaults[n] || '';
    let fault = '', working;
    if (d.loops.length > 1 && d.wiring === 'series') {
      if (d.loops.some((n) => lf(n) === 'open')) fault = 'open loop circuit';
      working = d.loops.filter((n) => lf(n) !== 'short');
    } else if (d.loops.length > 1) {
      if (d.loops.some((n) => lf(n) === 'short')) fault = 'shorted loop circuit';
      working = d.loops.filter((n) => lf(n) !== 'open');
    } else {
      working = d.loops.filter((n) => !lf(n));
      if (!working.length) fault = lf(d.loops[0]) === 'open' ? 'open loop circuit' : 'shorted loop circuit';
    }
    if (!fault && !working.length) fault = 'no working loop';
    if (fault) return { call: d.fail === 'safe', powered: true, fault, working: [] };
    return { call: working.some(carOn), powered: true, fault: '', working };
  };
})(window.LS = window.LS || {});
