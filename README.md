# EpiModelConcepts

Learn epidemic models in the browser by changing them. Each result is explained in words, with the R code that gives the same answer.

**Open: https://rajsubediresearch.github.io/epimodelconcepts/**

| Page | What it covers |
|---|---|
| Concepts | R₀ and Rₜ, herd immunity, generation time and serial interval, growth and doubling time, choosing a kind of model, glossary, sources |
| SIR and SEIR | SI, SIR, SEIR, births and deaths, waning immunity, vaccination |
| Growth curves | Exponential, GGM, logistic, GLM, Richards, GRM and Gompertz. Fitting, forecasting, bootstrap intervals, and how much data the estimates need |
| Statistical models | Poisson, negative binomial, log-linear, ARIMA and spline models fitted to the same simulated counts, with forecasts scored against held-back data |

All data are simulated, so the right answer is known. For your own data see [StatFitForecast](https://rajsubediresearch.github.io/StatFitForecast/) and [GrowthFit.jl](https://github.com/rajsubediresearch/GrowthFit.jl).

## Run it locally

Open `index.html`. There is no build step and nothing to install.

`js/epi.js` holds the calculations, `js/stats.js` the regression code (shared with [BioStat Explorer](https://github.com/rajsubediresearch/biostat-explorer)), `js/rcode.js` the R code shown on the pages, and one script per page draws the rest.

## Tests

`node tests/run.js` compares 531 numbers with R (deSolve, `glm`, `glm.nb`, `lm`, `arima`) and checks known results, such as the final size of an epidemic. After changing a calculation:

```
node tests/run.js --emit
Rscript tests/make_reference.R
node tests/run.js
```

## Citation and licence

Subedi RK. EpiModelConcepts. Zenodo. https://doi.org/10.5281/zenodo.20138553

MIT. Charts use [Plotly.js](https://plotly.com/javascript/) (MIT, in `js/vendor/`).
