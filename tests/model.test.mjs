import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULTS, SCENARIOS, REGIONS, DATA, generateData, runModel, applyScenario, calibrate,
  diffParams, patchParams, planCSV, rag, flagDeal,
} from '../model.js';

const k = (x) => Math.round(x);
const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;

const EXPECT = {
  base: { quota: 53040, closed: 20507, commit: 38142, bestCase: 67761, weighted: 57192, governed: 44621, coverage: 2.53, nextCoverage: 1.38, pace: 1.02, hygiene: 0.219, commitAtRisk: 0.213, inspection: 42 },
  'slip-risk': { quota: 53040, closed: 20507, commit: 34380, bestCase: 63999, weighted: 54517, governed: 42740, coverage: 2.42, nextCoverage: 1.45, pace: 1.02, hygiene: 0.182, commitAtRisk: 0, inspection: 33 },
  'strict-rules': { quota: 53040, closed: 20507, commit: 38142, bestCase: 67761, weighted: 57192, governed: 38955, coverage: 2.53, nextCoverage: 1.38, pace: 1.02, hygiene: 0.412, commitAtRisk: 0.405, inspection: 69 },
  'quota-raise': { quota: 58344, closed: 20507, commit: 38142, bestCase: 67761, weighted: 57192, governed: 44621, coverage: 2.18, nextCoverage: 1.26, pace: 0.92, hygiene: 0.219, commitAtRisk: 0.213, inspection: 42 },
};

for (const [name, e] of Object.entries(EXPECT)) {
  test(`headline numbers: ${name}`, () => {
    const r = runModel(applyScenario(name));
    const t = r.total;
    assert.equal(k(t.quota), e.quota);
    assert.equal(t.closed, e.closed);
    assert.equal(k(t.commit), e.commit);
    assert.equal(k(t.bestCase), e.bestCase);
    assert.equal(k(t.weighted), e.weighted);
    assert.equal(k(t.governed), e.governed);
    assert.equal(r2(t.coverage), e.coverage);
    assert.equal(r2(t.nextCoverage), e.nextCoverage);
    assert.equal(r2(t.pace), e.pace);
    assert.equal(r3(t.hygieneShare), e.hygiene);
    assert.equal(r3(t.commitAtRisk), e.commitAtRisk);
    assert.equal(r.inspection.length, e.inspection);
  });
}

test('data is deterministic for a seed and changes with the seed', () => {
  assert.deepEqual(generateData(20261203), DATA);
  assert.notDeepEqual(generateData(7).deals.slice(0, 5), DATA.deals.slice(0, 5));
});

test('forecast views are ordered: closed <= commit <= best case, governed between closed and best case', () => {
  for (const name of Object.keys(SCENARIOS)) {
    const r = runModel(applyScenario(name));
    for (const t of [...r.regions, r.total]) {
      assert.ok(t.closed <= t.commit + 1e-9, `${name} ${t.region}`);
      assert.ok(t.commit <= t.bestCase + 1e-9, `${name} ${t.region}`);
      assert.ok(t.governed >= t.closed - 1e-9 && t.governed <= t.bestCase + 1e-9, `${name} ${t.region}`);
    }
  }
});

test('regions add up to the total', () => {
  const r = runModel(DEFAULTS);
  for (const key of ['quota', 'closed', 'commit', 'bestCase', 'weighted', 'governed', 'pipeIn', 'pipeNext', 'openDeals']) {
    const s = r.regions.reduce((a, t) => a + t[key], 0);
    assert.ok(Math.abs(s - r.total[key]) < 1e-6, key);
  }
  assert.equal(r.regions.length, REGIONS.length);
});

test('calibrated win rates rise with stage and stay between 0 and 1', () => {
  const w = calibrate(DATA.history);
  assert.equal(w.length, 6);
  for (let i = 0; i < 6; i++) assert.ok(w[i] > 0 && w[i] < 1);
  for (let i = 1; i < 6; i++) assert.ok(w[i] > w[i - 1]);
  const won = DATA.history.filter((h) => h.won).length;
  assert.equal(r3(w[0]), r3(won / DATA.history.length));
});

test('hygiene flags follow the rules', () => {
  const base = { closeWeek: 10, pushes: 0, nextStep: true, lastActivityDays: 3, category: 'Commit', stage: 5 };
  assert.deepEqual(flagDeal(base, DEFAULTS), []);
  assert.deepEqual(flagDeal({ ...base, closeWeek: 3 }, DEFAULTS), ['pastClose']);
  assert.deepEqual(flagDeal({ ...base, pushes: 2 }, DEFAULTS), ['pushed']);
  assert.deepEqual(flagDeal({ ...base, nextStep: false }, DEFAULTS), ['noNextStep']);
  assert.deepEqual(flagDeal({ ...base, lastActivityDays: 22 }, DEFAULTS), ['stale']);
  assert.deepEqual(flagDeal({ ...base, stage: 3 }, DEFAULTS), ['earlyCommit']);
  assert.deepEqual(flagDeal({ ...base, lastActivityDays: 22 }, { ...DEFAULTS, staleDays: 30 }), []);
});

test('inspection list holds only flagged in-quarter deals, ranked by risk', () => {
  const r = runModel(DEFAULTS);
  assert.ok(r.inspection.length > 0);
  for (const d of r.inspection) assert.ok(d.flags.length > 0 && d.inQtr);
  for (let i = 1; i < r.inspection.length; i++) assert.ok(r.inspection[i - 1].risk >= r.inspection[i].risk);
});

test('a bigger haircut lowers the governed call and nothing else', () => {
  const a = runModel(DEFAULTS).total, b = runModel({ ...DEFAULTS, haircut: 0.9 }).total;
  assert.ok(b.governed < a.governed);
  assert.equal(b.commit, a.commit);
  assert.equal(b.weighted, a.weighted);
});

test('rag thresholds', () => {
  assert.equal(rag(3.1, 3, 2.5), 'green');
  assert.equal(rag(2.6, 3, 2.5), 'amber');
  assert.equal(rag(2.0, 3, 2.5), 'red');
  assert.equal(rag(0.05, 0.1, 0.2, true), 'green');
  assert.equal(rag(0.3, 0.1, 0.2, true), 'red');
  assert.equal(rag(NaN, 1, 0), 'na');
});

test('scenario diff and patch round-trip, junk is ignored', () => {
  for (const name of Object.keys(SCENARIOS)) {
    const p = applyScenario(name);
    assert.deepEqual(patchParams(diffParams(p)), p);
  }
  const p = patchParams({ haircut: 0.6, nonsense: 5, staleDays: -3, maxPushes: 'x' });
  assert.equal(p.haircut, 0.6);
  assert.equal(p.staleDays, DEFAULTS.staleDays);
  assert.equal(p.maxPushes, DEFAULTS.maxPushes);
  assert.ok(!('nonsense' in p));
});

test('CSV export has both sections and one row per inspected deal', () => {
  const r = runModel(DEFAULTS);
  const csv = planCSV(r);
  assert.match(csv, /Section: region scorecard/);
  assert.match(csv, /Section: inspection list/);
  const lines = csv.trim().split('\n');
  const start = lines.findIndex((l) => l.startsWith('deal,'));
  assert.equal(lines.length - start - 1, r.inspection.length);
});
