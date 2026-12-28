(function () {
'use strict';
const E = window.Epi, U = window.UI, { $, num, pct } = U;
const a = { R0: 3, sus: 1, eff: .9 }; U.sliders($('#rs'), [{ k: 'R0', label: 'R₀', min: .5, max: 20, step: .1 }, { k: 'sus', label: 'Share still susceptible (0 to 1)', min: 0, max: 1, step: .01 }, { k: 'eff', label: 'Vaccine effectiveness (0 to 1)', min: .1, max: 1, step: .01 }], a, U.later(rn));
function rn() { const R = a.R0 * a.sus, h = a.R0 > 1 ? 1 - 1 / a.R0 : null, c = h && h / a.eff; $('#rout').innerHTML = U.numbers([['Rₜ = R₀ × susceptible share', num(R), Math.abs(R - 1) < .005 ? 'steady' : R > 1 ? 'infections grow' : 'infections fall'], ['Herd immunity threshold', h ? pct(h) : 'none', h ? '1 − 1/R₀' : 'R₀ is not above 1'], ['Vaccine coverage needed', c == null || h == null ? 'none' : c > 1 ? 'over 100%' : pct(c), c > 1 ? 'not enough on its own' : '']]); }
const g = { r: .1, mean: 7, sd: 4 }; U.sliders($('#gs'), [{ k: 'r', label: 'Growth rate r, per day', min: -.2, max: .5, step: .005 }, { k: 'mean', label: 'Mean generation time, days', min: 1, max: 25, step: .5 }, { k: 'sd', label: 'SD of the generation time, days', min: 0, max: 20, step: .5 }], g, U.later(gr));
function gr() { const R = E.RfromGrowth.gamma(g.r, g.mean, g.sd); $('#gout').innerHTML = U.numbers([[g.r < 0 ? 'Halving time' : 'Doubling time', g.r ? `${num(Math.log(2) / Math.abs(g.r))} days` : 'none', 'ln 2 / r'], ['Change per week', `${g.r >= 0 ? '+' : ''}${num(100 * (Math.exp(7 * g.r) - 1))}%`], ['Reproduction number', num(R), 'gamma-shaped generation time'], ['If all had the same generation time', num(Math.exp(g.r * g.mean)), 'exp(rT)'], ['If SD equalled the mean', num(E.RfromGrowth.sir(g.r, g.mean)), '1 + rT, as in the SIR model']]); }
rn(); gr();
})();
