/* well.js — the lift station picture: a side view of the wet well with
   its water level, the floats at their trip levels, two pumps, and an
   inflow slider. Shown when a coil is set to run a pump. */
(function (LS) {
  const E = LS.esc;
  const W = 300, H = 210, TOP = 22, BOT = 176, X1 = 60, X2 = 210;   // well walls
  const yOf = (pct) => BOT - (BOT - TOP) * pct / 100;
  const ft = (pct) => (pct / 100 * LS.WELL_FT).toFixed(1);

  LS.WellView = class {
    constructor(el, onInflow) {
      this.el = el;
      this.onInflow = onInflow;
      el.addEventListener('input', (e) => { if (e.target.matches('.inflow')) this.onInflow(+e.target.value); });
    }

    build(circuit, inflow) {
      this.w = LS.wellOf(circuit);
      if (!this.w) { this.el.hidden = true; this.el.innerHTML = ''; return; }
      this.el.hidden = false;
      // one float per label, at its trip level
      const fl = new Map();
      LS.allDevices(circuit).forEach(({ el }) => {
        if ((el.type === 'FS_NO' || el.type === 'FS_NC') && el.label && !fl.has(el.label)) fl.set(el.label, +el.level || 50);
      });
      this.floats = [...fl.entries()].sort((a, b) => a[1] - b[1]);
      let s = `<svg viewBox="0 0 ${W} ${H}" class="wellsvg" role="img" aria-label="Wet well">` +
        `<rect class="ground" x="0" y="${TOP - 8}" width="${W}" height="${H - TOP + 8}"/>` +
        `<rect class="pit" x="${X1}" y="${TOP - 8}" width="${X2 - X1}" height="${BOT - TOP + 14}"/>` +
        `<rect class="water" x="${X1}" y="${BOT}" width="${X2 - X1}" height="0"/>` +
        // inflow pipe
        `<path class="pipe" d="M0 ${TOP + 22}H${X1 + 4}"/><path class="flowin" d="M${X1 + 4} ${TOP + 22}v18"/>` +
        `<text class="wlbl" x="4" y="${TOP + 14}">INFLOW</text>` +
        // overflow marker
        `<text class="wlbl warn" x="${X2 - 4}" y="${TOP + 6}" text-anchor="end">overflow</text>`;
      // floats: a tether from the wall and a float that hangs (down) or tips (up)
      this.floats.forEach(([lab, lev], i) => {
        const y = yOf(lev), ax = X1 + 14 + (i % 2) * 12;
        s += `<g class="float" data-float="${E(lab)}">` +
          `<line class="lvl" x1="${X1}" y1="${y}" x2="${X2}" y2="${y}"/>` +
          `<path class="tether dn" d="M${ax} ${y - 10}q6 6 4 18"/><ellipse class="fball dn" cx="${ax + 4}" cy="${y + 12}" rx="5" ry="8"/>` +
          `<path class="tether up" d="M${ax} ${y - 10}q10 0 18 0"/><ellipse class="fball up" cx="${ax + 24}" cy="${y - 10}" rx="8" ry="5"/>` +
          `<text class="wlbl" x="${X2 + 6}" y="${y + 4}">${E(lab)} ${ft(lev)} ft</text></g>`;
      });
      // pumps on the floor, discharge up and out to the right
      [1, 2].forEach((n) => {
        if (!this.w.pumps[n]) return;
        const x = n === 1 ? X1 + 48 : X2 - 48;
        s += `<g class="pump" data-pump="${n}">` +
          `<rect x="${x - 14}" y="${BOT - 16}" width="28" height="18" rx="4"/>` +
          `<text class="wlbl" x="${x}" y="${BOT - 4}" text-anchor="middle">P${n}</text>` +
          `<path class="pipe dis" d="M${x} ${BOT - 16}V${TOP - 14}H${W}"/></g>`;
      });
      s += `<text class="wlbl" x="${W - 4}" y="${TOP - 1}" text-anchor="end">FORCE MAIN →</text>` +
        `<text class="lvltxt" x="${(X1 + X2) / 2}" y="${H - 8}" text-anchor="middle">0.0 ft</text></svg>`;
      s += `<div class="wctl"><label>Inflow <input class="inflow" type="range" min="0" max="1000" step="50" value="${inflow}">` +
        `<b class="inval">${inflow} gpm</b></label><span class="wout">Pumping 0 gpm</span><span class="wstat"></span></div>`;
      this.el.innerHTML = s;
      this.water = this.el.querySelector('.water');
      this.lvl = this.el.querySelector('.lvltxt');
    }

    update(sim, running) {
      if (!this.w) return;
      const w = sim.s.well, lev = running && w.has ? w.level : (w.level || 0);
      const y = yOf(lev);
      this.water.setAttribute('y', y);
      this.water.setAttribute('height', BOT + 6 - y);
      this.lvl.textContent = `Level ${ft(lev)} ft`;
      this.el.querySelector('.inval').textContent = `${w.inflow ?? 0} gpm`;
      this.el.querySelector('.wout').textContent = `Pumping ${running ? w.out || 0 : 0} gpm`;
      this.el.querySelector('.flowin').classList.toggle('on', running && (w.inflow || 0) > 0);
      this.floats.forEach(([lab, l]) => {
        const g = this.el.querySelector(`[data-float="${CSS.escape(lab)}"]`);
        let up = lev >= l;
        // a stuck or hung float shows where it really is
        const fdev = sim.view.act && Object.entries(sim.view.act).find(([id]) => {
          const x = LS.locate(sim.c, id); return x && x.item.label === lab && x.item.type.startsWith('FS_');
        });
        if (running && fdev) up = fdev[1];
        g.classList.toggle('tipped', running && up);
      });
      this.el.querySelectorAll('[data-pump]').forEach((g) => {
        const lab = w.pumps && w.pumps[g.dataset.pump];
        g.classList.toggle('on', running && !!(lab && sim.s.coils[lab]));
      });
      const st = !running ? '' : w.overflow ? 'OVERFLOW: the well is full' : w.dry ? 'Pump running dry!' : '';
      const ws = this.el.querySelector('.wstat');
      if (ws.textContent !== st) ws.textContent = st;
    }
  };
})(window.LS = window.LS || {});
