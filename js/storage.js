/* storage.js — "My circuits" kept in this browser on this device,
   plus Export (download a backup file) and Import (read one back).

   Backup file format (plain JSON, readable in any text editor):
   { "app": "ladder-lab", "format": 1, "exported": "...", "circuits": [ circuit, ... ] } */
(function (LS) {
  const KEY = 'ladderlab.library';

  const read = () => {
    try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; }
    catch { return []; }
  };
  const write = (list) => {
    try { localStorage.setItem(KEY, JSON.stringify(list)); return true; }
    catch { return false; }                      // storage full or blocked
  };

  /* ---------- checking a circuit from a file (never trust a file) ---------- */
  function cleanItems(arr, depth) {
    if (!Array.isArray(arr) || depth > 12) throw new Error('The file has a damaged rung.');
    return arr.slice(0, 60).map((it) => {
      if (it && it.type === 'PAR') {
        const br = Array.isArray(it.branches) ? it.branches.slice(0, 20) : [];
        return { id: LS.uid('p'), type: 'PAR', branches: br.map((b) => cleanItems(b, depth + 1)) };
      }
      if (!it || !Object.prototype.hasOwnProperty.call(LS.DEVICES, it.type))
        throw new Error(`The file uses a symbol this version doesn't know (${String(it && it.type).slice(0, 20)}).`);
      const o = { id: LS.uid('d'), type: it.type, label: String(it.label ?? '').toUpperCase().slice(0, 14) };
      if (it.tag) o.tag = String(it.tag).toUpperCase().slice(0, 12);
      if (it.color) o.color = String(it.color).replace(/[^a-zA-Z]/g, '').slice(0, 10);
      if (it.fault && LS.validFault(it.type, it.fault)) o.fault = it.fault;
      if (it.pos === 'open' || it.pos === 'closed') o.pos = it.pos;
      if (it.drive === 'open' || it.drive === 'close') o.drive = it.drive;
      if (it.pump === 1 || it.pump === 2) o.pump = it.pump;
      if (it.level != null && isFinite(+it.level)) o.level = Math.min(98, Math.max(2, Math.round(+it.level)));
      if (it.psi != null && isFinite(+it.psi)) o.psi = Math.min(300, Math.max(1, Math.round(+it.psi)));
      if (it.preset != null) o.preset = Math.min(3600, Math.max(0, +it.preset || 0));
      return o;
    });
  }
  LS.sanitize = (c) => {
    if (!c || !Array.isArray(c.rungs)) throw new Error('This is not a Ladder Lab circuit.');
    const out = {
      name: String(c.name || 'Imported circuit').slice(0, 50),
      rungs: c.rungs.slice(0, 200).map((r) => ({
        id: LS.uid('r'), comment: String((r && r.comment) || '').slice(0, 60), items: cleanItems(r && r.items, 0)
      }))
    };
    if (!out.rungs.length) out.rungs.push(LS.rung([]));
    if (c.id) out.id = String(c.id).slice(0, 40);
    if (c.fuseFault === 'blown') out.fuseFault = 'blown';
    if (+c.gateTravel >= 1 && +c.gateTravel <= 120) out.gateTravel = +c.gateTravel;
    if (c.well && typeof c.well === 'object') {
      out.well = {};
      if (LS.WELL_FAULTS.some((x) => x[0] === c.well.fault)) out.well.fault = c.well.fault;
    }
    if (c.detectors && typeof c.detectors === 'object') {
      out.detectors = {};
      Object.entries(c.detectors).slice(0, 20).forEach(([lab, d]) => {
        if (!d || typeof d !== 'object') return;
        const loops = (Array.isArray(d.loops) ? d.loops : []).filter((n) => LS.LOOP_NAMES.includes(n));
        const lf = {};
        Object.entries(d.loopFaults || {}).forEach(([n, f]) => { if (LS.LOOP_NAMES.includes(n) && (f === 'open' || f === 'short')) lf[n] = f; });
        out.detectors[String(lab).toUpperCase().slice(0, 14)] = {
          loops: [...new Set(loops)], wiring: d.wiring === 'parallel' ? 'parallel' : 'series',
          fail: d.fail === 'safe' ? 'safe' : 'secure', loopFaults: lf
        };
      });
    }
    if (c.power && LS.POWER_TYPES[c.power.type]) {
      out.power = { type: c.power.type, ctrl: +c.power.ctrl === 24 ? 24 : 120 };
      if (LS.powerFaults(c.power.type).some((x) => x[0] === c.power.fault)) out.power.fault = c.power.fault;
    }
    if (c.example) out.example = String(c.example).slice(0, 10);
    LS.normalize(out);
    return out;
  };

  /* ---------- the library ---------- */
  LS.lib = {
    all: () => read().sort((a, b) => b.updated - a.updated),
    get: (id) => { const e = read().find((x) => x.id === id); return e ? JSON.parse(JSON.stringify(e.circuit)) : null; },
    put(circuit) {                               // add or update; circuit.id must be set
      const list = read();
      const entry = { id: circuit.id, name: circuit.name, updated: Date.now(), circuit };
      const i = list.findIndex((x) => x.id === circuit.id);
      if (i >= 0) list[i] = entry; else list.push(entry);
      return write(list);
    },
    remove(id) { return write(read().filter((x) => x.id !== id)); },
    nextName() {
      const names = new Set(read().map((x) => x.name));
      let n = 1; while (names.has('Circuit ' + n)) n++;
      return 'Circuit ' + n;
    },

    /* Download a backup file. Works in normal browsers; some app previews block downloads. */
    download(circuits, filename) {
      const data = {
        app: 'ladder-lab', format: 1, exported: new Date().toString(),
        circuits: circuits.map((c) => { const x = JSON.parse(JSON.stringify(c)); delete x.id; return x; })
      };
      const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    },

    /* Read a backup file's text; returns cleaned circuits (with new ids) or throws */
    parse(text) {
      let data;
      try { data = JSON.parse(text); } catch { throw new Error('That file is not a Ladder Lab backup (it is not JSON).'); }
      const list = Array.isArray(data && data.circuits) ? data.circuits : data && data.rungs ? [data] : null;
      if (!list || !list.length) throw new Error('No circuits found in that file.');
      return list.slice(0, 500).map((c) => { const x = LS.sanitize(c); x.id = LS.uid('c'); return x; });
    }
  };

  LS.fileName = (name) => (String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'circuit') + '.json';
  LS.today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
})(window.LS = window.LS || {});
