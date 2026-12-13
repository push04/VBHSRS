/* Vande Bharat coach viewer — coach-type data, formation, numbering and the extra components for DTC / MC / TC / NDTC.
   Confidence tags as in data.js: S = stated in the IRIMEE / SSB slides, D = read from their GA drawings, G = general or supplier knowledge. */

/* ───────── formation (SSB slide 3: end BU = DTC-MC-TC-MC, middle BU = NDTC-MC-TC-MC) ───────── */
const FORMATION = ['DTC', 'MC', 'TC', 'MC', 'NDTC', 'MC', 'TC', 'MC', 'NDTC', 'MC', 'TC', 'MC', 'MC', 'TC', 'MC', 'DTC'];

const COACH_TYPES = {
  DTC: { name: 'Driving Trailer Coach', short: 'DTC', qty: '2 per rake', seats: '44', pw: 'Unpowered', bu: 'End Basic Unit (DTC-MC-TC-MC)', cls: 'c-d',
    blurb: 'The end coach with the driver\'s cab and the pointed, streamlined nose. It carries no traction motors; under the floor it has the compressor, battery and battery charger.',
    facts: [['Where', 'Both ends of the 16-car train (C1 and C16)'], ['Seats', '44 (chair car)'], ['Underframe (SSB)', 'Compressor, battery, battery charger'], ['Cab', 'Two TCMS displays per cab; 18-inch touch-screen CCMS in new rakes'], ['Bogies', 'Two trailer bogies (same frame as the motor bogie, without motors)']] },
  MC: { name: 'Motor Coach', short: 'MC', qty: '8 per rake', seats: '78 (52 executive)', pw: 'Powered', bu: 'Every Basic Unit, two per unit', cls: 'c-m',
    blurb: 'The powered coach: line and traction converter, brake chopper resistor and four frame-suspended traction motors under the floor. Half of the 16 coaches are motor coaches (50 % powering).',
    facts: [['Where', 'Two per Basic Unit, either side of the TC (8 per rake)'], ['Seats', '78 chair car, or 52 on the MC2/EC executive variant'], ['Underframe (SSB)', 'Line and traction converter, motors, brake chopper resistor'], ['Variants', 'MC1 ×4, MC2/CC ×2, MC2/EC ×1, MC3 ×1: they differ in the 415 V changeover contactor and inter-coach couplers'], ['Bogies', 'Two motor bogies']] },
  TC: { name: 'Trailer Coach (pantograph coach)', short: 'TC', qty: '4 per rake', seats: '78', pw: 'Unpowered', bu: 'Every Basic Unit, one per unit', cls: 'c-t',
    blurb: 'The pantograph coach. Each 4-car Basic Unit has exactly one pantograph, on the roof of its TC, with the vacuum circuit breaker and surge arrester. The main transformer and the auxiliary converter hang under the floor.',
    facts: [['Where', 'C3, C7, C11 and C14: the third coach of each Basic Unit (4 per rake)'], ['Seats', '78 (chair car)'], ['Roof (SSB)', 'Pantograph, VCB'], ['Underframe (SSB)', 'Transformer, auxiliary converter'], ['Special', 'Low roof area under the pantograph: a slimmer AC duct is used there'], ['Bogies', 'Two trailer bogies']] },
  NDTC: { name: 'Non-Driving Trailer Coach', short: 'NDTC', qty: '2 per rake', seats: '78 (52 executive)', pw: 'Unpowered', bu: 'Middle Basic Unit (NDTC-MC-TC-MC)', cls: 'c-n',
    blurb: 'The first coach of each middle Basic Unit. It looks like the other plain-ended coaches but has no cab and no motors. A 415 V changeover contactor is fitted here.',
    facts: [['Where', 'Start of each of the two middle Basic Units (C5 and C9)'], ['Seats', 'NDTC/CC 78 or NDTC/EC 52 (executive)'], ['Electrical (SSB)', '415 V changeover contactor available in this coach'], ['Bogies', 'Two trailer bogies']] }
};

/* Which coach types carry a component. Anything not listed is on all four. */
const ONLY = {
  ltc: ['MC'], bcr: ['MC'], motor: ['MC'], gearbox: ['MC'], tm_duct: ['MC'], cc415: ['MC', 'NDTC'],
  lavatory: ['MC', 'TC', 'NDTC'], water_tank: ['MC', 'NDTC'], bio_tank: ['MC', 'TC', 'NDTC'],
  pantograph: ['TC'], vcb: ['TC'], surge_arrester: ['TC'], low_roof: ['TC'], transformer: ['TC'], acu: ['TC'],
  horn: ['DTC'], nose: ['DTC'], windscreen: ['DTC'], wipers: ['DTC'], headlight: ['DTC'], cab_door: ['DTC'], front_coupler: ['DTC'], deflector: ['DTC'], cab_desk: ['DTC'],
  compressor: ['DTC'], battery: ['DTC'], charger: ['DTC']
};

/* Quantity text that differs by coach type */
const QTY_BY = {
  seats: { DTC: '44 seats', MC: '78 CC / 52 EC', TC: '78 seats', NDTC: '78 CC / 52 EC' },
  gangway: { DTC: '1 end (rear)' }, end_wall: { DTC: '1 end (rear)' }, coupler: { DTC: '1 semi-permanent (rear)' }, iv_coupler: { DTC: '1 end (rear)' },
  doors: { DTC: '2 passenger + 2 cab doors' }, windows: { DTC: '2 × 6 bays' }, bogie_frame: { MC: '2 motor-bogie frames', DTC: '2 trailer-bogie frames', TC: '2 trailer-bogie frames', NDTC: '2 trailer-bogie frames' },
  ecc: { DTC: '2 cabinet groups' }, partition: { DTC: '1 partition + cab bulkhead' }, pis: { DTC: '1 set' }
};

/* Extra paragraph shown in the Inspector as "On this coach" */
const ON_COACH = {
  rmpu: { DTC: 'On the DTC the unit sits over the equipment room behind the cab, because the nose takes the front of the roof.', TC: 'On the TC the RMPU is at the opposite end from the pantograph pocket, which has only a slim duct.' },
  roof_skin: { DTC: 'The straight roof stops where the nose begins; from there the roof is part of the fibre-composite nose.', TC: 'The roof is split into two full-height halves with a lowered pocket in the middle for the pantograph.' },
  ceiling: { TC: 'Under the pantograph pocket the roof is lower, so a sleek duct replaces the normal ceiling duct (SSB slide on the pantograph coach).' },
  seats: { DTC: '44 seats only: the rest of the length is the equipment room and the cab.', MC: '78 seats in the chair-car layout; the MC2/EC variant has 52 revolving executive seats.', NDTC: 'The NDTC exists as NDTC/CC (78) and NDTC/EC (52, executive).' },
  coupler: { DTC: 'Only the rear end has the semi-permanent coupler; the front has the nose-mounted coupler (see Front coupler).' },
  bogie_frame: { MC: 'Under a motor coach the same frame carries the frame-suspended motors and gear units.', DTC: 'Under a trailer coach the frame is the same but the motor mounts are empty (the PDFs state motor and trailer bogies were standardised).', TC: 'Under a trailer coach the frame is the same but the motor mounts are empty (the PDFs state motor and trailer bogies were standardised).', NDTC: 'Under a trailer coach the frame is the same but the motor mounts are empty (the PDFs state motor and trailer bogies were standardised).' },
  disc: { DTC: 'The trailer bogie keeps wheel-mounted discs, so braking effort on trailer coaches is mechanical only; the motor coaches add electro-dynamic braking.', TC: 'The trailer bogie keeps wheel-mounted discs, so braking effort on trailer coaches is mechanical only; the motor coaches add electro-dynamic braking.', NDTC: 'The trailer bogie keeps wheel-mounted discs, so braking effort on trailer coaches is mechanical only; the motor coaches add electro-dynamic braking.' }
};

const EXTRA = [
/* ───────────── LAYER 1 · ROOF ───────────── */
{ id: 'pantograph', code: 'VB-1.6', layer: 1, qty: '1 per Basic Unit (on the TC)', conf: 'S',
  name: 'Pantograph (25 kV current collector)',
  kv: [['Count', 'One per 4-car Basic Unit (4 per rake)'], ['Location', 'Roof of the trailer coach (TC)'], ['Contact', 'Carbon strips on a collector head'], ['Make / model', 'Not given in the PDFs; shape here is a typical single-arm design']],
  desc: 'The movable arm on the roof that touches the overhead contact wire and brings the 25 kV single-phase supply into the train. Only the TC of each Basic Unit has one, so one pantograph feeds four coaches.',
  how: 'Compressed air raises the arm until the carbon strip presses on the contact wire with a steady, controlled force; springs and a lower-arm linkage keep that force the same as the wire height changes. The current goes through roof cable and the vacuum circuit breaker to the main transformer under the floor. The driver or TCMS lowers it at neutral sections or on a fault. Use the Pantograph button in the dock to raise or lower it.',
  parts: ['Base frame on four insulators', 'Lower arm and upper arm (single-arm linkage)', 'Raising air bag and lowering spring', 'Collector head with two carbon strips and horn tips', 'Balance rods and flexible earthing braids', 'Air hose and control valve'],
  note: 'The SSB depot recorded two line failures where a surge-arrester insulator flashed over on an OHE voltage surge. The pantograph and the arrester sit next to each other on the TC roof, so surges reach both.' },
{ id: 'vcb', code: 'VB-1.7', layer: 1, qty: '1 per TC', conf: 'S',
  name: 'Vacuum Circuit Breaker (VCB)',
  kv: [['Location', 'TC roof, between pantograph and transformer (SSB equipment table)'], ['Medium', 'Vacuum interrupter'], ['Controlled by', 'TCMS and protection relays']],
  desc: 'The main switch of the Basic Unit. It connects or isolates the 25 kV supply from the transformer, and it opens within a few cycles when a fault is detected.',
  how: 'Inside the sealed bottle two contacts move apart; the arc has no gas to feed on and dies at the first current zero. A pneumatic or spring drive opens it on overcurrent, earth fault, over-voltage, or when the train enters a neutral section.',
  parts: ['Vacuum interrupter bottle', 'Porcelain or polymer support insulators', 'Operating mechanism and auxiliary contacts', 'HV cable terminations'] },
{ id: 'surge_arrester', code: 'VB-1.8', layer: 1, qty: '1 per TC', conf: 'S',
  name: 'Surge arrester',
  kv: [['Location', 'TC roof, close to the pantograph'], ['Job', 'Clamp lightning and switching surges to a safe level'], ['Field record', '2 line failures from arrester insulator flashover (SSB)']],
  desc: 'A tall ribbed insulator column on the roof. It sits between the 25 kV line and earth and does nothing at normal voltage, but conducts a surge to earth before it can damage the transformer.',
  how: 'The metal-oxide blocks inside have a very non-linear resistance: almost an insulator at 25 kV, almost a conductor at a surge. The ribs lengthen the surface path so rain and dirt do not bridge it.',
  parts: ['Metal-oxide disc stack', 'Ribbed insulator housing', 'Earthing lead to the shell', 'Mounting base'],
  note: 'Two of the four line failures in 15 lakh km were arrester insulators flashing over during an OHE voltage surge. Check the ribs for tracking marks and carbon at every roof inspection.' },
{ id: 'low_roof', code: 'VB-1.9', layer: 1, qty: '1 pocket', conf: 'S',
  name: 'Low-roof pocket and sleek AC duct (pantograph coach)',
  kv: [['Why', 'Head-room under the pantograph is limited'], ['AC duct', 'Slimmer duct for the low roof area (SSB slide)'], ['Effect', 'Normal ceiling duct cannot be extended into the pocket']],
  desc: 'On the TC the roof in the middle is lowered so the folded pantograph stays inside the vehicle gauge. The air-conditioning duct cannot follow that low roof, so a sleek duct and a smaller diffuser serve it.',
  how: 'The SSB slide explains the difficulty: below the pantograph there is not enough head-room to extend the ordinary AC duct, and the standard diffuser would not deliver enough conditioned air to the low-roof area, so a special sleek duct is used.',
  parts: ['Lowered roof sheets with stepped transitions', 'Sleek AC duct', 'Pantograph mounting pads', 'Roof insulation'] },
{ id: 'horn', code: 'VB-1.10', layer: 1, qty: '1 pair', conf: 'G',
  name: 'Air horns',
  kv: [['Location', 'Cab roof, behind the nose'], ['Source', 'Main air reservoir via the cab brake valve']],
  desc: 'Two horns on the roof of the driving coach, sounded by the driver as a warning.',
  how: 'Pressing the horn pedal opens an air valve; compressed air makes the diaphragm in each horn vibrate. The two tones are tuned to carry over the noise of a train at 160 km/h.',
  parts: ['High-tone horn', 'Low-tone horn', 'Electro-pneumatic valve', 'Air pipe'] },

/* ───────────── LAYER 2 · EXTERIOR ───────────── */
{ id: 'nose', code: 'VB-2.9', layer: 2, qty: '1 cab nose', conf: 'G',
  name: 'Streamlined cab nose (front fairing)',
  kv: [['Where', 'Front of the DTC (C1 and C16)'], ['Shape', 'Short, blunt, rounded nose with a split front: designed with computational flow dynamics (public reports); this model follows photographs'], ['Material', 'Fibre-reinforced plastic cover, replaceable (public reports on the nose cone); not stated in the two PDFs'], ['Made by', 'Composite nose cones for ICF are supplied by an Indian composites firm (public reports)'], ['Colour', 'Body colour with a wide accent "swoosh" over the cheeks']],
  desc: 'The rounded front of the train. The nose cone is a fibre-reinforced plastic cover: smooth enough to cut drag and tunnel noise at 160 km/h, and sacrificial, so if the train hits cattle the cover takes the damage and is replaced instead of the structure behind it.',
  how: 'The straight stainless-steel tube of the coach ends and the nose takes over. Public reports say the cone is designed to crumple and absorb impact energy without passing it to working parts, and that it can be made in two or three pieces so a damaged piece can be changed at a local depot. The split line down the middle of the front in the photographs is the join between those pieces. A cattle guard below deflects obstructions.',
  parts: ['Outer FRP cover pieces (split down the middle)', 'Internal frame bolted to the headstock', 'Windscreen frame and black surround', 'Blue cheek swoosh panels', 'Roundel emblem on the hood', 'Top lamp, headlight and sensor pockets'] },
{ id: 'windscreen', code: 'VB-2.10', layer: 2, qty: '1 + 2 side', conf: 'G',
  name: 'Cab windscreen and side cab windows',
  kv: [['Glass', 'Laminated, tinted, heated glass is typical (not stated in PDFs)'], ['Rake', 'Sloped back to reduce glare and drag'], ['Frame', 'Black surround flush with the nose']],
  desc: 'The big dark wrap-around window in front of the driver, plus a small window each side so the driver sees the signals and the platform.',
  how: 'Laminated layers hold together if the outer ply is struck, so ballast or birds do not enter the cab. A heating film keeps it clear of fog and ice and the sun-screen blinds cut glare.',
  parts: ['Laminated front glass', 'Side cab windows', 'Seal and frame', 'Heating film (typical)', 'Sun-blind rails'] },
{ id: 'wipers', code: 'VB-2.11', layer: 2, qty: '2 arms', conf: 'S',
  name: 'Windscreen wipers',
  kv: [['Field record', '3 warranty complaints on wipers (SSB)'], ['Drive', 'Electric motor or air motor, driver-selected speed']],
  desc: 'Two arms that clean the cab windscreen. The depot reports show that wipers appear in the warranty complaint list, so they are a maintained item.',
  how: 'A motor oscillates a linkage; the arm presses the rubber blade on the curved glass with a spring. Washer jets spray on the glass before each sweep.',
  parts: ['Wiper motor and linkage', 'Arms and blades', 'Washer jets and water bottle', 'Park switch'] },
{ id: 'headlight', code: 'VB-2.12', layer: 2, qty: '2 + marker lights', conf: 'S',
  name: 'LED headlight and marker lights',
  kv: [['Stays on in a neutral section', 'Headlight and marker light (SSB, 110 V DC list)'], ['Light source', 'LED']],
  desc: 'The white lamps at the front light the track ahead and the small red and white marker lights show the train\'s end to other drivers and station staff.',
  how: 'The headlight is on the 110 V DC bus, which is why it keeps working when the pantograph is dead in a neutral section. The marker lamps change colour by direction: white at the front, red at the rear.',
  parts: ['High-beam LED module', 'Low-beam LED module', 'Marker lamps (white/red)', 'Lens and housing', 'Driver switch'] },
{ id: 'cab_door', code: 'VB-2.13', layer: 2, qty: '2 side doors', conf: 'G',
  name: 'Driver\'s cab side doors',
  kv: [['Position', 'Both sides of the DTC, just behind the nose'], ['Leaf', 'Hinged or sliding leaf in body colour'], ['Lock', 'Key and handle from the outside']],
  desc: 'The driver and crew enter the cab from the platform through a door on each side behind the nose, so they do not walk through the passenger saloon.',
  how: 'The door is locked from the outside by key. A bulkhead door also connects the cab to the saloon. Both are monitored by the train control so the train cannot be moved with a cab door open.',
  parts: ['Door leaf and frame', 'Lock and external handle', 'Footstep and grab rail', 'Door position switch'] },
{ id: 'front_coupler', code: 'VB-2.14', layer: 2, qty: '1 with cover', conf: 'G',
  name: 'Front coupler (behind the nose cone)',
  kv: [['Type', 'Automatic coupler with a cover; not detailed in the PDFs'], ['Use', 'Rescue and joining two trainsets'], ['Cover', 'Opens when coupling']],
  desc: 'Hidden behind the nose cone is a coupler for rescue, so another train or locomotive can pull the set if it fails on the line. The nose cone itself is the cover that keeps it clean and streamlined at speed.',
  how: 'Before coupling the nose-cone cover is opened or removed and the coupler head extends. The driver of the rescue train closes up slowly; the head latches mechanically, then air and electrical connections are made.',
  parts: ['Coupler head', 'Shaft and energy absorber', 'Cover flap and linkage', 'Air and electrical connector'] },
{ id: 'deflector', code: 'VB-2.15', layer: 2, qty: '1', conf: 'G',
  name: 'Cattle guard / obstacle deflector (front apron)',
  kv: [['Position', 'Below the nose, just above the rail'], ['Job', 'Push light obstacles aside; protect bogie and coupler']],
  desc: 'The sloped white apron across the very front, low down, with blue cheeks. If an animal or object is on the track it is pushed aside rather than running under the bogie.',
  how: 'It is bolted to the headstock under the nose; the angle is a compromise between deflecting objects and staying clear of the rail at platforms and over crossings.',
  parts: ['Steel plate', 'Mounting brackets to the headstock', 'Replaceable wear edge'] },
{ id: 'livery', code: 'VB-2.16', layer: 2, qty: 'decal set', conf: 'G',
  name: 'Side markings and coach identification',
  kv: [['Formation (SSB)', 'DTC-MC-TC-MC · NDTC-MC-TC-MC · NDTC-MC-TC-MC · MC-TC-MC-DTC'], ['Top left of the body side', 'Owner zone in Hindi and English (e.g. उरे NR) and a six-digit coach number'], ['Top right', 'LED board: coach code (C for chair car, E for executive) and "Vande Bharat"'], ['Lower body', 'वंदे भारत EXPRESS logo and INDIAN RAILWAYS lettering'], ['Front', 'LED destination board in the black band above the windscreen'], ['Note', 'Copied from photographs; the numbers and zone are illustrative and editable in the Train tab']],
  desc: 'The lettering on the body side. Passengers find their coach by the code on the LED board (C for chair car, E for executive); the zone code and six-digit number identify the vehicle for maintenance and records.',
  how: 'Every coach looks alike from the platform, so the board code is how a passenger knows where to stand. The coach type (DTC, MC, TC, NDTC) is not painted on the side; it is in the maintenance records. Edit the zone, coach number, train number and destination in the Train tab and the decals and boards update.',
  parts: ['Owner-zone code and coach number (top left)', 'LED side board: coach code and Vande Bharat', 'वंदे भारत EXPRESS logo', 'INDIAN RAILWAYS lettering', 'Front LED destination board'] },

/* ───────────── LAYER 3 · INTERIOR ───────────── */
{ id: 'cab_desk', code: 'VB-3.11', layer: 3, qty: '1 cab', conf: 'S',
  name: 'Driver\'s cab: desk, displays and seat',
  kv: [['Displays', 'Two TCMS displays per cab; new rakes have an 18-inch touch-screen CCMS'], ['Controls', 'Master controller, brake handle, horn, door and pantograph switches'], ['Safety', 'Dead-man device and train-control interface'], ['Network', 'Train-line signal loop starts at the front DTC']],
  desc: 'The place from which the train is driven. A low desk with the speed and fault displays, the combined power/brake handle, and a seat with a view over the nose.',
  how: 'The master controller sends a demand over the train network (ECN inside a Basic Unit, ETB between Basic Units) to every converter and brake controller. If the train line fails the Frequency Generator Unit keeps the connection but limits speed to 100 km/h; if that fails too, CAN limits it to 60 km/h.',
  parts: ['Desk with master controller and brake handle', 'TCMS displays', 'Driver\'s seat', 'Cab bulkhead and door to the saloon', 'Cab air-conditioning vents', 'Fire extinguisher'],
  note: 'New rakes specify two TCMS displays per cab and an 18-inch touch-screen CCMS, with SIL-2 certification for major TCMS functions.' },
{ id: 'cctv', code: 'VB-3.12', layer: 3, qty: '2 domes', conf: 'S',
  name: 'CCTV cameras',
  kv: [['Frame rate', '25 fps in new rakes'], ['Neutral section', 'Stays on (110 V DC)'], ['Network', 'Gigabit comfort network in new rakes']],
  desc: 'Cameras in the ceiling watch the saloon and the gangway so the guard and the control centre can see what is happening.',
  how: 'Each camera sends video over the train network to a recorder. They run on the 110 V DC supply, so recording continues in a neutral section.',
  parts: ['Dome cameras', 'Network switch', 'Recorder'] },
{ id: 'fire_detect', code: 'VB-3.13', layer: 3, qty: 'per saloon', conf: 'S',
  name: 'Fire and smoke detection',
  kv: [['New-rake requirement', 'SIL-2 fire detection; fire-survival alarm and PA/PIS'], ['Display', 'Alarm reaches the cab and the TCMS']],
  desc: 'Smoke detectors in the ceiling and in the equipment spaces. If one trips, the driver is alerted and the train control prepares the right response.',
  how: 'Optical detectors sense smoke particles. In new rakes the alarm and the passenger-address system are required to keep working long enough for passengers to leave a burning coach (the fire-survival requirement).',
  parts: ['Ceiling smoke detectors', 'Equipment-room detectors', 'Fire extinguishers', 'Alarm interface to TCMS'] },
{ id: 'blinds', code: 'VB-3.14', layer: 3, qty: 'one per window', conf: 'S',
  name: 'Roller blinds',
  kv: [['Field record', 'Top of the warranty complaint list: 46 complaints (SSB)']],
  desc: 'A blind in each window so passengers can shade the sun. It sits behind the glass and rolls up into a cassette at the top.',
  how: 'A spring-loaded roller holds the fabric; a latch on the bottom bar locks it at any height. Because passengers pull them all the time, the mechanism wears faster than almost any other interior part.',
  parts: ['Fabric', 'Roller and spring', 'Bottom bar and latch', 'Side guide rails'],
  note: 'Roller blinds were the single biggest source of warranty complaints (46), ahead of seat covering (20) and linoleum (16).' },

/* ───────────── LAYER 4 · UNDERFRAME ───────────── */
{ id: 'compressor', code: 'VB-4.10', layer: 4, qty: '1 + air dryer', conf: 'S',
  name: 'Oil-free air compressor and air dryer',
  kv: [['Type', 'Piston type, oil-free (SSB brake slide)'], ['Location', 'DTC underframe'], ['Output', 'Main reservoir air for brakes, doors, suspension and pantograph']],
  desc: 'The pump that makes compressed air for the whole Basic Unit. The air runs the brakes, plug doors, air springs and pantograph, so the compressor is a safety item.',
  how: 'A motor drives pistons that compress air without oil in the cylinders, so no oil mist gets into the brake system. The air then passes through a dryer that removes water vapour, so the brake valves do not freeze or corrode.',
  parts: ['Oil-free piston compressor', 'Motor', 'Air dryer unit', 'Pressure switch and safety valve', 'Main reservoir connection'] },
{ id: 'battery', code: 'VB-4.11', layer: 4, qty: '1 box', conf: 'S',
  name: 'Battery box (110 V DC)',
  kv: [['Location', 'DTC underframe (SSB equipment table)'], ['New rakes', '3-hour emergency backup, lithium iron phosphate'], ['Bus', '110 V DC: control, lights, brakes, doors']],
  desc: 'The battery that keeps the train alive when the overhead supply is gone. It feeds the 110 V DC bus for the computers, lights, door controls and brake control.',
  how: 'The charger holds the battery full while the train runs. In a neutral section or after a power loss, the battery carries the control and safety loads.',
  parts: ['Battery cells', 'Steel box with vent', 'Fuses and isolator', 'Temperature sensor'] },
{ id: 'charger', code: 'VB-4.12', layer: 4, qty: '1 unit', conf: 'S',
  name: 'Battery charger',
  kv: [['Location', 'DTC underframe'], ['New rakes', 'Fed from 415 V AC instead of a DC input'], ['Output', '110 V DC']],
  desc: 'Converts the train\'s auxiliary supply to the 110 V DC that charges the battery and feeds the DC bus.',
  how: 'A rectifier and DC-DC stage regulate the voltage and limit the charging current, with a temperature sensor on the battery so it is not overcharged.',
  parts: ['Rectifier and DC-DC stage', 'Cooling fins and filter', 'Control board', 'Isolator'] },
{ id: 'transformer', code: 'VB-4.13', layer: 4, qty: '1 unit', conf: 'S',
  name: 'Main transformer',
  kv: [['Location', 'TC underframe'], ['New rakes', 'Class K ester oil and Class H enamel insulation'], ['Job', 'Step 25 kV down for the converters']],
  desc: 'The largest single item under the floor. It steps the 25 kV overhead supply down to the lower voltages the traction and auxiliary converters use, and it isolates them from the line.',
  how: 'Two windings share one core. The oil cools the core and windings and insulates them; it circulates through the radiator fins along the side, and a fan or the airflow carries the heat away.',
  parts: ['Core and windings', 'Oil tank and radiator fins', 'Oil pump and cooler', 'Bushings (HV and LV)', 'Buchholz and temperature sensors'] },
{ id: 'acu', code: 'VB-4.14', layer: 4, qty: '1 converter', conf: 'S',
  name: 'Auxiliary converter (ACU)',
  kv: [['Location', 'TC underframe'], ['New rakes', 'Larger filter mesh; 415 V synchronisation; 100 % power if one fails'], ['Output', '415 V three-phase and derived 110 V DC']],
  desc: 'Makes the 415 V three-phase supply that runs the air-conditioning, compressor, pumps and fans, and the 110 V DC for control.',
  how: 'It rectifies the transformer secondary and inverts it back to a steady 415 V at fixed frequency. In new rakes the converters of different coaches are synchronised so one failure does not cut the coach.',
  parts: ['Rectifier and inverter modules', 'Cooling fan and filter', 'Output contactors', 'Control unit']
},
{ id: 'cc415', code: 'VB-4.15', layer: 4, qty: '1 box', conf: 'S',
  name: '415 V changeover contactor box',
  kv: [['Fitted in', 'MC (MC1, MC2) and NDTC'], ['Difference', 'The variant table lists this as the electrical difference between coach variants'], ['Function', 'Choose which auxiliary converter feeds the 415 V line']],
  desc: 'A contactor box that connects the coach\'s 415 V supply to the right source and swaps to another one if the first fails.',
  how: 'The TCMS commands the contactors. Between Basic Units the inter-coach power couplers carry the 415 V; the variants differ in which contactors and couplers each coach has.',
  parts: ['Contactor pair', 'Control relays', 'Cable glands', 'Cover and earth'] },
{ id: 'bio_tank', code: 'VB-4.16', layer: 4, qty: '1 tank', conf: 'G',
  name: 'Bio-vacuum toilet retention tank',
  kv: [['Toilets', 'Bio-vacuum (warranty list: 9 complaints, SSB)'], ['Tank position', 'Approximate in this model']],
  desc: 'A tank under the floor that collects what the vacuum toilet flushes, so nothing is dropped on the track. The waste is treated and emptied at depots.',
  how: 'A vacuum generator pulls the waste from the toilet to the tank with very little water, so a coach needs only a small tank of fresh water.',
  parts: ['Retention tank', 'Vacuum generator', 'Level sensor', 'Drain valve'] },
{ id: 'cable_duct', code: 'VB-4.17', layer: 4, qty: '2 runs', conf: 'G',
  name: 'Underframe cable trays',
  kv: [['Where', 'Along both sides of the underframe'], ['Carries', 'Power, control and network cables between equipment']],
  desc: 'Steel trays that carry the cables from one box to the next without them hanging or rubbing.',
  how: 'The tray protects against ballast and keeps the cables in a fixed path. Power and signal cables run in separate trays so the signal cables do not pick up noise.',
  parts: ['Trays and covers', 'Cable clamps', 'Gland plates', 'Earth bond'] },

/* ───────────── LAYER 5 · BOGIES ───────────── */
{ id: 'earthing', code: 'VB-5.12', layer: 5, qty: '1 per bogie', conf: 'G',
  name: 'Axle earthing brush',
  kv: [['Where', 'Axle end'], ['Job', 'Return path for current to the rail']],
  desc: 'A spring-loaded brush that touches a ring on the axle end. It gives the electric current a path from the coach body to the rail without going through the bearings.',
  how: 'Current that goes through the axle bearing would pit the races. The brush gives a low-resistance path, so the bearings never carry any.',
  parts: ['Carbon brush', 'Brush holder and spring', 'Slip ring', 'Flexible earth cable'] },
{ id: 'bogie_piping', code: 'VB-5.13', layer: 5, qty: 'per bogie', conf: 'G',
  name: 'Brake piping and hoses',
  kv: [['Control', 'Bogie-level brake control (SSB: bogie control for brakes and traction)'], ['Parts', 'Pipes and flexible hoses to the calipers']],
  desc: 'The small pipes that carry brake air from the bogie\'s brake controller to each caliper.',
  how: 'Because the brake is controlled per bogie, each bogie has its own valve and pipes. Flexible hoses let the pipe follow the bogie as it moves relative to the body.',
  parts: ['Rigid pipes', 'Flexible hoses', 'Brake cylinders', 'Test points'] }
];

COMPONENTS.push(...EXTRA);
EXTRA.forEach(c => { COMP_MAP[c.id] = c; });
LAYERS[4].name = 'Bogies';
const onCoach = (id, type) => !ONLY[id] || ONLY[id].includes(type);

SOURCES.push({ t: 'Vande Bharat nose cone: FRP, sacrificial and replaceable (The Print)', u: 'https://theprint.in/india/unfenced-tracks-stray-cattle-why-nose-cone-covers-were-designed-to-shield-vande-bharat-trains/1160502' });
SOURCES.push({ t: 'Kineco delivers 100th nose cone for Vande Bharat (Machinist)', u: 'https://machinist.in/2025/06/kineco-delivers-100th-nose-cone-for-vande-bharat-express-trains/' });
SOURCES.push({ t: 'Vande Bharat trainset: public overview (Wikipedia)', u: 'https://en.wikipedia.org/wiki/Vande_Bharat_(trainset)' });
