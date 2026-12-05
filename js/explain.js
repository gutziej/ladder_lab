/* explain.js — the "Why?" helper. Answers "why is this coil (or light, or
   contact) on or off?" in plain words, straight from the simulator.

   For a load it walks the rung like an electrician with a print:
   from L1 to the load's left side, and from its right side to L2.
   Every contact on the way says whether it is closed or open and WHY. */
(function (LS) {
  const E = LS.esc;
  const ft = (pct) => (pct / 100 * LS.WELL_FT).toFixed(1);

  // Where is the coil (or timer, alternator) that this label follows?
  function coilRung(c, label, timer) {
    const x = LS.allDevices(c).find(({ el }) => el.label === label && (timer ? el.type === 'TON' : LS.DEVICES[el.type].coil));
    return x ? { rung: x.rung + 1, type: x.el.type } : null;
  }
  // Practice fault on this device (for sensors: on any block of the same sensor)
  function faultOf(c, sim, el) {
    const F = sim.faults || {};
    if (F[el.id]) return LS.faultName(el.type, F[el.id]);
    if (LS.DEVICES[el.type].sense) {
      const x = LS.allDevices(c).find((d) => d.el.label === el.label && F[d.el.id]);
      if (x) return LS.faultName(x.el.type, F[x.el.id]);
    }
    return '';
  }

  // One contact: closed or open, and the reason in plain words
  function contactReason(c, sim, el) {
    const s = sim.s, v = sim.view, lab = el.label || '?', d = LS.DEVICES[el.type];
    const closed = !!v.closed[el.id];
    let why = '';
    const cr = (t) => { const r = coilRung(c, lab, t); return r ? ` (rung ${r.rung})` : ' (no coil with this label!)'; };
    switch (el.type) {
      case 'NO': case 'NC': {
        const r = coilRung(c, lab);
        if (r && r.type === 'ALT') why = `alternator ${lab}${cr()} is in position ${s.coils[lab] ? 'B' : 'A'}`;
        else why = `coil ${lab}${cr()} is ${s.coils[lab] ? 'ON' : 'OFF'}`;
        break;
      }
      case 'TNO': case 'TNC': {
        const t = s.timers[lab];
        why = !t || (!t.acc && !t.done) ? `timer ${lab}${cr(true)} is not energized` + (el.type === 'TNO' ? ', so it is not timing' : '')
          : t.done ? `timer ${lab} has timed out (${(+t.pre).toFixed(1)} s)` : `timer ${lab} is timing: ${t.acc.toFixed(1)} of ${(+t.pre).toFixed(1)} s`;
        break;
      }
      case 'PB_NO': case 'PB_NC': why = s.inputs[lab] ? 'the button is pressed' : 'the button is not pressed'; break;
      case 'SS': why = `the selector is ${s.switches[lab] ? 'ON' : 'OFF'}`; break;
      case 'OL': why = s.tripped[lab] ? 'the overload is TRIPPED (tap Reset)' : 'the overload is not tripped'; break;
      case 'HOA_H': case 'HOA_A': why = `${lab} is in ${{ H: 'HAND', O: 'OFF', A: 'AUTO' }[s.hoa[lab] || 'A']}`; break;
      case 'EM_NO': case 'EM_NC': {
        const ok = el.type === 'EM_NO' ? closed : !closed;
        why = ok ? `photo-eye ${lab} passes the board’s monitor check` : `photo-eye ${lab} FAILS the monitor check (missing, failed or jumpered)`;
        break;
      }
      default:
        if (d.sense) {
          const a = !!v.act[el.id];
          if (d.sensor === 'limit') why = s.gate.has ? `the gate is ${a ? '' : 'not '}${el.pos === 'closed' ? 'fully closed' : 'fully open'}` : `the limit is ${a ? '' : 'not '}tripped`;
          else if (d.sensor === 'eye') why = a ? 'the beam is blocked' : 'the beam is clear';
          else if (d.sensor === 'float') why = s.well.has ? `the float is ${a ? 'up' : 'down'}: water is ${ft(s.well.level)} ft, float is set at ${ft(+el.level || 50)} ft` : `the float is ${a ? 'up' : 'down'}`;
          else if (d.sensor === 'ies') why = a ? 'the gate is pushing on something (motor stalled)' : 'the gate is not stalled';
          else if (d.sensor === 'press') why = `pressure is ${a ? 'at or above' : 'below'} its ${el.psi ?? 40} psi setpoint`;
          else if (d.sensor === 'flow') why = a ? 'water is flowing past the paddle' : 'there is no flow';
          else if (d.sensor === 'valve') why = `the valve is ${a ? '' : 'not '}${el.pos === 'closed' ? 'fully closed' : 'fully open'}`;
          else if (d.sensor === 'temp') why = a ? 'the motor is hot (thermostat tripped)' : 'the motor is cool';
          else if (d.sensor === 'phase') why = a ? 'a phase is lost or out of balance' : 'all three phases are good';
          else if (d.sensor === 'leak') {
            const rel = s.mld && lab in s.mld;
            why = rel && !s.mld[lab] ? `leak relay ${lab} has NO POWER, so it cannot report a leak${s.field[lab] ? ' (and there IS water in the seal)' : ''}`
              : a ? 'the probe senses water in the motor seal or conduit' : 'the probe is dry';
          }
          else if (d.sensor === 'loop') {
            const dt = s.det[lab];
            why = !dt ? 'no detector with this label'
              : dt.fault ? `detector ${lab}: FAULT (${dt.fault}), fail-${LS.detectorsOf(c)[lab].fail} so it ${dt.call ? 'calls' : 'does not call'}`
              : dt.call ? `detector ${lab} sees a car` : `detector ${lab} sees no car`;
          }
        }
    }
    const f = faultOf(c, sim, el);
    if (f) why += `. Practice fault: ${f.toLowerCase()}`;
    return { closed, text: `${d.name.replace(/ \(.*\)$/, '')} ${lab}: ${closed ? 'CLOSED' : 'OPEN'}, because ${why}.` };
  }

  /* Evaluate a series list. Returns {ok, lines:[{t, ok, depth}], block:[ids], path:[ids]} */
  function series(c, sim, items, depth, target) {
    const out = { ok: true, lines: [], block: [], path: [] };
    for (const it of items) {
      const r = item(c, sim, it, depth, target);
      out.lines.push(...r.lines);
      if (r.ok) out.path.push(...r.path); else { out.ok = false; out.block.push(...r.block); }
    }
    return out;
  }
  function item(c, sim, it, depth, target) {
    if (it.type === 'PAR') {
      const br = it.branches.map((b) => series(c, sim, b, depth + 1, target));
      const k = br.findIndex((b) => b.ok);
      if (k >= 0) {
        return { ok: true, block: [], path: br[k].path,
          lines: [{ t: `Parallel branches: closed through ${br[k].path.length ? 'this branch:' : 'an empty branch'}`, ok: true, depth }, ...br[k].lines] };
      }
      const lines = [{ t: 'Parallel branches: NONE is closed. One of these needs to close:', ok: false, depth }];
      br.forEach((b, i) => {
        lines.push({ t: `Branch ${i + 1}:`, ok: false, depth: depth + 1, head: true });
        lines.push(...b.lines.filter((l) => !l.ok).map((l) => ({ ...l, depth: l.depth + 1 })));
      });
      return { ok: false, lines, block: br.flatMap((b) => b.block), path: [] };
    }
    const d = LS.DEVICES[it.type];
    if (d.kind === 'load') {
      return { ok: false, block: [it.id], path: [],
        lines: [{ t: `${it.label || 'A load'} is another coil or light IN SERIES. Loads must be wired in parallel, each with its own path to L2.`, ok: false, depth }] };
    }
    const r = contactReason(c, sim, it);
    return { ok: r.closed, block: r.closed ? [] : [it.id], path: r.closed ? [it.id] : [], lines: [{ t: r.text, ok: r.closed, depth }] };
  }

  /* Main entry: explain device `id`. Returns {title, ok, intro, lines, block, path} */
  LS.explain = (c, sim, id) => {
    const s = sim.s, v = sim.view;
    if (id === LS.FUSE_ID) {
      const ok = sim.fuseOK();
      return { title: `Fuse FU1 is ${ok ? 'OK' : 'BLOWN'}`, ok, lines: [], block: ok ? [] : [id], path: ok ? [id] : [],
        intro: ok ? 'It feeds the whole L1 rail.' : (s.shortRung != null ? `A short on rung ${s.shortRung + 1} blew it. Fix the rung, then Replace fuse.` : 'It is blown (practice fault). Nothing on the ladder gets power.') };
    }
    const loc = LS.locate(c, id);
    if (!loc) return null;
    const el = loc.item, d = LS.DEVICES[el.type];
    if (d.kind === 'contact') {
      const r = contactReason(c, sim, el);
      const tip = d.ref === 'coil' ? ` Tap coil ${el.label} to see why it is ${s.coils[el.label] ? 'ON' : 'OFF'}.` : d.ref === 'timer' ? ` Tap timer ${el.label} to see why.` : '';
      return { title: `${el.label} on rung ${loc.rung + 1} is ${r.closed ? 'CLOSED' : 'OPEN'}`, ok: r.closed, intro: r.text + tip,
        lines: [], block: r.closed ? [] : [id], path: r.closed ? [id] : [] };
    }

    // A load: power first, then the two sides of the rung
    const on = !!v.on[id], name = `${el.label || d.name}`;
    const title = `${name} (rung ${loc.rung + 1}) is ${on ? 'ON' : 'OFF'}`;
    if (s.power && s.power.cbTripped) return { title, ok: false, intro: 'Breaker CB1 is tripped, so the control transformer has no power and nothing on the ladder can be ON.', lines: [], block: [], path: [] };
    if (!sim.fuseOK()) return { title, ok: false, intro: 'Fuse FU1 is blown, so the L1 rail is dead and nothing on the ladder can be ON.', lines: [], block: [LS.FUSE_ID], path: [] };
    if (v.shorts.has(loc.rung)) return { title, ok: false, intro: 'This rung shorts L1 straight to L2 (no load in the path), which blows the fuse.', lines: [], block: [], path: [] };

    // the chain of series lists around the load, inner to outer
    const levels = [];
    let cur = loc;
    while (cur) { levels.push(cur); cur = cur.ref.par ? LS.locate(c, cur.ref.par) : null; }
    const leftItems = [...levels].reverse().flatMap((l) => l.arr.slice(0, l.index));
    const rightItems = levels.flatMap((l) => l.arr.slice(l.index + 1));
    const L = series(c, sim, leftItems, 1, id), R = series(c, sim, rightItems, 1, id);
    const lines = [];
    lines.push({ t: 'L1 side (from L1 to its left terminal):', ok: L.ok, depth: 0, head: true });
    lines.push(...(leftItems.length ? L.lines : [{ t: 'Wired straight to L1.', ok: true, depth: 1 }]));
    lines.push({ t: 'L2 side (from its right terminal to L2):', ok: R.ok, depth: 0, head: true });
    lines.push(...(rightItems.length ? R.lines : [{ t: 'Wired straight to L2.', ok: true, depth: 1 }]));

    let intro;
    const f = (sim.faults || {})[id];
    if (on) intro = `Both sides have a closed path, so current flows from L1 through ${name} to L2.`;
    else if (L.ok && R.ok && f) intro = `Both sides are closed, but ${name} itself has a practice fault: ${LS.faultName(el.type, f).toLowerCase()}. With the meter you would read full voltage across it.`;
    else if (L.ok && R.ok) intro = `Both sides look closed. Something else is in the way (a short, or another load in series).`;
    else intro = `To be ON, ${name} needs a closed path on BOTH sides. ${!L.ok && !R.ok ? 'Both sides are' : !L.ok ? 'The L1 side is' : 'The L2 side is'} open. Look for the red OPEN lines:`;

    // extra facts for special loads
    if (el.type === 'TON') {
      const t = s.timers[el.label];
      if (t) lines.push({ t: t.done ? `Timer has timed out (${(+t.pre).toFixed(1)} s). Its timed contacts have changed state.` : on ? `Timing: ${t.acc.toFixed(1)} of ${(+t.pre).toFixed(1)} s. It resets to 0 if it loses power.` : 'Not energized, so it stays at 0.', ok: true, depth: 0 });
    }
    if (el.type === 'ALT') lines.push({ t: `Alternator is in position ${s.alt[el.label] ? 'B' : 'A'}. It flips each time its coil drops out.`, ok: true, depth: 0 });
    if (el.type === 'COIL' && el.drive && s.gate.has) lines.push({ t: `${name} ${el.drive === 'open' ? 'opens' : 'closes'} the gate.`, ok: true, depth: 0 });
    if (el.type === 'COIL' && el.pump && s.well.has) lines.push({ t: `${name} runs pump ${el.pump}.`, ok: true, depth: 0 });
    return { title, ok: on, intro, lines, block: on ? [] : [...L.block, ...R.block], path: on ? [...L.path, id, ...R.path] : [...L.path, ...R.path] };
  };

  LS.explainHTML = (x) => !x ? '<p>Tap a coil, light, timer or contact.</p>'
    : `<p class="wtitle ${x.ok ? 'ok' : 'bad'}">${E(x.title)}</p><p>${E(x.intro)}</p>` +
      (x.lines.length ? `<ul class="wlist">` + x.lines.map((l) =>
        `<li class="${l.head ? 'head' : l.ok ? 'ok' : 'bad'}" style="margin-left:${l.depth * 14}px">${E(l.t)}</li>`).join('') + `</ul>` : '');
})(window.LS = window.LS || {});
