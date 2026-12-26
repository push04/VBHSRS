/* Cab sound for the driving view. Everything is synthesised (no recordings), so levels and pitches are approximations.
   make(ctx) builds the graph on any audio context; update(state) is called every frame with what the train is doing. */
(function () {
  'use strict';
  function make(ctx) {
    const rate = ctx.sampleRate;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = .005; comp.release.value = .25;
    const master = ctx.createGain(); master.gain.value = 0; master.connect(comp).connect(ctx.destination);

    /* noise beds: white for hiss, brown for rumble */
    const buffer = brown => { const b = ctx.createBuffer(1, rate * 4, rate), d = b.getChannelData(0); let l = 0, seed = brown ? 7 : 3;
      for (let i = 0; i < d.length; i++) { seed = (seed * 16807) % 2147483647; const w = seed / 1073741823.5 - 1; if (brown) { l = (l + .02 * w) / 1.02; d[i] = l * 3.2; } else d[i] = w * .5; } return b; };
    const WHITE = buffer(false), BROWN = buffer(true);
    const filter = (type, f, q) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; return n; };
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const bed = (buf, f, offset) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const g = gain(0, master); s.connect(f).connect(g); s.start(0, offset || 0); return { g: g.gain, f: f.frequency }; };
    const tone = (type, f, to) => { const o = ctx.createOscillator(), g = gain(0, to || master); o.type = type; o.frequency.value = f; o.connect(g); o.start(); return { g: g.gain, f: o.frequency }; };

    /* Kept deliberately quiet: no hiss beds, nothing at all while standing, only smooth low tones under power. */
    const rumble = bed(BROWN, filter('lowpass', 140), 0), rolling = bed(BROWN, filter('lowpass', 420), 1.1), hollow = bed(BROWN, filter('bandpass', 90, 2), 1.7);

    /* traction: a soft inverter note when starting, a faint gear whine at speed (sine waves only) */
    const soften = filter('lowpass', 1600); soften.connect(master); const trac = gain(1, soften);
    const inv = [tone('sine', 520, trac), tone('sine', 520, trac)], gear = tone('sine', 100, trac), hum = tone('sine', 60, trac);

    /* compressor: a distant low throb */
    const compG = gain(0, master), pulse = tone('sine', 47, compG), pulse2 = tone('sine', 71, compG); pulse.g.value = 1; pulse2.g.value = .5;

    /* twin-tone horn, rounded off */
    const hornG = gain(0, master), hornF = filter('lowpass', 1300, .5); hornF.connect(hornG);
    [[311, .5], [370, .42], [313, .2]].forEach(([f, v]) => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(gain(v, hornF)); o.start(); });

    /* one-off sounds */
    const burst = (at, buf, type, f, level, attack, decay, q) => { const s = ctx.createBufferSource(), g = gain(0, master); s.buffer = buf; s.connect(filter(type, f, q)).connect(g); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + attack); g.gain.setTargetAtTime(0, at + attack, decay / 3); s.start(at, Math.random() * 2); s.stop(at + attack + decay * 2); };
    const beep = (at, f, len, level, type) => { const o = ctx.createOscillator(), g = gain(0, master); o.type = type || 'sine'; o.frequency.value = f; o.connect(g); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + .008); g.gain.setValueAtTime(level, at + len); g.gain.linearRampToValueAtTime(0, at + len + .02); o.start(at); o.stop(at + len + .05); };
    const clack = (at, level) => burst(at, BROWN, 'lowpass', 320, level, .006, .1);

    let was = null, joint = 0, chime = 0, buzz = 0;
    const to = (p, v, at, tau) => p.setTargetAtTime(v, at, tau || .08);

    function update(s) {
      const at = s.at === undefined ? ctx.currentTime : s.at, v = s.v, k = Math.min(1, v / 44);
      to(master.gain, s.quiet ? 0 : s.volume === undefined ? .9 : s.volume, at, .05);
      to(rumble.g, .16 * Math.pow(k, .8), at, .2); to(rumble.f, 110 + 130 * k, at, .2); to(rolling.g, .06 * Math.pow(k, 1.5), at, .2); to(hollow.g, s.bridge ? .4 * k : 0, at, .5);
      /* traction and regeneration sound the same, the motors are doing both */
      const force = Math.abs(s.teN - s.edN), effort = Math.min(1, force / 5e5), on = force > 3e3 ? 1 : 0;
      const stator = v * 3.85, low = Math.max(0, Math.min(1, (13 - v) / 6)) * Math.min(1, v / 1.5);
      to(inv[0].f, 520 - stator * 4, at, .1); to(inv[1].f, 520 + stator * 6, at, .1);
      to(inv[0].g, .011 * effort * low * on, at, .2); to(inv[1].g, .011 * effort * low * on, at, .2);
      to(gear.f, Math.max(40, v * 16), at, .1); to(gear.g, .012 * effort * Math.min(1, v / 8) * (1 - .5 * k), at, .2);
      to(hum.f, 55 + stator * .5, at, .1); to(hum.g, .016 * effort * on, at, .2);
      to(compG.gain, s.compressor ? .012 : 0, at, .6);
      to(hornG.gain, s.horn ? .16 : 0, at, s.horn ? .05 : .12);
      /* rail joints and points: two axles of a bogie, then the next bogie */
      if (v > .8 && v < 22 && s.joints) { joint += v * s.dt; if (joint > 26) { joint = 0; const t = .896 / Math.max(v, 1); clack(at + .02, .07); clack(at + .02 + t, .055); } }
      /* door closing warning */
      if (s.doorWarning) { chime -= s.dt; if (chime <= 0) { beep(at, 784, .12, .045); beep(at + .2, 659, .16, .045); chime = .9; } } else chime = 0;
      /* vigilance buzzer */
      if (s.vigilance) { buzz -= s.dt; if (buzz <= 0) { beep(at, 880, .14, .045); buzz = .8; } } else buzz = 0;
      if (was) {
        const change = s.brake - was.brake;
        if (change < -.2) burst(at, WHITE, 'lowpass', 1400, .045, .08, .7);                       // brake release, a short sigh
        if (change > .2) burst(at, WHITE, 'lowpass', 1100, .035, .06, .4);
        if (s.emergency && !was.emergency) burst(at, WHITE, 'lowpass', 1800, .12, .05, 1.4);
        if (s.lever !== was.lever) burst(at, BROWN, 'lowpass', 700, .18, .002, .04);               // controller notch
        if (s.vcbs !== was.vcbs) burst(at, BROWN, 'lowpass', 500, .4, .004, .2);
        if (s.pantograph && !was.pantograph) burst(at, WHITE, 'lowpass', 1200, .03, .3, 1.6);
        if (s.doors !== was.doors) burst(at + (s.doors ? 0 : .1), WHITE, 'lowpass', 900, .035, .15, 1);
        if (s.doorsShut && !was.doorsShut) burst(at, BROWN, 'lowpass', 250, .3, .006, .18);
        if (s.faults > was.faults) { beep(at, 660, .12, .05); beep(at + .18, 660, .12, .05); }
      }
      was = { brake: s.brake, lever: s.lever, vcbs: s.vcbs, pantograph: s.pantograph, doors: s.doors, doorsShut: s.doorsShut, faults: s.faults, emergency: s.emergency };
    }
    return { update, ctx };
  }
  window.DriveSound = { make };
})();
