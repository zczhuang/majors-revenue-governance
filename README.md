# Majors Revenue Governance Cockpit

**One weekly view of an enterprise sales theater: how much pipeline covers the rest of the quarter and the next, what the forecast really is once deal hygiene is accounted for, where win rates and attainment stand, and which deals to inspect this week.**

**Live demo:** https://zczhuang.github.io/majors-revenue-governance/

> All data is synthetic; the company "Alder Data Cloud" is fictional.

## The problem

Alder Data Cloud's US Majors team sells large, multi-quarter deals through four regions. Every week leadership asks the same questions: will we make the quarter, is there enough pipeline for next quarter, and can we trust the reps' Commit? The answers usually live in four places (a forecast sheet, a pipeline dashboard, a win/loss deck and someone's list of stale deals), each with its own math.

This cockpit is the single frame for the weekly operating rhythm. It reads one snapshot of the book (reps, quotas, open deals, last four quarters of closed deals), applies one set of governance rules, and produces the scorecard, the forecast range, the coverage view and the inspection list from the same numbers.

## What it answers

- What is the governed forecast call, and how far is it from the reps' Commit and Best case?
- Is in-quarter pipeline enough to cover the quota still to book, by region? And next quarter?
- Are we on pace against a typical back-loaded quarter, by region and by rep?
- What are the stage-to-win rates over the last four quarters, and why do we lose?
- Which in-quarter deals carry hygiene risk (past close dates, repeated pushes, no next step, no recent activity, early Commit), ranked by how much they could move the number?
- What changes if flagged Commit slips, if the hygiene rules get stricter, or if quota goes up 10%?

## Method

`snapshot -> hygiene flags -> calibrated win rates -> forecast views -> coverage and pace -> RAG scorecard -> inspection list and readout`

1. **Hygiene flags.** Each open deal is checked against five rules: close date already passed, pushed 2 or more times, no next step, no activity for more than 21 days, or in Commit before the Business case stage. Thresholds are editable.
2. **Calibrated win rates.** For each stage, `won / reached` across the last four quarters of closed deals. Defaults: 10%, 19%, 33%, 49%, 68% and 88% from Discover through Contracting.
3. **Forecast views.**
   - Commit = closed won + open Commit.
   - Best case = Commit + open Best case.
   - Stage-weighted = closed won + each in-quarter deal x its calibrated win rate.
   - **Governed call** = closed won + clean Commit + 50% of flagged Commit + 35% of clean Best case.
4. **Coverage and pace.**
   - In-quarter coverage = in-quarter pipeline / (quota - closed won), green at 3.0x and amber at 2.5x.
   - Next-quarter coverage = next-quarter pipeline / quota, green at 2.0x.
   - Pace = closed won / (quota x the share a typical quarter has booked by week 7, 38%).
5. **Scorecard.** Pace, coverage, next-quarter coverage, governed call vs quota, and the flagged share of in-quarter pipeline get a RAG status by region and in total, shown as text and color.
6. **Inspection list and readout.** Flagged in-quarter deals are ranked by `amount x flags`, weighted x2 for Commit and x1.5 for Best case. A plain-language readout is generated from fixed rules, so the same data always gives the same words. An AI assistant can draft the follow-up for each deal from the listed reasons, while the list itself stays auditable.

The Method tab in the app restates every formula.

## Weekly operating rhythm

| Day | Meeting | What it decides |
|---|---|---|
| Monday | Forecast call | Commit and Best case roll-up. Any gap of more than 5% of quota between the call and the governed call gets explained. |
| Wednesday | Pipeline inspection | Work the inspection list region by region. Track the flagged share down week over week. |
| Thursday | Coverage and generation | Pull-in candidates and next-quarter generation targets with Marketing, Alliances and SE leadership. |
| Friday | Exec readout | One page: governed call vs quota, risks and asks, in the same format every week. |

## Results at defaults

Money in $M, at the snapshot taken at the end of week 7 of 13.

| Region | Quota | Closed won | Pace | Commit | Governed call | Best case | Coverage, in qtr | Coverage, next qtr | Pipeline $ flagged |
|---|---|---|---|---|---|---|---|---|---|
| East | 14.2 | 5.7 | 106% | 12.4 | 15.7 | 23.2 | 3.05x | 1.68x | 10% |
| Central | 12.5 | 5.3 | 111% | 6.3 | 6.9 | 8.2 | 1.68x | 0.69x | 11% |
| West | 14.9 | 5.9 | 105% | 10.0 | 11.0 | 19.0 | 2.45x | 1.24x | 39% |
| Financial Services | 11.5 | 3.6 | 83% | 9.5 | 11.1 | 17.4 | 2.85x | 1.96x | 26% |
| **Total** | **53.0** | **20.5** | **102%** | **38.1** | **44.6** | **67.8** | **2.53x** | **1.38x** | **22%** |

What it shows:

- **Central** is ahead of pace but has the thinnest pipeline. Its problem is the rest of this quarter and all of next, not the deals in hand.
- **West** is on pace, but 39% of its in-quarter pipeline is flagged, so its Commit is the least reliable.
- **Financial Services** is behind pace, with large deals concentrated late in the quarter.
- For the theater as a whole, next-quarter coverage (1.38x against 2.0x) is the planning risk.

Scenarios on the same data:

| Scenario | Commit | Governed call | Coverage, in qtr | Inspection list |
|---|---|---|---|---|
| Base | 38.1 | 44.6 | 2.53x | 42 deals |
| Slip risk: flagged Commit slips | 34.4 | 42.7 | 2.42x | 33 deals |
| Stricter hygiene rules (14 days, 1 push, 70% haircut) | 38.1 | 39.0 | 2.53x | 69 deals |
| Quota +10% | 38.1 | 44.6 | 2.18x | 42 deals |

## How to run

There are no dependencies, no build step and no network calls.

```bash
# Open the app (ES modules need http, not file://)
python3 -m http.server 8000      # then visit http://localhost:8000

# Run the model tests (Node 22, built-ins only)
node --test tests/*.test.mjs     # or: npm test
```

In the app:

- Edit any governance rule and every tab recomputes.
- **Reset to defaults** clears all edits.
- **Copy link** shares the exact view, because edits live in the URL hash.
- **Export CSV** downloads the region scorecard and the inspection list.

## Repo layout

```
index.html            tabs: Overview, Forecast, Coverage, Funnel & win/loss, Attainment,
                      Pipeline hygiene, Operating rhythm, Governance rules, Method
app.js                UI only: tables, inline SVG charts, inputs, URL hash, CSV download
model.js              pure ES module (no DOM): seeded synthetic data, DEFAULTS, SCENARIOS,
                      runModel, calibrate, flagDeal, planCSV
styles.css            CSS variables, light/dark via prefers-color-scheme plus a theme toggle
data/                 CSV copies of the synthetic data and default rules (reference only)
tests/model.test.mjs  node:test: headline numbers for all four scenarios plus invariants
package.json          scripts only; no dependencies
LICENSE  .gitignore  .nojekyll
```

## Model limits

- This is one snapshot: deals do not age from week to week.
- Next-quarter quota is assumed to equal this quarter's.
- Win rates vary by stage only, not by deal size, region or product.
- Typical pace is one input, not a fitted curve.

## Data and license

All data is synthetic and generated from a fixed seed; the company "Alder Data Cloud" is fictional. No real company data or internal terms are used.

Author: Stuart Chuang

Released under the MIT License (see [LICENSE](LICENSE)).
