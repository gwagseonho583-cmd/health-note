// 판정 경계값 테스트 — tests.html에서 연다
import { classify, normalWeightRange, exerciseSummary, tablesFor, rangeText, bandSet } from './classify.js';
import { SHOT_DRUG, amountAfter, levelAt, levelSeries, shotSummary, shotGroups, stockLeft, weightProgress, ddayText } from './shot.js';
import { dueAlarms, nextAlarms } from './alarm.js';
import { createStepDetector } from './pedometer.js';
import { resolveItems, sanitizeBackup } from './db.js';
import { buildMedAlarmICS, buildShotAlarmICS } from './backup.js';
import { localDate } from './util.js';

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

// ── 항목 켜고 끄기 · 순서 ──
eq('항목: 저장한 것이 없으면 기본 순서로 모두 켬', resolveItems(undefined, ['a', 'b', 'c']), [{ id: 'a', shown: true }, { id: 'b', shown: true }, { id: 'c', shown: true }]);
eq('항목: 순서와 숨김 적용, 새 항목은 뒤에', resolveItems({ order: ['c', 'a'], hidden: ['a'] }, ['a', 'b', 'c']), [{ id: 'c', shown: true }, { id: 'a', shown: false }, { id: 'b', shown: true }]);
eq('항목: 모르는 이름·중복은 버림', resolveItems({ order: ['x', 'b', 'b'], hidden: ['x'] }, ['a', 'b']), [{ id: 'b', shown: true }, { id: 'a', shown: true }]);

// ── 다이어트 주사 (반감기: 마운자로 약 5일, 위고비 약 1주 — 허가사항) ──
const HOUR = 3600000;
const DAY = 86400000;
const MJ = SHOT_DRUG.mounjaro;
const WG = SHOT_DRUG.wegovy;
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const peakHour = (drug) => { let best = 0; let bestH = 0; for (let hr = 1; hr <= 300; hr++) { const v = amountAfter(drug, 1, hr); if (v > best) { best = v; bestH = hr; } } return [bestH, best]; };
eq('주사: 맞은 순간은 0', amountAfter(MJ, 5, 0), 0);
eq('주사: 마운자로는 5일마다 절반', near(amountAfter(MJ, 5, 480) / amountAfter(MJ, 5, 360), 0.5, 0.001), true);
eq('주사: 위고비는 7일마다 절반', near(amountAfter(WG, 1, 720) / amountAfter(WG, 1, 552), 0.5, 0.001), true);
eq('주사: 마운자로 최고치는 하루쯤', peakHour(MJ)[0], 24);
eq('주사: 위고비 최고치는 이틀쯤', peakHour(WG)[0], 48);
eq('주사: 최고치는 맞은 양보다 작다', peakHour(MJ)[1] > 0.8 && peakHour(MJ)[1] < 1, true);
const day = (mo, d, hh = 17, mm = 50) => new Date(2026, mo - 1, d, hh, mm).getTime();
const mk = (ts, dose, extra) => ({ id: String(ts), ts, d: localDate(ts), drug: 'mounjaro', dose, site: '', ...extra });
const two = [mk(day(11, 14), 5), mk(day(11, 21), 5)];
eq('주사: 여러 번 맞은 양은 더한다', near(levelAt(two, 'mounjaro', day(11, 22)), amountAfter(MJ, 5, 8 * 24) + amountAfter(MJ, 5, 24), 1e-9), true);
eq('주사: 다른 약은 더하지 않는다', levelAt([...two, { ...mk(day(11, 20), 1), drug: 'wegovy' }], 'mounjaro', day(11, 22)) === levelAt(two, 'mounjaro', day(11, 22)), true);
eq('주사: 아직 안 맞은 주사는 세지 않는다', levelAt(two, 'mounjaro', day(11, 14) - HOUR), 0);
const ser = levelSeries(two, 'mounjaro', day(11, 13), day(12, 1), 3);
eq('주사 그래프: 시간순이고 주사 시각·끝점을 포함', ser.every((p, i) => !i || p.t > ser[i - 1].t) && ser.some((p) => p.t === day(11, 21)) && ser[ser.length - 1].t === day(12, 1), true);
const sum1 = shotSummary(two, day(11, 25, 9, 0));
eq('주사: 다음 주사일은 7일 뒤', sum1.nextD, '2026-11-28');
eq('주사: 사흘 전', ddayText(sum1.dday), 'D-3');
eq('주사: 맞는 날', ddayText(shotSummary(two, day(11, 28, 8, 0)).dday), 'D-DAY');
eq('주사: 4일 지남', ddayText(shotSummary(two, day(12, 2, 5, 30)).dday), 'D+4');
eq('주사: 최고치 대비 비율', sum1.pctOfPeak > 40 && sum1.pctOfPeak < 100, true);
eq('주사: 맞은 지 3시간이면 올라가는 중', shotSummary(two, day(11, 21) + 3 * HOUR).rising, true);
eq('주사: 사흘 뒤에는 내려가는 중', sum1.rising, false);
eq('주사: 기록이 없으면 요약 없음', shotSummary([], Date.now()), null);
const hist = [mk(day(8, 26), 2.5), mk(day(9, 2), 2.5), mk(day(9, 9), 2.5), mk(day(9, 16), 2.5), mk(day(10, 2), 5), mk(day(10, 9), 5), mk(day(10, 16), 5), mk(day(10, 24), 5), ...two];
eq('주사 묶음: 용량이 바뀌거나 2주 넘게 쉬면 나눈다', shotGroups(hist).map((g) => [g.dose, g.from, g.to, g.items.length]),
  [[5, '2026-11-14', '2026-11-21', 2], [5, '2026-10-02', '2026-10-24', 4], [2.5, '2026-08-26', '2026-09-16', 4]]);
eq('주사 묶음: 묶음 안은 최근 것부터', shotGroups(two)[0].items.map((s) => s.d), ['2026-11-21', '2026-11-14']);
eq('남은 횟수: 세지 않음', stockLeft({ stockCount: null }, hist), null);
eq('남은 횟수: 횟수를 넣은 뒤에 뺀 것만 센다', stockLeft({ stockCount: 4, stockSince: 1000 }, [{ useStock: true, createdAt: 500 }, { useStock: true, createdAt: 2000 }, { useStock: false, createdAt: 3000 }]), 3);
eq('남은 횟수: 0 아래로 내려가지 않는다', stockLeft({ stockCount: 1, stockSince: 0 }, [{ useStock: true, createdAt: 1 }, { useStock: true, createdAt: 2 }]), 0);
const ws = [{ ts: day(8, 20), kg: 98.7 }, { ts: day(9, 30), kg: 97.3 }, { ts: day(10, 14), kg: 95.1 }];
const wp = weightProgress(ws, hist, { startKg: null, goalKg: 60 });
eq('체중: 시작은 첫 주사 전 체중, 변화·남은 양', [wp.start, wp.startAuto, wp.cur, wp.change, wp.left, Math.round(wp.pct * 1000)], [98.7, true, 95.1, -3.6, 35.1, 93]);
eq('체중: 시작 체중을 직접 정한 경우', weightProgress(ws, hist, { startKg: 100, goalKg: null }).change, -4.9);
eq('체중: 목표가 없으면 비율 없음', weightProgress(ws, hist, { startKg: null, goalKg: null }).pct, null);
eq('체중: 기록이 없으면 요약 없음', weightProgress([], hist, { startKg: null, goalKg: 60 }), null);

// ── 알람 (정한 시각부터 1시간 동안 울린다) ──
const SLOTS4 = [['morning', '아침'], ['noon', '점심'], ['evening', '저녁'], ['bed', '취침 전']];
const CFG = { on: true, times: { morning: '08:00', noon: '12:30', evening: '18:30', bed: '22:00' } };
const MEDS = [
  { id: 'm1', name: '혈압약', dose: '1알', slots: ['morning', 'evening'], active: true },
  { id: 'm2', name: '비타민', dose: '', slots: ['morning'], active: true, alarm: false },
  { id: 'm3', name: '끊은 약', dose: '', slots: ['morning'], active: false },
];
const at = (hh, mm) => new Date(2026, 11, 2, hh, mm).getTime();
const due = (now, extra = {}) => dueAlarms({ now, cfg: CFG, slots: SLOTS4, meds: MEDS, isTaken: () => false, shot: null, ...extra });
const KEY = 'med|2026-12-02|morning';
eq('알람: 시각 전에는 울리지 않는다', due(at(7, 59)).length, 0);
eq('알람: 정각에 울리고, 알람 끈 약·끊은 약은 뺀다', due(at(8, 0)).map((a) => [a.key, a.lines, a.medIds]), [[KEY, ['혈압약 1알'], ['m1']]]);
eq('알람: 59분 뒤에 앱을 열어도 울린다', due(at(8, 59)).length, 1);
eq('알람: 1시간이 지나면 울리지 않는다', due(at(9, 0)).length, 0);
eq('알람: 먹었다고 체크했으면 울리지 않는다', due(at(8, 5), { isTaken: (d, id, slot) => d === '2026-12-02' && id === 'm1' && slot === 'morning' }).length, 0);
eq('알람: 끈 알람은 다시 울리지 않는다', due(at(8, 5), { ack: { [KEY]: { done: true } } }).length, 0);
eq('알람: 10분 뒤 다시 — 아직', due(at(8, 10), { ack: { [KEY]: { until: at(8, 15) } } }).length, 0);
eq('알람: 10분 뒤 다시 — 때가 됨', due(at(8, 15), { ack: { [KEY]: { until: at(8, 15) } } }).length, 1);
eq('알람: 미룬 뒤 30분 넘게 닫혀 있었으면 울리지 않는다', due(at(8, 46), { ack: { [KEY]: { until: at(8, 15) } } }).length, 0);
eq('알람: 전체를 끄면 울리지 않는다', dueAlarms({ now: at(8, 0), cfg: { ...CFG, on: false }, slots: SLOTS4, meds: MEDS, isTaken: () => false, shot: null }).length, 0);
const shotOn = (nextD) => ({ on: true, time: '09:00', nextD, name: '마운자로 5mg' });
eq('알람: 주사 맞는 날', due(at(9, 5), { meds: [], shot: shotOn('2026-12-02') }).map((a) => [a.kind, a.title]), [['shot', '오늘은 주사 맞는 날입니다']]);
eq('알람: 주사 전날은 울리지 않는다', due(at(9, 5), { meds: [], shot: shotOn('2026-12-03') }).length, 0);
eq('알람: 주사일이 4일 지남', due(at(9, 5), { meds: [], shot: shotOn('2026-11-28') }).map((a) => a.title), ['주사 맞는 날이 4일 지났습니다']);
eq('알람: 주사일이 8일 지나면 그만 알린다', due(at(9, 5), { meds: [], shot: shotOn('2026-11-24') }).length, 0);
eq('알람: 주사 알람을 끄면 울리지 않는다', due(at(9, 5), { meds: [], shot: { ...shotOn('2026-12-02'), on: false } }).length, 0);
eq('다음 알람: 시간순', nextAlarms({ now: at(10, 0), cfg: CFG, slots: SLOTS4, meds: MEDS, shot: shotOn('2026-12-05') }).map((a) => a.text), ['저녁 약', '아침 약', '저녁 약', '마운자로 5mg 주사']);

// ── 걸음 검출 (가짜 신호: 중력 9.81 + 걸을 때의 흔들림) ──
function simulate(signal, seconds, hz = 60) {
  const det = createStepDetector();
  let steps = 0;
  for (let i = 0; i <= seconds * hz; i++) steps += det.push(signal(i / hz), (i * 1000) / hz);
  return steps;
}
const wave = (hz, amp) => (t) => 9.81 + amp * Math.sin(2 * Math.PI * hz * t);
eq('걸음: 보통 걸음(1초에 1.8보) 30초 → 54보 안팎', near(simulate(wave(1.8, 2.5), 30), 54, 3), true);
eq('걸음: 느린 걸음(1초에 1.2보) 30초 → 36보 안팎', near(simulate(wave(1.2, 1.5), 30), 36, 3), true);
eq('걸음: 빠른 걸음(1초에 2.6보) 20초 → 52보 안팎', near(simulate(wave(2.6, 4), 20), 52, 3), true);
eq('걸음: 센서가 느려도(1초에 20번) 센다', near(simulate(wave(1.8, 2.5), 30, 20), 54, 4), true);
eq('걸음: 가만히 두면 0보', simulate(wave(7, 0.15), 30), 0);
eq('걸음: 한 번 흔든 것은 세지 않는다', simulate((t) => 9.81 + (t > 5 && t < 5.15 ? 6 : 0), 12), 0);
eq('걸음: 걷다 멈추면 더 세지 않는다', near(simulate((t) => (t < 10 ? wave(1.8, 2.5)(t) : 9.81), 30), 18, 3), true);

// ── 캘린더 파일 ──
const medIcs = buildMedAlarmICS({ times: CFG.times, slots: SLOTS4, meds: MEDS, today: '2026-12-02' });
eq('캘린더: 알람 켠 약이 있는 때만 일정으로', (medIcs.match(/BEGIN:VEVENT/g) || []).length, 2);
eq('캘린더: 날마다 되풀이 + 정각 알림', ['RRULE:FREQ=DAILY', 'DTSTART:20261202T080000', 'DTSTART:20261202T183000', 'TRIGGER:PT0M', 'SUMMARY:아침 약 먹기'].every((x) => medIcs.includes(x)), true);
eq('캘린더: 알람 켠 약이 없으면 빈 값', buildMedAlarmICS({ times: CFG.times, slots: SLOTS4, meds: [], today: '2026-12-02' }), '');
const shotIcs = buildShotAlarmICS({ nextD: '2026-12-09', time: '09:00', name: '마운자로', intervalDays: 7 });
eq('캘린더: 주사는 매주 되풀이', ['RRULE:FREQ=WEEKLY;INTERVAL=1', 'DTSTART:20261209T090000', 'SUMMARY:마운자로 주사 맞는 날'].every((x) => shotIcs.includes(x)), true);

// ── 백업 파일 검사 (새로 생긴 칸) ──
const cleanBk = sanitizeBackup({
  app: 'health-note', version: 2,
  shots: [
    { id: 's1', ts: day(11, 14), drug: 'mounjaro', dose: 5, site: 'abd-lu', memo: ' 메모 ', useStock: 1 },
    { ts: day(11, 14), drug: 'nope', dose: 5 },
    { ts: day(11, 14), drug: 'mounjaro', dose: 3 },
    { ts: 'x', drug: 'mounjaro', dose: 5 },
  ],
  effects: [{ ts: day(11, 15), symptoms: ['nausea', 'zzz'], severity: 9, memo: '' }, { ts: day(11, 15), symptoms: [], memo: '' }],
  settings: {
    layout: { order: ['water', 'nope'], hidden: ['bp', 'nope'], sections: { shot: false, extra: true } },
    water: { quick: [250, 'x', 99999] },
    shot: { drug: 'wegovy', dose: 5, stockCount: '3', alarmTime: '25:99', goalKg: 60 },
    alarm: { on: false, times: { morning: '07:30', noon: 'bad' } },
  },
});
eq('백업: 주사 기록은 아는 약·용량만', cleanBk.shots.map((s) => [s.id, s.drug, s.dose, s.site, s.memo, s.useStock, s.d]), [['s1', 'mounjaro', 5, 'abd-lu', '메모', true, '2026-11-14']]);
eq('백업: 증상 기록은 아는 증상만, 빈 것은 버림', cleanBk.effects.map((e) => [e.symptoms, e.severity]), [[['nausea'], 1]]);
eq('백업: 항목 설정', [cleanBk.settings.layout.order[0], cleanBk.settings.layout.order.includes('nope'), cleanBk.settings.layout.hidden, cleanBk.settings.layout.sections], ['water', false, ['bp'], { meds: true, appts: true, shot: false }]);
eq('백업: 물 빠른 단추', cleanBk.settings.water, { quick: [250] });
eq('백업: 주사 설정', [cleanBk.settings.shot.drug, cleanBk.settings.shot.dose, cleanBk.settings.shot.stockCount, cleanBk.settings.shot.alarmTime, cleanBk.settings.shot.goalKg], ['wegovy', 0.25, 3, '09:00', 60]);
eq('백업: 알람 설정', cleanBk.settings.alarm, { on: false, sound: true, vibrate: true, times: { morning: '07:30', noon: '12:30', evening: '18:30', bed: '22:00' } });
eq('백업: 예전 판 파일도 읽는다', (() => { const c = sanitizeBackup({ app: 'health-note', version: 1, records: [] }); return [c.shots.length, c.effects.length]; })(), [0, 0]);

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
