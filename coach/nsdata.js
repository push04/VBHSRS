/* Neutral-section / 110 V DC viewer: single source of truth for every fact shown in the panel.
   Rule: every Fact carries >=1 tag. Tags are {k:'SRC',id,loc?} | {k:'GENERAL'} | {k:'NF'} (Not found).
   Nothing outside this file states a technical fact. See NEUTRAL_SECTION_VIEWER_SPEC.md sections 2 and 4. */
(function (root) {
  'use strict';
  const S = (id, loc) => ({ k: 'SRC', id, loc });
  const G = { k: 'GENERAL' };
  const NF = { k: 'NF' };
  const F = (text, ...tags) => ({ text, tags: tags.length ? tags : [G] });
  /* a "Not found" fact: the text says what is missing, never a guess */
  const NOTFOUND = (text) => ({ text, tags: [NF] });

  const SOURCES = {
    'DEPOT': { name: 'Trainset maintenance experience, trainset depot deck (IRIMEE-hosted), slides 46–48 on neutral section', url: 'https://rskr.irimee.in/sites/default/files/Trainset%20maintenance%20experience%20%53SB.pdf', note: 'Depot-experience deck. Describes the first two Train-18 rakes and lists changes for later rakes.', short: 'DEPOT' },
    'T18-PROP': { name: 'T-18 Propulsion System and Auxiliary Electrics (IRIMEE lecture deck)', url: 'https://rskr.irimee.in/sites/default/files/T-18.pdf', note: 'Lecture deck. Component ratings.', short: 'T18-PROP' },
    'T18-CM': { name: 'Train Set 18 Course Material, 76 pp (uploaded copy on Scribd)', url: 'https://www.scribd.com/document/689350802/Train-setV2-18-Vande-Bharat', note: 'Uploaded course material. Its ENS procedure overlaps generic 3-phase EMU documents. Prefer an official manual.', short: 'T18-CM' },
    'EMU-GEN': { name: 'Generic 3-phase AC EMU technical overviews (Scribd uploads)', url: '', note: 'Used only for the manual fallback and cancel steps.', short: 'EMU-GEN' },
    'ACTM': { name: 'Indian Railways AC Traction Manual Vol. I (Railway Board), Chapter 2', url: 'https://indianrailways.gov.in/railwayboard/uploads/codesmanual/ACTraction-I/AcTractionICh2_Data.htm', note: 'Official. Neutral section purpose, boards.', short: 'ACTM' },
    'RDSO-SCADA': { name: 'RDSO draft specification for 25 kV traction SCADA', url: '', note: 'Official draft. Phase alternation rationale.', short: 'RDSO' },
    'IR-GUIDE': { name: 'Indian Railway electrical engineering guide (41 m overlap, 5.16 m PTFE)', url: '', note: 'Secondary source.', short: 'IR-GUIDE' },
    'EEEGUIDE': { name: 'EEE Guide: overhead equipment in electric traction systems', url: 'https://www.eeeguide.com/overhead-equipment-in-electric-traction-systems/', note: 'Secondary. Why 41 m.', short: 'EEEGUIDE' },
    'IRI-FAQ': { name: 'IndiaRailInfo FAQ post 2165 (stuck-in-neutral recovery)', url: 'https://m.indiarailinfo.com/faq/post/2165', note: 'Secondary.', short: 'IRI-FAQ' },
    'PREPRINT-CN': { name: 'Preprint on EMU neutral-zone overvoltage and arcing (Chinese 25 kV EMUs)', url: 'https://www.preprints.org/manuscript/202306.1287', note: 'Mechanism only, not Indian numbers.', short: 'PREPRINT-CN' },
    'RAILFORUM': { name: 'UK railway forum threads on APC magnets and VCB opening', url: '', note: 'Informal. Mechanism only. Not a source for Indian procedure.', short: 'RAILFORUM' },
    'GENERAL': { name: 'Engineering reasoning with no cited document', url: '', note: 'Always shown with a grey badge.', short: 'GENERAL' }
  };

  /* ───────────── colour tokens used by the SVG layer (CSS variables defined in ns.css) ───────────── */

  const NODE_STATES = {
    live: { icon: '●', label: 'live' }, battery: { icon: '◐', label: 'on battery' }, off: { icon: '○', label: 'off' },
    idle: { icon: '◌', label: 'idle' }, braking: { icon: '▼', label: 'braking' }, restart: { icon: '◔', label: 'restarting' },
    nf: { icon: '?', label: 'Unspecified' }, na: { icon: '–', label: 'n/a' }
  };

  /* ───────────── nodes ───────────── */
  const N = (id, label, lane, facts, o) => Object.assign({ id, label, lane, facts }, o || {});
  const NODES = [
    N('OHE', '25 kV OHE', 'wayside', [
      F('Single-phase 25 kV overhead equipment. Adjacent traction substations normally feed different phases to reduce unbalance on the grid.', S('RDSO-SCADA')),
      F('Worst-case voltage between adjacent zones is about √3 × 25 kV ≈ 43 kV.', G)], { fig: 'ohe', sub: '25 kV single-phase' }),
    N('NEUTRAL', 'Neutral section', 'wayside', [
      F('Makes it impossible for a pantograph to bridge different phases of the 25 kV supply when passing from one substation zone to the next.', S('ACTM')),
      F('Standard overlap-type dead length is 41 m; the short PTFE type has about 5.16 m dead length and is preferred because trains rarely get stuck.', S('IR-GUIDE'))], { fig: 'neutral', sub: '41 m overlap / 5.16 m PTFE' }),
    N('PANTO', 'Pantograph', 'TC-roof', [
      F('On the roof of the trailer coach (TC).', S('DEPOT')),
      F('TCMS raises pantograph pairs 1 & 4 or 2 & 3 at a time.', S('T18-PROP')),
      F('Assumed here: pantograph n sits on the TC of basic unit n.', G)], { fig: 'panto', sub: 'TC roof' }),
    N('VCB', 'VCB + earthing switch', 'TC-roof', [
      F('Vacuum circuit breaker on the TC roof. It is the device that opens (per basic unit) before the neutral section.', S('DEPOT')),
      F('An earthing switch in parallel with the VCB earths the transformer primary and pantograph for maintenance.', S('T18-PROP')),
      F('Opening with near-zero load means the pantograph leaves the live wire with no current, so no arc. If the VCB fails to open first, an arc forms.', S('RAILFORUM')),
      NOTFOUND('How TCMS decides each VCB open/close instant (ENS timing logic): Not found.')], { fig: 'vcb', sub: 'roof, TC' }),
    N('XFMR', 'Traction transformer', 'TC', [
      F('Underframe of the TC. One primary winding, 4 traction windings, 2 auxiliary windings.', S('DEPOT'), S('T18-PROP')),
      F('Continuous input voltage range 19–27.5 kV; 2880 kVA total at 22.5 kV.', S('T18-PROP')),
      F('Traction winding 603 kVA each; auxiliary winding 234 kVA each.', S('T18-PROP')),
      F('Mass about 4900 kg ±3 %. Oil cooled via oil pump and blowers through a radiator.', S('T18-PROP')),
      F('One transformer feeds two motor coaches.', S('T18-PROP'))], { fig: 'xfmr', sub: '2880 kVA @ 22.5 kV', rating: '2880 kVA' }),
    N('TRACTION_WINDINGS', '4 traction windings', 'TC', [
      F('Four traction windings, 603 kVA each.', S('T18-PROP')),
      F('Each feeds one line converter in a motor coach (each MC has 2 line & traction converters).', S('T18-PROP'))], { fig: 'xfmr', sub: '4 × 603 kVA', rating: '603 kVA ×4' }),
    N('AUX_WINDING', '2 auxiliary windings', 'TC', [
      F('Two auxiliary windings, 234 kVA each.', S('T18-PROP')),
      F('The auxiliary converter takes 285–450 V AC from the transformer auxiliary winding.', S('T18-PROP'))], { fig: 'xfmr', sub: '2 × 234 kVA', rating: '234 kVA ×2' }),
    N('LINE_CONV', 'Line converter', 'MC', [
      F('Single-phase full-bridge IGBT converter. Holds the DC link at 1800 V at unity power factor.', S('T18-PROP')),
      F('Each motor coach has 2 line & traction converters (LTC); each LTC drives the 2 motors of one bogie.', S('T18-PROP')),
      F('The line & traction converter is on the MC underframe.', S('DEPOT')),
      F('In regeneration the bridge runs in reverse, returning energy up through the transformer; this needs a receptive OHE.', G)], { fig: 'lineconv', sub: '1-ph IGBT bridge, 1800 V DC link', rating: '1800 V' }),
    N('DC_LINK', 'DC link 1800 V', 'MC', [
      F('DC link capacitors buffer line-side against motor-side energy and limit IGBT switching overvoltage.', S('T18-PROP')),
      F('Regulated at 1800 V by the line converter.', S('T18-PROP'))], { fig: 'dclink', sub: 'capacitors', rating: '1800 V' }),
    N('INVERTER', 'Traction inverter (VVVF)', 'MC', [
      F('Variable-voltage variable-frequency three-phase inverter. Two motors in parallel; controls slip/slide.', S('T18-PROP')),
      F('The LTCU talks to the main control unit over CAN.', S('T18-PROP'))], { fig: 'inverter', sub: 'VVVF, 3-phase' }),
    N('MOTORS', 'Traction motors', 'MC', [
      F('4 traction motors per motor coach; 2 motors per bogie, driven by one LTC.', S('T18-PROP')),
      F('Motors are on the MC underframe. 50 % powering: 8 motor coaches in the 16-car rake.', S('DEPOT'), S('T18-PROP')),
      F('Electro-dynamic (regenerative) brake is the main brake. Max electro-dynamic braking effort 94 kN per motor car.', S('DEPOT'))], { fig: 'motor', sub: '2 per bogie, 4 per MC' }),
    N('CHOPPER', 'Brake chopper (IGBT)', 'MC', [
      F('IGBT + resistor. Limits DC-link overvoltage from a non-receptive OHE or load transients, and discharges the DC link after pantograph down.', S('T18-PROP'))], { fig: 'chopper', sub: 'IGBT switch' }),
    N('CHOPPER_RES', 'Brake chopper resistor', 'MC', [
      F('On the MC underframe.', S('DEPOT')),
      F('Absorbs DC-link energy when the chopper conducts.', S('T18-PROP')),
      NOTFOUND('Resistor rating: Not found.')], { fig: 'resistor', sub: 'dump resistor' }),
    N('ACU', 'Auxiliary converter (ACU)', 'TC', [
      F('Underframe of the TC.', S('DEPOT')),
      F('Takes 285–450 V AC from the transformer auxiliary winding.', S('T18-PROP')),
      F('Modules AC1, AC2 (each: line converter → DC link → inverter) and a DC converter module.', S('T18-PROP')),
      F('Outputs 415 V, 3-phase, 50 Hz and an isolated 110 V DC (via DC-DC) onto the BN bus.', S('T18-PROP'))], { fig: 'acu', sub: '285–450 V AC in', rating: '415 V / 110 V' }),
    N('AC415_BUS', '415 V 3-ph bus', 'TC', [
      F('Feeds: RMPU, cab AC, main compressor, traction-converter cooling blowers, transformer radiator fan, transformer oil pump, toilet water-tank pump, auxiliary-converter cooling blower.', S('T18-PROP')),
      F('Every 415 V three-phase device switches off in a neutral section (Train-18 gen-1).', S('DEPOT', '46–48'))], { fig: 'bus415', sub: '415 V, 3-ph, 50 Hz' }),
    N('DC110_BN', '110 V DC BN bus', 'TC', [
      F('Fed from the isolated 110 V DC output of the auxiliary converter (via the DC converter module). The motor coach does not feed it.', S('T18-PROP')),
      F('BN = battery-normal, BD = battery-direct.', S('T18-PROP')),
      NOTFOUND('Precise definition of BN versus BD buses: Not found.'),
      F('During the dead zone the battery carries this bus.', G)], { fig: 'bus110', sub: '110 V DC' }),
    N('BATTERY', 'Battery', 'DTC', [
      F('In the DTC / NDTC underframe.', S('DEPOT')),
      NOTFOUND('Battery chemistry, Ah rating and discharge time for gen-1 rakes: Not found.'),
      F('Later rakes: 3-hour battery backup for emergency systems; lithium iron phosphate battery requirement.', S('DEPOT'))], { fig: 'battery', sub: 'DTC / NDTC' }),
    N('CHARGER', 'Battery charger', 'DTC', [
      F('In the DTC / NDTC underframe.', S('DEPOT')),
      F('PWM IGBT converter fed from the BN bus (115–130 V DC); constant-voltage with current limit.', S('T18-PROP')),
      F('Later rakes: charger fed from 415 V AC instead of a DC input.', S('DEPOT'))], { fig: 'charger', sub: 'PWM IGBT, CV / limit' }),
    N('TCMS', 'TCMS / control', 'DTC', [
      F('Runs from 110 V: driver-desk interface, pantograph control, VCB control, traction control, neutral-section control, test modes.', S('DEPOT')),
      F('Reduces tractive effort to about zero before the VCB opens.', G),
      NOTFOUND('ENS timing logic (how TCMS decides each VCB open/close instant): Not found.')], { fig: 'tcms', sub: 'control computers' }),
    N('AUX_COMPRESSOR', 'Auxiliary compressor', 'DTC', [
      F('Raises the pantograph from the 110 V DC bus. Stays on in a neutral section.', S('T18-PROP'), S('DEPOT', '46–48'))], { fig: 'compressor', sub: '110 V DC' }),
    N('MAIN_COMPRESSOR', 'Main compressor', 'DTC', [
      F('Compressor is in the DTC / NDTC underframe.', S('DEPOT')),
      F('Runs on 415 V 3-phase, so it stops with the 415 V bus.', S('T18-PROP'), S('DEPOT', '46–48'))], { fig: 'compressor', sub: '415 V' }),
    N('COOLING', 'Cooling blowers, fan, oil pump', 'TC', [
      F('Traction-converter cooling blowers, transformer radiator fan, transformer oil pump and auxiliary-converter cooling blower are 415 V loads.', S('T18-PROP')),
      F('They stop in the dead zone with every other 415 V device.', S('DEPOT', '46–48'))], { fig: 'fan', sub: '415 V' }),
    N('RMPU', 'RMPU / cab AC', 'TC', [
      F('RMPU and cab AC are 415 V loads.', S('T18-PROP')),
      F('The AC compact controller and all RMPU contactors stay on (110 V DC).', S('DEPOT', '46–48')),
      F('Air-conditioning stops in both Train-18 and HOG stock, but in Train-18 passengers do not feel it because the ventilation blower keeps running.', S('DEPOT'))], { fig: 'rmpu', sub: '415 V' }),
    N('WATER_PUMP', 'Toilet water pump', 'TC', [
      F('Toilet water-tank pump is a 415 V load.', S('T18-PROP')),
      F('Toilet water supply is interrupted for about 60 s (water-raising pump stops; no overhead tank in Train-18).', S('DEPOT')),
      F('Next rakes provide a 415 V bus to fix the toilet-water pause.', S('DEPOT')),
      NOTFOUND('How that 415 V bus is powered inside the dead zone: Not found.')], { fig: 'pump', sub: '415 V, about 60 s' }),
    N('BRAKE_ECU', 'Brake ECUs, anti-skid', 'DTC', [
      F('Brake electronic control units and the anti-skid device stay on (110 V DC).', S('DEPOT', '46–48'))], { fig: 'tcms', sub: '110 V DC' }),
    N('DOORS', 'Doors', 'DTC', [
      F('Internal compartment doors and external doors stay on (110 V DC).', S('DEPOT', '46–48'))], { fig: 'door', sub: '110 V DC' }),
    N('LIGHTS', 'Lights', 'DTC', [
      F('Saloon and gangway lights, headlight, marker light and reading lights stay on; lighting contactors stay on.', S('DEPOT', '46–48')),
      F('The 110 V DC list also includes cab, vestibule and emergency lights, tail and flasher lights.', S('T18-PROP'))], { fig: 'lamp', sub: '110 V DC' }),
    N('CCTV_PIS', 'CCTV, PAPIS, alarm', 'DTC', [
      F('CCTV, PAPIS, passenger alarm and passenger emergency communication units stay on (110 V DC).', S('DEPOT', '46–48'))], { fig: 'camera', sub: '110 V DC' }),
    N('VENT', 'Ventilation blowers', 'TC', [
      F('Ventilation blowers stay on (110 V DC).', S('DEPOT', '46–48')),
      F('Emergency ventilation blowers are on the 110 V DC list.', S('T18-PROP'))], { fig: 'fan', sub: '110 V DC' })
  ];
  const NODE_BY_ID = {}; NODES.forEach(n => NODE_BY_ID[n.id] = n);

  /* ───────────── mode node-states and edges (diagram A) ───────────── */
  const ALL = NODES.map(n => n.id);
  const mk = (base, over) => { const o = {}; ALL.forEach(id => o[id] = base); return Object.assign(o, over); };
  const LIVE_BASE = { OHE: 'live', NEUTRAL: 'na', PANTO: 'live', VCB: 'live', XFMR: 'live', TRACTION_WINDINGS: 'live', AUX_WINDING: 'live', LINE_CONV: 'live', DC_LINK: 'live', INVERTER: 'live', MOTORS: 'live', CHOPPER: 'idle', CHOPPER_RES: 'idle', ACU: 'live', AC415_BUS: 'live', DC110_BN: 'live', BATTERY: 'live', CHARGER: 'live', TCMS: 'live', AUX_COMPRESSOR: 'live', MAIN_COMPRESSOR: 'live', COOLING: 'live', RMPU: 'live', WATER_PUMP: 'live', BRAKE_ECU: 'live', DOORS: 'live', LIGHTS: 'live', CCTV_PIS: 'live', VENT: 'live' };
  const STATES = {
    motoring: Object.assign({}, LIVE_BASE),
    regenerating: Object.assign({}, LIVE_BASE, { MOTORS: 'braking', INVERTER: 'braking' }),
    chopper: Object.assign({}, LIVE_BASE, { MOTORS: 'braking', INVERTER: 'braking', LINE_CONV: 'idle', CHOPPER: 'braking', CHOPPER_RES: 'braking' }),
    /* neutral-section phases (per basic unit) */
    ns_ramp: Object.assign({}, LIVE_BASE, { MOTORS: 'idle', INVERTER: 'idle' }),
    ns_dead: Object.assign({}, LIVE_BASE, { OHE: 'off', NEUTRAL: 'off', PANTO: 'off', VCB: 'off', XFMR: 'off', TRACTION_WINDINGS: 'off', AUX_WINDING: 'off', LINE_CONV: 'off', DC_LINK: 'off', INVERTER: 'off', MOTORS: 'idle', ACU: 'off', AC415_BUS: 'off', DC110_BN: 'battery', BATTERY: 'battery', CHARGER: 'idle', TCMS: 'battery', AUX_COMPRESSOR: 'battery', MAIN_COMPRESSOR: 'off', COOLING: 'off', RMPU: 'off', WATER_PUMP: 'off', BRAKE_ECU: 'battery', DOORS: 'battery', LIGHTS: 'battery', CCTV_PIS: 'battery', VENT: 'battery' }),
    ns_restart: Object.assign({}, LIVE_BASE, { NEUTRAL: 'na', LINE_CONV: 'restart', DC_LINK: 'restart', INVERTER: 'idle', MOTORS: 'idle', ACU: 'restart', AC415_BUS: 'restart', COOLING: 'restart', MAIN_COMPRESSOR: 'restart', RMPU: 'restart', WATER_PUMP: 'restart', CHARGER: 'restart' })
  };
  /* VCB open, pantograph still on the live wire (lead) or already past the section (lag): OHE and pantograph are live, VCB open */
  STATES.ns_lead = Object.assign({}, STATES.ns_dead, { OHE: 'live', NEUTRAL: 'na', PANTO: 'live' });
  STATES.ns_lag = Object.assign({}, STATES.ns_lead);
  /* braking attempted while the VCB is open: what physics requires if it is used (not an assertion that it is permitted) */
  const BRAKE_OVERRIDE = { MOTORS: 'braking', INVERTER: 'braking', DC_LINK: 'braking', CHOPPER: 'braking', CHOPPER_RES: 'braking' };
  /* later rakes: behaviour of the 415 V side and the loads in the dead zone is only partly documented */
  const LATER_NF = ['AC415_BUS', 'ACU', 'WATER_PUMP', 'COOLING', 'MAIN_COMPRESSOR', 'RMPU', 'CHARGER', 'BATTERY', 'DC110_BN', 'TCMS', 'AUX_COMPRESSOR', 'BRAKE_ECU', 'DOORS', 'LIGHTS', 'CCTV_PIS', 'VENT'];

  /* edge kinds: ac25kv, ac_secondary, dc_link, ac3ph, dc110, ac415, braking, signal */
  const E = (id, from, to, kind, route) => ({ id, from, to, kind, route });
  /* route is a set of tags saying in which mode each edge flows and in which direction: f=forward r=reverse n=none */
  const EDGES = [
    E('e1', 'OHE', 'PANTO', 'ac25kv'), E('e2', 'PANTO', 'VCB', 'ac25kv'), E('e3', 'VCB', 'XFMR', 'ac25kv'),
    E('e4', 'TRACTION_WINDINGS', 'LINE_CONV', 'ac_secondary'), E('e5', 'LINE_CONV', 'DC_LINK', 'dc_link'), E('e6', 'DC_LINK', 'INVERTER', 'dc_link'), E('e7', 'INVERTER', 'MOTORS', 'ac3ph'),
    E('e8', 'DC_LINK', 'CHOPPER', 'braking'), E('e9', 'CHOPPER', 'CHOPPER_RES', 'braking'),
    E('e10', 'AUX_WINDING', 'ACU', 'ac_secondary'), E('e11', 'ACU', 'AC415_BUS', 'ac415'), E('e12', 'ACU', 'DC110_BN', 'dc110'),
    E('e13', 'DC110_BN', 'CHARGER', 'dc110'), E('e14', 'CHARGER', 'BATTERY', 'dc110'), E('e15', 'DC110_BN', 'TCMS', 'dc110'),
    E('e16', 'BATTERY', 'DC110_BN', 'dc110'), E('e17', 'AC415_BUS', 'COOLING', 'ac415'),
    E('e18', 'XFMR', 'TRACTION_WINDINGS', 'ac_secondary'), E('e19', 'XFMR', 'AUX_WINDING', 'ac_secondary')
  ];
  /* flow[mode-or-phase][edgeId] = 'f' | 'r' | 'n' (dead). omitted = 'n' */
  const FLOW = {
    motoring: { e18: 'f', e19: 'f', e1: 'f', e2: 'f', e3: 'f', e4: 'f', e5: 'f', e6: 'f', e7: 'f', e10: 'f', e11: 'f', e12: 'f', e13: 'f', e14: 'f', e15: 'f', e17: 'f' },
    regenerating: { e18: 'r', e19: 'f', e1: 'r', e2: 'r', e3: 'r', e4: 'r', e5: 'r', e6: 'r', e7: 'r', e10: 'f', e11: 'f', e12: 'f', e13: 'f', e14: 'f', e15: 'f', e17: 'f' },
    chopper: { e19: 'f', e1: 'f', e2: 'f', e3: 'f', e6: 'r', e7: 'r', e8: 'f', e9: 'f', e10: 'f', e11: 'f', e12: 'f', e13: 'f', e14: 'f', e15: 'f', e17: 'f' },
    ns_ramp: { e18: 'f', e19: 'f', e1: 'f', e2: 'f', e3: 'f', e4: 'f', e5: 'f', e10: 'f', e11: 'f', e12: 'f', e13: 'f', e14: 'f', e15: 'f', e17: 'f' },
    ns_dead: { e16: 'f', e15: 'f' },
    ns_lead: { e1: 'f', e2: 'f', e16: 'f', e15: 'f' },
    ns_lag: { e1: 'f', e2: 'f', e16: 'f', e15: 'f' },
    brake_ns: { e6: 'r', e7: 'r', e8: 'f', e9: 'f' },
    ns_restart: { e18: 'f', e19: 'f', e1: 'f', e2: 'f', e3: 'f', e4: 'f', e5: 'f', e10: 'f', e11: 'f', e12: 'f', e13: 'f', e14: 'f', e15: 'f', e17: 'f' }
  };

  const MODES = {
    motoring: { id: 'motoring', title: 'Motoring', head: '25 kV supply present' },
    regenerating: { id: 'regenerating', title: 'Regenerating', head: 'Regenerative braking' },
    chopper: { id: 'chopper', title: 'Chopper braking', head: 'Brake chopper' },
    neutral: { id: 'neutral', title: 'Pass neutral section', head: 'In the neutral section (no 25 kV)' }
  };

  /* ───────────── sidebar copy per mode (Overview tab) ───────────── */
  const OVERVIEW = {
    motoring: [
      F('Traction path: OHE → pantograph → VCB → transformer primary → 4 traction windings → line converter (1-phase IGBT bridge) → 1800 V DC link → VVVF traction inverter → 2 traction motors per bogie.', S('T18-PROP')),
      F('Auxiliary path: 2 auxiliary windings → auxiliary converter unit (285–450 V AC in) → 415 V, 3-phase, 50 Hz bus and an isolated 110 V DC output onto the BN bus.', S('T18-PROP')),
      F('The 110 V bus feeds the battery charger and the control, lighting, door, brake and communication loads. It comes from the TC auxiliary converter, not from the motor coach.', S('T18-PROP')),
      F('Battery and charger are in the DTC / NDTC underframe.', S('DEPOT'))],
    regenerating: [
      F('Motors act as generators; the traction inverter and line converter run in reverse; energy goes up through the transformer and VCB to the OHE at unity power factor.', G),
      F('Regeneration needs a receptive OHE. The line converter holds the DC link at 1800 V.', S('T18-PROP')),
      F('The electro-dynamic (regenerative) brake is the main brake and is used in preference to the EP brake; EP is added if ED is insufficient.', S('DEPOT')),
      F('Measured regeneration over life at the time of the deck: Rake-1 18.42 %, Rake-2 15.07 %.', S('DEPOT')),
      F('Max electro-dynamic braking effort 94 kN per motor car; max total braking effort in full-service ED + EP 866.5 kN (as printed in the deck).', S('DEPOT'))],
    chopper: [
      F('When the OHE is non-receptive, or during load transients, the brake chopper switches the DC link across the resistor and the energy is dumped as heat.', S('T18-PROP')),
      F('The chopper also discharges the DC link after pantograph down.', S('T18-PROP')),
      F('The auxiliary path is unchanged: the transformer is still live and feeds the ACU.', G)],
    neutral: [
      F('Each basic unit passes the section on its own: its VCB opens before the pantograph reaches the dead section and closes after the pantograph leaves it. Four BUs, four separate sequences.', S('DEPOT'), G),
      F('With the VCB open the transformer is dead, so the auxiliary converter loses its input. 415 V loads stop. The 110 V bus is carried by the battery.', S('DEPOT', '46–48'), G),
      F('The train coasts through; it should be fast enough not to stop inside the section.', S('ACTM')),
      F('Control, safety and passenger-information loads stay on (110 V DC).', S('DEPOT', '46–48'))]
  };
  const MODE_NOTICE = {
    regenerating: F('Not possible inside a neutral section: regeneration needs a live, receptive OHE connection to the transformer and the VCB is open there.', G),
    chopper_ns: F('Regeneration unavailable: no OHE connection.', G)
  };

  /* ───────────── loads (Train-18 gen-1 and LHB comparison kept in separate arrays) ───────────── */
  const DEPOTL = S('DEPOT', '46–48');
  const L = (name, bus, st, tags, o) => Object.assign({ name, bus, stateInNeutral: st, tags, generation: 'both', later: 'nf', why: '' }, o || {});
  const T18_ON = [
    L('All control computers', '110VDC', 'on', [DEPOTL], { why: 'TCMS and all control units run from the 110 V bus.', cls: ['safety'] }),
    L('Saloon and gangway lights', '110VDC', 'on', [DEPOTL], { cls: ['pax'], why: 'Passenger-visible lighting on the DC bus.' }),
    L('Headlight', '110VDC', 'on', [DEPOTL], { cls: ['safety'], why: 'Signalling lamp on the DC bus.' }),
    L('Marker light', '110VDC', 'on', [DEPOTL], { cls: ['safety'], why: 'Signalling lamp on the DC bus.' }),
    L('Reading lights', '110VDC', 'on', [DEPOTL], { cls: ['pax'], why: 'Passenger-visible lighting on the DC bus.' }),
    L('Ventilation blowers', '110VDC', 'on', [DEPOTL], { cls: ['pax', 'thermal'], why: 'Keeps air moving although the AC compressor stops.', note: 'Passengers do not feel the AC stop because these keep running.' }),
    L('CCTV', '110VDC', 'on', [DEPOTL], { cls: ['safety'], why: 'Recording continues.' }),
    L('PAPIS (public address / information)', '110VDC', 'on', [DEPOTL], { cls: ['pax', 'safety'], why: 'Announcements and displays continue.' }),
    L('Passenger alarm', '110VDC', 'on', [DEPOTL], { cls: ['safety', 'pax'], why: 'Safety function.' }),
    L('Anti-skid device', '110VDC', 'on', [DEPOTL], { cls: ['safety'], why: 'Brake safety function.' }),
    L('Lighting contactors', '110VDC', 'on', [DEPOTL], { cls: ['pax'], why: 'Keep lighting circuits closed.' }),
    L('AC compact controller and all RMPU contactors', '110VDC', 'on', [DEPOTL], { cls: ['thermal'], why: 'Control side of the AC stays alive; the 415 V compressor does not.' }),
    L('Brake electronic control units', '110VDC', 'on', [DEPOTL], { cls: ['safety'], why: 'Brake control must not drop out.' }),
    L('Passenger emergency communication units', '110VDC', 'on', [DEPOTL], { cls: ['safety', 'pax'], why: 'Safety function.' }),
    L('Internal compartment doors', '110VDC', 'on', [DEPOTL], { cls: ['pax'], why: 'Door control on the DC bus.' }),
    L('External doors', '110VDC', 'on', [DEPOTL], { cls: ['safety', 'pax'], why: 'Door control on the DC bus.' }),
    L('Auxiliary air compressor', '110VDC', 'on', [DEPOTL, S('T18-PROP')], { cls: ['safety'], why: 'Can raise the pantograph again after the section.' })
  ];
  /* on the 110 V DC list of T18-PROP but not individually named on the depot-deck slide: inferred from the bus, flagged */
  const INF = (name, why, cls) => L(name, '110VDC', 'on', [S('T18-PROP'), G], { inferred: true, cls: cls || [], why, note: 'On the 110 V DC bus (T18-PROP) but not individually named on slide 47. Shown as on by inference from the bus; verify against the slide.' });
  const T18_ON_INFERRED = [
    INF('Cab, vestibule and emergency lights', 'On the battery-carried bus.', ['safety', 'pax']),
    INF('Tail and flasher lights', 'On the battery-carried bus.', ['safety']),
    INF('Signal bell', 'On the battery-carried bus.', ['safety']),
    INF('Emergency ventilation blowers', 'On the battery-carried bus.', ['safety', 'thermal']),
    INF('Toilet loads, seat lights', 'Listed on 110 V DC in T18-PROP.', ['pax']),
    INF('Battery charging', 'The charger is fed from the BN bus.', [])
  ];
  const T18_OFF = [
    L('All 415 V three-phase devices', '415V3ph', 'off', [DEPOTL], { why: 'Auxiliary converter input is lost with the transformer.', cls: ['thermal'] }),
    L('RMPU compressor (air-conditioning)', '415V3ph', 'off', [DEPOTL, S('T18-PROP')], { cls: ['pax', 'thermal'], why: '415 V load.', note: 'AC stops in Train-18 and HOG stock, but ventilation blower keeps running.' }),
    L('Cab AC', '415V3ph', 'off', [S('T18-PROP'), S('DEPOT', '46–48')], { cls: ['thermal'], why: '415 V load.' }),
    L('Main compressor', '415V3ph', 'off', [S('T18-PROP'), S('DEPOT', '46–48')], { cls: ['safety'], why: '415 V load; the auxiliary compressor on 110 V DC remains.' }),
    L('Traction-converter cooling blowers', '415V3ph', 'off', [S('T18-PROP'), S('DEPOT', '46–48')], { cls: ['thermal'], why: '415 V load.' }),
    L('Transformer radiator fan and oil pump', '415V3ph', 'off', [S('T18-PROP'), S('DEPOT', '46–48')], { cls: ['thermal'], why: '415 V load.' }),
    L('Auxiliary-converter cooling blower', '415V3ph', 'off', [S('T18-PROP'), S('DEPOT', '46–48')], { cls: ['thermal'], why: '415 V load.' }),
    L('Toilet water-tank (water-raising) pump', '415V3ph', 'off', [S('T18-PROP'), DEPOTL], { cls: ['pax'], why: '415 V pump, no overhead tank.', duration: 60, durLabel: 'about 60 s', note: 'Water supply interrupted about 60 s. Next rakes: a 415 V bus is provided to fix the pause.', later: 'on', laterNote: 'Deck says a 415 V bus is provided to fix the pause; how it is powered: Not found.' }),
    L('220 V AC sockets (mobile / laptop charging)', '220VAC', 'off', [DEPOTL], { cls: ['pax'], why: '220 V AC single-phase supply is off.', duration: 20, durLabel: 'about 20 s' }),
    L('110 V AC single-phase supply', '110VAC', 'off', [DEPOTL], { cls: [], why: '110 V AC single-phase supply is off.' }),
    L('Toilet ventilation fans', 'other', 'off', [DEPOTL], { cls: ['pax', 'thermal'], why: 'Stop with the AC-side supplies; bus not stated on the slide.' }),
    L('Pantry equipment', 'other', 'off', [DEPOTL], { cls: ['pax'], why: 'Stops; bus not stated on the slide.' })
  ];
  const LOADS_T18 = T18_ON.concat(T18_ON_INFERRED, T18_OFF);
  /* LHB comparison column of the same slide: kept separate, never merged with Train-18 */
  const LOADS_LHB = [
    'Lights', 'Smoke detection', 'Toilet system', 'Camera', 'PAPIS', 'Passenger alarm', 'Anti-skid', 'AC controller', 'Pump controller and contactors', 'Lighting contactors', 'Exhaust-fan contactor', 'Various 415 V / 220 V feeder contactors'
  ].map(n => L(n, 'lhb', 'on', [DEPOTL], { why: 'LHB column of slide 48.', cls: [] }));
  const LHB_NOTE = F('This is the LHB-stock column of the same depot-deck slide. Do not read it as Train-18. Re-verify against the image of slide 48 before release.', DEPOTL);
  const PASSENGER = [
    F('Mobile / laptop charging is interrupted for about 20 s.', DEPOTL),
    F('Toilet water supply is interrupted for about 60 s (water-raising pump stops; no overhead tank in Train-18).', DEPOTL),
    F('Air-conditioning stops in both Train-18 and HOG stock, but in Train-18 the passenger does not feel it because the ventilation blower keeps running.', S('DEPOT')),
    F('Toilet ventilation fans and pantry equipment stop.', S('DEPOT'))
  ];

  /* ───────────── rake generations ───────────── */
  const GENERATIONS = {
    gen1: { id: 'gen1', label: 'Gen-1 Train-18 (depot deck)', banner: '' },
    later: { id: 'later', label: 'Later rakes', banner: 'Later-rake behaviour only partially documented.' }
  };
  const LATER_CHANGES = [
    F('415 V synchronisation of auxiliary converters.', S('DEPOT', 'Major changes in new rakes')),
    F('Battery charger fed from 415 V AC instead of a DC input.', S('DEPOT', 'Major changes in new rakes')),
    F('3-hour battery backup for emergency systems; lithium iron phosphate battery requirement.', S('DEPOT', 'Major changes in new rakes')),
    F('100 % power availability if the auxiliary converter of one BU fails (earlier design: one auxiliary converter).', S('DEPOT', 'Major changes in new rakes')),
    F('A 415 V bus is provided in next rakes to fix the toilet-water pause.', S('DEPOT'))
  ];

  /* ───────────── step-by-step (2.4 and 8.1) ───────────── */
  const STEPS = [
    { id: 1, phase: 'Approach', location: 'Warning boards', driver: 'Keep speed (do not stall in the dead zone)', tcms: 'none', power: 'Normal', tags: [S('ACTM')] },
    { id: 2, phase: 'Arm', location: '250 m board', driver: 'Press ENS for 2–3 s', tcms: 'ENS lamp flashes; DDU shows activation', power: 'Normal', tags: [S('T18-CM'), S('EMU-GEN')] },
    { id: 3, phase: 'Ramp-down', location: 'Before each BU’s section entry', driver: 'none', tcms: 'Tractive effort reduced to about zero per BU', power: 'Traction fading', tags: [G] },
    { id: 4, phase: 'VCB opens', location: 'BU by BU', driver: 'Watch the ENS lamp go steady', tcms: 'First VCB opens, lamp steady until all BUs have passed', power: 'That BU: 25 kV isolated', tags: [S('T18-CM')] },
    { id: 5, phase: 'Dead zone', location: 'Inside section', driver: 'Coast', tcms: 'Pantograph on the neutral insulator, no current', power: 'Transformer dead; auxiliary converter input lost', tags: [S('ACTM'), G] },
    { id: 6, phase: '110 V on battery', location: 'Same', driver: 'none', tcms: '415 V off; 110 V bus on battery', power: 'Control and safety loads alive', tags: [S('DEPOT', '46–48'), G] },
    { id: 7, phase: 'Exit', location: 'After section', driver: 'none', tcms: 'VCBs close automatically', power: 'Transformer energised on the new phase', tags: [S('T18-CM')] },
    { id: 8, phase: 'Restart', location: 'Beyond section', driver: 'Check “Not all MC N” lamp and ENS lamp out; give MC ON if any VCB stays open', tcms: 'DC link recharges; auxiliary converter output returns; 415 V loads restart', power: 'Traction available', tags: [S('EMU-GEN'), G] }
  ];
  const STEP_NOTICE = 'Training aid, not an operating manual. Follow the rake’s official procedure.';
  const VERIFY_NOTICE = 'Generic-EMU overlap: verify against the rake manual.';

  /* ───────────── ENS state machine (6.5) ───────────── */
  const ENS_STATES = [
    { id: 'idle', label: 'Idle', sub: 'ENS lamp off', step: 1, x: 70, y: 70 },
    { id: 'armed', label: 'ENS pressed', sub: 'lamp flashing', step: 2, x: 250, y: 70 },
    { id: 'first', label: 'First VCB open', sub: 'lamp steady', step: 4, x: 430, y: 70 },
    { id: 'insec', label: 'In section', sub: 'per-BU open', step: 5, x: 610, y: 70 },
    { id: 'past', label: 'Past section', sub: 'auto close', step: 7, x: 790, y: 70 },
    { id: 'allclosed', label: 'All VCB closed', sub: 'ENS lamp off, “Not all MC N” off', step: 8, x: 790, y: 210 },
    { id: 'nolamp', label: 'Lamp not flashing', sub: 'ENS not accepted', step: 2, x: 250, y: 330 },
    { id: 'manual', label: 'Manual: MC OFF', sub: 'pass section, VCB open', step: 5, x: 480, y: 330 },
    { id: 'stopped', label: 'Stopped after ENS', sub: 'before fully passing', step: 5, x: 610, y: 210 },
    { id: 'cancel', label: 'Cancel ENS', sub: 'MC OFF, wait, MC ON', step: 2, x: 430, y: 210 },
    { id: 'vcbopen', label: 'VCB still open', sub: 'ENS lamp out', step: 8, x: 790, y: 330 }
  ];
  const ENS_EDGES = [
    { from: 'idle', to: 'armed', ev: 'Press ENS for 2–3 s at the 250 m board', tags: [S('T18-CM')] },
    { from: 'armed', to: 'first', ev: 'First VCB in the train opens: lamp goes from flashing to steady', tags: [S('T18-CM')] },
    { from: 'first', to: 'insec', ev: 'Each BU opens its VCB in turn; lamp stays steady until all BUs have passed', tags: [S('T18-CM'), NF] },
    { from: 'insec', to: 'past', ev: 'Pantographs clear the section', tags: [S('T18-CM')] },
    { from: 'past', to: 'allclosed', ev: 'VCBs close automatically; “Not all MC N” lamp goes out when all are closed', tags: [S('T18-CM'), S('EMU-GEN')] },
    { from: 'allclosed', to: 'idle', ev: 'Back to normal running', tags: [S('T18-CM')], back: true },
    { from: 'armed', to: 'nolamp', ev: 'ENS lamp does not flash or glow after pressing', tags: [S('T18-CM'), S('EMU-GEN')] },
    { from: 'nolamp', to: 'manual', ev: 'Give MC OFF (VCB open) and pass the section', tags: [S('T18-CM'), S('EMU-GEN')] },
    { from: 'manual', to: 'allclosed', ev: 'Close VCBs manually after the close board (MC ON)', tags: [S('T18-CM'), S('EMU-GEN')] },
    { from: 'insec', to: 'stopped', ev: 'Train stops after ENS before fully passing', tags: [S('T18-CM'), S('EMU-GEN')] },
    { from: 'stopped', to: 'cancel', ev: 'MC OFF to cancel; details vary: verify against the rake manual', tags: [S('T18-CM'), S('EMU-GEN')] },
    { from: 'cancel', to: 'idle', ev: 'MC OFF, wait a few seconds, MC ON, verify on the DDU', tags: [S('T18-CM'), S('EMU-GEN')], back: true },
    { from: 'past', to: 'vcbopen', ev: 'A VCB stays open', tags: [S('EMU-GEN')] },
    { from: 'vcbopen', to: 'allclosed', ev: 'ENS lamp has gone out and the VCB is still open: give MC ON', tags: [S('EMU-GEN')] }
  ];

  /* ───────────── why (8.2) ───────────── */
  const WHY = [
    { head: 'Why phases differ', facts: [
      F('Adjacent traction substations normally feed the OHE from different phases to reduce unbalance on the grid. A neutral section separates zones fed from different phases.', S('RDSO-SCADA')),
      F('Worst-case voltage between adjacent zones is about √3 × 25 kV ≈ 43 kV.', G)] },
    { head: 'Why the section is dead', facts: [
      F('Its purpose is to make it impossible for a pantograph to bridge different phases of the 25 kV supply when passing from one substation zone to the next.', S('ACTM')),
      F('Located at sectioning and paralleling posts (SP), roughly midway between feeding posts (FP).', S('ACTM')),
      F('The 41 m minimum exists so the air gaps at the two ends are never bridged at the same time.', S('EEEGUIDE')),
      F('Bridging interrupters at the SP can energise beyond the SP if the neighbouring supply fails; normally open, closed only under special precautions.', S('ACTM'))] },
    { head: 'Why open the VCB first', facts: [
      F('Opening with about zero load means the pantograph leaves the live wire carrying no current, so no arc.', S('RAILFORUM')),
      F('A study of Chinese 25 kV EMUs found overvoltage peaks and low-frequency oscillation when a train separates from the supply entering a neutral zone, plus brief pantograph arcing. (Mechanism only, not Indian numbers.)', S('PREPRINT-CN')),
      F('If the VCB fails to open before the section, an arc forms.', S('RAILFORUM')),
      F('TCMS ramps tractive effort to about zero before opening.', G),
      F('Warning boards tell the driver to open the breaker before the section, coast through it, and switch on after it.', S('ACTM'))] },
    { head: 'Why 110 V stays on', facts: [
      F('The 110 V DC bus is battery-backed, so control and safety loads survive the dead zone.', S('DEPOT', '46–48')),
      F('Design rationale: only low-power safety and control loads sit on the battery bus, so the battery and its converter stay small.', G)] }
  ];

  /* ───────────── faults (8.3) ───────────── */
  const FAULTS = [
    { id: 'nolamp', head: 'ENS lamp not flashing', facts: [F('If the ENS lamp does not flash or glow after pressing, give MC OFF (VCB open) and pass the section; close VCBs manually after the close board.', S('T18-CM'), S('EMU-GEN'))], verify: true },
    { id: 'stopped', head: 'Stopped after ENS', facts: [
      F('MC OFF to cancel; close the VCBs of the rear motor coaches (MC ON) if they are on the live side; move a few metres; open the rear VCB; MC OFF to cancel ENS.', S('T18-CM'), S('EMU-GEN')),
      F('Stopped within 500 m after a wrong ENS operation: follow the same procedure.', S('T18-CM')),
      F('Details vary; always defer to the rake manual.', S('T18-CM'))], verify: true },
    { id: 'cancel', head: 'Cancel ENS', facts: [F('MC OFF, wait a few seconds, MC ON, verify on the DDU.', S('T18-CM'), S('EMU-GEN'))], verify: true },
    { id: 'vcbopen', head: 'VCB did not close after the section', facts: [F('If a VCB stays open and the ENS lamp has gone out, give MC ON.', S('EMU-GEN'))], verify: true },
    { id: 'novcb', head: 'VCB did not open', facts: [
      F('If the VCB fails to open before the section, an arc forms.', S('RAILFORUM')),
      F('Risk: overvoltage and arcing at the pantograph during separation (surge arrester, pantograph and OHE damage). Mechanism only.', S('PREPRINT-CN'), S('RAILFORUM'))] },
    { id: 'stranded', head: 'Stranded on a dead section', facts: [
      F('Overlap type: the section controller can send the isolator key by the first available train and close isolators to energise the section.', S('IRI-FAQ')),
      F('Short PTFE type: easy to recover by lowering the working pantograph and raising another.', S('IRI-FAQ')),
      NOTFOUND('Whether the pantograph-swap recovery applies to Train-18: Not found.')] },
    { id: 'battery', head: 'Battery draining while stranded', facts: [
      F('With the transformer dead the battery carries the 110 V bus, so it discharges until the supply returns.', G),
      NOTFOUND('Battery Ah rating and discharge time for gen-1 rakes: Not found.')] }
  ];

  /* ───────────── wayside (6.4) ───────────── */
  const WAYSIDE = [
    F('Neutral sections sit at sectioning and paralleling posts (SP), roughly midway between feeding posts (FP).', S('ACTM')),
    F('Warning boards: open the breaker before the section, coast through it, switch on after it.', S('ACTM')),
    F('Boards shown are those named in the sources: the 250 m board (ENS press point) and the breaker-open and breaker-close boards. The 500 m figure appears in the recovery text for a stop after a wrong ENS operation, not as a board.', S('T18-CM'), S('ACTM')),
    NOTFOUND('Exact board spacing for the DJ-open and DJ-close boards on Indian Railways: Not found in the supplied sources.')
  ];

  const NOT_FOUND_LIST = [
    'ENS timing logic (how TCMS decides each VCB open/close instant).',
    'Whether electric (chopper) braking is allowed inside the dead zone.',
    'Battery chemistry, Ah rating and discharge time for gen-1 rakes.',
    'Precise definition of BN versus BD buses.',
    'Whether the pantograph-swap recovery used on locomotives applies to Train-18.',
    'A primary ICF/RDSO operating manual for the ENS procedure.'
  ];

  /* illustrative timeline parameters: all editable, all [GENERAL] */
  const TIMELINE = { trainLength: 384, buSpacing: 96, coachLen: 24, deadLen: { overlap: 41, ptfe: 5.16 }, boardM: 250, openLead: 20, closeLag: 20, rampSec: 1.0, restartSec: 3.0, speedMin: 60, speedMax: 160, speedDef: 110 };
  /* 16 coaches, head first. BU1: DTC-MC-TC-MC; BU2 and BU3: NDTC-MC-TC-MC; BU4 mirrored (MC-TC-MC-DTC) so a DTC is at the tail end [GENERAL]. */
  const COACHES = [];
  const PATTERN = [['DTC', 'MC', 'TC', 'MC'], ['NDTC', 'MC', 'TC', 'MC'], ['NDTC', 'MC', 'TC', 'MC'], ['MC', 'TC', 'MC', 'DTC']];
  PATTERN.forEach((bu, b) => bu.forEach((type, k) => COACHES.push({ i: b * 4 + k, bu: b, type })));

  const NSD = { S, G, NF, F, SOURCES, NODES, NODE_BY_ID, NODE_STATES, STATES, FLOW, EDGES, MODES, OVERVIEW, MODE_NOTICE, LOADS_T18, LOADS_LHB, LHB_NOTE, PASSENGER, GENERATIONS, LATER_CHANGES, LATER_NF, STEPS, STEP_NOTICE, VERIFY_NOTICE, ENS_STATES, ENS_EDGES, WHY, FAULTS, WAYSIDE, NOT_FOUND_LIST, TIMELINE, COACHES, BRAKE_OVERRIDE };
  root.NSD = NSD;
  if (typeof module !== 'undefined' && module.exports) module.exports = NSD;
})(typeof window !== 'undefined' ? window : globalThis);
