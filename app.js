// UI only: renders tables and charts from model output, binds inputs, URL hash, CSV export.
import {
  DEFAULTS, SCENARIOS, REGIONS, STAGES, FLAGS, WEEKS, AS_OF_WEEK,
  runModel, applyScenario, diffParams, patchParams, clone, planCSV,
} from './model.js';

// ---------- formatting ----------
const n0 = (x) => Math.round(x).toLocaleString('en-US');
const pc = (x) => (x * 100).toFixed(1) + '%';
const x2 = (x) => (Number.isFinite(x) ? x.toFixed(2) + 'x' : 'n/a');
const usdM = (k) => '$' + (k / 1000).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + 'M';
const usdK = (k) => '$' + n0(k) + 'K';
const RAGTXT = { green: 'Green', amber: 'Amber', red: 'Red', na: 'n/a' };
const ragBadge = (r) => `<span class="rag ${r}">${RAGTXT[r]}</span>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const $ = (s, el = document) => el.querySelector(s);
const joinAnd = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

// ---------- state ----------
let params = clone(DEFAULTS);
let tab = 'overview';
let res = runModel(params);
const TABS = [
  ['overview', 'Overview'], ['forecast', 'Forecast'], ['coverage', 'Coverage'], ['funnel', 'Funnel & win/loss'],
  ['reps', 'Attainment'], ['hygiene', 'Pipeline hygiene'], ['rhythm', 'Operating rhythm'], ['rules', 'Governance rules'], ['method', 'Method'],
];

// ---------- helpers ----------
function table(head, rows, o = {}) {
  const th = head.map((h) => `<th scope="col"${h.startsWith('~') ? ' class="l"' : ''}>${h.replace(/^~/, '')}</th>`).join('');
  const body = rows.map((r) => {
    const cells = Array.isArray(r) ? r : r.cells;
    const cls = Array.isArray(r) ? '' : (r.cls || '');
    return `<tr${cls ? ` class="${cls}"` : ''}>${cells.map((c, i) => (i === 0 ? `<th scope="row" class="l" style="font-weight:500">${c}</th>` : `<td${typeof c === 'string' && c.startsWith('~') ? ' class="l"' : ''}>${typeof c === 'string' ? c.replace(/^~/, '') : c}</td>`)).join('')}</tr>`;
  }).join('');
  return `<div class="tablewrap${o.tall ? ' tall' : ''}"><table>${o.cap ? `<caption>${o.cap}</caption>` : ''}<thead><tr>${th}</tr></thead><tbody>${body}</tbody></table></div>`;
}
const legend = (items) => `<div class="legend">${items.map(([c, t]) => `<span><i class="${c}"></i>${t}</span>`).join('')}</div>`;
const tile = (l, v, s) => `<div class="tile"><span>${l}</span><b>${v}</b><small>${s}</small></div>`;
const card = (title, body, note = '') => `<section class="card"><h2>${title}</h2>${note ? `<p class="note">${note}</p>` : ''}${body}</section>`;

// horizontal bars with optional markers (quota line)
function hbars(items, { classes = ['s0', 's1', 's2'], max, fmt = usdM, marker, markerLabel = '', title = '' } = {}) {
  const W = 640, lw = 150, rw = 70, bw = W - lw - rw, rh = 26;
  const m = max || Math.max(1e-9, ...items.map((i) => Math.max(i.vals.reduce((a, b) => a + b, 0), i.marker || 0)));
  let y = 4, g = '';
  for (const it of items) {
    g += `<text x="${lw - 8}" y="${y + 16}" text-anchor="end">${esc(it.label)}</text>`;
    let x = lw;
    it.vals.forEach((v, k) => { const w = Math.max(0, (v / m) * bw); g += `<rect class="${classes[k]}" x="${x.toFixed(1)}" y="${y + 4}" width="${w.toFixed(1)}" height="16" rx="2"><title>${esc(it.label)}: ${fmt(v)}</title></rect>`; x += w; });
    g += `<text class="mut" x="${(x + 6).toFixed(1)}" y="${y + 16}">${fmt(it.vals.reduce((a, b) => a + b, 0))}</text>`;
    const mk = it.marker != null ? it.marker : marker;
    if (mk != null) { const mx = lw + (mk / m) * bw; g += `<line class="thr" x1="${mx.toFixed(1)}" x2="${mx.toFixed(1)}" y1="${y + 1}" y2="${y + 23}"><title>${markerLabel}: ${fmt(mk)}</title></line>`; }
    y += rh;
  }
  return `<svg class="chart" viewBox="0 0 ${W} ${y + 4}" role="img" aria-label="${title}"><title>${title}</title>${g}</svg>`;
}

function colChart(items, { thresholds = [], max, fmt = x2, title = '', ticks = [0, 1, 2, 3, 4] } = {}) {
  const W = 640, H = 220, l = 44, b = 28, t = 12, pw = W - l - 10, ph = H - b - t;
  const mx = max || Math.max(...ticks, ...items.map((i) => (Number.isFinite(i.v) ? i.v : 0))) * 1.05;
  const yv = (v) => t + ph - (Math.min(v, mx) / mx) * ph;
  let g = '';
  ticks.forEach((v) => { if (v <= mx) g += `<line class="grid-line" x1="${l}" x2="${W - 10}" y1="${yv(v)}" y2="${yv(v)}"/><text class="mut" x="${l - 6}" y="${yv(v) + 4}" text-anchor="end">${fmt(v)}</text>`; });
  thresholds.forEach((th) => { g += `<line class="thr" x1="${l}" x2="${W - 10}" y1="${yv(th.v)}" y2="${yv(th.v)}"/><text class="mut" x="${W - 12}" y="${yv(th.v) - 3}" text-anchor="end">${th.t}</text>`; });
  const bw = pw / items.length;
  items.forEach((it, i) => {
    const v = Number.isFinite(it.v) ? it.v : 0;
    const x = l + i * bw + bw * 0.2, w = bw * 0.6, y = yv(v);
    g += `<rect class="${it.cls || 's0'}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${(t + ph - y).toFixed(1)}" rx="3"><title>${esc(it.label)}: ${fmt(it.v)}</title></rect>`;
    g += `<text x="${(x + w / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle">${fmt(it.v)}</text><text class="mut" x="${(x + w / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle">${esc(it.label)}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}"><title>${title}</title>${g}</svg>`;
}

// ---------- inputs ----------
const fmtIn = (x) => String(Number(x.toPrecision(10)));
const isChanged = (k) => Math.abs(params[k] - DEFAULTS[k]) > 1e-9;
function numIn(k, { scale = 1, step = 'any', label } = {}) {
  return `<input type="number" inputmode="decimal" class="wide ${isChanged(k) ? 'changed' : ''}" data-key="${k}" data-scale="${scale}" step="${step}" min="0" value="${fmtIn(params[k] * scale)}" aria-label="${label}">`;
}
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset || !el.dataset.key) return;
  const v = parseFloat(el.value) / Number(el.dataset.scale || 1);
  if (!Number.isFinite(v) || v < 0) return;
  params[el.dataset.key] = Number(v.toPrecision(12));
  el.classList.toggle('changed', isChanged(el.dataset.key));
  cancelAnimationFrame(update.raf); update.raf = requestAnimationFrame(update);
});

// ---------- shared ----------
function kpis(t) {
  return [
    ['Quota', usdM(t.quota)], ['Closed won', usdM(t.closed)], ['Commit', usdM(t.commit)], ['Governed call', usdM(t.governed)],
    ['Coverage (in qtr)', x2(t.coverage)], ['Pipeline $ flagged', pc(t.hygieneShare)],
  ].map(([l, v]) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join('');
}
const regionRows = () => [...res.regions, res.total];

// ---------- tabs ----------
function overview() {
  const t = res.total;
  const tiles = [
    tile('Governed call', usdM(t.governed), `${pc(t.governed / t.quota)} of quota`),
    tile('Commit / Best case', `${usdM(t.commit)} / ${usdM(t.bestCase)}`, `stage-weighted ${usdM(t.weighted)}`),
    tile('Coverage, rest of quarter', x2(t.coverage), `target ${x2(params.coverageTarget)}`),
    tile('Next-quarter coverage', x2(t.nextCoverage), `target ${x2(params.nextQtrTarget)}`),
    tile('Pace vs typical quarter', pc(t.pace), `week ${AS_OF_WEEK} of ${WEEKS}`),
  ].join('');
  const rows = regionRows().map((r) => ({
    cls: r.region === 'Total' ? 'total' : '',
    cells: [r.region, usdM(r.quota), `${pc(r.pace)} ${ragBadge(r.rag.pace)}`, `${x2(r.coverage)} ${ragBadge(r.rag.coverage)}`, `${x2(r.nextCoverage)} ${ragBadge(r.rag.nextCoverage)}`, `${pc(r.governed / r.quota)} ${ragBadge(r.rag.governed)}`, `${pc(r.hygieneShare)} ${ragBadge(r.rag.hygiene)}`],
  }));
  const asks = readout();
  return `<div class="tiles">${tiles}</div>
  ${card('Executive readout', `<ul class="clean">${asks.map((a) => `<li>${a}</li>`).join('')}</ul>`, 'Generated from the numbers below with fixed rules, so the same data always gives the same readout.')}
  ${card('Region scorecard', table(['~Region', 'Quota', 'Pace', 'Coverage', 'Next qtr', 'Governed / quota', 'Pipeline $ flagged'], rows), 'Thresholds are on the Governance rules tab.')}`;
}

// plain-language readout from fixed rules
function readout() {
  const out = [], t = res.total, p = params;
  out.push(`The governed call is <b>${usdM(t.governed)}</b>, ${pc(t.governed / t.quota)} of quota, between Commit (${usdM(t.commit)}) and Best case (${usdM(t.bestCase)}).`);
  const thin = res.regions.filter((r) => r.rag.coverage === 'red').map((r) => `${r.region} (${x2(r.coverage)})`);
  if (thin.length) out.push(`Coverage for the rest of the quarter is below ${x2(p.coverageAmber)} in ${joinAnd(thin)}: inspect stage 3 and 4 deals there for pull-in, and raise generation now for next quarter.`);
  const messy = res.regions.filter((r) => r.rag.hygiene === 'red').map((r) => `${r.region} (${pc(r.hygieneShare)} of in-quarter $ flagged)`);
  if (messy.length) out.push(`Forecast quality is weakest in ${joinAnd(messy)}; ${res.inspection.length} in-quarter deals are on this week's inspection list.`);
  const behind = res.regions.filter((r) => r.rag.pace !== 'green').map((r) => `${r.region} (${pc(r.pace)} of typical pace)`);
  if (behind.length) out.push(`Behind typical pace: ${joinAnd(behind)}.`);
  if (t.rag.nextCoverage !== 'green') out.push(`Next quarter has ${x2(t.nextCoverage)} coverage against a ${x2(p.nextQtrTarget)} target, so pipeline generation is the planning risk, not this quarter's close.`);
  return out;
}

function forecast() {
  const items = regionRows().map((r) => ({ label: r.region, vals: [r.closed, r.governed - r.closed, Math.max(0, r.bestCase - r.governed)], marker: r.quota }));
  const rows = regionRows().map((r) => ({ cls: r.region === 'Total' ? 'total' : '', cells: [r.region, usdM(r.quota), usdM(r.closed), usdM(r.commit), usdM(r.bestCase), usdM(r.weighted), `${usdM(r.governed)} ${ragBadge(r.rag.governed)}`, pc(r.commitAtRisk)] }));
  return card('Forecast roll-up', legend([['s0', 'Closed won'], ['s1', 'Governed call on open deals'], ['s2', 'Best case above the governed call']]) + hbars(items, { markerLabel: 'Quota', title: 'Forecast by region against quota' }) + '<p class="note">Dashed line: quota.</p>' + table(['~Region', 'Quota', 'Closed won', 'Commit', 'Best case', 'Stage-weighted', 'Governed call', 'Commit $ flagged'], rows),
    `Commit and Best case are the reps' calls. Stage-weighted applies win rates calibrated on the last four quarters. The governed call keeps clean Commit, keeps ${pc(1 - params.haircut)} of flagged Commit and adds ${pc(params.bestCaseUpside)} of clean Best case.`);
}

function coverage() {
  const items = res.regions.map((r) => ({ label: r.region, v: r.coverage, cls: r.rag.coverage === 'green' ? 'green' : r.rag.coverage === 'amber' ? 'amber' : 'red' }));
  const next = res.regions.map((r) => ({ label: r.region, v: r.nextCoverage, cls: r.rag.nextCoverage === 'green' ? 'green' : r.rag.nextCoverage === 'amber' ? 'amber' : 'red' }));
  const rows = regionRows().map((r) => ({ cls: r.region === 'Total' ? 'total' : '', cells: [r.region, usdM(r.remaining), usdM(r.pipeIn), `${x2(r.coverage)} ${ragBadge(r.rag.coverage)}`, usdM(r.pipeNext), `${x2(r.nextCoverage)} ${ragBadge(r.rag.nextCoverage)}`] }));
  return `<div class="grid">${card('Rest of quarter', colChart(items, { thresholds: [{ v: params.coverageTarget, t: 'target' }], title: 'In-quarter coverage by region' }), 'Open pipeline closing this quarter / quota still to book.')}
  ${card('Next quarter', colChart(next, { thresholds: [{ v: params.nextQtrTarget, t: 'target' }], title: 'Next-quarter coverage by region' }), 'Open pipeline closing next quarter / next quarter quota (assumed equal to this quarter).')}</div>
  ${card('Coverage detail', table(['~Region', 'Quota still to book', 'In-qtr pipeline', 'Coverage', 'Next-qtr pipeline', 'Next-qtr coverage'], rows))}`;
}

function funnel() {
  const rows = res.funnel.map((f, i) => [`${i + 1}. ${f.stage}`, n0(f.reached), pc(f.conversion), pc(f.winFromHere), n0(f.openCount), usdM(f.openAmount)]);
  const wl = res.winLoss.map((w) => ({ cls: w.region === 'Total' ? 'total' : '', cells: [w.region, n0(w.deals), n0(w.won), pc(w.winRate), pc(w.winRateValue), '~' + w.topReason] }));
  const reasons = Object.entries(res.winLoss[res.winLoss.length - 1].reasons).sort((a, b) => b[1] - a[1]);
  const rItems = reasons.map(([k, v]) => ({ label: k, vals: [v] }));
  return `${card('Stage funnel and calibrated win rates', table(['~Stage', 'Deals that reached it (last 4 qtrs)', 'Moved to next stage', 'Win rate from here', 'Open deals now', 'Open $ now'], rows), 'Win rate from here = deals that reached the stage and won / deals that reached the stage. These rates drive the stage-weighted forecast.')}
  <div class="grid">${card('Win/loss by region', table(['~Region', 'Closed deals', 'Won', 'Win rate (count)', 'Win rate ($)', '~Top loss reason'], wl))}
  ${card('Loss reasons, all regions', hbars(rItems, { fmt: n0, title: 'Loss reasons' }))}</div>`;
}

function reps() {
  const rows = res.reps.slice().sort((a, b) => b.attainment - a.attainment).map((r) => [r.rep, '~' + r.region, usdK(r.quota), usdK(r.closedWon), pc(r.attainment), pc(r.pace), x2(r.coverage), n0(r.flagged)]);
  const bands = [['Under 25%', 0, 0.25], ['25 to 40%', 0.25, 0.4], ['40 to 55%', 0.4, 0.55], ['55% and over', 0.55, 9]].map(([l, a, b]) => ({ label: l, vals: [res.reps.filter((r) => r.attainment >= a && r.attainment < b).length] }));
  return `<div class="grid">${card('Quarter-to-date attainment', hbars(bands, { fmt: (x) => `${n0(x)} reps`, title: 'Reps by attainment band' }), `Week ${AS_OF_WEEK} of ${WEEKS}; a typical quarter has ${pc(params.bookedBySnapshot)} of quota booked by now.`)}</div>
  ${card('Rep detail', table(['~Rep', '~Region', 'Quota', 'Closed won', 'Attainment', 'Pace vs typical', 'Coverage', 'Flagged deals'], rows, { tall: true }))}`;
}

function hygiene() {
  const fl = Object.entries(res.flagCounts).map(([k, v]) => ({ label: FLAGS[k], vals: [v] }));
  const rows = res.inspection.slice(0, 40).map((d) => [d.id, '~' + esc(d.account), '~' + d.region, d.rep, '~' + STAGES[d.stage - 1], '~' + d.category, usdK(d.amount), `W${d.closeWeek}`, '~' + d.flags.map((f) => FLAGS[f]).join('; ')]);
  return `<div class="grid">${card('Flags across all open deals', hbars(fl, { fmt: n0, title: 'Open deals by hygiene flag' }), 'One deal can carry several flags.')}
  ${card('How the list is ranked', `<p>Each in-quarter deal with a flag gets a risk score: amount x number of flags, x2 for Commit and x1.5 for Best case. The list below is the Wednesday inspection agenda, largest risk first.</p><p class="note">The rules are deterministic on purpose. An AI assistant can draft the follow-up note for each deal from these reasons, but the list itself stays auditable.</p>`)}</div>
  ${card(`Inspection list (${res.inspection.length} deals, top 40 shown)`, table(['~Deal', '~Account', '~Region', 'Rep', '~Stage', '~Category', 'Amount', 'Close', '~Why it is on the list'], rows, { tall: true }))}`;
}

function rhythm() {
  const steps = [
    ['Monday', 'Forecast call', 'Reps update Commit and Best case; managers roll up. Compare the call to the governed call and the stage-weighted view; explain any gap over 5% of quota.'],
    ['Wednesday', 'Pipeline inspection', 'Work the inspection list region by region: fix close dates, add next steps, move early Commit back. Track the flagged share down week over week.'],
    ['Thursday', 'Coverage and generation', 'Review rest-of-quarter and next-quarter coverage; agree pull-in candidates and generation targets with Marketing, Alliances and SE leadership.'],
    ['Friday', 'Exec readout', 'One page: governed call vs quota, risks, asks. Same format every week so changes stand out.'],
  ];
  const rows = steps.map(([d, m, w]) => [d, '~' + m, '~' + w]);
  const sc = regionRows().map((r) => ({ cls: r.region === 'Total' ? 'total' : '', cells: [r.region, ragBadge(r.rag.pace), ragBadge(r.rag.coverage), ragBadge(r.rag.nextCoverage), ragBadge(r.rag.governed), ragBadge(r.rag.hygiene)] }));
  return `${card('Weekly operating rhythm', table(['~Day', '~Meeting', '~What it decides'], rows), 'One cadence for every region; regions can add their own deal reviews on top.')}
  ${card('Scorecard for the Friday readout', table(['~Region', 'Pace', 'Coverage', 'Next qtr', 'Governed call', 'Hygiene'], sc))}`;
}

function rules() {
  const f = (k, label, o = {}) => `<label class="field">${label}${numIn(k, { label, ...o })}</label>`;
  return `${card('Quota and pace', `<div class="fields">${f('quotaPerRep', 'Quota per rep ($K / qtr)', { step: 50 })}${f('bookedBySnapshot', 'Typical share booked by week 7 (%)', { scale: 100, step: 1 })}${f('paceGreen', 'Pace green at (%)', { scale: 100, step: 1 })}${f('paceAmber', 'Pace amber at (%)', { scale: 100, step: 1 })}</div>`)}
  ${card('Coverage', `<div class="fields">${f('coverageTarget', 'In-qtr coverage green at (x)', { step: 0.1 })}${f('coverageAmber', 'In-qtr coverage amber at (x)', { step: 0.1 })}${f('nextQtrTarget', 'Next-qtr coverage green at (x)', { step: 0.1 })}</div>`)}
  ${card('Hygiene and governed call', `<div class="fields">${f('staleDays', 'Stale after (days)', { step: 1 })}${f('maxPushes', 'Flag at pushes', { step: 1 })}${f('haircut', 'Haircut on flagged Commit (%)', { scale: 100, step: 5 })}${f('bestCaseUpside', 'Clean Best case counted (%)', { scale: 100, step: 5 })}${f('hygieneGreen', 'Flagged $ green at or below (%)', { scale: 100, step: 1 })}${f('hygieneAmber', 'Flagged $ amber at or below (%)', { scale: 100, step: 1 })}</div>`, 'Edits recompute every tab and are saved in the page link.')}`;
}

function method() {
  return card('Method', `<dl class="method">
  <dt>Data</dt><dd>A fixed-seed synthetic Majors book for a fictional company: ${res.reps.length} reps in ${REGIONS.length} regions, ${res.deals.length} open deals and 280 closed deals from the last four quarters. Snapshot at the end of week ${AS_OF_WEEK} of ${WEEKS}.</dd>
  <dt>Coverage</dt><dd><pre class="f">in-quarter coverage = open pipeline closing this quarter / (quota - closed won)
next-quarter coverage = open pipeline closing next quarter / quota</pre></dd>
  <dt>Calibrated win rates</dt><dd><pre class="f">win rate from stage s = closed deals that reached s and won / closed deals that reached s</pre></dd>
  <dt>Forecast views</dt><dd><pre class="f">commit         = closed won + open Commit
best case      = commit + open Best case
stage-weighted = closed won + sum(open in-quarter amount x win rate from its stage)
governed call  = closed won + clean Commit + (1 - haircut) x flagged Commit + upside x clean Best case</pre></dd>
  <dt>Hygiene flags</dt><dd>${Object.values(FLAGS).join('; ')}. A past close date counts as this quarter until it is fixed.</dd>
  <dt>Pace</dt><dd><pre class="f">pace = closed won / (quota x typical share booked by this week)</pre></dd>
  <dt>Limits</dt><dd>Deals do not age week to week; this is one snapshot. Next-quarter quota is assumed equal to this quarter. Win rates are by stage only, not by deal size or region.</dd></dl>`);
}

const VIEWS = { overview, forecast, coverage, funnel, reps, hygiene, rhythm, rules, method };

// ---------- render ----------
function renderTabs() {
  $('#tabs').innerHTML = TABS.map(([id, l]) => `<button type="button" role="tab" id="tab-${id}" data-tab="${id}" aria-selected="${id === tab}" tabindex="${id === tab ? 0 : -1}">${l}</button>`).join('');
}
function scenarioMatch() {
  const mine = JSON.stringify(diffParams(params));
  for (const k of Object.keys(SCENARIOS)) if (JSON.stringify(diffParams(applyScenario(k))) === mine) return k;
  return 'custom';
}
function renderScenarioSelect() {
  const sel = $('#scenario');
  if (!sel.options.length) sel.innerHTML = Object.entries(SCENARIOS).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('') + '<option value="custom" disabled>Custom (edited)</option>';
  sel.value = scenarioMatch();
  const n = Object.keys(diffParams(params)).length;
  $('#reset').textContent = n ? `Reset to defaults (${n} edit${n > 1 ? 's' : ''})` : 'Reset to defaults';
}
let lastHash = '';
function writeHash() {
  const d = diffParams(params), u = new URLSearchParams();
  if (tab !== 'overview') u.set('tab', tab);
  if (Object.keys(d).length) u.set('rules', JSON.stringify(d));
  const h = u.toString();
  lastHash = h ? '#' + h : '';
  try { history.replaceState(null, '', lastHash || location.pathname + location.search); } catch { /* sandboxed */ }
}
function readHash() {
  const u = new URLSearchParams(location.hash.replace(/^#/, ''));
  const t = u.get('tab');
  tab = TABS.some(([id]) => id === t) ? t : 'overview';
  let d = {};
  try { d = JSON.parse(u.get('rules') || '{}'); } catch { d = {}; }
  params = patchParams(d && typeof d === 'object' ? d : {});
}
function update() {
  res = runModel(params);
  $('#kpis').innerHTML = kpis(res.total);
  if (tab !== 'rules') $('#panel').innerHTML = VIEWS[tab]();
  renderScenarioSelect(); writeHash();
}
function fullRender() {
  res = runModel(params);
  renderTabs();
  $('#panel').setAttribute('aria-labelledby', `tab-${tab}`);
  $('#panel').innerHTML = VIEWS[tab]();
  $('#kpis').innerHTML = kpis(res.total);
  renderScenarioSelect(); writeHash();
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.id); toast.id = setTimeout(() => t.classList.remove('show'), 2200);
}
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b && b.dataset.tab) { tab = b.dataset.tab; fullRender(); window.scrollTo({ top: 0 }); }
});
$('#scenario').addEventListener('change', (e) => { if (SCENARIOS[e.target.value]) { params = applyScenario(e.target.value); fullRender(); } });
$('#reset').addEventListener('click', () => { params = clone(DEFAULTS); fullRender(); toast('Reset to defaults'); });
$('#export').addEventListener('click', () => { download('revenue-governance.csv', planCSV(res), 'text/csv;charset=utf-8'); toast('CSV downloaded'); });
$('#copylink').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(location.href); toast('Link copied'); } catch { toast('Copy the address bar URL to share this view'); }
});
$('#tabs').addEventListener('keydown', (e) => {
  const i = TABS.findIndex(([id]) => id === tab);
  const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
  if (n == null) return;
  tab = TABS[(n + TABS.length) % TABS.length][0]; fullRender(); $(`#tab-${tab}`).focus();
});
window.addEventListener('hashchange', () => { if (location.hash !== lastHash) { readHash(); fullRender(); } });

const THEMES = ['auto', 'light', 'dark'];
function setTheme(t) {
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
  $('#theme').textContent = `Theme: ${t}`;
  try { localStorage.setItem('mrg-theme', t); } catch { /* storage unavailable */ }
}
$('#theme').addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme') || 'auto';
  setTheme(THEMES[(THEMES.indexOf(cur) + 1) % 3]);
});
let saved = 'auto';
try { saved = localStorage.getItem('mrg-theme') || 'auto'; } catch { /* ignore */ }
setTheme(THEMES.includes(saved) ? saved : 'auto');

readHash();
fullRender();
