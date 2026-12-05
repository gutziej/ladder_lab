/* layout.js — turns the circuit into positions on a grid AND into an
   electrical network (nodes joined by devices). The drawing and the
   simulator both use this, so what you see is exactly what is simulated.

   Node 0 is the L1 rail (after fuse FU1), node 1 is the L2 rail, node 2 is the
   L1 supply above the fuse. Every other wire junction gets its own number. */
(function (LS) {
  const G = LS.GEOM = { X0: 44, CW: 84, RH: 80, WY: 48, TOP: 100, RAILTOP: 28, FUSE1: 40, FUSE2: 70, GAP: 16, COMMENT: 18, XR: 66, MINCOLS: 5 };

  function measure(items) {
    let w = 0, h = 1;
    for (const it of items) { const m = measureItem(it); w += m.w; h = Math.max(h, m.h); }
    return { w, h };
  }
  function measureItem(it) {
    if (it.type !== 'PAR') return { w: 1, h: 1 };
    let w = 1, h = 0;
    for (const b of it.branches) { const m = measure(b); w = Math.max(w, m.w); h += m.h; }
    return { w, h: Math.max(h, 1) };
  }
  LS.measure = measure;

  const X = (c) => G.X0 + c * G.CW;

  LS.layout = function (circuit) {
    const cols = Math.max(G.MINCOLS, ...circuit.rungs.map((r) => measure(r.items).w));
    let next = 3;                       // 0 = L1 rail, 1 = L2, 2 = L1 supply before the fuse
    const newNode = () => next++;
    const out = { cols, rungs: [], width: X(cols) + G.XR, height: 0, L2x: X(cols) };
    let y = G.TOP;

    circuit.rungs.forEach((rung) => {
      const top = y + (rung.comment ? G.COMMENT : 0);
      const ctx = { rung, top: y, els: [], wires: [], edges: [], slots: [] };
      const rowY = (r) => top + r * G.RH + G.WY;
      const seg = (x1, y1, x2, y2, n) => ctx.wires.push({ x1, y1, x2, y2, n });

      // Lay a series string of items between node a and node b, W columns wide.
      // Extra width becomes a plain wire placed just before the first coil/light,
      // so outputs line up against L2 like a real print.
      // `ref` says which list this is ({rung:id} or {par:id, b:branchNo}) so the editor can find it.
      function series(items, col, row, W, a, b, ref) {
        if (!items.length) {               // empty rung or branch = open, waiting for a device
          ctx.slots.push({ ref, x1: X(col), x2: X(col + W), y: rowY(row) });
          return;
        }
        const pad = W - measure(items).w;
        let padAt = items.findIndex(LS.isLoad);
        if (padAt < 0) padAt = items.length;
        let c = col, prev = a;
        items.forEach((it, i) => {
          if (i === padAt && pad > 0) { seg(X(c), rowY(row), X(c + pad), rowY(row), prev); c += pad; }
          const nx = i === items.length - 1 ? b : newNode();
          c += item(it, c, row, prev, nx);
          prev = nx;
        });
        if (padAt === items.length && pad > 0) seg(X(c), rowY(row), X(c + pad), rowY(row), b);
      }

      function item(it, c, row, a, b) {
        if (it.type !== 'PAR') {
          ctx.els.push({ el: it, col: c, row, a, b, x: X(c), y: rowY(row) });
          ctx.edges.push({ a, b, el: it });
          return 1;
        }
        const W = measureItem(it).w;
        let r = row, last = row;
        it.branches.forEach((br, k) => { last = r; series(br, c, r, W, a, b, { par: it.id, b: k }); r += measure(br).h; });
        seg(X(c), rowY(row), X(c), rowY(last), a);           // left vertical of branch
        seg(X(c + W), rowY(row), X(c + W), rowY(last), b);   // right vertical of branch
        return W;
      }

      const m = measure(rung.items);
      series(rung.items, 0, 0, cols, 0, 1, { rung: rung.id });
      ctx.wireY = rowY(0);
      ctx.rows = m.h;
      ctx.bottom = top + m.h * G.RH;
      out.rungs.push(ctx);
      y = top + m.h * G.RH + G.GAP;
    });
    out.height = y + 8;
    return out;
  };
})(window.LS = window.LS || {});
