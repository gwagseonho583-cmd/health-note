// 입력 화면: 항목 선택 → 색 막대 → 굴리는 숫자(또는 직접 입력) → 날짜·구분·메모 → 기준표
import { METRIC, EXERCISE } from '../ranges.js';
import { classify, segmentsFor, hintFor, round1, exerciseSummary } from '../classify.js';
import * as db from '../db.js';
import { h, clear, badge, toast, chips, meter, confirmSheet } from '../ui.js';
import { createWheel } from '../wheel.js';
import { scaleBar, tablesCard, alertBox, recDot, describeRecord, recordSub } from './common.js';
import { localDate, localTime, toTs, lastDays, fmtInt, fmtDay, numOrNull } from '../util.js';
import { go } from '../nav.js';

let lastType = 'bp';

function range(min, max, step) {
  const out = [];
  const n = Math.round((max - min) / step);
  for (let i = 0; i <= n; i++) out.push(round1(min + i * step));
  return out;
}

// 소수 항목은 정수 휠과 소수 휠 두 개로 나눈다 (72 . 4)
function wheelColumn(f, value, onChange) {
  const col = h('div', { class: 'wheel-col' },
    h('div', { class: 'wheel-label', text: f.label }),
    h('div', { class: 'wheel-unit', text: f.unit }));
  const pair = h('div', { class: 'wheel-pair' });
  if (f.step < 1) {
    const fracVals = f.step === 0.5 ? [0, 5] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    let iv = Math.floor(value + 1e-9);
    const rawFrac = Math.round((value - iv) * 10);
    let fv = fracVals.includes(rawFrac) ? rawFrac : 0;
    const emit = () => onChange(round1(iv + fv / 10));
    pair.append(
      createWheel({ values: range(Math.floor(f.min), Math.floor(f.max), 1), value: iv, label: `${f.label} 정수 자리`, onChange: (v) => { iv = v; emit(); } }).el,
      h('span', { class: 'wheel-point', 'aria-hidden': 'true', text: '.' }),
      createWheel({ values: fracVals, value: fv, label: `${f.label} 소수 자리`, onChange: (v) => { fv = v; emit(); } }).el);
    pair.classList.add('decimal');
  } else {
    pair.append(createWheel({ values: range(f.min, f.max, f.step), value, label: f.label, onChange }).el);
  }
  col.append(pair);
  return col;
}

export function render(root, r) {
  // 항목 줄에는 켜 둔 항목만 보인다. 꺼 둔 항목도 주소로 직접 들어오면(예전 기록 고치기) 그대로 연다.
  const shown = db.shownMetrics();
  let type = METRIC[r.arg] ? r.arg : lastType;
  if (!METRIC[r.arg] && shown.length && !shown.some((x) => x.id === type)) type = shown[0].id;
  lastType = type;
  const m = METRIC[type];
  const chipList = shown.some((x) => x.id === type) ? shown : [...shown, m];
  const editing = r.query.id ? db.store.records.find((x) => x.id === r.query.id && x.type === type) || null : null;
  const prefs = db.uiPrefs();
  const typed = m.input === 'number' || prefs.inputMode === 'type';
  const prev = editing || db.latest(type);
  const stamp = editing ? editing.ts : Date.now();
  const state = { values: {}, tag: '', date: localDate(stamp), time: localTime(stamp), memo: editing ? editing.memo || '' : '', pulseOn: true };

  // 처음 값: 고치는 중이면 그 기록, 아니면 지난 기록(굴리는 항목만) 또는 기본값
  const unpack = (rec) => (type === 'sleep'
    ? { h: Math.floor(rec.v.min / 60), m: Math.min(50, Math.round((rec.v.min % 60) / 10) * 10) }
    : { ...rec.v });
  // 걸음 수는 하루에 하나라서, 오늘 이미 넣은 값이 있으면 그 값에서 시작한다
  const todaySteps = !editing && type === 'steps' ? db.dayRecords('steps', localDate())[0] : null;
  const seed = editing ? unpack(editing) : todaySteps ? unpack(todaySteps) : (m.input === 'wheel' && prev ? unpack(prev) : {});
  for (const f of m.fields) state.values[f.key] = seed[f.key] ?? (m.input === 'wheel' ? f.def : null);
  if (type === 'bp') state.pulseOn = prev ? prev.v.pulse != null : true;
  if (m.tags) {
    if (editing) state.tag = editing.tag;
    else if (type === 'bp') {
      const hr = new Date().getHours();
      state.tag = hr < 11 ? 'morning' : hr >= 18 ? 'evening' : 'other';
    } else state.tag = (prev && prev.tag) || m.tags[0][0];
  }

  function buildV() {
    const x = state.values;
    if (type === 'bp') {
      const v = { sys: x.sys, dia: x.dia };
      if (state.pulseOn && x.pulse != null) v.pulse = x.pulse;
      return v;
    }
    if (type === 'sleep') return { min: (x.h || 0) * 60 + (x.m || 0) };
    const v = {};
    for (const f of m.fields) if (x[f.key] != null) v[f.key] = f.step < 1 ? round1(x[f.key]) : x[f.key];
    return v;
  }

  function ready() {
    return m.fields.every((f) => f.optional || state.values[f.key] != null) && Object.keys(buildV()).length > 0;
  }

  function problem() {
    for (const f of m.fields) {
      const val = state.values[f.key];
      if (val == null) {
        if (!f.optional) return `${f.label} 값을 넣어 주세요`;
        continue;
      }
      if (type === 'bp' && f.key === 'pulse' && !state.pulseOn) continue;
      if (val < f.min || val > f.max) return `${f.label}: ${f.min}~${f.max} 사이로 넣어 주세요`;
      if (f.step >= 1 && !Number.isInteger(val)) return `${f.label}: 소수점 없이 넣어 주세요`;
    }
    const v = buildV();
    if (!Object.keys(v).length) return '수치를 하나 이상 넣어 주세요';
    if (type === 'bp' && v.dia >= v.sys) return '이완기가 수축기보다 크거나 같습니다. 값을 확인해 주세요';
    if (type === 'sleep' && v.min < 30) return '수면 시간을 확인해 주세요';
    if (m.tagRequired && !state.tag) return '구분을 골라 주세요';
    return '';
  }

  // ── 화면 틀 ──
  const scaleHost = h('section', { class: 'scale-card' });
  const alertHost = h('div', { class: 'alert-host' });
  const form = h('section', { class: 'card input-card' });
  const tableHost = h('div', {});
  root.append(
    chips(chipList.map((x) => [x.id, x.name]), type, (id) => go(`#/input/${id}`), { scroll: true, label: '항목 선택' }),
    scaleHost, alertHost, form);

  function habitSummary() {
    const g = db.goals();
    const today = localDate();
    let title = '';
    let sub = '';
    let value = 0;
    let goal = 1;
    if (type === 'steps') {
      const cur = state.values.count;
      title = `목표 ${fmtInt(g.steps)}보`;
      sub = cur != null ? `${Math.round((cur / g.steps) * 100)}% 달성` : '걸음 수를 넣어 주세요';
      value = cur || 0;
      goal = g.steps;
    } else if (type === 'water') {
      const others = db.dayRecords('water', state.date).filter((x) => !editing || x.id !== editing.id).reduce((a, x) => a + x.v.ml, 0);
      const add = state.values.ml || 0;
      title = `${fmtDay(state.date, { weekday: false })} ${fmtInt(others + add)} / ${fmtInt(g.waterMl)}mL`;
      sub = add ? `지금 넣는 ${fmtInt(add)}mL 포함` : '마신 양을 넣어 주세요';
      value = others + add;
      goal = g.waterMl;
    } else {
      const s = exerciseSummary(db.store.records, today, lastDays(7, today));
      title = `최근 7일 유산소 ${s.aerobic} / ${EXERCISE.weeklyMin}분`;
      sub = `근력 운동 ${s.strengthDays} / ${EXERCISE.strengthDays}일 · 고강도 1분은 2분으로 계산`;
      value = s.aerobic;
      goal = EXERCISE.weeklyMin;
    }
    return h('div', { class: 'habit-sum' }, h('div', { class: 'habit-title', text: title }), meter(value, goal, title), h('div', { class: 'habit-sub', text: sub }));
  }

  const fieldBadges = {};

  function update() {
    const c = db.ctx(state.tag);
    const res = ready() ? classify(type, buildV(), c) : { key: 'none', label: '값을 입력하세요', level: 'none', notes: [] };

    clear(scaleHost);
    if (m.group === 'habit' && type !== 'sleep') scaleHost.append(habitSummary());
    else {
      scaleHost.append(h('div', { class: 'scale-title' }, badge(res.level, res.label, 'lg'), res.sub ? h('span', { class: 'scale-sub', text: res.sub }) : null));
      const segs = segmentsFor(type, c);
      if (segs) scaleHost.append(scaleBar(segs, res));
      const info = h('div', { class: 'scale-info' });
      if (res.target) info.append(h('p', { class: `target ${res.target.met ? 'met' : 'miss'}`, text: `${res.target.text} → ${res.target.met ? '이내' : '벗어남'}` }));
      for (const n of res.notes || []) info.append(h('p', { class: 'scale-note', text: n }));
      info.append(h('p', { class: 'scale-hint', text: hintFor(type, c) }));
      if (res.key === 'none' && (type === 'weight' || type === 'waist')) info.append(h('a', { class: 'link', href: '#/more', text: '설정에서 키·성별 넣기' }));
      scaleHost.append(info);
    }

    clear(alertHost);
    if (res.alert) alertHost.append(alertBox(res.alert));

    for (const [key, slot] of Object.entries(fieldBadges)) {
      const part = (res.parts || []).find((p) => p.field === key);
      slot.replaceChildren(...(part ? [badge(part.level, part.label, 'sm')] : []));
    }

    tableHost.replaceChildren(tablesCard(type, c, res, { disclaimer: m.group !== 'habit' || type === 'sleep' }));
  }

  // ── 값 넣는 곳 ──
  const inputsHost = h('div', { class: typed ? 'num-fields' : 'wheels' });
  const cols = {};
  const inputs = {};
  for (const f of m.fields) {
    const onChange = (val) => { state.values[f.key] = val; update(); };
    if (typed) {
      const input = h('input', {
        class: 'num-input', type: 'number', inputmode: f.step < 1 ? 'decimal' : 'numeric', id: `f-${f.key}`,
        min: f.min, max: f.max, step: f.step, value: state.values[f.key] ?? '', placeholder: f.optional ? '선택' : '',
      });
      input.addEventListener('input', () => onChange(numOrNull(input.value)));
      input.addEventListener('focus', () => input.select());
      inputs[f.key] = input;
      const slot = h('span', { class: 'num-badge' });
      if (type === 'lipid') fieldBadges[f.key] = slot;
      inputsHost.append(h('div', { class: 'num-row' },
        h('label', { for: `f-${f.key}`, text: f.label }),
        h('span', { class: 'num-wrap' }, input, h('span', { class: 'num-unit', text: f.unit })),
        slot));
    } else {
      cols[f.key] = wheelColumn(f, state.values[f.key], onChange);
      inputsHost.append(cols[f.key]);
    }
  }
  form.append(inputsHost);

  if (type === 'water') {
    form.append(h('div', { class: 'quick' }, [100, 200, 300, 500].map((ml) => h('button', {
      type: 'button', class: 'chip',
      onclick: () => { inputs.ml.value = ml; state.values.ml = ml; update(); },
    }, `${ml}mL`))));
  }

  if (type === 'bp' && !typed) {
    const cb = h('input', { type: 'checkbox', id: 'pulse-on', checked: state.pulseOn });
    const sync = () => cols.pulse.classList.toggle('off', !state.pulseOn);
    cb.addEventListener('change', () => { state.pulseOn = cb.checked; sync(); });
    sync();
    form.append(h('label', { class: 'check-row slim', for: 'pulse-on' }, cb, h('span', { text: '맥박도 함께 기록' })));
  }

  // ── 날짜·시간 ──
  // 날짜·시간을 건드리지 않았으면 저장하는 순간의 시각을 쓴다(화면을 오래 켜 둔 경우 대비)
  let whenTouched = !!editing;
  const dateIn = h('input', { type: 'date', class: 'when-input', value: state.date, max: localDate(), 'aria-label': '날짜' });
  dateIn.addEventListener('change', () => { if (dateIn.value) { state.date = dateIn.value; whenTouched = true; update(); } });
  const timeIn = h('input', { type: 'time', class: 'when-input', value: state.time, 'aria-label': '시간' });
  timeIn.addEventListener('change', () => { if (timeIn.value) { state.time = timeIn.value; whenTouched = true; } });
  form.append(h('div', { class: 'when-row' }, dateIn, timeIn));

  if (m.tags) {
    const tagRow = chips(m.tags, state.tag, (val) => { state.tag = val; tagRow.select(val); update(); }, { label: '구분' });
    form.append(tagRow);
  }

  const memoIn = h('input', { type: 'text', class: 'memo-input', maxlength: 100, placeholder: '메모 (선택)', value: state.memo, 'aria-label': '메모' });
  memoIn.addEventListener('input', () => { state.memo = memoIn.value; });
  form.append(memoIn);

  // ── 저장 ──
  const saveBtn = h('button', { type: 'button', class: 'btn primary big', text: editing ? '수정 저장' : '입력' });
  saveBtn.addEventListener('click', async () => {
    const err = problem();
    if (err) { toast(err); return; }
    const ts = whenTouched ? toTs(state.date, state.time) : Date.now();
    if (ts > Date.now() + 5 * 60000) { toast('앞날의 시간은 기록할 수 없습니다'); return; }
    // 걸음 수와 수면은 하루에 하나만 둔다(같은 날 다시 넣으면 고쳐 쓴다)
    let target = editing;
    if (!target && (type === 'steps' || type === 'sleep')) target = db.dayRecords(type, localDate(ts))[0] || null;
    saveBtn.disabled = true;
    try {
      await db.saveRecord({ id: target ? target.id : undefined, createdAt: target ? target.createdAt : undefined, type, ts, v: buildV(), tag: state.tag, memo: state.memo });
      db.requestPersist();
      toast(editing ? '수정했습니다' : target ? '오늘 기록을 고쳐 썼습니다' : '저장했습니다');
      go(editing ? '#/records' : `#/input/${type}`);
    } catch (e) {
      toast('저장하지 못했습니다. 다시 시도해 주세요.');
      saveBtn.disabled = false;
    }
  });

  if (editing) {
    const delBtn = h('button', { type: 'button', class: 'btn ghost danger-text', text: '삭제' });
    delBtn.addEventListener('click', async () => {
      if (!(await confirmSheet('이 기록을 삭제할까요? 되돌릴 수 없습니다.', { ok: '삭제', danger: true }))) return;
      await db.deleteRecord(editing.id);
      toast('삭제했습니다');
      go('#/records');
    });
    form.append(h('div', { class: 'btn-row' }, delBtn, saveBtn));
    form.prepend(h('p', { class: 'edit-banner', text: '기록을 고치는 중입니다' }));
  } else form.append(saveBtn);

  if (m.input === 'wheel') {
    form.append(h('button', {
      type: 'button', class: 'link-btn',
      onclick: async () => { await db.setSetting('ui', { ...db.uiPrefs(), inputMode: typed ? 'wheel' : 'type' }); go(location.hash); },
    }, typed ? '굴려서 넣기' : '숫자로 직접 넣기'));
  }

  // ── 최근 기록 ──
  const recent = db.recordsOf(type).slice(-3).reverse();
  if (recent.length && !editing) {
    const list = h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', { text: '최근 기록' }), h('a', { class: 'link', href: `#/records?type=${type}`, text: '전체 보기' })));
    for (const rec of recent) {
      const d = describeRecord(rec);
      list.append(h('a', { class: 'rec-row', href: `#/input/${type}?id=${encodeURIComponent(rec.id)}` },
        recDot(rec.type, rec.v, d.res.level),
        h('span', { class: 'rec-main' },
          h('span', { class: 'rec-title', text: d.title }),
          h('span', { class: 'rec-sub', text: recordSub(rec, d, { name: false, date: true }) }))));
    }
    root.append(list);
  }

  root.append(tableHost);
  update();
}
