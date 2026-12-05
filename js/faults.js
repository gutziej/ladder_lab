/* faults.js — practice faults and the voltmeter.

   A fault changes how ONE device behaves in the simulator:
     open    the device never conducts (burnt contact, open coil, burned-out bulb)
     welded  a contact always conducts, whatever should move it
     short   a coil acts like a piece of wire (blows the fuse when its rung closes)
     blown   the control fuse FU1 is open
     noact   a sensor never actuates (limit arm loose, eye jumpered, dead loop)
     stuck   a sensor is always actuated (limit stuck, eye misaligned, stuck loop call)
   Later fault types (loose terminal, broken wire, weak coil...) go in FAULTS_BY_TYPE. */
(function (LS) {
  LS.FUSE_ID = '__FU1';

  const contact = [['open', 'Contact won’t close (burnt or dirty)'], ['welded', 'Contact stuck closed (welded)']];
  // Field sensors: the fault is in what the sensor sees, so NO and NC blocks share it
  const lim = [['noact', 'Limit won’t trip (arm loose or out of adjustment)'], ['stuck', 'Limit stuck tripped']];
  const eye = [['stuck', 'Eye misaligned or dirty (always reads blocked)'], ['noact', 'Eye won’t see anything (failed or jumpered)']];
  const loop = [['stuck', 'Detector stuck on a call (always sees a car)'], ['noact', 'Detector won’t detect (bad loop or detector)']];
  const flt = [['stuck', 'Float stuck up (grease or debris)'], ['noact', 'Float hung down (tangled or caught)']];
  const ies = [['noact', 'Obstruction sensing failed (set too high)'], ['stuck', 'False obstruction trips (set too sensitive)']];
  const mon = [['open', 'Monitor contact won’t close'], ['welded', 'Monitor contact stuck closed']];
  const ps = [['noact', 'Sensing line plugged or gauge valve shut (won’t trip)'], ['stuck', 'Switch stuck tripped (diaphragm or setpoint drifted)']];
  const fls = [['noact', 'Paddle broken or bent (won’t sense flow)'], ['stuck', 'Paddle stuck in the flow position']];
  const zs = [['noact', 'Micro switch out of adjustment (won’t make)'], ['stuck', 'Micro switch stuck actuated']];
  const ts = [['noact', 'Thermostat failed (won’t trip on heat)'], ['stuck', 'Thermostat tripped (motor hot or switch open)']];
  const pmr = [['noact', 'Phase monitor won’t see a lost phase'], ['stuck', 'Phase monitor false trips (setting or failed)']];
  const lk = [['noact', 'Probe lead open (won’t sense a leak)'], ['stuck', 'Moisture in probe circuit (false leak)']];
  LS.FAULTS_BY_TYPE = {
    NO: contact, NC: contact, TNO: contact, TNC: contact,
    PB_NO: [['open', 'Button contact won’t close'], ['welded', 'Button contact stuck closed']],
    PB_NC: [['open', 'Button contact stuck open'], ['welded', 'Button contact won’t open (stuck closed)']],
    SS: [['open', 'Switch contact won’t close'], ['welded', 'Switch contact stuck closed']],
    OL: [['open', 'OL contact stuck open (won’t reset)'], ['welded', 'OL contact welded (trip does nothing)']],
    COIL: [['open', 'Open coil (burned winding)'], ['short', 'Shorted coil (blows the fuse)']],
    TON: [['open', 'Open timer coil'], ['short', 'Shorted timer coil (blows the fuse)']],
    LIGHT: [['open', 'Burned-out bulb']],
    FUSE: [['blown', 'Blown fuse']],
    DET: [['open', 'Detector failed (dead, no output)']],
    FS_NO: flt, FS_NC: flt, HOA_H: contact, HOA_A: contact,
    ALT: [['open', 'Alternator dead (never alternates)'], ['stuck', 'Alternator stuck (coil works, won’t flip)']],
    IES_NO: ies, IES_NC: ies, EM_NO: mon, EM_NC: mon,
    PS_NO: ps, PS_NC: ps, FLS_NO: fls, FLS_NC: fls, ZS_NO: zs, ZS_NC: zs, TS_NO: ts, TS_NC: ts,
    PMR_OK: pmr, PMR_F: pmr, LK_NO: lk, LK_NC: lk,
    SOL: [['open', 'Open solenoid coil (burned)'], ['short', 'Shorted solenoid coil (blows the fuse)']],
    BELL: [['open', 'Bell won’t ring (open winding)']],
    MLD: [['open', 'Leak relay failed (dead)']],
    LS_NO: lim, LS_NC: lim, PE_NO: eye, PE_NC: eye, LD_NO: loop, LD_NC: loop
  };
  LS.faultsFor = (type) => LS.FAULTS_BY_TYPE[type] || [];
  LS.faultName = (type, f) => (LS.faultsFor(type).find((x) => x[0] === f) || [, f])[1];
  LS.validFault = (type, f) => LS.faultsFor(type).some((x) => x[0] === f);

  /* ---------- the voltmeter ----------
     The simulator gives us every path that can carry voltage:
       {a, b, load:false}  a closed contact, wire, good fuse, or shorted coil
       {a, b, load:true}   a coil or light that is intact
     A meter has very high resistance, so a coil or light in the path still
     "passes" voltage to the meter even when no current flows. That is why a
     real meter reads 120 V across an open contact in series with a coil. */
  function reach(starts, edges, withLoads, stopAt) {
    const adj = new Map();
    for (const e of edges) {
      if (e.load && !withLoads) continue;
      if (!adj.has(e.a)) adj.set(e.a, []);
      if (!adj.has(e.b)) adj.set(e.b, []);
      adj.get(e.a).push(e.b); adj.get(e.b).push(e.a);
    }
    const seen = new Set(starts), todo = [...starts];
    while (todo.length) {
      const cur = todo.pop();
      if (stopAt && stopAt(cur) && !starts.includes(cur)) continue;   // reached L1 or L2: don't go past it
      for (const n of adj.get(cur) || []) if (!seen.has(n)) { seen.add(n); todo.push(n); }
    }
    return seen;
  }

  // Potential of a point: 1 = at L1, 0 = at L2, 0.5 = between two loads, null = not connected to anything
  LS.potential = (edges, n) => {
    const H = reach([2], edges, false);          // node 2 = L1 supply, before the fuse
    const N = reach([1], edges, false);          // node 1 = L2
    if (H.has(n)) return 1;
    if (N.has(n)) return 0;
    // Follow coils and lights too, but stop at anything already at L1 or L2 potential,
    // so a path can't run through L2 into another rung and back.
    const R = reach([n], edges, true, (x) => H.has(x) || N.has(x));
    const toH = [...R].some((x) => H.has(x)), toN = [...R].some((x) => N.has(x));
    if (toH && !toN) return 1;
    if (toN && !toH) return 0;
    if (toH && toN) return 0.5;
    return null;
  };

  LS.CONTROL_VOLTS = 120;
  LS.meter = (view, a, b) => {
    if (!view || !view.edges || view.supply === false) return 0;
    const pa = LS.potential(view.edges, a), pb = LS.potential(view.edges, b);
    if (pa == null || pb == null) return 0;
    return Math.round(Math.abs(pa - pb) * (view.volts || LS.CONTROL_VOLTS));
  };

  // Pick a random fault for the troubleshooting challenge
  LS.randomFault = (circuit) => {
    const ids = LS.allDevices(circuit).map((d) => ({ id: d.el.id, type: d.el.type }));
    ids.push({ id: LS.FUSE_ID, type: 'FUSE' });
    const dev = ids[Math.floor(Math.random() * ids.length)];
    const list = LS.faultsFor(dev.type);
    if (!list.length) return LS.randomFault(circuit);
    return { id: dev.id, devType: dev.type, type: list[Math.floor(Math.random() * list.length)][0] };
  };
})(window.LS = window.LS || {});
