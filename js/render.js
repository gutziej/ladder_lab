/* render.js — draws the ladder as SVG (NEMA-style symbols).
   The drawing is built once per circuit. While running, update() only
   switches colours on and off, so a finger holding a button is never lost. */
(function (LS) {
  const G = LS.GEOM, CW = G.CW;
  const esc = LS.esc;

  const line = (x1, y1, x2, y2, n, cls) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls || 'w'}"${n == null ? '' : ` data-n="${n}"`}/>`;

  // Short wire from the cell edges to the symbol (each side belongs to its node)
  const leads = (p, half) =>
    line(p.x, p.y, p.x + CW / 2 - half, p.y, p.a) + line(p.x + CW / 2 + half, p.y, p.x + CW, p.y, p.b);

  function contactPlates(p, cx, y) {
    return leads(p, 8) +
      line(cx - 8, y - 15, cx - 8, y + 15, p.a, 'w plate') +
      line(cx + 8, y - 15, cx + 8, y + 15, p.b, 'w plate') +
      line(cx - 8, y, cx + 8, y, null, 'bridge');
  }

  const fmt = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const timedMark = (cx, y) =>
    `<path class="sym" d="M${cx - 11} ${y + 25}Q${cx} ${y + 14} ${cx + 11} ${y + 25}M${cx} ${y + 18}V${y + 9}"/>`;

  const SYMBOLS = {
    NO: (p, cx, y) => contactPlates(p, cx, y),
    NC: (p, cx, y) => contactPlates(p, cx, y) + line(cx - 15, y + 15, cx + 15, y - 15, null, 'sym'),
    OL: (p, cx, y) => contactPlates(p, cx, y) + line(cx - 15, y + 15, cx + 15, y - 15, null, 'sym') +
      `<path class="sym heater" d="M${cx - 12} ${y + 24}h6v-5h6v5h6v-5h6"/>` +
      `<text class="tripflag" x="${cx}" y="${y + 38}" text-anchor="middle">TRIPPED</text>`,
    PB_NO: (p, cx, y) => leads(p, 17.5) +
      `<circle class="w term" data-n="${p.a}" cx="${cx - 14}" cy="${y}" r="3.5"/>` +
      `<circle class="w term" data-n="${p.b}" cx="${cx + 14}" cy="${y}" r="3.5"/>` +
      `<g class="act">${line(cx - 18, y - 9, cx + 18, y - 9, null, 'cbar')}` +
      line(cx, y - 9, cx, y - 24, null, 'sym') + line(cx - 7, y - 24, cx + 7, y - 24, null, 'sym') + '</g>',
    PB_NC: (p, cx, y) => leads(p, 17.5) +
      `<circle class="w term" data-n="${p.a}" cx="${cx - 14}" cy="${y}" r="3.5"/>` +
      `<circle class="w term" data-n="${p.b}" cx="${cx + 14}" cy="${y}" r="3.5"/>` +
      `<g class="act">${line(cx - 18, y + 5, cx + 18, y + 5, null, 'cbar')}` +
      line(cx, y + 5, cx, y - 24, null, 'sym') + line(cx - 7, y - 24, cx + 7, y - 24, null, 'sym') + '</g>',
    // Timed contacts: NEMA "umbrella" mark under the contact
    TNO: (p, cx, y) => contactPlates(p, cx, y) + timedMark(cx, y),
    TNC: (p, cx, y) => contactPlates(p, cx, y) + line(cx - 15, y + 15, cx + 15, y - 15, null, 'sym') + timedMark(cx, y),
    // Selector switch: lever swings from open to closed; OFF / ON under it
    SS: (p, cx, y) => leads(p, 17.5) +
      `<circle class="w term" data-n="${p.a}" cx="${cx - 14}" cy="${y}" r="3.5"/>` +
      `<circle class="w term" data-n="${p.b}" cx="${cx + 14}" cy="${y}" r="3.5"/>` +
      line(cx - 11, y - 2, cx + 12, y - 14, null, 'cbar lev-open') +
      line(cx - 11, y - 4, cx + 11, y - 4, null, 'cbar lev-closed') +
      `<text class="sspos" x="${cx}" y="${y + 22}" text-anchor="middle"><tspan class="p-off">OFF</tspan> <tspan class="p-on">ON</tspan></text>`,
    COIL: (p, cx, y) => leads(p, 17) + `<circle class="coil" cx="${cx}" cy="${y}" r="17"/>`,
    TON: (p, cx, y) => leads(p, 17) + `<circle class="coil" cx="${cx}" cy="${y}" r="17"/>` +
      `<text class="tontext" x="${cx}" y="${y + 4}" text-anchor="middle">TON</text>` +
      `<text class="tval" x="${cx}" y="${y + 31}" text-anchor="middle">${fmt(+p.el.preset || 0)} s</text>`,
    LIGHT: (p, cx, y) => {
      let rays = '';
      for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
        rays += line(cx + dx * 13, y + dy * 13, cx + dx * 18, y + dy * 18, null, 'sym ray');
      return leads(p, 15) + `<circle class="lamp" cx="${cx}" cy="${y}" r="15"/>` + rays +
        `<text class="lamptext" x="${cx}" y="${y + 5}" text-anchor="middle">${esc(p.el.color || '')}</text>`;
    }
  };

  // Small picture of one symbol, for the editor's palette buttons
  LS.icon = (type, color) => {
    const p = { x: 0, y: 44, a: '', b: '', el: { color: color || '' } };
    return `<svg class="icon" viewBox="0 14 84 52" aria-hidden="true">${SYMBOLS[type](p, 42, 44)}</svg>`;
  };

  /* opts: { editing, sel: Set of selected device ids, rung: selected rung id } */
  LS.render = function (svg, circuit, L, opts) {
    opts = opts || {};
    const sel = opts.sel || new Set();
    const refs = LS.crossRefs(circuit);
    const bottom = L.height - 10;
    let s = '';

    // Power rails
    s += `<text class="rail-t" x="${G.X0}" y="${G.TOP - 22}" text-anchor="middle">L1</text>`;
    s += `<text class="rail-t" x="${L.L2x}" y="${G.TOP - 22}" text-anchor="middle">L2</text>`;

    L.rungs.forEach((r, ri) => {
      s += `<g class="rung" data-r="${ri}">`;
      if (opts.rung === r.rung.id)
        s += `<rect class="rungsel" x="4" y="${r.top - 6}" width="${L.width - 8}" height="${r.bottom - r.top + 4}" rx="8"/>`;
      s += `<rect class="rnhit" data-rung="${r.rung.id}" x="2" y="${r.wireY - 22}" width="${G.X0 - 6}" height="40" rx="8"/>`;
      s += `<text class="rn" x="${G.X0 - 12}" y="${r.wireY + 5}" text-anchor="end">${ri + 1}</text>`;
      s += `<text class="shortflag" x="${G.X0 - 12}" y="${r.wireY + 20}" text-anchor="end">SHORT</text>`;
      if (r.rung.comment) s += `<text class="cmt" x="${G.X0 + 8}" y="${r.top + 12}">${esc(r.rung.comment)}</text>`;
      // Empty rung or branch: dashed (open), with a "+" to add a device in edit mode
      for (const sl of r.slots) {
        const cx = (sl.x1 + sl.x2) / 2;
        s += line(sl.x1 + 4, sl.y, sl.x2 - 4, sl.y, null, 'emptyrung');
        s += `<g class="slot" data-ref="${esc(JSON.stringify(sl.ref))}">` +
             `<rect class="hit" x="${cx - 40}" y="${sl.y - 26}" width="80" height="52"/>` +
             `<circle cx="${cx}" cy="${sl.y}" r="15"/><path d="M${cx - 7} ${sl.y}h14M${cx} ${sl.y - 7}v14"/></g>`;
      }
      for (const w of r.wires) s += line(w.x1, w.y1, w.x2, w.y2, w.n);
      for (const p of r.els) {
        const d = LS.DEVICES[p.el.type], cx = p.x + CW / 2, y = p.y;
        s += `<g class="dev${sel.has(p.el.id) ? ' sel' : ''}" data-id="${p.el.id}" data-type="${p.el.type}" data-label="${esc(p.el.label)}"` +
             ` data-a="${p.a}" data-b="${p.b}"${d.input ? ` data-input="${d.input}"` : ''}` +
             `${p.el.color ? ` data-color="${esc(p.el.color)}"` : ''}>`;
        s += `<rect class="hit" x="${p.x + 2}" y="${y - 44}" width="${CW - 4}" height="${G.RH - 4}"/>`;
        s += SYMBOLS[p.el.type](p, cx, y);
        s += `<text class="lbl" x="${cx}" y="${y - 31}" text-anchor="middle">${esc(p.el.label || '?')}</text>`;
        s += '</g>';
        // Cross-reference numbers next to L2, on the coil's line
        if (d.coil && refs[p.el.label]) {
          const t = refs[p.el.label].map((f) => `<tspan class="${f.nc ? 'nc' : ''}">${f.rung}${f.timed ? 'T' : ''}</tspan>`).join(', ');
          s += `<text class="xref" x="${L.L2x + 8}" y="${y + 5}">${t}</text>`;
        }
      }
      s += '</g>';
    });
    s += line(G.X0, G.TOP - 12, G.X0, bottom, 0, 'w rail');
    s += line(L.L2x, G.TOP - 12, L.L2x, bottom, 1, 'w rail');

    svg.setAttribute('viewBox', `0 0 ${L.width} ${L.height}`);
    svg.style.minWidth = Math.round(L.width * 0.64) + 'px';
    svg.style.maxWidth = Math.round(L.width * 1.45) + 'px';
    svg.innerHTML = s;
    svg.classList.toggle('editing', !!opts.editing);

    // Index the drawing once so updates are cheap
    const byNode = new Map();
    svg.querySelectorAll('[data-n]').forEach((e) => {
      const n = +e.dataset.n;
      if (!byNode.has(n)) byNode.set(n, []);
      byNode.get(n).push(e);
    });
    const devs = [...svg.querySelectorAll('.dev')].map((g) => ({
      g, id: g.dataset.id, label: g.dataset.label, a: +g.dataset.a, b: +g.dataset.b,
      bars: g.querySelectorAll('.bridge,.cbar'),
      tval: g.querySelector('.tval'), preset: +(LS.locate(circuit, g.dataset.id) || { item: {} }).item.preset || 0
    }));
    const flags = [...svg.querySelectorAll('.shortflag')];

    return {
      update(sim, running) {
        const v = sim.view, st = sim.s;
        svg.classList.toggle('running', running);
        byNode.forEach((els, n) => {
          const h = running && v.hot.has(n);
          els.forEach((e) => e.classList.toggle('hot', h));
        });
        for (const d of devs) {
          const closed = running && !!v.closed[d.id];
          d.g.classList.toggle('closed', closed);
          d.g.classList.toggle('on', running && !!v.on[d.id]);
          d.g.classList.toggle('pressed', running && !!st.inputs[d.label]);
          d.g.classList.toggle('tripped', running && !!st.tripped[d.label]);
          if (d.tval) {
            const t = st.timers[d.label];
            const txt = running && t ? `${fmt(t.acc)} / ${fmt(d.preset)} s` : `${fmt(d.preset)} s`;
            if (d.tval.textContent !== txt) d.tval.textContent = txt;
            d.g.classList.toggle('done', running && !!(t && t.done));
          }
          const h = closed && (v.hot.has(d.a) || v.hot.has(d.b));
          d.bars.forEach((b) => b.classList.toggle('hot', h));
        }
        flags.forEach((f, i) => f.classList.toggle('show', running && v.shorts.has(i)));
      }
    };
  };
})(window.LS = window.LS || {});
