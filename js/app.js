/* app.js — wires the page together: menus, Run/Stop, the operator
   station (big touch buttons), checks and settings. */
{
  const $ = (s) => document.querySelector(s);
  const svg = $('#ladder'), station = $('#station');
  let circuit, layout, sim, drawing, running = false, timer = null, last = 0;
  const history = [], future = [];           // undo / redo (saved copies of the circuit)

  /* ---------- settings and autosave (remembered on this device) ---------- */
  const store = {
    get(k, d) { try { return localStorage.getItem('ladderlab.' + k) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('ladderlab.' + k, v); } catch { /* private mode */ } }
  };
  const hotSel = $('#hotcolor'), themeSel = $('#theme');
  hotSel.value = store.get('hotcolor', 'amber');
  themeSel.value = store.get('theme', 'dark');
  const applyLook = () => {
    document.documentElement.dataset.hot = hotSel.value; store.set('hotcolor', hotSel.value);
    document.documentElement.dataset.theme = themeSel.value; store.set('theme', themeSel.value);
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = themeSel.value === 'light' ? '#e9eef3' : '#0c1319';
  };
  hotSel.addEventListener('change', applyLook);
  themeSel.addEventListener('change', applyLook);
  applyLook();

  /* ---------- side panel tabs (Edit/Station, Steps, Checks, Settings) ---------- */
  const phone = window.matchMedia('(max-width: 900px)');
  let tab = 'ctl';
  const setTab = (t) => {
    if (t === 'ctl' && phone.matches) t = 'steps';    // on phones the editor and station are bottom sheets
    tab = t;
    document.querySelectorAll('.tabs [data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === t));
    document.querySelectorAll('.panes .pane').forEach((p) => p.classList.toggle('show', p.dataset.pane === t));
  };
  $('.tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  phone.addEventListener('change', () => setTab(phone.matches && tab === 'ctl' ? 'steps' : tab));
  setTab('ctl');
  // Keep the open circuit (so a reload brings it back), and if it is in
  // My circuits, update it there too.
  const save = () => {
    store.set('circuit', JSON.stringify(circuit));
    if (circuit.id) LS.lib.put(circuit);
  };

  /* ---------- the app object the editor talks to ---------- */
  const app = {
    get circuit() { return circuit; },
    snapshot() {                              // remember the circuit before a change
      const j = JSON.stringify(circuit);
      if (history[history.length - 1] !== j) {
        history.push(j);
        if (history.length > 200) history.shift();
        future.length = 0;
      }
    },
    edit(fn) { app.snapshot(); fn(circuit); LS.normalize(circuit); save(); },
    replace(c) { if (running) { running = false; stopTimer(); releaseAll(); } app.snapshot(); circuit = c; save(); app.redraw(); },
    save() { save(); },
    newCircuit() { const c = LS.newCircuit(); c.id = LS.uid('c'); c.name = LS.lib.nextName(); app.replace(c); },
    undo() { if (!history.length) return; future.push(JSON.stringify(circuit)); circuit = JSON.parse(history.pop()); save(); app.redraw(); },
    redo() { if (!future.length) return; history.push(JSON.stringify(circuit)); circuit = JSON.parse(future.pop()); save(); app.redraw(); },
    canUndo: () => history.length > 0,
    canRedo: () => future.length > 0,
    touched(panelToo) { save(); redrawDrawing(); if (panelToo) editor.renderPanel(); },
    redraw() { redrawDrawing(); editor.renderPanel(); }
  };
  const editor = new LS.Editor(app, $('#editor'));
  const yard = new LS.GateView($('#yard'), (label) => toggleField(label));
  const power = new LS.PowerView($('#power'));
  let inflow = 200;                          // wet well inflow (gpm), kept between runs
  const well = new LS.WellView($('#well'), (v) => { inflow = v; if (sim.s.well.has) sim.s.well.inflow = v; refresh(); });
  const trouble = new LS.Trouble({
    circuit: () => circuit, layout: () => layout, sim: () => sim, drawing: () => drawing, svg: () => svg,
    running: () => running, restart: () => start(), refresh: () => refresh()
  }, $('#tbar'));

  /* ---------- drawing the current circuit ---------- */
  function redrawDrawing() {
    stopTimer();
    editor.validate();
    layout = LS.layout(circuit);
    sim = new LS.Sim(circuit, layout);
    sim.faults = trouble.faults();
    sim.powerFault = trouble.ch ? '' : ((LS.powerOf(circuit) || {}).fault || '');
    if (sim.s.well.has) { sim.s.well.inflow = inflow; if (trouble.ch) sim.s.well.fault = ''; }
    drawing = LS.render(svg, circuit, layout,
      Object.assign(running ? {} : editor.drawOpts(), { faults: trouble.shownFaults() }));
    $('#cname').textContent = circuit.name + (circuit.id ? '' : ' (not saved)');
    buildStation();
    yard.build(circuit);
    power.build(circuit);
    well.build(circuit, inflow);
    showChecks();
    showHowto();
    trouble.afterDraw();
    if (running) startTimer();
    refresh();
  }

  function showHowto() {
    const ex = LS.EXAMPLES.find((x) => x.id === circuit.example);
    $('#howto-title').textContent = ex ? 'Try it' : 'Build a stop/start circuit yourself';
    $('#howto').innerHTML = (ex ? ex.steps : LS.BUILD_STEPS).map((t) => `<li>${t}</li>`).join('');
  }

  /* ---------- Run / Stop ---------- */
  function startTimer() { last = performance.now(); clearInterval(timer); timer = setInterval(tick, 20); } // ~50 scans a second
  function stopTimer() { clearInterval(timer); timer = null; }
  function start() {
    if (document.activeElement) document.activeElement.blur();
    running = true;
    if (tab !== 'set') setTab('ctl');
    releaseAll();
    redrawDrawing();                         // redraw without edit highlights, fresh simulator
    tick();
  }
  function stop() {
    running = false;
    if (tab !== 'set') setTab('ctl');
    trouble.stopped();
    stopTimer();
    releaseAll();
    app.redraw();                            // back to edit mode
  }
  function tick() {
    const now = performance.now();
    sim.scan((now - last) / 1000);
    last = now;
    refresh();
  }
  $('#runbtn').addEventListener('click', () => (running ? stop() : start()));

  function refresh() {
    drawing.update(sim, running);
    const rb = $('#runbtn');
    rb.textContent = running ? 'Stop' : 'Run';
    rb.classList.toggle('is-running', running);
    document.body.classList.toggle('running', running);
    const hide = running && trouble.hidden();
    svg.classList.toggle('hidepower', hide);
    document.body.classList.toggle('challenge', hide);
    const fuseOut = running && !sim.fuseOK();
    const st = $('#status');
    st.textContent = !running ? 'Edit mode. Tap Run to power the circuit.'
      : hide ? 'Troubleshooting challenge'
      : running && sim.s.well.overflow ? 'Wet well overflow! Inflow is more than the pumps are moving. Check the pumps, floats and alarm.'
      : running && sim.s.power.cbTripped ? 'Breaker CB1 tripped: both gate contactors closed at once (phase-to-phase short). Control power is out. Fix the interlocks, then tap Reset CB1.'
      : fuseOut && sim.s.shortRung != null ? `Fuse FU1 blew: short circuit on rung ${sim.s.shortRung + 1}. Fix the rung, then tap Replace fuse.`
      : fuseOut ? 'Fuse FU1 is blown (practice fault). Nothing gets power.'
      : 'Running';
    st.classList.toggle('bad', (fuseOut || (running && sim.s.power.cbTripped)) && !hide);
    trouble.refresh();
    $('#scan').textContent = running ? `scan ${sim.scans}` : '';
    updateStation();
    yard.update(sim, running);
    power.update(sim, running);
    well.update(sim, running);
  }

  /* ---------- operator inputs ---------- */
  const held = new Map();                    // pointerId -> label being held
  function press(label, on) {
    if (!running) return;
    sim.s.inputs[label] = on;
    tick();
  }
  function releaseAll() {
    held.clear();
    if (sim) sim.s.inputs = {};
  }
  function toggleSS(label) {
    if (!running) return;
    sim.s.switches[label] = !sim.s.switches[label];
    tick();
  }
  function toggleField(label) {               // photo-eye beam, car on a loop, hand-worked limit
    if (!running) return;
    sim.s.field[label] = !sim.s.field[label];
    tick();
  }
  function setHOA(label, pos) {                // pos: 'H', 'O' or 'A'; no pos = next position
    if (!running) return;
    const order = ['H', 'O', 'A'], cur = sim.s.hoa[label] || 'A';
    sim.s.hoa[label] = pos || order[(order.indexOf(cur) + 1) % 3];
    tick();
  }
  function toggleOL(label) {
    if (!running) return;
    sim.s.tripped[label] = !sim.s.tripped[label];
    tick();
  }
  function holdable(el, getLabel) {
    el.addEventListener('pointerdown', (e) => {
      const lab = getLabel(e);
      if (!lab || !running) return;
      e.preventDefault();
      held.set(e.pointerId, lab);
      try { el.setPointerCapture(e.pointerId); } catch { /* ok */ }
      press(lab, true);
    });
    const up = (e) => {
      const lab = held.get(e.pointerId);
      if (lab == null) return;
      held.delete(e.pointerId);
      if (![...held.values()].includes(lab)) press(lab, false);
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => el.addEventListener(t, up));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  // Release everything if the app loses focus (so a button can't get stuck)
  window.addEventListener('blur', () => { releaseAll(); if (running) tick(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAll(); if (running) tick(); } });

  // Tapping symbols on the ladder itself
  holdable(svg, (e) => {
    if (trouble.capturing()) return null;               // meter or challenge is using taps
    const g = e.target.closest('.dev[data-input="pb"]');
    return g ? g.dataset.label : null;
  });
  svg.addEventListener('click', (e) => {
    if (!running) return editor.tap(e.target);           // edit mode: select things
    if (trouble.tap(e)) return;                          // meter probe or challenge guess
    const g = e.target.closest('.dev[data-input="ol"],.dev[data-input="ss"],.dev[data-input="field"],.dev[data-input="hoa"]');
    if (!g) return;
    if (g.dataset.input === 'hoa') return setHOA(g.dataset.label);
    if (g.dataset.input === 'field') {
      // limit switches follow the gate when there is one
      if (!(sim.s.gate.has && g.dataset.type.startsWith('LS_'))) toggleField(g.dataset.label);
    } else (g.dataset.input === 'ol' ? toggleOL : toggleSS)(g.dataset.label);
  });

  /* ---------- operator station (big buttons, lights, coil status) ---------- */
  function buildStation() {
    const devs = LS.allDevices(circuit).map((d) => d.el);
    // One station control per label. If a button has several contact blocks,
    // use the one with a nameplate (or the NO block) for its colour and name.
    const uniq = (arr) => {
      const m = new Map();
      for (const e of arr) {
        const cur = m.get(e.label);
        if (!cur || (!cur.tag && e.tag) || (!cur.tag && !e.tag && cur.type === 'PB_NC' && e.type === 'PB_NO')) m.set(e.label, e);
      }
      return [...m.values()];
    };
    const pbs = uniq(devs.filter((e) => LS.DEVICES[e.type].input === 'pb' && e.label));
    const sss = uniq(devs.filter((e) => e.type === 'SS' && e.label));
    const tons = uniq(devs.filter((e) => e.type === 'TON' && e.label));
    const ols = uniq(devs.filter((e) => e.type === 'OL' && e.label));
    const lamps = devs.filter((e) => e.type === 'LIGHT');
    const bells = devs.filter((e) => e.type === 'BELL');
    const hoas = [...new Set(devs.filter((e) => LS.DEVICES[e.type].input === 'hoa' && e.label).map((e) => e.label))];
    // Sensors get station switches unless a picture (gate yard, wet well) works them
    const noGate = !LS.gateOf(circuit);
    const noWell = !LS.wellOf(circuit);
    const sens = uniq(devs.filter((e) => { const k = LS.DEVICES[e.type].sensor;
      return k && k !== 'loop' && !(k === 'float' && !noWell) && !(/^(limit|eye|ies)$/.test(k) && !noGate) && e.label; }));
    if (noGate) LS.allLoops(circuit).forEach((n) => sens.push({ label: 'L:' + n, type: 'LD_NO', show: n }));
    const SENS = { float: ['Raise', 'Lower', 'float'], ies: ['Trip', 'Release', 'obstruction'], limit: ['Trip', 'Release', 'limit switch'], eye: ['Block', 'Clear', 'photo-eye'], loop: ['Car on', 'Car off', 'loop'],
      press: ['Raise psi', 'Drop psi', 'pressure switch'], flow: ['Flow', 'No flow', 'flow switch'], valve: ['Trip', 'Release', 'valve switch'],
      temp: ['Overheat', 'Cool down', 'motor temp'], phase: ['Lose phase', 'Restore', 'phase monitor'], leak: ['Leak', 'Dry out', 'seal leak'] };
    const coils = uniq(devs.filter((e) => e.type === 'COIL' && e.label));
    const E = LS.esc;

    station.innerHTML =
      `<h2>Operator station</h2>` +
      `<button type="button" class="stoggle" data-stoggle>${document.body.classList.contains('station-min') ? 'Show controls' : 'Hide controls'}</button>` +
      `<div class="ops">` +
      pbs.map((e) => {
        const col = e.color || (e.type === 'PB_NC' ? 'red' : 'green');
        return `<div class="op"><button class="pb ${E(col)}" data-pb="${E(e.label)}" aria-label="${E(e.label)}, press and hold"><span></span></button>` +
          `<div class="tag">${E(e.tag || e.label)}</div><div class="sub">${E(e.label)}</div></div>`;
      }).join('') +
      hoas.map((l) => `<div class="op hoaop"><div class="hoa" data-hoa="${E(l)}" role="radiogroup" aria-label="${E(l)} Hand Off Auto">` +
        ['H', 'O', 'A'].map((p) => `<button type="button" data-pos="${p}" aria-label="${{ H: 'Hand', O: 'Off', A: 'Auto' }[p]}">${p}</button>`).join('') +
        `</div><div class="tag">${E(l)}</div><div class="sub">hand-off-auto</div></div>`).join('') +
      sss.map((e) => `<div class="op"><button class="ssw" data-ss="${E(e.label)}" role="switch" aria-checked="false" aria-label="${E(e.label)} selector switch">` +
        `<span class="pos">OFF</span><span class="pos on">ON</span><i></i></button>` +
        `<div class="tag">${E(e.tag || e.label)}</div><div class="sub">${E(e.label)}</div></div>`).join('') +
      lamps.map((e) => `<div class="op"><span class="lamp-i" data-lamp="${E(e.id)}" data-color="${E(e.color || 'R')}"></span>` +
        `<div class="tag">${E(e.tag || e.label)}</div><div class="sub">${E(e.label)}</div></div>`).join('') +
      bells.map((e) => `<div class="op"><span class="bell-i" data-lamp="${E(e.id)}" aria-label="${E(e.label)} bell">` +
        `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 5c-7 0-11 6-11 13v8l-4 5h30l-4-5v-8C31 11 27 5 20 5z"/><circle cx="20" cy="34" r="3.5"/></svg></span>` +
        `<div class="tag">${E(e.tag || e.label)}</div><div class="sub">alarm bell</div></div>`).join('') +
      sens.map((e) => { const k = SENS[LS.DEVICES[e.type].sensor];
        return `<div class="op"><button class="olbtn fldbtn" data-fld="${E(e.label)}" data-on="${k[1]}" data-off="${k[0]}">${k[0]}</button>` +
          `<div class="tag">${E(e.show || e.label)}</div><div class="sub">${k[2]}</div></div>`; }).join('') +
      (LS.powerOf(circuit) ? `<div class="op cbop" hidden><button class="olbtn fusebtn" data-cb>Reset</button>` +
        `<div class="tag">CB1</div><div class="sub">breaker</div></div>` : '') +
      `<div class="op fuseop" hidden><button class="olbtn fusebtn" data-fuse>Replace</button>` +
        `<div class="tag">FU1</div><div class="sub">fuse</div></div>` +
      ols.map((e) => `<div class="op olop"><button class="olbtn" data-ol="${E(e.label)}">Trip</button>` +
        `<div class="tag">${E(e.label)}</div><div class="sub">overload</div></div>`).join('') +
      `</div>` +
      (coils.length || tons.length ? `<div class="coils">` + coils.map((e) =>
        `<span class="coilst" data-coil="${E(e.label)}"><i></i>${E(e.label)}</span>`).join('') +
        tons.map((e) => `<span class="coilst tmr" data-coil="${E(e.label)}" data-tmr="${E(e.label)}"><i></i>${E(e.label)} <b>0.0 s</b><u></u></span>`).join('') +
        `</div>` : '');

    station.querySelectorAll('[data-pb]').forEach((b) => {
      holdable(b, () => b.dataset.pb);
      b.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(b.dataset.pb, true); } });
      b.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') press(b.dataset.pb, false); });
    });
    station.querySelectorAll('[data-ol]').forEach((b) => b.addEventListener('click', () => toggleOL(b.dataset.ol)));
    station.querySelectorAll('[data-ss]').forEach((b) => b.addEventListener('click', () => toggleSS(b.dataset.ss)));
    station.querySelectorAll('[data-fld]').forEach((b) => b.addEventListener('click', () => toggleField(b.dataset.fld)));
    station.querySelectorAll('[data-hoa] button').forEach((b) => b.addEventListener('click', () => setHOA(b.parentElement.dataset.hoa, b.dataset.pos)));
    station.querySelector('[data-stoggle]').addEventListener('click', (e) => {
      const min = document.body.classList.toggle('station-min');   // phone: shrink the bottom bar
      e.currentTarget.textContent = min ? 'Show controls' : 'Hide controls';
    });
    const cb = station.querySelector('[data-cb]');
    if (cb) cb.addEventListener('click', () => {
      if (!running) return;
      sim.s.power.cbTripped = false;                     // reset the breaker
      tick();
    });
    station.querySelector('[data-fuse]').addEventListener('click', () => {
      if (!running) return;
      sim.s.fuseBlown = false; sim.s.shortRung = null;   // put a new fuse in
      tick();
    });
  }

  function updateStation() {
    const s = sim.s, v = sim.view;
    station.classList.toggle('live', running);
    station.querySelectorAll('[data-pb]').forEach((b) => { b.classList.toggle('down', running && !!s.inputs[b.dataset.pb]); b.disabled = !running; });
    station.querySelectorAll('[data-lamp]').forEach((l) => l.classList.toggle('lit', running && !!v.on[l.dataset.lamp]));
    station.querySelectorAll('[data-ol]').forEach((b) => {
      const t = running && !!s.tripped[b.dataset.ol];
      b.textContent = t ? 'Reset' : 'Trip';
      b.classList.toggle('tripped', t);
      b.disabled = !running;
    });
    station.querySelectorAll('[data-fld]').forEach((b) => {
      const on = running && !!s.field[b.dataset.fld];
      b.textContent = on ? b.dataset.on : b.dataset.off;
      b.classList.toggle('tripped', on);
      b.disabled = !running;
    });
    station.querySelectorAll('[data-hoa]').forEach((g) => {
      const cur = running ? (s.hoa[g.dataset.hoa] || 'A') : '';
      g.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.pos === cur); b.disabled = !running; });
    });
    const cbop = station.querySelector('.cbop');
    if (cbop) cbop.hidden = !(running && s.power.cbTripped);
    const fop = station.querySelector('.fuseop');
    fop.hidden = !(running && (trouble.ch || !sim.fuseOK()));
    station.querySelectorAll('[data-ss]').forEach((b) => {
      const on = running && !!s.switches[b.dataset.ss];
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', on);
      b.disabled = !running;
    });
    station.querySelectorAll('[data-tmr]').forEach((c) => {
      const t = running && s.timers[c.dataset.tmr];
      const pre = t ? t.pre : 0, acc = t ? t.acc : 0;
      c.querySelector('b').textContent = `${acc.toFixed(1)} s`;
      c.querySelector('u').style.width = pre ? `${(100 * acc / pre).toFixed(1)}%` : '0';
    });
    station.querySelectorAll('[data-coil]').forEach((c) => {
      const on = running && !!s.coils[c.dataset.coil];
      c.classList.toggle('on', on);
      c.title = on ? 'energized' : 'de-energized';
    });
  }

  function showChecks() {
    const list = LS.check(circuit);
    const badge = $('#checkbadge');
    badge.hidden = !list.length; badge.textContent = list.length;
    $('#checks').innerHTML = list.length
      ? list.map((t) => `<li class="warn">${LS.esc(t)}</li>`).join('')
      : '<li class="ok">No problems found. Every contact has a matching coil.</li>';
  }

  // Keep page content clear of the phone's bottom bar, however tall it gets
  const barRO = new ResizeObserver(() => {
    document.body.style.setProperty('--barh', station.offsetHeight + 'px');
    document.body.style.setProperty('--edh', $('#editor').offsetHeight + 'px');
  });
  barRO.observe(station);
  barRO.observe($('#editor'));

  /* ---------- examples menu ---------- */
  const exSel = $('#examples');
  exSel.innerHTML = '<option value="">Load an example…</option>' +
    LS.EXAMPLES.map((x) => `<option value="${x.id}"${x.soon ? ' disabled' : ''}>${LS.esc(x.title)}</option>`).join('');
  exSel.addEventListener('change', () => {
    const ex = LS.EXAMPLES.find((x) => x.id === exSel.value);
    exSel.value = '';
    if (!ex || !ex.build) return;
    if (running) { running = false; stopTimer(); releaseAll(); }
    editor.sel = null; editor.ins = null;
    app.replace(Object.assign(ex.build(), { example: ex.id }));   // Undo brings your circuit back
  });

  /* ---------- My circuits window ---------- */
  const files = new LS.Files(app, $('#files'));
  $('#filesbtn').addEventListener('click', () => files.open());

  /* ---------- start up: your last circuit, or example 1 ---------- */
  try {
    const saved = JSON.parse(store.get('circuit', 'null'));
    if (saved) circuit = LS.sanitizeKeepIds(saved);
  } catch { /* ignore a damaged save */ }
  if (!circuit) circuit = Object.assign(LS.EXAMPLES[0].build(), { example: 'ex1' });
  app.redraw();
  window.LadderLab = { get sim() { return sim; }, get circuit() { return circuit; }, app, editor, files, trouble, start, stop }; // for testing
}
