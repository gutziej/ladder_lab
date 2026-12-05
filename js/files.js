/* files.js — the "My circuits" window: save, open, delete, export, import. */
(function (LS) {
  const E = LS.esc;
  const when = (t) => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  LS.Files = class {
    constructor(app, modal) {
      this.app = app;
      this.modal = modal;
      this.body = modal.querySelector('#files-body');
      this.input = modal.querySelector('#importfile');
      this.confirm = null;
      this.msg = '';
      modal.addEventListener('click', (e) => {
        if (e.target === modal) return this.close();            // tap outside the box
        const b = e.target.closest('[data-f]');
        if (b) this.act(b.dataset.f, b.dataset.id);
      });
      modal.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); });
      this.input.addEventListener('change', () => this.importFile());
    }

    open() { this.msg = ''; this.confirm = null; this.render(); this.modal.hidden = false; this.modal.querySelector('[data-f="close"]').focus(); }
    close() { this.modal.hidden = true; document.getElementById('filesbtn').focus(); }
    say(t) { this.msg = t; this.render(); }

    act(a, id) {
      const app = this.app, c = app.circuit;
      switch (a) {
        case 'close': return this.close();
        case 'print': { const m = this.meta(); this.close(); return LS.printSheet(c, m); }
        case 'svg': LS.saveSVG(c, this.meta()); return this.say('Saved the drawing as an SVG file. Look in your Downloads (or Files app on iPhone).');
        case 'png': {
          const m = this.meta();
          this.say('Making the picture…');
          return LS.savePNG(c, m)
            .then(() => this.say('Saved the drawing as a PNG picture. Look in your Downloads (or Files app on iPhone).'))
            .catch((e) => this.say(e.message || 'Could not make the picture.'));
        }
        case 'save':                                  // keep the current circuit in My circuits
          c.id = LS.uid('c');
          app.save(); app.redraw();
          return this.say(`Saved “${c.name}”. From now on it saves itself as you edit.`);
        case 'copy': {
          const x = JSON.parse(JSON.stringify(c));
          x.id = LS.uid('c'); x.name = (c.name + ' (copy)').slice(0, 50);
          app.replace(x);
          return this.say(`Made a copy called “${x.name}” and opened it.`);
        }
        case 'open': {
          const x = LS.lib.get(id); if (!x) return this.say('That circuit is gone.');
          app.replace(LS.sanitizeKeepIds(x));
          return this.close();
        }
        case 'export-one': {
          const x = id ? LS.lib.get(id) : c;
          if (!x) return;
          LS.lib.download([x], LS.fileName(x.name));
          return this.say(`Downloaded ${LS.fileName(x.name)}. Look in your Downloads (or Files app on iPhone).`);
        }
        case 'export-all': {
          const all = LS.lib.all().map((e) => e.circuit);
          if (!all.length) return this.say('Nothing saved yet, so there is nothing to back up.');
          const name = `ladder-lab-backup-${LS.today()}.json`;
          LS.lib.download(all, name);
          return this.say(`Downloaded ${name} with ${all.length} circuit${all.length > 1 ? 's' : ''}. Keep it somewhere safe, like Google Drive or email.`);
        }
        case 'import': this.input.value = ''; return this.input.click();
        case 'del':
          if (this.confirm !== id) {                  // first tap asks, second tap deletes
            this.confirm = id;
            clearTimeout(this.ct);
            this.ct = setTimeout(() => { this.confirm = null; if (!this.modal.hidden) this.render(); }, 4000);
            return this.render();
          }
          this.confirm = null;
          LS.lib.remove(id);
          if (c.id === id) { delete c.id; app.save(); app.redraw(); }
          return this.say('Deleted. (If it was open, it is still on screen but no longer saved.)');
      }
    }

    // Title block details (remembered on this device)
    meta() {
      const by = this.modal.querySelector('#pr-by'), dwg = this.modal.querySelector('#pr-dwg');
      const m = { by: by ? by.value.trim().slice(0, 24) : '', dwg: dwg ? dwg.value.trim().slice(0, 16) : '' };
      this.dwg = m.dwg;
      try { localStorage.setItem('ladderlab.drawnby', m.by); } catch { /* ok */ }
      return m;
    }

    importFile() {
      const f = this.input.files && this.input.files[0];
      if (!f) return;
      if (f.size > 5e6) return this.say('That file is too big to be a Ladder Lab backup.');
      const r = new FileReader();
      r.onload = () => {
        try {
          const list = LS.lib.parse(String(r.result));
          list.forEach((x) => LS.lib.put(x));
          this.say(`Imported ${list.length} circuit${list.length > 1 ? 's' : ''}. Tap Open to use one.`);
        } catch (err) { this.say(err.message || 'Could not read that file.'); }
      };
      r.onerror = () => this.say('Could not read that file.');
      r.readAsText(f);
    }

    render() {
      const c = this.app.circuit, list = LS.lib.all();
      const b = (f, label, id, cls, dis) =>
        `<button type="button" class="eb${cls ? ' ' + cls : ''}" data-f="${f}"${id ? ` data-id="${E(id)}"` : ''}${dis ? ' disabled' : ''}>${label}</button>`;
      this.body.innerHTML =
        `<section class="fcur"><div class="fname"><b>${E(c.name)}</b>` +
        `<span>${c.id ? 'Saved on this device. Saves itself as you edit.' : 'Not saved yet. Changes are kept until you open something else.'}</span></div>` +
        `<div class="frow">${c.id ? '' : b('save', 'Save to My circuits', '', 'key')}${b('copy', 'Save a copy')}${b('export-one', 'Export this circuit')}</div></section>` +
        `<h3>Print or export this drawing</h3>` +
        `<div class="fields"><label>Drawn by <input id="pr-by" maxlength="24" autocomplete="off" value="${E((() => { try { return localStorage.getItem('ladderlab.drawnby') || ''; } catch { return ''; } })())}"></label>` +
        `<label>Drawing no. <input id="pr-dwg" maxlength="16" autocomplete="off" placeholder="optional" value="${E(this.dwg || '')}"></label></div>` +
        `<div class="frow">${b('print', 'Print / Save PDF', '', 'key')}${b('png', 'Save picture (PNG)')}${b('svg', 'Save SVG')}</div>` +
        `<p class="fnote">The sheet has the ladder in black and white, a device list, the motor power circuit if there is one, and a title block. To get a PDF, choose <b>Save as PDF</b> in the print menu. Landscape fits best.</p>` +
        `<h3>Saved on this device (${list.length})</h3>` +
        (list.length ? `<ul class="flist">` + list.map((e) =>
          `<li${e.id === c.id ? ' class="now"' : ''}><div class="fname"><b>${E(e.name)}</b>` +
          `<span>Edited ${E(when(e.updated))} · ${e.circuit.rungs.length} rung${e.circuit.rungs.length > 1 ? 's' : ''}</span></div>` +
          `<div class="frow">${e.id === c.id ? b('open', 'Open now', e.id, '', true) : b('open', 'Open', e.id, 'key')}` +
          b('export-one', 'Export', e.id) +
          b('del', this.confirm === e.id ? 'Tap again to delete' : 'Delete', e.id, 'warn') + `</div></li>`).join('') + `</ul>`
          : `<p class="fnote">Nothing saved yet. Tap <b>Save to My circuits</b> above, or <b>New circuit</b> in the editor.</p>`) +
        `<h3>Backup</h3><div class="frow">${b('export-all', 'Export all (backup file)')}${b('import', 'Import from file')}</div>` +
        `<p class="fnote">Circuits live in this browser on this device only. Clearing browser data erases them, so export a backup now and then. Import adds circuits from a backup file and never overwrites what you have.</p>` +
        (this.msg ? `<p class="fmsg" role="status">${E(this.msg)}</p>` : '');
    }
  };

  // Opening from the library: keep the saved ids, but still check the data
  LS.sanitizeKeepIds = (c) => { const x = LS.sanitize(c); x.id = c.id; return x; };
})(window.LS = window.LS || {});
