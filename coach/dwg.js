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
    ['Bearing', '130 x 230 x 160 mm roller bearing; phonic-wheel sensor on every axle end [D]'],
    ['Housing', 'Two halves: the upper half carries the control arm, the lower half is clamped under it by two M16 x 120 fit bolts on each side, tightened to 273 Nm, with all-steel lock nuts [D]']] });
  P('axlebox_cover', { conf: 'D', set: [
    ['Parts', 'Front cover complete, left, for the speed sensor, 89002009; front cover complete, right, for the earth-return unit, 88902008; rear cover C-A675UV2-135767 [D]'],
    ['Fixing', 'M16 x 50 and M16 x 45 screws with interlock washers at 279 Nm. Axle-end M20 screws (x 80 at the phonic wheel end, x 65 at the other) at 336 Nm with anaerobic adhesive and a bent-over security plate [D]']] });
  P('ctrb_bearing', { conf: 'D', set: [
    ['Makes', 'Timken E-59773 (NP737217 FSA-90020) or SKF TBU 130 x 230 x 160 (BT2-8555CA), both cleared by RDSO [D]'],
    ['Fitting', 'Assembled to EN 12080 and the maker\'s instructions; the journal is coated with Molykote TP42 (or DX / G-N Plus) when the unit is pressed on [D]'],
    ['Seals', 'O-rings Trelleborg OR4023000, four per wheelset [D]']] });
  P('speed_sensor', { conf: 'D', qty: '1 per axle (4 per bogie)', set: [
    ['Position', 'On the left front cover of the axle box, reading the phonic wheel on the axle end; a few covers carry two sensors [D]'],
    ['Phonic wheel', 'Knorr-Bremse C192816 or Faiveley FT0053767-000, supplied with the brake equipment [D]'],
    ['Checked', 'At every shop schedule: sensor mounting, condition of the phonic wheel and the gap between the two [D]']] });
  P('earthing', { conf: 'D', set: [
    ['Position', 'Earth-return unit (ERCU) in the right front cover of the axle box, 88902008, on the opposite end of the axle from the speed sensor [D]']] });
  P('gearbox', { conf: 'D', name: 'Single-stage traction gearbox (TSA GKD 1-52-372C)', set: [
    ['Type code', 'G = gearbox, K = curved-teeth coupling, D = direct (partly suspended); 1 stage; 52 = ratio x 10 rounded; 372 = centre distance in mm [D]'],
    ['Ratio', '19:98 = 5.158, written 5.2 in the type code [D]'],
    ['Supplier', 'TSA (Traktionssysteme Austria) for Medha [D]'],
    ['Gearing', 'Case-hardened 18CrNiMo7-6, ground teeth with modified flanks; splash lubricated and cooled by convection [D]'],
    ['Bearings', 'Input shaft on two cylindrical roller bearings and one four-point contact bearing; output shaft on two tapered roller bearings; all oil lubricated [D]'],
    ['On the axle', 'The main gear is shrunk onto the wheelset shaft, with hydraulic connections for dismounting [D]'],
    ['Fittings', 'Oil filling hole, overfill protection, oil sight glass with minimum and maximum marks, magnetic drain plug, M12 lifting rings, type plate on the housing and the serial number stamped on its bottom [D]'],
    ['Drive unit mass', '1,340 kg for motor and gearbox together, without the wheelset [D]'],
    ['Limits', 'Axle load up to 17,000 kg; service speed 160 km/h, test speed 180 km/h; ground clearance over 103 mm with worn wheels [D]'],
    ['Support', 'Held by the reaction rod to the bogie frame, which has two spherical bearings with elastomers [D]']] });
  P('motor_coupling', { conf: 'D', set: [
    ['Type', 'Curved-teeth coupling of two halves with bolted flanges, self-centring and torsionally rigid [D]'],
    ['Fitting', 'Each half sits on a tapered press fit with hydraulic connections for mounting and dismounting [D]'],
    ['Lubrication', 'Grease; oil is optional [D]'],
    ['Protection', 'A slipping bush on the gearbox side limits shock torque from a converter short circuit. The motor-side half is insulated so rotor discharge currents cannot reach the gearbox bearings [D]'],
    ['Allows', 'Radial, axial and angular movement between the frame-mounted motor and the axle-mounted gearbox [D]']] });
  /* shop-schedule facts: the Vande Bharat V2.0 shop-schedule report (SS1, SS2, SS3), bogie sections */
  const SS = (id, text, extra) => P(id, { set: [['Shop schedule', text + ' [D]']].concat(extra || []) });
  const GMT6 = 'Rubber-metal item with a service life of 6 years or 2 million km, whichever comes first (GMT); ';
  SS('ctrb_bearing', 'SS1: cover opened, fasteners, phonic wheel and earthing slip assembly checked, end play measured, bearing turned by hand. Refurbish at 1.4 million km or 3 years, replace at 4.2 million km or 9 years (SKF)');
  SS('axlebox', 'Cleaned, mounting holes and machined areas checked, magnetic particle inspection of the whole casting at SS1, SS2 and SS3, then repainted');
  SS('primary_bump', GMT6 + 'examined for ageing and bond failure at SS1, replaced at SS3');
  SS('spring_pad', GMT6 + 'the committee ruled that the spring pad is replaced at SS2');
  SS('traction_link', GMT6 + 'ball joints at both ends checked at SS1; replaced at SS2 on the experience of the Version 1 rakes');
  SS('control_bush', GMT6 + 'checked for cracks and ageing at SS1; replaced at SS2 on the experience of the Version 1 rakes');
  SS('motor_bush', GMT6 + 'checked for peeling, bulging and bond failure at SS1; replaced at SS3');
  SS('motor_pad', GMT6 + 'checked for peeling, bulging and bond failure at SS1; replaced at SS3');
  SS('stab_link', GMT6 + 'ball joints and length checked at SS1; replaced at SS3');
  SS('bump_stop', GMT6 + 'mounting bolts and rubber checked at SS1; replaced at SS3');
  SS('primary', 'Cleaned, load-deflection tested and checked for orientation and concentricity at every schedule; magnetic flux testing at SS2 and SS3', [['Cleared makes', 'Axtone (Poland), Grueber (Germany), Frontier Springs (Kanpur Dehat) and G.B. Springs (Dehradun), to ECE specification MT18Br2 001470-08 [D]']]);
  SS('airspring', 'Removed and leak-tested by pressure drop, exhaust port and filter cleaned, height and clearances measured; air spring replaced at SS3 (GMT)');
  SS('anti_roll', 'Torsion bar ultrasonic test and fork and bearing housing magnetic particle test at every schedule; bearings replaced at SS2 and SS3. SKF re-lubrication after 7,920 hours (330 days), bearing life 32,326 hours (3.7 years)');
  SS('wheelset', 'Flange and profile, tread diameter, gauge, diameter difference per axle and per bogie, run-out and electrical resistance checked; ultrasonic test of axles and wheels only in shop schedules (the maker advises yearly for axles); wheelsets balanced at SS2');
  SS('bogie_frame', 'Cleaned and inspected at SS1; the 11 critical welds (CP-B class) magnetic particle tested at SS1, SS2 and SS3; other welds dye-penetrant tested and the frame shot-blasted and repainted at SS3');
  SS('caliper', 'Application, release and slack-adjuster function checked at SS1; overhauled at SS3 (every 6 years)');
  SS('brake_pad', 'Wear checked at SS1; replaced at SS2 and SS3');
  SS('disc', 'Checked for cracks, scores, hollow wear and wear of the friction ring; replaced on condition');
  const DMP = [['Service life', 'Overhaul or replace at 1,400,000 km or 6 years (Koni); the dampers are changed at SS2 and SS3 [D]'], ['Cleared makes', 'Koni, Gabriel India (Pune) and ZF Friedrichshafen, to ECE specification MT18Br2 001466-05 and EN 13802 [D]']];
  ['damper', 'lateral_damper', 'yaw_damper', 'primary_damper'].forEach(id => P(id, { set: DMP }));
  /* Railway Board approved must-change list, 20.08.2025 (committee report on shop schedule activities, Ver. 2, section 10): the rubber and rubber-metal items are changed at SS2 and SS3 */
  const MC = (id, t) => P(id, { set: [['Must change (Board list, Aug 2025)', t + ' [D]']] });
  MC('primary_bump', 'Primary bump stop: SS2 and SS3');
  MC('spring_pad', 'Upper primary spring pad: SS2 and SS3');
  MC('traction_link', 'Traction rod: SS2 and SS3');
  MC('bump_stop', 'Lateral bump stop: SS2 and SS3');
  MC('control_bush', 'Control arm primary suspension bush: SS2 and SS3');
  MC('motor_bush', 'Motor suspension bush: SS2 and SS3');
  MC('motor_pad', 'Motor suspension pad: SS2 and SS3');
  MC('stab_link', 'Stabilizer link: SS2 and SS3; spherical bearing of the stabilizer assembly SS2 and SS3, grease nipples at every schedule');
  MC('primary', 'Primary coil spring: SS3');
  MC('airspring', 'Air spring: SS3; O-rings and air filter of the air spring system at every schedule');
  MC('ctrb_bearing', 'CTRB: refurbished at SS2 and SS3, replaced after two refurbishments');
  MC('axlebox', 'O-rings of the front and rear end covers: every schedule');
  MC('reaction_rod', 'Rubber-metal item of the reaction rod (supplied with the gearbox): SS2 and SS3');
  MC('gearbox', 'Gear oil (Kluber GE 4 75 W 90 in this report) every schedule; gear coupling grease SS2 and SS3; housing barrier grease and bearings SS3');
  P('stab_link', { set: [['Length', 'Assembled at 600 mm; can be adjusted from 590 to 640 mm by opening both ends. One end has a left-hand thread and the other a right-hand thread; the clamp is then tightened to 85 Nm with a position mark [D]'], ['Replacement', 'The forged parts may be reused after inspection, with the damaged rubber-metal bush replaced [D]']] });
  P('anti_roll', { set: [['Clamp bolts', 'M12 x 1.5 x 60, grade 8.8 or higher, 85 Nm, checked with paint marks [D]'], ['Fork alignment', 'A straight edge across the two forks should show a gap under 1.5 mm [D]'], ['Bearing grease', 'SKF LGHB2; the circlip is not reused when a bearing is replaced [D]']] });
  P('traction_link', { set: [['Replacement', 'The forged parts may be reused after inspection; the rubber-metal bush is pressed in with a fixture so that its orientation is correct [D]']] });
  /* shop schedule report, section 1.6 to 2.2.36 (bogie, air spring, wheel, brake) */
  P('airspring', { set: [['Fixing', 'Bottom plate bolts and nuts tightened to 64 Nm; the seating area and spigot bore on the body bolster are cleaned and given a thin coat of grease (Servogem RR3, BPC RR grade 3 or Balmerol LL3) [D]'], ['Leak test', 'Pressure drop must not exceed 1 % of the 6 kgf/cm2 test pressure in 15 minutes [D]'], ['Condition', 'If only the outer rubber layer is marked and no textile shows, the bag is serviceable; if textile is seen or felt, the air spring is replaced [D]'], ['Handling', 'Never lift the air spring by its top plate [D]']] });
  P('wheelset', { set: [['Gauge offset (back to back)', 'Running schedule 1,597 to 1,603 mm under load; shop schedule 1,599.2 to 1,600.8 mm without load [D]'], ['Re-profiling', 'After 9 months (plus 30 days) or 200,000 km since the last shop schedule, whichever comes first; motor coaches first, then trailer coaches, DTC and NDTC (RDSO letter of 28.05.2025) [D]'], ['Diameter difference', 'Same axle 0.5 mm, same bogie 5 mm, different bogies of one coach 10 mm [D]'], ['Run-out', 'Axial 0.5 mm, radial 0.3 mm [D]'], ['Balancing', 'Wheelsets are balanced for speeds of 130 km/h and above; the powered wheelset of a motor coach is not dynamically balanced [D]']] });
  P('brake_pad', { set: [['Pad to disc clearance', '2 to 4 mm (Knorr-Bremse and Faiveley) [D]'], ['Replace at', 'Pad thickness of 5 mm or less; note the faster wear on motor coaches [D]']] });
  P('spring_pad', { set: [['Modification', 'Unmodified spring pads are replaced once with the modified pad under the RDSO letter of 27.05.2024, to stop primary spring failures [D]']] });
  P('primary', { set: [['Welding near the spring', 'No part of the spring may reach 140 degrees C and no welding current may pass through it [D]']] });
  P('bogie_frame', { set: [['Hardware rules', 'With plain washers use an FS lock nut; with Nord-Lock washers use a plain nut; Molykote on threads; torque marks with a permanent marker or torque seal; bolts replaced whenever equipment is removed [D]'], ['Load bearing castings', 'Magnetic particle test at shop schedules of the control arm upper cover, control arm lower half, control arm bush and traction centre; control arm bush inner and outer diameters checked against wear limits [D]']] });
  P('motor', { set: [['Insulation resistance', 'Above 175 megohm at the bogie run test; motor type TME 49-30-4 [D]']] });
  P('gearbox', { set: [['Bogie run test', 'After overhaul each motorized bogie is spun at 1,500 rpm forward and then in reverse, with readings every 10 minutes (0, 10, 20): winding, motor body, oil sump, four bearing and two coupling temperatures, each at most ambient plus 40 degrees C, with a check for oil leakage and abnormal noise; the bearing vibration of the last 5 minutes must be 7 mm/s or less (shop schedule report, annexure E) [D]'], ['Level', 'Motor and gearbox level 9.5 to 10.5 mm, measured with the coach body resting on the bogie [D]']] });
  /* Camtech Volume 2, section 5.1 (bogie): features, new against old design, and the final inspection figures under tare load */
  const TARE = 'Under tare load (Camtech V2.0, section 5.1.12): ';
  P('bogie_frame', { set: [['Plate thickness (new design)', 'Side beam middle: top and bottom plate 16 mm, outer web 12 mm, inner web 16 mm. Side beam ends: bottom plate 16 and 28 mm (butt jointed), top plate and webs 12 mm. Transom: top plate 12 mm, bottom plate 16 mm, webs 10 mm. Stiffeners 8 mm. Estimated frame mass 1.813 t against 2.357 t for the old design [D]'], ['Motor bracket spacing', 'Traction motor mounting brackets on the bottom side 348 mm apart (old design 290 mm) [D]']] });
  P('wheelset', { set: [['Axle (new design)', 'Motor coach: wheel seat 212 mm, body 179 mm; trailer coach: wheel seat 190 mm, body 160 mm; overall length 2,451 mm, between shoulders 2,026 mm, journal centres 2,260 mm, wheel hub 276 mm. Maximum axle load 15.54 t for the motor coaches of the trainset [D]']] });
  P('airspring', { set: [['Mounting heights', TARE + 'seating surface 688 mm above rail, air spring height 300 mm (+5/-0). Shims go below the air spring as the wheel wears: nil for 932 to 952 mm wheels, 10 mm for 912 to 932, 20 mm for 892 to 912, 30 mm for 877 to 892 mm; the air spring seating then reads 678, 668 and 668 mm [D]']] });
  P('caliper', { set: [['Mounting face height', TARE + '701 mm above rail with a new wheel, 601 mm at 932 mm wheel diameter and 591 mm at 912 and 892 mm [D]'], ['Gap to primary damper face', 'Brake mounting face to primary damper mounting face inside the axle box: 195 mm [D]']] });
  P('bump_stop', { set: [['Gap', TARE + '20 mm between the traction centre and the lateral bump stops [D]']] });
  P('gearbox', { set: [['Ground clearance', TARE + 'gearbox bottom 140.5 mm above rail [D]']] });
  P('lift_stop', { set: [['Gap', TARE + '44.3 mm between the damper locking pin and the axle box lift stop [D]']] });
  P('traction_link', { set: [['Height', TARE + '113 mm from the traction rod mounting face on the frame to the bottom surface of the traction centre [D]']] });
  P('motor_catch', { set: [['Gap', TARE + '9 mm towards the motor and 9 mm towards the bogie centre [D]']] });
  P('center_pivot_pin', { set: [['Mass', 'Centre pivot pin 113 kg (old design 129 kg); traction centre about 70 kg (old design 78 kg) [D]'], ['Bogie to body bolts', 'Torque 174 Nm and 242 Nm for the body connections, 192 Nm for the centre pin cover; dampers 192 Nm and 80 Nm [D]']] });
  /* Camtech Volume 2, sections 5.7.12 and 5.7.13 (traction motor and gear drive) */
  P('motor', { conf: 'D', set: [['Power', '210 kW electrical, 3,574 rpm, 1,184 V, 120 A, 120.2 Hz; maximum working speed 4,992 rpm for 1 minute, maximum voltage 1,430 V [D]'], ['Mass', '900 kg plus or minus 3 % with the half coupling [D]'], ['Cooling', 'Self-ventilated, air cooled by a fan on the non-drive end of the shaft; air enters on the non-drive side (grid type inlet) and leaves radially through grids on the drive side; air inlet at most 50 degrees C [D]'], ['Construction', 'Two-bearing three-phase asynchronous motor designed by TSA, made by Medha; cast and machined stator housing; insulation class 220 (TSADUR); IP 20; connections on the drive side [D]'], ['Bearings', 'Deep groove ball bearing 6217 at the drive end, cylindrical roller bearing NU 210 at the non-drive end [D]'], ['Sensors', 'Speed sensor in the drive-end bearing shield reading a tooth wheel on the fan; Pt100 stator thermometer on top of the housing [D]'], ['Terminal box', 'On top of the stator, with three threaded holes for cable glands [D]'], ['Water level', 'Flood level 400 mm above rail; the stator housing is drained by a plug in the rainy season [D]'], ['Coupling seat', 'Conical fit on the drive side [D]']] });
  P('gearbox', { set: [['Housing', 'Horizontally split, spheroidal graphite cast iron (GJS400-15), TSA drawing TSA024288 [D]'], ['Mass (Camtech)', '440 kg plus or minus 5 % without oil, including the coupling half [D]'], ['Speeds and torque', 'Output speed 968 rpm at 3,574 rpm; 4,992 rpm maximum with worn wheels, 5,174 rpm test speed with new wheels; starting torque 2,355 Nm; maximum wheelset torque 26,196 Nm (slip at mu 0.33) [D]'], ['Gear oil (approved)', 'Indian Oil Servo SynGear 75W-90 LL or Kluber GE 4 75 W 90 [D]'], ['Bearings (SKF)', 'Input shaft: two cylindrical roller bearings NU 2217 ECML/C4 and one four-point ball bearing QJ 217 N2MA/C4H; output shaft: two tapered roller bearings; all brass or pressed steel caged, oil lubricated; replacement interval 3,000,000 km [D]'], ['Sealing', 'Contact-free labyrinths on the shafts, liquid sealant on the housing and covers, O-rings on the bearing cartridges; keep high-pressure water out of the labyrinth gaps [D]'], ['Fitting to the axle', 'The main gear is shrunk onto the wheelset axle (heated for joining), with oil injection for removal [D]']] });
  /* Camtech Volume 2: measurement sheet, axle and wheel specification drawings (EC Engineering, MT18Br2) and the section 3 schedule */
  P('wheel', { set: [['Wheel drawing (MT18Br2 001481)', 'Steel ER8 to EN 13262, category 2. New tread diameter 952 (+0.5/0) mm, wear limit 877 (+2/0) mm, last reprofiling at 896 mm. Rim width 130 (0/-1) mm, hub diameter 276 mm, bore 212 H7 for driven axles and 190 H7 for trailer axles, 12 brake disc holes at 30 degrees spacing on a 605 mm circle. Maximum static imbalance 75 g m, maximum axle load 17 t [D]']] });
  P('wheelset', { set: [['Axle drawing (MT18Br2 001477)', 'Driven axle steel EA1N to EN 13261, category 2. Journal 130 p6, wheel seats 212 v6 with 214 r6 and 216.5 p6 steps, gear seat 217.5 u6, body 179 mm (trailer axle body 160 mm), length 2,451 mm, between shoulders 2,026 mm, journal centres 2,260 mm. Mass 503.5 kg, 500.6 kg after reprofiling; the wheel seat may not go below 209 mm after reprofiling [D]'], ['Measurement sheet', 'Bogie dimensions are checked in load cases 0, AW0, AW3 and AW4 with a new wheel; tolerances for a new bogie are 0.5 mm under 100 mm, plus or minus 1 mm from 100 to 400 mm, plus or minus 2 mm above 400 mm; in service one step wider [D]']] });
  P('anti_roll', { set: [['Bearing grease (alternatives)', 'BECHEM high-LUB SW2, or STANVAC Synthox HS-NS (the grease used on the FIAT bogies); a thin film of rust-preventive oil on the self-lubricated bearing [D]']] });
  P('center_pivot_pin', { set: [['Care', 'Foreign particles and dust cleaned off and preventive oil applied; any damage to the rubber means immediate replacement [D]']] });
  /* Camtech Volume 2 measurement sheet MT18Br2 070000-3-97 (EC Engineering), motor coach table */
  const MS = 'Measurement sheet, motor bogie (load per pair of air springs: 0, 191.2, 232.0, 242.2 kN at load cases 0, AW0, AW3, AW4): ';
  P('caliper', { set: [['Brake bracket plane height', MS + '726.0, 701, 692.7 and 690.6 mm above rail; axle box to brake bracket plane distance 228.6, 185, 170.5 and 166.9 mm [D]']] });
  P('airspring', { set: [['Bottom plate height', MS + '713.0, 688, 679.7 and 677.6 mm; the air spring is 300 mm high in the three loaded cases [D]']] });
  P('gearbox', { set: [['Bottom height (sheet)', MS + '147.5 mm at AW0 (the text of section 5.1.12.6 gives 140.5 mm under tare load) [D]']] });
  P('lift_stop', { set: [['Distance', MS + '0 in the unloaded case, 44.3, 59.0 and 62.7 mm at AW0, AW3 and AW4 [D]']] });
  P('spring_pad', { set: [['Thickness', MS + 'the primary spring pads are 11 mm thick on the motor bogie (8 mm in the MC/EC table) [D]']] });
  P('stab_link', { set: [['Bracket distance', MS + 'stabilizer bracket to frame 146.5 mm in all loaded cases; yoke bottom to frame 113 mm [D]']] });
  /* drawing 89002007 (roller bearing arrangement, outer wheel set, motor bogies) and 89001001 */
  P('control_bush', { set: [['Position', '425 mm inboard of the axle centre at axle height; the bush is 146 mm long between the arm and its bottom cover [D]'], ['Fitting torque', 'M16-10.9 bolts 248 Nm in three even steps of 124, 186 and 248 Nm [D]'], ['Assembly', 'Arm and bottom cover are machined as a pair and carry the same serial number; the bush is lubricated with Loctite 8023, Molykote DX or G-N Plus; its drain hole faces the rear (wheel side) cover [D]']] });
  P('axlebox', { set: [['Bearing unit', 'Tapered roller bearing unit 130 x 230 x 160 mm on a 130 p6 journal: Timken E59773 (part NP737217) or SKF BT2-8555CA; journal area lubricated with Molykote TP42 or DX / G-N Plus [D]'], ['Covers and fasteners', 'Front cover with security plate, rear cover and security discs; M20 screws torqued to 336 Nm, M16 screws 279 Nm and M16 fit bolts 273 Nm, each marked with a permanent marker after tightening; O-rings by Trelleborg OR4023000 [D]'], ['Phonic wheel', 'Knorr-Bremse C192816 or Faiveley FT0053767-000, screws M20 x 80 (phonic wheel) and M20 x 65 (other end) [D]']] });
  /* brake pipe network and reservoirs on the bogie */
  P('bogie_piping', { conf: 'D', qty: '1 rigid pipe per side beam (2 per bogie), 4 hoses', name: 'Brake cylinder pipe and flexible hoses', set: [
    ['Route', 'From the car body connection at the middle of each side beam, through the isolating cock and a T piece, along the beam in both directions, then by flexible hose to the caliper units [D]'],
    ['Piping diagram', 'Knorr-Bremse TA46991/11A (DTC), 11B (MC), 11D (TC), 11E (NDTC): caliper units C02 (with spring actuator) and C03 (without), hoses C04 and C05, disc C06 [D]'],
    ['Fixing', 'Pipe held to the beam face by clips about every 500 mm; hoses leave the pipe end in a loop so the caliper can follow the axle box [D]'],
    ['Position', 'Pipe height and clip positions are drawn as an estimate; the piping diagram gives the circuit, not the route [G]']],
    desc: 'The rigid pipe along each side beam and the four flexible hoses that carry brake cylinder air to the calipers.',
    how: 'Air from the bogie brake control reaches the cock at the middle of the beam. From there it splits both ways to the caliper units. The hoses are flexible because the axle boxes move up and down against the frame.',
    parts: ['Rigid pipe', 'Clips', 'Elbows', 'Riser to the car body', 'Flexible hoses', 'Test fittings'] });
  /* OEM volume 3 part 1, pages 484 to 540: gearbox dismantling, Timken bearing, bogie clearances and centre pivot cover */
  P('axlebox', { set: [
    ['Bearing parts (Timken)', 'Two cone assemblies NP737466FSA (8.145 kg each), double cup NP711567SA (13.596 kg), cone spacer K163865, two seals K163866, clip K814903, backing ring K939585 (2.58 kg), 0.23 kg of Timken synthetic premium rail grease; whole unit 33.5 kg [D]'],
    ['End play', 'Bench end play 0.45 to 0.55 mm; mounted end play 0.08 to 0.38 mm; no grease is added after fitting [D]'],
    ['Fitting', 'Pressed on cold (never heated), pressing load 17 to 34 tonnes, seating load 25 to 50 tonnes; the seating pressure is raised by 50 % once the unit touches the axle shoulder; pressed off through the backing ring only, 30 to 40 tonnes [D]'],
    ['Welding', 'Earth the welding cable on or next to the part being welded, so that current never passes through the bearing [D]']] });
  P('gearbox', { set: [
    ['Dismantling order', 'Wheelset shaft leaves the housing with the cover lifted off four cylinder pins; low-speed side has labyrinth covers (ten flange bolts each), tapered roller bearings, slinger rings (heated to 120 C) and stow discs; the main gear is shrunk on and is released with glycerine at up to 2,000 bar [D]'],
    ['High-speed side', 'First-stage pinion on a cylindrical roller bearing and a four-point ball bearing in bearing cartridges, labyrinth cover with six flange bolts, slinger ring heated to 160 C for removal [D]'],
    ['Reaction rod bearings', 'Spherical bearings are pressed out with a hydraulic device at up to 250 kN [D]'],
    ['Overhaul interval', 'Wheelset shaft out of the gearbox every 3,000,000 km (GKD 1-52-372A) or 2,000,000 km (GKD 1-65-372B) [D]'],
    ['Trouble signs', 'Oil weeping at a labyrinth: oil too high, water in the oil or a tilted fill; hot gearbox: oil too high or too low; knocking on load change: loose mounting bolts or a worn spherolastic bearing [D]']] });
  P('center_pivot_pin', { set: [
    ['Bottom cover', 'Cover with two M16 x 80 screws (class 10.9 or 12.9, thread lock, interlock washers) at 242 Nm; traction centre pushed up to 15 +/- 1 mm engagement, then 40 +/- 1 mm from pin bottom to cover bottom; paint-marked screws are checked daily and never retightened [D]']] });
  P('caliper', { set: [['Wear packing', 'Frame mounting face 701 mm above rail at 952 mm wheel, 601 mm at 932 mm and 591 mm at 912 mm and 892 mm; air spring seat 688, 678, 668 and 668 mm with shims of nil, 10, 20 and 30 mm so the 300 mm spring height is kept [D]']] });
  const NEW2 = [
    { id: 'bc_cock', code: 'VB-5.80', layer: 5, qty: '1 per bogie side (2 per bogie)', conf: 'D',
      name: 'Brake cylinder isolating cock',
      kv: [['Function', 'Cuts one bogie off from brake cylinder air and is monitored by a digital input; the driver display reports faults 2.230 (bogie 1, code 1025) and 2.231 (bogie 2) when it is not open [D]'], ['Normal position', 'Open (handle along the pipe) [D]'], ['Fault check', 'Cock must be open; if it is, check the wiring to the digital input card and then the card [D]']],
      desc: 'The red-handled cock at the middle of each brake pipe. Closing it isolates that bogie from brake cylinder pressure.',
      how: 'It is closed only to isolate a defective brake on that bogie. With the cock shut the bogie has no friction brake, so the train must run at a restricted speed. The cock position is read electrically and shown to the driver.',
      parts: ['Cock body', 'Handle', 'Position switch'] },
    { id: 'brake_test_point', code: 'VB-5.81', layer: 5, qty: '2 per bogie side', conf: 'G',
      name: 'Brake test fittings',
      kv: [['Use', 'Quick-connect fittings for a gauge when the brake cylinder pressure and the brake release are checked [G]']],
      desc: 'Small capped fittings on the brake pipe where a test gauge is fitted.',
      how: 'A gauge is screwed on to read brake cylinder pressure during the brake test, and the cap is refitted afterwards to keep dirt out.',
      parts: ['Fitting', 'Cap'] }
  ];
  NEW2.forEach(c2 => { if (!COMP_MAP[c2.id]) { COMPONENTS.push(c2); COMP_MAP[c2.id] = c2; } });
  /* IRICEN monograph on the Train 18 bogie (public), brake and wheel sections */
  P('caliper', { set: [
    ['Position', 'Caliper units are at the ends of the bogie frame, outside the wheels; on the older Fiat bogie they sat inside the frame, with an axle-mounted disc [D]'],
    ['Load weighing', 'Friction braking is guided by the air pressure in the air spring of each bogie, so each coach brakes in step with the load it carries and buffing forces stay low [D]'],
    ['Checks', 'Brake cylinder bellows, levers and pin joints for damage and free movement; slack adjuster for soiling; vent plug and bellows relief valve for blockage; hoses for cracks, ballast strikes and leaks; pad clearance about equal on both sides of the disc, each and in total within 2 to 4 mm; disc and pad fixings for wear, thermal or fatigue cracks and axial play [D]']] });
  P('parking_brake', { set: [
    ['Share', 'Half of the wheels of every coach carry a spring-applied parking brake, on diagonally opposite wheels for the stability of a parked train; the older Fiat stock had a hand brake in power cars only [D]']] });
  P('disc', { set: [['Heat damage', 'Heating of the wheel tyre by braking causes plastic deformation, thermal cracks and shelling of the tread; a flat or thermal defect on the tread must stay under 60 mm in length [D]']] });
  /* Knorr-Bremse training manual TA46991/91 (EP brake system) and ESRA 3.0 service instructions TA46991/614 (wheel slide protection) */
  P('speed_sensor', { set: [
    ['Sensor type', 'Knorr-Bremse FS01-B (item G03 in the piping diagram), a Hall sensor that reads the change of magnetic flux between the teeth and gaps of the pole wheel (item G04) and switches its output current accordingly [D]'],
    ['Channels', 'Double sensor: a second channel gives speed information for axles that the other brake control unit does not regulate (distributed wheel slide protection) [D]'],
    ['Controller', 'Wheel slide protection board LAD05A of the ESRA 3.0 brake electronics: 4 speed sensor inputs, 4 pressure sensor inputs, up to 4 dump valves, also detects non-rotating axles [D]'],
    ['Dump valve', 'Anti-skid valve GV12-3 (item G01) per axle, with hold and vent outputs; axles 1 and 2 on brake control unit 1, axles 3 and 4 on unit 2 [D]'],
    ['Fault check', 'On "failure of wheelset 1 or 2": check the speed sensors, the pole wheel and the sensor mounting, then the wheel slide valve, repeat the test run, check the brake cylinder pressure sensors, change the LAD05A [D]']] });
  P('caliper', { set: [
    ['Type', 'Knorr-Bremse compact caliper unit RZS: item C02 with spring-applied parking actuator, item C03 without; flexible hoses C04 and C05; brake disc C06 [D]'],
    ['Parts', 'Bracket, spring-applied brake cylinder, slack adjuster, brake lever and the slack adjuster return screw [D]'],
    ['Service check', 'Poke out the breather hole with a rod, inspect the bellows for damage, check pad thickness, keep pad clearance at 2 to 4 mm [D]']] });
  P('parking_brake', { set: [
    ['Control', 'Impulse magnet valve fed by a short train-lined impulse from the driver; the parking brake releases when the spring actuators are vented, can be operated by hand, and always applies if the main reservoir pipe pressure is lost [D]']] });
  P('airspring', { set: [
    ['Levelling', 'Levelling valve SV1205-K (item L07) keeps the car body at constant height above the rail; the system is fed from the main reservoir pipe through a cut-out cock and an overflow valve into a 75 litre air reservoir (item L04) [D]']] });
  /* Troubleshooting manual VBE_TM_Vol_1 (fault codes 2.88, 2.230, 2.754, 2.823, 4.9 and the locked axle group) */
  P('airspring', { set: [
    ['Fault: pressure difference', 'Fault 2.88 "suspension pressure difference too high between bogies" (codes 576, 4672): check the isolation cocks are normal and the bellow setting, then replace the card, then the load sensor [D]'],
    ['Fault: sensor', 'Fault 2.823 "air spring sensor faulty in at least one bellow" (code 14258): look at the bellow for a puncture, then replace the AFIP card, then the load sensor [D]'],
    ['Override', 'The driver display records an entry into air spring override settings as an information message (code 13396) [D]']] });
  P('speed_sensor', { set: [
    ['Fault: connectors', 'Fault 4.9 "TM1 and TM2 speed sensor connectors open": reconnect the speed sensor connectors and check for loose connections at the wago terminals, then exchange the cards, then change the sensor; keep sensor cables apart from power cables and check the shield at both ends [D]'],
    ['Fault: locked axle', 'Locked axle detected by the traction control unit is always reported with other speed sensor faults, so check the sensor wiring for open or short circuit first; the add-on messages say which motor (1 or 2) is sensed as locked [D]']] });
  P('caliper', { set: [
    ['Isolation', 'Brake cylinder cock isolation per bogie is reported to the driver display as faults 2.230 (bogie 1, code 1025) and 2.231 (bogie 2): the cock must be open; if it is, check the wiring to the digital input card [D]']] });
  /* Volume 3 part 3: Hubner gangway technical description 049395349, IFE-Victall single leaf plug sliding door manual DDSTE11071, Prag Polymers internal sliding door */
  P('gangway', { set: [
    ['Dimensions (Hubner 049395349)', 'Distance between the coach interfaces 900 mm; clear passage height 1,953.5 +-5 mm; clear passage width about 1,150 mm at half height [D]'],
    ['Mass and load', 'Complete gangway 394 kg +-10 %; bridge system designed for 435 kg (6 passengers per square metre at 70 kg); maximum speed 160 km/h [D]'],
    ['Materials', 'Bellows fabric with a proven life above 12 years on aluminium profiles; side walls GRP, aluminium, rubber and stainless steel; combination bridge aluminium plates, stainless steel and sliding material [D]'],
    ['Fire and sound', 'Non-metallic parts meet EN 45545 HL2; expected sound insulation of the mounted bellows 27 dB; operating temperature about -30 to +80 degrees C; service life up to 12 years [D]'],
    ['Combination bridge', 'Scissors system carries both bridge plates and the tread plate; self-supporting, it needs no coupler support or box in the carbody; sliding ledges on the scissors carry the plates and the tread plate stays gap free through all movements including roll [D]'],
    ['Side walls', 'Two roll bodies turning on vertical axes joined by a pre-tensioned vaulted flexible panel; locked to the guiding bodies by a curve shaft turned clockwise with a 9 mm square spanner at the lower left of the wall, which pushes the locking rod out about 30 mm to unlock; lock only on straight track in normal position [D]'],
    ['Linking ceiling', 'One plain and two slotted ceiling plates on a scissors suspension, hung on hinges and two stainless steel shackles per coach interface; must be removed before moves with the maximum height misalignment (failure cases) [D]'],
    ['Check intervals', 'Visual check of bellows, folding wall, combination bridge, linking ceiling and side wall at 1 month and 1 year; bellows floor cleaned by flipping up the bridge plate flaps; end-of-life assessment offered at 12 years [D]'],
    ['Safety', 'Nobody may step on or walk on the roof of the bellows or inside them [D]']] });
  P('doors', { set: [
    ['Make', 'IFE-Victall (Knorr-Bremse group) single-leaf plug sliding door with step, system SST-e1, assembly drawings 66408U1AR11, R12 and R21 [D]'],
    ['Control unit', 'MDC2-110-I-RS4 per door: 110 V DC +25/-30 %, under 25 W, motor current up to 10 A, 42 inputs and 10 outputs, RS485 link to the train control, diagnostic read-out by laptop over RS232 [D]'],
    ['Interlock', 'A solenoid valve (Y3) stops the unlocking cylinder getting air above 5 km/h, and two safety relays in the control unit only energise on the hard-wired no-motion signal with speed below 5 km/h; the door can always be driven closed [D]'],
    ['Obstacle handling', 'Motor current and way-time monitoring while closing: the door backs off about 200 mm, waits 2 seconds and closes again; after 5 attempts it stays open until reactivated; buzzer and inside and outside warning lamps run during every movement [D]'],
    ['Conditions', 'Air supply 6 to 9 bar, clean and free of additives; ambient 5 to 70 degrees C; vehicle speed up to 200 km/h; control wiring IP 20 [D]'],
    ['Interior sliding doors', 'Prag Polymers (Pars Komponenty drawings 1.0269.36.01.0 and .02.0): opening 810 mm by 1,960 mm, leaf 30 kg and drive 18 kg, 110 V DC, opens in 3 to 5 s, 4 mm printed safety glass, contact strip in the leaf edge, red emergency switches each side release the leaf for hand operation, 1,000,000 cycles [D]']] });
  P('door_operator', { set: [
    ['Make', 'IFE-Victall single-leaf plug sliding door drive with door control unit MDC2-110-I-RS4; door motor M1, step motor M2, main lock limit switches S1 (closed and locked) and S8 (98 % closed), isolation switch S5 [D]'],
    ['Interior door drive', 'DC motor through a planetary gear and a motion screw; leaf runs on a ball bushing on a cut steel rod; lubricate ball bushings with ISOFLEX 18 SPECIAL A and the screw with BERUCOAT AF 438; plastic nut checked at the first substantial repair [D]']] });
  /* OEM volume 3 part 1 (Bonatrans wheel and axle manual, GMT air spring manual, TSA GKD 1-52-372A manual, IRCAMTECH bogie chapter) */
  P('wheel', { set: [
    ['Tread profile', 'RDSO/SK-91146 Alt. 3 [D]'],
    ['In-service limits', 'Flange thickness 22 to 33 mm, flange height 27.5 to 36 mm, flange angle dimension qR at least 6.5 mm, rim width 127 to 131 mm; false flange up to 2 mm, shelling up to 60 mm [D]'],
    ['Run-out', 'Axial 0.5 mm and radial 0.3 mm off the vehicle; axial 0.8 mm in service [D]']] });
  P('wheelset', { set: [
    ['Back-to-back', '1,600 mm, within 0.8 mm after refurbishment and 3 mm in service; front-to-front 1,643 to 1,659 mm [D]'],
    ['Checks', 'Electrical resistance 0.01 ohm or less; diameter difference on one axle 0.5 mm or less; wheel fitted by hydraulic press with a press-force diagram, never by cooling the axle [D]'],
    ['Maker\'s plan', 'Bonatrans levels 2D (2 days, 1,000 km), 2W (7,500 km), 3M (50,000 km), 1Y (200,000 km), then overhauls at 2, 4, 8, 16 and 20 years [D]']] });
  P('airspring', { set: [
    ['Size', 'Bellows 710 mm across (755 mm at most), 300 mm high inflated under a 70 kN load [D]'],
    ['Mass', '122.5 kg per air spring system, within 5 % [D]'],
    ['Build', 'Bellows 17014803, mounting ring, top plate, and an additional half hour-glass rubber spring 73900504 on a ground plate, as the emergency spring [D]']] });
  P('gearbox', { set: [
    ['Mass', 'Gearbox with its coupling half and reaction rod about 490 kg; with the wheelset shaft about 1,045 kg; with wheels and brake disc about 1,540 kg [D]'],
    ['Oil', 'About 5 litres of Servo SynGear 75W-90LL; first change after 5,000 km or a month, then every 300,000 km or yearly; drain plug 30 Nm, magnetic-stick plug 150 Nm [D]'],
    ['Schedule', 'Visual check every 25,000 km or monthly; elastomers of the reaction rod every 1,200,000 km or 4 years; coupling grease every 1,600,000 km or 8 years; general overhaul with bearings every 3,000,000 km [D]']] });
  P('gear_oil', { conf: 'D', set: [['Oil', 'Servo SynGear 75W-90LL, about 5 litres per gearbox, filled to the marking groove of the oil level indicator [D]'], ['Too much or too little', 'Too much oil causes heat and leaks at the labyrinths; too little damages the teeth and roller bearings [D]']] });
  P('motor_coupling', { set: [
    ['Sealing', 'Sealed to the outside by two steel bellows, so grease cannot leak [D]']] });
  P('primary_damper', { set: [['Fixing torque', 'Fit bolt 192 Nm [D]']] });
  P('lift_stop', { set: [['Fixing torque', '321 Nm [D]']] });
  P('anti_roll', { set: [['Bearing cover', 'Cover screws 29 Nm [D]']] });
  P('bogie_frame', { set: [
    ['Load path', 'Body, air springs, frame, spring pad and shims, primary springs, spring guide, control arm, bush, bearing, axle, wheel [D]'],
    ['Heights', 'Air spring top plane 988 mm and traction base top plane 960 mm above rail; bogie width 2,907 mm over fittings [D]']] });
  /* OEM volume 3 part 2: Knorr-Bremse brake pad, caliper (RZT) and wheel-mounted disc manuals */
  P('caliper', { set: [
    ['Build', 'Knorr-Bremse RZT unit: housing with the brake cylinder, two split, torsionally rigid caliper levers on parallel links, a thrust-rod adjuster (slack adjuster) and the pad holders [D]'],
    ['Mounting', 'Hangs centrally from a pin held in a bracket on the bogie frame, with no hangers on the pad holders, so it follows lateral movement of the disc (RZTS 10 mm each way, RZTM 20 mm) [D]'],
    ['Protection', 'Eccentric shaft with a bellows seal, encapsulated joints; a double check valve stops service and parking forces adding up [D]']] });
  P('parking_brake', { set: [
    ['Build', 'A spring actuator built into the caliper housing, with one or two springs; the air supply releases it [D]'],
    ['Manual release', 'A Bowden cable or auxiliary release key frees the spring actuator by hand, for example when the train must be moved without air [D]']] });
  P('disc', { set: [
    ['Friction ring', 'Two halves joined by two or four bolts with lock nuts; swept width 145 mm [D]'],
    ['Limits', 'Concave wear of a sintered-pad disc 1 mm at most; the two rings may not differ in thickness by more than 2 mm after facing; cracks longer than 100 mm or 80 mm (by position) are not acceptable [D]'],
    ['Fitting', 'Bolts are dipped in hydraulic fluid HLPD 32 before fitting, and nuts first tightened by hand to under 7 Nm [D]']] });
  P('brake_pad', { set: [['Type', 'Knorr-Bremse sintered pad to the UIC and KRS standard [D]']] });
  /* RDSO letter MC/TSBD of 20.02.2024 on the V2.0 maintenance manual: bogie annexures 9, 10, 13, 18, 19 */
  P('gear_catch', { conf: 'D', set: [['Part', 'Safety catch for gear box C-A675UV2-138175, 2 per bogie [D]']] });
  P('reaction_rod', { set: [['Fixing', 'M20 x 140 screws with M20 washers and all-steel lock nuts at the gearbox end; the motor mounting uses M24 x 90 screws and four ISO 2341 bracket pins [D]']] });
  P('bogie_frame', { set: [
    ['Build', 'A welded frame of steel plate with forged or cast parts: two longitudinal beams joined by transoms; it carries the traction centre, stabiliser, lateral damper, side bumpers and primary bump stops [D]'],
    ['Paint', 'Green two-pack epoxy primer 125 microns, fluoropolymer intermediate coat 30 microns, fluoropolymer top coat 25 microns in RAL 7012 basalt grey [D]'],
    ['Weld checks', 'The listed critical welds get magnetic particle inspection once the frame has 6 years of service; other welds get dye-penetrant tests [D]']] });
  P('wheelset', { set: [['Gauge offset', '1,600 mm, +1.5 and -1 mm, checked at SS1 to SS3 [D]'], ['Balancing', 'Wheelsets are balanced for speeds of 130 km/h and above (RCF specification MDTS-168) [D]']] });
  P('ctrb_bearing', { set: [['Marking', 'Whenever a new or reconditioned bearing is fitted, the date is etched on the outboard distance ring [D]']] });
  P('reaction_rod', { conf: 'D', set: [
    ['Bearings', 'Two spherical bearings with elastomers. They wear in service, so they are checked regularly and renewed at the end of their life [D]']] });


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
      parts: ['Cone', 'Guide pins'] },
    { id: 'phonic_wheel', code: 'VB-5.78', layer: 5, qty: '1 per axle (4 per bogie)', conf: 'D',
      name: 'Phonic wheel (axle speed ring)',
      kv: [['Part', 'Knorr-Bremse C192816 or Faiveley FT0053767-000, item 11 of drawing 89002010 [D]'], ['Position', 'On the axle end under the left front cover, held by three M20 screws and a security plate [D]'], ['Read by', 'The axle speed sensor on the cover [D]'], ['Fixing', 'M20 screws with anaerobic adhesive; the tabs of the security plate are bent over the screw heads [D]']],
      desc: 'A toothed steel ring on the axle end. As it turns, the teeth pass the speed sensor and give one pulse each.',
      how: 'The brake and traction systems count the pulses to know each axle\'s speed, which is how wheel slide and slip are caught. At shop schedules the ring is checked for damage and the gap to the sensor is measured.',
      parts: ['Toothed ring', 'Security plate', 'M20 screws'] },
    { id: 'bogie_plate', code: 'VB-5.76', layer: 5, qty: '1 per side beam (2 per bogie)', conf: 'D',
      name: 'Bogie identification plate',
      kv: [['Position', 'On the outer face of the side beam, near the middle (ICF disc-brake drawing) [D]'], ['Carries', 'Maker, bogie type and serial number for the maintenance record']],
      desc: 'The small riveted plate on the side beam that identifies the bogie.',
      how: 'Staff read it to match the bogie to its history card. It is never painted over.',
      parts: ['Plate', 'Rivets'] },
    { id: 'btm_beam', code: 'VB-5.79', layer: 5, qty: '1 per DTC front bogie', conf: 'G',
      name: 'BTM antenna beam',
      kv: [['Position', 'Slung low from the bogie frame near the leading end [G]'], ['Spare list', 'BTM antenna beam assembly and its mounting bracket are separate spares, each with its own hardware set (Train 18 bogie spare list items 68, 88, 90) [D]']],
      desc: 'The beam that carries the balise transmission module antenna, close to the rail so it can read the track balises.',
      how: 'The antenna must stay a fixed height above the rail, so the beam hangs from the bogie frame and not from the body.',
      parts: ['Antenna beam', 'Mounting bracket', 'Hardware set'] },
    { id: 'motor_eye', code: 'VB-5.77', layer: 5, qty: '2 per motor', conf: 'G',
      name: 'Traction motor lifting eyes',
      kv: [['Position', 'On top of the motor casing, one near each end [G]'], ['Use', 'For slings when the motor is lifted out of the bogie [G]']],
      desc: 'Two screwed lifting eyes on the top of the motor casing.',
      how: 'A sling through both eyes lifts the motor level during removal, while it is unbolted from its bracket and pads.',
      parts: ['Eye bolt', 'Seat'] }
  ];
  NEW.forEach(c => { if (!COMP_MAP[c.id]) { COMPONENTS.push(c); COMP_MAP[c.id] = c; } });
  ONLY.tm_pin = ['MC']; ONLY.motor_eye = ['MC']; ONLY.btm_beam = ['DTC'];

  SOURCES.push({ t: 'Drawing set (VBE trainset V2.0 maintenance manual, section 6): Medha, ICF, EC Engineering, Knorr-Bremse, Dellner and Hubner sheets', u: '' });
})();
