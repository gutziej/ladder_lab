/* simulator.js — the "PLC scan".
   Every scan, top rung to bottom rung:
     1. Work out which contacts are closed (from buttons, OLs, coil states and faults).
     2. Find every wire connected to the L1 supply through the fuse and closed contacts = HOT.
     3. A coil or light is ON when one side is hot and the other side reaches L2.
     4. Timers add the time since the last scan while their coil is energized.
     5. Coil states update right away, so lower rungs see them in the same scan
        (that is how a PLC works, and it is what makes seal-ins and interlocks hold).
     6. A gate moves while its open or close coil is on; its limit switches
        actuate at the ends of travel.
     7. If any rung connects L1 straight to L2 (a short), fuse FU1 blows.
   The app calls scan() about 50 times a second.

   Nodes: 0 = L1 rail (after the fuse), 1 = L2, 2 = L1 supply (before the fuse). */
(function (LS) {
  function reach(start, adj) {
    const seen = new Set([start]), todo = [start];
    while (todo.length) for (const n of adj.get(todo.pop()) || []) if (!seen.has(n)) { seen.add(n); todo.push(n); }
    return seen;
  }

  LS.Sim = class {
    constructor(circuit, layout) { this.c = circuit; this.L = layout; this.faults = {}; this.dets = LS.detectorsOf(circuit);
      this.eyes = new Set(LS.allDevices(circuit).filter((d) => d.el.type.startsWith('PE_')).map((d) => d.el.label));
      this.reset(); }

    // Wet well: starts a little above the pump-off float, with normal inflow
    newWell() {
      const w = LS.wellOf(this.c);
      return w ? { has: true, ...w, level: 30, inflow: this.inflow ?? 200, out: 0, dry: false, overflow: false } : { has: false, level: 0 };
    }

    // Gate: a coil marked "opens gate" or "closes gate" moves it; limits follow it
    newGate() {
      const g = LS.gateOf(this.c);
      return g ? { has: true, ...g, pos: 0, dir: 0, both: false } : { has: false, pos: 0, dir: 0 };
    }

    reset() {
      // s = everything the operator or the circuit can change
      this.s = { coils: {}, inputs: {}, tripped: {}, switches: {}, timers: {}, field: {}, hoa: {}, det: {}, detPow: {}, mld: {}, alt: {}, altWas: {}, well: this.newWell(), gate: this.newGate(), power: { cbTripped: false, hum: 0 }, fuseBlown: false, shortRung: null };
      this.view = { hot: new Set(), closed: {}, act: {}, on: {}, shorts: new Set(), edges: [] };
      this.scans = 0;
    }

    fuseOK() { return !this.s.fuseBlown && this.faults[LS.FUSE_ID] !== 'blown'; }

    /* Move the gate. A car in the opening ("OBST") stops a closing gate when its
       leading edge reaches it: the gate is pushing on the car (gate.hit). */
    moveGate(dt) {
      const s = this.s, g = s.gate;
      let p = g.pos + g.dir * dt / g.travel;
      g.hit = false;
      if (s.field.OBST && g.dir < 0 && g.pos >= LS.OBST_POS - 0.001 && p <= LS.OBST_POS) { p = LS.OBST_POS; g.hit = true; }
      g.pos = Math.min(1, Math.max(0, p));
      // A motor pushing on something is stalled: locked-rotor current trips the overload
      g.stall = g.hit ? (g.stall || 0) + dt : 0;
      if (g.stall >= LS.LOCKED_ROTOR_TRIP && g.ol) s.tripped[g.ol] = true;
    }

    scan(dt) {
      dt = Math.min(Math.max(dt || 0, 0), 1);   // seconds since last scan (capped if the app was asleep)
      const s = this.s, F = this.faults, hot = new Set([2]), closed = {}, act = {}, on = {}, shorts = new Set(), wrote = {};
      const supply = !s.power.cbTripped;              // breaker CB1 feeds the control transformer
      const fuse = supply && this.fuseOK();
      // Loop detectors: an external one needs its DET rung powered (last scan); on-board runs on control power
      for (const d of Object.values(this.dets))
        s.det[d.label] = LS.detectorState(d, d.ext ? !!s.detPow[d.label] : fuse, (n) => !!s.field['L:' + n]);
      const detOn = {}, mldOn = {}, altOn = {};
      // A sensor fault is in the sensor itself, so every contact block with its label sees it
      const sf = {};
      for (const r of this.L.rungs) for (const e of r.edges)
        if (e.el && LS.DEVICES[e.el.type].sense && F[e.el.id]) sf[e.el.label] = F[e.el.id];
      const edges = fuse ? [{ a: 2, b: 0, load: false }] : [];   // everything that can carry voltage (for the meter)

      this.L.rungs.forEach((r, ri) => {
        const adj = new Map();
        const link = (a, b) => {
          if (!adj.has(a)) adj.set(a, []);
          if (!adj.has(b)) adj.set(b, []);
          adj.get(a).push(b); adj.get(b).push(a);
        };
        if (fuse) link(2, 0);
        for (const e of r.edges) {
          if (e.wire) { link(e.a, e.b); edges.push({ a: e.a, b: e.b, load: false }); continue; }
          const d = LS.DEVICES[e.el.type], f = d.sense ? sf[e.el.label] : F[e.el.id];
          if (d.kind === 'contact') {
            let c;
            if (d.monitor) {                   // UL 325 monitor: is the eye there and working?
              const ok = this.eyes.has(e.el.label) && sf[e.el.label] !== 'noact';
              c = d.nc ? !ok : ok;
            } else if (d.sense) {              // field sensor: what does it see?
              let a = !!d.sense(e.el, s);
              if (f === 'noact') a = false;
              if (f === 'stuck') a = true;
              act[e.el.id] = a;
              c = d.nc ? !a : a;
            } else c = d.conducts(e.el, s);
            if (f === 'open') c = false;
            if (f === 'welded') c = true;
            closed[e.el.id] = c;
            if (c) { link(e.a, e.b); edges.push({ a: e.a, b: e.b, load: false }); }
          } else if (f === 'short') {          // shorted coil: just a piece of wire
            link(e.a, e.b); edges.push({ a: e.a, b: e.b, load: false });
          } else if (f !== 'open') {           // intact coil or lamp: passes voltage to a meter
            edges.push({ a: e.a, b: e.b, load: true });
          }
        }
        const fromL1 = reach(2, adj), fromL2 = reach(1, adj);
        const short = fromL1.has(1);
        if (short) {
          shorts.add(ri);
          if (!s.fuseBlown) { s.fuseBlown = true; s.shortRung = ri; }   // the fuse does its job
        }
        if (supply) fromL1.forEach((n) => hot.add(n));

        for (const e of r.edges) {
          if (!e.el || LS.DEVICES[e.el.type].kind !== 'load') continue;
          const f = F[e.el.id];
          const ok = !short && f !== 'open' && f !== 'short' &&
            ((fromL1.has(e.a) && fromL2.has(e.b)) || (fromL1.has(e.b) && fromL2.has(e.a)));
          on[e.el.id] = ok;
          if (e.el.type === 'DET' && e.el.label) detOn[e.el.label] = detOn[e.el.label] || ok;
          if (e.el.type === 'MLD' && e.el.label) mldOn[e.el.label] = mldOn[e.el.label] || ok;
          const lab = e.el.label;
          if (e.el.type === 'ALT' && lab) altOn[lab] = altOn[lab] || ok;
          else if (LS.DEVICES[e.el.type].coil && lab) {
            s.coils[lab] = (wrote[lab] ? s.coils[lab] : false) || ok;
            wrote[lab] = true;
          }
          // On-delay timer: counts while energized, resets to 0 the moment it loses power
          if (e.el.type === 'TON' && lab) {
            const t = s.timers[lab] || (s.timers[lab] = { acc: 0, done: false });
            t.pre = Math.max(0, +e.el.preset || 0);
            t.acc = ok ? Math.min(t.pre, t.acc + dt) : 0;
            t.done = ok && t.acc >= t.pre;
          }
        }
      });
      s.detPow = detOn;
      s.mld = mldOn;
      // Alternators flip when their coil drops out. Their contacts follow the flip.
      Object.keys(altOn).forEach((lab) => {
        const f = Object.entries(F).find(([id]) => { const l = LS.locate(this.c, id); return l && l.item.type === 'ALT' && l.item.label === lab; });
        const ft = f ? f[1] : '';
        if (s.altWas[lab] && !altOn[lab] && ft !== 'stuck') s.alt[lab] = !s.alt[lab];
        s.coils[lab] = !!s.alt[lab];
        wrote[lab] = true;
      });
      s.altWas = altOn;
      // Wet well: inflow fills it, running pumps empty it
      const w = s.well;
      if (w.has) {
        let out = 0;
        [1, 2].forEach((n) => { if (w.pumps[n] && s.coils[w.pumps[n]] && w.fault !== `p${n}clog`) out += LS.PUMP_GPM; });
        const run = [1, 2].some((n) => w.pumps[n] && s.coils[w.pumps[n]]);
        w.out = out;
        w.level = Math.min(100, Math.max(0, w.level + (w.inflow - out) / LS.GPM_PER_PCT * dt));
        w.dry = run && w.level <= 3;         // pump sucking air
        w.overflow = w.level >= 100;
      }
      for (const k of Object.keys(s.coils)) if (!wrote[k]) delete s.coils[k];
      for (const k of Object.keys(s.timers)) if (!wrote[k]) delete s.timers[k];

      // Move the gate: open coil on = opening, close coil on = closing
      const g = s.gate, pw = LS.powerStep(this, dt);
      if (pw) {                                       // the motor decides, not just the coils
        g.dir = pw.dir || 0;
        g.both = !!pw.short;
        this.moveGate(dt);
      } else if (g.has) {
        const o = !!s.coils[g.open], cl = !!s.coils[g.close];
        g.both = o && cl;                               // both contactors in: motor fights itself
        g.dir = o && !cl ? 1 : cl && !o ? -1 : 0;
        this.moveGate(dt);
      }

      this.view = { hot, closed, act, on, shorts, edges, fuse: this.fuseOK(), supply, power: pw, volts: LS.ctrlVolts(this.c) };
      this.scans++;
    }
  };
})(window.LS = window.LS || {});
