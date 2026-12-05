/* power.js — the gate motor's POWER circuit (the high-voltage side).

   The ladder is the control circuit. When a circuit moves a gate it can
   also say how the motor is fed (circuit.power):
     { type: '3ph208' | '1ph120' | '1ph240', ctrl: 120 | 24, fault: '' }

   Each power type lists its line conductors, the motor leads, and which
   line each contactor pole connects to which lead. The simulator closes
   the poles of the open contactor (MO) and close contactor (MC), then
   asks the motor what it does: turn one way, turn the other, hum, or nothing.
   Two lines joined on one lead is a short: breaker CB1 trips. */
(function (LS) {
  const PT = {
    '3ph208': {
      name: '208 V three-phase', volts: '208 V L–L', lines: ['L1', 'L2', 'L3'], live: ['L1', 'L2', 'L3'],
      outs: ['T1', 'T2', 'T3'],
      poles: { O: [['L1', 'T1'], ['L2', 'T2'], ['L3', 'T3']], C: [['L3', 'T1'], ['L2', 'T2'], ['L1', 'T3']] },
      note: 'Reversing: the close contactor swaps L1 and L3.',
      faults: [['phase', 'Lost phase L3 (upstream fuse or wire)'], ['poleO', 'Burned pole on open contactor (L3)'], ['poleC', 'Burned pole on close contactor (L1)']],
      burned: { poleO: ['O', 2], poleC: ['C', 2] },
      motor(at, f) {
        const live = at.filter((x) => x).length;
        if (live === 3 && new Set(at).size === 3) {
          const order = at.map((l) => +l[1]);           // which line feeds T1, T2, T3
          const even = (order[0] === 1 && order[1] === 2) || (order[0] === 2 && order[1] === 3) || (order[0] === 3 && order[1] === 1);
          return { dir: even ? 1 : -1, text: even ? 'Turning: OPEN direction' : 'Turning: CLOSE direction' };
        }
        if (live >= 2) return { hum: true, text: 'Humming, won’t turn (single-phasing)' };
        return { text: live ? 'No torque (only one lead live)' : 'Off' };
      }
    },
    '1ph120': {
      name: '120 V single-phase (PSC motor)', volts: '120 V L–N', lines: ['L1', 'N'], live: ['L1'],
      outs: ['A', 'B'],
      poles: { O: [['L1', 'A']], C: [['L1', 'B']] },
      common: 'N',
      note: 'Reversing: each contactor feeds a different winding. The run capacitor shifts the other one.',
      faults: [['cap', 'Bad run capacitor'], ['poleO', 'Burned pole on open contactor'], ['poleC', 'Burned pole on close contactor']],
      burned: { poleO: ['O', 0], poleC: ['C', 0] },
      motor(at, f) {
        const a = !!at[0], b = !!at[1];
        if (a && b) return { hum: true, text: 'Humming: both windings fed (capacitor bypassed)' };
        if ((a || b) && f === 'cap') return { hum: true, text: 'Humming, won’t start (bad capacitor)' };
        if (a) return { dir: 1, text: 'Turning: OPEN direction' };
        if (b) return { dir: -1, text: 'Turning: CLOSE direction' };
        return { text: 'Off' };
      }
    },
    '1ph240': {
      name: '240 V single-phase (capacitor-start)', volts: '240 V L–L', lines: ['L1', 'L2'], live: ['L1', 'L2'],
      outs: ['T1', 'T4', 'T5', 'T8'],
      poles: { O: [['L1', 'T1'], ['L2', 'T4'], ['L1', 'T5'], ['L2', 'T8']], C: [['L1', 'T1'], ['L2', 'T4'], ['L2', 'T5'], ['L1', 'T8']] },
      note: 'Run winding T1–T4. Reversing: the contactors swap the start winding leads T5 and T8.',
      faults: [['cap', 'Bad start capacitor'], ['poleO', 'Burned pole on open contactor (T5)'], ['poleC', 'Burned pole on close contactor (T5)']],
      burned: { poleO: ['O', 2], poleC: ['C', 2] },
      motor(at, f) {
        const run = at[0] === 'L1' && at[1] === 'L2';
        const start = at[2] && at[3] && at[2] !== at[3] && f !== 'cap';
        if (run && start) return at[2] === 'L1' ? { dir: 1, text: 'Turning: OPEN direction' } : { dir: -1, text: 'Turning: CLOSE direction' };
        if (run) return { hum: true, text: 'Humming, won’t start (no start winding)' };
        return { text: 'Off' };
      }
    }
  };
  LS.POWER_TYPES = PT;
  LS.POWER_ID = '__PWR';
  LS.powerOf = (c) => (LS.gateOf(c) && c.power && PT[c.power.type]) ? c.power : null;
  LS.ctrlVolts = (c) => { const p = LS.powerOf(c); return p && +p.ctrl === 24 ? 24 : 120; };
  LS.powerFaults = (type) => (PT[type] ? PT[type].faults : []);
  LS.LOCKED_ROTOR_TRIP = LS.LOCKED_ROTOR_TRIP || 4;          // seconds of humming before the overload trips

  /* One power step, after the ladder scan. Returns {dir, hum, text, at, closed, short}. */
  LS.powerStep = (sim, dt) => {
    const s = sim.s, g = s.gate, p = LS.powerOf(sim.c);
    if (!p) return null;
    const T = PT[p.type], f = sim.powerFault || '';
    const lineLive = (l) => !s.power.cbTripped && T.live.includes(l) && !(f === 'phase' && l === 'L3');
    const on = { O: !!s.coils[g.open], C: !!s.coils[g.close] };
    const closed = { O: T.poles.O.map(() => on.O), C: T.poles.C.map(() => on.C) };
    const b = T.burned[f];
    if (b) closed[b[0]][b[1]] = false;
    // which lines reach each motor lead
    const feeds = T.outs.map(() => new Set());
    ['O', 'C'].forEach((k) => T.poles[k].forEach(([l, o], i) => {
      if (closed[k][i] && !s.power.cbTripped && T.live.includes(l)) feeds[T.outs.indexOf(o)].add(l);
    }));
    const short = feeds.some((x) => x.size > 1);
    if (short) {                                      // phase-to-phase through two contactors
      s.power.cbTripped = true;
      s.power.why = 'short';
    }
    const at = feeds.map((x) => { const l = [...x][0]; return l && lineLive(l) ? l : null; });
    const m = short ? { text: 'SHORT: breaker CB1 tripped' } : T.motor(at, f);
    // A stalled (humming) motor draws locked-rotor current: the overload trips
    s.power.hum = m.hum ? (s.power.hum || 0) + dt : 0;
    if (m.hum && s.power.hum >= LS.LOCKED_ROTOR_TRIP && g.ol) s.tripped[g.ol] = true;
    return { ...m, at, closed, short, lineLive };
  };

  /* ---------- the drawing ---------- */
  const line = (x1, y1, x2, y2, cls) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls || 'pw'}"/>`;

  LS.PowerView = class {
    constructor(el) { this.el = el; }

    build(circuit) {
      const p = LS.powerOf(circuit);
      this.p = p;
      if (!p) { this.el.hidden = true; this.el.innerHTML = ''; return; }
      this.el.hidden = false;
      const T = PT[p.type], g = LS.gateOf(circuit), E = LS.esc;
      const nl = T.lines.length, no = T.outs.length;
      const LY = (i) => 46 + i * 13, ly2 = LY(nl - 1);
      const CY = ly2 + 34;                                  // contactor contacts
      const OY = (i) => ly2 + 66 + i * 13, oy2 = OY(no - 1);
      const MX = 150, MY = oy2 + 62, H = MY + 44;
      const dropX = (i) => MX - (no - 1) * 13 + i * 26;
      let s = `<svg viewBox="0 0 300 ${H}" class="pwr" role="img" aria-label="Gate motor power circuit">`;
      s += `<text class="ptitle" x="6" y="14">${E(T.name)}</text>`;
      // incoming lines, breaker CB1, buses
      T.lines.forEach((l, i) => {
        const y = LY(i), isN = !T.live.includes(l);
        s += `<text class="plbl" x="4" y="${y + 4}">${l}</text>`;
        if (isN) s += line(22, y, 288, y, `pw bus n`) ;
        else s += line(22, y, 40, y, 'pw src') + `<path class="pw cb l-${l}" d="M40 ${y}L56 ${y - 7}"/>` + line(56, y, 288, y, `pw bus l-${l}`);
      });
      s += `<text class="plbl" x="48" y="${LY(0) - 12}" text-anchor="middle">CB1</text>`;
      s += `<text class="cbflag" x="48" y="${ly2 + 18}" text-anchor="middle">TRIPPED</text>`;
      // control transformer
      const l2c = T.live.includes(T.lines[1]) ? `l-${T.lines[1]}` : 'n';
      s += `<g class="xf"><circle class="dot" cx="246" cy="${LY(0)}" r="2.4"/><circle class="dot" cx="260" cy="${LY(1)}" r="2.4"/>` +
        line(246, LY(0), 246, 30, `pw l-${T.lines[0]}`) + line(260, LY(1), 260, 30, `pw ${l2c}`) +
        `<rect class="xfbox" x="238" y="18" width="30" height="12" rx="2"/><text class="plbl" x="253" y="27" text-anchor="middle">CT</text>` +
        `<text class="psub" x="296" y="12" text-anchor="end">to X1 / X2</text></g>`;
      // contactor poles
      ['O', 'C'].forEach((k) => {
        const x0 = k === 'O' ? 80 : 170, lab = k === 'O' ? g.open : g.close;
        s += `<text class="plbl cn" x="${x0 - 9}" y="${CY + 4}" text-anchor="end">${E(lab || (k === 'O' ? 'MO' : 'MC'))}</text>`;
        T.poles[k].forEach(([l, o], i) => {
          const x = x0 + i * 22, y1 = LY(T.lines.indexOf(l)), y2 = OY(T.outs.indexOf(o));
          s += `<g class="pole" data-k="${k}" data-i="${i}">` +
            `<circle class="dot" cx="${x}" cy="${y1}" r="2.4"/>` + line(x, y1, x, CY - 6, `pw up l-${l}`) +
            line(x - 5, CY - 6, x + 5, CY - 6, 'pwc') + line(x - 5, CY + 6, x + 5, CY + 6, 'pwc') +
            line(x, CY - 6, x, CY + 6, 'pw bridge') +
            line(x, CY + 6, x, y2, 'pw dn') + `<circle class="dot" cx="${x}" cy="${y2}" r="2.4"/></g>`;
        });
      });
      // motor leads, overloads, motor
      T.outs.forEach((o, i) => {
        const y = OY(i), x = dropX(i);
        s += `<text class="plbl" x="4" y="${y + 4}">${o}</text>` + line(70, y, 236, y, `pw obus o-${i}`) +
          `<circle class="dot" cx="${x}" cy="${y}" r="2.4"/>` + line(x, y, x, MY - 22, `pw obus o-${i}`) +
          (p.type === '3ph208' ? `<path class="pwc heater" d="M${x - 4} ${oy2 + 14}h4v6h4v-6h4" transform="translate(-2 0)"/>` : '');
      });
      if (p.type === '3ph208') s += `<text class="plbl" x="${dropX(no - 1) + 12}" y="${oy2 + 22}">OL</text>`;
      if (p.type === '1ph120') {                           // run capacitor between A and B, common to N
        const ya = MY - 36;
        s += line(dropX(0), ya, MX - 5, ya, 'pwc') + line(MX + 5, ya, dropX(1), ya, 'pwc') +
          line(MX - 5, ya - 7, MX - 5, ya + 7, 'pwc') + line(MX + 5, ya - 7, MX + 5, ya + 7, 'pwc') +
          `<text class="plbl" x="${MX}" y="${ya - 10}" text-anchor="middle">RUN CAP</text>` +
          `<path class="pw bus n" d="M288 ${LY(1)}V${MY}H${MX + 23}"/>` +
          `<text class="plbl" x="${MX + 30}" y="${MY - 4}">common</text>`;
      }
      if (p.type === '1ph240') s += `<text class="plbl" x="${MX + 26}" y="${MY + 4}">start cap + switch inside</text>`;
      s += `<circle class="motor" cx="${MX}" cy="${MY}" r="22"/><text class="mtxt" x="${MX}" y="${MY + 5}" text-anchor="middle">MTR</text>` +
        `<path class="rot cw" d="M${MX - 13} ${MY - 30}a16 16 0 0 1 26 0l-3 -6m3 6l-7 1"/>` +
        `<path class="rot ccw" d="M${MX + 13} ${MY - 30}a16 16 0 0 0 -26 0l3 -6m-3 6l7 1"/>`;
      s += `</svg><div class="pstat"><b class="mstate">Off</b><span class="pvolt">${E(T.volts)} · control ${LS.ctrlVolts(circuit)} VAC</span></div>` +
        `<p class="pnote">${E(T.note)}</p>`;
      const wasOpen = this.el.querySelector('details') ? this.el.querySelector('details').open : !matchMedia('(max-width: 900px)').matches;
      this.el.innerHTML = `<details${wasOpen ? ' open' : ''}><summary>Gate motor power circuit <span class="psum"></span></summary>` + s + `</details>`;
      this.sum = this.el.querySelector('.psum');
      this.svg = this.el.querySelector('svg');
      this.T = T;
    }

    update(sim, running) {
      if (!this.p) return;
      const r = running ? sim.view.power : null, T = this.T, s = sim.s;
      const tripped = running && s.power.cbTripped;
      this.svg.classList.toggle('cbtripped', !!tripped);
      this.svg.querySelectorAll('.src').forEach((x) => x.classList.toggle('hot', running));
      T.lines.forEach((l) => {
        const hot = !!(r && r.lineLive(l));
        this.svg.querySelectorAll(`.l-${l}`).forEach((x) => x.classList.toggle('hot', hot));
      });
      this.svg.querySelectorAll('.pole').forEach((g) => {
        const c = !!(r && r.closed[g.dataset.k][+g.dataset.i]);
        g.classList.toggle('closed', c);
        const [l, o] = T.poles[g.dataset.k][+g.dataset.i];
        g.querySelector('.dn').classList.toggle('hot', c && !!(r && r.lineLive(l)));
      });
      T.outs.forEach((o, i) => this.svg.querySelectorAll(`.o-${i}`).forEach((x) => x.classList.toggle('hot', !!(r && r.at[i]))));
      const dir = r && r.dir;
      this.svg.querySelector('.cw').classList.toggle('show', dir === 1);
      this.svg.querySelector('.ccw').classList.toggle('show', dir === -1);
      this.svg.querySelector('.motor').classList.toggle('hum', !!(r && r.hum));
      this.svg.querySelector('.motor').classList.toggle('run', !!dir);
      const t = !running || !r ? 'Off' : tripped ? 'CB1 tripped: no power (control power is out too)' : r.text;
      const m = this.el.querySelector('.mstate');
      if (m.textContent !== t) { m.textContent = t; this.sum.textContent = '· ' + t; }
      m.className = 'mstate' + (tripped || (r && r.hum) ? ' bad' : dir ? ' run' : '');
    }
  };
})(window.LS = window.LS || {});
