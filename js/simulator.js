/* simulator.js — the "PLC scan".
   Every scan, top rung to bottom rung:
     1. Work out which contacts are closed (from buttons, OLs and coil states).
     2. Find every wire that is connected to L1 through closed contacts = HOT.
     3. A coil or light is ON when one side is hot and the other side reaches L2.
     4. Timers add the time since the last scan while their coil is energized.
     5. Coil states update right away, so lower rungs see them in the same scan
        (that is how a PLC works, and it is what makes seal-ins and interlocks hold).
   The app calls scan() about 50 times a second. */
(function (LS) {
  function reach(start, adj) {
    const seen = new Set([start]), todo = [start];
    while (todo.length) for (const n of adj.get(todo.pop()) || []) if (!seen.has(n)) { seen.add(n); todo.push(n); }
    return seen;
  }

  LS.Sim = class {
    constructor(circuit, layout) { this.c = circuit; this.L = layout; this.reset(); }

    reset() {
      // s = everything the operator or the circuit can change
      this.s = { coils: {}, inputs: {}, tripped: {}, switches: {}, timers: {} };
      this.view = { hot: new Set(), closed: {}, on: {}, shorts: new Set() };
      this.scans = 0;
    }

    scan(dt) {
      dt = Math.min(Math.max(dt || 0, 0), 1);   // seconds since last scan (capped if the app was asleep)
      const s = this.s, hot = new Set([0]), closed = {}, on = {}, shorts = new Set(), wrote = {};

      this.L.rungs.forEach((r, ri) => {
        const adj = new Map();
        const link = (a, b) => {
          if (!adj.has(a)) adj.set(a, []);
          if (!adj.has(b)) adj.set(b, []);
          adj.get(a).push(b); adj.get(b).push(a);
        };
        for (const e of r.edges) {
          if (e.wire) { link(e.a, e.b); continue; }
          const d = LS.DEVICES[e.el.type];
          if (d.kind !== 'contact') continue;
          const c = d.conducts(e.el, s);
          closed[e.el.id] = c;
          if (c) link(e.a, e.b);
        }
        const fromL1 = reach(0, adj), fromL2 = reach(1, adj);
        const short = fromL1.has(1);
        if (short) shorts.add(ri);
        fromL1.forEach((n) => hot.add(n));

        for (const e of r.edges) {
          if (!e.el || LS.DEVICES[e.el.type].kind !== 'load') continue;
          const ok = !short && ((fromL1.has(e.a) && fromL2.has(e.b)) || (fromL1.has(e.b) && fromL2.has(e.a)));
          on[e.el.id] = ok;
          const lab = e.el.label;
          if (LS.DEVICES[e.el.type].coil && lab) {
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
      for (const k of Object.keys(s.coils)) if (!wrote[k]) delete s.coils[k];
      for (const k of Object.keys(s.timers)) if (!wrote[k]) delete s.timers[k];

      this.view = { hot, closed, on, shorts };
      this.scans++;
    }
  };
})(window.LS = window.LS || {});
