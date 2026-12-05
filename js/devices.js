/* devices.js — the list of symbols the app knows about.
   Each device type says what kind of thing it is and, for contacts,
   when it conducts. To add a new symbol later (float switch, limit
   switch, photo-eye...), add an entry here and a drawing in render.js.

   ref:   'coil'  = this contact follows a coil (or a timer's instant contacts)
          'timer' = this contact follows a timer's TIMED (done) state
   input: something the operator works in Run mode
   coil:  true when this load drives contacts with the same label
   sense: field sensors (limit switch, photo-eye, loop detector) say when they
          are ACTUATED; nc says the contact opens when actuated. The simulator
          applies sensor faults (won't actuate / stuck actuated) before using it. */
(function (LS) {
  const timer = (s, el) => s.timers[el.label] || {};

  // A limit switch is actuated when the gate reaches its end of travel.
  // With no gate in the circuit it is worked by hand (tap it in Run mode).
  const atLimit = (el, s) => s.gate && s.gate.has
    ? (el.pos === 'closed' ? s.gate.pos <= 0.001 : s.gate.pos >= 0.999)
    : !!s.field[el.label];
  const manual = (el, s) => !!s.field[el.label];
  const detCall = (el, s) => !!(s.det && s.det[el.label] && s.det[el.label].call);
  // A leak relay with power (MLD symbol) reports what its probe sees; without power it reports nothing
  const leakSeen = (el, s) => (s.mld && el.label in s.mld) ? (s.mld[el.label] && !!s.field[el.label]) : !!s.field[el.label];
  const sensor = (name, kind, sense, nc) => ({ name, kind: 'contact', input: 'field', sensor: kind, sense, nc,
    conducts: (el, s) => (nc ? !sense(el, s) : !!sense(el, s)) });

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

    // Field sensors (gate operators, pumps...)
    LS_NO: sensor('Limit switch NO', 'limit', atLimit, false),
    LS_NC: sensor('Limit switch NC', 'limit', atLimit, true),
    PE_NO: sensor('Photo-eye NO (closes when beam blocked)', 'eye', manual, false),
    PE_NC: sensor('Photo-eye NC (opens when beam blocked)', 'eye', manual, true),
    // Loop detector output contacts: follow the detector channel with the same label (loops.js)
    LD_NO: sensor('Loop detector NO (closes with a car on the loop)', 'loop', detCall, false),
    LD_NC: sensor('Loop detector NC (opens with a car on the loop)', 'loop', detCall, true),

    // Lift stations: a float tips when the water rises to its level (el.level, % of the well)
    FS_NO: sensor('Float switch NO (closes when the water rises to it)', 'float',
      (el, s) => (s.well && s.well.has ? s.well.level >= (+el.level || 50) : !!s.field[el.label]), false),
    FS_NC: sensor('Float switch NC (opens when the water rises to it)', 'float',
      (el, s) => (s.well && s.well.has ? s.well.level >= (+el.level || 50) : !!s.field[el.label]), true),
    // Hand-Off-Auto selector: one contact closed in HAND, another closed in AUTO
    HOA_H: { name: 'HOA switch: HAND contact', kind: 'contact', input: 'hoa', conducts: (el, s) => (s.hoa[el.label] || 'A') === 'H' },
    HOA_A: { name: 'HOA switch: AUTO contact', kind: 'contact', input: 'hoa', conducts: (el, s) => (s.hoa[el.label] || 'A') === 'A' },

    // UL 325-style entrapment protection
    // Inherent sensor: the operator feels the motor stall against something (current or encoder)
    IES_NO: sensor('Obstruction sensor NO (closes when the gate hits something)', 'ies',
      (el, s) => (s.gate && s.gate.has ? !!s.gate.hit : !!s.field[el.label]), false),
    IES_NC: sensor('Obstruction sensor NC (opens when the gate hits something)', 'ies',
      (el, s) => (s.gate && s.gate.has ? !!s.gate.hit : !!s.field[el.label]), true),
    // Monitor: the board checks that the photo-eye with this label is connected and working
    EM_NO: { name: 'Eye monitor OK (closed while the eye checks good)', kind: 'contact', monitor: true, conducts: () => false },
    EM_NC: { name: 'Eye monitor fault (closed when the eye fails its check)', kind: 'contact', monitor: true, nc: true, conducts: () => false },

    // Water district field devices. Until a site picture drives them, they are worked by hand
    // (station buttons in Run mode). Actuated means: pressure at or above the setpoint (el.psi),
    // water flowing, valve at its end (el.pos), motor hot, phase lost, water in the motor seal.
    PS_NO: sensor('Pressure switch NO (closes at its setpoint)', 'press', manual, false),
    PS_NC: sensor('Pressure switch NC (opens at its setpoint)', 'press', manual, true),
    FLS_NO: sensor('Flow switch NO (closes with flow)', 'flow', manual, false),
    FLS_NC: sensor('Flow switch NC (opens with flow)', 'flow', manual, true),
    ZS_NO: sensor('Valve micro switch NO (closes at end of stroke)', 'valve', manual, false),
    ZS_NC: sensor('Valve micro switch NC (opens at end of stroke)', 'valve', manual, true),
    TS_NC: sensor('Motor thermostat NC (opens when the motor is hot)', 'temp', manual, true),
    TS_NO: sensor('Motor thermostat NO (closes when the motor is hot)', 'temp', manual, false),
    PMR_OK: sensor('Phase monitor OK contact (opens on phase loss)', 'phase', manual, true),
    PMR_F: sensor('Phase monitor fault contact (closes on phase loss)', 'phase', manual, false),
    // Seal leak relay: a probe in the submersible motor (or its conduit) senses water.
    // If an MLD symbol with the same label powers the relay, it only works while powered.
    LK_NO: sensor('Seal leak contact NO (closes on a leak)', 'leak', (el, s) => leakSeen(el, s), false),
    LK_NC: sensor('Seal leak contact NC (opens on a leak)', 'leak', (el, s) => leakSeen(el, s), true),

    // Loads: they energize when one side is hot and the other reaches L2
    COIL:  { name: 'Coil', kind: 'load', coil: true },
    TON:   { name: 'On-delay timer (TON)', kind: 'load', coil: true },
    LIGHT: { name: 'Pilot light', kind: 'load' },
    // Alternating relay: each time its coil DROPS OUT it flips, so NO/NC contacts with its
    // label swap which pump leads. (Its contacts follow the flip, not the coil.)
    ALT:   { name: 'Alternator relay (ALT)', kind: 'load', coil: true },
    // Power for an external plug-in loop detector (same label as its LD contacts)
    DET:   { name: 'Loop detector power (external)', kind: 'load' },
    SOL:   { name: 'Solenoid valve (SV)', kind: 'load' },
    BELL:  { name: 'Alarm bell / horn', kind: 'load' },
    MLD:   { name: 'Seal leak relay power (MLD)', kind: 'load' }
  };
})(window.LS = window.LS || {});
