/* trouble.js — troubleshooting tools shown above the drawing in Run mode:
   the voltmeter, the "Why?" helper and the troubleshoot challenge (a hidden random fault). */
(function (LS) {
  const E = LS.esc;
  const plural = (n, w, many) => `${n} ${n === 1 ? w : many || w + 's'}`;

  // Faults placed by hand in edit mode (saved with the circuit)
  LS.manualFaults = (c) => {
    const f = {};
    LS.allDevices(c).forEach(({ el }) => { if (el.fault && LS.validFault(el.type, el.fault)) f[el.id] = el.fault; });
    if (c.fuseFault === 'blown') f[LS.FUSE_ID] = 'blown';
    return f;
  };

  LS.Trouble = class {
    /* hooks: circuit(), layout(), sim(), drawing(), svg(), running(), restart(), refresh() */
    constructor(hooks, bar) {
      this.h = hooks;
      this.bar = bar;
      this.meterOn = false;
      this.whyOn = false;     // the "Why?" helper (see explain.js)
      this.whyId = null;      // the device being explained
      this.whyHTML = '';
      this.red = null;        // {n, x, y, desc}
      this.black = null;
      this.moveBlack = false;
      this.ch = null;         // the challenge, when one is running
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-t]');
        if (b) this.act(b.dataset.t, b.dataset.v);
      });
    }

    /* ---------- what the rest of the app asks ---------- */
    faults() { return this.ch ? { [this.ch.fault.id]: this.ch.fault.type } : LS.manualFaults(this.h.circuit()); }
    shownFaults() { return this.ch ? {} : LS.manualFaults(this.h.circuit()); }
    hidden() { return !!this.ch && !this.ch.done; }                       // hide wire colours?
    capturing() { return this.meterOn || this.whyOn || (!!this.ch && this.ch.mode === 'pick'); } // taps on the drawing are ours

    defaultBlack() { return { n: 1, x: this.h.layout().L2x, y: LS.GEOM.RAILTOP + 12, desc: 'L2' }; }
    afterDraw() {
      this.red = null; this.black = this.defaultBlack(); this.moveBlack = false;
      this.whyHTML = '';      // new drawing: put the highlights back on the next scan
      this.showProbes();
      if (this.ch && this.ch.done) this.h.drawing().mark(this.ch.fault.id);
      this.render();
    }
    stopped() { if (this.ch) this.ch = null; this.whyId = null; this.whyHTML = ''; this.render(); }
    showProbes() {
      this.h.drawing().probes(this.meterOn && this.h.running() ? { red: this.red, black: this.black } : null);
    }

    /* ---------- taps on the drawing ---------- */
    tap(e) {
      if (!this.h.running()) return false;
      if (this.ch && this.ch.mode === 'pick') {
        const g = e.target.closest('.dev');
        if (g) {
          this.ch.picked = { id: g.dataset.id, type: g.dataset.type, label: g.dataset.label || 'that device' };
          this.ch.mode = 'answer'; this.ch.msg = '';
          this.render();
        }
        return true;
      }
      if (this.whyOn) {
        const g = e.target.closest('.dev');
        if (g) { this.whyId = g.dataset.id; this.whyHTML = ''; this.render(); }
        return true;
      }
      if (!this.meterOn) return false;
      const pt = this.pointAt(e);
      if (!pt) return true;
      if (this.moveBlack) { this.black = pt; this.moveBlack = false; }
      else { this.red = pt; if (this.ch && !this.ch.done) this.ch.readings++; }
      this.showProbes();
      this.render();
      return true;
    }

    // Which electrical point did the finger land on?
    pointAt(e) {
      const svg = this.h.svg(), m = svg.getScreenCTM();
      if (!m) return null;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      const g = e.target.closest('.dev');
      if (g) {                                   // a device: left or right half picks the terminal
        const cx = +g.dataset.cx, y = +g.dataset.y, vert = !!g.dataset.vert;
        const first = vert ? p.y < y : p.x < cx;
        const lab = g.dataset.label || 'device';
        const pos = vert ? { x: cx, y: first ? LS.GEOM.FUSE1 : LS.GEOM.FUSE2 } : { x: cx + (first ? -18 : 18), y };
        const side = vert ? (first ? 'Top (supply side)' : 'Bottom (load side)') : (first ? 'Left side' : 'Right side');
        return { n: +(first ? g.dataset.a : g.dataset.b), ...pos, desc: `${side} of ${lab}${g.dataset.rung ? `, rung ${g.dataset.rung}` : ''}` };
      }
      const w = e.target.closest('[data-n]');
      if (!w || w.tagName !== 'line') return null;
      const n = +w.dataset.n;
      const x1 = +w.getAttribute('x1'), x2 = +w.getAttribute('x2'), y1 = +w.getAttribute('y1'), y2 = +w.getAttribute('y2');
      const clamp = (v, a, b) => Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b));
      const x = x1 === x2 ? x1 : clamp(p.x, x1, x2), y = y1 === y2 ? y1 : clamp(p.y, y1, y2);
      return { n, x, y, desc: this.nodeName(n) };
    }
    nodeName(n) {
      if (n === 0) return 'L1 (after fuse FU1)';
      if (n === 1) return 'L2';
      if (n === 2) return 'L1 supply (before fuse FU1)';
      for (const [ri, r] of this.h.layout().rungs.entries()) {
        for (const p of r.els) {
          if (p.a === n) return `Wire at left of ${p.el.label || 'device'}, rung ${ri + 1}`;
          if (p.b === n) return `Wire at right of ${p.el.label || 'device'}, rung ${ri + 1}`;
        }
      }
      return 'Wire';
    }

    /* ---------- buttons ---------- */
    act(a, v) {
      const c = this.ch;
      switch (a) {
        case 'meter': this.meterOn = !this.meterOn; this.moveBlack = false; if (this.meterOn) this.whyOff(); break;
        case 'why':
          if (this.whyOn) this.whyOff();
          else { this.whyOn = true; this.meterOn = false; this.moveBlack = false; }
          break;
        case 'black': this.moveBlack = !this.moveBlack; break;
        case 'black-l2': this.black = this.defaultBlack(); this.moveBlack = false; break;
        case 'start':
          this.whyOff();
          this.ch = { fault: LS.randomFault(this.h.circuit()), readings: 0, guesses: 0, mode: null, done: false, msg: '' };
          return this.h.restart();            // fresh power-up with the hidden fault
        case 'end': this.ch = null; return this.h.restart();
        case 'found': if (c) { c.mode = 'pick'; c.msg = ''; } break;
        case 'cancel': if (c) { c.mode = null; c.picked = null; } break;
        case 'answer': this.answer(v); break;
        case 'reveal':
          if (c) {
            c.done = true; c.mode = null;
            c.msg = `The fault was ${this.faultText()}. It is marked in red. Wire colors are back on, so you can see what it did.`;
            this.h.drawing().mark(c.fault.id);
          }
          break;
      }
      this.showProbes();
      this.render();
      this.h.refresh();
    }

    whyOff() { this.whyOn = false; this.whyId = null; this.whyHTML = ''; this.h.drawing().why(null); }

    faultText() {
      const f = this.ch.fault;
      const loc = f.id === LS.FUSE_ID ? null : LS.locate(this.h.circuit(), f.id);
      const label = f.id === LS.FUSE_ID ? 'fuse FU1' : loc ? `${loc.item.label || 'a device'} on rung ${loc.rung + 1}` : 'a device';
      return `${label}: ${LS.faultName(f.devType, f.type).toLowerCase()}`;
    }

    answer(type) {
      const c = this.ch, p = c && c.picked;
      if (!c || !p) return;
      // Any contact block of a faulty sensor counts as the right device
      const fl = LS.locate(this.h.circuit(), c.fault.id);
      if (fl && LS.DEVICES[c.fault.devType].sense && LS.DEVICES[p.type] && LS.DEVICES[p.type].sense &&
          p.label === fl.item.label) p.id = c.fault.id;
      c.guesses++;
      if (p.id === c.fault.id && type === c.fault.type) {
        c.done = true; c.mode = null;
        c.msg = `Correct! It was ${this.faultText()}. You used ${plural(c.readings, 'meter reading')} and ${plural(c.guesses, 'guess', 'guesses')}.`;
        this.h.drawing().mark(p.id);
      } else if (p.id === c.fault.id) {
        c.msg = `Right device, wrong fault. Watch how ${p.label} behaves and measure across it.`;
      } else {
        c.mode = null; c.picked = null;
        c.msg = `${p.label} checks out fine. Keep measuring.`;
      }
    }

    /* ---------- the bar above the drawing ---------- */
    render() {
      document.body.classList.toggle('why-on', this.whyOn && this.h.running());
      if (!this.h.running()) { this.bar.innerHTML = ''; return; }
      const b = (t, label, cls, v) =>
        `<button type="button" class="eb${cls ? ' ' + cls : ''}" data-t="${t}"${v ? ` data-v="${E(v)}"` : ''}>${label}</button>`;
      let h = `<div class="trow">${b('meter', this.meterOn ? 'Meter on' : 'Voltmeter', this.meterOn ? 'key' : '')}` +
        (this.ch ? '' : b('why', this.whyOn ? 'Why? on' : 'Why?', this.whyOn ? 'key' : '')) +
        (this.ch ? '' : b('start', 'Troubleshoot challenge')) + `</div>`;
      if (this.whyOn) h += `<div class="why" aria-live="polite"></div>`;

      if (this.meterOn) {
        h += `<div class="meter"><div class="mread"><span id="mv">--- V</span></div><div class="minfo">` +
          (this.moveBlack ? `<span><b>Tap where the black lead goes.</b></span>`
            : this.red ? `<span><i class="dot red"></i>${E(this.red.desc)}</span>`
            : `<span><i class="dot red"></i>Tap a wire, or either side of a device, to place the red lead.</span>`) +
          `<span><i class="dot black"></i>${E(this.black.desc)}</span></div>` +
          `<div class="trow">${b('black', this.moveBlack ? 'Cancel' : 'Move black lead')}` +
          (this.black.n !== 1 ? b('black-l2', 'Black lead back to L2') : '') + `</div></div>`;
      }

      if (this.ch) {
        const c = this.ch;
        h += `<div class="chal">`;
        if (c.done) {
          h += `<p>${E(c.msg)}</p><div class="trow">${b('start', 'New challenge', 'key')}${b('end', 'End challenge')}</div>`;
        } else if (c.mode === 'pick') {
          h += `<p><b>Tap the device you think is faulty.</b> Fuse FU1 counts too.</p><div class="trow">${b('cancel', 'Cancel')}</div>`;
        } else if (c.mode === 'answer') {
          h += `<p>What is wrong with <b>${E(c.picked.label)}</b>?</p><div class="tans">` +
            LS.faultsFor(c.picked.type).map(([k, n]) => b('answer', E(n), '', k)).join('') +
            b('cancel', 'Pick another device') + `</div>` + (c.msg ? `<p class="tmsg">${E(c.msg)}</p>` : '');
        } else {
          h += `<p><b>Challenge:</b> one device in this circuit is faulty. Wire colors are hidden, like in the field. ` +
            `Operate the circuit, watch what happens, measure with the meter, then tap <b>I found it</b>.</p>` +
            `<p class="tcount">${plural(c.readings, 'meter reading')} so far</p>` +
            (c.msg ? `<p class="tmsg">${E(c.msg)}</p>` : '') +
            `<div class="trow">${b('found', 'I found it', 'key')}${b('reveal', 'Show answer')}${b('end', 'End challenge')}</div>`;
        }
        h += `</div>`;
      }
      this.bar.innerHTML = h;
      this.refresh();
    }

    // Called every scan: keep the meter reading and the explanation live
    refresh() {
      if (this.whyOn) this.refreshWhy();
      if (!this.meterOn) return;
      const el = this.bar.querySelector('#mv');
      if (!el) return;
      const v = this.red ? LS.meter(this.h.sim().view, this.red.n, this.black.n) : null;
      const t = v == null ? '--- V' : `${v} V`;
      if (el.textContent !== t) el.textContent = t;
      el.classList.toggle('live', !!v);
    }
    refreshWhy() {
      const el = this.bar.querySelector('.why');
      if (!el) return;
      const x = this.whyId && this.h.running() ? LS.explain(this.h.circuit(), this.h.sim(), this.whyId) : null;
      if (this.whyId && !x) this.whyId = null;        // the device is gone
      const html = x ? LS.explainHTML(x)
        : '<p class="wtitle">Why is it on or off?</p><p>Tap a coil, light, timer or contact on the drawing. I will trace its rung and tell you what is closed and what is open. Use the station buttons to operate the circuit while you watch.</p>';
      if (html !== this.whyHTML) {
        this.whyHTML = html;
        el.innerHTML = html;
        this.h.drawing().why(x ? { id: this.whyId, block: x.block, path: x.path } : null);
      }
    }
  };
})(window.LS = window.LS || {});
