# MBA-Engineering-AI-Value-Case

An evidence-tagged value case for engineering AI use cases.

Enter a use case and see what it is worth, how much of that rests on measurement and how much on assumption, which input could break it, and the adoption level at which it breaks even.

**Status: v0.2.1.** Calculation engine and interface. The prioritizer and Monte Carlo are planned (see below). All example data is invented.

## What makes it different

- Every input is tagged **Measured** (source, date, sample size), **Assumed** (rationale and a low / base / high range) or **Strategic** (never counted in money).
- Saved time is not money. A **realization factor** converts it, and you must enter it. There is no default.
- Time saved is net of the time spent checking AI output.
- Results come as base, stress floor and upside, plus a ranked sensitivity list and a break-even adoption level.

## Open it

Double-click `index.html`. It is one self-contained file with the styles, scripts and example data inside, so it works straight from your computer, from a phone, or from GitHub Pages. Cases are kept in your browser only. Use **Download JSON** to keep a copy and **Import JSON** to load one.

## Change it

The readable source is in `src/`. After editing it, run `npm run build` to regenerate `index.html`. The checks fail if `index.html` is out of date.

## Run the checks

```
npm test
```

Requires Node 20 or later. No dependencies.

## Use the engine

```js
import { summarize } from './src/engine.js';
import data from './data/example-cases.json' with { type: 'json' };
const result = summarize(data.cases[0]);
```

## Roadmap

- v1: published page (the interface, sensitivity chart, break-even and export are built)
- v1.1: use-case prioritizer with rank stability, Monte Carlo

## Limits

This is a decision aid, not a forecast. See `docs/METHOD.md` for the formulas, conventions and limits. The NPV, payback and lifecycle-cost formulas are checked against a published engineering source. The rest of the method is this project's own and is labeled that way.
