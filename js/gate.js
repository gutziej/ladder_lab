/* gate.js — the yard picture shown with the operator station when a
   circuit drives a gate: a top view of a slide gate, its photo-eyes and
   vehicle loops. Tap an eye's beam to block it, tap a loop to park a car.

   Inside the yard is at the bottom, the street is at the top. */
(function (LS) {
  const E = LS.esc;
  const W = 300, H = 150, GY = 74;            // gate line across the driveway
  const X1 = 150, X2 = 286;                   // driveway edges (gate posts); fence to the left

  // Where a loop goes, guessed from its name
  function loopSpot(label, i) {
    const u = label.toUpperCase();
    if (/OUT|STREET|ENTRY|ENT/.test(u)) return { y: GY - 46, side: 'outside' };
    if (/EXIT|FREE/.test(u)) return { y: GY + 57, side: 'inside' };
    if (/SAF|REV|IN|OBS|SHADOW/.test(u)) return { y: GY + 31, side: 'inside' };
    return { y: GY + 50 - (i % 2) * 26, side: 'inside' };
  }

  LS.GateView = class {
    constructor(el, onToggle) {
      this.el = el;
      this.onToggle = onToggle;
      el.addEventListener('click', (e) => {
        const t = e.target.closest('[data-field]');
        if (t) this.onToggle(t.dataset.field);
      });
    }

    // Draw the yard for this circuit (or hide it when there is no gate)
    build(circuit) {
      this.g = LS.gateOf(circuit);
      if (!this.g) { this.el.innerHTML = ''; this.el.hidden = true; return; }
      this.el.hidden = false;
      const labels = (pre) => [...new Set(LS.allDevices(circuit)
        .filter((d) => d.el.type.startsWith(pre) && d.el.label).map((d) => d.el.label))];
      this.eyes = labels('PE_');
      this.loops = LS.allLoops(circuit);
      this.dets = Object.values(LS.detectorsOf(circuit));
      const lf = {};
      this.dets.forEach((d) => Object.entries(d.loopFaults).forEach(([n, f]) => { if (d.loops.includes(n)) lf[n] = f; }));

      let s = `<svg viewBox="0 0 ${W} ${H}" class="yard" role="img" aria-label="Gate, photo-eyes and loops">` +
        `<rect class="street" x="0" y="0" width="${W}" height="${GY - 4}"/>` +
        `<rect class="yardin" x="0" y="${GY + 4}" width="${W}" height="${H - GY - 4}"/>` +
        `<text class="ylbl" x="6" y="14">STREET</text><text class="ylbl" x="6" y="${H - 6}">YARD</text>`;
      // loops
      this.loops.forEach((lab, i) => {
        const sp = loopSpot(lab, i), w = 96, x = (X1 + X2) / 2 - w / 2;
        s += `<g class="yloop${lf[lab] ? ' lf-' + lf[lab] : ''}" data-field="L:${E(lab)}" data-loop="L:${E(lab)}">` +
          `<rect class="ltap" x="${X1 - 70}" y="${sp.y - 12}" width="${x + w + 6 - X1 + 70}" height="24"/>` +
          `<rect class="lwire" x="${x}" y="${sp.y - 8}" width="${w}" height="16" rx="3"/>` +
          (lf[lab] === 'open' ? `<path class="lbreak" d="M${x + w - 4} ${sp.y - 14}l8 6-8 4 8 6"/>` : '') +
          (lf[lab] === 'short' ? `<path class="lbreak" d="M${x + 4} ${sp.y - 6}l8 12M${x + 12} ${sp.y - 6}l-8 12"/>` : '') +
          `<rect class="car" x="${x + 14}" y="${sp.y - 11}" width="${w - 28}" height="22" rx="6"/>` +
          `<text class="ytag" x="${x - 8}" y="${sp.y + 4}" text-anchor="end">${E(lab)}</text></g>`;
      });
      // photo-eye beams, just outside and inside the gate line
      this.eyes.forEach((lab, i) => {
        const y = GY + (i % 2 ? -12 : 12) * (1 + Math.floor(i / 2));
        s += `<g class="yeye" data-field="${E(lab)}" data-eye="${E(lab)}">` +
          `<rect class="ltap" x="${X1}" y="${y - 9}" width="${X2 - X1}" height="18"/>` +
          `<rect class="ebox" x="${X1 - 9}" y="${y - 5}" width="9" height="10"/><rect class="ebox" x="${X2}" y="${y - 5}" width="9" height="10"/>` +
          `<line class="ebeam" x1="${X1}" y1="${y}" x2="${X2}" y2="${y}"/>` +
          `<circle class="person" cx="${(X1 + X2) / 2}" cy="${y}" r="6"/>` +
          `<text class="ytag" x="${X1 - 14}" y="${y + 4}" text-anchor="end">${E(lab)}</text></g>`;
      });
      // posts, track and the gate panel (it slides left to open)
      s += `<line class="fence" x1="0" y1="${GY}" x2="${X1 - 6}" y2="${GY}"/>` +
        `<line class="track" x1="${X1 - (X2 - X1) - 4}" y1="${GY + 6}" x2="${X2}" y2="${GY + 6}"/>` +
        `<rect class="post" x="${X1 - 6}" y="${GY - 8}" width="8" height="16"/><rect class="post" x="${X2 - 2}" y="${GY - 8}" width="8" height="16"/>` +
        `<g class="gpanel"><rect x="${X1}" y="${GY - 4}" width="${X2 - X1}" height="8" rx="2"/></g>` +
        // a car stopped in the opening: a closing gate meets it at LS.OBST_POS
        `<rect class="obst" x="${X2 - (X2 - X1) * LS.OBST_POS + 1}" y="${GY - 11}" width="40" height="22" rx="5"/>` +
        `<circle class="hitflash" cx="${X2 - (X2 - X1) * LS.OBST_POS}" cy="${GY}" r="9"/>` +
        `</svg>` +
        `<div class="gstat"><b class="gword">CLOSED</b><span class="gbar"><u></u></span><span class="gpct">0%</span></div>` +
        `<div class="gbtns"><button type="button" class="eb" data-field="OBST" data-k="obst">Car in gate path</button>` +
        this.eyes.map((l) => `<button type="button" class="eb" data-field="${E(l)}" data-k="eye">Block ${E(l)}</button>`).join('') +
        this.loops.map((l) => `<button type="button" class="eb" data-field="L:${E(l)}" data-k="loop">Car on ${E(l)}</button>`).join('') +
        `</div>` +
        (this.dets.length ? `<div class="dets">` + this.dets.map((d) =>
          `<div class="dstat" data-det="${E(d.label)}"><i></i><b>${E(d.label)}</b>` +
          `<span class="dinfo">${d.ext ? 'external' : 'on-board'} · ${d.loops.length > 1 ? `${d.loops.join(' + ')} in ${d.wiring}` : `loop ${E(d.loops[0])}`} · fail-${d.fail}</span>` +
          `<span class="dout">no call</span></div>`).join('') + `</div>` : '');
      this.el.innerHTML = s;
      this.panel = this.el.querySelector('.gpanel');
      this.word = this.el.querySelector('.gword');
      this.bar = this.el.querySelector('.gbar u');
      this.pct = this.el.querySelector('.gpct');
    }

    update(sim, running) {
      if (!this.g) return;
      const g = sim.s.gate, f = sim.s.field;
      const pos = g.has ? g.pos : 0;
      this.panel.setAttribute('transform', `translate(${-(X2 - X1) * pos} 0)`);
      const p = Math.round(pos * 100);
      const word = !running ? 'CLOSED' : g.both ? 'JAMMED' : g.hit ? 'HIT CAR' : g.dir > 0 ? 'OPENING' : g.dir < 0 ? 'CLOSING'
        : p >= 100 ? 'OPEN' : p <= 0 ? 'CLOSED' : 'STOPPED';
      if (this.word.textContent !== word) this.word.textContent = word;
      this.word.className = 'gword ' + word.toLowerCase();
      this.bar.style.width = p + '%';
      this.pct.textContent = p + '% open';
      this.el.querySelectorAll('[data-eye]').forEach((x) => x.classList.toggle('blocked', running && !!f[x.dataset.eye]));
      this.el.querySelectorAll('[data-det]').forEach((x) => {
        const d = running && sim.s.det[x.dataset.det];
        const t = !d ? 'off' : d.fault ? `FAULT: ${d.fault} → ${d.call ? 'CALL (fail-safe)' : 'no call (fail-secure)'}` : d.call ? 'CALL' : 'no call';
        const o = x.querySelector('.dout');
        if (o.textContent !== t) o.textContent = t;
        x.classList.toggle('call', !!(d && d.call));
        x.classList.toggle('bad', !!(d && d.fault));
      });
      this.el.querySelector('.obst').classList.toggle('show', running && !!f.OBST);
      this.el.querySelector('.hitflash').classList.toggle('show', running && !!g.hit);
      this.el.querySelectorAll('[data-loop]').forEach((x) => x.classList.toggle('occupied', running && !!f[x.dataset.loop]));
      this.el.querySelectorAll('.gbtns [data-field]').forEach((b) => {
        const on = running && !!f[b.dataset.field], l = b.dataset.field.replace(/^L:/, '');
        b.classList.toggle('key', on);
        b.disabled = !running;
        const t = b.dataset.k === 'obst' ? (on ? 'Move car out of gate path' : 'Car in gate path') : b.dataset.k === 'eye' ? (on ? `Clear ${l}` : `Block ${l}`) : (on ? `Drive off ${l}` : `Car on ${l}`);
        if (b.textContent !== t) b.textContent = t;
      });
    }
  };
})(window.LS = window.LS || {});
