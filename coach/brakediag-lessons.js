/* Lessons for the brake piping diagram, from the very beginning to fault finding.
   Each step has a plain explanation (t), a second layer for technicians (note) and often something to do (try).
   Switching pressures and sizes are those printed on the Knorr-Bremse sheets. Parts and lines that a coach type does not have are left out. */
(function () {
  const AXLES = [1, 2, 3, 4];
  const each = (fn, list) => (list || AXLES).map(fn);

  function build(D) {
    const hasP = t => D.parts.some(p => p.t === t), pipeSet = new Set(D.pipes.map(p => p.id));
    const comp = hasP('A01'), cab = hasP('D01');
    const S = (t, parts, pipes, extra) => {
      parts = (parts || []).filter(hasP); pipes = (pipes || []).filter(i => pipeSet.has(i));
      const o = Object.assign({ t, parts, pipes }, extra || {});
      if (o.flow) o.flow = (o.flow === true ? pipes : o.flow).filter(i => pipeSet.has(i));
      if (o.focus) o.focus = o.focus.filter(hasP);
      return o;
    };
    /* every line that touches any of these parts */
    const lines = (...tags) => D.pipes.filter(p => p.pts.some(x => tags.includes(x))).map(p => p.id);
    const G = 'Start here', B = 'Basics', I = 'How the brakes work', A = 'Advanced';
    const L = [];
    const add = (lv, id, n, d, steps) => L.push({ lv, id, n, d, steps: steps.filter(Boolean) });

    add(G, 'air', 'Why air can stop a train', 'No railway words needed', [
      S('Blow up a balloon and let it go. It zooms away, because the air squeezed inside is pushing to get out. <b>Squeezed air can push things.</b> A train uses that push to stop itself.', [], [], { note: 'The push is called pressure and is measured in bar. 1 bar is roughly the pressure of the air around us. This sheet works with air up to about 10 bar above that.' }),
      S('Think of a bicycle brake: two rubber blocks squeeze the wheel rim and the bicycle slows. A train does the same thing, but the blocks are called <b>pads</b> and they squeeze a steel <b>disc</b> fixed to the wheel.', ['C02/1', 'C06/1', 'C06/2'], lines('C02/1'), { note: 'This coach has four axles and two discs on each axle, C06/1 to C06/8, one on each wheel.', focus: ['C02/1', 'C06/1', 'C06/2'] }),
      S('Who squeezes the pads? <b>Air does.</b> Air is pushed into a small cylinder, the cylinder pushes a piston, and the piston pushes the pad. More air pressure means a harder squeeze.', ['C02/1', 'C04/1'], lines('C04/1'), { flow: true, focus: ['C02/1', 'C04/1'], note: 'The disc, pads and cylinder together with their lever are called a caliper.' }),
      S('So the whole brake system has just four jobs: <b>make</b> squeezed air, <b>store</b> it, <b>control</b> how much reaches the wheels, and <b>squeeze</b> the discs. Everything on this big drawing does one of these four jobs.', [comp ? 'A01' : 'B16/1', 'B05r', 'B04.D', 'C02/1'], [], { note: 'Make: air supply, block A. Store: reservoirs. Control: brake control units, block B. Squeeze: bogie equipment, block C.' })
    ]);

    add(G, 'read', 'How to read this drawing', 'Colours, boxes, letters and numbers', [
      S('This is a <b>map of pipes</b>. It shows what is joined to what, not where things sit in the coach. A line is a pipe. A little symbol on a line is a part that does something to the air.', [], [], { note: 'This is the Knorr-Bremse sheet TA54006 itself, line for line.' }),
      S('<b>Blue</b> pipes are the store of strong air, the main reservoir air. Follow the long blue line near the top: it runs right through the coach and on to the next one.', ['B16/1', 'B16/2'], ['t_mr'], { flow: true, focus: ['B16/1', 'B16/2'], note: 'Short name MR. Between about 8.5 and 10 bar.' }),
      S('<b>Orange</b> is the <b>brake pipe</b>. It is a safety messenger that also runs through the whole train. While it is full, all is well. If it empties, every coach brakes.', ['B17/1', 'B17/2'], ['t_bp'], { flow: true, focus: ['B17/1', 'B17/2'], note: 'Short name BP. Normal pressure 5 bar, printed on the line.' }),
      S('<b>Green</b> is air that is actually <b>doing the braking</b>, going to the cylinders. <b>Red</b> is the air that holds the <b>parking brake</b> off. <b>Black</b> lines are small signal and support pipes.', ['B04.C1', 'B05'], ['B04_c', 'b_pb'], { focus: ['B04.C1', 'B05'], note: 'Short names: BC for brake cylinder, PB for parking brake.' }),
      S('The <b>green dashed boxes</b> are like cupboards: parts inside one box are built together on one panel. The number on a box, such as B04 or B31, is the cupboard\'s name.', ['B04.D', 'B03.D'], [], { note: 'The first letter of a tag tells its family: A air supply, B brake control, C bogie equipment, D driver\'s equipment, G wheel slide protection, L air suspension, N emergency brake, P horn.' }),
      S('The <b>small circles with numbers</b> on the edge of a box are its <b>ports</b>: the doors where pipes go in and out. The writing on a pipe, such as 22x1,5, is its size.', [], [], { note: '22x1,5 means a tube 22 mm outside with a 1.5 mm wall. The big end-to-end pipes are 22x1,5 (blue) and 28x2,0 (orange).', try: 'Tap any part on the drawing. The panel on the right tells you its name and job.' })
    ]);

    if (comp) add(B, 'charge', 'Making the air', 'From outside air to clean, dry, stored air', [
      S('It all starts with ordinary air from outside. The <b>compressor A01</b> is a pump, like a bicycle pump that never gets tired. An electric <b>motor M</b> turns it.', ['A01', 'M', 'IN'], lines('A01', 'M'), { flow: true, focus: ['A01', 'M'], note: 'A two-stage, oil-free piston compressor delivering about 845 litres of free air a minute.' }),
      S('Squeezing air makes it hot, and it shakes the pipes. A bendy <b>hose A02</b> takes up the shaking, and a <b>safety valve A03</b> pops open if pressure ever gets far too high.', ['A02', 'A03'], ['a_main', 'a_sv1'], { flow: true, focus: ['A02', 'A03'], note: 'A03 lifts at 12 bar.' }),
      S('Air carries water, like the mist on a cold glass. Water would rust the valves and freeze in winter, so the <b>air dryer A04</b> takes the water out. Then the <b>filter A05</b> catches oil and dust.', ['A04', 'A05'], ['a_main'], { flow: true, focus: ['A04', 'A05'], note: 'The dryer has two towers: one dries while the other is cleaned out, then they change over.' }),
      S('A <b>one-way door, A08</b>, lets air into the tank but never back. So the air stays stored even when the pump stops.', ['A08'], ['a_main'], { flow: true, focus: ['A08'], note: 'Its proper name is a non-return valve. You will see many of them on this sheet.' }),
      S('The clean air is stored in the big tank <b>A07</b>, the <b>main reservoir</b>. It has its own safety valve <b>A09</b>, and a <b>drain valve A10</b> at the bottom that spits out any water.', ['A07', 'A09', 'A10', 'A11', 'A12'], ['a_main', 'a_sv2', 'a_dr', 'a_d2'], { flow: ['a_main'], focus: ['A07', 'A09', 'A10'], note: 'A07 holds 200 litres. A09 lifts at 10.5 bar. A11 is a silencer for the drain blast, A12 the magnet valve that works the drain.' }),
      S('The pump does not run all the time. The <b>governor A14</b> watches the tank: it <b>starts</b> the pump when pressure has fallen to 7.5 bar and <b>stops</b> it at 10 bar, like the float in a water tank.', ['A14', 'A13'], ['a_d3', 'a_d4', 'a_d5'], { focus: ['A14', 'A07'], try: 'Press Simulate, then Cold start, and watch the main reservoir gauge climb to 10 bar.' })
    ]);

    add(B, 'store', 'Storing and sharing the air', 'The long pipe, the tanks and the taps', [
      S(comp ? 'From the tank, air flows into the <b>blue main reservoir pipe</b> that runs the whole length of the coach.' : 'This coach has <b>no compressor of its own</b>. Its air arrives from other coaches along the <b>blue main reservoir pipe</b>.', ['A07', 'B16/1', 'B16/2'], ['t_mr', 'a_mr', 't_a'], { flow: true, focus: ['B16/1', 'B16/2'] }),
      S('At each end of the coach there is a <b>tap</b> (end cock) and a <b>rubber hose</b>. Join the hoses of two coaches and open the taps, and the pipe becomes one long pipe down the whole train.', ['B16/1', 'B16/2', 'B18/1', 'B18/2', 'B17/1', 'B17/2', 'B19/1', 'B19/2'], ['t_mr', 't_bp'], { note: 'B16 and B18 are the blue pipe cocks and hoses, B17 and B19 the orange ones. A cock left shut cuts off every coach behind it.', focus: ['B16/1', 'B18/1', 'B19/1'] }),
      S('Each coach also keeps its own <b>spare tanks</b>. One 75 litre tank serves the brakes, so the brakes still have air close by even if the long pipe is damaged.', ['B05r', 'B14'], ['c_res', ...lines('B05r')], { focus: ['B05r'], note: 'A non-return valve stops this tank emptying back into a broken pipe.' }),
      S('A second 75 litre tank <b>L04</b> feeds the <b>air springs</b> you ride on. A <b>protection valve L03</b> lets air go to the springs only when the brakes already have enough: brakes come first.', ['L01', 'L02', 'L03', 'L04'], ['b_ls', 'b_ls4', 'c_aux'], { flow: ['b_ls'], focus: ['L03', 'L04'], note: 'L03 is set to 7.5 bar.' }),
      S('The same air also runs other things, such as the <b>doors</b> and the <b>toilet</b>. Each has its own small tap or tank.', ['B48/1', 'B48/2', 'B48/3', 'B48/4', 'B50/1', 'B51'], ['t_b48a', 't_b48b', 't_b48c', 't_b48d', 't_toilet'], { note: 'B48 valves supply the main doors. B50/1 is a 20 litre toilet tank behind non-return valve B51.' })
    ]);

    add(B, 'wheel', 'The brake at the wheel', 'Bogies, hoses, calipers and discs', [
      S('A coach rides on two <b>bogies</b>, sets of four wheels on two axles. All the squeezing happens here.', [...each(i => 'C06/' + i, [1, 2, 3, 4, 5, 6, 7, 8])], [], { note: 'Bogie 1 carries axles 1 and 2, bogie 2 axles 3 and 4.', focus: ['C06/1', 'C06/4', 'C06/8', 'C06/5'] }),
      S('The pipes are fixed to the coach body, but the bogie turns under it on curves. So bendy <b>bogie hoses B09</b> carry the air across the moving joint.', each(i => 'B09/' + i), lines(...each(i => 'B09/' + i)), { flow: true, focus: ['B09/1', 'B09/4'] }),
      S('On every axle one <b>caliper C02</b> does the normal braking: air in, pads squeeze; air out, a spring pulls the pads back.', each(i => 'C02/' + i), lines(...each(i => 'C04/' + i, [2, 4, 6, 8])), { focus: ['C02/1', 'C02/2'], note: 'Short hoses C04 join the bogie pipe to each caliper.' }),
      S('The other caliper on the axle, <b>C03</b>, can do the same and also has a strong spring inside for <b>parking</b>. It has two hoses: one for braking, one to hold the spring back.', each(i => 'C03/' + i), lines(...each(i => 'C05/' + i)), { focus: ['C03/1', 'C03/2'] })
    ]);

    add(I, 'pipe', cab ? 'The driver\'s handle and the safety pipe' : 'The safety pipe', 'Why a broken pipe stops the train', [
      cab && S('The driver\'s <b>brake handle D01</b> is where a person tells the train to stop. The driver also has gauges showing how much air there is.', ['D01', 'D11', 'D12', 'D13'], lines('D01', 'D13'), { focus: ['D01'], note: 'D11 shows brake pipe and main reservoir pressure, D13 the brake pipe, D12 brake cylinder and main reservoir.' }),
      cab && S('The driver\'s equipment first lowers the strong 10 bar air to a gentle, steady <b>5 bar</b> for the orange brake pipe.', ['D06', 'D05', 'D04', 'D01'], ['d_mr', 'd_bp'], { flow: true, focus: ['D06', 'D01'], note: 'D06 is the 5 bar pressure limiting valve.' }),
      S('Now the clever idea. The orange pipe is kept <b>full while running</b>. Braking is asked for by letting air <b>out</b>. So if the pipe bursts or a coach breaks away, the air escapes by itself and <b>the train brakes by itself</b>. This is called <b>fail-safe</b>.', ['B17/1', 'B17/2'], ['t_bp'], { flow: true, try: 'In Simulate, press Emergency and watch the brake pipe gauge fall while the cylinder gauges rise.' }),
      cab && S('In an emergency a <b>magnet valve D03</b> and cocks <b>D02</b> and <b>D09</b> belong to the path that can empty the brake pipe. Passengers have an alarm too.', ['D02', 'D03', 'D09', 'N00', 'N01'], ['d_bp', 'd_c'], { focus: ['D02', 'D03', 'D09'], note: 'N01 is the emergency push button and N00 the passenger emergency brake. They are electrical and have no air line of their own.' })
    ]);

    add(I, 'service', 'Everyday braking, step by step', 'How a computer meters the air', [
      S('In daily running a <b>computer</b> does the braking. Each bogie has its own <b>brake control unit</b>: B03 and B04. Think of it as a smart tap for air.', ['B26.1', 'B26.2', 'B04.D', 'B03.D'], [], { note: 'The electronics racks B26 command the valves. One unit per bogie means a fault in one leaves the other working.', focus: ['B04.D', 'B03.D'] }),
      S('Strong blue air waits at the door <b>R</b> of the unit, ready to be used.', ['B04.R', 'B04.R1'], ['B04_r', 'B04_r2', 'B04_a'], { flow: true, focus: ['B04.R', 'B04.D'] }),
      S('Two tiny electric taps work as a pair. <b>A1</b> lets a little air <b>in</b> when more braking is wanted. <b>A2</b> lets a little air <b>out</b> when less is wanted. The air between them is the <b>pilot</b> air: a small message saying how hard to brake.', ['B04.A1', 'B04.A2'], ['B04_a'], { flow: true, focus: ['B04.A1', 'B04.A2'], try: 'In Simulate, choose Service and move the slider. Watch the small green lamps beside A1 and A2.' }),
      S('The emergency tap <b>E</b> is held open by electricity. If power is lost or an emergency is called, it drops and full braking follows.', ['B04.E'], ['B04_e1', 'B04_e2'], { flow: true, focus: ['B04.E'] }),
      S('Two pressure sensors, <b>J1</b> and <b>J2</b>, check the message. Two are used so that if one lies, the computer notices.', ['B04.J1', 'B04.J2', 'B04.N'], ['B04_cv', 'B04_j1', 'B04_j2', 'B04_n'], { focus: ['B04.J1', 'B04.J2'], note: 'N is a test point where a gauge can be plugged in.' }),
      S('The pilot air is too small to move the brakes. The <b>relay valve D</b> copies it in big: a little air tells it how much strong air to send to the wheels, out through port <b>C</b>.', ['B04.D', 'B04.U', 'B04.C1'], ['B04_cvr', 'B04_r2', 'B04_c', 'B04_u'], { flow: ['B04_r2', 'B04_c'], focus: ['B04.D', 'B04.U'], note: 'Relay valve KR-6AA. Sensor U measures what it really delivered so the computer can correct it.' }),
      S('The green air then travels down to the bogie, through the wheel slide valves and hoses, into the calipers. <b>The pads squeeze and the coach slows.</b>', ['B04.C1', 'G01/3', 'G01/4', 'C02/3', 'C03/4'], [...lines('G01/3', 'G01/4', 'B09/3', 'B09/4'), 'B04_c', 'x86', 'x86_1', 'x86_2', 'x77', 'x77_1'], { flow: true }),
      S('To let go, A2 empties the pilot air. The relay valve then lets the brake cylinder air <b>blow out to the open air</b> (port EX), and springs pull the pads off the discs.', ['B04.A2', 'B04.D'], ['B04_a', 'B04_c'], { focus: ['B04.D'], note: 'Air that has done its job is not sent back to the tank. It is exhausted, and the compressor makes fresh air.', try: 'In Simulate, apply then release, and look for the puffs of exhaust.' })
    ]);

    add(I, 'parking', 'The parking brake', 'A spring that never gets tired', [
      S('A parked train must not roll away, even after many days when all the air has leaked out. So the parking brake is worked by a <b>strong spring</b>, not by air.', each(i => 'C03/' + i), [], { focus: ['C03/1', 'C03/2'], note: 'This is why it is opposite to the normal brake: air releases it, no air applies it.' }),
      S('To drive away, air is pushed against the spring to <b>hold it back</b>. It comes in at port 1, through cock <b>B04</b> and a one-way valve <b>B14</b>.', ['B04.1', 'B14'], ['b_sup'], { flow: true, focus: ['B14', 'B04.1'] }),
      S('The <b>impulse valve B09</b> is like a light switch: one short electric tap sets it to release, another sets it to apply, and it <b>stays</b> where it was put even without power.', ['B09'], ['b_9p', 'b_9a'], { flow: true, focus: ['B09'] }),
      S('The air goes through a chooser valve <b>B12/1</b> and the hand cock <b>B05</b>, then down the <b>red</b> pipe to the bogies.', ['B12/1', 'B12/2', 'B05', 'B08/1', 'B08/3'], ['b_122', 'b_pb', ...lines('B08/1', 'B08/3')], { flow: true, focus: ['B12/1', 'B05'], note: 'B12/2 also feeds in brake cylinder pressure from both bogies, so spring force and air braking cannot pile up together.' }),
      S('A pressure switch <b>B10</b> tells the driver which state it is in: above 4.5 bar <b>released</b>, below 3.5 bar <b>applied</b>.', ['B10', 'B11'], ['b_pb2'], { focus: ['B10', 'B11'], try: 'In Simulate, press Apply under Parking brake and watch the red line empty.' })
    ]);

    add(I, 'backup', 'The backup brake', 'Stops the train even with dead electronics', [
      S('Computers can fail, so there is a second, older way that needs <b>no electricity at all</b>. It listens to the orange pipe.', ['B41'], ['e_b'], { flow: true, focus: ['B41'] }),
      S('The <b>distributor valve B41</b> notices when brake pipe pressure falls. The more it falls, the more pilot air B41 sends out.', ['B41', 'B2_22', 'B28'], ['e_a', 'e_p'], { flow: true, focus: ['B41'], note: 'B28 is a 4.1 bar reducing valve on its supply.' }),
      S('That pilot air knocks on door <b>STV</b> of both brake control units.', ['B04.STV', 'B03.STV'], ['x88', 'x89', 'x90', 'B04_stv', 'B03_stv', 'e_a'], { flow: true, focus: ['B04.STV', 'B03.STV'] }),
      S('A <b>chooser valve G</b> passes on whichever is stronger: the computer\'s message or the distributor\'s. Then the same relay valve brakes the wheels. Two brains, one pair of hands.', ['B04.G', 'B04.D'], ['B04_stv', 'B04_cv', 'B04_f', 'B04_cvr'], { focus: ['B04.G', 'B04.D'], note: 'G is a double check valve.' })
    ]);

    add(A, 'load', 'Full train, empty train', 'Braking to suit the weight', [
      S('A coach full of people is heavier and needs a harder squeeze. An empty one needs less, or the wheels might lock. How does the brake know the weight?', [], []),
      S('It asks the <b>air springs</b>. The coach body sits on these air bags; the heavier the coach, the higher the pressure inside them.', ['B31.L09a', 'B31.L09b', 'B33.L09a', 'B33.L09b', 'L04'], lines('B31.L09a', 'B31.L09b', 'B33.L09a', 'B33.L09b'), { focus: ['B31.L09a', 'B33.L09a'], note: 'Levelling valves L07 add or release air to keep the floor at the same height. L11 stops the two sides of a bogie differing by more than 1.5 bar.' }),
      S('That spring pressure is sent back to the brake control units as the <b>load signal</b>, arriving at port <b>T</b>.', ['B04.T', 'B03.T', 'L17/1', 'L17/2', 'L19/1', 'L19/2', 'B18'], ['e_19', 'e_20', 'e_18', 'e_21', 'e_l1', 'e_l2', 'B04_t', 'B03_t'], { flow: ['B04_t', 'B03_t'], focus: ['L17/1', 'L17/2'] }),
      S('Inside the unit the <b>load valve F</b> limits the pilot air to suit the weight, and sensor <b>K</b> reports the load to the computer.', ['B04.F', 'B04.K'], ['B04_f', 'B04_t', 'B04_k'], { focus: ['B04.F', 'B04.K'], try: 'In Simulate, move the Passenger load slider while braking and watch the cylinder pressure change.' })
    ]);

    add(A, 'slide', 'Slippery rails', 'Wheel slide protection', [
      S('On wet leaves or frost a braked wheel can stop turning while the train still moves. It slides like a shoe on ice, and grinds a <b>flat spot</b> into the wheel.', each(i => 'C06/' + i, [1, 2, 3, 4, 5, 6, 7, 8]), [], { focus: ['C06/1', 'C06/8'] }),
      S('So every axle has a toothed <b>pole wheel G04</b> and a <b>speed sensor G03</b> that counts its turning, many times a second.', [...each(i => 'G03/' + i), ...each(i => 'G04/' + i)], [], { focus: ['G03/1', 'G04/1'] }),
      S('If one axle suddenly turns too slowly, its <b>dump valve G01</b> quickly lets brake air out of that axle only. The wheel spins up again, and the air is let back in.', each(i => 'G01/' + i), lines(...each(i => 'G01/' + i)), { flow: true, focus: ['G01/1', 'G01/3'], note: 'Sensors B42 behind a 2 mm orifice measure each axle\'s cylinder pressure.', try: 'In Simulate, apply the brake, then press Wheel slide.' })
    ]);

    add(A, 'safe', 'The safety guards', 'Valves and switches that watch the air', [
      comp && S('<b>Too much</b> air could burst a pipe, so safety valves open and let it out.', ['A03', 'A09'], ['a_sv1', 'a_sv2'], { focus: ['A03', 'A09'], note: 'A03 at 12 bar, A09 at 10.5 bar.', try: 'In Simulate choose the fault "Governor stuck on" and watch A09 lift.' }),
      S('<b>Too little</b> air is dangerous too: you could drive off and not be able to stop. A switch on the main reservoir pipe stops the motors pulling below 6.5 bar, and allows it again at 7.5 bar.', ['B07s', 'B08/2'], ['c_mr'], { focus: ['B07s'], try: 'In Simulate choose "Main reservoir leak" and watch the traction message.' }),
      S('A second switch <b>B24</b> watches the orange pipe: traction is cut below 3.5 bar and returns at 4.5 bar. You cannot power against an applied brake.', ['B24', 'B08/1'], ['c_bp'], { focus: ['B24'] }),
      S('The boxes near the springs also have switches: <b>L13</b> warns if the air springs are nearly empty, <b>B05</b> tells whether the brake cylinders are on or off.', ['B31.L13', 'B31.B05', 'B33.L13', 'B33.B05'], lines('B31.L13', 'B31.B05', 'B33.L13', 'B33.B05'), { focus: ['B31.L13', 'B31.B05'], note: 'L13 switches at 1.8 and 1.5 bar, B05 at 0.6 and 0.4 bar.' })
    ]);

    add(A, 'fault', 'Finding faults', 'Think like a technician', [
      S('Start with three questions. <b>Is there air? Is the message right? Does the wheel obey?</b> Check them in that order, from the source towards the wheel.', ['B05r', 'B04.D', 'C02/1'], [], { note: 'Follow the depot\'s maintenance manual and isolation rules before touching anything. These lessons teach how it works; they are not a work instruction.' }),
      S('<b>Tank slow to fill, or pump always running:</b> look for a leak (hiss, soapy water bubbles), a drain valve stuck open, or a weak compressor.', ['A01', 'A07', 'A10', 'B18/1', 'B18/2'], ['a_main', 'a_dr', 't_mr'], { try: 'Choose the fault "Main reservoir leak" in Simulate.' }),
      S('<b>One coach or one end has no air:</b> suspect a shut end cock, a shut isolating cock or a damaged hose.', ['B16/1', 'B16/2', 'B17/1', 'B17/2', 'B04.1', 'B04/1', 'B04/2', 'L01'], [], { focus: ['B16/1', 'B17/1'] }),
      S('<b>Brakes stay on on one bogie:</b> check that unit\'s valves and pressures at the test points before suspecting the caliper.', ['B04.R', 'B04.N', 'B04.O', 'B04.U', 'B03.R'], [], { focus: ['B04.N', 'B04.U'], note: 'Compare the pilot pressure (N, O) with the cylinder pressure (U, R). If the pilot is zero but the cylinder is not, look at the relay valve.' }),
      S('<b>Train will not move:</b> is the parking brake still applied? Is the brake pipe at 5 bar? Is the main reservoir above 7.5 bar? The three switches B10, B24 and B07 answer this.', ['B10', 'B24', 'B07s'], ['b_pb2', 'c_bp', 'c_mr'], { focus: ['B10', 'B24', 'B07s'] })
    ]);
    return L;
  }

  [window.BRAKE_DTC, ...Object.values(window.BRAKE_TYPES || {})].forEach(D => { if (D) D.lessons = build(D); });
})();
