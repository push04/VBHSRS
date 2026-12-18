/* mathlib.js - numerical toolkit for the Rail Dynamics Learning Lab
   Works in browser (window.ML) and node (module.exports) so physics can be unit-tested. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ML = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ML = {};

  /* ---------- helpers ---------- */
  ML.clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  ML.lerp = (a, b, t) => a + (b - a) * t;
  ML.linspace = (a, b, n) => { const r = new Array(n); for (let i = 0; i < n; i++) r[i] = a + (b - a) * i / (n - 1); return r; };
  ML.logspace = (a, b, n) => { const r = new Array(n), la = Math.log10(a), lb = Math.log10(b); for (let i = 0; i < n; i++) r[i] = Math.pow(10, la + (lb - la) * i / (n - 1)); return r; };
  ML.sign = x => (x > 0) - (x < 0);
  ML.rms = a => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / Math.max(1, a.length)); };
  ML.mean = a => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / Math.max(1, a.length); };
  ML.max = a => { let m = -Infinity; for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; return m; };
  ML.min = a => { let m = Infinity; for (let i = 0; i < a.length; i++) if (a[i] < m) m = a[i]; return m; };
  /** piecewise-linear interpolation on sorted xs */
  ML.interp = function (xs, ys, x) {
    const n = xs.length;
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] > x) hi = m; else lo = m; }
    return ys[lo] + (ys[hi] - ys[lo]) * (x - xs[lo]) / (xs[hi] - xs[lo]);
  };

  /* ---------- seeded RNG (mulberry32) + gaussian ---------- */
  ML.rng = function (seed) {
    let a = (seed >>> 0) || 1;
    const r = function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    r.gauss = function () {
      let u = 0, v = 0; while (u === 0) u = r(); v = r();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    return r;
  };

  /* ---------- ODE integration ---------- */
  /** One RK4 step for dy/dt = f(t,y); y is an array; f returns a new array (or fills `out`). */
  ML.rk4 = function (f, t, y, h) {
    const n = y.length, tmp = new Array(n);
    const k1 = f(t, y);
    for (let i = 0; i < n; i++) tmp[i] = y[i] + 0.5 * h * k1[i];
    const k2 = f(t + 0.5 * h, tmp);
    for (let i = 0; i < n; i++) tmp[i] = y[i] + 0.5 * h * k2[i];
    const k3 = f(t + 0.5 * h, tmp);
    for (let i = 0; i < n; i++) tmp[i] = y[i] + h * k3[i];
    const k4 = f(t + h, tmp);
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = y[i] + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    return out;
  };

  /* ---------- dense linear algebra ---------- */
  ML.zeros = (r, c) => Array.from({ length: r }, () => new Array(c).fill(0));
  ML.eye = n => { const m = ML.zeros(n, n); for (let i = 0; i < n; i++) m[i][i] = 1; return m; };
  ML.matmul = function (A, B) {
    const n = A.length, m = B[0].length, k = B.length, C = ML.zeros(n, m);
    for (let i = 0; i < n; i++) for (let p = 0; p < k; p++) { const a = A[i][p]; if (a === 0) continue; for (let j = 0; j < m; j++) C[i][j] += a * B[p][j]; }
    return C;
  };
  /** Solve A x = b by Gaussian elimination with partial pivoting. b may be vector or matrix (array of columns? -> vector only). */
  ML.solve = function (A0, b0) {
    const n = A0.length, A = A0.map(r => r.slice()), b = b0.slice();
    for (let c = 0; c < n; c++) {
      let p = c, mx = Math.abs(A[c][c]);
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > mx) { mx = Math.abs(A[r][c]); p = r; }
      if (mx < 1e-300) throw new Error('singular matrix');
      if (p !== c) { [A[p], A[c]] = [A[c], A[p]]; [b[p], b[c]] = [b[c], b[p]]; }
      for (let r = c + 1; r < n; r++) {
        const f = A[r][c] / A[c][c]; if (f === 0) continue;
        for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
        b[r] -= f * b[c];
      }
    }
    const x = new Array(n);
    for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[i][k] * x[k]; x[i] = s / A[i][i]; }
    return x;
  };
  /** Matrix inverse (small matrices). */
  ML.inv = function (A) {
    const n = A.length, cols = [];
    for (let j = 0; j < n; j++) { const e = new Array(n).fill(0); e[j] = 1; cols.push(ML.solve(A, e)); }
    const R = ML.zeros(n, n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) R[i][j] = cols[j][i];
    return R;
  };

  /* ---------- eigenvalues of a general real matrix: balance + Hessenberg + shifted QR (Numerical-Recipes hqr) ---------- */
  ML.eigvals = function (A0) {
    const n = A0.length;
    const a = []; for (let i = 0; i <= n; i++) a.push(new Float64Array(n + 2));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) a[i + 1][j + 1] = A0[i][j];
    // balance
    const RADIX = 2, sqrdx = 4; let last = 0;
    while (!last) {
      last = 1;
      for (let i = 1; i <= n; i++) {
        let r = 0, c = 0;
        for (let j = 1; j <= n; j++) if (j !== i) { c += Math.abs(a[j][i]); r += Math.abs(a[i][j]); }
        if (c && r) {
          let g = r / RADIX, f = 1, s = c + r;
          while (c < g) { f *= RADIX; c *= sqrdx; }
          g = r * RADIX;
          while (c > g) { f /= RADIX; c /= sqrdx; }
          if ((c + r) / f < 0.95 * s) {
            last = 0; g = 1 / f;
            for (let j = 1; j <= n; j++) a[i][j] *= g;
            for (let j = 1; j <= n; j++) a[j][i] *= f;
          }
        }
      }
    }
    // reduce to Hessenberg (elmhes)
    for (let m = 2; m < n; m++) {
      let x = 0, i = m;
      for (let j = m; j <= n; j++) if (Math.abs(a[j][m - 1]) > Math.abs(x)) { x = a[j][m - 1]; i = j; }
      if (i !== m) {
        for (let j = m - 1; j <= n; j++) { const t = a[i][j]; a[i][j] = a[m][j]; a[m][j] = t; }
        for (let j = 1; j <= n; j++) { const t = a[j][i]; a[j][i] = a[j][m]; a[j][m] = t; }
      }
      if (x) {
        for (i = m + 1; i <= n; i++) {
          let y = a[i][m - 1];
          if (y) {
            y /= x; a[i][m - 1] = y;
            for (let j = m; j <= n; j++) a[i][j] -= y * a[m][j];
            for (let j = 1; j <= n; j++) a[j][m] += y * a[j][i];
          }
        }
      }
    }
    for (let i = 3; i <= n; i++) for (let j = 1; j <= i - 2; j++) a[i][j] = 0;
    // hqr
    const wr = new Array(n + 1).fill(0), wi = new Array(n + 1).fill(0);
    let anorm = 0;
    for (let i = 1; i <= n; i++) for (let j = Math.max(i - 1, 1); j <= n; j++) anorm += Math.abs(a[i][j]);
    let nn = n, t = 0, x, y, w, z, p = 0, q = 0, r = 0, s, l, m, its;
    const SIGN = (u, v) => (v >= 0 ? Math.abs(u) : -Math.abs(u));
    while (nn >= 1) {
      its = 0;
      do {
        for (l = nn; l >= 2; l--) {
          s = Math.abs(a[l - 1][l - 1]) + Math.abs(a[l][l]);
          if (s === 0) s = anorm;
          if (Math.abs(a[l][l - 1]) <= 2.3e-16 * s) { a[l][l - 1] = 0; break; }
        }
        x = a[nn][nn];
        if (l === nn) { wr[nn] = x + t; wi[nn--] = 0; }
        else {
          y = a[nn - 1][nn - 1]; w = a[nn][nn - 1] * a[nn - 1][nn];
          if (l === nn - 1) {
            p = 0.5 * (y - x); q = p * p + w; z = Math.sqrt(Math.abs(q)); x += t;
            if (q >= 0) { z = p + SIGN(z, p); wr[nn - 1] = wr[nn] = x + z; if (z) wr[nn] = x - w / z; wi[nn - 1] = wi[nn] = 0; }
            else { wr[nn - 1] = wr[nn] = x + p; wi[nn - 1] = -(wi[nn] = z); }
            nn -= 2;
          } else {
            if (its === 60) throw new Error('eigvals: too many iterations');
            if (its === 10 || its === 20) {
              t += x; for (let i = 1; i <= nn; i++) a[i][i] -= x;
              s = Math.abs(a[nn][nn - 1]) + Math.abs(a[nn - 1][nn - 2]); y = x = 0.75 * s; w = -0.4375 * s * s;
            }
            ++its;
            for (m = nn - 2; m >= l; m--) {
              z = a[m][m]; r = x - z; s = y - z;
              p = (r * s - w) / a[m + 1][m] + a[m][m + 1]; q = a[m + 1][m + 1] - z - r - s; r = a[m + 2][m + 1];
              s = Math.abs(p) + Math.abs(q) + Math.abs(r); p /= s; q /= s; r /= s;
              if (m === l) break;
              const u = Math.abs(a[m][m - 1]) * (Math.abs(q) + Math.abs(r));
              const v = Math.abs(p) * (Math.abs(a[m - 1][m - 1]) + Math.abs(z) + Math.abs(a[m + 1][m + 1]));
              if (u <= 2.3e-16 * v) break;
            }
            for (let i = m + 2; i <= nn; i++) { a[i][i - 2] = 0; if (i !== m + 2) a[i][i - 3] = 0; }
            for (let k = m; k <= nn - 1; k++) {
              if (k !== m) {
                p = a[k][k - 1]; q = a[k + 1][k - 1]; r = 0;
                if (k !== nn - 1) r = a[k + 2][k - 1];
                if ((x = Math.abs(p) + Math.abs(q) + Math.abs(r)) !== 0) { p /= x; q /= x; r /= x; }
              }
              if ((s = SIGN(Math.sqrt(p * p + q * q + r * r), p)) !== 0) {
                if (k === m) { if (l !== m) a[k][k - 1] = -a[k][k - 1]; }
                else a[k][k - 1] = -s * x;
                p += s; x = p / s; y = q / s; z = r / s; q /= p; r /= p;
                for (let j = k; j <= nn; j++) {
                  p = a[k][j] + q * a[k + 1][j];
                  if (k !== nn - 1) { p += r * a[k + 2][j]; a[k + 2][j] -= p * z; }
                  a[k + 1][j] -= p * y; a[k][j] -= p * x;
                }
                const mmin = nn < k + 3 ? nn : k + 3;
                for (let i = l; i <= mmin; i++) {
                  p = x * a[i][k] + y * a[i][k + 1];
                  if (k !== nn - 1) { p += z * a[i][k + 2]; a[i][k + 2] -= p * r; }
                  a[i][k + 1] -= p * q; a[i][k] -= p;
                }
              }
            }
          }
        }
      } while (l < nn - 1);
    }
    const out = [];
    for (let i = 1; i <= n; i++) out.push({ re: wr[i], im: wi[i] });
    return out;
  };

  /* ---------- eigenvector for a (complex) eigenvalue via inverse iteration on complex system ----------
     Solves (A - λI) v = b with complex arithmetic by real 2n×2n embedding. Returns {re:[], im:[]} normalised. */
  ML.eigvec = function (A, lam) {
    const n = A.length, N = 2 * n;
    const M = ML.zeros(N, N);
    const shift = 1e-7 * (Math.abs(lam.re) + Math.abs(lam.im) + 1);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = A[i][j] - (i === j ? lam.re + shift : 0);
      M[i][j] = v; M[i + n][j + n] = v;
      if (i === j) { M[i][j + n] = lam.im; M[i + n][j] = -lam.im; }
    }
    let v = new Array(N).fill(0).map((_, i) => 1 + 0.37 * Math.sin(1.7 * i + 0.3));
    for (let it = 0; it < 4; it++) {
      v = ML.solve(M, v);
      let nrm = 0; for (let i = 0; i < N; i++) nrm += v[i] * v[i]; nrm = Math.sqrt(nrm);
      v = v.map(x => x / nrm);
    }
    // rotate so that the largest component is real positive
    let big = 0, bi = 0;
    for (let i = 0; i < n; i++) { const m = Math.hypot(v[i], v[i + n]); if (m > big) { big = m; bi = i; } }
    const ph = Math.atan2(v[bi + n], v[bi]), c = Math.cos(-ph), s = Math.sin(-ph);
    const re = [], im = [];
    for (let i = 0; i < n; i++) { re.push((v[i] * c - v[i + n] * s) / big); im.push((v[i] * s + v[i + n] * c) / big); }
    return { re, im };
  };

  /* ---------- FFT (radix-2, in place) ---------- */
  ML.fft = function (re, im, inverse) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = 2 * Math.PI / len * (inverse ? -1 : 1), wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const ur = re[i + k], ui = im[i + k];
          const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
          const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
          re[i + k] = ur + vr; im[i + k] = ui + vi;
          re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
          const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
    if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  };
  ML.nextPow2 = n => { let p = 1; while (p < n) p <<= 1; return p; };
  /** One-sided amplitude spectrum of a real signal sampled at fs. Returns {f[], amp[]} (amp = peak amplitude of equivalent sinusoid). */
  ML.spectrum = function (sig, fs) {
    const L = Math.max(8, ML.nextPow2(sig.length + 1) / 2);
    const re = new Float64Array(L), im = new Float64Array(L);
    const off = Math.max(0, sig.length - L); let mean = 0;
    for (let i = 0; i < L; i++) mean += sig[off + i] || 0; mean /= L;
    let wsum = 0;
    for (let i = 0; i < L; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (L - 1)); re[i] = ((sig[off + i] || 0) - mean) * w; wsum += w; }
    ML.fft(re, im, false);
    const f = [], amp = [];
    for (let k = 1; k < L / 2; k++) { f.push(k * fs / L); amp.push(2 * Math.hypot(re[k], im[k]) / wsum); }
    return { f, amp };
  };

  /* ---------- Cubic spline / smooth ramp helpers ---------- */
  ML.smoothstep = (a, b, x) => { const t = ML.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  return ML;
});
