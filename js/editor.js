/* editor.js — the edit panel and everything you can do to a circuit
   while it is stopped: select, insert, move, branch, label, delete.

   The editor never changes the circuit directly. It calls app.edit(fn),
   which saves an undo step, runs fn, tidies up, redraws and autosaves. */
(function (LS) {
  const E = LS.esc;

  // Symbols offered in the palette
  LS.PALETTE = [
    { group: 'Relays and controls', type: 'NO', name: 'NO contact' },
    { group: 'Relays and controls', type: 'NC', name: 'NC contact' },
    { group: 'Relays and controls', type: 'PB_NO', name: 'Push button NO (start)' },
    { group: 'Relays and controls', type: 'PB_NC', name: 'Push button NC (stop)' },
    { group: 'Relays and controls', type: 'SS', name: 'Selector switch (OFF/ON)' },
    { group: 'Relays and controls', type: 'OL', name: 'Overload (OL) contact' },
    { group: 'Relays and controls', type: 'COIL', name: 'Coil (M or CR)' },
    { group: 'Relays and controls', type: 'LIGHT', name: 'Pilot light' },
    { group: 'Relays and controls', type: 'TON', name: 'On-delay timer (TON)' },
    { group: 'Relays and controls', type: 'TNO', name: 'Timed NO (NOTC)' },
    { group: 'Relays and controls', type: 'TNC', name: 'Timed NC (NCTO)' },
    { group: 'Gate operators', type: 'LS_NO', name: 'Limit switch NO' },
    { group: 'Gate operators', type: 'LS_NC', name: 'Limit switch NC' },
    { group: 'Gate operators', type: 'PE_NO', name: 'Photo-eye NO (blocked = closed)' },
    { group: 'Gate operators', type: 'PE_NC', name: 'Photo-eye NC (blocked = open)' },
    { group: 'Gate operators', type: 'LD_NO', name: 'Loop detector NO (car = closed)' },
    { group: 'Gate operators', type: 'LD_NC', name: 'Loop detector NC (car = open)' },
    { group: 'Gate operators', type: 'DET', name: 'Loop detector power (external)' },
    { group: 'Gate operators', type: 'IES_NO', name: 'Obstruction sensor NO (stall)' },
    { group: 'Gate operators', type: 'IES_NC', name: 'Obstruction sensor NC (stall)' },
    { group: 'Gate operators', type: 'EM_NO', name: 'Eye monitor OK (MON)' },
    { group: 'Gate operators', type: 'EM_NC', name: 'Eye monitor fault (MON)' },
    { group: 'Lift stations', type: 'FS_NO', name: 'Float switch NO (rises = closed)' },
    { group: 'Lift stations', type: 'FS_NC', name: 'Float switch NC (rises = open)' },
    { group: 'Lift stations', type: 'HOA_H', name: 'HOA switch: HAND contact' },
    { group: 'Lift stations', type: 'HOA_A', name: 'HOA switch: AUTO contact' },
    { group: 'Lift stations', type: 'ALT', name: 'Alternator relay (ALT)' },
    { group: 'Water district', type: 'PS_NO', name: 'Pressure switch NO' },
    { group: 'Water district', type: 'PS_NC', name: 'Pressure switch NC' },
    { group: 'Water district', type: 'FLS_NO', name: 'Flow switch NO (flow = closed)' },
    { group: 'Water district', type: 'FLS_NC', name: 'Flow switch NC (flow = open)' },
    { group: 'Water district', type: 'ZS_NO', name: 'Valve micro switch NO' },
    { group: 'Water district', type: 'ZS_NC', name: 'Valve micro switch NC' },
    { group: 'Water district', type: 'TS_NC', name: 'Motor thermostat NC (hot = open)' },
    { group: 'Water district', type: 'TS_NO', name: 'Motor thermostat NO (hot = closed)' },
    { group: 'Water district', type: 'PMR_OK', name: 'Phase monitor OK contact' },
    { group: 'Water district', type: 'PMR_F', name: 'Phase monitor fault contact' },
    { group: 'Water district', type: 'LK_NO', name: 'Seal leak NO (leak = closed)' },
    { group: 'Water district', type: 'LK_NC', name: 'Seal leak NC (leak = open)' },
    { group: 'Water district', type: 'MLD', name: 'Seal leak relay power (MLD)' },
    { group: 'Water district', type: 'SOL', name: 'Solenoid valve (SV)' },
    { group: 'Water district', type: 'BELL', name: 'Alarm bell / horn' }
  ];
  const PB_COLORS = ['green', 'red', 'black', 'amber', 'blue'];
  const LENS = { R: 'Red', G: 'Green', A: 'Amber', B: 'Blue', W: 'White' };

  LS.Editor = class {
    constructor(app, panel) {
      this.app = app;
      this.panel = panel;
      this.sel = null;   // {kind:'items', ids:[...]} | {kind:'rung', id}
      this.ins = null;   // {ref, index} where the next symbol goes
      panel.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (b && !b.disabled) this.act(b.dataset.act, b.dataset.v);
      });
      panel.addEventListener('focusin', (e) => { if (e.target.matches('input,select')) this.app.snapshot(); });
      panel.addEventListener('input', (e) => this.field(e.target));
      panel.addEventListener('change', (e) => { if (e.target.matches('select')) this.field(e.target); });
      panel.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) e.target.blur(); });
    }

    get c() { return this.app.circuit; }

    /* ---------- what is selected ---------- */
    selected() {                               // the selected run of items, still valid?
      if (!this.sel || this.sel.kind !== 'items') return null;
      const first = LS.locate(this.c, this.sel.ids[0]);
      if (!first) return null;
      const n = this.sel.ids.length;
      const items = first.arr.slice(first.index, first.index + n);
      if (items.length !== n || items.some((it, k) => it.id !== this.sel.ids[k])) return null;
      return { ...first, n, items };
    }
    selectedRung() {
      if (!this.sel || this.sel.kind !== 'rung') return null;
      const i = this.c.rungs.findIndex((r) => r.id === this.sel.id);
      return i < 0 ? null : { i, rung: this.c.rungs[i] };
    }
    drawOpts() {
      const s = this.selected(), r = this.selectedRung();
      const ids = new Set(s ? LS.deviceIds(s.items) : []);
      if (this.sel && this.sel.kind === 'fuse') ids.add(LS.FUSE_ID);
      return { editing: true, sel: ids, rung: r ? r.rung.id : null };
    }
    validate() {
      if (this.sel && this.sel.kind !== 'fuse' && !this.selected() && !this.selectedRung()) this.sel = null;
      if (this.ins && !LS.seriesOf(this.c, this.ins.ref)) this.ins = null;
    }
    clear() { this.sel = null; this.ins = null; this.app.redraw(); }

    /* ---------- taps on the drawing (edit mode only) ---------- */
    tap(target) {
      const dev = target.closest('.dev'), slot = target.closest('.slot'), rn = target.closest('.rnhit');
      if (dev && dev.dataset.id === LS.FUSE_ID) {
        this.sel = this.sel && this.sel.kind === 'fuse' ? null : { kind: 'fuse' };
        this.ins = null;
      } else if (dev) {
        const same = this.sel && this.sel.kind === 'items' && this.sel.ids.length === 1 && this.sel.ids[0] === dev.dataset.id;
        this.sel = same ? null : { kind: 'items', ids: [dev.dataset.id] };
        this.ins = null;
      } else if (slot) {
        this.sel = null;
        this.ins = { ref: JSON.parse(slot.dataset.ref), index: 0, slot: true };
      } else if (rn) {
        const same = this.sel && this.sel.kind === 'rung' && this.sel.id === rn.dataset.rung;
        this.sel = same ? null : { kind: 'rung', id: rn.dataset.rung };
        this.ins = null;
      } else {
        this.sel = null; this.ins = null;
      }
      this.app.redraw();
    }

    /* ---------- default labels for new symbols ---------- */
    defaults(type) {
      const used = new Set(LS.allDevices(this.c).map((d) => d.el.label));
      const next = (p) => { let n = 1; while (used.has(p + n)) n++; return p + n; };
      const coils = LS.allDevices(this.c).filter((d) => LS.DEVICES[d.el.type].coil && d.el.label).map((d) => d.el.label);
      const timers = LS.allDevices(this.c).filter((d) => d.el.type === 'TON' && d.el.label).map((d) => d.el.label);
      switch (type) {
        case 'COIL': return { label: next('CR') };
        case 'TON': return { label: next('TR'), preset: 5 };
        case 'TNO': case 'TNC': return { label: timers.length ? timers[timers.length - 1] : '' };
        case 'SS': return { label: next('SS'), tag: '' };
        case 'LIGHT': return { label: next('PL'), color: 'R', tag: '' };
        case 'PB_NO': return { label: used.has('PB-START') ? next('PB') : 'PB-START', color: 'green', tag: '' };
        case 'PB_NC': return { label: used.has('PB-STOP') ? next('PB') : 'PB-STOP', color: 'red', tag: '' };
        case 'OL': return { label: next('OL') };
        case 'LS_NO': case 'LS_NC':
          return !used.has('LS-OPEN') ? { label: 'LS-OPEN', pos: 'open' }
            : !used.has('LS-CLOSE') ? { label: 'LS-CLOSE', pos: 'closed' } : { label: next('LS-'), pos: 'open' };
        case 'PE_NO': case 'PE_NC': return { label: used.has('PE-1') ? next('PE-') : 'PE-1' };
        case 'LD_NO': case 'LD_NC': return { label: used.has('LD-EXIT') ? next('LD-') : 'LD-EXIT' };
        case 'IES_NO': case 'IES_NC': return { label: 'IES' };
        case 'FS_NO': case 'FS_NC': {
          const std = [['FS-OFF', 20], ['FS-LEAD', 50], ['FS-LAG', 65], ['FS-HIGH', 82]].find(([l]) => !used.has(l));
          return std ? { label: std[0], level: std[1] } : { label: next('FS-'), level: 50 };
        }
        case 'HOA_H': case 'HOA_A': return { label: used.has('HOA-1') ? (used.has('HOA-2') ? next('HOA-') : 'HOA-2') : 'HOA-1' };
        case 'ALT': return { label: used.has('ALT1') ? next('ALT') : 'ALT1' };
        case 'EM_NO': case 'EM_NC': {
          const pes = LS.allDevices(this.c).filter((d) => d.el.type.startsWith('PE_') && d.el.label).map((d) => d.el.label);
          return { label: pes.length ? pes[pes.length - 1] : 'PE-1' };
        }
        case 'PS_NO': case 'PS_NC':
          return !used.has('PS-LO') ? { label: 'PS-LO', psi: 30 } : !used.has('PS-HI') ? { label: 'PS-HI', psi: 80 } : { label: next('PS-'), psi: 40 };
        case 'FLS_NO': case 'FLS_NC': return { label: used.has('FLS-1') ? next('FLS-') : 'FLS-1' };
        case 'ZS_NO': case 'ZS_NC':
          return !used.has('ZSO-1') ? { label: 'ZSO-1', pos: 'open' } : !used.has('ZSC-1') ? { label: 'ZSC-1', pos: 'closed' } : { label: next('ZS-'), pos: 'open' };
        case 'TS_NO': case 'TS_NC': return { label: 'TS-M1' };
        case 'PMR_OK': case 'PMR_F': return { label: 'PMR-1' };
        case 'LK_NO': case 'LK_NC': return { label: 'MLD-1' };
        case 'MLD': {
          const lks = LS.allDevices(this.c).filter((d) => d.el.type.startsWith('LK_') && d.el.label).map((d) => d.el.label);
          return { label: lks.length ? lks[lks.length - 1] : 'MLD-1' };
        }
        case 'SOL': return { label: used.has('SV-1') ? next('SV-') : 'SV-1' };
        case 'BELL': return { label: used.has('BELL-1') ? next('BELL-') : 'BELL-1' };
        case 'DET': {
          const lds = LS.allDevices(this.c).filter((d) => d.el.type.startsWith('LD_') && d.el.label).map((d) => d.el.label);
          return { label: lds.length ? lds[lds.length - 1] : 'LD-1' };
        }
        default: return { label: coils.length ? coils[coils.length - 1] : '' };
      }
    }

    /* ---------- buttons ---------- */
    act(a, v) {
      const app = this.app, s = this.selected(), r = this.selectedRung();
      switch (a) {
        case 'undo': this.sel = null; this.ins = null; return app.undo();
        case 'redo': this.sel = null; this.ins = null; return app.redo();
        case 'new':
          this.sel = null;
          app.newCircuit();
          this.ins = { ref: { rung: this.c.rungs[0].id }, index: 0, slot: true };
          return app.redraw();
        case 'add-rung': {
          const nr = LS.rung([]);
          app.edit((c) => c.rungs.splice(r ? r.i + 1 : c.rungs.length, 0, nr));
          this.sel = null; this.ins = { ref: { rung: nr.id }, index: 0, slot: true };
          return app.redraw();
        }
        case 'cancel': this.ins = null; return app.redraw();
        case 'deselect': return this.clear();

        case 'ins-left': if (s) this.ins = { ref: s.ref, index: s.index }; return app.redraw();
        case 'ins-right': if (s) this.ins = { ref: s.ref, index: s.index + s.n }; return app.redraw();
        case 'place': {
          const ins = this.ins; if (!ins) return;
          const el = LS.el(v, '', this.defaults(v));
          app.edit((c) => { const arr = LS.seriesOf(c, ins.ref); if (arr) arr.splice(Math.min(ins.index, arr.length), 0, el); });
          this.ins = null; this.sel = { kind: 'items', ids: [el.id] };
          return app.redraw();
        }
        case 'del':
          if (s) app.edit(() => s.arr.splice(s.index, s.n));
          this.sel = null; return app.redraw();
        case 'move-l': case 'move-r': {
          if (!s) return;
          const to = a === 'move-l' ? s.index - 1 : s.index + 1;
          if (to < 0 || to + s.n > s.arr.length) return;
          app.edit(() => { const it = s.arr.splice(s.index, s.n); s.arr.splice(to, 0, ...it); });
          return app.redraw();
        }
        case 'ext-l': if (s && s.index > 0) this.sel.ids.unshift(s.arr[s.index - 1].id); return app.redraw();
        case 'ext-r': if (s && s.index + s.n < s.arr.length) this.sel.ids.push(s.arr[s.index + s.n].id); return app.redraw();
        case 'branch': {
          if (!s) return;
          const p = LS.par([], []);
          app.edit(() => { p.branches[0] = s.arr.splice(s.index, s.n, p); });
          this.sel = null; this.ins = { ref: { par: p.id, b: 1 }, index: 0, slot: true };
          return app.redraw();
        }
        case 'add-branch': {
          if (!s || !s.ref.par) return;
          const pid = s.ref.par; let b = 0;
          app.edit((c) => { const p = LS.locate(c, pid).item; p.branches.push([]); b = p.branches.length - 1; });
          this.sel = null; this.ins = { ref: { par: pid, b }, index: 0, slot: true };
          return app.redraw();
        }
        case 'sel-block': if (s && s.ref.par) this.sel = { kind: 'items', ids: [s.ref.par] }; return app.redraw();
        case 'rm-branch': {
          const ref = this.ins && this.ins.ref; if (!ref || !ref.par) return;
          app.edit((c) => { const p = LS.locate(c, ref.par); if (p) p.item.branches.splice(ref.b, 1); });
          this.ins = null; return app.redraw();
        }
        case 'label': {
          if (!s) return;
          app.edit(() => { s.items[0].label = v; });
          return app.redraw();
        }
        case 'rung-up': case 'rung-down': {
          if (!r) return;
          const to = a === 'rung-up' ? r.i - 1 : r.i + 1;
          if (to < 0 || to >= this.c.rungs.length) return;
          app.edit((c) => { const [x] = c.rungs.splice(r.i, 1); c.rungs.splice(to, 0, x); });
          return app.redraw();
        }
        case 'rung-above': case 'rung-below': {
          if (!r) return;
          const nr = LS.rung([]);
          app.edit((c) => c.rungs.splice(a === 'rung-above' ? r.i : r.i + 1, 0, nr));
          this.sel = null; this.ins = { ref: { rung: nr.id }, index: 0, slot: true };
          return app.redraw();
        }
        case 'rung-del':
          if (!r) return;
          app.edit((c) => { c.rungs.splice(r.i, 1); if (!c.rungs.length) c.rungs.push(LS.rung([])); });
          this.sel = null; return app.redraw();
      }
    }

    /* ---------- typing in fields (one undo step per field visit) ---------- */
    field(f) {
      const s = this.selected(), r = this.selectedRung(), el = s && s.n === 1 ? s.items[0] : null;
      const id = f.id;
      if (id === 'ed-name') this.c.name = f.value;
      else if (id === 'ed-ptype' || id === 'ed-pctrl' || id === 'ed-pfault') {
        const p = this.c.power || {};
        if (id === 'ed-ptype') {
          if (!f.value) { delete this.c.power; this.app.touched(true); return; }
          p.type = f.value; if (!p.ctrl) p.ctrl = 120;
          if (p.fault && !LS.powerFaults(p.type).some((x) => x[0] === p.fault)) delete p.fault;
        }
        if (id === 'ed-pctrl') p.ctrl = +f.value;
        if (id === 'ed-pfault') { if (f.value) p.fault = f.value; else delete p.fault; }
        this.c.power = p;
        this.app.touched(true);
        return;
      }
      else if (id === 'ed-fusefault') { if (f.value) this.c.fuseFault = f.value; else delete this.c.fuseFault; }
      else if (id === 'ed-comment' && r) r.rung.comment = f.value;
      else if (!el) return;
      else if (id === 'ed-label') {
        const v = f.value.toUpperCase().replace(/\s+/g, '-').slice(0, 14);
        if (v !== f.value) f.value = v;
        el.label = v;
      }
      else if (id.startsWith('ed-d')) {          // loop detector settings
        const d = this.detCfg(el.label);
        if (id.startsWith('ed-dloop-')) {
          const n = id.slice(9);
          d.loops = d.loops.filter((x) => x !== n);
          if (f.checked) d.loops = LS.LOOP_NAMES.filter((x) => x === n || d.loops.includes(x));
          if (!d.loops.length) d.loops = [n];       // a detector needs at least one loop
        }
        else if (id === 'ed-dwire') d.wiring = f.value;
        else if (id === 'ed-dfail') d.fail = f.value;
        else if (id.startsWith('ed-dlf-')) { const n = id.slice(7); if (f.value) d.loopFaults[n] = f.value; else delete d.loopFaults[n]; }
        this.app.touched(true);
        return;
      }
      else if (id === 'ed-tag') el.tag = f.value.toUpperCase().slice(0, 12);
      else if (id === 'ed-fault') { if (f.value) el.fault = f.value; else delete el.fault; }
      else if (id === 'ed-preset') { const v = parseFloat(f.value); el.preset = isFinite(v) ? Math.min(3600, Math.max(0, v)) : 0; }
      else if (id === 'ed-color') el.color = f.value;
      else if (id === 'ed-pos') el.pos = f.value;
      else if (id === 'ed-psi') { const v = parseFloat(f.value); if (isFinite(v)) el.psi = Math.min(300, Math.max(1, Math.round(v))); }
      else if (id === 'ed-level') { const v = parseFloat(f.value) / LS.WELL_FT * 100; if (isFinite(v)) el.level = Math.min(98, Math.max(2, Math.round(v))); }
      else if (id === 'ed-pump') { if (f.value) el.pump = +f.value; else delete el.pump; this.app.touched(true); return; }
      else if (id === 'ed-wfault') { this.c.well = this.c.well || {}; if (f.value) this.c.well.fault = f.value; else delete this.c.well.fault; this.app.touched(true); return; }
      else if (id === 'ed-drive') { if (f.value) el.drive = f.value; else delete el.drive; this.app.touched(true); return; }
      else if (id === 'ed-travel') { const v = parseFloat(f.value); if (isFinite(v)) this.c.gateTravel = Math.min(120, Math.max(1, v)); }
      else if (id === 'ed-type') {
        this.app.snapshot();
        el.type = f.value;
        const d = this.defaults(f.value);
        if (d.color && !el.color) el.color = d.color;
        if (d.pos && !el.pos) el.pos = d.pos;
        if (d.level && !el.level) el.level = d.level;
        if (d.psi && !el.psi) el.psi = d.psi;
        if (el.type !== 'COIL') delete el.pump;
        if (el.type !== 'COIL') delete el.drive;
        if (f.value === 'TON' && el.preset == null) el.preset = 5;
        if (el.fault && !LS.validFault(el.type, el.fault)) delete el.fault;
        this.app.touched(true);
        return;
      }
      this.app.touched(false);
    }

    /* ---------- the panel ---------- */
    renderPanel() {
      this.validate();
      const app = this.app, s = this.selected(), r = this.selectedRung();
      const btn = (act, label, dis, cls) =>
        `<button type="button" class="eb${cls ? ' ' + cls : ''}" data-act="${act}"${dis ? ' disabled' : ''}>${label}</button>`;

      let h = `<div class="edbar">` +
        btn('undo', 'Undo', !app.canUndo()) + btn('redo', 'Redo', !app.canRedo()) +
        btn('add-rung', r ? 'Rung below' : 'Add rung') + btn('new', 'New circuit') + `</div>`;

      if (this.ins) {
        const where = this.ins.slot ? 'Pick a symbol to place here.'
          : s ? `Pick a symbol to insert ${this.ins.index <= s.index ? 'left' : 'right'} of ${E(s.items[0].label || 'the selection')}.` : 'Pick a symbol.';
        h += `<p class="edmsg">${where}</p><div class="palette">` +
          LS.PALETTE.map((p, i) => (i === 0 || LS.PALETTE[i - 1].group !== p.group ? `<p class="palhead">${p.group}</p>` : '') +
            `<button type="button" class="pal" data-act="place" data-v="${p.type}">` +
            `${LS.icon(p.type, p.type === 'LIGHT' ? 'R' : '')}<span>${p.name}</span></button>`).join('') +
          `</div><div class="edrow">` + btn('cancel', 'Cancel') +
          (this.ins.slot && this.ins.ref.par ? btn('rm-branch', 'Remove this empty branch', false, 'warn') : '') + `</div>`;
      } else if (this.sel && this.sel.kind === 'fuse') {
        h += `<p class="edmsg"><b>FU1</b> · Control fuse. It feeds the whole L1 rail and blows if a rung shorts L1 to L2.</p>` +
          `<div class="fields">${this.faultField('ed-fusefault', 'FUSE', this.c.fuseFault)}</div>` +
          `<div class="edrow">${btn('deselect', 'Done')}</div>`;
      } else if (s && s.n === 1 && s.items[0].type !== 'PAR') {
        const el = s.items[0], d = LS.DEVICES[el.type];
        const want = d.ref === 'timer' ? (x) => x.el.type === 'TON' : (x) => LS.DEVICES[x.el.type].coil;
        const coils = [...new Set(LS.allDevices(this.c).filter((x) => want(x) && x.el.label).map((x) => x.el.label))];
        h += `<p class="edmsg"><b>${E(el.label || 'No label')}</b> · ${E(d.name)} · rung ${s.rung + 1}</p>`;
        if (d.ref && coils.length)
          h += `<div class="chips"><span>Follows ${d.ref === 'timer' ? 'timer' : 'coil'}:</span>` + coils.map((c) =>
            `<button type="button" class="chip${c === el.label ? ' on' : ''}" data-act="label" data-v="${E(c)}">${E(c)}</button>`).join('') + `</div>`;
        h += this.itemButtons(s, btn);
        h += `<div class="fields"><label>Label <input id="ed-label" value="${E(el.label)}" maxlength="14" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>`;
        h += `<label>Symbol <select id="ed-type">` + LS.PALETTE.map((p) =>
          `<option value="${p.type}"${p.type === el.type ? ' selected' : ''}>${p.name}</option>`).join('') + `</select></label>`;
        if (/^PS_/.test(el.type))
          h += `<label>Setpoint (psi, trips on rising pressure) <input id="ed-psi" type="number" inputmode="decimal" min="1" max="300" step="1" value="${E(el.psi ?? 40)}"></label>`;
        if (/^ZS_/.test(el.type))
          h += `<label>Trips when the valve is <select id="ed-pos">` +
            [['open', 'Fully open'], ['closed', 'Fully closed']].map(([v, n]) =>
              `<option value="${v}"${(el.pos || 'open') === v ? ' selected' : ''}>${n}</option>`).join('') + `</select></label>`;
        if (el.type === 'TON')
          h += `<label>Preset (seconds) <input id="ed-preset" type="number" inputmode="decimal" min="0.1" max="3600" step="0.1" value="${E(el.preset ?? 5)}"></label>`;
        if (el.type === 'SS')
          h += `<label>Nameplate <input id="ed-tag" value="${E(el.tag || '')}" maxlength="12" placeholder="e.g. AUTO" autocomplete="off" autocapitalize="characters"></label>`;
        if (el.type === 'PB_NO' || el.type === 'PB_NC' || el.type === 'LIGHT') {
          h += `<label>Nameplate <input id="ed-tag" value="${E(el.tag || '')}" maxlength="12" placeholder="e.g. START" autocomplete="off" autocapitalize="characters"></label>`;
          const opts = el.type === 'LIGHT' ? Object.entries(LENS) : PB_COLORS.map((c) => [c, c[0].toUpperCase() + c.slice(1)]);
          h += `<label>${el.type === 'LIGHT' ? 'Lens' : 'Button'} color <select id="ed-color">` +
            opts.map(([v, n]) => `<option value="${v}"${v === el.color ? ' selected' : ''}>${n}</option>`).join('') + `</select></label>`;
        }
        if (el.type === 'LS_NO' || el.type === 'LS_NC')
          h += `<label>Trips when the gate is <select id="ed-pos">` +
            [['open', 'Fully open'], ['closed', 'Fully closed']].map(([v, n]) =>
              `<option value="${v}"${(el.pos || 'open') === v ? ' selected' : ''}>${n}</option>`).join('') + `</select></label>`;
        if (el.type === 'FS_NO' || el.type === 'FS_NC')
          h += `<label>Float trips at (ft of ${LS.WELL_FT}) <input id="ed-level" type="number" inputmode="decimal" min="0.3" max="11.7" step="0.1" value="${E((((+el.level || 50) / 100) * LS.WELL_FT).toFixed(1))}"></label>`;
        if (el.type === 'COIL') {
          h += `<label>Runs a pump? <select id="ed-pump"><option value="">No</option>` +
            [1, 2].map((n) => `<option value="${n}"${el.pump === n ? ' selected' : ''}>Yes: pump ${n}</option>`).join('') + `</select></label>`;
          h += `<label>Moves a gate? <select id="ed-drive"><option value="">No</option>` +
            [['open', 'Yes: opens the gate'], ['close', 'Yes: closes the gate']].map(([v, n]) =>
              `<option value="${v}"${el.drive === v ? ' selected' : ''}>${n}</option>`).join('') + `</select></label>`;
          if (el.drive)
            h += `<label>Gate travel time (s) <input id="ed-travel" type="number" inputmode="decimal" min="1" max="120" step="1" value="${E(LS.gateOf(this.c) ? LS.gateOf(this.c).travel : LS.GATE_TRAVEL)}"></label>`;
        }
        h += this.faultField('ed-fault', el.type, el.fault);
        h += `</div>`;
        if (/^(LD_NO|LD_NC|DET)$/.test(el.type) && el.label) h += this.detFields(el.label);
      } else if (s) {
        const what = s.n === 1 ? 'Parallel block' : `${s.n} items`;
        h += `<p class="edmsg"><b>${what}</b> selected on rung ${s.rung + 1}.</p>` + this.itemButtons(s, btn);
      } else if (r) {
        h += `<p class="edmsg"><b>Rung ${r.i + 1}</b> selected.</p>` +
          `<div class="fields"><label class="wide">Comment <input id="ed-comment" value="${E(r.rung.comment)}" maxlength="60" placeholder="What this rung does" autocomplete="off"></label></div>` +
          `<div class="edgrid">` +
          btn('rung-up', 'Move up', r.i === 0) + btn('rung-down', 'Move down', r.i === this.c.rungs.length - 1) +
          btn('rung-above', 'Insert rung above') + btn('rung-below', 'Insert rung below') +
          btn('rung-del', 'Delete rung', false, 'warn') + btn('deselect', 'Done') + `</div>`;
      } else {
        h += `<p class="edmsg">Tap a symbol to change it, a <b>+</b> to add one, or a rung number to move or delete that rung.</p>` +
          `<div class="fields"><label class="wide">Circuit name <input id="ed-name" value="${E(this.c.name)}" maxlength="50" autocomplete="off"></label>` +
          this.powerFields() + (LS.wellOf(this.c) ? `<label class="wide">Wet well practice fault <select id="ed-wfault"><option value="">None (works normally)</option>` +
            LS.WELL_FAULTS.map(([k, n]) => `<option value="${k}"${(this.c.well || {}).fault === k ? ' selected' : ''}>${E(n)}</option>`).join('') + `</select></label>` : '') +
          `</div>`;
      }
      this.panel.innerHTML = h;
    }

    // Settings of the loop detector channel with this label (stored on the circuit)
    detCfg(label) {
      const cur = LS.detectorsOf(this.c)[label];
      if (!this.c.detectors) this.c.detectors = {};
      const d = this.c.detectors[label] || (this.c.detectors[label] = {
        loops: [...cur.loops], wiring: cur.wiring, fail: cur.fail, loopFaults: { ...cur.loopFaults } });
      if (!d.loopFaults) d.loopFaults = {};
      if (!d.loops) d.loops = [...cur.loops];
      return d;
    }
    detFields(label) {
      const d = LS.detectorsOf(this.c)[label];
      if (!d) return '';
      const opt = (v, n, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${E(n)}</option>`;
      let h = `<div class="detbox"><p class="edmsg"><b>Detector ${E(label)}</b> · ${d.ext
        ? 'external plug-in: powered by its DET rung'
        : 'on-board: plugs into the operator board and runs on control power. Add a <b>DET</b> symbol with this label to make it an external detector.'}</p>` +
        `<div class="chips"><span>Loops wired to it:</span>` + LS.LOOP_NAMES.map((n) =>
          `<label class="chk" title="${E(LS.LOOP_INFO[n])}"><input type="checkbox" id="ed-dloop-${n}"${d.loops.includes(n) ? ' checked' : ''}> ${n}</label>`).join('') + `</div>` +
        `<div class="fields">`;
      if (d.loops.length > 1)
        h += `<label>Loop wiring <select id="ed-dwire">${opt('series', 'Series', d.wiring)}${opt('parallel', 'Parallel', d.wiring)}</select></label>`;
      h += `<label>If it faults or loses power <select id="ed-dfail">${opt('secure', 'Fail-secure (no call)', d.fail)}${opt('safe', 'Fail-safe (call: car present)', d.fail)}</select></label>`;
      d.loops.forEach((n) => {
        h += `<label>Loop ${n} practice fault <select id="ed-dlf-${n}">${opt('', 'None', d.loopFaults[n] || '')}` +
          LS.LOOP_FAULTS.map(([k, t]) => opt(k, t, d.loopFaults[n])).join('') + `</select></label>`;
      });
      return h + `</div></div>`;
    }

    // Gate motor power (only when a coil moves a gate)
    powerFields() {
      if (!LS.gateOf(this.c)) return '';
      const p = this.c.power || {}, opt = (v, n, cur) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${E(n)}</option>`;
      let h = `<label class="wide">Gate motor power <select id="ed-ptype">${opt('', 'Not shown (control circuit only)', p.type || '')}` +
        Object.entries(LS.POWER_TYPES).map(([k, t]) => opt(k, t.name, p.type)).join('') + `</select></label>`;
      if (LS.POWER_TYPES[p.type]) {
        h += `<label>Control voltage <select id="ed-pctrl">${opt(120, '120 VAC', p.ctrl)}${opt(24, '24 VAC', p.ctrl)}</select></label>` +
          `<label>Power practice fault <select id="ed-pfault">${opt('', 'None (works normally)', p.fault || '')}` +
          LS.powerFaults(p.type).map(([k, n]) => opt(k, n, p.fault)).join('') + `</select></label>`;
      }
      return h;
    }

    // "Practice fault" chooser (used by fault injection)
    faultField(id, type, cur) {
      return `<label class="wide">Practice fault <select id="${id}"><option value="">None (works normally)</option>` +
        LS.faultsFor(type).map(([k, n]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${E(n)}</option>`).join('') +
        `</select></label>`;
    }

    itemButtons(s, btn) {
      const inPar = !!s.ref.par;
      return `<div class="edgrid">` +
        btn('ins-left', 'Insert left') + btn('ins-right', 'Insert right') +
        btn('move-l', 'Move left', s.index === 0) + btn('move-r', 'Move right', s.index + s.n >= s.arr.length) +
        btn('branch', 'Branch around', false, 'key') +
        btn('ext-l', 'Select more ←', s.index === 0) + btn('ext-r', 'Select more →', s.index + s.n >= s.arr.length) +
        (inPar ? btn('add-branch', 'Add another branch') + btn('sel-block', 'Select whole block') : '') +
        btn('del', 'Delete', false, 'warn') + btn('deselect', 'Done') + `</div>`;
    }
  };
})(window.LS = window.LS || {});
