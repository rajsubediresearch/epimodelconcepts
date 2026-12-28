/* EpiModelConcepts: the calculations. No page code in here, so it can be tested in Node. */
(function (root) {
'use strict';
const S = root.Stats || require('./stats.js'), E = {};

// ---- random numbers (seeded, so a run can be repeated) ----------------------
E.rng = seed => { let s = seed >>> 0; const u = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; let keep = null;
  const r = { u }; r.normal = () => { if (keep != null) { const k = keep; keep = null; return k; } let a, b, q; do { a = 2 * u() - 1; b = 2 * u() - 1; q = a * a + b * b; } while (q >= 1 || q === 0); const f = Math.sqrt(-2 * Math.log(q) / q); keep = b * f; return a * f; };
  r.gamma = k => { if (k < 1) return r.gamma(k + 1) * Math.pow(u() || 1e-300, 1 / k); const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d); for (;;) { const x = r.normal(), v = (1 + c * x) ** 3; if (v > 0 && Math.log(u() || 1e-300) < .5 * x * x + d - d * v + d * Math.log(v)) return d * v; } }; // Marsaglia and Tsang
  r.poisson = m => { if (!(m > 0)) return 0; if (m < 10) { const L = Math.exp(-m); let k = 0, p = u(); while (p > L) { k++; p *= u(); } return k; } // Hormann's PTRS for larger means
    const b = .931 + 2.53 * Math.sqrt(m), a = -.059 + .02483 * b, ia = 1.1239 + 1.1328 / (b - 3.4), vr = .9277 - 3.6224 / (b - 2), lm = Math.log(m); for (;;) { const U = u() - .5, V = u(), us = .5 - Math.abs(U), k = Math.floor((2 * a / us + b) * U + m + .43); if (us >= .07 && V <= vr) return k; if (k < 0 || (us < .013 && V > us)) continue; if (Math.log(V) + Math.log(ia) - Math.log(a / (us * us) + b) <= -m + k * lm - S.lgamma(k + 1)) return k; } };
  r.nb = (m, th) => m > 0 ? r.poisson(m * r.gamma(th) / th) : 0; return r; };
E.noise = (r, mu, o) => o.noise === 'nb' ? r.nb(mu, o.theta) : o.noise === 'normal' ? Math.max(0, Math.round(mu + o.sigma * r.normal())) : r.poisson(mu);
E.quant = (sorted, p) => { const h = (sorted.length - 1) * p, l = Math.floor(h); return sorted[l] + (h - l) * ((sorted[l + 1] ?? sorted[l]) - sorted[l]); };

// ---- compartmental models ---------------------------------------------------
// p: N, I0, imm (share immune at the start), beta, inf, lat, life, wane, cov, eff (days, shares)
E.MODELS = { si: 'SI', sir: 'SIR', seir: 'SEIR', vital: 'SEIR with births and deaths', waning: 'SEIR with waning immunity', vacc: 'SEIR with vaccination' };
E.compartments = id => id === 'si' ? ['S', 'I'] : id === 'sir' ? ['S', 'I', 'R'] : id === 'vacc' ? ['S', 'E', 'I', 'R', 'V'] : ['S', 'E', 'I', 'R'];
E.rates = (id, p) => ({ b: p.beta, g: id === 'si' ? 0 : 1 / p.inf, s: id === 'si' || id === 'sir' ? 0 : 1 / p.lat, m: id === 'vital' ? 1 / (365.25 * p.life) : 0, w: id === 'waning' ? 1 / p.wane : 0 });
E.R0 = (id, p) => { const { b, g, s, m } = E.rates(id, p); return id === 'si' ? Infinity : id === 'vital' ? b * s / ((s + m) * (g + m)) : b / g; };
E.simulate = function (id, p, days) { const { b, g, s, m, w } = E.rates(id, p), N = p.N, V = id === 'vacc' ? N * p.cov * p.eff : 0, R = N * (id === 'vacc' || id === 'si' ? 0 : (p.imm || 0)), I = Math.min(p.I0, N - V - R), lat = s > 0;
  // y = S, E, I, R, V, cumulative infections
  const f = y => { const inf = b * y[0] * y[2] / N, on = lat ? s * y[1] : inf; return [m * N - inf - m * y[0] + w * y[3], lat ? inf - on - m * y[1] : 0, on - (g + m) * y[2], g * y[2] - (m + w) * y[3], 0, inf]; };
  const fast = Math.max(b, g, s, 1e-6), h = Math.min(.25, .2 / fast), n = Math.min(4e5, Math.ceil(days / h)), dt = days / n, add = (y, k, c) => y.map((v, i) => v + c * k[i]); let y = [N - V - R - I, 0, I, R, V, 0]; const t = [0], Y = [y];
  for (let i = 1; i <= n; i++) { const k1 = f(y), k2 = f(add(y, k1, dt / 2)), k3 = f(add(y, k2, dt / 2)), k4 = f(add(y, k3, dt)); y = y.map((v, j) => v + dt / 6 * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j])); t.push(i * dt); Y.push(y); }
  const col = j => Y.map(v => v[j]), out = { id, p, t, S: col(0), E: col(1), I: col(2), R: col(3), V: col(4), cum: col(5) }, r0 = E.R0(id, p); out.inc = Y.map(v => b * v[0] * v[2] / N); out.onset = lat ? out.E.map(v => s * v) : out.inc; out.Rt = out.S.map(v => r0 * v / N); return out; };
E.peak = (t, v) => { let k = 0; for (let i = 1; i < v.length; i++) if (v[i] > v[k]) k = i; return { t: t[k], v: v[k], i: k, edge: k === v.length - 1 || k === 0 }; };
E.endemic = function (id, p) { const r = E.R0(id, p), { b, g, s, m, w } = E.rates(id, p), N = p.N; if (!(r > 1) || (id !== 'vital' && id !== 'waning')) return null; if (id === 'vital') { const e = m * N * (1 - 1 / r) / (s + m); return { S: N / r, E: e, I: s * e / (g + m) }; } const I = N * (1 - 1 / r) / (1 + g / s + g / w); return { S: N / r, E: I * g / s, I }; };
// Share of the population infected in a closed SIR or SEIR epidemic, from s and i at the start
E.finalSize = (r, s0, i0) => { let lo = 0, hi = s0; for (let k = 0; k < 200; k++) { const z = (lo + hi) / 2; if (s0 * (1 - Math.exp(-r * (z + i0))) > z) lo = z; else hi = z; } return (lo + hi) / 2; };
// Pick points to draw: keeps a long run light without losing a sharp first wave
E.thin = (t, keep = [], max = 1500) => { if (t.length <= max) return t.map((_, i) => i); const s = new Set([0, t.length - 1, ...keep]), n = t.length - 1; for (let k = 0; k < max; k++) { s.add(Math.round(n * k / max)); s.add(Math.round(n * (k / max) ** 4)); } return [...s].sort((a, b) => a - b); };

// ---- growth rate and reproduction number (Wallinga and Lipsitch 2007) -------
E.RfromGrowth = { sir: (r, inf) => 1 + r * inf, seir: (r, lat, inf) => Math.max(0, (1 + r * lat) * (1 + r * inf)), gamma: (r, mean, sd) => { if (!(sd > 0)) return Math.exp(r * mean); const k = (mean / sd) ** 2, b = 1 + r * mean / k; return b > 0 ? b ** k : 0; } };

// ---- growth curves: C(t), cumulative cases, from C(0) = C0 -------------------
const G = E.GROWTH = {
  exp: { name: 'Exponential', par: ['r', 'C0'], eq: 'dC/dt = r C' },
  ggm: { name: 'Generalized growth (GGM)', par: ['r', 'p', 'C0'], eq: 'dC/dt = r Cᵖ' },
  logistic: { name: 'Logistic', par: ['r', 'K', 'C0'], eq: 'dC/dt = r C (1 − C/K)' },
  glm: { name: 'Generalized logistic (GLM)', par: ['r', 'p', 'K', 'C0'], eq: 'dC/dt = r Cᵖ (1 − C/K)' },
  richards: { name: 'Richards', par: ['r', 'K', 'a', 'C0'], eq: 'dC/dt = r C (1 − (C/K)ᵃ)' },
  grm: { name: 'Generalized Richards (GRM)', par: ['r', 'p', 'K', 'a', 'C0'], eq: 'dC/dt = r Cᵖ (1 − (C/K)ᵃ)' },
  gompertz: { name: 'Gompertz', par: ['r', 'K', 'C0'], eq: 'dC/dt = r C ln(K/C)' } };
E.rate = (id, q, C) => id === 'gompertz' ? q.r * C * Math.log(q.K / C) : q.r * Math.pow(C, q.p ?? 1) * (q.K ? 1 - Math.pow(C / q.K, q.a ?? 1) : 1);
E.cumulative = function (id, q, ts, sub = 8) { const { r, K, C0 } = q, p = q.p ?? 1, a = q.a ?? 1;
  if (id === 'gompertz') return ts.map(t => K * Math.exp(Math.log(C0 / K) * Math.exp(-r * t)));
  if (!K) return p > 1 - 1e-9 ? ts.map(t => C0 * Math.exp(r * t)) : ts.map(t => Math.pow(Math.pow(C0, 1 - p) + r * (1 - p) * t, 1 / (1 - p)));
  if (p > 1 - 1e-9) { const A = Math.pow(K / C0, a) - 1; return ts.map(t => K * Math.pow(1 + A * Math.exp(-r * a * t), -1 / a)); }
  // no closed form with p < 1: Runge-Kutta on x = ln C, in short steps between the times asked for
  const lk = Math.log(K), f = x => r * Math.exp((p - 1) * x) * (1 - Math.exp(a * Math.min(0, x - lk))); let x = Math.log(C0), t = 0; return ts.map(T => { if (T > t) { const n = Math.max(1, Math.ceil((T - t) * sub)), h = (T - t) / n; for (let i = 0; i < n; i++) { const k1 = f(x), k2 = f(x + h / 2 * k1), k3 = f(x + h / 2 * k2), k4 = f(x + h * k3); x = Math.min(lk, x + h / 6 * (k1 + 2 * k2 + 2 * k3 + k4)); } t = T; } return Math.exp(x); }); };
E.perPeriod = (id, q, n, sub) => { const C = E.cumulative(id, q, Array.from({ length: n + 1 }, (_, i) => i), sub); return C.slice(1).map((v, i) => Math.max(0, v - C[i])); }; // new cases in periods 1..n
// Where the curve peaks, as a share of K
E.peakShare = (id, q) => id === 'gompertz' ? 1 / Math.E : q.K ? Math.pow((q.p ?? 1) / ((q.p ?? 1) + (q.a ?? 1)), 1 / (q.a ?? 1)) : null;

// ---- fitting growth curves by maximum likelihood ----------------------------
function nelderMead(f, x0, step, it = 600, tol = 1e-7) { const n = x0.length; let P = [x0.slice(), ...x0.map((_, i) => x0.map((v, j) => v + (i === j ? step[i] : 0)))].map(x => ({ x, f: f(x) })); for (let k = 0; k < it; k++) { P.sort((a, b) => a.f - b.f); if (P[n].f - P[0].f < tol * (1 + Math.abs(P[0].f)) && Math.max(...P[n].x.map((v, j) => Math.abs(v - P[0].x[j]))) < 1e-4) break; const c = x0.map((_, j) => P.slice(0, n).reduce((s, q) => s + q.x[j], 0) / n), at = m => { const x = c.map((v, j) => v + m * (P[n].x[j] - v)); return { x, f: f(x) }; }, r = at(-1); if (r.f < P[0].f) { const e = at(-2); P[n] = e.f < r.f ? e : r; } else if (r.f < P[n - 1].f) P[n] = r; else { const q = r.f < P[n].f ? at(-.5) : at(.5); if (q.f < Math.min(r.f, P[n].f)) P[n] = q; else P = P.map((v, i) => { if (!i) return v; const x = v.x.map((w, j) => (w + P[0].x[j]) / 2); return { x, f: f(x) }; }); } } P.sort((a, b) => a.f - b.f); return P[0]; }
const LIM = { r: [1e-3, 10], K: [2, 1e7], a: [.02, 20], C0: [.05, 1e5], p: [.01, 1] };
const enc = (k, v) => k === 'p' ? Math.asin(Math.sqrt(Math.min(1, Math.max(0, v)))) * 2 : Math.log(v), dec = (k, x) => { const v = k === 'p' ? Math.sin(x / 2) ** 2 : Math.exp(Math.min(30, x)); return Math.min(LIM[k][1], Math.max(LIM[k][0], v)); };
E.negll = function (y, mu, noise, theta, sigma) { let s = 0; for (let i = 0; i < y.length; i++) { const m = Math.max(mu[i], 1e-8), v = y[i]; s -= noise === 'nb' ? S.lgamma(v + theta) - S.lgamma(theta) - S.lgamma(v + 1) + theta * Math.log(theta / (theta + m)) + (v ? v * Math.log(m / (theta + m)) : 0) : noise === 'normal' ? -.5 * Math.log(2 * Math.PI) - Math.log(sigma) - .5 * ((v - m) / sigma) ** 2 : (v ? v * Math.log(m) : 0) - m - S.lgamma(v + 1); } return s; };
// Starting values come only from the counts being fitted
function starts(id, y) { const n = y.length, tot = Math.max(5, S.sum(y)), pk = y.indexOf(Math.max(...y)), past = pk < n - 2, m = Math.max(3, Math.min(n, pk + 1)); let sx = 0, sy = 0, xx = 0, xy = 0; for (let i = 0; i < m; i++) { const l = Math.log(y[i] + .5); sx += i; sy += l; xx += i * i; xy += i * l; } const b = Math.max(.03, (m * xy - sx * sy) / (m * xx - sx * sx)), c = Math.max(.5, (y[0] + y[1] + 1) / 2 / Math.max(b, .1) / 2), Ks = past ? [tot * 1.1, tot * 1.6] : [tot * 2.5, tot * 8], out = [];
  for (const K of Ks) for (const v of id === 'gompertz' ? [{ r: 3 / Math.max(3, pk) }, { r: 1.5 / Math.max(3, pk) }] : G[id].par.includes('p') ? [{ r: b * 1.3, p: .95 }, { r: b * Math.pow(Math.max(2, tot / 6), .25), p: .75 }] : [{ r: b * 1.2 }, { r: b * 2 }]) for (const a of G[id].par.includes('a') ? [1, .4] : [1]) out.push({ K, p: 1, a, C0: Math.min(c, K / 3), ...v, r: (v.r || b) * (a < 1 ? 1.6 : 1) }); return out; }
E.fitGrowth = function (id, y, noise, o = {}) { const par = G[id].par, n = y.length, extra = noise === 'poisson' ? 0 : 1, sub = o.sub || 4, xp = x => Object.fromEntries(par.map((k, i) => [k, dec(k, x[i])]));
  const obj = x => { const q = xp(x); if (q.K && q.C0 >= q.K) return 1e10; const mu = E.perPeriod(id, q, n, sub); if (noise === 'normal') { const ss = mu.reduce((s, m, i) => s + (y[i] - m) ** 2, 0); return n / 2 * Math.log(Math.max(ss / n, 1e-8)); } const v = E.negll(y, mu, noise, extra ? Math.exp(Math.min(9, Math.max(-3, x[par.length]))) : 0); let out = 0; par.forEach((k, i) => { const z = k === 'p' ? 0 : Math.exp(x[i]) / LIM[k][1]; if (z > 1) out += Math.log(z) ** 2; }); return isFinite(v) ? v + out : 1e10; };
  const st = o.start ? [o.start] : starts(id, y); let best = null; for (const q of st) { const x = par.map(k => enc(k, q[k])), sp = par.map(k => k === 'p' ? -.25 : .25); if (noise === 'nb') { x.push(Math.log(q.theta || 5)); sp.push(.5); } let r = nelderMead(obj, x, sp, o.it || 500); if (!best || r.f < best.f) best = r; } best = nelderMead(obj, best.x, best.x.map(() => .1), o.it || 800);
  const q = xp(best.x), mu = E.perPeriod(id, q, n), k = par.length + extra; if (noise === 'nb') q.theta = Math.exp(Math.min(9, Math.max(-3, best.x[par.length]))); if (noise === 'normal') q.sigma = Math.sqrt(mu.reduce((s, m, i) => s + (y[i] - m) ** 2, 0) / n); const ll = -E.negll(y, mu, noise, q.theta, q.sigma); return { id, q, mu, k, n, ll, aicc: n - k - 1 > 0 ? -2 * ll + 2 * k + 2 * k * (k + 1) / (n - k - 1) : Infinity }; };
// One parametric bootstrap refit: new counts from the fitted curve, fitted again
E.refit = function (fit, noise, r) { const o = { noise, theta: fit.q.theta, sigma: fit.q.sigma }, y = fit.mu.map(m => E.noise(r, m, o)); return E.fitGrowth(fit.id, y, noise, { start: fit.q, it: 300 }).q; };

// ---- scoring a forecast ------------------------------------------------------
E.LEVELS = [.01, .025, ...Array.from({ length: 19 }, (_, i) => (i + 1) / 20), .975, .99];
E.score = function (y, Q) { let ae = 0, wis = 0, cov = 0; y.forEach((v, i) => { const q = Q[i]; ae += Math.abs(v - q[11]); cov += v >= q[1] && v <= q[21]; E.LEVELS.forEach((p, k) => { wis += 2 * (v < q[k] ? (1 - p) * (q[k] - v) : p * (v - q[k])) / 23; }); }); const n = y.length; return { mae: ae / n, wis: wis / n, cover: cov / n, n }; };
const levelsOf = d => { d.sort((a, b) => a - b); return E.LEVELS.map(p => E.quant(d, p)); };
E.levelsOf = levelsOf;

// ---- statistical models for a series of counts ------------------------------
// Natural cubic spline with df terms, as splines::ns in R (same space, so the same fit)
E.ns = function (x, df, at = x) { const lo = x[0], hi = x[x.length - 1], s = [...x].sort((a, b) => a - b), kn = [lo, ...Array.from({ length: df - 1 }, (_, i) => E.quant(s, (i + 1) / df)), hi], K = kn.length, w = hi - lo, c = v => v > 0 ? v * v * v : 0, dk = (v, k) => (c(v - kn[k]) - c(v - kn[K - 1])) / (kn[K - 1] - kn[k]) / w / w; return at.map(v => [(v - lo) / w, ...Array.from({ length: K - 2 }, (_, k) => dk(v, k) - dk(v, K - 2))]); };
E.COUNT = { poisson: 'Poisson regression', nb: 'Negative binomial regression', loglin: 'Straight line on log counts', arima: 'ARIMA(1,1,0) on log counts', spline: 'Smooth curve (spline)' };
// Fits to y (periods 1..n), then forecasts h more. Returns the fitted line and forecast quantiles
E.fitCounts = function (id, y, h, r, o = {}) { const n = y.length, t = y.map((_, i) => i + 1), T = Array.from({ length: n + h }, (_, i) => i + 1), draws = o.draws || 1000, out = { id, n, h };
  if (id === 'loglin' || id === 'arima') { const z = y.map(v => Math.log(v + .5)), back = v => Math.max(0, Math.exp(v) - .5); let mean, se, qf;
    if (id === 'loglin') { const m = S.lm(t.map(v => [1, v]), z, ['b0', 'b1']), xb = S.mean(t), sx = S.sum(t.map(v => (v - xb) ** 2)); out.coef = m.coef; out.sigma = m.sigma; mean = T.map(v => m.coef[0].est + m.coef[1].est * v); se = T.map(v => m.sigma * Math.sqrt(1 + 1 / n + (v - xb) ** 2 / sx)); qf = p => S.qt(p, n - 2); }
    else { const d = z.slice(1).map((v, i) => v - z[i]); let a = 0, b = 0; for (let i = 1; i < d.length; i++) { a += d[i] * d[i - 1]; b += d[i - 1] ** 2; } const ph = b > 0 ? a / b : 0; let ss = 0; for (let i = 1; i < d.length; i++) ss += (d[i] - ph * d[i - 1]) ** 2; const s2 = ss / (d.length - 1); out.phi = ph; out.sigma = Math.sqrt(s2); mean = z.map((v, i) => i < 2 ? v : z[i - 1] + ph * d[i - 2]); se = z.map(() => out.sigma); let last = z[n - 1], dd = d[d.length - 1], c = 0, V = 0; for (let k = 0; k < h; k++) { dd *= ph; last += dd; c = 1 + ph * c; V += c * c * s2; mean.push(last); se.push(Math.sqrt(V)); } qf = S.qnorm; }
    const u = E.LEVELS.map(p => p === .5 ? 0 : qf(p)); out.line = mean.map(back); out.Q = mean.map((m, i) => u.map(q => back(m + q * se[i]))); return out; }
  const sp = id === 'spline', X = sp ? E.ns(t, o.df || 4, T) : T.map(v => [v]), D = X.map(v => [1, ...v]), names = D[0].map((_, i) => `b${i}`), od = S.glm(D.slice(0, n), y, names, { family: 'poisson' }), over = od.disp > 1; let fam = id === 'poisson' ? 'poisson' : 'nb', m = od; if (fam === 'nb') { if (over) try { m = S.glm(D.slice(0, n), y, names, { family: 'nb' }); } catch (e) { m = od; } if (!(m.theta < 1e4)) { fam = 'poisson'; m = od; } }
  out.family = fam; out.theta = m.theta; out.coef = m.coef; out.aic = id !== 'poisson' && fam === 'poisson' ? od.aic + 2 : m.aic; out.disp = od.disp; const b = m.coef.map(c => c.est), L = chol(m.V), lin = (x, q) => Math.min(25, x.reduce((s, v, i) => s + v * q[i], 0)); out.line = D.map(x => Math.exp(lin(x, b)));
  const sims = D.map(() => new Array(draws)); for (let k = 0; k < draws; k++) { const e = b.map(() => r.normal()), q = b.map((v, i) => v + L[i].reduce((s, l, j) => s + l * e[j], 0)); for (let i = 0; i < D.length; i++) { const mu = Math.exp(lin(D[i], q)); sims[i][k] = fam === 'nb' ? r.nb(mu, m.theta) : r.poisson(mu); } } out.Q = sims.map(levelsOf); return out; };
function chol(A) { const n = A.length, L = A.map(r => r.map(() => 0)); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; L[i][j] = i === j ? Math.sqrt(Math.max(s, 0)) : L[j][j] ? s / L[j][j] : 0; } return L; }
// Made-up epidemics for the statistics page: expected counts in periods 1..n
E.SCENARIO = { grow: ['Growing', (t, n) => 8 * Math.exp(2.6 * t / n)], peak: ['Rising, then falling', (t, n) => 8 + 220 * Math.exp(-.5 * ((t - .55 * n) / (.17 * n)) ** 2)], fall: ['Falling', (t, n) => 180 * Math.exp(-2.4 * t / n)], flat: ['Steady', () => 40] };
if (typeof module !== 'undefined') module.exports = E; root.Epi = E;
})(typeof window !== 'undefined' ? window : globalThis);
