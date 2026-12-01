// 다이어트 주사 계산 — 화면·저장소와 무관한 순수 함수 (tests.js에서 검사한다)
import { SHOT_DRUGS, SHOT_SITES } from './ranges.js';
import { localDate, addDays, dayDiff } from './util.js';

export const SHOT_DRUG = Object.fromEntries(SHOT_DRUGS.map((d) => [d.id, d]));
export const SHOT_SITE = Object.fromEntries(SHOT_SITES.map((s) => [s.id, s]));

const HOUR = 3600000;
const DAY = 86400000;
const round1 = (x) => Math.round(x * 10) / 10;

export const doseText = (dose) => `${dose}mg`;

export function shotName(shot) {
  const d = SHOT_DRUG[shot.drug];
  return `${d ? d.name : shot.drug} ${doseText(shot.dose)}`;
}

export const siteLabel = (id) => (SHOT_SITE[id] ? SHOT_SITE[id].label : '');

// ── 예상 체내 용량 ──────────────────────────────────────────────────
// 한 칸짜리 모형: 주사한 약이 일정한 빠르기로 흡수되고(ka), 반감기에 맞춰 빠져나간다(ke).
// ke는 허가사항의 반감기에서 구하고, ka는 "맞은 뒤 peakH 시간에 최고치"가 되도록 맞춘다.
const rateCache = new Map();
function rates(drug) {
  if (rateCache.has(drug.id)) return rateCache.get(drug.id);
  const ke = Math.LN2 / drug.halfLifeH;
  const tmax = (ka) => Math.log(ka / ke) / (ka - ke);
  let lo = ke * 1.0001;
  let hi = ke * 5000;
  for (let i = 0; i < 80; i++) {
    const mid = Math.sqrt(lo * hi);
    if (tmax(mid) > drug.peakH) lo = mid; // 최고치가 너무 늦다 → 더 빨리 흡수
    else hi = mid;
  }
  const r = { ke, ka: Math.sqrt(lo * hi) };
  rateCache.set(drug.id, r);
  return r;
}

// 주사 한 번(dose mg)이 hours 시간 뒤 몸에 남긴 양(mg)
export function amountAfter(drug, dose, hours) {
  if (!(hours > 0)) return 0;
  const { ke, ka } = rates(drug);
  return dose * (ka / (ka - ke)) * (Math.exp(-ke * hours) - Math.exp(-ka * hours));
}

// ts 시점에 몸에 남아 있는 양(같은 약의 주사만 더한다)
export function levelAt(shots, drugId, ts) {
  const drug = SHOT_DRUG[drugId];
  if (!drug) return 0;
  let sum = 0;
  for (const s of shots) {
    if (s.drug === drugId && s.ts <= ts) sum += amountAfter(drug, s.dose, (ts - s.ts) / HOUR);
  }
  return sum;
}

// 그래프용 점 목록: stepH 시간 간격 + 주사 시각(꺾이는 곳) + 끝점
export function levelSeries(shots, drugId, t0, t1, stepH = 3) {
  const times = new Set();
  for (let t = t0; t < t1; t += stepH * HOUR) times.add(t);
  times.add(t1);
  for (const s of shots) if (s.drug === drugId && s.ts > t0 && s.ts < t1) times.add(s.ts);
  return [...times].sort((a, b) => a - b).map((t) => ({ t, y: levelAt(shots, drugId, t) }));
}

// D-3 / D-DAY / D+2 (다음 주사일 기준)
export function ddayText(dday) {
  if (dday === 0) return 'D-DAY';
  return dday < 0 ? `D${dday}` : `D+${dday}`;
}

// 가장 최근 주사를 기준으로 한 요약. shots는 시간순(옛것 → 새것).
export function shotSummary(shots, now) {
  if (!shots.length) return null;
  const last = shots[shots.length - 1];
  const drug = SHOT_DRUG[last.drug];
  if (!drug) return null;
  const today = localDate(now);
  const nextD = addDays(last.d, drug.intervalDays);
  const level = levelAt(shots, last.drug, now);
  // 마지막 주사 뒤의 최고치 (최고치는 맞은 뒤 며칠 안에 온다)
  let peak = level;
  const end = Math.min(now, last.ts + 14 * DAY);
  for (let t = last.ts; t <= end; t += HOUR) peak = Math.max(peak, levelAt(shots, last.drug, t));
  return {
    last,
    drug,
    nextD,
    dday: dayDiff(today, nextD), // 음수: 남음 · 0: 오늘 · 양수: 지남
    daysSince: dayDiff(today, last.d),
    level,
    peak,
    pctOfPeak: peak > 0 ? Math.round((level / peak) * 100) : 0,
    rising: (now - last.ts) / HOUR < drug.peakH,
  };
}

// 같은 약·같은 용량이 이어진 기간끼리 묶는다(2주 넘게 쉬면 새 묶음). 최근 묶음이 먼저.
export function shotGroups(shots) {
  const groups = [];
  for (const s of shots) {
    const g = groups[groups.length - 1];
    const prev = g ? g.items[g.items.length - 1] : null;
    if (g && g.drug === s.drug && g.dose === s.dose && s.ts - prev.ts <= 14 * DAY + 12 * HOUR) g.items.push(s);
    else groups.push({ drug: s.drug, dose: s.dose, items: [s] });
  }
  return groups.reverse().map((g) => ({
    drug: g.drug,
    dose: g.dose,
    from: g.items[0].d,
    to: g.items[g.items.length - 1].d,
    items: [...g.items].reverse(),
  }));
}

// 남은 주사 횟수: 넣어 둔 횟수에서, 그 뒤에 「남은 횟수에서 빼기」로 기록한 주사 수를 뺀다
export function stockLeft(prefs, shots) {
  if (prefs.stockCount == null) return null;
  const since = prefs.stockSince || 0;
  const used = shots.filter((s) => s.useStock && (s.createdAt || 0) >= since).length;
  return Math.max(0, prefs.stockCount - used);
}

// 체중 변화 요약. weights: [{ ts, kg }] 시간순.
export function weightProgress(weights, shots, prefs) {
  if (!weights.length) return null;
  const cur = weights[weights.length - 1].kg;
  let start = prefs.startKg;
  let startAuto = false;
  if (start == null) {
    // 첫 주사를 맞기 전 마지막 체중, 없으면 가장 처음 잰 체중
    const first = shots[0];
    const before = first ? weights.filter((w) => w.ts <= first.ts + DAY) : [];
    start = (before.length ? before[before.length - 1] : weights[0]).kg;
    startAuto = true;
  }
  const goal = prefs.goalKg == null ? null : prefs.goalKg;
  const out = { start, startAuto, cur, goal, change: round1(cur - start), left: null, pct: null };
  if (goal != null) {
    out.left = round1(cur - goal);
    if (start > goal) out.pct = Math.max(0, Math.min(1, (start - cur) / (start - goal)));
  }
  return out;
}
