/* Corrections and additions taken from the maintenance-manual drawing set (VBE trainset V2.0, drawing index section 6):
   Medha OGA bogie layouts, ICF primary / secondary suspension, disc-brake and traction-motor fixing drawings, EC Engineering axle and wheel
   specifications, Knorr-Bremse piping schematics, Dellner semi-permanent coupler and Hubner gangway drawings.
   Loaded after data2.js. Facts read from those sheets are marked [D]. Nothing here changes a fact that the sheets do not contradict. */
(function () {
  const M = id => COMP_MAP[id] || COMPONENTS.find(c => c.id === id);
  const set = (c, k, v) => { const r = c.kv.find(x => x[0] === k); if (r) r[1] = v; else c.kv.push([k, v]); };
  function P(id, o) {
    const c = M(id); if (!c) { if (window.console) console.warn('dwg.js: no component ' + id); return; }
    if (o.conf) c.conf = o.conf; if (o.qty) c.qty = o.qty; if (o.name) c.name = o.name;
    (o.set || []).forEach(r => set(c, r[0], r[1]));
    if (o.drop) c.kv = c.kv.filter(r => o.drop.indexOf(r[0]) < 0);
    if (o.desc) c.desc = o.desc; if (o.how) c.how = o.how; if (o.parts) c.parts = o.parts; if (o.note) c.note = o.note;
  }
  const GD = 'Drawing set: ';

  /* ───────── bogie as a whole ───────── */
  P('bogie_frame', { set: [
    ['Size (Medha OGA drawing)', 'About 4,308 mm long by 2,855 mm wide; wheelbase 2,700 mm; journal centres 2,260 mm; gauge 1,676 mm [D]'],
    ['Bogie mass (drawing)', 'Motor bogie about 10,500 kg, trailer bogie about 7,100 kg, each within 5 per cent [D]'],
    ['Bogie sheets', 'Motor, trailer, DTC front, DTC rear and NDTC bogie, each with its own frame drawing [D]'],
    ['Carbody support', 'Pedestal bearing and two air springs; yoke with longitudinal traction rods [D]'],
    ['Axle guidance', 'One side guide arm per axle box [D]']] });
  P('traction_link', { conf: 'D', qty: '2 traction bars per bogie', set: [
    ['Drawing (ICF 89005003)', 'Traction bar complete, 2 per bogie (GMT 65081502); traction centre complete 89006004 [D]'],
    ['Tightening', 'M22 bolts at 717 Nm, plus or minus 5 per cent [D]']] });
  P('center_pivot_pin', { conf: 'D', set: [
    ['Drawing (ICF 89005004)', 'Pin bore 85 H8/f7; pin held by a bottom cover on 3 steps of torque (116, 174, 232 Nm) [D]']] });

  /* ───────── motor, gear and wheelset ───────── */
  P('motor', { conf: 'D', set: [
    ['Type', 'TSA-Medha TME 49-30-4, TSA part 024288 (traction motor fixing drawing 89000004) [D]'],
    ['Suspension', 'Frame-mounted on two suspension bushes and a pad bracket, with a safety catch under the motor [D]'],
    ['Per bogie', '2 motors, one per axle, on opposite sides of the bogie (diagonal layout) [D]']] });
  P('motor_bush', { conf: 'D', qty: '2 per motor (4 per bogie)', set: [['Part', 'GMT 64064201, pre-assembled on the motor; bolts M16 at 274 Nm [D]']] });
  P('motor_pad', { conf: 'D', qty: '2 per motor (4 per bogie)', set: [['Part', 'GMT 63052101 between the motor lug and the bogie bracket; M24 bolts at 635 Nm [D]']] });
  P('motor_catch', { conf: 'D', set: [['Part', 'Safety catch for motor, drawing C-A675UV2-138174, 2 per bogie, M20 bolts at 530 Nm [D]']] });
  P('wheelset', { conf: 'D', set: [
    ['Diameter', '952 mm new, 877 mm worn limit (the wheel drawing also marks 896 mm as the last reprofiling size) [D]'],
    ['Axle mass', 'Driven axle 503.5 kg (500.6 kg reprofiled); trailer axle 391 kg (388.4 kg) [D]'],
    ['Drawing', 'ICF wheel assembly 89002004 (motor coach) and 89102005 (trailer coach) [D]']] });
  P('axle', { conf: 'D', set: [
    ['Steel and standard', 'EA1N steel to EN 13261, category 2, EC Engineering drawings MT18Br2 001477-7 (driven) and 001478-6 (trailer) [D]'],
    ['Length', '2,451 mm overall with journals 2,260 mm apart (130 mm bearing seat) [D]'],
    ['Wheel seat', 'Driven axle 212 mm, trailer axle 190 mm; minimum wheel-seat diameter after reprofiling 209 mm (driven) and 187 mm (trailer) [D]']] });
  P('wheel', { conf: 'D', set: [
    ['Steel and standard', 'ER8 to EN 13262, category 2; profile RDSO sketch SK-91146 [D]'],
    ['Size', '952 mm new tread diameter, 130 mm rim width, 12 holes for the brake-disc bolts [D]'],
    ['Balance', 'Maximum static imbalance 75 g.m (grade E2), correction place marked on the web [D]'],
    ['Bore', '212 mm on driven axles and 190 mm on trailer axles [D]']] });

  /* ───────── brakes ───────── */
  P('disc', { conf: 'D', qty: '4 discs per bogie (1 per wheel)', set: [
    ['Size (drawing)', 'Outside diameter 750 mm, inside diameter 460 mm; wheel-mounted [D]'],
    ['Fixing', '12 bolts on a circle of about 605 mm [D]']] });
  P('caliper', { conf: 'D', qty: '4 units per bogie (8 per coach)', set: [
    ['Per bogie (ICF TRAIN18/MC/AC-3-2-001)', '4 caliper units: 2 with service brake only, 2 with service and parking brake [D]'],
    ['Suppliers', 'Knorr-Bremse C212239 and C212240, or Faiveley FT0120441-101 and -100 [D]'],
    ['Fixing', 'M20 x 130 bolts with lock nuts and bushes; 508 Nm (Knorr-Bremse) or 407 Nm (Faiveley), plus or minus 5 per cent [D]']] });
  P('brake_pad', { conf: 'D', qty: '2 per caliper (8 per bogie)', set: [
    ['Part', 'Knorr-Bremse C105255, or Becorit 43152C0A; pad clearance about 1.5 mm [D]']] });
  P('parking_brake', { conf: 'D', qty: '2 per bogie, one per wheelset (diagonal corners)', set: [
    ['Position', 'On the caliper at one corner of each wheelset, on diagonally opposite sides of the bogie [D]'],
    ['Type', 'Spring-applied, built into the caliper (service and parking brake unit) [D]']] });
  P('axlebox', { conf: 'D', set: [
    ['Bearing', '130 x 230 x 160 mm roller bearing; phonic-wheel sensor on every axle end [D]']] });

  /* ───────── primary suspension ───────── */
  P('primary', { conf: 'D', set: [
    ['Arrangement (ICF 89001001)', 'Outer and inner helical spring per axle box, 4 sets per bogie, wound against each other; seat height 305 to 315 mm with the pad [D]'],
    ['Springs', 'Outer spring MT18Br2 001449-7, inner spring MT18Br2 001448-7 (EC Engineering) [D]']] });
  P('primary_inner', { conf: 'D' });
  P('spring_pad', { conf: 'D', qty: '1 pad and shims per spring', set: [
    ['Parts', 'Spring pad GMT 62093401; compensating shims of 1 mm and 5 mm set the frame height above rail [D]']] });
  P('primary_bump', { conf: 'D', set: [['Fixing', 'Machined stop, M16 x 60 screw at 188 Nm [D]']] });
  P('primary_damper', { conf: 'D', qty: '1 per axle box (4 per bogie)', set: [
    ['Type', 'KONI 97A 2777 vertical damper, drawing OFF 16728; M12 fixing at 79 Nm [D]']] });
  P('lift_stop', { conf: 'D', set: [['Gap', '44.3 mm lift-stop gap under tare load with new wheels; stop pin B-A675UV2-139461 [D]']] });
  P('control_bush', { conf: 'D', set: [['Tightening', 'M16 control-arm bush bolts in three steps: 124, 186 and 248 Nm [D]']] });
  P('control_arm', { conf: 'D' });

  /* ───────── secondary suspension ───────── */
  P('airspring', { conf: 'D', qty: '2 per bogie (4 per coach)', set: [
    ['Part', 'Air spring system GMT 17308901, 2 per bogie; air-spring spigots greased on assembly [D]']] });
  P('damper', { conf: 'D', set: [['Type', 'KONI 97V 2779 vertical damper, drawing OFF 16730, 2 per bogie; M12 fixing at 79 Nm [D]']] });
  P('lateral_damper', { conf: 'D', set: [
    ['Type', 'KONI horizontal damper 97H 2778, drawing OFF 16729, 2 per bogie, "bottom" mark facing the ground [D]'],
    ['Fixing', 'M12 bolts at 79 Nm [D]']] });
  P('yaw_damper', { conf: 'D', set: [
    ['Type', 'KONI yaw damper O2R 2700, drawing OFF 16809, 2 per bogie; M16 at 188 Nm [D]']] });
  P('bump_stop', { conf: 'D', qty: '2 per bogie', set: [
    ['Part', 'Lateral buffer GMT 62093501; clearance set with 2 mm shims behind an adjustable plate (ICF 89005003) [D]']] });
  P('anti_roll', { conf: 'D', set: [['Part', 'Stabiliser assembly 72705003, 1 per bogie; M20 bolts at 530 Nm [D]']] });
  P('stab_link', { conf: 'D', set: [['Part', 'Stabiliser link GMT 65087601, 2 per bogie; M14 at 181 Nm [D]']] });
  P('wire_rope', { conf: 'D', qty: '4 per bogie', set: [['Parts', 'Safety wire rope B-A675UV2-138988 with pin B-A675UV2-139463 and split pin [D]']] });

  /* ───────── brake piping and reservoirs (Knorr-Bremse schematics, MC) ───────── */
  const res = M('air_res') || M('reservoirs') || COMPONENTS.find(c => /Air reservoirs/i.test(c.name));
  if (res) { set(res, 'On the MC (Knorr-Bremse schematic)', '2 main reservoirs of 75 L and 2 air-suspension reservoirs of 50 L [D]'); }
  const pn = COMPONENTS.find(c => /pneumatic panels/i.test(c.name));
  if (pn) {
    set(pn, 'Pressures (schematic)', 'Main reservoir pipe 10.0 to 8.5 bar; brake pipe 5 bar; brake cylinder, parking brake and brake pipe drawn in separate colours [D]');
    set(pn, 'Per bogie (schematic)', 'One C-pressure control unit with a KR-6AA relay valve; on every axle a wheel-slide dump valve, a speed sensor and a pressure transducer [D]');
    set(pn, 'Traction cut-out', 'Pressure switches at about 7.5 to 6.5 bar on the main reservoir pipe and 4.5 to 3.5 bar on the brake pipe [D]');
  }

  /* ───────── couplers and gangway ───────── */
  P('coupler', { set: [
    ['Strokes (Dellner 1053693)', 'Buff stroke 78 mm, draft stroke 58 mm; complete coupler 305 kg, about 1,690 mm long overall [D]'],
    ['Parts (drawing)', 'Draft gear 1011453, locking wedge 1020187, clamping device 1020182, tube 1055509, socket joint kits 1048969 and 1049392, guide cone 1048970 [D]']] });
  P('gangway', { set: [
    ['Type', 'Hubner gangway with outer corrugated bellows, folding inner walls and a combination bridge between the coaches [D]'],
    ['Size (Hubner drawing)', 'Outer frame about 3,118 mm wide; bellows opening about 2,233 by 2,430 mm; clear passage about 1,150 mm wide and 1,953 mm high [D]'],
    ['Suppliers', 'Hubner (drawings); Dellner, Avadh Rail Infra and Pioneer Fil-Med are named on the earlier slides']],
    parts: ['Corrugated outer bellows', 'Folding wall', 'Combination bridge (treadplate)', 'Linking ceiling', 'Inner side wall covering', 'Guiding bodies (locking side and screw-on side)', 'Covering brush'] });

  /* ───────── new components that the drawings list and the model did not yet have ───────── */
  const NEW = [
    { id: 'tm_pin', code: 'VB-5.73', layer: 5, qty: '2 per motor (4 per bogie)', conf: 'D',
      name: 'Traction motor bracket pin',
      kv: [['Part', 'TM bracket pin B-A675UV2-139462, 4 per bogie, with split pins [D]'], ['Drawing', 'ICF traction motor fixing arrangement 89000004 [D]']],
      desc: 'The steel pin that joins the traction motor lug to its bracket on the bogie frame.',
      how: 'The pin passes through the elastomer suspension pad and bush, so the motor hangs from the frame with some give. A split pin keeps it from working out.',
      parts: ['Pin', 'Washers', 'Split pin'] },
    { id: 'control_plate', code: 'VB-5.74', layer: 5, qty: '4 per bogie', conf: 'D',
      name: 'Control arm closing plate',
      kv: [['Part', 'B-A675UV2-138007, one per control arm, 4 per bogie [D]'], ['Fixing', 'M16 x 60 screws with interlock washers [D]']],
      desc: 'The plate that closes the bush housing at the frame end of the axle control arm.',
      how: 'It holds the control-arm bush in its housing and keeps dirt out of the joint. The bush is greased with roller bearing grease on assembly.',
      parts: ['Plate', 'Screws', 'Interlock washers'] },
    { id: 'bumper_plate', code: 'VB-5.75', layer: 5, qty: '2 per bogie', conf: 'D',
      name: 'Adjustable plate and shims for the lateral buffer',
      kv: [['Part', 'Adjustable plate AAA05155, 2 per bogie; shims 2 mm thick, B-A675UV2-140713 [D]'], ['Fixing', 'M10 x 30 screws at 50 Nm [D]']],
      desc: 'A steel plate with thin shims behind the rubber lateral buffer on the bogie.',
      how: 'Shims are added or removed until the lateral clearance between buffer and body bolster matches the drawing.',
      parts: ['Adjustable plate', '2 mm shims', 'Screws'] },
    { id: 'coupler_wedge', code: 'VB-2.55', layer: 2, qty: '1 per coupler', conf: 'D',
      name: 'Coupler locking wedge',
      kv: [['Part', 'Dellner 1020187 [D]'], ['Fitted', 'In the draft-gear housing at the front of the channel [D]']],
      desc: 'A tapered block that locks the draft gear in its housing.',
      how: 'The wedge is driven in until the draft gear is held tight, so pull and push pass cleanly into the housing and nothing rattles.',
      parts: ['Wedge', 'Bolts'] },
    { id: 'coupler_clamp', code: 'VB-2.56', layer: 2, qty: '1 per coupler', conf: 'D',
      name: 'Coupler clamping device',
      kv: [['Part', 'Dellner 1020182 [D]'], ['Fixing', 'Four M16 screws with nuts and washers [D]']],
      desc: 'The clamp at the rear of the draft-gear channel that holds the coupler assembly.',
      how: 'It presses the housing against the support plate fixed to the underframe, so the coupler cannot shift sideways or up and down.',
      parts: ['Clamp plate', 'Screws', 'Nuts'] },
    { id: 'coupler_cone', code: 'VB-2.57', layer: 2, qty: '1 per coupler pair', conf: 'D',
      name: 'Coupler guide cone',
      kv: [['Part', 'Dellner 1048970, with guide pins [D]'], ['Fitted', 'Over the end of the tube on one half of each coupling [D]']],
      desc: 'A conical sleeve with guide pins at the tube end.',
      how: 'When two coaches are joined, the cone guides the tube into the mating socket joint so the halves line up before they are clamped.',
      parts: ['Cone', 'Guide pins'] }
  ];
  NEW.forEach(c => { if (!COMP_MAP[c.id]) { COMPONENTS.push(c); COMP_MAP[c.id] = c; } });
  ONLY.tm_pin = ['MC'];

  SOURCES.push({ t: 'Drawing set (VBE trainset V2.0 maintenance manual, section 6): Medha, ICF, EC Engineering, Knorr-Bremse, Dellner and Hubner sheets', u: '' });
})();
