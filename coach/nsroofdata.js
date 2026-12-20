/* TC-roof equipment (OHE contact, pantograph, air system, HV hook-up, VCB): facts for the "H · TC roof" view.
   Same rule as nsdata.js: every fact carries >=1 tag; "Not found" facts say so and carry only the NF tag.
   The pantograph facts come from the manual of model WBL22.03 (supplied). Whether that model is the one fitted to
   Train-18 is not stated in the supplied material, so it is listed as Not found and never assumed. */
(function (root) {
  'use strict';
  const D = root.NSD || require('./nsdata.js');
  const { S, G, NF, F } = D;
  const NFX = (text) => ({ text, tags: [NF] });

  Object.assign(D.SOURCES, {
    'PANTO-MAN': { name: 'Single arm pantograph model WBL22.03: description, maintenance and operating manual (drawing 1-27410.14062; SlideShare upload)', url: '', note: 'Manufacturer-style manual of one pantograph model. Used for part names, data, checks and the air system.', short: 'PANTO-MAN' },
    'OHE-FIG': { name: 'Labelled figure of a generic pantograph and overhead equipment (supplied image)', url: '', note: 'Generic labels: messenger wire, dropper, contact wire, pantograph links and arms.', short: 'OHE-FIG' },
    'VB-PHOTO': { name: 'Frame from the video "Vande Bharat: Pantograph & VCB" (supplied image)', url: '', note: 'Photo of a roof: pantograph base frame on four insulators, VCB area.', short: 'VB-PHOTO' },
    'IRICEN': { name: 'IRICEN Monograph No. 6, Vande Bharat Train 18 (Dec 2023)', url: '', note: 'Monograph on the 160 km/h trainset. Printed basic-unit text and figure disagree; see CHANGES.md.', short: 'IRICEN' }
  });

  const M = (loc) => S('PANTO-MAN', loc);
  const FIG = S('OHE-FIG'), PH = S('VB-PHOTO');

  /* each part: id, name, short caption, facts. Order = reading order of the drawing. */
  const PARTS = [
    { id: 'contact', name: 'Contact wire', grp: 'ohe', facts: [
      F('The wire the pan-head carbon strips slide along.', G),
      F('In the supplied figure the contact wire hangs from the messenger wire by droppers.', FIG),
      NFX('Contact-wire height above rail, stagger and wire gradient for the Vande Bharat routes: Not found in the supplied sources.')] },
    { id: 'messenger', name: 'Messenger wire', grp: 'ohe', facts: [
      F('Supports the contact wire through droppers (labelled in the supplied figure).', FIG)] },
    { id: 'dropper', name: 'Dropper', grp: 'ohe', facts: [
      F('Vertical wire that hangs the contact wire from the messenger wire (labelled in the supplied figure).', FIG)] },
    { id: 'mast', name: 'Mast, cantilever, registration arm', grp: 'ohe', facts: [
      F('Track-side steel mast that carries the cantilever; the registration arm holds the contact wire sideways in position over the track.', G),
      NFX('Mast spacing, cantilever type and registration-arm dimensions: Not found in the supplied sources.')] },
    { id: 'panhead', name: 'Pan head', grp: 'panto', facts: [
      F('Pan head width 1800 ± 10 mm, height 310 ± 10 mm.', M('Technical data')),
      F('Upper frame carries the pan head. Start-up check: the pan head turns freely.', M('Description, start-up')),
      F('Two carbon strips on the head: length 1030 mm, spacing 390 ± 10 mm.', M('Technical data'))] },
    { id: 'strips', name: 'Carbon strips', grp: 'panto', facts: [
      F('Material: metalised carbon.', M('Technical data')),
      F('Check at every visual inspection. Small breaks are acceptable; bigger outbreaks mean change the strip.', M('Maintenance')),
      F('More than 3 cracks in the middle (wear) area: change the strip.', M('Maintenance')),
      F('Replace strips as a pair. Afterwards check parallelism to the wire and the contact pressure.', M('Maintenance')),
      F('Start-up check: strips sit friction-free and run parallel to the contact wire.', M('Start-up')),
      F('The drawing prints 39.0 ± 1.0 mm and "Max 26.0 mm" at the strip.', M('Maintenance drawing')),
      NFX('Which printed dimension is the new height and which is the wear limit is not explained in the extracted text: Not found.')] },
    { id: 'shunt', name: 'Shunts', grp: 'panto', facts: [
      F('Flexible copper cables that bypass the bearings so the current does not flow through them. Bearings and shunt ends are treated with copper grease.', M('Maintenance')),
      F('Shunts are fitted on the base frame, lower frame and upper frame.', M('Description'))] },
    { id: 'upper', name: 'Upper frame', grp: 'panto', facts: [
      F('Welded seamless tubes. Lateral stability comes from a cross wire-rope.', M('Description')),
      F('Carries the pan head, coupling rod, lower-frame joint, bearing blocks for the knuckle-joint bearings and shunts.', M('Description')),
      F('Drawing label: "Upper Frame bearing" at the knuckle joint.', M('Fig. 4.2.1'))] },
    { id: 'lower', name: 'Lower frame', grp: 'panto', facts: [
      F('Welded. Carries cam disks with the suspension fixture for the bellow-drive cables, the parallel guide bar, the hydraulic oscillation damper and shunts.', M('Description'))] },
    { id: 'guide', name: 'Parallel guide bar', grp: 'panto', facts: [
      F('Carried by the lower frame; labelled "Parallel Guide Bar" in the pantograph-assembly drawing.', M('Description, Fig. 4.2.1')),
      NFX('The exact job of the parallel guide bar versus the coupling rod is not stated in the extracted text: Not found.')] },
    { id: 'coupling', name: 'Coupling rod', grp: 'panto', facts: [
      F('Mounted on the base frame and carried by the upper frame.', M('Description')),
      F('Start-up check: with the pantograph lowered the coupling rod rests on the bumper (resting buffer).', M('Start-up'))] },
    { id: 'base', name: 'Base frame', grp: 'panto', facts: [
      F('Welded closed rectangular hollow steel profiles.', M('Description')),
      F('Mounts: base bearings for the lower frame, resting buffer, air bellow, coupling rod, hydraulic damper, insulators, HV hook-up, valve unit ADD, support spring and shunts.', M('Description')),
      F('Photo of a Vande Bharat roof: orange base frame standing on four white ribbed insulators.', PH)] },
    { id: 'basebrg', name: 'Base bearings', grp: 'panto', facts: [
      F('Mounted on the base frame; the lower frame turns in them. Drawing label: "Base Bearing".', M('Description, Fig. 4.2.1')),
      F('Shunts take the current around the bearings.', M('Maintenance'))] },
    { id: 'bellow', name: 'Air bellow drive', grp: 'air', facts: [
      F('The pantograph is raised by an air bellow. Cables run from the bellow over cam disks on the lower frame (bellow drive).', M('Description')),
      F('Air to raise: min 5.5 bar. Continuous operation: min 6 bar, dry, oil-free.', M('Technical data')),
      F('Raise and lower time: 10 s or less.', M('Technical data'))] },
    { id: 'damper', name: 'Hydraulic damper', grp: 'panto', facts: [
      F('Hydraulic oscillation damper between the base frame and the lower frame.', M('Description'))] },
    { id: 'buffer', name: 'Resting buffer', grp: 'panto', facts: [
      F('Mounted on the base frame, together with a support spring. In the lowered position the coupling rod rests on the bumper.', M('Description, start-up'))] },
    { id: 'insul', name: 'Frame insulators (4)', grp: 'hv', facts: [
      F('Four frame insulators, 25 kV, height 320 mm. Insulating distance 250 mm. Minimum height with insulators 585 ± 10 mm.', M('Technical data')),
      F('Start-up check: insulating distances are kept.', M('Start-up'))] },
    { id: 'hvhook', name: 'HV hook-up', grp: 'hv', facts: [
      F('Mounted on the base frame. Start-up check: HV connection fastened and greased.', M('Description, start-up')),
      NFX('Roof-cable route and rating between the pantograph HV hook-up and the VCB on Train-18: Not found.')] },
    { id: 'vcb', name: 'VCB and earthing switch', grp: 'hv', facts: [
      F('Vacuum circuit breaker on the TC roof, between the pantograph and the transformer.', S('DEPOT')),
      F('An earthing switch in parallel with the VCB earths the transformer primary and pantograph for maintenance.', S('T18-PROP')),
      F('The photo from the video "Pantograph & VCB" shows the VCB area on the roof beside the pantograph base frame.', PH)] },
    { id: 'add', name: 'ADD valve unit (auto drop)', grp: 'air', facts: [
      F('Auto Drop Device (ADD): pneumatic carbon-strip monitoring that uses special carbon strips.', M('Description')),
      F('In an auto-drop device a broken strip lets the monitored air escape, and the pantograph lowers itself.', G),
      F('Valve unit on the base frame with rapid exhaust valve and cut-off cock; air hose runs through base, lower and upper frame to the strips.', M('Description')),
      F('Signal line (green, position 4) goes to the pressure switch in the pneumatic control box.', M('Air connections'))] },
    { id: 'ord', name: 'ORD (over-reach detector)', grp: 'air', facts: [
      F('Avoids damage when the pantograph reaches an unwired section: at a set height it gives a pneumatic pressure signal to the vehicle.', M('Description')),
      F('3/2-way valve on the base frame, a clamp with cam on the lower frame, and an insulating tube.', M('Description')),
      F('Signal line (blue, position 5) goes to the pressure switch in the pneumatic control box.', M('Air connections'))] },
    { id: 'hose', name: 'Insulating hose and air tubes', grp: 'air', facts: [
      F('HV insulating hose: 1000 mm. Insulating tubes are connected on the roof; check them for tightness.', M('Technical data, air connections')),
      F('Colours: white = lift (position 3), green = ADD signal to pressure switch (position 4), blue = ORD signal (position 5).', M('Air connections')),
      NFX('What tubes 1 and 2 of the supplied air-connection CAD view carry: Not found in the extracted text.')] },
    { id: 'pbox', name: 'Pneumatic control box', grp: 'air', facts: [
      F('Contains: filter, two throttle valves, two safety valves, a 3/2-way valve, a pressure regulator (1 to 8 bar, holds constant pressure for the air bellow) and two pressure switches that monitor ADD and ORD.', M('Pneumatic control box')),
      F('Electrical connection by Harting connector. Three air connections: air-bellow supply, from ADD, from ORD (ports: AIR IN, From ADD, From ORD, To Air Bellow).', M('Pneumatic control box')),
      NFX('Where the pneumatic control box sits on the Train-18 TC and the order of its internal piping: Not found.')] }
  ];

  const TECH = [
    F('Standard: IEC 60494-1. Nominal 25 kV, 60 A at 25 kV.', M('Technical data')),
    F('Heights: minimum with insulators 585 ± 10 mm; minimum working height over resting position 100 mm; maximum working height 2290 mm; maximum extension 2400 mm.', M('Technical data')),
    F('Total length in resting position 2335 ± 10 mm. Weight without insulators about 150 kg.', M('Technical data')),
    F('Contact force: static upward force 70 ± 5 N. Lateral deflection 30 mm or less at 300 N.', M('Technical data')),
    F('Speed: the manual gives 160 km/h on good overhead equipment and 120 km/h per specification. Ambient −10 to +50 °C.', M('Technical data')),
    F('Trainset speed for comparison: maximum service speed 160 km/h, test speed 176 km/h.', S('IRICEN')),
    NFX('That model WBL22.03 is the pantograph fitted to Train-18, and its rated speed on Train-18: Not found.')
  ];

  const SAFETY = [
    F('Before any work on the roof: switch off the OHE current and prevent it being switched back on, then lower the pantograph.', M('Safety')),
    F('Leave no tools on the roof.', M('Safety')),
    F('Air for operation: minimum 6 bar, dry and oil-free.', M('Safety'))
  ];

  const CHECKS = [
    'Insulating distances', 'HV connection fastened and greased', 'Contact pressure', 'Strips seated friction-free',
    'Pan head turns freely', 'Strips parallel to the wire', 'Raise and lower times', 'Over-reach detection function', 'Coupling rod rests on the bumper'
  ].map(t => F(t + '.', M('Start-up checklist')));

  const GENERIC = [
    ['Panhead', 'pan head'], ['Plunger', ''], ['Upper Link', ''], ['Upper Arm', 'upper frame'], ['Lower Arm', 'lower frame'], ['Lower Link', ''], ['Sliding Joint', ''], ['Rail Car Body', 'roof of the coach']
  ].map(([n, eq]) => eq ? F('"' + n + '" in the generic figure; the WBL22.03 manual calls the matching part the ' + eq + '.', FIG, G) : F('"' + n + '" in the generic figure; the WBL22.03 manual text names no matching part.', FIG));

  D.ROOF = { PARTS, TECH, SAFETY, CHECKS, GENERIC };
  if (typeof module !== 'undefined' && module.exports) module.exports = D.ROOF;
})(typeof window !== 'undefined' ? window : globalThis);
