// Pure ES module (no DOM). Majors revenue governance model for a fictional company.
// All data is synthetic and generated from a fixed seed. Money is in $K unless noted.

export const REGIONS = ['East', 'Central', 'West', 'Financial Services'];
export const STAGES = ['Discover', 'Qualify', 'Technical validation', 'Business case', 'Negotiate', 'Contracting'];
export const CATEGORIES = ['Commit', 'Best Case', 'Pipeline'];
export const WEEKS = 13;
export const AS_OF_WEEK = 7; // the dataset is a snapshot taken at the end of week 7 of the quarter

export const FLAGS = {
  pastClose: 'Close date has passed',
  pushed: 'Close date pushed repeatedly',
  noNextStep: 'No next step recorded',
  stale: 'No activity recently',
  earlyCommit: 'In Commit before Business case',
};

export const DEFAULTS = {
  quotaPerRep: 2400,      // $K per rep per quarter, before each rep's quota factor
  coverageTarget: 3.0,    // in-quarter pipeline / remaining quota, green at or above
  coverageAmber: 2.5,     // amber at or above, red below
  nextQtrTarget: 2.0,     // next-quarter pipeline / next-quarter quota, green at or above
  bookedBySnapshot: 0.38, // share of quota a typical quarter has booked by end of week 7 (back-loaded)
  paceGreen: 0.95,        // closed won vs typical pace, green at or above
  paceAmber: 0.8,
  hygieneGreen: 0.10,     // share of in-quarter open $ with any flag, green at or below
  hygieneAmber: 0.20,
  staleDays: 21,          // no activity for more than this many days flags a deal
  maxPushes: 2,           // pushed this many times or more flags a deal
  haircut: 0.5,           // governed call keeps (1 - haircut) of a flagged Commit deal
  bestCaseUpside: 0.35,   // governed call adds this share of clean Best Case
  slipFlaggedCommit: 0,   // 1 = scenario: every flagged Commit deal slips to next quarter
};

export const SCENARIOS = {
  base: { label: 'Base', patch: {} },
  'slip-risk': { label: 'Slip risk: flagged Commit slips', patch: { slipFlaggedCommit: 1 } },
  'strict-rules': { label: 'Stricter hygiene rules', patch: { staleDays: 14, maxPushes: 1, haircut: 0.7 } },
  'quota-raise': { label: 'Quota +10%', patch: { quotaPerRep: 2640 } },
};

// ---------- synthetic data ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const PROFILE = {
  East: { reps: 6, pipe: 1.0, size: 1.0, risk: 0.08, adv: 0.0, won: 0.40 },
  Central: { reps: 5, pipe: 0.7, size: 0.9, risk: 0.10, adv: 0.02, won: 0.46 },
  West: { reps: 6, pipe: 1.15, size: 1.0, risk: 0.30, adv: -0.04, won: 0.36 },
  'Financial Services': { reps: 5, pipe: 0.9, size: 1.6, risk: 0.16, adv: 0.0, won: 0.33 },
};
const W1 = ['Harbor', 'Summit', 'Granite', 'Beacon', 'Cedar', 'Atlas', 'Meridian', 'Northstar', 'Bluewater', 'Ironwood', 'Lakeside', 'Redline', 'Silverpine', 'Crescent', 'Pioneer', 'Keystone'];
const W2 = ['Logistics', 'Health', 'Retail', 'Bank', 'Insurance', 'Energy', 'Media', 'Foods', 'Motors', 'Telecom', 'Pharma', 'Capital', 'Airlines', 'Systems'];
const ADV = [0.55, 0.6, 0.62, 0.7, 0.82, 0.88]; // historical chance of moving past each stage
const LOSS = ['No decision', 'Competitor', 'Budget', 'Timing', 'Product gap'];

export function generateData(seed = 20261203) {
  const rnd = mulberry32(seed);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const reps = [], deals = [], history = [];
  let id = 1;
  for (const region of REGIONS) {
    const p = PROFILE[region];
    for (let i = 1; i <= p.reps; i++) {
      const rep = `${region === 'Financial Services' ? 'FS' : region[0]}${i}`;
      const quotaFactor = Math.round((0.85 + rnd() * 0.3) * 100) / 100;
      const closedWon = Math.round(2400 * quotaFactor * (p.won - 0.12 + rnd() * 0.24));
      reps.push({ rep, region, quotaFactor, closedWon });
      const n = Math.round((11 + rnd() * 7) * p.pipe);
      for (let k = 0; k < n; k++) {
        const r = rnd();
        const stage = r < 0.22 ? 1 : r < 0.42 ? 2 : r < 0.6 ? 3 : r < 0.76 ? 4 : r < 0.9 ? 5 : 6;
        const amount = Math.round(480 * p.size * (0.25 + rnd() * rnd() * 3));
        const risky = rnd() < p.risk;
        let closeWeek;
        if (risky && rnd() < 0.45) closeWeek = 1 + Math.floor(rnd() * (AS_OF_WEEK - 1)); // already past
        else {
          const inQtr = rnd() < 0.16 + stage * 0.1;
          closeWeek = inQtr ? AS_OF_WEEK + 1 + Math.floor(rnd() * (WEEKS - AS_OF_WEEK)) : WEEKS + 1 + Math.floor(rnd() * WEEKS);
        }
        let category = 'Pipeline';
        const c = rnd();
        if (closeWeek <= WEEKS) {
          if (stage >= 5) category = c < 0.62 ? 'Commit' : 'Best Case';
          else if (stage === 4) category = c < 0.12 ? 'Commit' : c < 0.75 ? 'Best Case' : 'Pipeline';
          else if (stage === 3) category = risky && c < 0.5 ? 'Commit' : c < 0.45 ? 'Best Case' : 'Pipeline';
        }
        deals.push({
          id: `D-${String(id++).padStart(4, '0')}`,
          account: `${pick(W1)} ${pick(W2)}`,
          rep, region, stage, amount, closeWeek, category,
          pushes: risky ? 1 + Math.floor(rnd() * 3) : (rnd() < 0.15 ? 1 : 0),
          nextStep: !(risky ? rnd() < 0.55 : rnd() < 0.04),
          lastActivityDays: risky ? 15 + Math.floor(rnd() * 30) : 1 + Math.floor(rnd() * 16),
        });
      }
    }
    // last four quarters of closed deals: how far each got, and how it ended
    for (let k = 0; k < 70; k++) {
      let maxStage = 1;
      while (maxStage <= 6 && rnd() < Math.min(0.97, ADV[maxStage - 1] + p.adv)) maxStage++;
      const won = maxStage > 6;
      history.push({
        region, won, maxStage: Math.min(maxStage, 6),
        amount: Math.round(380 * p.size * (0.25 + rnd() * rnd() * 3)),
        reason: won ? '' : (region === 'West' && rnd() < 0.3 ? 'No decision' : pick(LOSS)),
      });
    }
  }
  return { reps, deals, history };
}
export const DATA = generateData();

// ---------- helpers ----------
export const clone = (o) => JSON.parse(JSON.stringify(o));
const sum = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0);
export function rag(v, green, amber, lowerIsBetter = false) {
  if (!Number.isFinite(v)) return 'na';
  if (lowerIsBetter) return v <= green ? 'green' : v <= amber ? 'amber' : 'red';
  return v >= green ? 'green' : v >= amber ? 'amber' : 'red';
}
export function applyScenario(name) {
  const s = SCENARIOS[name] || SCENARIOS.base;
  return { ...clone(DEFAULTS), ...s.patch };
}
export function diffParams(p) {
  const d = {};
  for (const k of Object.keys(DEFAULTS)) if (Math.abs(p[k] - DEFAULTS[k]) > 1e-9) d[k] = p[k];
  return d;
}
export function patchParams(d) {
  const p = clone(DEFAULTS);
  for (const [k, v] of Object.entries(d || {})) if (k in DEFAULTS && Number.isFinite(Number(v)) && Number(v) >= 0) p[k] = Number(v);
  return p;
}

// stage-to-win rates calibrated on history: won among deals that reached a stage / deals that reached it
export function calibrate(history) {
  return STAGES.map((_, i) => {
    const reached = history.filter((h) => h.maxStage >= i + 1);
    return reached.length ? reached.filter((h) => h.won).length / reached.length : 0;
  });
}

export function flagDeal(d, p) {
  const f = [];
  if (d.closeWeek < AS_OF_WEEK + 1) f.push('pastClose');
  if (d.pushes >= p.maxPushes) f.push('pushed');
  if (!d.nextStep) f.push('noNextStep');
  if (d.lastActivityDays > p.staleDays) f.push('stale');
  if (d.category === 'Commit' && d.stage < 4) f.push('earlyCommit');
  return f;
}

// ---------- the model ----------
export function runModel(p, data = DATA) {
  const win = calibrate(data.history);
  const deals = data.deals.map((d) => {
    const flags = flagDeal(d, p);
    let { closeWeek, category } = d;
    // a past-close deal still open is treated as closing this quarter until it is fixed
    if (p.slipFlaggedCommit && category === 'Commit' && flags.length) { closeWeek = WEEKS + 1; category = 'Pipeline'; }
    const inQtr = closeWeek <= WEEKS;
    const weighted = d.amount * win[d.stage - 1];
    let governed = 0;
    if (inQtr && category === 'Commit') governed = flags.length ? d.amount * (1 - p.haircut) : d.amount;
    if (inQtr && category === 'Best Case' && !flags.length) governed = d.amount * p.bestCaseUpside;
    const risk = d.amount * flags.length * (category === 'Commit' ? 2 : category === 'Best Case' ? 1.5 : 1);
    return { ...d, closeWeek, category, inQtr, flags, weighted, governed, risk };
  });
  const reps = data.reps.map((r) => ({ ...r, quota: p.quotaPerRep * r.quotaFactor }));

  function roll(region) {
    const R = region ? reps.filter((r) => r.region === region) : reps;
    const D = region ? deals.filter((d) => d.region === region) : deals;
    const quota = sum(R, (r) => r.quota);
    const closed = sum(R, (r) => r.closedWon);
    const inQ = D.filter((d) => d.inQtr);
    const nextQ = D.filter((d) => !d.inQtr);
    const commitOpen = sum(inQ.filter((d) => d.category === 'Commit'), (d) => d.amount);
    const bestOpen = sum(inQ.filter((d) => d.category === 'Best Case'), (d) => d.amount);
    const pipeIn = sum(inQ, (d) => d.amount);
    const pipeNext = sum(nextQ, (d) => d.amount);
    const flaggedIn = sum(inQ.filter((d) => d.flags.length), (d) => d.amount);
    const commitFlagged = sum(inQ.filter((d) => d.category === 'Commit' && d.flags.length), (d) => d.amount);
    const remaining = Math.max(0, quota - closed);
    const t = {
      region: region || 'Total', reps: R.length, quota, closed, remaining,
      commit: closed + commitOpen,
      bestCase: closed + commitOpen + bestOpen,
      weighted: closed + sum(inQ, (d) => d.weighted),
      governed: closed + sum(inQ, (d) => d.governed),
      pipeIn, pipeNext, openDeals: D.length, inQtrDeals: inQ.length,
      coverage: remaining > 0 ? pipeIn / remaining : Infinity,
      nextCoverage: quota > 0 ? pipeNext / quota : 0,
      pace: quota > 0 ? closed / (quota * p.bookedBySnapshot) : 0,
      attainment: quota > 0 ? closed / quota : 0,
      hygieneShare: pipeIn > 0 ? flaggedIn / pipeIn : 0,
      commitAtRisk: commitOpen > 0 ? commitFlagged / commitOpen : 0,
      flaggedDeals: D.filter((d) => d.flags.length).length,
    };
    t.rag = {
      coverage: rag(t.coverage, p.coverageTarget, p.coverageAmber),
      nextCoverage: rag(t.nextCoverage, p.nextQtrTarget, p.nextQtrTarget * 0.75),
      pace: rag(t.pace, p.paceGreen, p.paceAmber),
      governed: rag(t.governed / t.quota, 0.95, 0.85),
      hygiene: rag(t.hygieneShare, p.hygieneGreen, p.hygieneAmber, true),
    };
    return t;
  }
  const regions = REGIONS.map(roll);
  const total = roll(null);

  // funnel, win/loss from history
  const H = data.history;
  const funnel = STAGES.map((s, i) => {
    const reached = H.filter((h) => h.maxStage >= i + 1).length;
    const next = i < 5 ? H.filter((h) => h.maxStage >= i + 2).length : H.filter((h) => h.won).length;
    const open = deals.filter((d) => d.stage === i + 1);
    return { stage: s, reached, conversion: reached ? next / reached : 0, winFromHere: win[i], openCount: open.length, openAmount: sum(open, (d) => d.amount) };
  });
  const winLoss = [...REGIONS, null].map((region) => {
    const h = region ? H.filter((x) => x.region === region) : H;
    const won = h.filter((x) => x.won);
    const lost = h.filter((x) => !x.won);
    const reasons = {};
    for (const x of lost) reasons[x.reason] = (reasons[x.reason] || 0) + 1;
    const top = Object.entries(reasons).sort((a, b) => b[1] - a[1])[0] || ['', 0];
    return { region: region || 'Total', deals: h.length, won: won.length, winRate: h.length ? won.length / h.length : 0, winRateValue: sum(h, (x) => x.amount) ? sum(won, (x) => x.amount) / sum(h, (x) => x.amount) : 0, reasons, topReason: top[0] };
  });

  const repRows = reps.map((r) => {
    const D = deals.filter((d) => d.rep === r.rep);
    const pipeIn = sum(D.filter((d) => d.inQtr), (d) => d.amount);
    const remaining = Math.max(0, r.quota - r.closedWon);
    return { ...r, attainment: r.closedWon / r.quota, pace: r.closedWon / (r.quota * p.bookedBySnapshot), coverage: remaining > 0 ? pipeIn / remaining : Infinity, flagged: D.filter((d) => d.flags.length).length };
  });

  const inspection = deals.filter((d) => d.flags.length && d.inQtr).sort((a, b) => b.risk - a.risk);
  const flagCounts = Object.fromEntries(Object.keys(FLAGS).map((k) => [k, deals.filter((d) => d.flags.includes(k)).length]));

  return { params: p, calibration: win, deals, regions, total, funnel, winLoss, reps: repRows, inspection, flagCounts };
}

// ---------- export ----------
function csvCell(v) { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
export function planCSV(res) {
  const lines = [];
  const row = (a) => lines.push(a.map(csvCell).join(','));
  row(['Section: region scorecard ($K)']);
  row(['region', 'quota', 'closed_won', 'commit', 'best_case', 'stage_weighted', 'governed_call', 'coverage_in_qtr', 'next_qtr_coverage', 'pace', 'flagged_share']);
  for (const t of [...res.regions, res.total]) row([t.region, t.quota.toFixed(0), t.closed, t.commit.toFixed(0), t.bestCase.toFixed(0), t.weighted.toFixed(0), t.governed.toFixed(0), Number.isFinite(t.coverage) ? t.coverage.toFixed(2) : 'n/a', t.nextCoverage.toFixed(2), t.pace.toFixed(2), t.hygieneShare.toFixed(3)]);
  row([]);
  row(['Section: inspection list']);
  row(['deal', 'account', 'region', 'rep', 'stage', 'category', 'amount_k', 'close_week', 'flags']);
  for (const d of res.inspection) row([d.id, d.account, d.region, d.rep, STAGES[d.stage - 1], d.category, d.amount, d.closeWeek, d.flags.map((f) => FLAGS[f]).join('; ')]);
  return lines.join('\n') + '\n';
}
