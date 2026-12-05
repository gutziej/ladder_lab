/* devices.js — the list of symbols the app knows about.
   Each device type says what kind of thing it is and, for contacts,
   when it conducts. To add a new symbol later (float switch, limit
   switch, photo-eye...), add an entry here and a drawing in render.js.

   ref:   'coil'  = this contact follows a coil (or a timer's instant contacts)
          'timer' = this contact follows a timer's TIMED (done) state
   input: something the operator works in Run mode
   coil:  true when this load drives contacts with the same label */
(function (LS) {
  const timer = (s, el) => s.timers[el.label] || {};

  LS.DEVICES = {
    // Relay / starter contacts: follow the coil with the same label
    NO:    { name: 'NO contact', kind: 'contact', ref: 'coil',
             conducts: (el, s) => !!s.coils[el.label] },
    NC:    { name: 'NC contact', kind: 'contact', ref: 'coil',
             conducts: (el, s) => !s.coils[el.label] },

    // Timed contacts of an on-delay timer: change state when the time is up
    TNO:   { name: 'Timed NO contact (NOTC)', kind: 'contact', ref: 'timer',
             conducts: (el, s) => !!timer(s, el).done },
    TNC:   { name: 'Timed NC contact (NCTO)', kind: 'contact', ref: 'timer',
             conducts: (el, s) => !timer(s, el).done },

    // Momentary push buttons: follow the operator (press and hold)
    PB_NO: { name: 'Push button NO', kind: 'contact', input: 'pb',
             conducts: (el, s) => !!s.inputs[el.label] },
    PB_NC: { name: 'Push button NC', kind: 'contact', input: 'pb',
             conducts: (el, s) => !s.inputs[el.label] },

    // Maintained selector switch: closed in the ON position
    SS:    { name: 'Selector switch', kind: 'contact', input: 'ss',
             conducts: (el, s) => !!s.switches[el.label] },

    // Overload relay contact: opens when the overload trips
    OL:    { name: 'Overload contact', kind: 'contact', input: 'ol',
             conducts: (el, s) => !s.tripped[el.label] },

    // Loads: they energize when one side is hot and the other reaches L2
    COIL:  { name: 'Coil', kind: 'load', coil: true },
    TON:   { name: 'On-delay timer (TON)', kind: 'load', coil: true },
    LIGHT: { name: 'Pilot light', kind: 'load' }
  };
})(window.LS = window.LS || {});
