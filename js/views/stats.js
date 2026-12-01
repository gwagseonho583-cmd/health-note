// 통계 화면: 항목·기간 선택 → 평균 → 추이 그래프 → 구간별 비율 → 표
import { METRIC, LIPID, LIPID_KEYS, EXERCISE } from '../ranges.js';
import { classify, bandSet, hintFor, normalWeightRange, segmentsFor, exerciseSummary, durText, round1 } from '../classify.js';
import * as db from '../db.js';
import { h, chips, badge } from '../ui.js';
import { lineChart, legend, distBars } from '../chart.js';
import { withUnit } from './common.js';
import { localDate, addDays, toTs, lastDays, localTime, fmtInt } from '../util.js';
import { go } from '../nav.js';

const st = { type: 'bp', period: '30', gtag: '' };
const PERIODS = [['7', '1주'], ['30', '1달'], ['90', '3달'], ['365', '1년'], ['all', '전체']];
const LIPID_BAND_LABEL = { tc: '적정 200 미만', ldl: '정상 130 미만', hdl: '40 이상', tg: '적정 150 미만' };

const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const num = (v) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10));
const dayTip = (t) => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };

// 정상(ok) 구간의 아래·위 경계
function okBand(set) {
  const idx = set.bands.map((b, i) => (b.level === 'ok' ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) return null;
  const first = idx[0];
  const last = idx[idx.length - 1];
  const hiLt = set.bands[last].lt;
  return { from: first > 0 ? set.bands[first - 1].lt : null, to: hiLt === Infinity ? null : hiLt - (set.step < 1 ? 0.1 : 1) };
}

// 하루에 한 점으로 묶는다
function byDay(recs, pick) {
  const map = new Map();
  for (const x of recs) map.set(x.d, pick(map.get(x.d), x));
  return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([d, y]) => ({ t: toTs(d, '12:00'), y }));
}

// 심박수는 혈압을 잴 때 적은 맥박도 함께 본다
function pulseRecords(from) {
  const own = db.recordsOf('hr', from);
  const fromBp = db.recordsOf('bp', from).filter((x) => x.v.pulse != null).map((x) => ({ type: 'hr', ts: x.ts, d: x.d, v: { bpm: x.v.pulse }, tag: '' }));
  return [...own, ...fromBp].sort((a, b) => a.ts - b.ts);
}

function stat3(vals, unit, dec) {
  const f = (v) => (dec ? v.toFixed(dec) : String(Math.round(v)));
  return [['평균', f(avg(vals)), unit], ['최저', f(Math.min(...vals)), unit], ['최고', f(Math.max(...vals)), unit]];
}

function buildModel(type, recs, c) {
  const m = METRIC[type];
  const g = db.goals();
  const note = (x) => {
    const res = classify(type, x.v, db.ctx(x.tag));
    return res.level === 'none' ? '' : res.label;
  };
  switch (type) {
    case 'bp': {
      const aS = Math.round(avg(recs.map((x) => x.v.sys)));
      const aD = Math.round(avg(recs.map((x) => x.v.dia)));
      const pulses = recs.filter((x) => x.v.pulse != null).map((x) => x.v.pulse);
      return {
        series: [
          { name: '수축기', cls: 's1', points: recs.map((x) => ({ t: x.ts, y: x.v.sys, note: note(x) })) },
          { name: '이완기', cls: 's2', points: recs.map((x) => ({ t: x.ts, y: x.v.dia })) },
        ],
        refs: [{ y: 120 }, { y: 80 }],
        refNote: '점선: 정상 기준(수축기 120 · 이완기 80 미만)',
        unit: 'mmHg',
        kpis: [['평균 수축기', aS, 'mmHg'], ['평균 이완기', aD, 'mmHg'], pulses.length ? ['평균 맥박', Math.round(avg(pulses)), '회/분'] : null].filter(Boolean),
        avgRes: classify('bp', { sys: aS, dia: aD }, c),
      };
    }
    case 'glucose': {
      const vals = recs.map((x) => x.v.mgdl);
      const other = c.tag === 'other';
      return {
        series: [{ name: m.name, cls: 's1', points: recs.map((x) => ({ t: x.ts, y: x.v.mgdl, note: note(x) })) }],
        band: other ? null : { ...okBand(bandSet('glucose', c)), label: hintFor('glucose', c) },
        refs: other ? [{ y: 200 }, { y: 70 }] : [],
        refNote: other ? '점선: 200 이상 높음 · 70 미만 저혈당' : '',
        unit: 'mg/dL',
        kpis: stat3(vals, 'mg/dL', 0),
        avgRes: classify('glucose', { mgdl: Math.round(avg(vals)) }, c),
      };
    }
    case 'weight': {
      const vals = recs.map((x) => x.v.kg);
      const r = normalWeightRange(c.heightCm);
      const last = vals[vals.length - 1];
      const diff = round1(last - vals[0]);
      return {
        series: [{ name: m.name, cls: 's1', points: recs.map((x) => ({ t: x.ts, y: x.v.kg, note: note(x) })) }],
        band: r ? { from: r[0], to: r[1], label: hintFor('weight', c) } : null,
        unit: 'kg',
        kpis: [['최근', last.toFixed(1), 'kg'], ['평균', avg(vals).toFixed(1), 'kg'], ['기간 변화', `${diff > 0 ? '+' : ''}${diff.toFixed(1)}`, 'kg']],
        avgRes: classify('weight', { kg: last }, c),
        avgLabel: '최근 체중',
      };
    }
    case 'sleep': {
      const mins = recs.map((x) => x.v.min);
      const ob = okBand(bandSet('sleep', c));
      return {
        series: [{ name: m.name, cls: 's1', points: recs.map((x) => ({ t: x.ts, y: round1(x.v.min / 60), note: `${durText(x.v.min)} · ${note(x)}` })) }],
        band: { from: ob.from / 60, to: ob.to / 60, label: hintFor('sleep', c) },
        unit: '시간',
        kpis: [['평균', durText(Math.round(avg(mins))), ''], ['가장 짧게', durText(Math.min(...mins)), ''], ['가장 길게', durText(Math.max(...mins)), '']],
        avgRes: classify('sleep', { min: Math.round(avg(mins)) }, c),
        tipWhen: dayTip,
      };
    }
    case 'steps':
    case 'water': {
      const isSteps = type === 'steps';
      const days = isSteps ? byDay(recs, (cur, x) => x.v.count) : byDay(recs, (cur, x) => (cur || 0) + x.v.ml);
      const vals = days.map((p) => p.y);
      const goal = isSteps ? g.steps : g.waterMl;
      const unit = isSteps ? '보' : 'mL';
      const met = vals.filter((v) => v >= goal).length;
      return {
        series: [{ name: m.name, cls: 's1', points: days }],
        refs: [{ y: goal }],
        refNote: `점선: 내 목표 ${fmtInt(goal)}${unit}`,
        unit,
        yFmt: (v) => fmtInt(Math.round(v)),
        kpis: [['하루 평균', fmtInt(Math.round(avg(vals))), unit], ['가장 많이', fmtInt(Math.max(...vals)), unit], ['목표 달성', `${met}/${vals.length}`, '일']],
        tipWhen: dayTip,
      };
    }
    case 'exercise': {
      const days = byDay(recs, (cur, x) => (cur || 0) + x.v.min);
      const today = localDate();
      const s = exerciseSummary(db.store.records, today, lastDays(7, today));
      return {
        series: [{ name: '하루 운동 시간', cls: 's1', points: days }],
        unit: '분',
        kpis: [['기간 합계', fmtInt(days.reduce((a, p) => a + p.y, 0)), '분'], ['최근 7일 유산소', `${s.aerobic}/${EXERCISE.weeklyMin}`, '분'], ['최근 7일 근력', `${s.strengthDays}/${EXERCISE.strengthDays}`, '일']],
        tipWhen: dayTip,
      };
    }
    default: {
      const f = m.fields[0];
      const dec = f.step < 1 ? 1 : 0;
      const vals = recs.map((x) => x.v[f.key]);
      const set = bandSet(type, c);
      const ob = set ? okBand(set) : null;
      const a = dec ? round1(avg(vals)) : Math.round(avg(vals));
      return {
        series: [{ name: m.name, cls: 's1', points: recs.map((x) => ({ t: x.ts, y: x.v[f.key], note: note(x) })) }],
        band: ob ? { ...ob, label: hintFor(type, c) } : null,
        unit: m.unit,
        kpis: stat3(vals, m.unit, dec),
        avgRes: set ? classify(type, { [f.key]: a }, c) : null,
      };
    }
  }
}

function tableView(type, recs) {
  const rows = [...recs].reverse().slice(0, 200);
  return h('details', { class: 'table-view' },
    h('summary', { text: '표로 보기' }),
    h('table', { class: 'data-table' },
      h('thead', {}, h('tr', {}, ['날짜', '값', '판정'].map((x) => h('th', { scope: 'col', text: x })))),
      h('tbody', {}, rows.map((x) => {
        const res = classify(type, x.v, db.ctx(x.tag));
        return h('tr', {},
          h('td', { text: `${x.d.slice(5).replace('-', '/')} ${localTime(x.ts)}` }),
          h('td', { text: withUnit(type, x.v) }),
          h('td', { text: res.level === 'none' ? '–' : res.label }));
      }))));
}

function kpiRow(kpis) {
  return h('div', { class: 'kpis' }, kpis.map(([label, value, unit]) => h('div', { class: 'kpi' },
    h('div', { class: 'kpi-label', text: label }),
    h('div', { class: 'kpi-value' }, String(value), unit ? h('span', { class: 'kpi-unit', text: ` ${unit}` }) : null))));
}

function drawLipid(body, recs, charts, t0, t1) {
  const latest = recs[recs.length - 1];
  const res = classify('lipid', latest.v);
  body.append(h('p', { class: 'avg-line' }, '최근 검사 ', badge(res.level, res.label)));
  for (const k of LIPID_KEYS) {
    const pts = recs.filter((x) => x.v[k] != null);
    if (!pts.length) continue;
    const set = LIPID[k];
    const last = pts[pts.length - 1];
    const part = classify('lipid', { [k]: last.v[k] }).parts[0];
    const fig = h('figure', { class: 'card chart-card' },
      h('figcaption', {},
        h('span', { class: 'fig-title', text: `${set.name} ${last.v[k]} mg/dL` }),
        badge(part.level, part.label, 'sm')));
    const host = h('div', { class: 'chart' });
    fig.append(host);
    body.append(fig);
    charts.push(lineChart(host, {
      series: [{ name: set.name, cls: 's1', points: pts.map((x) => ({ t: x.ts, y: x.v[k], note: classify('lipid', { [k]: x.v[k] }).parts[0].label })) }],
      band: { ...okBand(set), label: LIPID_BAND_LABEL[k] },
      unit: 'mg/dL', yFmt: num, t0, t1, height: 180, label: `${set.name} 추이 그래프`,
    }));
  }
  body.append(h('div', { class: 'card' }, tableView('lipid', recs)));
}

function draw(body, charts) {
  const type = st.type;
  const m = METRIC[type];
  const today = localDate();
  const from = st.period === 'all' ? -Infinity : toTs(addDays(today, -(Number(st.period) - 1)));
  let recs = type === 'hr' ? pulseRecords(from) : db.recordsOf(type, from);

  if (type === 'glucose') {
    const tagOf = (x) => (x.tag === 'fasting' || x.tag === 'post2h' ? x.tag : 'other');
    if (!st.gtag) {
      const counts = { fasting: 0, post2h: 0, other: 0 };
      recs.forEach((x) => { counts[tagOf(x)] += 1; });
      st.gtag = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    }
    body.append(chips(m.tags, st.gtag, (t) => { st.gtag = t; go('#/stats/glucose'); }, { label: '측정 시점' }));
    recs = recs.filter((x) => tagOf(x) === st.gtag);
  }

  if (!recs.length) {
    body.append(h('div', { class: 'card empty-card' },
      h('p', { text: '이 기간에 기록이 없습니다.' }),
      h('a', { class: 'btn primary', href: `#/input/${type}`, text: `${m.name} 기록하기` })));
    return;
  }

  const c = db.ctx(type === 'glucose' ? st.gtag : undefined);
  const t1 = toTs(today, '23:59');
  const t0 = from === -Infinity ? undefined : from;

  if (type === 'lipid') { drawLipid(body, recs, charts, t0, t1); return; }

  const model = buildModel(type, recs, c);
  body.append(kpiRow(model.kpis));
  if (model.avgRes && model.avgRes.level !== 'none') {
    body.append(h('p', { class: 'avg-line' }, `${model.avgLabel || '평균'} 기준 `, badge(model.avgRes.level, model.avgRes.label)));
  }

  const fig = h('figure', { class: 'card chart-card' },
    h('figcaption', {},
      h('span', { class: 'fig-title', text: `${m.name} 추이` }),
      h('span', { class: 'fig-sub', text: `기록 ${recs.length}건${type === 'hr' ? ' · 혈압 잴 때 적은 맥박 포함' : ''}` })));
  if (model.series.length > 1 || model.refNote) fig.append(legend(model.series.length > 1 ? model.series : [], model.refNote));
  const host = h('div', { class: 'chart' });
  fig.append(host);
  body.append(fig);
  charts.push(lineChart(host, { yFmt: num, ...model, t0, t1, label: `${m.name} 추이 그래프` }));
  fig.append(tableView(type, recs));

  const segs = segmentsFor(type, c);
  if (segs) {
    const counts = Object.fromEntries(segs.map((s) => [s.key, 0]));
    for (const x of recs) {
      const res = classify(type, x.v, db.ctx(x.tag));
      if (res.key in counts) counts[res.key] += 1;
    }
    const items = segs.map((s) => ({ label: s.label, level: s.level, text: s.text, count: counts[s.key], pct: (counts[s.key] / recs.length) * 100 }));
    const card = h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', { text: '구간별 비율' }), h('span', { class: 'fig-sub', text: `기록 ${recs.length}건` })));
    distBars(card, items);
    body.append(card);
  }
}

export function render(root, r) {
  // 항목 줄에는 켜 둔 항목만 보인다 (꺼 둔 항목을 주소로 직접 연 경우에는 그 항목도 끼워 넣는다)
  const shown = db.shownMetrics();
  if (METRIC[r.arg]) st.type = r.arg;
  else if (shown.length && !shown.some((m) => m.id === st.type)) st.type = shown[0].id;
  const chipList = shown.some((m) => m.id === st.type) ? shown : [...shown, METRIC[st.type]];
  const charts = [];
  const body = h('div', { class: 'stats-body' });
  root.append(
    chips(chipList.map((m) => [m.id, m.name]), st.type, (id) => go(`#/stats/${id}`), { scroll: true, label: '항목 선택' }),
    chips(PERIODS, st.period, (p) => { st.period = p; go(`#/stats/${st.type}`); }, { label: '기간' }),
    body);
  draw(body, charts);
  return () => charts.forEach((c) => c.destroy());
}
