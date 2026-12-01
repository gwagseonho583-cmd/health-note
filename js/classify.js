// 판정 함수 — 화면과 저장소를 모르는 순수 함수만 둔다 (tests.html에서 경계값을 검사한다)
import {
  METRIC, SEVERITY, ALERTS, BP, BP_CLASSES, BP_RANGE, GLUCOSE, HBA1C, BMI, BMI_NORMAL, WAIST,
  HR, TEMP, SPO2, LIPID, LIPID_KEYS, SLEEP, EXERCISE,
} from './ranges.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const round1 = (x) => Math.round(x * 10) / 10;
const fmt1 = (x) => Number(x).toFixed(1);
const trim1 = (x) => (Number.isInteger(Number(x)) ? String(Number(x)) : fmt1(x));

export function ageOf(ctx, now = new Date()) {
  const y = Number(ctx && ctx.birthYear);
  return y ? now.getFullYear() - y : null;
}

export function bmiOf(kg, heightCm) {
  const m = Number(heightCm) / 100;
  if (!kg || !m) return null;
  return kg / (m * m);
}

// 정상 체중 범위(kg, 0.1 단위): BMI 18.5 이상 23 미만
export function normalWeightRange(heightCm) {
  const m = Number(heightCm) / 100;
  if (!m) return null;
  const m2 = m * m;
  const lo = Math.ceil(BMI_NORMAL[0] * m2 * 10 - 1e-9) / 10;
  const hi = (Math.ceil(BMI_NORMAL[1] * m2 * 10 - 1e-9) - 1) / 10;
  return [lo, hi];
}

export function durText(min) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}

export function worstLevel(levels) {
  return levels.reduce((a, b) => (SEVERITY.indexOf(b) > SEVERITY.indexOf(a) ? b : a), 'none');
}

function pickBand(bands, value) {
  for (let i = 0; i < bands.length; i++) if (value < bands[i].lt) return i;
  return bands.length - 1;
}

// 구간 묶음 (없으면 판정하지 않는 항목이거나 프로필이 모자란 경우)
export function bandSet(type, ctx = {}) {
  switch (type) {
    case 'glucose': return GLUCOSE[ctx.tag] || GLUCOSE.other;
    case 'weight': return ctx.heightCm ? BMI : null;
    case 'waist': return WAIST[ctx.sex] || null;
    case 'hr': return HR;
    case 'temp': return TEMP;
    case 'spo2': return SPO2;
    case 'hba1c': return HBA1C;
    case 'sleep': return (ageOf(ctx) ?? 0) >= 65 ? SLEEP.senior : SLEEP.adult;
    default: return null;
  }
}

// 구간과 비교할 값
export function scaleValue(type, v, ctx = {}) {
  switch (type) {
    case 'glucose': return v.mgdl;
    case 'weight': return bmiOf(v.kg, ctx.heightCm);
    case 'waist': return v.cm;
    case 'hr': return v.bpm;
    case 'temp': return v.c;
    case 'spo2': return v.pct;
    case 'hba1c': return v.pct;
    case 'sleep': return v.min;
    default: return null;
  }
}

function missingReason(type, ctx) {
  if (type === 'weight' && !ctx.heightCm) return '키를 입력하면 판정합니다';
  if (type === 'waist' && !ctx.sex) return '성별을 입력하면 판정합니다';
  return '판정 없음';
}

// 구간의 글자 표현: "70–99", "54 미만", "126 이상"
export function rangeText(set, i) {
  const b = set.bands[i];
  if (b.text) return b.text;
  const dec = set.step < 1 ? 1 : 0;
  const f = (x) => Number(x).toFixed(dec);
  const lo = i > 0 ? set.bands[i - 1].lt : null;
  const hi = b.lt;
  if (lo == null) return `${f(hi)} 미만`;
  if (hi === Infinity) return `${f(lo)} 이상`;
  const stepForText = set.step < 1 ? 0.1 : 1;
  return `${f(lo)}–${f(hi - stepForText)}`;
}

function posInSet(set, i, value) {
  const lo = i > 0 ? set.bands[i - 1].lt : set.scale[0];
  const hi = set.bands[i].lt === Infinity ? set.scale[1] : set.bands[i].lt;
  const frac = hi > lo ? clamp01((value - lo) / (hi - lo)) : 0.5;
  return (i + frac) / set.bands.length;
}

function classifyBP(v, ctx) {
  const { sys, dia } = v;
  let key;
  if (sys >= 160 || dia >= 100) key = 'htn2';
  else if (sys >= 140 || dia >= 90) key = 'htn1';
  else if (sys >= 130 || dia >= 80) key = 'pre';
  else if (sys >= 120) key = 'elev';
  else if (sys < 90 || dia < 60) key = 'low';
  else key = 'normal';

  const index = BP_CLASSES.findIndex((c) => c.key === key);
  const cls = BP_CLASSES[index];
  const r = BP_RANGE[key];
  const fs = clamp01((sys - r.sys[0]) / (r.sys[1] - r.sys[0]));
  const fd = clamp01((dia - r.dia[0]) / (r.dia[1] - r.dia[0]));
  let frac;
  if (key === 'low') {
    const parts = [];
    if (sys < 90) parts.push(fs);
    if (dia < 60) parts.push(fd);
    frac = Math.min(...parts);
  } else frac = Math.max(fs, fd);

  const res = { key, label: cls.label, level: cls.level, index, pos: (index + frac) / BP_CLASSES.length, notes: [], ref: !!cls.ref };
  if (sys >= 140 && dia < 90) res.notes.push('수축기만 높은 수축기단독고혈압에 해당합니다.');
  if ((sys >= BP.homeSys || dia >= BP.homeDia) && key !== 'htn1' && key !== 'htn2') {
    res.notes.push('집에서 잰 혈압 기준(135/85 이상)으로는 고혈압 범위입니다.');
  }
  if (key === 'low') res.notes.push('어지럽거나 쓰러질 것 같은 증상이 있으면 진료를 받으세요.');
  if (sys >= BP.crisisSys || dia >= BP.crisisDia) res.alert = ALERTS.bpCrisis;
  const t = ctx.targets && ctx.targets.bp;
  if (t && t.sys && t.dia) res.target = { met: sys < t.sys && dia < t.dia, text: `내 목표 ${t.sys}/${t.dia} 미만` };
  return res;
}

function classifyLipid(v) {
  const parts = [];
  for (const k of LIPID_KEYS) {
    if (v[k] == null || v[k] === '' || Number.isNaN(Number(v[k]))) continue;
    const set = LIPID[k];
    const i = pickBand(set.bands, Number(v[k]));
    const b = set.bands[i];
    parts.push({ field: k, name: set.name, short: set.short, value: Number(v[k]), key: b.key, label: b.label, level: b.level, index: i, pos: posInSet(set, i, Number(v[k])) });
  }
  if (!parts.length) return { key: 'none', label: '판정 없음', level: 'none', notes: [], parts };
  const level = worstLevel(parts.map((p) => p.level));
  const off = parts.filter((p) => p.level !== 'ok');
  const label = off.length ? off.map((p) => `${p.short} ${p.label}`).join(' · ') : '모두 적정·정상 범위';
  return { key: off.length ? 'off' : 'ok', label, level, notes: [], parts };
}

// 판정 결과: { key, label, level, sub?, index?, pos?(0~1, 색 막대 위치), notes[], alert?, target?, ref? }
export function classify(type, v, ctx = {}) {
  if (!v) return { key: 'none', label: '판정 없음', level: 'none', notes: [] };
  if (type === 'bp') return classifyBP(v, ctx);
  if (type === 'lipid') return classifyLipid(v);
  const set = bandSet(type, ctx);
  const value = scaleValue(type, v, ctx);
  if (!set || value == null || Number.isNaN(value)) {
    return { key: 'none', label: missingReason(type, ctx), level: 'none', notes: [] };
  }
  const i = pickBand(set.bands, value);
  const b = set.bands[i];
  const res = { key: b.key, label: b.label, level: b.level, sub: b.sub || '', index: i, pos: posInSet(set, i, value), notes: [], ref: !!set.ref };
  if (type === 'weight') {
    res.bmi = Math.floor(value * 10 + 1e-9) / 10; // 판정과 어긋나지 않게 버림으로 표시
    res.sub = `BMI ${fmt1(res.bmi)}`;
  }
  if (type === 'glucose') {
    if (v.mgdl < 70) res.alert = ALERTS.hypo;
    const t = ctx.targets && ctx.targets.glucose;
    const max = t && (ctx.tag === 'fasting' ? t.fastingMax : ctx.tag === 'post2h' ? t.post2hMax : null);
    if (max) res.target = { met: v.mgdl <= max && v.mgdl >= 70, text: `내 목표 ${max} 이하` };
  }
  if (type === 'spo2' && v.pct < 90) res.alert = ALERTS.spo2;
  return res;
}

// 색 막대 칸 목록 (낮은 쪽 → 높은 쪽)
export function segmentsFor(type, ctx = {}) {
  if (type === 'bp') return BP_CLASSES.map((c) => ({ key: c.key, label: c.label, level: c.level, text: `${c.sys} ${c.op} ${c.dia}` }));
  const set = bandSet(type, ctx);
  if (!set) return null;
  return set.bands.map((b, i) => ({ key: b.key, label: b.label, level: b.level, text: rangeText(set, i) }));
}

// 기준표 (높은 단계가 위에 오도록)
export function tablesFor(type, ctx = {}) {
  if (type === 'bp') {
    return [{ head: ['유형', '수축기', '', '이완기'],
      rows: [...BP_CLASSES].reverse().map((c) => ({ key: c.key, label: c.label + (c.ref ? ' (참고)' : ''), level: c.level, cells: [c.sys, c.op, c.dia] })) }];
  }
  if (type === 'lipid') {
    return LIPID_KEYS.map((k) => {
      const set = LIPID[k];
      return { title: set.name, field: k, head: ['구분', `범위 (${set.unit})`],
        rows: set.bands.map((b, i) => ({ key: b.key, label: b.label, level: b.level, cells: [rangeText(set, i)] })).reverse() };
    });
  }
  if (type === 'glucose' && !ctx.tag) {
    return [['fasting', '공복'], ['post2h', '식후 2시간']].map(([tag, title]) => ({ title, ...tablesFor('glucose', { ...ctx, tag })[0] }));
  }
  if (type === 'waist' && !ctx.sex) {
    return [['M', '남자'], ['F', '여자']].map(([sex, title]) => ({ title, ...tablesFor('waist', { ...ctx, sex })[0] }));
  }
  if (type === 'weight') {
    return [{ head: ['구분', 'BMI (kg/m²)'],
      rows: BMI.bands.map((b, i) => ({ key: b.key, label: b.label, level: b.level, cells: [rangeText(BMI, i)] })).reverse() }];
  }
  const set = bandSet(type, ctx);
  if (!set) return [];
  const unit = type === 'sleep' ? '수면 시간' : `범위 (${set.unit})`;
  return [{ head: ['구분', unit],
    rows: set.bands.map((b, i) => ({ key: b.key, label: b.label + (b.sub ? ` (${b.sub})` : ''), level: b.level, cells: [rangeText(set, i)] })).reverse() }];
}

// 카드에 붙이는 "정상 범위 한 줄"
export function hintFor(type, ctx = {}) {
  switch (type) {
    case 'bp': return '정상 120/80 미만';
    case 'glucose':
      if (ctx.tag === 'fasting') return '공복 정상 70–99';
      if (ctx.tag === 'post2h') return '식후 2시간 정상 70–139';
      return '공복 70–99 · 식후 2시간 139 이하가 정상';
    case 'weight': {
      const r = normalWeightRange(ctx.heightCm);
      return r ? `정상 체중 ${fmt1(r[0])}–${fmt1(r[1])}kg` : '키를 입력하면 정상 체중을 계산합니다';
    }
    case 'waist': return ctx.sex === 'M' ? '정상 90cm 미만' : ctx.sex === 'F' ? '정상 85cm 미만' : '정상 남 90cm · 여 85cm 미만';
    case 'hr': return '안정 시 정상 60–100회/분';
    case 'temp': return '정상 범위 36.0–37.4℃ (참고값)';
    case 'spo2': return '정상 95% 이상';
    case 'hba1c': return '정상 5.7% 미만';
    case 'lipid': return '총콜레스테롤 200 · LDL 130 · 중성지방 150 미만, HDL 40 이상';
    case 'sleep': return `권장 ${((ageOf(ctx) ?? 0) >= 65 ? SLEEP.senior : SLEEP.adult).rec}`;
    case 'exercise': return `권장 주 ${EXERCISE.weeklyMin}분 이상 + 근력 주 ${EXERCISE.strengthDays}일`;
    default: return '';
  }
}

// 값의 글자 표현 (단위 제외)
export function valueText(type, v) {
  switch (type) {
    case 'bp': return `${v.sys}/${v.dia}`;
    case 'glucose': return `${v.mgdl}`;
    case 'weight': return fmt1(v.kg);
    case 'waist': return trim1(v.cm);
    case 'hr': return `${v.bpm}`;
    case 'temp': return fmt1(v.c);
    case 'spo2': return `${v.pct}`;
    case 'hba1c': return fmt1(v.pct);
    case 'lipid': return LIPID_KEYS.filter((k) => v[k] != null).map((k) => `${LIPID[k].short} ${v[k]}`).join(' · ');
    case 'steps': return Number(v.count).toLocaleString('ko-KR');
    case 'exercise': return `${v.min}`;
    case 'sleep': return durText(v.min);
    case 'water': return `${v.ml}`;
    default: return '';
  }
}

export function unitOf(type) {
  return (METRIC[type] && METRIC[type].unit) || '';
}

// 동그라미 안에 넣는 짧은 값: [윗줄, 아랫줄?]
export function shortValue(type, v) {
  switch (type) {
    case 'bp': return [String(v.sys), String(v.dia)];
    case 'lipid': {
      const k = ['ldl', 'tc', 'tg', 'hdl'].find((x) => v[x] != null);
      return k ? [LIPID[k].short === '중성지방' ? 'TG' : LIPID[k].short, String(v[k])] : ['–'];
    }
    case 'steps': return [v.count >= 10000 ? `${round1(v.count / 10000)}만` : String(v.count)];
    case 'sleep': return [`${Math.floor(v.min / 60)}:${String(v.min % 60).padStart(2, '0')}`];
    default: return [valueText(type, v)];
  }
}

// 최근 7일 운동 요약: 유산소 환산 분(고강도 1분 = 중강도 2분), 근력 운동 일수
export function exerciseSummary(records, todayStr, dayList) {
  const days = new Set(dayList);
  let aerobic = 0;
  const strength = new Set();
  for (const r of records) {
    if (r.type !== 'exercise' || !days.has(r.d)) continue;
    if (r.tag === 'strength') strength.add(r.d);
    else aerobic += (r.tag === 'vig' ? 2 : 1) * (Number(r.v.min) || 0);
  }
  return { aerobic, strengthDays: strength.size, aerobicMet: aerobic >= EXERCISE.weeklyMin, strengthMet: strength.size >= EXERCISE.strengthDays };
}
