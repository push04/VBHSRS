/* rail.js - shared railway-vehicle-dynamics physics (node + browser) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mathlib.js'));
  else root.RAIL = factory(root.ML);
})(typeof self !== 'undefined' ? self : this, function (ML) {
  'use strict';
  const R = {};
  R.g = 9.80665;
  R.kmh = v => v * 3.6; R.ms = v => v / 3.6;

  /* =====================================================================
     1. WHEEL–RAIL CONTACT
     ===================================================================== */
  /** Hertz point-contact approximation, Esveld: δ = G·P^(2/3), G = 4.57 R^-0.149 ×1e-8 (m, N, wheel radius R in m). */
  R.hertzG = Rw => 4.57e-8 * Math.pow(Rw, -0.149);
  R.hertzForce = (delta, Rw) => delta <= 0 ? 0 : Math.pow(delta / R.hertzG(Rw), 1.5);
  R.hertzStiffness = (P, Rw) => 1.5 * Math.pow(Math.max(P, 1), 1 / 3) / R.hertzG(Rw);

  /** Elliptic Hertz contact for wheel (R1 rolling, r_t transverse tread radius∞ -> 'conical') and rail head (crown radius Rr).
      Returns semi-axes a (along rolling), b (transverse), p0 (peak pressure) using the Johnson (1985) closed form approximations
      via numeric solution of the ellipticity equation. Inputs: Q normal load N, R1 wheel rolling radius m, R2 wheel transverse radius m (Infinity for cone), R3 rail crown radius m, E (Pa), nu. */
  R.hertzEllipse = function (Q, R1, R2, R3, E, nu) {
    E = E || 210e9; nu = nu == null ? 0.3 : nu;
    const Es = E / (2 * (1 - nu * nu));            // E* with identical materials: 1/E* = 2(1-ν²)/E
    // curvatures (1/m): wheel rolling-dir 1/R1, wheel transverse 1/R2 (≥0 convex), rail rolling-dir 0, rail transverse 1/R3
    const A_B = 1 / R1 + (isFinite(R2) ? 1 / R2 : 0) + 1 / R3;     // A + B
    const Rx = 1 / (1 / R1), Ry = 1 / ((isFinite(R2) ? 1 / R2 : 0) + 1 / R3);
    // principal relative curvatures
    const kx = 1 / Rx, ky = 1 / Ry;
    // solve ellipticity k=b/a (rolling-dir semi-axis a): use Hamrock–Dowson approximation
    const Rr = ky / kx;                              // = Rx/Ry
    const k = Math.pow(Math.max(Rr, 1e-6), 2 / Math.PI); // semi-axis ratio in the y(transverse)/x(rolling) sense
    const Ecc = 1 + 0.5968 / Rr, Fcc = 1.0003 + 0.5968 / Rr;
    const Rred = 1 / (kx + ky);
    // Hamrock–Dowson: Dy = 2(6 k² Ε Q R/(π E'))^(1/3), Dx = 2(6 E Q R/(π k E'))^(1/3), with E' = 2E*  (here E' per HD = 2/( (1-ν1²)/E1+(1-ν2²)/E2 ) = 2E*)
    const Ep = 2 * Es;
    const Dy = 2 * Math.cbrt(6 * k * k * Ecc * Q * Rred / (Math.PI * Ep));
    const Dx = 2 * Math.cbrt(6 * Ecc * Q * Rred / (Math.PI * k * Ep));
    // Dy = transverse (b×2) direction, Dx = rolling direction (a×2)  -- HD uses x as the direction of smallest curvature radius... keep consistent: larger curvature => smaller axis
    const a = Dx / 2, b = Dy / 2;
    const p0 = 3 * Q / (2 * Math.PI * a * b);
    return { a, b, p0, Es };
  };

  /** Kalker linear creep coefficient lookup for a/b near typical wheel–rail values (ν≈0.28), indicative.
      Values (C11) from Kalker's tabulation interpolated: a/b=0.3→ 4.80? kept coarse; used only for illustrative stiffness. */
  R.kalkerC11 = function (ab) {
    const xs = [0.1, 0.2, 0.3, 0.5, 0.7, 1, 1.5, 2, 3, 5, 10];
    const ys = [2.69, 2.78, 2.88, 3.04, 3.20, 3.51, 3.99, 4.56, 5.35, 6.60, 8.61];
    // NOTE: this is the (a/b)-trend for ν = 0.3 (C11 grows as the contact becomes long in the rolling direction).
    return ML.interp(xs, ys, ab);
  };

  /** Polach (2005) tangential contact: creep force for total creepage `s` (dimensionless), speed V (m/s).
      p = {Q (N normal), G (Pa shear modulus), a, b (m), C (Kalker coeff.), mu0, A, B (s/m), kA, kS (stiffness reduction in adhesion/slip)} */
  R.polach = function (s, V, p) {
    const as = Math.abs(s); if (as < 1e-12) return 0;
    const w = as * V;                                       // slip velocity m/s
    const mu = p.mu0 * ((1 - p.A) * Math.exp(-p.B * w) + p.A);
    const kA = p.kA == null ? 1 : p.kA, kS = p.kS == null ? 0.4 : p.kS;   // stiffness reduction in adhesion / slip zones
    const eps = 0.25 * p.G * Math.PI * p.a * p.b * p.C / (p.Q * mu) * as;
    const F = 2 * p.Q * mu / Math.PI * (kA * eps / (1 + kA * kA * eps * eps) + Math.atan(kS * eps));
    return Math.sign(s) * F;
  };
  /** Adhesion coefficient vs speed (Curtius–Kniffler classic): μ = 7.5/(V_kmh+44) + 0.161 */
  R.curtiusKniffler = vkmh => 7.5 / (vkmh + 44) + 0.161;

  /* wheel profile geometry ---------------------------------------------------- */
  /** Rolling-radius difference Δr(y) = r_L − r_R for wheelset lateral shift y (m); equivalent conicity λ0, flange gap δ, wear-nonlinearity nl.
      Treat smooth tread (cone + cubic worn-profile term), then steep flange. */
  R.rollingRadiusDiff = function (y, lam0, delta, nl, flangeSlope) {
    nl = nl || 0; flangeSlope = flangeSlope || 1.0;       // flange angle ~ 70°: tan ≈ 2.7; use effective large conicity but finite for integrator stability
    const yr = 0.004;                                      // reference amplitude for nl: 4 mm
    let d = 2 * lam0 * y * (1 + nl * (y / yr) * (y / yr));
    const ay = Math.abs(y);
    if (ay > delta) { const ex = ay - delta; d += Math.sign(y) * 2 * flangeSlope * ex; }
    return d;
  };

  /* =====================================================================
     2. LINEAR LATERAL VEHICLE MODEL  (carbody + 2 bogies + 4 wheelsets = 14 DOF)
     ===================================================================== */
  R.defaultVehicle = function () {
    return {
      // masses (kg) and yaw inertias (kg m²)
      mc: 32000, Izc: 1.7e6, mb: 2600, Izb: 2400, mw: 1700, Izw: 1000,
      // geometry (m)
      lb: 9.0,      // half bogie-centre distance
      lw: 1.25,     // half wheelbase
      b0: 0.75,     // half contact gauge
      r0: 0.46,     // wheel radius
      bp: 1.0,      // half lateral spacing of axleboxes
      bs: 1.4,      // half lateral spacing of yaw dampers
      // wheel-rail
      lam: 0.15,    // equivalent conicity
      f11: 8e6, f22: 8e6,  // Kalker linear creep coefficients (N)
      // primary suspension (per axlebox)
      kpx: 14e6, kpy: 6e6, cpy: 0, cpx: 0,
      // secondary suspension (per bogie)
      ksy: 0.35e6, csy: 25e3, ksx: 0.12e6,
      // yaw dampers (per damper, two per bogie), N s/m
      cyd: 250e3, ydOn: 1
    };
  };

  /** Assemble M, C0, K0 (speed independent) and creep matrices. DOF order:
      [yc, ψc, yb1, ψb1, yb2, ψb2, yw11, ψw11, yw12, ψw12, yw21, ψw21, yw22, ψw22] */
  R.buildLateral = function (P) {
    const n = 14, M = ML.zeros(n, n), C = ML.zeros(n, n), K = ML.zeros(n, n);
    const iyc = 0, ipc = 1, iyb = [2, 4], ipb = [3, 5], iyw = [[6, 8], [10, 12]], ipw = [[7, 9], [11, 13]];
    M[iyc][iyc] = P.mc; M[ipc][ipc] = P.Izc;
    for (let i = 0; i < 2; i++) { M[iyb[i]][iyb[i]] = P.mb; M[ipb[i]][ipb[i]] = P.Izb; for (let j = 0; j < 2; j++) { M[iyw[i][j]][iyw[i][j]] = P.mw; M[ipw[i][j]][ipw[i][j]] = P.Izw; } }
    const add = (Mat, coef, k) => { const ks = Object.keys(coef); for (const a of ks) for (const b of ks) Mat[a][b] += k * coef[a] * coef[b]; };
    const xb = [P.lb, -P.lb], xw = [P.lw, -P.lw];
    for (let i = 0; i < 2; i++) {
      // secondary lateral spring/damper (carbody–bogie)
      const cs = {}; cs[iyc] = 1; cs[ipc] = xb[i]; cs[iyb[i]] = -1;
      add(K, cs, P.ksy); add(C, cs, P.csy);
      // secondary yaw: longitudinal secondary springs and yaw dampers (two each at ±bs)
      const cy = {}; cy[ipc] = P.bs; cy[ipb[i]] = -P.bs;
      add(K, cy, 2 * P.ksx); add(C, cy, 2 * P.cyd * P.ydOn);
      for (let j = 0; j < 2; j++) {
        const pl = {}; pl[iyw[i][j]] = 1; pl[iyb[i]] = -1; pl[ipb[i]] = -xw[j];
        add(K, pl, 2 * P.kpy); add(C, pl, 2 * P.cpy);
        const py = {}; py[ipw[i][j]] = P.bp; py[ipb[i]] = -P.bp;
        add(K, py, 2 * P.kpx); add(C, py, 2 * P.cpx);
      }
    }
    return { M, C, K, n, idx: { iyc, ipc, iyb, ipb, iyw, ipw } };
  };

  /** Full first-order state matrix at speed V (m/s):  x = [q; q̇]. Creep forces per wheelset added. */
  R.stateMatrix = function (P, mdl, V) {
    const { M, C, K, n, idx } = mdl, N = 2 * n, A = ML.zeros(N, N);
    const Ceff = C.map(r => r.slice()), Keff = K.map(r => r.slice());
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const y = idx.iyw[i][j], p = idx.ipw[i][j];
      Ceff[y][y] += 2 * P.f22 / V; Keff[y][p] += -2 * P.f22;
      Ceff[p][p] += 2 * P.f11 * P.b0 * P.b0 / V; Keff[p][y] += 2 * P.f11 * P.lam * P.b0 / P.r0;
    }
    for (let i = 0; i < n; i++) A[i][n + i] = 1;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { A[n + i][j] = -Keff[i][j] / M[i][i]; A[n + i][n + j] = -Ceff[i][j] / M[i][i]; }
    return A;
  };

  /** Eigen-analysis at one speed → modes with frequency (Hz), damping ratio ζ and real part. */
  R.lateralModes = function (P, mdl, V) {
    const ev = ML.eigvals(R.stateMatrix(P, mdl, V));
    return ev.filter(e => e.im >= -1e-9).map(e => {
      const wn = Math.hypot(e.re, e.im);
      return { re: e.re, im: e.im, f: Math.abs(e.im) / (2 * Math.PI), zeta: wn > 1e-9 ? -e.re / wn : 1 };
    }).sort((a, b) => b.re - a.re);
  };
  /** Largest real part over all eigenvalues at speed V. */
  R.maxRealPart = function (P, mdl, V) {
    const ev = ML.eigvals(R.stateMatrix(P, mdl, V));
    let m = -Infinity, w = null; for (const e of ev) if (e.re > m) { m = e.re; w = e; } return { re: m, mode: w };
  };
  /** Find linear critical speed (m/s) by scanning then bisecting on max Re(λ)=0. Returns null if stable up to vmax. */
  R.criticalSpeed = function (P, mdl, vmin, vmax, nScan) {
    nScan = nScan || 40; vmin = vmin || 10; vmax = vmax || 160;
    let prev = null;
    for (let i = 0; i <= nScan; i++) {
      const V = vmin + (vmax - vmin) * i / nScan, m = R.maxRealPart(P, mdl, V).re;
      if (prev && prev.m < 0 && m >= 0) {
        let lo = prev.V, hi = V;
        for (let k = 0; k < 24; k++) { const mid = 0.5 * (lo + hi); if (R.maxRealPart(P, mdl, mid).re < 0) lo = mid; else hi = mid; }
        return 0.5 * (lo + hi);
      }
      if (i === 0 && m >= 0) return vmin;     // already unstable at low speed
      prev = { V, m };
    }
    return null;
  };

  /* =====================================================================
     3. SINGLE WHEELSET (Wickens, 4 states)  - linear critical speed with restraint
     m ÿ + 2f22/V ẏ − 2f22 ψ + ky y = 0 ;  Iz ψ̈ + 2f11 b²/V ψ̇ + 2f11 λ b/r0 y + kψ ψ = 0
     ===================================================================== */
  R.wheelsetMatrix = function (p, V) {
    const { m, I, f11, f22, lam, b0, r0, ky, kpsi } = p;
    return [
      [0, 1, 0, 0],
      [-ky / m, -2 * f22 / (m * V), 2 * f22 / m, 0],
      [0, 0, 0, 1],
      [-2 * f11 * lam * b0 / (r0 * I), 0, -kpsi / I, -2 * f11 * b0 * b0 / (I * V)]
    ];
  };
  /** state order: [y, ẏ, ψ, ψ̇] */
  R.wheelsetCritical = function (p, vmax) {
    vmax = vmax || 200; let prev = null;
    for (let i = 0; i <= 200; i++) {
      const V = 1 + (vmax - 1) * i / 200, ev = ML.eigvals(R.wheelsetMatrix(p, V)); let m = -Infinity; ev.forEach(e => m = Math.max(m, e.re));
      if (prev && prev.m < 0 && m >= 0) { let lo = prev.V, hi = V; for (let k = 0; k < 30; k++) { const mid = 0.5 * (lo + hi), e2 = ML.eigvals(R.wheelsetMatrix(p, mid)); let mm = -Infinity; e2.forEach(e => mm = Math.max(mm, e.re)); if (mm < 0) lo = mid; else hi = mid; } return 0.5 * (lo + hi); }
      prev = { V, m };
    }
    return null;
  };

  /* =====================================================================
     4. TRACK IRREGULARITY (synthetic, from PSD) & ride comfort
     ===================================================================== */
  /** Vertical track-geometry PSD, German-type form  S(Ω)=A·Ωc²/((Ω²+Ωr²)(Ω²+Ωc²))  [m²/(rad/m)], Ω in rad/m. */
  R.trackPSD = function (Om, A) { const Or = 0.0206, Oc = 0.8246; return A * Oc * Oc / ((Om * Om + Or * Or) * (Om * Om + Oc * Oc)); };
  R.trackClasses = { low: 4.032e-7, high: 1.080e-6, poor: 4.0e-6 };

  /** Synthesise one realisation z(x) via inverse FFT. N points, spacing dx (m). Returns Float64Array. */
  R.synthTrack = function (A, N, dx, seed) {
    const rnd = ML.rng(seed || 1), re = new Float64Array(N), im = new Float64Array(N), dOm = 2 * Math.PI / (N * dx);
    for (let k = 1; k < N / 2; k++) {
      const Om = k * dOm; if (Om < 2 * Math.PI / 400) continue;       // long-wave cut: 400 m
      const amp = Math.sqrt(2 * R.trackPSD(Om, A) * dOm) * (N / 2), ph = 2 * Math.PI * rnd();
      re[k] = amp * Math.cos(ph) / 2; im[k] = amp * Math.sin(ph) / 2; re[N - k] = re[k]; im[N - k] = -im[k];
    }
    ML.fft(re, im, true);   // inverse includes 1/N; compensate scale below
    const out = new Float64Array(N); for (let i = 0; i < N; i++) out[i] = re[i] * 2;
    return out;
  };

  /** Frequency-weighting magnitude Wk (ISO 2631-1, vertical seat): third-octave table, log-interpolated. */
  const WK_F = [0.5, 0.63, 0.8, 1, 1.25, 1.6, 2, 2.5, 3.15, 4, 5, 6.3, 8, 10, 12.5, 16, 20, 25, 31.5, 40, 50, 63, 80];
  const WK_W = [0.418, 0.459, 0.477, 0.482, 0.484, 0.494, 0.531, 0.631, 0.804, 0.967, 1.039, 1.054, 1.036, 0.988, 0.902, 0.768, 0.636, 0.513, 0.405, 0.314, 0.246, 0.186, 0.132];
  R.Wk = f => f <= 0.5 ? 0.418 * Math.pow(f / 0.5, 2) : f >= 80 ? 0.132 * Math.pow(80 / f, 1.5) : ML.interp(WK_F.map(Math.log), WK_W, Math.log(f));
  /** Wd (ISO 2631-1 horizontal): analytic approximation (≈1 below 2 Hz, falling ∝1/f above) */
  R.Wd = f => { const a = 1 / Math.sqrt(1 + Math.pow(f / 2.7, 4)); return a * Math.min(1, Math.pow(f / 0.5, 2)) ; };

  /** Sperling ride index from one sinusoid of acceleration amplitude a (m/s²), frequency f (Hz). Vertical or horizontal. */
  R.sperlingWzComponent = function (a, f, vertical) {
    const acm = a * 100;                              // cm/s²
    let B;
    if (vertical) B = f < 5.9 ? 0.325 * f * f : f < 20 ? 400 / (f * f) : 1;
    else B = f < 5.4 ? 1.911 * f * f : f < 26 ? 650 / (f * f) : 1;
    return 0.896 * Math.pow(Math.pow(acm, 3) * B / f, 0.1);
  };
  /** Sperling Wz from a time series (m/s²) at sample rate fs: 1/3-octave band method (Wz = (ΣWz_i^10)^(1/10)). */
  R.sperlingWz = function (acc, fs, vertical) {
    const sp = ML.spectrum(acc, fs); let sum = 0;
    const centres = [0.5, 0.63, 0.8, 1, 1.25, 1.6, 2, 2.5, 3.15, 4, 5, 6.3, 8, 10, 12.5, 16, 20, 25, 31.5, 40];
    for (const fc of centres) {
      const f1 = fc / Math.pow(2, 1 / 6), f2 = fc * Math.pow(2, 1 / 6); let e = 0;
      for (let i = 0; i < sp.f.length; i++) if (sp.f[i] >= f1 && sp.f[i] < f2) e += sp.amp[i] * sp.amp[i] / 2;
      const a = Math.sqrt(2 * e); if (a <= 0) continue;
      sum += Math.pow(R.sperlingWzComponent(a, fc, vertical), 10);
    }
    return Math.pow(sum, 0.1);
  };
  /** ISO 2631-1 weighted rms from time series using spectrum and weighting fn W(f). */
  R.weightedRms = function (acc, fs, W) {
    const sp = ML.spectrum(acc, fs); let e = 0;
    for (let i = 0; i < sp.f.length; i++) { const w = W(sp.f[i]); e += w * w * sp.amp[i] * sp.amp[i] / 2; }
    return Math.sqrt(e);
  };
  /** Ride-quality verbal scale for Wz (Sperling) */
  R.wzLabel = wz => wz < 1 ? 'Just noticeable' : wz < 2 ? 'Clearly noticeable' : wz < 2.5 ? 'More pronounced but not unpleasant' : wz < 3 ? 'Strong, irregular; still tolerable' : wz < 3.25 ? 'Very irregular' : wz < 3.5 ? 'Extremely irregular, unpleasant' : wz < 4 ? 'Extremely unpleasant, unbearable for long' : 'Dangerous';
  R.wzClass = wz => wz < 2.5 ? 'ok' : wz < 3.25 ? 'warn' : 'bad';

  return R;
});
