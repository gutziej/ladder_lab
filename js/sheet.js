/* sheet.js — a clean drawing sheet for printing and exporting.

   LS.sheetSVG(circuit, meta) returns ONE standalone SVG (styles inside it):
     the ladder in black and white, a device list, the motor power circuit
     (if any) and a title block. Print, PNG and SVG all use this same sheet. */
(function (LS) {
  const E = LS.esc;
  const W = 1100;                                   // sheet width in drawing units

  // Black-and-white drawing styles (the app's colors and live states are left out)
  const STYLE = `
    text { font-family: Inter, Arial, Helvetica, sans-serif; fill: #000; }
    .frame { fill: #fff; stroke: #000; stroke-width: 2; }
    .lad line, .lad path, .lad circle, .lad rect, .lad ellipse { fill: none; stroke: #000; stroke-width: 2; }
    .lad .w.rail { stroke-width: 3; }
    .lad .term { fill: #fff; }
    .lad .whit, .lad .hit, .lad .rnhit, .lad .slot, .lad .probes, .lad .bridge, .lad .tripflag, .lad .blownflag,
    .lad .shortflag, .lad .fbadge, .lad .rungsel, .lad .emptyrung, .lad .lev-closed, .lad .lev-a { display: none; }
    .lad .actr { fill: #fff; }
    .lad .fusebody { fill: #fff; }
    .lad .lbl, .lad .rn { font-size: 13px; font-weight: 700; }
    .lad .rail-t { font-size: 15px; font-weight: 800; }
    .lad .cmt { font-size: 11px; font-style: italic; }
    .lad .xref { font-size: 12px; font-weight: 600; }
    .lad .xref .nc { text-decoration: underline; }
    .lad .tontext, .lad .lamptext { font-size: 10px; font-weight: 700; }
    .lad .tval, .lad .sspos, .lad .smark { font-size: 9.5px; font-weight: 600; }
    .lad .ctrlv { font-size: 11px; }
    .lad .sens .beam { stroke-dasharray: 3 3; }
    .pwr line, .pwr path, .pwr circle, .pwr rect { fill: none; stroke: #000; stroke-width: 1.6; }
    .pwr .n { stroke-dasharray: 4 3; }
    .pwr .dot { fill: #000; }
    .pwr .bridge, .pwr .rot, .pwr .cbflag { display: none; }
    .pwr .xfbox, .pwr .motor { fill: #fff; }
    .pwr .plbl, .pwr .psub, .pwr .mtxt { font-size: 9px; font-weight: 600; }
    .pwr .ptitle { font-size: 10px; font-weight: 700; }
    .h { font-size: 13px; font-weight: 800; }
    .t { font-size: 11px; }
    .tb { font-size: 11px; font-weight: 700; }
    .small { font-size: 9px; }
    .rule { stroke: #000; stroke-width: 1; }
    .rule.light { stroke: #999; }
  `;

  // One row per label: what it is, where it is used, and its settings
  function deviceRows(c) {
    const by = new Map();
    const dets = LS.detectorsOf(c);
    LS.allDevices(c).forEach(({ el, rung }) => {
      const key = el.label || '(no label)';
      const r = by.get(key) || { label: key, kinds: new Set(), rungs: new Set(), notes: new Set() };
      const d = LS.DEVICES[el.type];
      r.kinds.add(d.name.replace(/ \(.*\)$/, ''));
      r.rungs.add(rung + 1);
      if (el.type === 'TON') r.notes.add(`preset ${+el.preset || 0} s`);
      if (el.type === 'COIL' && el.drive) r.notes.add(el.drive === 'open' ? 'opens gate' : 'closes gate');
      if (el.type === 'COIL' && el.pump) r.notes.add(`runs pump ${el.pump}`);
      if (el.type.startsWith('LS_')) r.notes.add(`trips at gate ${el.pos === 'closed' ? 'fully closed' : 'fully open'}`);
      if (el.type.startsWith('FS_')) r.notes.add(`trips at ${((+el.level || 50) / 100 * LS.WELL_FT).toFixed(1)} ft`);
      if (el.type.startsWith('PS_')) r.notes.add(`trips at ${el.psi ?? 40} psi rising`);
      if (el.type.startsWith('ZS_')) r.notes.add(`trips at valve ${el.pos === 'closed' ? 'fully closed' : 'fully open'}`);
      if (el.tag) r.notes.add(`nameplate ${el.tag}`);
      if (el.type.startsWith('EM_')) r.notes.add(`monitors eye ${el.label}`);
      if (dets[el.label] && /^(LD_|DET)/.test(el.type)) {
        const x = dets[el.label];
        r.notes.add(`${x.ext ? 'external' : 'on-board'} detector, loop${x.loops.length > 1 ? 's' : ''} ${x.loops.join(' + ')}` +
          `${x.loops.length > 1 ? ' in ' + x.wiring : ''}, fail-${x.fail}`);
      }
      by.set(key, r);
    });
    return [...by.values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  }

  // Split text into lines of at most n characters (at spaces)
  function wrap(t, n) {
    const out = []; let cur = '';
    String(t).split(/\s+/).forEach((w) => {
      if ((cur + ' ' + w).trim().length > n && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
    });
    if (cur) out.push(cur);
    return out;
  }

  const COLGAP = 24;
  // Try 1, 2 or 3 columns. Pick the one that keeps the drawing big but not too tall.
  function bestColumns(c) {
    const n = c.rungs.length;
    let best = null;
    for (let k = 1; k <= Math.min(3, n); k++) {
      // split rungs into k groups of about equal drawn height
      const hs = c.rungs.map((r) => LS.layout({ ...c, rungs: [r] }).rungs[0]);
      const each = hs.map((r) => r.bottom - r.top + 4);
      const total = each.reduce((a, b) => a + b, 0);
      const parts = []; let cur = [], h = 0, start = 0;
      c.rungs.forEach((r, i) => {
        cur.push(r); h += each[i];
        const left = k - parts.length - 1;
        if (left > 0 && h >= total / k && n - i - 1 >= left) { parts.push({ rungs: cur, start }); start = i + 1; cur = []; h = 0; }
      });
      if (cur.length) parts.push({ rungs: cur, start });
      parts.forEach((p) => { p.L = LS.layout({ ...c, rungs: p.rungs }); });
      const width = parts.reduce((a, p) => a + p.L.width, 0) + COLGAP * (parts.length - 1);
      const height = Math.max(...parts.map((p) => p.L.height));
      const scale = Math.min(1.25, (W - 40 - COLGAP * (parts.length - 1)) / (width - COLGAP * (parts.length - 1)));
      // score: drawn height near a landscape page (about 560 units for the ladder), and big enough to read
      const drawn = height * scale;
      const score = (drawn > 560 ? (drawn - 560) * 2 : 0) + (scale < 0.75 ? (0.75 - scale) * 2000 : 0) - scale * 100;
      if (k === 1 && drawn <= 560) return { parts, scale, height, score };   // fits in one column: keep it simple
      if (!best || score < best.score) best = { parts, scale, height, score };
    }
    return best;
  }

  LS.sheetSVG = (circuit, meta) => {
    meta = meta || {};
    // 1. the ladder, drawn by the normal renderer into a scratch SVG, then restyled
    //    A tall ladder is split into side-by-side columns, like a real print; rung numbers continue.
    const cols = bestColumns(circuit);
    const s = cols.scale, ladH = cols.height * s;
    let body = '', x = 20;
    cols.parts.forEach((part, i) => {
      const sub = { ...circuit, rungs: part.rungs };
      const scratch = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      LS.render(scratch, sub, part.L, { whole: circuit, startRung: part.start, cont: i > 0 });
      body += `<g class="lad" transform="translate(${x} 20) scale(${s})">${scratch.innerHTML}</g>`;
      x += part.L.width * s + COLGAP;
    });

    // 2. bottom band: device list | power circuit | title block
    const y0 = 20 + ladH + 16;
    const rows = deviceRows(circuit);
    let ly = y0 + 16;
    let list = `<text class="h" x="20" y="${ly}">Device list</text>`;
    ly += 16;
    list += `<text class="tb" x="20" y="${ly}">Label</text><text class="tb" x="110" y="${ly}">Device</text>` +
      `<text class="tb" x="300" y="${ly}">Rung</text><text class="tb" x="350" y="${ly}">Settings</text>`;
    list += `<line class="rule" x1="20" y1="${ly + 4}" x2="620" y2="${ly + 4}"/>`;
    rows.forEach((r) => {
      const notes = wrap([...r.notes].join('; '), 46);
      const kinds = wrap([...r.kinds].join(', '), 32);
      const n = Math.max(1, notes.length, kinds.length);
      ly += 15;
      list += `<text class="tb" x="20" y="${ly}">${E(r.label)}</text>` +
        kinds.map((k, i) => `<text class="t" x="110" y="${ly + i * 13}">${E(k)}</text>`).join('') +
        `<text class="t" x="300" y="${ly}">${[...r.rungs].sort((a, b) => a - b).join(', ')}</text>` +
        notes.map((k, i) => `<text class="t" x="350" y="${ly + i * 13}">${E(k)}</text>`).join('');
      ly += (n - 1) * 13;
      list += `<line class="rule light" x1="20" y1="${ly + 5}" x2="620" y2="${ly + 5}"/>`;
    });
    const pw = LS.powerOf(circuit);
    if (pw) {
      const T = LS.POWER_TYPES[pw.type];
      ly += 22;
      list += `<text class="t" x="20" y="${ly}"><tspan class="tb">Power:</tspan> ${E(T.name)}, control ${LS.ctrlVolts(circuit)} VAC from transformer CT, fuse FU1, breaker CB1.</text>`;
    }
    const g = LS.gateOf(circuit);
    if (g) { ly += 15; list += `<text class="t" x="20" y="${ly}"><tspan class="tb">Gate:</tspan> travel ${g.travel} s${g.open ? `, ${E(g.open)} opens` : ''}${g.close ? `, ${E(g.close)} closes` : ''}.</text>`; }
    const wl = LS.wellOf(circuit);
    if (wl) { ly += 15; list += `<text class="t" x="20" y="${ly}"><tspan class="tb">Wet well:</tspan> ${LS.WELL_FT} ft deep, pumps ${LS.PUMP_GPM} gpm each.</text>`; }
    const listBottom = ly + 10;

    let pwr = '', pwrBottom = y0;
    if (pw) {
      const box = document.createElement('div');
      new LS.PowerView(box).build(circuit);
      const p = box.querySelector('svg');
      const vb = p.getAttribute('viewBox').split(' ').map(Number);
      const ps = 270 / vb[2];
      pwr = `<text class="h" x="640" y="${y0 + 16}">Motor power circuit</text>` +
        `<g class="pwr" transform="translate(640 ${y0 + 22}) scale(${ps})">${p.innerHTML}</g>`;
      pwrBottom = y0 + 22 + vb[3] * ps;
    }

    // title block, bottom right
    const tbW = 170, tbX = W - 20 - tbW;
    const name = wrap(circuit.name || 'Untitled', 24).slice(0, 3);
    const tbRows = [
      ['DRAWN BY', meta.by || ''], ['DATE', meta.date || LS.today()], ['DWG NO.', meta.dwg || ''], ['SHEET', '1 OF 1']
    ];
    const tbH = 34 + name.length * 15 + tbRows.length * 22 + 30;
    const bandBottom = Math.max(listBottom, pwrBottom, y0 + tbH) + 10;
    const H = bandBottom + 20;
    const ty = H - 20 - tbH;
    let tb = `<rect class="frame" x="${tbX}" y="${ty}" width="${tbW}" height="${tbH}"/>` +
      `<text class="small" x="${tbX + 8}" y="${ty + 14}">LADDER LAB · TRAINING DRAWING</text>` +
      name.map((t, i) => `<text class="h" x="${tbX + 8}" y="${ty + 32 + i * 15}">${E(t)}</text>`).join('');
    let yy = ty + 32 + name.length * 15 - 6;
    tbRows.forEach(([k, v]) => {
      tb += `<line class="rule" x1="${tbX}" y1="${yy}" x2="${tbX + tbW}" y2="${yy}"/>` +
        `<text class="small" x="${tbX + 8}" y="${yy + 9}">${k}</text><text class="tb" x="${tbX + 8}" y="${yy + 19}">${E(v)}</text>`;
      yy += 22;
    });
    tb += `<line class="rule" x1="${tbX}" y1="${yy}" x2="${tbX + tbW}" y2="${yy}"/>` +
      `<text class="small" x="${tbX + 8}" y="${yy + 12}">For training only.</text>` +
      `<text class="small" x="${tbX + 8}" y="${yy + 23}">Not for construction or field use.</text>`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
      `<style>${STYLE}</style>` +
      `<rect class="frame" x="4" y="4" width="${W - 8}" height="${H - 8}"/>` +
      body + `<line class="rule" x1="20" y1="${y0}" x2="${W - 20}" y2="${y0}"/>` + list + pwr + tb + `</svg>`;
  };

  /* ---------- printing and downloads ---------- */
  const save = (blob, name) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  const base = (c) => LS.fileName(c.name).replace(/\.json$/, '');

  LS.printSheet = (circuit, meta) => {
    const holder = document.getElementById('printsheet');
    holder.innerHTML = LS.sheetSVG(circuit, meta);
    // Landscape or portrait, whichever the sheet's shape fits best
    const vb = holder.querySelector('svg').viewBox.baseVal;
    let ps = document.getElementById('pagesize');
    if (!ps) { ps = document.createElement('style'); ps.id = 'pagesize'; document.head.appendChild(ps); }
    ps.textContent = `@media print { @page { size: ${vb.width >= vb.height * 0.9 ? 'landscape' : 'portrait'}; margin: 0.35in; } }`;
    document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); holder.innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 50);
  };
  LS.saveSVG = (circuit, meta) => save(new Blob([LS.sheetSVG(circuit, meta)], { type: 'image/svg+xml' }), base(circuit) + '.svg');
  LS.savePNG = (circuit, meta) => new Promise((resolve, reject) => {
    const svg = LS.sheetSVG(circuit, meta);
    const m = svg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
    const w = +m[1], h = +m[2], k = 2;                  // 2x for a sharp picture
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      cv.toBlob((b) => { if (!b) return reject(new Error('no image')); save(b, base(circuit) + '.png'); resolve(); }, 'image/png');
    };
    img.onerror = () => reject(new Error('Could not draw the picture.'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
})(window.LS = window.LS || {});
