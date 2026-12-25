/* Brake piping diagram data: Vande Bharat driving trailer car (DTC), as read from the Knorr-Bremse piping schematic TA54006/11A.
   Coordinates are in a 1600 x 1130 page that follows the layout of the original, so blocks sit where a reader would expect them.
   Each block is entered in the pixel space of the zoomed view it was read from (ox, oy, s) and converted here.
   Part names come from the Knorr-Bremse EP brake training manual where it names the tag, otherwise from the symbol and its place in the circuit. */
(function () {
  const parts = [], pipes = [], blocks = [], nodes = {}; let pid = 0, cur = null;
  /* read a block: ox, oy = top-left of the crop in page units, s = zoom of the crop. Points given in crop pixels. */
  const B = (id, ox, oy, s, o) => { cur = { id, ox, oy, s }; if (o && o.box) { const [x, y, w, h] = o.box; blocks.push({ id, n: o.n, x: ox + x / s, y: oy + y / s, w: w / s, h: h / s, tone: o.tone }); } };
  const X = x => cur.ox + x / cur.s, Y = y => cur.oy + y / cur.s;
  const part = (t, k, x, y, n, m, f, o) => { parts.push(Object.assign({ t, k, x: X(x), y: Y(y), n, m: m || 'CT', f: f || '', b: cur.id }, o || {})); return t; };
  const node = (t, x, y) => { parts.push({ t, k: 'node', x: X(x), y: Y(y), n: '', m: 'CT', f: '', b: cur.id }); return t; };
  const P = (m, s, pts, id) => { pipes.push({ id: id || ('p' + (++pid)), m, s, pts: pts.map(a => Array.isArray(a) ? [X(a[0]), Y(a[1])] : a) }); };

  /* ═════════ A06 / A07: air supply ═════════ */
  B('A06', 780, 20, 4.444, { n: 'Air supply', box: [38, 142, 934, 312] });
  part('A01', 'comp', 156, 320, 'Air supply unit: piston compressor', 'AS', 'Makes the compressed air for the whole train. A two-stage, three-cylinder oil-free piston compressor (type VV120-T) that delivers about 845 litres a minute at up to 10 bar, driven by the motor below it.', { look: 'The circle with the sloping lines at the left end of the supply line.', fault: 'Low delivery makes the main reservoir slow to charge; the governor and compressor-run hours show it.', lx: -18, ly: -22 });
  part('M', 'motor', 157, 408, 'Compressor motor', 'AS', 'Three-phase motor that turns the compressor. The compressor starts and stops on the pressure governor A14.', { l: 'M', lx: 13, ly: 4 });
  part('IN', 'inlet', 68, 320, 'Air intake', 'AS', 'Open end where the compressor draws in outside air through its own filter.', { l: '' });
  part('A02', 'hose', 332, 325, 'Flexible hose', 'AS', 'A short flexible hose between the compressor and the rigid pipe, so the compressor can sit on its spring mounts without cracking the pipe.', { fault: 'A perished hose leaks hot air near the compressor.', lx: -8, ly: -18 });
  node('nA1', 453, 320); node('nA2', 1245, 320);
  part('A03', 'safety', 453, 190, 'Safety valve, 12 bar', 'AS', 'Opens at 12 bar so a faulty governor can never over-pressurise the compressor side of the system.', { sub: '12 bar' });
  part('A04', 'dryer', 615, 328, 'Air dryer unit', 'AS', 'Dual-chamber adsorption dryer (type LTZ015.1). One tower dries the air while the other is regenerated, swapping about every four minutes, so water never reaches the brake valves.', { look: 'The box with the heater coil symbol at its left.', fault: 'A dryer that stops cycling lets moisture into the pipes: water at the drain valves, frozen valves in winter.' });
  part('A05', 'filter', 808, 320, 'Micromesh oil filter', 'AS', 'Fine filter (OEF1) that removes oil mist and dust after the dryer.', { look: 'The box with the arrow tip showing the flow direction.' });
  part('P46', 'port', 970, 320, '', 'AS', '', { l: '46', lx: -4, ly: -10 });
  part('A08', 'check', 1097, 322, 'Non-return valve', 'AS', 'Lets air go from the compressor to the reservoir but never back, so the reservoir stays charged when the compressor stops.', { lx: -10, ly: -17 });
  part('A09', 'safety', 1245, 190, 'Safety valve, 10.5 bar', 'MR', 'Protects the main reservoir. It lifts at 10.5 bar if the governor fails to stop the compressor.', { sub: '10.5 bar' });
  part('A07', 'res', 1378, 320, 'Main reservoir, 200 litres', 'MR', 'The train\'s main air store. Everything on the brake side (reservoirs, brake control units, air springs, horn) is fed from it at 8.5 to 10 bar.', { sub: '200 L', lx: 18, ly: -18 });
  part('A10', 'drain', 1342, 390, 'Automatic drain valve', 'MR', 'Opens briefly each time the compressor runs or stops and blows out water and oil collected in the reservoir.', { lx: 16, ly: 4 });
  part('A11', 'sil', 1283, 388, 'Silencer', 'MR', 'Muffles the blast of air when the drain valve opens.', { lx: -14, ly: -14 });
  part('A12', 'mv', 1340, 525, 'Magnet valve', 'CT', 'Electrically operated valve (marked .01 .02 .03, one per control circuit) that opens the drain valve A10 in step with the compressor.', { lx: 36, ly: -6 });
  node('nA3', 1340, 647); node('nA4', 1105, 647);
  part('A13', 'test', 1192, 647, 'Test fitting', 'CT', 'A small connector where a test gauge can be fitted to check the control pressure.', { lx: -4, ly: -12 });
  part('A14', 'psw', 1105, 560, 'Pressure governor, 10.0 to 7.5 bar', 'CT', 'Switches the compressor on when main reservoir pressure falls to 7.5 bar and off again at 10 bar.', { sub: '10 bar / 7.5 bar', lx: -46, ly: -20 });
  P('AS', '22x1.5', ['A01', 'A02', 'nA1', 'A04', 'A05', 'P46', 'A08', 'nA2', 'A07'], 'a_main');
  P('AS', '22x1.5', ['nA1', 'A03'], 'a_sv1'); P('MR', '22x1.5', ['nA2', 'A09'], 'a_sv2');
  P('AS', '', ['A01', 'M'], 'a_mot');
  P('MR', '', ['A07', 'A10'], 'a_dr'); P('MR', '10x1', ['A10', 'A12'], 'a_d2'); P('CT', '10x1', ['A12', 'nA3'], 'a_d3');
  P('CT', '10x1', ['nA3', 'A13', 'nA4'], 'a_d4'); P('CT', '10x1', ['nA4', 'A14'], 'a_d5');
  node('jMR', 1548, 647);
  P('CT', '10x1', ['nA3', 'jMR'], 'a_d6');
  part('D12', 'gauge', 1222, 718, 'Double pressure gauge: brake cylinder and main reservoir', 'CT', 'Shows brake cylinder and main reservoir pressure to the driver. The green tube takes BC pressure, the blue tube main reservoir pressure.', { l: 'D12', sub: 'BC / MR', lx: 14, ly: -6 });
  P('MR', '22x1.5', ['A07', [1548, 320], 'jMR', [1548, 790]], 'a_mr');

  /* ═════════ D00: driver's brake equipment and horns ═════════ */
  B('D00', 1140, 10, 3.81, { n: 'Driver\'s equipment', box: [540, 300, 458, 520] });
  part('D01', 'box', 628, 128, 'Driver\'s brake valve (brake handle)', 'BP', 'Driver\'s brake equipment with three connections marked HL, 0 and HB on the sheet, connected to the main reservoir and brake pipe lines of the cab.', { sub: 'HL  0  HB', lx: 42, ly: -18 });
  part('D07', 'test', 616, 377, 'Test fitting', 'MR', 'Connection for a test gauge on the driver\'s valve supply.', { lx: -34, ly: 4 });
  part('D06', 'prv', 655, 440, 'Pressure limiting valve, 5 bar', 'MR', 'Pressure limiting valve marked 5 bar in the main reservoir feed of the driver\'s equipment. 5 bar is also the brake pipe pressure on the sheet.', { sub: '5 bar', lx: 24, ly: -4 });
  part('D05', 'check', 655, 592, 'Non-return valve', 'MR', 'Lets air flow towards the driver\'s valve but not back.', { lx: -42, ly: -2, rot: 90 });
  part('D04', 'valve2', 655, 697, 'Valve (cab supply)', 'MR', 'Valve in the main reservoir feed of the driver\'s equipment (ports A1, A2, A3 are marked on the sheet). The drawing does not say more than that.', { lx: -42, ly: 4 });
  part('D08', 'valve2', 782, 697, 'Valve (horn supply)', 'MR', 'Valve in the main reservoir line that serves the two horn magnet valves P02/1 and P02/2.', { lx: 14, ly: 4 });
  part('P02/1', 'mv', 882, 477, 'Horn magnet valve (high tone)', 'MR', 'Magnet valve that feeds the 660 Hz horn P03.', { l: 'P02/1', sub: '.01', lx: 22, ly: -28 });
  part('P02/2', 'mv', 882, 578, 'Horn magnet valve (low tone)', 'MR', 'Magnet valve that feeds the 370 Hz horn P04.', { l: 'P02/2', sub: '.01', lx: 22, ly: -28 });
  part('P03', 'horn', 1085, 477, 'Horn, 660 Hz', 'MR', 'High-tone air horn.', { sub: '660 Hz', lx: -2, ly: -22 });
  part('P04', 'horn', 1085, 578, 'Horn, 370 Hz', 'MR', 'Low-tone air horn.', { sub: '370 Hz', lx: -2, ly: -22 });
  part('D02', 'cocksw', 438, 440, 'Cock with switch (brake pipe)', 'BP', 'Cock with a switch on the brake pipe line of the driver\'s equipment. The switch reports the cock position.', { sub: '.01', lx: 12, ly: -10, rot: 90 });
  part('D03', 'mv', 438, 590, 'Magnet valve (brake pipe vent)', 'CT', 'Electrically operated valve (.01 .02) in the line between the brake pipe and the driver\'s equipment.', { sub: '.01 .02', lx: -64, ly: -14, rot: 90 });
  part('D09', 'cocksw', 365, 780, 'Cock with switch (brake pipe)', 'BP', 'Cock with a switch on the brake pipe branch of the driver\'s equipment.', { lx: -8, ly: -22, rot: 90 });
  part('P43', 'port', 782, 820, '', 'MR', '', { l: '43', lx: 8, ly: 12 }); part('P44', 'port', 655, 300, '', 'MR', '', { l: '44', lx: 8, ly: -4 }); part('P45', 'port', 540, 528, '', 'CT', '', { l: '45', lx: -22, ly: -6 });
  part('P47', 'port', 997, 477, '', 'MR', '', { l: '47', lx: -4, ly: -8 }); part('P46d', 'port', 997, 578, '', 'MR', '', { l: '46', lx: -4, ly: -8 });
  node('dn1', 655, 757); node('dn2', 782, 757); node('dn3', 655, 528); node('dn4', 782, 478); node('dn5', 782, 580); node('dn6', 438, 528); node('dn7', 438, 815); node('dn8', 655, 377); node('dMR', 782, 897); node('dBP', 438, 972);
  P('MR', '18x1.5', ['D01', 'P44', 'dn8', 'D06', 'dn3', 'D05', 'D04', 'dn1', 'dn2', 'P43', 'dMR'], 'd_mr');
  P('MR', '', ['dn8', 'D07'], 'd_t');
  P('MR', '10x1', ['dn2', 'dn4', 'P02/1', 'P47', 'P03'], 'd_h1'); P('MR', '10x1', ['dn2', 'D08'], 'd_h0'); P('MR', '10x1', ['dn4', 'dn5', 'P02/2', 'P46d', 'P04'], 'd_h2');
  P('BP', '18x1.5', ['D01', [438, 128], 'D02', 'D03', 'D09', 'dn7', 'dBP'], 'd_bp');
  P('CT', '10x1', ['D03', 'dn6', 'P45', 'dn3'], 'd_c');

  /* ═════════ MR and BP trunk, end cocks, gauges ═════════ */
  B('TR', 0, 0, 1, {});
  node('tMR_L', 45, 245.5); node('tMR_R', 1530, 245.5); node('tBP_L', 45, 265.5); node('tBP_R', 1530, 265.5);
  part('B18/2', 'cpl', 45, 245.5, 'Coupling hose end, MR (left)', 'MR', 'Flexible hose with a coupling head at the end of the coach. It joins the main reservoir pipe to the next coach.', { l: 'B18/2', lx: -4, ly: -14 });
  part('B19/2', 'cpl', 45, 265.5, 'Coupling hose end, BP (left)', 'BP', 'Hose end of the brake pipe to the next coach.', { l: 'B19/2', lx: -4, ly: 24 });
  part('B16/2', 'cock', 75, 245.5, 'End cock, MR (left)', 'MR', 'Angle cock that shuts the main reservoir pipe at this end. It is closed when uncoupling.', { l: 'B16/2', lx: -10, ly: -16 });
  part('B17/2', 'cock', 75, 265.5, 'End cock, BP (left)', 'BP', 'Angle cock on the brake pipe. Closing it on a single coach without venting first would hold the brakes on.', { l: 'B17/2', lx: -10, ly: 24 });
  part('B16/1', 'cock', 1495, 245.5, 'End cock, MR (right)', 'MR', 'Angle cock on the main reservoir pipe at the other end.', { l: 'B16/1', lx: -22, ly: -16 });
  part('B17/1', 'cock', 1495, 265.5, 'End cock, BP (right)', 'BP', 'Angle cock on the brake pipe at the other end.', { l: 'B17/1', lx: -22, ly: 24 });
  part('B18/1', 'cpl', 1525, 245.5, 'Coupling hose end, MR (right)', 'MR', 'Hose end of the main reservoir pipe.', { l: 'B18/1', lx: -34, ly: -14 });
  part('B19/1', 'cpl', 1525, 265.5, 'Coupling hose end, BP (right)', 'BP', 'Hose end of the brake pipe.', { l: 'B19/1', lx: -34, ly: 24 });
  part('D11', 'gauge', 457, 183, 'Double pressure gauge: brake pipe and main reservoir', 'CT', 'The driver\'s gauge for main reservoir (MR) and brake pipe (BP) pressure. Both come off the trunk through small hoses.', { sub: 'MR / BP', lx: 14, ly: -6 });
  part('D13', 'gauge', 690, 182, 'Brake pipe gauge', 'BP', 'A single gauge on the brake pipe.', { sub: 'BP', lx: 14, ly: -6 });
  part('B50/1', 'res', 167, 193, 'Toilet air reservoir, 20 litres', 'MR', 'Small reservoir that keeps the toilet flush and door supply running even if main pressure falls. It is fed through a non-return valve B51.', { l: 'B50/1', sub: '20 L', lx: 22, ly: -6 });
  part('B51', 'check', 167, 232, 'Non-return valve', 'MR', 'Keeps toilet reservoir air from draining back into the trunk.', { lx: 14, ly: 4, rot: 90 });
  part('B48/1', 'valve2', 392, 212, 'Door supply valve (right side)', 'MR', 'Valve that feeds air to the main door on the right-hand side (DR1).', { l: 'B48/1', sub: '*', lx: -50, ly: 4 });
  part('B48/2', 'valve2', 422, 212, 'Door supply valve (left side)', 'MR', 'Valve that feeds air to the main door on the left-hand side (DL1).', { l: 'B48/2', sub: '*', lx: 10, ly: 4 });
  part('B48/3', 'valve2', 940, 212, 'Door supply valve (right side)', 'MR', 'Door supply valve, second pair, serving doors DR2 and DL2.', { l: 'B48/1', sub: '*', lx: -50, ly: 4 });
  part('B48/4', 'valve2', 970, 212, 'Door supply valve (left side)', 'MR', 'Door supply valve, second pair.', { l: 'B48/2', sub: '*', lx: 10, ly: 4 });
  part('A15', 'cock', 1128, 213, 'Ball cock', 'MR', 'Hand cock on the pressure governor feed.', { l: 'A15', sub: '.01', lx: 12, ly: -4, rot: 90 });
  part('A16', 'trans', 1175, 195, 'Pressure transducer (main reservoir)', 'MR', 'Measures main reservoir pressure and sends it to the train computer.', { l: 'A16', sub: '.01', lx: 16, ly: -6 });
  part('B20', 'trans', 1208, 215, 'Pressure transducer (brake pipe)', 'BP', 'Measures brake pipe pressure for the brake control unit and the driver\'s display.', { l: 'B20', sub: '.01', lx: 16, ly: -6 });
  P('MR', '22x1.5', ['B18/2', 'B16/2', 'tMR_L', [200, 245.5], [380, 245.5], 'dMR', 'tMR_R', 'B16/1', 'B18/1'], 't_mr');
  P('BP', '28x2.0', ['B19/2', 'B17/2', 'tBP_L', [500, 265.5], 'dBP', [1250, 265.5], 'B17/1', 'B19/1'], 't_bp');
  P('MR', '22x1.5', ['jMR', [1548, 245.5]], 't_a');
  P('MR', '10x1', [[457, 245.5], 'D11'], 't_d11'); P('BP', '10x1', [[480, 265.5], 'D11'], 't_d11b'); P('BP', '10x1', [[690, 265.5], 'D13'], 't_d13');
  P('MR', '10x1', [[167, 245.5], 'B51', 'B50/1'], 't_toilet'); P('MR', '10x1', [[392, 245.5], 'B48/1'], 't_b48a'); P('MR', '10x1', [[422, 245.5], 'B48/2'], 't_b48b');
  P('MR', '10x1', [[940, 245.5], 'B48/3'], 't_b48c'); P('MR', '10x1', [[970, 245.5], 'B48/4'], 't_b48d');
  P('MR', '10x1', [[1175, 245.5], 'A16'], 't_a16'); P('BP', '10x1', [[1208, 265.5], 'B20'], 't_b20');
  P('MR', '22x1.5', [[1128, 100], 'A15', [1128, 245.5]], 't_a07'); P('MR', '', ['A10', 'A11'], 'a_sil'); P('AS', '', ['IN', 'A01'], 'a_in');


  /* ═════════ B01: parking brake panel and air suspension feed ═════════ */
  B('B01', 860, 300, 5.0, { n: 'Parking brake panel', box: [168, 112, 1017, 915] });
  part('B04.1', 'cocksw', 318, 190, 'Cock with switch (supply to the panel)', 'MR', 'Hand cock with a monitoring switch on the main reservoir feed to the parking brake panel. Closing it isolates the panel; the switch reports it to the train computer.', { l: 'B04', sub: '.01', lx: 22, ly: -2, rot: 90 });
  part('B14', 'check', 318, 325, 'Non-return valve', 'CT', 'Lets supply air into the panel and stops it flowing back, so a fall in main reservoir pressure cannot drain the control lines.', { lx: 16, ly: -8, rot: 90 });
  node('bn1', 318, 410); node('bn2', 318, 577);
  part('B09', 'mv', 500, 410, 'Impulse magnet valve (parking brake)', 'CT', 'Four-port, two-position valve with a magnet at each end (.01 .01). A short electric pulse from the driver switches it to release or apply the parking brake, and it stays where it was put without power.', { l: 'B09', sub: '.01 .01', lx: -12, ly: -48, look: 'The square with crossed arrows between two coils.' });
  part('B01v', 'check', 793, 577, 'Non-return valve', 'CT', 'One-way valve between the supply line and port 3.', { l: 'B01', lx: -10, ly: -20 });
  part('B12/2', 'shuttle', 335, 678, 'Double check valve', 'CT', 'Passes whichever of its two inputs (ports 14 and 13) has air and blocks the other, then feeds B12/1.', { l: 'B12/2', lx: -22, ly: -26 });
  part('B12/1', 'shuttle', 533, 743, 'Double check valve', 'CT', 'Selects between the impulse valve output and the B12/2 output so the parking brake line can be charged from either source.', { l: 'B12/1', lx: -22, ly: -26 });
  part('B05', 'cocksw', 533, 860, 'Cock with switch (parking brake release)', 'PB', 'Manual cock in the parking brake release line with a switch (.01). It lets the line be vented or isolated by hand and tells the train computer its position.', { l: 'B05', sub: '.01', lx: 20, ly: -4, rot: 90 });
  node('bn3', 533, 960);
  part('B11', 'test', 733, 960, 'Test fitting', 'PB', 'Connection for a gauge on the parking brake release line.', { l: 'B11', lx: -8, ly: -18 });
  part('B10', 'psw', 835, 890, 'Pressure switch, 4.5 to 3.5 bar', 'PB', 'Watches the parking brake release pressure. It reports "released" when pressure rises past 4.5 bar and "applied" when it falls below 3.5 bar.', { l: 'B10', sub: '4.5 / 3.5 bar', lx: 14, ly: -22 });
  part('L01', 'cock', 1034, 190, 'Isolating cock (air suspension feed)', 'CT', 'Cock that isolates the air suspension feed taken from the main reservoir.', { lx: 14, ly: -8, rot: 90 });
  part('L02', 'check', 1034, 325, 'Non-return valve', 'CT', 'Stops air spring air flowing back into the main reservoir.', { lx: 14, ly: -8, rot: 90 });
  part('L03', 'prv', 1034, 480, 'Pressure protection valve, 7.5 bar', 'CT', 'Opens only above 7.5 bar, so the brake always has air before the air springs take any. This keeps the brake supply safe if the main reservoir falls.', { sub: '7.5 bar', lx: 28, ly: -4, rot: 90 });
  node('bn4', 1034, 577); node('bn5', 1034, 693); node('bn6', 1034, 927);
  part('L05', 'test', 1083, 693, 'Test fitting', 'CT', 'Test connection on the air suspension feed.', { lx: 10, ly: 4 });
  part('P1', 'port', 318, 112, '', 'MR', '', { l: '1', lx: 8, ly: -8 }); part('P2', 'port', 1034, 112, '', 'CT', '', { l: '2', lx: 8, ly: -8 }); part('P33', 'port', 950, 112, '', 'BC', '', { l: '33', lx: 8, ly: -8 });
  part('P15', 'port', 168, 410, '', 'CT', '', { l: '15', lx: -22, ly: -8 }); part('P3', 'port', 1185, 577, '', 'CT', '', { l: '3', lx: -16, ly: -8 }); part('P4', 'port', 1185, 927, '', 'CT', '', { l: '4', lx: -16, ly: -8 });
  part('P14', 'port', 235, 1027, '', 'CT', '', { l: '14', lx: 6, ly: -8 }); part('P13', 'port', 435, 1027, '', 'CT', '', { l: '13', lx: 6, ly: -8 }); part('P12', 'port', 533, 1027, '', 'PB', '', { l: '12', lx: 6, ly: -8 });
  part('P34', 'port', 950, 1027, '', 'BC', '', { l: '34', lx: 6, ly: -8 }); part('P11', 'port', 1034, 1027, '', 'CT', '', { l: '11', lx: 6, ly: -8 });
  P('MR', '18x1.5', ['P1', 'B04.1', 'B14', 'bn1', 'bn2'], 'b_sup');
  P('CT', '', ['bn1', 'P15'], 'b_15'); P('CT', '', ['bn1', 'B09'], 'b_9p');
  P('CT', '', ['B09', [635, 410], [635, 743], 'B12/1'], 'b_9a');
  P('CT', '', ['bn2', 'B01v', 'P3'], 'b_01');
  P('CT', '', ['P14', [235, 678], 'B12/2'], 'b_14'); P('CT', '', ['P13', [435, 678], 'B12/2'], 'b_13');
  P('CT', '', ['B12/2', [335, 743], 'B12/1'], 'b_122');
  P('PB', '', ['B12/1', 'B05', 'bn3', 'P12'], 'b_pb'); P('PB', '', ['bn3', 'B11', [835, 960], 'B10'], 'b_pb2');
  P('CT', '18x1.5', ['P2', 'L01', 'L02', 'L03', 'bn4', 'bn5', 'bn6', 'P11'], 'b_ls'); P('CT', '', ['bn4', 'P3'], 'b_ls3'); P('CT', '', ['bn5', 'L05'], 'b_l5'); P('CT', '', ['bn6', 'P4'], 'b_ls4');
  P('BC', '10x1', ['P33', 'P34'], 'b_bc33');

  /* ═════════ B07 / B36: traction cut-out and reservoirs ═════════ */
  B('B36', 1000, 290, 4.0, { n: 'Reservoirs', box: [840, 555, 320, 425] });
  blocks.push({ id: 'B07', n: 'Traction cut-out', x: 1000 + 835 / 4, y: 290 + 128 / 4, w: 545 / 4, h: 280 / 4 });
  part('B08/2', 'test', 914, 195, 'Test fitting (main reservoir)', 'MR', 'Test connection on the main reservoir line that feeds the traction cut-out switch B07.', { l: 'B08/2', lx: 14, ly: -10 });
  part('B07s', 'psw', 1030, 300, 'Pressure switch, 7.5 to 6.5 bar (main reservoir)', 'MR', 'Contacts open when main reservoir pressure falls below 6.5 bar and close again at 7.5 bar. They are part of the traction cut-out: with too little air, traction power is not allowed.', { l: 'B07', sub: '.01 .02  7.5 / 6.5 bar', lx: 14, ly: -26 });
  part('B08/1', 'test', 1167, 195, 'Test fitting (brake pipe)', 'BP', 'Test connection on the brake pipe line that feeds the cut-out switch B24.', { l: 'B08/1', lx: 14, ly: -10 });
  part('B24', 'psw', 1281, 300, 'Pressure switch, 4.5 to 3.5 bar (brake pipe)', 'BP', 'Contacts open when brake pipe pressure falls below 3.5 bar and close again at 4.5 bar. A brake pipe that is vented stops traction.', { l: 'B24', sub: '.01 .02  4.5 / 3.5 bar', lx: 14, ly: -26 });
  part('P9', 'port', 914, 35, '', 'MR', '', { l: '9', lx: -12, ly: 4 }); part('P10', 'port', 1167, 35, '', 'BP', '', { l: '10', lx: -16, ly: 4 });
  P('MR', '10x1', ['P9', 'B08/2', [914, 355], [1028, 355], 'B07s'], 'c_mr'); P('BP', '10x1', ['P10', 'B08/1', [1167, 355], [1281, 355], 'B24'], 'c_bp');
  part('B05r', 'res', 1028, 620, 'Reservoir, 75 litres (brake supply)', 'MR', 'Local main reservoir for this car\'s brake equipment (marked B05 .01 .A). It keeps the brake supply steady and is topped up from the main reservoir pipe.', { l: 'B05', sub: '75 L  .01 .A', lx: -14, ly: -22 });
  part('L04', 'res', 1028, 780, 'Reservoir, 75 litres (air suspension)', 'CT', 'Auxiliary reservoir (L04 .01 .A) for the air suspension circuit.', { sub: '75 L  .01 .A', lx: -14, ly: -22 });
  part('B3_3', 'port', 707, 620, '', 'MR', '', { l: '3', lx: -16, ly: -8 }); part('B3_6', 'port', 840, 620, '', 'MR', '', { l: '6', lx: 6, ly: -8 });
  part('B3_4', 'port', 707, 780, '', 'CT', '', { l: '4', lx: -16, ly: -8 }); part('B3_7', 'port', 840, 780, '', 'CT', '', { l: '7', lx: 6, ly: -8 });
  part('B3_5', 'port', 707, 915, '', 'MR', '', { l: '5', lx: -16, ly: -8 }); part('B3_8', 'port', 840, 915, '', 'MR', '', { l: '8', lx: 6, ly: -8 });
  P('MR', '18x1.5', ['B3_3', 'B3_6', 'B05r', [1135, 620], [1135, 915], 'B3_8', 'B3_5'], 'c_res'); P('CT', '18x1.5', ['B3_4', 'B3_7', 'L04'], 'c_aux');

  /* ═════════ B03 and B04: brake control units (C-pressure control) ═════════ */
  const bcu = (id, ox) => {
    B(id, ox, 380, 6.4, { n: 'C-pressure control', box: [85, 185, 1305, 1130] });
    const T = n => id + '.' + n, ptag = n => id + n;
    part(T('A1'), 'mv', 385, 418, 'Charging magnet valve (digital control loop)', 'BC', 'First of the two small magnet valves that make up the digital control loop. When the electronics want more brake, A1 opens and lets control air into the pilot line.', { l: 'A1', lx: 24, ly: -14 });
    part(T('A2'), 'mv', 577, 418, 'Venting magnet valve (digital control loop)', 'BC', 'Second magnet valve of the digital control loop. When the electronics want less brake, A2 opens and lets pilot air out.', { l: 'A2', lx: 24, ly: -14 });
    part(T('E'), 'mv', 491, 570, 'Emergency brake magnet valve', 'BC', 'Held energised in normal running. In an emergency the emergency loop drops out, E de-energises and passes full control air to the pilot line, bypassing the electronics.', { l: 'E', lx: 36, ly: 4, look: 'The valve below the digital control loop with a coil on its right.' });
    part(T('V'), 'test', 1153, 418, 'Test point V', 'BP', 'Test connection on the distributor valve (STV) pilot line.', { l: 'V', lx: -20, ly: -8 });
    part(T('L'), 'trans', 1303, 418, 'Pressure transducer L (distributor pressure)', 'BP', 'Reads the pressure coming from the distributor valve, for the brake electronics.', { l: 'L', lx: 16, ly: -10 });
    part(T('J1'), 'trans', 727, 525, 'Pressure transducer J1 (control pressure)', 'BC', 'First of two redundant sensors on the pilot (control) pressure Cv. The electronics compare J1 and J2.', { l: 'J1', lx: 16, ly: -14 });
    part(T('J2'), 'trans', 854, 525, 'Pressure transducer J2 (control pressure)', 'BC', 'Second sensor on the control pressure Cv.', { l: 'J2', lx: 16, ly: -14 });
    part(T('N'), 'test', 854, 720, 'Test point N', 'BC', 'Test connection on the control pressure line.', { l: 'N', lx: 10, ly: 4 });
    part(T('G'), 'shuttle', 1153, 655, 'Double check valve (electric or distributor pilot)', 'BC', 'Takes the higher of the electronically made pilot pressure and the pressure from the pneumatic distributor valve (STV). This is how the train still brakes if the electronics fail or when towed.', { l: 'G', lx: -12, ly: -22 });
    part(T('F'), 'prv', 1153, 760, 'Load-dependent pressure limiting valve', 'BC', 'Limits the pilot pressure to a maximum that depends on the load, so an empty car is not braked as hard as a full one. The load signal arrives at T from the air springs.', { l: 'F', lx: -34, ly: 4, rot: 90 });
    part(T('O'), 'test', 1153, 890, 'Test point O', 'BC', 'Test connection after the pressure limiting valve.', { l: 'O', lx: 10, ly: 4 });
    part(T('K'), 'trans', 1153, 1060, 'Pressure transducer K (load pressure)', 'CT', 'Reads the load signal T taken from the air springs.', { l: 'K', lx: -30, ly: -14 });
    part(T('S'), 'test', 1282, 1168, 'Test point S', 'CT', 'Test connection on the load line.', { l: 'S', lx: -22, ly: 4 });
    part(T('D'), 'relay', 705, 950, 'Relay valve KR-6AA', 'BC', 'The power stage. The small pilot pressure Cv tells the relay how much main reservoir air (R) to pass on as brake cylinder pressure (C). The big valve does the flow so the small valves can be quick and delicate.', { l: 'D', sub: 'KR-6AA', lx: 20, ly: -14 });
    part(T('M'), 'test', 193, 1080, 'Test point M', 'MR', 'Test connection on the main reservoir supply.', { l: 'M', lx: -22, ly: 4 });
    part(T('H'), 'trans', 385, 1085, 'Pressure transducer H (supply pressure)', 'MR', 'Reads main reservoir pressure arriving at the unit.', { l: 'H', lx: 16, ly: -14 });
    part(T('U'), 'trans', 555, 1102, 'Pressure transducer U (brake cylinder pressure)', 'BC', 'Reads the pressure the relay valve actually sends to the cylinders. The electronics compare it with what was requested.', { l: 'U', lx: -30, ly: -14 });
    part(T('R'), 'test', 768, 1188, 'Test point R', 'BC', 'Test connection on the brake cylinder output.', { l: 'R', lx: 10, ly: 4 });
    part(ptag('.R'), 'port', 193, 185, '', 'MR', '', { l: 'R', lx: 8, ly: -4 }); part(ptag('.R1'), 'port', 257, 185, '', 'BC', '', { l: 'R1', lx: 8, ly: -4 });
    part(ptag('.STV'), 'port', 1217, 185, '', 'BP', '', { l: 'STV', lx: 8, ly: -4 }); part(ptag('.C1'), 'port', 705, 1315, '', 'BC', '', { l: 'C1', lx: 8, ly: -4 }); part(ptag('.T'), 'port', 1282, 1315, '', 'CT', '', { l: 'T', lx: 8, ly: -4 });
    node(id + 'a', 257, 418); node(id + 'b', 491, 418); node(id + 'c', 491, 655); node(id + 'd', 727, 655); node(id + 'e', 854, 655); node(id + 'f', 1217, 418); node(id + 'g', 193, 952); node(id + 'h', 193, 1017); node(id + 'i', 705, 1102); node(id + 'j', 705, 1188); node(id + 'k', 1153, 825); node(id + 'l', 1282, 1058); node(id + 'm', 1282, 740); node(id + 'q', 257, 590);
    P('MR', '18x1.5', [ptag('.R'), id + 'g', id + 'h', T('M')], id + '_r'); P('MR', '', [id + 'g', T('D')], id + '_r2'); P('MR', '', [id + 'h', [385, 1017], T('H')], id + '_h');
    P('BC', '', [ptag('.R1'), id + 'a', T('A1'), id + 'b', T('A2')], id + '_a'); P('BC', '', [id + 'a', id + 'q', [440, 590], T('E')], id + '_e1'); P('BC', '', [id + 'b', T('E'), id + 'c'], id + '_e2');
    P('BC', '', [id + 'c', id + 'd', id + 'e', T('G')], id + '_cv'); P('BC', '', [id + 'd', T('J1')], id + '_j1'); P('BC', '', [id + 'e', T('J2')], id + '_j2'); P('BC', '', [id + 'e', T('N')], id + '_n');
    P('BP', '', [ptag('.STV'), id + 'f', [1217, 655], T('G')], id + '_stv'); P('BP', '', [id + 'f', T('V')], id + '_v'); P('BP', '', [id + 'f', T('L')], id + '_l');
    P('BC', '', [T('G'), T('F'), id + 'k'], id + '_f'); P('BC', '', [id + 'k', T('O')], id + '_o'); P('BC', '', [id + 'k', [745, 825], [745, 848], T('D')], id + '_cvr');
    P('CT', '', [ptag('.T'), id + 'l', id + 'm', T('F')], id + '_t'); P('CT', '', [id + 'l', T('K')], id + '_k'); P('CT', '', [id + 'l', T('S')], id + '_s');
    P('BC', '', [T('D'), id + 'i', id + 'j', ptag('.C1')], id + '_c'); P('BC', '', [id + 'i', T('U')], id + '_u'); P('BC', '', [id + 'j', T('R')], id + '_rr');
  };
  bcu('B04', 110); bcu('B03', 350);

  /* ═════════ B02: distributor valve panel and air suspension shuttle valves ═════════ */
  B('B02', 600, 300, 5.714, { n: 'Distributor valve panel', box: [172, 240, 1163, 1260] });
  part('B41', 'stv', 382, 755, 'Distributor valve (STV)', 'BP', 'The pneumatic backup brake. If the brake pipe pressure falls, as in an emergency, a towing move or a failure of the electronic brake, it releases pilot pressure to the brake control units so the cylinders still fill. At 5.0 bar in the brake pipe the brake is off and at 3.8 bar it is full.', { l: 'B41', lx: 20, ly: -20, look: 'The plain box marked STV with ports A (left), P (top) and B (right).' });
  part('B28', 'prv', 648, 603, 'Pressure reducing valve, 4.1 bar', 'MR', 'Reduces main reservoir air to 4.1 bar as the supply for the distributor valve.', { l: 'B28', sub: '4.1 bar', lx: -14, ly: -26, rot: 90 });
  part('B04/2', 'cocksw', 648, 375, 'Cock with switch (supply to brake control unit 2)', 'MR', 'Isolating cock with a switch in the main reservoir supply to one brake control unit.', { l: 'B04/2', sub: '.01', lx: 16, ly: -34 });
  part('B04/1', 'cocksw', 885, 488, 'Cock with switch (supply to brake control unit 1)', 'MR', 'Isolating cock with a switch in the main reservoir supply to the other brake control unit.', { l: 'B04/1', sub: '.01', lx: 16, ly: -34 });
  part('L17/2', 'shuttle', 420, 1042, 'Double check valve (air suspension)', 'CT', 'Passes the higher of the two air spring pressures so the brake load signal follows the heavier side.', { l: 'L17/2', lx: -22, ly: -28 });
  part('L19/2', 'valve2', 648, 1042, 'Pneumatic valve (air suspension)', 'CT', 'Pilot-operated valve opened by the pressure at its A4 port, passing the load signal on towards B18.', { l: 'L19/2', lx: -12, ly: -50 });
  part('L17/1', 'shuttle', 658, 1250, 'Double check valve (air suspension)', 'CT', 'Passes the higher of the two air spring pressures of the other bogie.', { l: 'L17/1', lx: -22, ly: -28 });
  part('L19/1', 'valve2', 888, 1250, 'Pneumatic valve (air suspension)', 'CT', 'Pilot-operated valve for the other bogie\'s load signal.', { l: 'L19/1', lx: -12, ly: -50 });
  part('B18', 'prv', 1140, 1042, 'Pressure limiting valve, 6.0 bar', 'CT', 'Limits the load signal passed to the brake control units to 6.0 bar.', { l: 'B18', sub: '6.0 bar', lx: -14, ly: -26, rot: 90 });
  node('s1', 1048, 603); node('s2', 1048, 488); node('s3', 983, 1042); node('s4', 305, 1042); node('s5', 543, 1250); node('s6', 1410, 375); node('s7', 1410, 603);
  [[22, 172, 737, 'BC'], [25, 515, 240, 'BP'], [24, 172, 375, 'MR'], [23, 172, 488, 'MR'], [26, 1335, 375, 'MR'], [17, 1335, 603, 'MR'], [16, 1335, 1042, 'CT'], [19, 305, 1498, 'CT'], [20, 420, 1498, 'CT'], [18, 543, 1498, 'CT'] ].forEach(a => part('B2_' + a[0], 'port', a[1], a[2], '', a[3], '', { l: String(a[0]), lx: a[1] < 300 ? -20 : 8, ly: a[2] > 1400 ? -8 : -8 }));
  part('B2_T1', 'port', 658, 1498, '', 'CT', '', { l: '21', lx: 8, ly: -8 });
  P('BC', '', ['B2_22', 'B41'], 'e_a'); P('BP', '18x1.5', ['B2_25', [515, 737], 'B41'], 'e_b');
  P('MR', '', ['B41', [400, 603], 'B28', 's1'], 'e_p'); P('MR', '', ['B2_24', 'B04/2', 'B2_26'], 'e_24'); P('MR', '', ['B2_23', 'B04/1', 's2', 's1'], 'e_23'); P('MR', '', ['s1', 'B2_17'], 'e_17');
  P('MR', '', ['B2_26', 's6', 's7', [1410, 1250]], 'e_trunk');
  P('CT', '', ['s4', 'L17/2', 'L19/2', 's3', 'B18', 'B2_16'], 'e_l2'); P('CT', '', ['s4', 'B2_19'], 'e_19'); P('CT', '', ['L17/2', 'B2_20'], 'e_20');
  P('CT', '', ['s5', 'L17/1', 'L19/1', [983, 1250], 's3'], 'e_l1'); P('CT', '', ['s5', 'B2_18'], 'e_18'); P('CT', '', ['L17/1', 'B2_T1'], 'e_21');




  /* ═════════ B31 and B33: air suspension (one for each bogie) ═════════ */
  const susp = (id, ox, oy, s, box2, K, label) => {
    B(id, ox, oy, s, { n: 'Air suspension', box: box2[0] });
    blocks.push({ id: id, n: '', x: ox + box2[1][0] / s, y: oy + box2[1][1] / s, w: box2[1][2] / s, h: box2[1][3] / s });
    const T = n => id + '.' + n, side = label;
    part(T('L06'), 'cocksw', ...K.L06, 'Valve with switch (air suspension)', 'CT', 'Three-port valve with switch contacts in the air suspension supply. Its two connections are marked ASCO IN and ASCO OUT on the drawing.', { l: 'L06', sub: '.01', lx: -26, ly: -22 });
    part(T('L13'), 'psw', ...K.L13, 'Pressure switch, 1.8 to 1.5 bar (air springs)', 'CT', 'Watches the pressure at port ASPS IN, the air spring side. It has two switch contacts (.01 and .02) and changes state at 1.8 and 1.5 bar.', { l: 'L13', sub: '.01 .02  1.8 / 1.5 bar', lx: 14, ly: -26 });
    part(T('B05'), 'psw', ...K.B05, 'Pressure switch, 0.6 to 0.4 bar (brake cylinder)', 'BC', 'Watches the brake cylinder pressure at port BCPS IN. Two contacts (.01 and .02) change state at 0.6 and 0.4 bar, which tells the train computer whether the brake is applied or released on this bogie.', { l: 'B05', sub: '.01 .02  0.6 / 0.4 bar', lx: 14, ly: -26 });
    part(T('B06/1'), 'test', ...K.B061, 'Test fitting (air spring pressure switch)', 'CT', 'Test connection on the line to pressure switch L13.', { l: 'B06/1', lx: -34, ly: 4 });
    part(T('B06/2'), 'test', ...K.B062, 'Test fitting (brake cylinder pressure switch)', 'BC', 'Test connection on the line to pressure switch B05.', { l: 'B06/2', lx: -34, ly: 4 });
    part(T('B01'), 'cocksw', ...K.B01, 'Valve with exhaust port E and switch (brake cylinder line)', 'BC', 'Two-port valve with an exhaust port E and switch contacts (.01) in the brake cylinder supply to this block. It feeds the line that leads on to the brake cylinder pressure switch.', { l: 'B01', sub: '.01', lx: 14, ly: -24 });
    part(T('L15'), 'valve2', ...K.L15, 'Valve L15 (ports M, T1, T2)', 'CT', 'Valve between the two air spring circuits of this bogie. Its ports are marked M, T1 and T2.', { l: 'L15', lx: 16, ly: -22 });
    part(T('L08a'), 'test', ...K.L08a, 'Test fitting (upper air spring circuit)', 'CT', 'Test connection on the air spring circuit.', { l: 'L08', lx: 10, ly: -12 });
    part(T('L08b'), 'test', ...K.L08b, 'Test fitting (lower air spring circuit)', 'CT', 'Test connection on the air spring circuit.', { l: 'L08', lx: 10, ly: 8 });
    part(T('L12a'), 'trans', ...K.L12a, 'Pressure transducer (air spring)', 'CT', 'Measures air spring pressure for the train computer, which uses it as the load signal. Marked with an asterisk: not supplied by Knorr-Bremse.', { l: 'L12*', sub: '.01*', lx: -34, ly: 18 });
    part(T('L12b'), 'trans', ...K.L12b, 'Pressure transducer (air spring)', 'CT', 'Measures air spring pressure for the train computer, which uses it as the load signal. Marked with an asterisk: not supplied by Knorr-Bremse.', { l: 'L12*', sub: '.01*', lx: -34, ly: -24 });
    part(T('L09a'), 'spring', ...K.L09a, 'Air spring', 'CT', 'The air spring (bellows) that carries the car body on this side of the bogie. Marked with an asterisk, not supplied by Knorr-Bremse.', { l: 'L09*', sub: '.1A', lx: 14, ly: -8 });
    part(T('L09b'), 'spring', ...K.L09b, 'Air spring', 'CT', 'The air spring (bellows) on the other side of the bogie.', { l: 'L09*', sub: '.1A', lx: 14, ly: -8 });
    part(T('L07a'), 'lv', ...K.L07a, 'Levelling valve', 'CT', 'Height-control valve. Its ports are marked V (supply), L (to the air spring) and O (exhaust). It adds or releases air to keep the car body at the same height whatever the load.', { l: 'L07/1', sub: '.01', lx: -40, ly: -18 });
    part(T('L07b'), 'lv', ...K.L07b, 'Levelling valve', 'CT', 'Height-control valve for the other air spring (ports V, L, O).', { l: 'L07/1', sub: '.01', lx: -40, ly: -18 });
    part(T('L10a'), 'res', ...K.L10a, 'Auxiliary reservoir, 50 litres', 'CT', 'Extra air volume (50 L, .01) connected to the air spring so it rides softly.', { l: 'L10', sub: '50 L  .01', lx: -18, ly: -22 });
    part(T('L10b'), 'res', ...K.L10b, 'Auxiliary reservoir, 50 litres', 'CT', 'Extra air volume (50 L, .01) for the other air spring.', { l: 'L10', sub: '50 L  .01', lx: -18, ly: 20 });
    part(T('L11'), 'prv', ...K.L11, 'Differential pressure valve, 1.5 bar', 'CT', 'Connects the two auxiliary reservoirs and opens in either direction when the pressure difference reaches 1.5 bar, so one air spring cannot be left much fuller than the other.', { l: 'L11/1', sub: '1.5 bar', lx: -50, ly: -34, rot: 90 });
    P('BC', '', [T('L13'), T('B06/1')], id + '_l13'); P('CT', '', [T('L07b'), T('L09b'), id + '.p' + K.p61], id + '_l09b');
    K.ports.forEach(a => part(id + '.p' + a[0], 'port', a[1], a[2], '', a[3], '', { l: String(a[0]), lx: a[4] || 8, ly: a[5] === undefined ? -8 : a[5] }));
  };
  susp('B31', 55, 689, 5.5, [[55, 160, 1510, 920], [480, 1078, 1085, 922]], {
    p61: 61,    L06: [350, 565], L13: [625, 425], B05: [865, 425], B061: [625, 547], B062: [865, 547], B01: [1345, 415], L15: [625, 985], L08a: [810, 950], L08b: [810, 1905],
    L12a: [810, 1190], L12b: [810, 1670], L09a: [1050, 1150], L09b: [1050, 1700], L07a: [1050, 1315], L07b: [1050, 1535], L10a: [1325, 1005], L10b: [1325, 1850], L11: [1435, 1415],
    ports: [[55, 1473, 160, 'BC', 8, -8], [60, 1565, 527, 'BC', -24, -8], [56, 1565, 637, 'BC', -24, -8], [57, 1565, 747, 'CT', -24, -8], [58, 1565, 857, 'CT', -24, -8], [59, 258, 1078, 'CT', -22, -4], [38, 515, 1078, 'CT', -22, -4], [37, 1050, 1078, 'CT', 8, -6], [39, 515, 1758, 'CT', -22, -4], [61, 1050, 1758, 'CT', 8, 14]]
  });
  susp('B33', 1020, 700, 5.0, [[42, 93, 1301, 834], [42, 927, 985, 833]], {
    p61: 39,    L06: [1140, 460], L13: [890, 335], B05: [675, 335], B061: [890, 445], B062: [675, 445], B01: [245, 327], L15: [890, 845], L08a: [725, 810], L08b: [725, 1675],
    L12a: [725, 1025], L12b: [725, 1460], L09a: [508, 993], L09b: [508, 1490], L07a: [508, 1143], L07b: [508, 1293], L10a: [258, 860], L10b: [258, 1625], L11: [160, 1225],
    ports: [[50, 150, 93, 'BC', 8, -8], [48, 42, 327, 'BC', -22, -8], [53, 42, 427, 'BC', -22, -8], [49, 42, 527, 'BC', -22, -8], [51, 42, 627, 'CT', -22, -8], [52, 42, 727, 'CT', -22, -8], [42, 508, 927, 'CT', 8, -8], [36, 993, 927, 'CT', 8, -8], [54, 1225, 927, 'CT', 8, -8], [39, 508, 1543, 'CT', 8, 14], [37, 993, 1543, 'CT', 8, -8]]
  });

  /* ═════════ bogie brake circuits ═════════ */
  const bogie = (id, ox, s, bx, K) => {
    B(id, ox, 790, s, { n: K.name, box: bx });
    const T = n => n;
    K.ax.forEach(a => {
      part('G01/' + a.n, 'dump', ...a.g, 'Wheel slide protection dump valve, axle ' + a.n, 'BC', 'Anti-skid valve (type GV12-3) with two magnets for axle ' + a.n + '. Normally open, so brake pressure passes straight through. If the electronics see the wheel slowing faster than the train, it closes and vents the cylinders so the wheel can spin up again. The drawing asks for it to be mounted as close to the bogie as possible. Ports are marked D and C.', { l: 'G01/' + a.n, sub: '.01/' + a.n, lx: a.gl || -50, ly: -24, fault: 'A sticking dump valve gives a wheel that will not release, or a wheel that slides.' });
      part('B42/' + a.n, 'trans', ...a.b, 'Pressure transducer, axle ' + a.n, 'BC', 'Measures the brake cylinder pressure of axle ' + a.n + ' behind the dump valve, so the electronics can check the valve did what it was told.', { l: 'B42/' + a.n, sub: '.01/' + a.n, lx: a.bl || -22, ly: -18 });
      part('Q' + a.n, 'orifice', ...a.o, '2 mm orifice, axle ' + a.n, 'BC', 'A 2 mm restriction in the transducer sensing line. The drawing marks it with an asterisk.', { l: '2 mm*', lx: -12, ly: -12 });
      part('B09/' + a.n, 'hose', ...a.h, 'Bogie hose, brake, axle ' + a.n, 'BC', 'Flexible hose (18x1.5 above, 12x1.5 below) between the car body and the bogie, carrying brake cylinder air for axle ' + a.n + '. It lets the bogie swivel and move under the car.', { l: 'B09/' + a.n, lx: a.hl || -12, ly: 4, rot: 90, fault: 'A cracked or chafed hose leaks, and the brake on that axle falls away.' });
      part('G03/' + a.n, 'box', ...a.s3, 'Speed sensor, axle ' + a.n, 'CT', 'Sensor (type FS01B) reading the pole wheel on axle ' + a.n + '. The wheel slide protection compares the axle speeds to find a wheel that is slipping.', { l: 'G03/' + a.n, sub: '.01 .A .B', lx: 18, ly: -12 });
      part('G04/' + a.n, 'speed', ...a.s4, 'Pole wheel, axle ' + a.n, 'CT', 'Toothed ring on the axle that the speed sensor counts.', { l: 'G04/' + a.n, lx: 16, ly: 6 });
    });
    K.cal.forEach(c => {
      part(c.t, c.sp ? 'cylp' : 'cyl', ...c.p, c.sp ? 'Brake caliper with spring-applied parking brake' : 'Brake caliper (service brake)', c.sp ? 'PB' : 'BC', c.sp ? 'Caliper unit with a spring actuator, so it also holds the train when parked. Service air comes through the C04 hose, and parking release air through the C05 hose. On the drawing the spring symbol is on ' + c.t + '.' : 'Caliper unit that presses the pads on the disc when brake cylinder pressure arrives through its C04 hose.', { l: c.t, sub: '.01', lx: c.lx || -14, ly: -26, rot: c.rot || 0 });
      part(c.d, 'disc', ...c.q, 'Brake disc ' + c.d, 'CT', 'Axle-mounted brake disc that the pads of caliper ' + c.t + ' squeeze.', { l: c.d, sub: '.01 .01', lx: c.dl || -50, ly: 4 });
    });
    K.link.forEach(l => P(l[0].charAt(2) === '5' ? 'PB' : 'BC', '', [l[0], l[1]], 'l_' + l[0]));
    K.hose.forEach(h => part(h[0], 'hose', h[1], h[2], h[3], h[4], h[5], { l: h[0], lx: -16, ly: 18 }));
    part(K.pk, 'hose', ...K.pkp, 'Bogie hose, parking brake release', 'PB', 'Flexible hose (10x1) between the car body and the bogie carrying the parking brake release air to the spring calipers of this bogie.', { l: K.pk, lx: 6, ly: 4, rot: 90 });
  };
  const svc = 'Flexible hose between the pipe and the caliper, carrying service brake air.', prk = 'Flexible hose carrying parking brake release air to the spring chamber of the caliper.';
  bogie('BG1', 690, 5.0, [8, 610, 1555, 865], {
    link: [['C04/1', 'C03/1'], ['C05/1', 'C03/1'], ['C04/2', 'C02/1'], ['C04/4', 'C02/2'], ['C04/3', 'C03/2'], ['C05/2', 'C03/2']], name: 'Bogie 1', pk: 'B08/1', pkp: [810, 612],
    ax: [{ n: 1, g: [943, 270], gl: 18, b: [1193, 378], bl: 8, o: [1075, 460], h: [943, 610], hl: 8, s3: [1370, 1335], s4: [1375, 1405] },
         { n: 2, g: [743, 270], gl: -64, b: [493, 378], o: [610, 460], h: [743, 610], hl: -64, s3: [240, 1335], s4: [245, 1405] }],
    cal: [{ t: 'C03/1', sp: 1, p: [1210, 860], rot: 180, lx: -50, d: 'C06/1', q: [1360, 860], dl: 10 }, { t: 'C02/1', p: [1225, 1120], rot: 180, lx: -50, d: 'C06/2', q: [1360, 1120], dl: 10 },
          { t: 'C02/2', p: [350, 860], lx: -34, d: 'C06/4', q: [230, 860] }, { t: 'C03/2', sp: 1, p: [350, 1120], lx: -34, d: 'C06/3', q: [230, 1120] }],
    hose: [['C04/1', 1110, 827, 'Caliper hose, service (axle 1)', 'BC', svc], ['C05/1', 1110, 877, 'Caliper hose, parking release (axle 1)', 'PB', prk], ['C04/2', 1110, 1160, 'Caliper hose, service (axle 1)', 'BC', svc],
           ['C04/4', 485, 893, 'Caliper hose, service (axle 2)', 'BC', svc], ['C04/3', 485, 1093, 'Caliper hose, service (axle 2)', 'BC', svc], ['C05/2', 485, 1143, 'Caliper hose, parking release (axle 2)', 'PB', prk]]
  });
  bogie('BG2', 360, 4.848, [24, 592, 1481, 840], {
    link: [['C04/5', 'C03/3'], ['C05/3', 'C03/3'], ['C04/6', 'C02/3'], ['C04/8', 'C02/4'], ['C04/7', 'C03/4'], ['C05/4', 'C03/4']], name: 'Bogie 2', pk: 'B08/3', pkp: [800, 592],
    ax: [{ n: 3, g: [932, 270], gl: 18, b: [1172, 365], bl: 8, o: [1060, 445], h: [932, 592], hl: 8, s3: [1350, 1300], s4: [1350, 1345] },
         { n: 4, g: [737, 270], gl: -64, b: [493, 365], o: [605, 445], h: [737, 592], hl: -64, s3: [250, 1300], s4: [260, 1345] }],
    cal: [{ t: 'C03/3', sp: 1, p: [1230, 830], rot: 180, lx: -50, d: 'C06/5', q: [1335, 830], dl: 10 }, { t: 'C02/3', p: [1230, 1090], rot: 180, lx: -50, d: 'C06/6', q: [1335, 1090], dl: 10 },
          { t: 'C02/4', p: [350, 830], lx: -34, d: 'C06/8', q: [240, 830] }, { t: 'C03/4', sp: 1, p: [350, 1090], lx: -34, d: 'C06/7', q: [240, 1090] }],
    hose: [['C04/5', 1092, 802, 'Caliper hose, service (axle 3)', 'BC', svc], ['C05/3', 1092, 850, 'Caliper hose, parking release (axle 3)', 'PB', prk], ['C04/6', 1092, 1127, 'Caliper hose, service (axle 3)', 'BC', svc],
           ['C04/8', 485, 866, 'Caliper hose, service (axle 4)', 'BC', svc], ['C04/7', 485, 1060, 'Caliper hose, service (axle 4)', 'BC', svc], ['C05/4', 485, 1108, 'Caliper hose, parking release (axle 4)', 'PB', prk]]
  });

  /* ═════════ top-left: electrical units that command the brake (no air lines) ═════════ */
  B('EL', 0, 0, 1, { n: 'Electrical units (no air lines)', box: [330, 36, 285, 78] });
  part('D10', 'box', 350, 72, 'Master controller', 'CT', 'The driver\'s brake and traction controller. It sends the brake demand to the brake electronics. The drawing marks it "Not KB supply", meaning it is not supplied by Knorr-Bremse.', { l: 'D10*', sub: '.01 .02', lx: -4, ly: -22 });
  part('N01', 'btn', 412, 78, 'Emergency brake push button', 'CT', 'Push button that drops out the emergency loop, so valve E in each brake control unit de-energises. Marked "Not KB supply".', { l: 'N01', lx: -10, ly: -22 });
  part('N00', 'btn', 470, 78, 'Passenger emergency brake', 'CT', 'The passenger alarm device on the emergency loop. Marked "Not KB supply".', { l: 'N00*', lx: -10, ly: -22 });
  part('B26.1', 'box', 568, 54, 'Brake electronics rack (ESRA EVO-I)', 'CT', 'Electronic brake control rack (type ESRA EVO-I, .01 and .02). It drives the magnet valves A1, A2 and E, the dump valves and reads the pressure transducers.', { l: 'B26.1', sub: '.01 .02', lx: -48, ly: 20 });
  part('B26.2', 'box', 568, 95, 'Brake electronics rack (ESRA EVO-I)', 'CT', 'Second electronic brake control rack of the same type (.01 and .02).', { l: 'B26.2', sub: '.01 .02', lx: -48, ly: 20 });

  /* ═════════ lines between the blocks (read from the drawing's vector paths) ═════════ */
  const LINES = /*LINES-BEGIN*/[["CT",[396.5,1012,423.5,1012]],["CT",[622,1012,648.5,1012]],["CT",[723.5,1012,750.5,1012]],["CT",[948.5,1012,975.5,1012]],["CT",[396.5,965.5,423.5,965.5]],["CT",[622,965.5,648.5,965.5]],["CT",[723.5,965.5,750.5,965.5]],["CT",[948.5,965.5,975,965.5]],["PB",[525,965.5,578.5,965.5]],["PB",[525,965.5,525,918.5]],["PB",[525,965.5,525,1019,466.5,1019]],["PB",[851.5,965.5,905,965.5]],["PB",[851.5,965.5,852,918.5]],["PB",[851.5,965.5,852,1019]],["PB",[793.5,1019,851.5,1019]],["BC",[467,1008.5,511.5,1008.5,511.5,968.5]],["BC",[793.5,1008.5,838.5,1008.5,838.5,968.5]],["BC",[466.5,968.5,511.5,968.5]],["BC",[511.5,968.5,511.5,918.5]],["BC",[793.5,968.5,838.5,968.5]],["BC",[838.5,968.5,838.5,918.5]],["BC",[552,955.5,578.5,955.5]],["BC",[552,955.5,552,918.5]],["BC",[552,955.5,552,1022,578.5,1022]],["BC",[878.5,955.5,905,955.5]],["BC",[878.5,955.5,878.5,918.5]],["BC",[878.5,955.5,878.5,1022,905,1022]],["BC",[511.5,882,461.5,882,461.5,872]],["BC",[511.5,882,511.5,805.5]],["BC",[511.5,882,511.5,905.5]],["BC",[552,882,602,882,602,872]],["BC",[552,882,552,805.5,511.5,805.5]],["BC",[552,882,552,905.5]],["BC",[838.5,882,788.5,882,788.5,872]],["BC",[838.5,882,838.5,805.5,878.5,805.5]],["BC",[838.5,882,838.5,905.5]],["BC",[878.5,882,928.5,882,928.5,872]],["BC",[878.5,882,878.5,805.5]],["BC",[878.5,882,878.5,905.5]],["MR",[1209.5,445.5,1110,445.5,1110,415.5]],["CT",[1097.5,485.5,1209.5,485.5]],["MR",[1209.5,519,846.5,519,846.5,405.5]],["CT",[225,948.5,101.5,948.5,101.5,792,135,792,135,819]],["CT",[225,948.5,225,928.5,240,928.5]],["CT",[225,948.5,225,968.5,240,968.5]],["CT",[1141.5,948.5,1265,948.5,1265,792,1232,792,1232,819]],["CT",[1141.5,948.5,1141.5,928.5,1126.5,928.5]],["CT",[1141.5,948.5,1141.5,968.5,1126.5,968.5]],["CT",[175,872,201.5,872]],["CT",[201.5,872,245,872]],["CT",[201.5,872,201.5,898.5]],["CT",[245,872,282,872]],["CT",[245,872,245,892]],["CT",[1085,872,1121.5,872]],["CT",[1121.5,872,1165,872]],["CT",[1121.5,872,1121.5,892]],["CT",[1165,872,1191.5,872]],["CT",[1165,872,1165,898.5]],["CT",[201.5,1025.5,148.5,1025.5,148.5,872]],["CT",[201.5,1025.5,245,1025.5]],["CT",[201.5,1025.5,201.5,998.5]],["CT",[245,1025.5,282,1025.5]],["CT",[245,1025.5,245,1005.5]],["CT",[1085,1025.5,1121.5,1025.5]],["CT",[1121.5,1025.5,1165,1025.5]],["CT",[1121.5,1025.5,1121.5,1005.5]],["CT",[1165,1025.5,1218.5,1025.5,1218.5,872]],["CT",[1165,1025.5,1165,998.5]],["CT",[168.5,845.5,378.5,845.5,378.5,658.5,653.5,658.5,653.5,563]],["CT",[168.5,845.5,168.5,792]],["CT",[168.5,845.5,168.5,865.5]],["CT",[1198.5,845.5,922,845.5,922,658.5,695,658.5,695,563]],["CT",[1198.5,845.5,1198.5,792]],["CT",[1198.5,845.5,1198.5,865.5]],["CT",[135,825.5,365,825.5,365,645.5,935,645.5]],["CT",[1232,825.5,935,825.5,935,645.5]],["BC",[278.5,805.5,212,805.5,212,792]],["BC",[278.5,805.5,511.5,805.5]],["BC",[278.5,805.5,278.5,785.5]],["BC",[878.5,805.5,1088.5,805.5]],["BC",[1088.5,805.5,1155,805.5,1155,792]],["BC",[1088.5,805.5,1088.5,785.5]],["BC",[1050,765.5,460,765.5,460,618.5]],["BC",[1050,765.5,1088.5,765.5,1088.5,785.5]],["BC",[1050,765.5,1050,506]],["BC",[278.5,785.5,352,785.5,352,632,907,632,907,618.5]],["BC",[278.5,785.5,278.5,765.5,322,765.5,322,632,220,632,220,586]],["BC",[1088.5,785.5,947,785.5,947,618.5]],["BC",[540,395.5,300,395.5,300,408.5]],["BC",[540,395.5,617,395.5,617,429,629.5,429]],["BC",[540,395.5,540,408.5]],["MR",[629.5,385.5,390,385.5,390,408.5]],["MR",[1097.5,415.5,1110,415.5]],["MR",[1110,415.5,1110,232,1060,232,1060,212]],["MR",[629.5,365.5,150,365.5,150,408.5]],["MR",[834,365.5,846.5,365.5]],["MR",[846.5,365.5,846.5,330.5,380,330.5]],["MR",[846.5,365.5,846.5,405.5]],["CT",[310,598.5,673.5,598.5,673.5,563]],["CT",[550,592,715,592,715,563]],["MR",[834,405.5,846.5,405.5]],["CT",[834,482,880,482,880,382]],["CT",[935,645.5,1066.5,645.5,1066.5,618.5]],["PB",[851.5,795.5,525,795.5,525,905.5]],["PB",[851.5,795.5,967,795.5,967,506]],["PB",[851.5,795.5,851.5,905.5]],["MR",[380,330.5,140,330.5,140,408.5]],["MR",[380,330.5,380,408.5]],["CT",[430.5,952,430.5,972]],["CT",[430.5,1005.5,430.5,1025.5]],["CT",[430,952,430,972]],["CT",[430,1005.5,430,1025.5]],["CT",[615,952,615,972]],["CT",[615,1005.5,615,1025.5]],["CT",[614.5,952,614.5,972]],["CT",[614.5,1005.5,614.5,1025.5]],["CT",[757,952,757,972]],["CT",[757,1005.5,757,1025.5]],["CT",[756.5,952,756.5,972]],["CT",[756.5,1005.5,756.5,1025.5]],["CT",[942,952,942,972]],["CT",[942,1005.5,942,1025.5]],["CT",[941.5,952,941.5,972]],["CT",[941.5,1005.5,941.5,1025.5]],["BC",[1050,186.5,1050,199]],["BC",[1050,212,1050,298.5]],["BC",[1050,298.5,1050,322]],["CT",[1050,298.5,1050,322]],["MR",[1060,186.5,1060,199]],["CT",[923.5,245.5,923.5,322]],["CT",[1066.5,245.5,1066.5,322]],["BP",[690,298.5,690,341.5]],["CT",[315,872,315,935.5]],["CT",[315,955.5,315,1025.5]],["BC",[212,772,212,785.5]],["BC",[168.5,755.5,168.5,764]],["MR",[1228.5,245.5,1228.5,321.5]],["BP",[1292,265.5,1292,321.5]],["CT",[907,506,907,618.5]],["CT",[947,506,947,618.5]],["BC",[1066.5,506,1066.5,618.5]],["CT",[460,586,460,618.5]],["BC",[1155,772,1155,785.5]],["CT",[1051.5,872,1051.5,935.5]],["CT",[1051.5,955.5,1051.5,1025.5]]]/*LINES-END*/;
  function addLines(parts, pipes, LINES) {
    const ports = parts.filter(p => p.k === 'port' || p.k === 'node'), others = parts.filter(p => p.k !== 'port' && p.k !== 'node'), inl = parts.filter(p => p.k !== 'node');
    const vkey = (x, y) => x + ',' + y, vtag = {}; let jn = 0;
    const snap = (x, y) => {
      let best = null, bd = 1e9;
      ports.forEach(p => { const d = Math.hypot(p.x - x, p.y - y); if (d < 6 && d < bd) { bd = d; best = p.t; } });
      if (best) return best;
      others.forEach(p => { const d = Math.hypot(p.x - x, p.y - y); if (d < ({ gauge: 34, res: 22, prv: 16, lv: 16, spring: 16, cyl: 16, cylp: 16, psw: 12 }[p.k] || 11) && d < bd) { bd = d; best = p.t; } });
      return best;
    };
    const tagFor = (x, y) => {
      const k = vkey(x, y); if (vtag[k]) return vtag[k];
      let t = snap(x, y);
      if (!t) { t = 'j' + (++jn); parts.push({ t, k: 'node', x, y, n: '', m: 'CT', f: '', b: 'PG' }); }
      return vtag[k] = t;
    };
    LINES.forEach((L, i) => {
      const f = L[1], pts = [];
      for (let j = 0; j < f.length; j += 2) pts.push([f[j], f[j + 1]]);
      const a = tagFor(pts[0][0], pts[0][1]), b = tagFor(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      /* a part that sits on the line (valve, orifice, hose) splits it, so the air path runs through the part */
      const seq = [a]; const hits = [];
      for (let j = 0; j < pts.length - 1; j++) {
        const [x1, y1] = pts[j], [x2, y2] = pts[j + 1], lo = x1 === x2 ? Math.min(y1, y2) : Math.min(x1, x2), hi = x1 === x2 ? Math.max(y1, y2) : Math.max(x1, x2);
        inl.forEach(p => { if (p.t === a || p.t === b) return; const c = x1 === x2 ? p.y : p.x, off = x1 === x2 ? Math.abs(p.x - x1) : Math.abs(p.y - y1);
          if (off <= 3.5 && c > lo + 1 && c < hi - 1) hits.push({ j, t: p.t, c, fw: (x1 === x2 ? y2 > y1 : x2 > x1) }); });
      }
      const out = []; let cur = [a];
      for (let j = 0; j < pts.length - 1; j++) {
        if (j > 0) cur.push(pts[j]);
        hits.filter(h => h.j === j).sort((p, q) => (p.fw ? p.c - q.c : q.c - p.c)).forEach(h => { cur.push(h.t); out.push(cur); cur = [h.t]; });
      }
      cur.push(b); out.push(cur);
      out.forEach((pp, k) => pipes.push({ id: 'x' + i + (k ? '_' + k : ''), m: L[0], s: '', pts: pp }));
    });
    /* risers that end on the two end-to-end pipes are spliced into them so the air path is continuous */
    const xyOf = {}; parts.forEach(p => xyOf[p.t] = [p.x, p.y]);
    const xy = q => Array.isArray(q) ? q : xyOf[q];
    const splice = (pid, tag, x, y) => { const p = pipes.find(q => q.id === pid); if (!p) return;
      for (let i = 0; i < p.pts.length - 1; i++) { const a = xy(p.pts[i]), b = xy(p.pts[i + 1]); if (!a || !b) continue;
        if (Math.abs(a[1] - y) < 2 && Math.abs(b[1] - y) < 2 && x > Math.min(a[0], b[0]) + .5 && x < Math.max(a[0], b[0]) - .5) { p.pts.splice(i + 1, 0, tag); return; } } };
    const seen = {};
    /* older stubs that start on a trunk by coordinates: give them a real junction on the trunk */
    pipes.filter(q => !/^x\d+/.test(q.id) && q.id.indexOf('t_') === 0).forEach(q => [0, q.pts.length - 1].forEach(ix => { const pt = q.pts[ix];
      if (!Array.isArray(pt) || (Math.abs(pt[1] - 245.5) > .8 && Math.abs(pt[1] - 265.5) > .8)) return;
      const tag = 'tj' + pt[0] + '_' + pt[1]; if (!xyOf[tag]) { parts.push({ t: tag, k: 'node', x: pt[0], y: pt[1], n: '', m: 'CT', f: '', b: 'TR' }); xyOf[tag] = [pt[0], pt[1]]; }
      q.pts[ix] = tag; splice(Math.abs(pt[1] - 245.5) < .8 ? 't_mr' : 't_bp', tag, pt[0], pt[1]); }));
    pipes.filter(q => /^x\d+(_\d+)?$/.test(q.id)).forEach(q => [q.pts[0], q.pts[q.pts.length - 1]].forEach(tg => { if (typeof tg !== 'string' || seen[tg] || !xyOf[tg]) return; const [x, y] = xyOf[tg];
      if (Math.abs(y - 245.5) < .8) { seen[tg] = 1; splice('t_mr', tg, x, y); } else if (Math.abs(y - 265.5) < .8) { seen[tg] = 1; splice('t_bp', tg, x, y); } }));
  }
  window.BRAKE_ADDLINES = addLines;
  addLines(parts, pipes, LINES);

  const lessons = [
    { id: 'charge', n: 'Charging the main reservoir', d: 'From the compressor to the trainline', steps: [
      { t: 'The compressor unit <b>A01</b> makes the air. Its motor <b>M</b> is switched by the pressure governor <b>A14</b>, which keeps main reservoir pressure between 7.5 and 10 bar.', parts: ['A01', 'M', 'A14'], pipes: ['a_main', 'a_mot'], flow: ['a_main'], focus: ['A01', 'A14'] },
      { t: 'The hot, wet air passes the hose <b>A02</b>, then the air dryer <b>A04</b> and the oil filter <b>A05</b>. The safety valve <b>A03</b> protects this stretch at 12 bar.', parts: ['A02', 'A04', 'A05', 'A03'], pipes: ['a_main', 'a_sv1'], flow: ['a_main'], focus: ['A02', 'A05'], note: 'Dry air matters: water in the pipes freezes in winter and wears valves.' },
      { t: 'Clean air collects in the air reservoir <b>A07</b>. Its own safety valve <b>A09</b> opens at 10.5 bar, and the drain valve <b>A10</b> lets out collected water.', parts: ['A08', 'A07', 'A09', 'A10'], pipes: ['a_main', 'a_sv2', 'a_dr'], flow: ['a_main'], focus: ['A08', 'A07', 'A09'] },
      { t: 'From <b>A07</b> the main reservoir pipe runs the length of the car and out to the coupling hoses at both ends.', parts: ['A07', 'B16/1', 'B16/2', 'B18/1', 'B18/2'], pipes: ['a_mr', 't_a', 't_mr'], flow: ['a_mr', 't_a', 't_mr'], focus: ['A07', 'B16/1', 'B16/2'] }
    ] },
    { id: 'service', n: 'Service brake: from command to cylinder', d: 'Through one brake control unit', steps: [
      { t: 'Main reservoir air reaches the unit at port <b>R</b>. Port <b>R1</b> brings the supply for the control valves.', parts: ['B04.R', 'B04.R1'], pipes: ['B04_r', 'B04_a'], flow: ['B04_r', 'B04_a'], focus: ['B04.R', 'B04.R1', 'B04.A1'] },
      { t: 'The two magnet valves <b>A1</b> and <b>A2</b> are the digital control loop. A1 lets air into the pilot line when the electronics want more brake, A2 lets it out when they want less.', parts: ['B04.A1', 'B04.A2'], pipes: ['B04_a'], flow: ['B04_a'], focus: ['B04.A1', 'B04.A2', 'B04.E'] },
      { t: 'The emergency valve <b>E</b> sits in the same line. It is held open for normal running and drops out in an emergency.', parts: ['B04.E'], pipes: ['B04_e1', 'B04_e2'], flow: ['B04_e1', 'B04_e2'], focus: ['B04.E', 'B04.A2'] },
      { t: 'Two transducers, <b>J1</b> and <b>J2</b>, read the pilot pressure. The electronics compare them, so one failed sensor is noticed.', parts: ['B04.J1', 'B04.J2', 'B04.N'], pipes: ['B04_cv', 'B04_j1', 'B04_j2', 'B04_n'], focus: ['B04.J1', 'B04.J2'] },
      { t: 'The double check valve <b>G</b> takes the higher of the electronic pilot pressure and the pressure from the distributor valve through port <b>STV</b>. The load valve <b>F</b> then limits it according to the load signal at <b>T</b>.', parts: ['B04.G', 'B04.F', 'B04.STV', 'B04.K'], pipes: ['B04_cv', 'B04_stv', 'B04_f', 'B04_t'], flow: ['B04_cv', 'B04_f'], focus: ['B04.G', 'B04.F', 'B04.K'] },
      { t: 'The relay valve <b>D</b> (KR-6AA) is the power stage. The small pilot pressure sets how much main reservoir air it passes on as brake cylinder pressure at port <b>C1</b>.', parts: ['B04.D', 'B04.U', 'B04.R', 'B04.C1'], pipes: ['B04_cvr', 'B04_r2', 'B04_c', 'B04_u'], flow: ['B04_r2', 'B04_c'], focus: ['B04.D', 'B04.U', 'B04.R'], note: 'Transducer U reads what the relay valve actually delivered, so the electronics can correct any difference.' }
    ] },
    { id: 'backup', n: 'Backup: the distributor valve', d: 'The pneumatic brake that needs no electronics', steps: [
      { t: 'The brake pipe runs through the whole train. In normal running it sits at a steady pressure.', parts: ['B2_25', 'B41'], pipes: ['e_b'], flow: ['e_b'], focus: ['B2_25', 'B41'] },
      { t: 'The distributor valve <b>B41</b> watches that pressure. When it falls, as in an emergency application or a break in the pipe, the valve sends a pilot pressure out of port <b>22</b>.', parts: ['B41', 'B2_22'], pipes: ['e_a'], flow: ['e_a'], focus: ['B41', 'B2_22'] },
      { t: 'The pilot pressure arrives at port <b>STV</b> on each brake control unit, passes through the double check valve <b>G</b> and drives the relay valve. The brake works with no electronics at all.', parts: ['B04.STV', 'B04.G', 'B04.D'], pipes: ['B04_stv', 'B04_f', 'B04_cvr'], focus: ['B04.STV', 'B04.G', 'B04.D'] }
    ] },
    { id: 'parking', n: 'Parking brake release', d: 'The red line', steps: [
      { t: 'Main reservoir air comes in at port <b>1</b>, through the cock <b>B04</b> and the non-return valve <b>B14</b>.', parts: ['P1', 'B04.1', 'B14'], pipes: ['b_sup'], flow: ['b_sup'], focus: ['P1', 'B14'] },
      { t: 'The impulse valve <b>B09</b> has a magnet at each end. A short pulse sets it, and it stays set without power. One position releases the parking brake, the other applies it.', parts: ['B09'], pipes: ['b_9p', 'b_9a'], flow: ['b_9p', 'b_9a'], focus: ['B09', 'B12/1'] },
      { t: 'The double check valve <b>B12/1</b> selects the source, then the red line runs through the cock <b>B05</b> to port <b>12</b> and on to the parking brake cylinders.', parts: ['B12/1', 'B12/2', 'B05', 'P12'], pipes: ['b_122', 'b_pb'], flow: ['b_122', 'b_pb'], focus: ['B12/1', 'B05', 'P12'] },
      { t: 'The pressure switch <b>B10</b> reports the state: released above 4.5 bar, applied below 3.5 bar. <b>B11</b> is a test fitting for a gauge.', parts: ['B10', 'B11'], pipes: ['b_pb2'], focus: ['B10', 'B11'], note: 'The spring brake applies when the red line is vented, so loss of air applies the parking brake.' }
    ] }
  ];
  window.BRAKE_DTC = { title: 'Driving trailer car (DTC)', w: 1600, h: 1110, parts, pipes, blocks, nodes, lessons, intro: 'The pneumatic brake circuit of a Vande Bharat driving trailer car, drawn from the Knorr-Bremse piping schematic. Blue is main reservoir air, orange the brake pipe, green brake cylinder pressure, red the parking brake release line.', cover: 'Every block of the sheet is drawn: air supply, driver\'s equipment, the two end-to-end pipes, parking brake panel, reservoirs, traction cut-out, both brake control units, distributor valve panel, air suspension, both bogie circuits and the lines between them. The electrical units at the top left have no air lines.' };
})();
