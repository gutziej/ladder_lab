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

  // Limit switch: terminals and a lever (normal position and actuated position)
  const limitSw = (p, cx, y, nc) => leads(p, 17.5) +
    `<circle class="w term" data-n="${p.a}" cx="${cx - 14}" cy="${y}" r="3.5"/>` +
    `<circle class="w term" data-n="${p.b}" cx="${cx + 14}" cy="${y}" r="3.5"/>` +
    (nc
      ? line(cx - 12, y + 4, cx + 17, y + 4, null, 'cbar lev-n') + line(cx - 12, y + 4, cx + 10, y + 16, null, 'cbar lev-a') +
        `<path class="sym actr" d="M${cx - 5} ${y - 6}L${cx} ${y + 2}L${cx + 5} ${y - 6}Z"/>`
      : line(cx - 12, y - 2, cx + 12, y - 15, null, 'cbar lev-n') + line(cx - 12, y - 4, cx + 12, y - 4, null, 'cbar lev-a') +
        `<path class="sym actr" d="M${cx - 5} ${y + 10}L${cx} ${y + 2}L${cx + 5} ${y + 10}Z"/>`);
  // Small marks under sensor contacts: a light beam for a photo-eye, a loop for a loop detector
  const eyeMark = (cx, y) => `<g class="sens"><circle cx="${cx - 13}" cy="${y + 24}" r="3.5"/>` +
    `<path class="beam" d="M${cx - 8} ${y + 24}H${cx + 12}"/><path d="M${cx + 7} ${y + 20}l5 4-5 4"/></g>`;
  const loopMark = (cx, y) => `<g class="sens"><rect x="${cx - 12}" y="${y + 19}" width="24" height="11" rx="3"/>` +
    `<rect x="${cx - 7}" y="${y + 22}" width="14" height="5" rx="1.5"/></g>`;
  // Float switch: NEMA style, a lever with a float ball under it
  const floatSw = (p, cx, y, nc) => limitSw(p, cx, y, nc).replace(/<path class="sym actr"[^>]*\/>/, '') +
    `<g class="sens"><path d="M${cx} ${y + (nc ? 4 : -4)}V${y + 16}"/><circle cx="${cx}" cy="${y + 21}" r="5"/></g>`;
  // Lever switches worked by the process (NEMA style): the lever with a stem down to its sensing element
  const leverSw = (p, cx, y, nc, el) => limitSw(p, cx, y, nc).replace(/<path class="sym actr"[^>]*\/>/, '') +
    `<g class="sens"><path d="M${cx} ${y + (nc ? 4 : -4)}V${y + 15}"/>${el}</g>`;
  const SENSE = {
    press: (cx, y) => `<path d="M${cx - 8} ${y + 23}A8 8 0 0 1 ${cx + 8} ${y + 23}Z"/>`,           // diaphragm
    flow: (cx, y) => `<path d="M${cx} ${y + 15}V${y + 28}M${cx} ${y + 17}l10 4-10 4"/>`,               // paddle flag
    temp: (cx, y) => `<path d="M${cx} ${y + 15}q-7 4 0 7t0 7"/>`                                        // bimetal element
  };
  // HOA selector contact: closed only in its own position
  const hoaSw = (p, cx, y, pos) => leads(p, 17.5) +
    `<circle class="w term" data-n="${p.a}" cx="${cx - 14}" cy="${y}" r="3.5"/>` +
    `<circle class="w term" data-n="${p.b}" cx="${cx + 14}" cy="${y}" r="3.5"/>` +
    line(cx - 11, y - 2, cx + 12, y - 14, null, 'cbar lev-open') +
    line(cx - 11, y - 4, cx + 11, y - 4, null, 'cbar lev-closed') +
    `<text class="sspos" x="${cx}" y="${y + 22}" text-anchor="middle">${pos}</text>`;
  const smark = (cx, y, t) => `<text class="smark" x="${cx}" y="${y + 28}" text-anchor="middle">${t}</text>`;
  const ncSlash = (cx, y) => line(cx - 15, y + 15, cx + 15, y - 15, null, 'sym');

  const SYMBOLS = {
    LS_NO: (p, cx, y) => limitSw(p, cx, y, false),
    LS_NC: (p, cx, y) => limitSw(p, cx, y, true),
    PE_NO: (p, cx, y) => contactPlates(p, cx, y) + eyeMark(cx, y),
    PE_NC: (p, cx, y) => contactPlates(p, cx, y) + ncSlash(cx, y) + eyeMark(cx, y),
    FS_NO: (p, cx, y) => floatSw(p, cx, y, false),
    FS_NC: (p, cx, y) => floatSw(p, cx, y, true),
    HOA_H: (p, cx, y) => hoaSw(p, cx, y, 'HAND'),
    HOA_A: (p, cx, y) => hoaSw(p, cx, y, 'AUTO'),
    ALT: (p, cx, y) => leads(p, 17) + `<circle class="coil" cx="${cx}" cy="${y}" r="17"/>` +
      `<text class="tontext" x="${cx}" y="${y + 4}" text-anchor="middle">ALT</text>`,
    IES_NO: (p, cx, y) => contactPlates(p, cx, y) + smark(cx, y, 'STALL'),
    IES_NC: (p, cx, y) => contactPlates(p, cx, y) + ncSlash(cx, y) + smark(cx, y, 'STALL'),
    EM_NO: (p, cx, y) => contactPlates(p, cx, y) + smark(cx, y, 'MON'),
    EM_NC: (p, cx, y) => contactPlates(p, cx, y) + ncSlash(cx, y) + smark(cx, y, 'MON'),
    PS_NO: (p, cx, y) => leverSw(p, cx, y, false, SENSE.press(cx, y)),
    PS_NC: (p, cx, y) => leverSw(p, cx, y, true, SENSE.press(cx, y)),
    FLS_NO: (p, cx, y) => leverSw(p, cx, y, false, SENSE.flow(cx, y)),
    FLS_NC: (p, cx, y) => leverSw(p, cx, y, true, SENSE.flow(cx, y)),
    TS_NO: (p, cx, y) => leverSw(p, cx, y, false, SENSE.temp(cx, y)),
    TS_NC: (p, cx, y) => leverSw(p, cx, y, true, SENSE.temp(cx, y)),
    ZS_NO: (p, cx, y) => limitSw(p, cx, y, false) + smark(cx, y + 2, 'VALVE'),
    ZS_NC: (p, cx, y) => limitSw(p, cx, y, true) + smark(cx, y + 2, 'VALVE'),
    PMR_OK: (p, cx, y) => contactPlates(p, cx, y) + smark(cx, y, 'PHASE'),
    PMR_F: (p, cx, y) => contactPlates(p, cx, y) + ncSlash(cx, y) + smark(cx, y, 'PHASE'),
    LK_NO: (p, cx, y) => contactPlates(p, cx, y) + smark(cx, y, 'LEAK'),
    LK_NC: (p, cx, y) => contactPlates(p, cx, y) + ncSlash(cx, y) + smark(cx, y, 'LEAK'),
    LD_NO: (p, cx, y) => contactPlates(p, cx, y) + loopMark(cx, y),
    LD_NC: (p, cx, y) => contactPlates(p, cx, y) + ncSlash(cx, y) + loopMark(cx, y),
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
    DET: (p, cx, y) => leads(p, 19) + `<rect class="coil det" x="${cx - 19}" y="${y - 12}" width="38" height="24" rx="3"/>` +
      `<text class="tontext" x="${cx}" y="${y + 4}" text-anchor="middle">DET</text>`,
    SOL: (p, cx, y) => leads(p, 19) + `<rect class="coil" x="${cx - 19}" y="${y - 12}" width="38" height="24" rx="2"/>` +
      `<path class="sym" d="M${cx - 13} ${y + 5}l4-10 4 10 4-10 4 10 4-10 4 10" style="stroke-width:1.4"/>` +
      `<text class="tontext" x="${cx}" y="${y + 26}" text-anchor="middle">SOL</text>`,
    BELL: (p, cx, y) => leads(p, 15) + `<path class="coil" d="M${cx - 15} ${y + 2}A15 15 0 0 1 ${cx + 15} ${y + 2}Z"/>` +
      `<circle class="coil" cx="${cx}" cy="${y + 7}" r="4"/>` + line(cx - 15, y, cx - 15, y + 2, p.a) + line(cx + 15, y, cx + 15, y + 2, p.b) +
      `<text class="tontext" x="${cx}" y="${y + 24}" text-anchor="middle">BELL</text>`,
    MLD: (p, cx, y) => leads(p, 19) + `<rect class="coil det" x="${cx - 19}" y="${y - 12}" width="38" height="24" rx="3"/>` +
      `<text class="tontext" x="${cx}" y="${y + 4}" text-anchor="middle">MLD</text>`,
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
    return `<svg class="icon" viewBox="0 12 84 62" aria-hidden="true">${SYMBOLS[type](p, 42, 44)}</svg>`;
  };

  /* opts: { editing, sel: Set of selected device ids, rung: selected rung id } */
  LS.render = function (svg, circuit, L, opts) {
    opts = opts || {};
    const sel = opts.sel || new Set();
    // Sheet columns pass: whole (the full circuit), startRung (rung number offset), cont (no fuse: a continued column)
    const whole = opts.whole || circuit, start = opts.startRung || 0;
    const refs = LS.crossRefs(whole);
    const bottom = L.height - 10;
    let s = '';

    const faults = opts.faults || {};
    const badge = (id, x, y) => faults[id]
      ? `<g class="fbadge"><title>Practice fault</title><circle cx="${x}" cy="${y}" r="8"/><text x="${x}" y="${y + 3.5}" text-anchor="middle">F</text></g>` : '';

    // Power rails and control fuse FU1 at the top of L1
    // With a control transformer the rails are its secondary, X1 and X2
    const pw = LS.powerOf(whole), r1 = pw ? 'X1' : 'L1', r2 = pw ? 'X2' : 'L2';
    s += `<text class="rail-t" x="${G.X0}" y="${G.RAILTOP - 10}" text-anchor="middle">${r1}</text>`;
    s += `<text class="rail-t" x="${L.L2x}" y="${G.RAILTOP - 10}" text-anchor="middle">${r2}</text>`;
    if (pw) s += `<text class="ctrlv" x="${(G.X0 + L.L2x) / 2}" y="${G.RAILTOP - 10}" text-anchor="middle">Control: ${LS.ctrlVolts(whole)} VAC from control transformer CT</text>`;
    s += `<line class="whit" x1="${G.X0}" y1="${G.RAILTOP}" x2="${G.X0}" y2="${G.FUSE1}" data-n="2"/>`;
    s += `<line class="whit" x1="${G.X0}" y1="${G.FUSE2}" x2="${G.X0}" y2="${bottom}" data-n="0"/>`;
    s += `<line class="whit" x1="${L.L2x}" y1="${G.RAILTOP}" x2="${L.L2x}" y2="${bottom}" data-n="1"/>`;
    const fm = (G.FUSE1 + G.FUSE2) / 2;
    if (opts.cont) s += line(G.X0, G.RAILTOP, G.X0, G.FUSE2, 0, 'w rail');
    else s += `<g class="dev fuse${sel.has(LS.FUSE_ID) ? ' sel' : ''}" data-id="${LS.FUSE_ID}" data-type="FUSE" data-label="FU1" data-a="2" data-b="0" data-vert="1" data-cx="${G.X0}" data-y="${fm}">` +
      `<rect class="hit" x="${G.X0 - 30}" y="${G.FUSE1 - 4}" width="60" height="${G.FUSE2 - G.FUSE1 + 8}"/>` +
      line(G.X0, G.RAILTOP, G.X0, G.FUSE1, 2, 'w rail') +
      `<rect class="fusebody" x="${G.X0 - 6}" y="${G.FUSE1}" width="12" height="${G.FUSE2 - G.FUSE1}" rx="3"/>` +
      line(G.X0, G.FUSE1, G.X0, G.FUSE2, null, 'cbar fuselink') +
      `<text class="lbl" x="${G.X0 - 12}" y="${fm + 5}" text-anchor="end">FU1</text>` +
      `<text class="blownflag" x="${G.X0 + 12}" y="${fm + 4}">BLOWN</text>` +
      badge(LS.FUSE_ID, G.X0 + 16, G.FUSE1 - 2) + `</g>`;

    L.rungs.forEach((r, ri) => {
      s += `<g class="rung" data-r="${ri}">`;
      if (opts.rung === r.rung.id)
        s += `<rect class="rungsel" x="4" y="${r.top - 6}" width="${L.width - 8}" height="${r.bottom - r.top + 4}" rx="8"/>`;
      s += `<rect class="rnhit" data-rung="${r.rung.id}" x="2" y="${r.wireY - 22}" width="${G.X0 - 6}" height="40" rx="8"/>`;
      s += `<text class="rn" x="${G.X0 - 12}" y="${r.wireY + 5}" text-anchor="end">${ri + 1 + start}</text>`;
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
      for (const w of r.wires) s += line(w.x1, w.y1, w.x2, w.y2, w.n) +
        `<line class="whit" x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}" data-n="${w.n}"/>`;
      for (const p of r.els) {
        const d = LS.DEVICES[p.el.type], cx = p.x + CW / 2, y = p.y;
        s += `<g class="dev${sel.has(p.el.id) ? ' sel' : ''}" data-id="${p.el.id}" data-type="${p.el.type}" data-label="${esc(p.el.label)}"` +
             ` data-a="${p.a}" data-b="${p.b}" data-cx="${cx}" data-y="${y}" data-rung="${ri + 1}"${d.input ? ` data-input="${d.input}"` : ''}` +
             `${p.el.color ? ` data-color="${esc(p.el.color)}"` : ''}>`;
        s += `<rect class="hit" x="${p.x + 2}" y="${y - 44}" width="${CW - 4}" height="${G.RH - 4}"/>`;
        s += SYMBOLS[p.el.type](p, cx, y);
        s += `<text class="lbl" x="${cx}" y="${y - 31}" text-anchor="middle">${esc(p.el.label || '?')}</text>`;
        s += badge(p.el.id, p.x + CW - 12, y - 36);
        s += '</g>';
        // Cross-reference numbers next to L2, on the coil's line
        if (d.coil && refs[p.el.label]) {
          const t = refs[p.el.label].map((f) => `<tspan class="${f.nc ? 'nc' : ''}">${f.rung}${f.timed ? 'T' : ''}</tspan>`).join(', ');
          s += `<text class="xref" x="${L.L2x + 8}" y="${y + 5}">${t}</text>`;
        }
      }
      s += '</g>';
    });
    s += line(G.X0, G.FUSE2, G.X0, bottom, 0, 'w rail');
    s += line(L.L2x, G.RAILTOP, L.L2x, bottom, 1, 'w rail');
    // Meter leads (shown only while measuring)
    s += `<g class="probes"><line class="plead red"/><line class="plead black"/>` +
         `<circle class="probe black" r="7"/><circle class="probe red" r="7"/></g>`;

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
    const fuseG = svg.querySelector('.dev.fuse');
    const pr = {
      g: svg.querySelector('.probes'), red: svg.querySelector('.probe.red'), black: svg.querySelector('.probe.black'),
      rl: svg.querySelector('.plead.red'), bl: svg.querySelector('.plead.black')
    };
    const place = (c, l, pt, dx) => {
      c.style.display = l.style.display = pt ? '' : 'none';
      if (!pt) return;
      c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y);
      l.setAttribute('x1', pt.x); l.setAttribute('y1', pt.y);
      l.setAttribute('x2', pt.x + dx); l.setAttribute('y2', pt.y - 26);
    };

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
          d.g.classList.toggle('act-on', running && !!v.act[d.id]);
          if (d.tval) {
            const t = st.timers[d.label];
            const txt = running && t ? `${fmt(t.acc)} / ${fmt(d.preset)} s` : `${fmt(d.preset)} s`;
            if (d.tval.textContent !== txt) d.tval.textContent = txt;
            d.g.classList.toggle('done', running && !!(t && t.done));
          }
          const h = closed && (v.hot.has(d.a) || v.hot.has(d.b));
          d.bars.forEach((b) => b.classList.toggle('hot', h));
        }
        flags.forEach((f, i) => f.classList.toggle('show', running && (v.shorts.has(i) || st.shortRung === i)));
        const fok = !running || v.fuse !== false;
        fuseG.classList.toggle('blown', !fok);
        fuseG.querySelector('.fuselink').classList.toggle('hot', running && fok);
      },
      // Show the meter leads: probes = {red:{x,y}|null, black:{x,y}|null}, or null to hide
      probes(p) {
        pr.g.style.display = p ? '' : 'none';
        if (!p) return;
        place(pr.red, pr.rl, p.red, 10);
        place(pr.black, pr.bl, p.black, -10);
      },
      // Highlight a device (the answer in a challenge) or clear with null
      mark(id) { svg.querySelectorAll('.dev').forEach((g) => g.classList.toggle('faulty', g.dataset.id === id)); },
      // "Why?" highlights: w = {id, block:[ids], path:[ids]} or null to clear
      why(w) {
        const blk = new Set(w ? w.block : []), pth = new Set(w ? w.path : []);
        devs.forEach((d) => {
          d.g.classList.toggle('why-sel', !!w && d.id === w.id);
          d.g.classList.toggle('why-block', blk.has(d.id));
          d.g.classList.toggle('why-path', pth.has(d.id));
        });
      }
    };
  };
})(window.LS = window.LS || {});
