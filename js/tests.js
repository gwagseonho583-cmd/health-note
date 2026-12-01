// 판정 경계값 테스트 — tests.html에서 연다
import { classify, normalWeightRange, exerciseSummary, tablesFor, rangeText, bandSet } from './classify.js';

const results = [];
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  results.push({ name, ok, got, want });
}
const key = (type, v, ctx) => classify(type, v, ctx).key;

// 혈압 (대한고혈압학회 2022)
for (const [s, d, want] of [
  [119, 79, 'normal'], [120, 79, 'elev'], [129, 79, 'elev'], [129, 80, 'pre'], [130, 70, 'pre'],
  [139, 89, 'pre'], [140, 89, 'htn1'], [139, 90, 'htn1'], [159, 99, 'htn1'], [160, 80, 'htn2'],
  [150, 100, 'htn2'], [89, 70, 'low'], [100, 59, 'low'], [90, 60, 'normal'], [85, 95, 'htn1'],
]) eq(`혈압 ${s}/${d}`, key('bp', { sys: s, dia: d }), want);
eq('혈압 180/100 경고', !!classify('bp', { sys: 180, dia: 100 }).alert, true);
eq('혈압 150/120 경고', !!classify('bp', { sys: 150, dia: 120 }).alert, true);
eq('혈압 179/119 경고 없음', !!classify('bp', { sys: 179, dia: 119 }).alert, false);
eq('혈압 135/79 가정혈압 안내', classify('bp', { sys: 135, dia: 79 }).notes.some((n) => n.includes('135/85')), true);
eq('혈압 134/84 가정혈압 안내 없음', classify('bp', { sys: 134, dia: 84 }).notes.some((n) => n.includes('135/85')), false);
eq('혈압 150/85 수축기단독', classify('bp', { sys: 150, dia: 85 }).notes.some((n) => n.includes('수축기단독')), true);
eq('혈압 목표 달성', classify('bp', { sys: 128, dia: 78 }, { targets: { bp: { sys: 130, dia: 80 } } }).target.met, true);
eq('혈압 목표 초과', classify('bp', { sys: 130, dia: 78 }, { targets: { bp: { sys: 130, dia: 80 } } }).target.met, false);
eq('혈압 표식 위치 0~1', (() => { const p = classify('bp', { sys: 138, dia: 93 }).pos; return p > 4 / 6 && p < 5 / 6; })(), true);

// 혈당 (대한당뇨병학회)
for (const [g, want] of [[53, 'hypo2'], [54, 'hypo1'], [69, 'hypo1'], [70, 'normal'], [99, 'normal'], [100, 'ifg'], [125, 'ifg'], [126, 'dm']]) {
  eq(`공복혈당 ${g}`, key('glucose', { mgdl: g }, { tag: 'fasting' }), want);
}
for (const [g, want] of [[69, 'hypo1'], [139, 'normal'], [140, 'igt'], [199, 'igt'], [200, 'dm']]) {
  eq(`식후 2시간 ${g}`, key('glucose', { mgdl: g }, { tag: 'post2h' }), want);
}
eq('그 외 시간 150', key('glucose', { mgdl: 150 }, { tag: 'other' }), 'na');
eq('그 외 시간 200', key('glucose', { mgdl: 200 }, { tag: 'other' }), 'dm');
eq('혈당 69 경고', !!classify('glucose', { mgdl: 69 }, { tag: 'fasting' }).alert, true);
eq('혈당 70 경고 없음', !!classify('glucose', { mgdl: 70 }, { tag: 'fasting' }).alert, false);

// 당화혈색소
for (const [a, want] of [[5.6, 'normal'], [5.7, 'pre'], [6.4, 'pre'], [6.5, 'dm'], [5 + 7 / 10, 'pre'], [6 + 5 / 10, 'dm']]) {
  eq(`당화혈색소 ${a}`, key('hba1c', { pct: a }), want);
}

// 체중·BMI (대한비만학회) — 키 170cm
const H = { heightCm: 170 };
for (const [kg, want] of [[53.4, 'under'], [53.5, 'normal'], [66.4, 'normal'], [66.5, 'pre'], [72.2, 'pre'], [72.3, 'ob1'], [86.6, 'ob1'], [86.8, 'ob2'], [101.1, 'ob2'], [101.2, 'ob3']]) {
  eq(`체중 ${kg}kg (170cm)`, key('weight', { kg }, H), want);
}
eq('정상 체중 범위 170cm', normalWeightRange(170), [53.5, 66.4]);
eq('정상 체중 범위 160cm', normalWeightRange(160), [47.4, 58.8]);
eq('체중 키 없음', key('weight', { kg: 70 }, {}), 'none');
eq('BMI 표시는 버림', classify('weight', { kg: 66.4 }, H).bmi, 22.9);

// 허리둘레
eq('허리 남 89.5', key('waist', { cm: 89.5 }, { sex: 'M' }), 'normal');
eq('허리 남 90', key('waist', { cm: 90 }, { sex: 'M' }), 'abd');
eq('허리 여 84.5', key('waist', { cm: 84.5 }, { sex: 'F' }), 'normal');
eq('허리 여 85', key('waist', { cm: 85 }, { sex: 'F' }), 'abd');
eq('허리 성별 없음', key('waist', { cm: 85 }, {}), 'none');

// 심박수·체온·산소포화도
for (const [b, want] of [[59, 'slow'], [60, 'normal'], [100, 'normal'], [101, 'fast']]) eq(`심박수 ${b}`, key('hr', { bpm: b }), want);
for (const [c, want] of [[35.9, 'low'], [36.0, 'normal'], [37.4, 'normal'], [37.5, 'mild'], [37.9, 'mild'], [38.0, 'fever'], [37 + 5 / 10, 'mild']]) {
  eq(`체온 ${c}`, key('temp', { c }), want);
}
for (const [p, want] of [[95, 'normal'], [94, 'lowish'], [90, 'lowish'], [89, 'verylow']]) eq(`산소포화도 ${p}`, key('spo2', { pct: p }), want);
eq('산소포화도 89 경고', !!classify('spo2', { pct: 89 }).alert, true);

// 콜레스테롤 (한국지질·동맥경화학회 5판)
const part = (field, value) => classify('lipid', { [field]: value }).parts[0].label;
for (const [v, want] of [[199, '적정'], [200, '경계'], [239, '경계'], [240, '높음']]) eq(`총콜레스테롤 ${v}`, part('tc', v), want);
for (const [v, want] of [[99, '적정'], [100, '정상'], [129, '정상'], [130, '경계'], [159, '경계'], [160, '높음'], [189, '높음'], [190, '매우 높음']]) eq(`LDL ${v}`, part('ldl', v), want);
for (const [v, want] of [[39, '낮음'], [40, '보통'], [59, '보통'], [60, '높음(좋음)']]) eq(`HDL ${v}`, part('hdl', v), want);
for (const [v, want] of [[149, '적정'], [150, '경계'], [199, '경계'], [200, '높음'], [499, '높음'], [500, '매우 높음']]) eq(`중성지방 ${v}`, part('tg', v), want);
eq('콜레스테롤 종합 단계', classify('lipid', { tc: 190, ldl: 165, hdl: 55, tg: 120 }).level, 'high');
eq('콜레스테롤 모두 정상', classify('lipid', { tc: 190, ldl: 110, hdl: 55, tg: 120 }).level, 'ok');
eq('콜레스테롤 HDL 낮음', classify('lipid', { hdl: 35 }).level, 'high');

// 수면 (미국수면재단)
const yr = new Date().getFullYear();
for (const [m, want] of [[419, 'short'], [420, 'ok'], [540, 'ok'], [541, 'long']]) eq(`수면 성인 ${m}분`, key('sleep', { min: m }, { birthYear: yr - 40 }), want);
for (const [m, want] of [[480, 'ok'], [481, 'long']]) eq(`수면 65세 이상 ${m}분`, key('sleep', { min: m }, { birthYear: yr - 70 }), want);

// 운동 요약
const days = ['2026-12-01', '2026-12-02'];
const ex = exerciseSummary([
  { type: 'exercise', d: '2026-12-01', tag: 'mod', v: { min: 60 } },
  { type: 'exercise', d: '2026-12-02', tag: 'vig', v: { min: 45 } },
  { type: 'exercise', d: '2026-12-02', tag: 'strength', v: { min: 30 } },
  { type: 'exercise', d: '2026-11-20', tag: 'mod', v: { min: 500 } },
], '2026-12-02', days);
eq('운동 유산소 환산', ex.aerobic, 150);
eq('운동 근력 일수', ex.strengthDays, 1);
eq('운동 유산소 달성', ex.aerobicMet, true);

// 기준표 글자
eq('공복 구간 글자', GLTEXT('fasting'), ['54 미만', '54–69', '70–99', '100–125', '126 이상']);
eq('체온 구간 글자', (() => { const s = bandSet('temp'); return s.bands.map((_, i) => rangeText(s, i)); })(), ['36.0 미만', '36.0–37.4', '37.5–37.9', '38.0 이상']);
eq('혈압 표 줄 수', tablesFor('bp')[0].rows.length, 6);
function GLTEXT(tag) { const s = bandSet('glucose', { tag }); return s.bands.map((_, i) => rangeText(s, i)); }

// 결과 표시
const fails = results.filter((r) => !r.ok);
const summary = document.getElementById('summary');
summary.textContent = fails.length
  ? `실패 ${fails.length}건 / 전체 ${results.length}건`
  : `전체 ${results.length}건 통과`;
summary.dataset.result = fails.length ? 'fail' : 'pass';
const list = document.getElementById('list');
for (const r of [...fails, ...results.filter((x) => x.ok)]) {
  const li = document.createElement('li');
  li.textContent = `${r.ok ? '통과' : '실패'} · ${r.name}${r.ok ? '' : ` → 결과 ${JSON.stringify(r.got)}, 기대 ${JSON.stringify(r.want)}`}`;
  if (!r.ok) li.className = 'fail';
  list.append(li);
}
