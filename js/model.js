/* model.js — what a circuit IS, separate from how it is drawn or run.

   circuit = { name, rungs: [ rung, ... ] }
   rung    = { id, comment, items: [ item, ... ] }       items are in SERIES
   item    = device  { id, type: 'NO', label: 'M1', ...extra }
           | branch  { id, type: 'PAR', branches: [ [items], [items] ] }   in PARALLEL
*/
(function (LS) {
  let seq = 0;
  LS.uid = (p) => (p || 'e') + Date.now().toString(36).slice(-5) + (seq++).toString(36);

  LS.el = (type, label, extra) => Object.assign({ id: LS.uid('d'), type, label: label || '' }, extra || {});
  LS.par = (...branches) => ({ id: LS.uid('p'), type: 'PAR', branches });
  LS.rung = (items, comment) => ({ id: LS.uid('r'), comment: comment || '', items });

  LS.esc = (t) => String(t).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Is this item (or anything inside it) a coil or light?
  LS.isLoad = (it) => it.type === 'PAR'
    ? it.branches.some((b) => b.some(LS.isLoad))
    : (LS.DEVICES[it.type] || {}).kind === 'load';

  // Visit every device in a list of items, including inside branches
  LS.walk = (items, fn) => items.forEach((it) =>
    it.type === 'PAR' ? it.branches.forEach((b) => LS.walk(b, fn)) : fn(it));

  LS.allDevices = (c) => {
    const out = [];
    c.rungs.forEach((r, i) => LS.walk(r.items, (el) => out.push({ el, rung: i })));
    return out;
  };

  // Cross-reference: for each label, which rungs have its contacts (NO / NC)
  LS.crossRefs = (c) => {
    const map = {};
    LS.allDevices(c).forEach(({ el, rung }) => {
      const ref = LS.DEVICES[el.type].ref;
      if (!ref || !el.label) return;
      (map[el.label] = map[el.label] || []).push({ rung: rung + 1, nc: el.type === 'NC' || el.type === 'TNC', timed: ref === 'timer' });
    });
    Object.values(map).forEach((l) => l.sort((a, b) => a.rung - b.rung));
    return map;
  };

  // Visit every parallel block
  LS.walkPars = (items, fn) => items.forEach((it) => {
    if (it.type === 'PAR') { fn(it); it.branches.forEach((b) => LS.walkPars(b, fn)); }
  });

  /* ---------- editing helpers ----------
     A "ref" names one series list: {rung: rungId} is a rung's main line,
     {par: parId, b: n} is branch n of a parallel block. */
  LS.locate = (c, id) => {
    let found = null;
    const visit = (arr, ref, ri) => arr.forEach((it, i) => {
      if (found) return;
      if (it.id === id) { found = { arr, ref, index: i, item: it, rung: ri }; return; }
      if (it.type === 'PAR') it.branches.forEach((b, k) => visit(b, { par: it.id, b: k }, ri));
    });
    c.rungs.forEach((r, ri) => { if (!found) visit(r.items, { rung: r.id }, ri); });
    return found;
  };

  LS.seriesOf = (c, ref) => {
    if (!ref) return null;
    if (ref.rung) { const r = c.rungs.find((x) => x.id === ref.rung); return r ? r.items : null; }
    const p = LS.locate(c, ref.par);
    return p && p.item.branches ? p.item.branches[ref.b] || null : null;
  };

  // Tidy up after an edit: a parallel block with one branch becomes plain series,
  // and a block whose branches are all empty disappears.
  LS.normalize = (c) => {
    const fix = (arr) => {
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        if (it.type !== 'PAR') continue;
        it.branches.forEach(fix);
        if (!it.branches.length || it.branches.every((b) => !b.length)) { arr.splice(i, 1); i--; }
        else if (it.branches.length === 1) { arr.splice(i, 1, ...it.branches[0]); i--; }
      }
    };
    c.rungs.forEach((r) => fix(r.items));
  };

  // All device ids inside a list of items (for highlighting a selection)
  LS.deviceIds = (items) => { const ids = []; LS.walk(items, (el) => ids.push(el.id)); return ids; };

  // The gate this circuit drives, if any: coils marked "opens gate" / "closes gate"
  LS.GATE_TRAVEL = 12;
  LS.OBST_POS = 0.6;
  LS.LOCKED_ROTOR_TRIP = 4;          // seconds a stalled motor runs before the overload trips                 // where a car in the opening meets a closing gate (0 = closed)
  LS.gateOf = (c) => {
    let open = null, close = null, ol = null;
    LS.allDevices(c).forEach(({ el }) => {
      if (el.type === 'OL' && el.label && !ol) ol = el.label;
      if (el.type !== 'COIL' || !el.label) return;
      if (el.drive === 'open' && !open) open = el.label;
      if (el.drive === 'close' && !close) close = el.label;
    });
    if (!open && !close) return null;
    const t = +c.gateTravel;
    return { open, close, ol, travel: t >= 1 && t <= 120 ? t : LS.GATE_TRAVEL };
  };

  // The wet well this circuit pumps, if any: coils marked "runs pump 1" / "runs pump 2"
  LS.wellOf = (c) => {
    const pumps = {};
    LS.allDevices(c).forEach(({ el }) => { if (el.type === 'COIL' && el.label && (el.pump === 1 || el.pump === 2) && !pumps[el.pump]) pumps[el.pump] = el.label; });
    if (!pumps[1] && !pumps[2]) return null;
    const w = c.well || {};
    return { pumps, fault: w.fault || '' };
  };
  LS.WELL_FT = 12;                  // well depth shown in feet (made up)
  LS.PUMP_GPM = 400;                // each pump
  LS.GPM_PER_PCT = 50;              // 50 gpm of net flow moves the level 1% a second (sped up)
  LS.WELL_FAULTS = [['p1clog', 'Pump 1 runs but moves no water (clogged or air-bound)'], ['p2clog', 'Pump 2 runs but moves no water (clogged or air-bound)']];

  LS.newCircuit = () => ({ name: 'My circuit', rungs: [LS.rung([])] });

  // Problems the user should know about before (or while) running
  LS.check = (c) => {
    const out = [];
    const devs = LS.allDevices(c);
    const coils = {}, timers = {};
    devs.forEach(({ el, rung }) => {
      const d = LS.DEVICES[el.type];
      if (d.kind === 'load') {
        if (!el.label.trim()) out.push(`A ${d.name.toLowerCase()} on rung ${rung + 1} has no label.`);
        else if (d.coil) (coils[el.label] = coils[el.label] || []).push(rung + 1);
        if (el.type === 'TON') {
          if (el.label.trim()) timers[el.label] = true;
          if (!(+el.preset > 0)) out.push(`Timer ${el.label || 'on rung ' + (rung + 1)} needs a preset time above 0 seconds.`);
        }
      }
      if (d.input && !el.label.trim()) out.push(`A ${d.name.toLowerCase()} on rung ${rung + 1} has no label.`);
    });
    devs.forEach(({ el, rung }) => {
      const ref = LS.DEVICES[el.type].ref;
      if (!ref) return;
      if (!el.label.trim()) out.push(`A contact on rung ${rung + 1} has no label.`);
      else if (ref === 'coil' && !coils[el.label]) out.push(`Contact ${el.label} on rung ${rung + 1} has no matching coil, so it will never change state.`);
      else if (ref === 'timer' && !timers[el.label]) out.push(`Timed contact ${el.label} on rung ${rung + 1} has no matching timer (TON) coil, so it will never change state.`);
    });
    Object.entries(coils).forEach(([lab, rungs]) => {
      if (rungs.length > 1) out.push(`Coil ${lab} is used on more than one rung (${rungs.join(', ')}). Use one coil per label and add contacts instead.`);
    });
    devs.forEach(({ el, rung }) => {
      if (el.fault && LS.validFault && LS.validFault(el.type, el.fault))
        out.push(`Practice fault on ${el.label || 'a device'} (rung ${rung + 1}): ${LS.faultName(el.type, el.fault).toLowerCase()}. Remove it in edit mode when you are done.`);
    });
    const drives = { open: new Set(), close: new Set() };
    devs.forEach(({ el }) => { if (el.type === 'COIL' && el.drive && el.label) drives[el.drive].add(el.label); });
    ['open', 'close'].forEach((k) => {
      if (drives[k].size > 1) out.push(`More than one coil is set to ${k} the gate (${[...drives[k]].join(', ')}). Only ${[...drives[k]][0]} will move it.`);
    });
    if (LS.detectorsOf) Object.values(LS.detectorsOf(c)).forEach((d) => {
      Object.entries(d.loopFaults).forEach(([n, f]) => { if (d.loops.includes(n))
        out.push(`Practice fault on loop ${n} (detector ${d.label}): ${f === 'open' ? 'broken loop wire' : 'shorted loop'}. Remove it in edit mode when you are done.`); });
    });
    const eyes = new Set(devs.filter(({ el }) => el.type.startsWith('PE_')).map(({ el }) => el.label));
    devs.forEach(({ el, rung }) => {
      if (LS.DEVICES[el.type].monitor && el.label && !eyes.has(el.label))
        out.push(`Monitor contact ${el.label} on rung ${rung + 1} has no photo-eye with that label, so it always reads a fault.`);
    });
    const wl = LS.wellOf(c);
    if (wl && wl.fault) out.push(`Practice fault in the wet well: ${(LS.WELL_FAULTS.find((x) => x[0] === wl.fault) || [, wl.fault])[1].toLowerCase()}. Remove it in edit mode when you are done.`);
    const pw = LS.powerOf && LS.powerOf(c);
    if (pw && pw.fault) out.push(`Practice fault in the motor power circuit: ${(LS.powerFaults(pw.type).find((x) => x[0] === pw.fault) || [, pw.fault])[1].toLowerCase()}. Remove it in edit mode when you are done.`);
    if (c.fuseFault === 'blown') out.push('Practice fault: fuse FU1 is blown. Remove it in edit mode when you are done.');
    c.rungs.forEach((r, i) => {
      let open = false;
      LS.walkPars(r.items, (p) => { if (p.branches.some((b) => !b.length)) open = true; });
      if (open) out.push(`Rung ${i + 1} has an empty branch. It stays open until you put a device on it.`);
      if (!r.items.length) out.push(`Rung ${i + 1} is empty.`);
      else if (!r.items.some(LS.isLoad)) out.push(`Rung ${i + 1} has no coil or light. If its contacts close, L1 shorts straight to L2.`);
    });
    return out;
  };
})(window.LS = window.LS || {});
