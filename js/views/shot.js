// 다이어트 주사 기록: 주사 기록 · 체중 변화 · 부작용
import { SHOT_DRUGS, SHOT_SITES, SHOT_COMMON_NOTES, SIDE_EFFECTS, EFFECT_LEVELS, EFFECT_NOTE, SOURCES, DISCLAIMER } from '../ranges.js';
import { SHOT_DRUG, SHOT_SITE, shotName, doseText, siteLabel, shotSummary, shotGroups, levelSeries, levelAt, stockLeft, weightProgress, ddayText } from '../shot.js';
import * as db from '../db.js';
import { h, svg, clear, icon, badge, chips, toast, meter, openSheet, confirmSheet } from '../ui.js';
import { field, numInput } from '../forms.js';
import { lineChart, legend } from '../chart.js';
import { localDate, localTime, toTs, fmtDay, fmtClock, parseDate } from '../util.js';
import { go, refresh } from '../nav.js';

const DAY = 86400000;
const TABS = [['shots', '주사 기록'], ['weight', '체중 변화'], ['effects', '부작용']];
const EFFECT_NAME = Object.fromEntries(SIDE_EFFECTS);
const EFFECT_LEVEL = Object.fromEntries(EFFECT_LEVELS.map(([k, name, level]) => [k, { name, level }]));

const kg1 = (v) => `${Number(v).toFixed(1)}kg`;
const mg2 = (v) => (v >= 10 ? v.toFixed(1) : v.toFixed(2));

// ── 다른 화면도 쓰는 조각 ───────────────────────────────────────────
// 몸 그림 위에 주사 부위를 점으로 찍는다. 거울처럼 본다(그림 왼쪽이 내 왼쪽).
export function siteGlyph(siteId, size = 34) {
  const s = SHOT_SITE[siteId];
  const el = svg('svg', { class: 'site-glyph', viewBox: '0 0 40 56', width: Math.round((size * 40) / 56), height: size, 'aria-hidden': 'true' });
  el.append(
    svg('circle', { class: 'body', cx: 20, cy: 7, r: 4.5 }),
    svg('path', { class: 'body', d: 'M13 14h14a2 2 0 0 1 2 2v17H11V16a2 2 0 0 1 2-2z' }),
    svg('path', { class: 'body', d: 'M10.5 16L7 31' }),
    svg('path', { class: 'body', d: 'M29.5 16L33 31' }),
    svg('path', { class: 'body', d: 'M15 33l-1 20' }),
    svg('path', { class: 'body', d: 'M25 33l1 20' }));
  if (s) el.append(svg('circle', { class: 'spot', cx: s.x, cy: s.y, r: 4.4 }));
  return el;
}

export function ddayRing(sum) {
  const text = ddayText(sum.dday);
  const cls = `${sum.dday === 0 ? ' due' : sum.dday > 0 ? ' over' : ''}${text.length >= 5 ? ' long' : ''}`;
  const label = sum.dday === 0 ? '오늘이 주사 맞는 날' : sum.dday < 0 ? `주사 맞는 날까지 ${-sum.dday}일` : `주사 맞는 날에서 ${sum.dday}일 지남`;
  return h('span', { class: `dday-ring${cls}`, role: 'img', 'aria-label': label, text });
}

export function nextLine(sum) {
  if (sum.dday === 0) return '오늘이 주사 맞는 날입니다';
  if (sum.dday < 0) return `다음 주사일: ${fmtDay(sum.nextD)} · ${-sum.dday}일 남음`;
  return `예정일 ${fmtDay(sum.nextD)}에서 ${sum.dday}일 지났습니다`;
}

function srcLine(keys) {
  const srcs = keys.map((k) => SOURCES[k]).filter(Boolean);
  if (!srcs.length) return null;
  return h('p', { class: 'src' }, '출처: ', srcs.map((s, i) => [
    i ? ' · ' : '',
    s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', text: s.text }) : s.text,
  ]));
}

function fab(label, onClick) {
  return h('button', { type: 'button', class: 'fab ext', onclick: onClick }, icon('plus', 22), label);
}

// 두 날짜를 "2026년 10월 2일 ~ 10월 24일"처럼 (같은 해면 뒤쪽 연도는 뺀다). 지금 맞는 중이면 "…부터".
function periodText(from, to, open) {
  const a = fmtDay(from, { year: true, weekday: false });
  if (open) return `${a}부터`;
  if (from === to) return a;
  const sameYear = parseDate(from).getFullYear() === parseDate(to).getFullYear();
  return `${a} ~ ${fmtDay(to, { year: !sameYear, weekday: false })}`;
}

function whenInputs(st) {
  const dateIn = h('input', { type: 'date', class: 'when-input', value: st.date, max: localDate(), 'aria-label': '날짜' });
  dateIn.addEventListener('change', () => { if (dateIn.value) st.date = dateIn.value; if (st.onDate) st.onDate(); });
  const timeIn = h('input', { type: 'time', class: 'when-input', value: st.time, 'aria-label': '시간' });
  timeIn.addEventListener('change', () => { if (timeIn.value) st.time = timeIn.value; });
  return h('div', { class: 'when-row flat' }, dateIn, timeIn);
}

// ── 주사 기록 넣기·고치기 ───────────────────────────────────────────
export function openShotForm(shot) {
  const prefs = db.shotPrefs();
  const others = db.store.shots.filter((s) => !shot || s.id !== shot.id);
  const prev = others[others.length - 1] || null;
  const stamp = shot ? shot.ts : Date.now();
  const st = {
    drug: shot ? shot.drug : prev ? prev.drug : prefs.drug,
    dose: shot ? shot.dose : prev ? prev.dose : prefs.dose,
    date: localDate(stamp), time: localTime(stamp),
    site: shot ? shot.site : '', memo: shot ? shot.memo : '',
    useStock: shot ? shot.useStock : true,
  };

  const sel = h('select', { class: 'select', 'aria-label': '약과 용량' },
    SHOT_DRUGS.map((d) => h('optgroup', { label: `${d.name}(${d.generic})` },
      d.doses.map((dose) => h('option', { value: `${d.id}|${dose}`, text: `${d.name} ${doseText(dose)}` })))));
  sel.value = `${st.drug}|${st.dose}`;
  sel.addEventListener('change', () => {
    const [d, dose] = sel.value.split('|');
    st.drug = d;
    st.dose = Number(dose);
  });

  const siteHost = h('div', { class: 'site-list', role: 'group', 'aria-label': '주사 부위' });
  function drawSites() {
    clear(siteHost);
    for (const s of SHOT_SITES) {
      const on = st.site === s.id;
      siteHost.append(h('button', {
        type: 'button', class: `site-opt${on ? ' on' : ''}`, 'aria-pressed': on ? 'true' : 'false',
        onclick: () => { st.site = on ? '' : s.id; drawSites(); },
      }, siteGlyph(s.id, 40),
      h('span', { class: 'site-name' }, s.label, prev && prev.site === s.id ? h('span', { class: 'tag', text: '직전 주사' }) : null)));
    }
  }
  drawSites();

  // 남은 횟수를 세고 있을 때만: 이번 주사를 남은 횟수에서 뺄지
  let stockRow = null;
  const left = stockLeft(prefs, db.store.shots);
  if (!shot && left != null) {
    let touched = false;
    const cb = h('input', { type: 'checkbox', id: 'use-stock', checked: st.useStock });
    cb.addEventListener('change', () => { st.useStock = cb.checked; touched = true; });
    // 한참 지난 날짜를 채워 넣을 때는 빼지 않는 쪽으로 바꿔 둔다
    st.onDate = () => {
      if (touched) return;
      st.useStock = (toTs(localDate()) - toTs(st.date)) / DAY <= 2;
      cb.checked = st.useStock;
    };
    stockRow = h('label', { class: 'check-row', for: 'use-stock' }, cb, h('span', { text: `남은 횟수에서 1회 빼기 (지금 ${left}회)` }));
  }

  const memoIn = h('input', { type: 'text', class: 'text-input', maxlength: 100, placeholder: '예: 맞고 나서 조금 따가움', value: st.memo });
  memoIn.addEventListener('input', () => { st.memo = memoIn.value; });

  const save = h('button', { type: 'button', class: 'btn primary', text: shot ? '수정 저장' : '저장' });
  save.addEventListener('click', async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(st.date) || !/^\d{2}:\d{2}$/.test(st.time)) { toast('맞은 날짜와 시간을 확인해 주세요'); return; }
    const ts = toTs(st.date, st.time);
    if (ts > Date.now() + 5 * 60000) { toast('앞날의 시간은 기록할 수 없습니다'); return; }
    const near = others.find((s) => Math.abs(s.ts - ts) < 3 * DAY);
    if (near && !(await confirmSheet(`${fmtDay(near.d)}에 맞은 기록이 있어서 두 주사 사이가 3일이 안 됩니다. 날짜가 맞는지 확인해 주세요. 그대로 기록할까요?`, { ok: '그대로 기록' }))) return;
    save.disabled = true;
    try {
      await db.saveShot({ ...(shot || {}), ts, drug: st.drug, dose: st.dose, site: st.site, memo: st.memo, useStock: st.useStock });
      await db.setSetting('shot', { ...db.shotPrefs(), drug: st.drug, dose: st.dose });
      db.requestPersist();
      sheet.close();
      toast(shot ? '수정했습니다' : '주사 기록을 저장했습니다');
      refresh();
    } catch (e) {
      toast('저장하지 못했습니다. 다시 시도해 주세요.');
      save.disabled = false;
    }
  });

  const buttons = h('div', { class: 'btn-row' });
  if (shot) {
    buttons.append(h('button', { type: 'button', class: 'btn ghost danger-text', onclick: async () => {
      if (!(await confirmSheet('이 주사 기록을 삭제할까요? 되돌릴 수 없습니다.', { ok: '삭제', danger: true }))) return;
      await db.deleteShot(shot.id);
      sheet.close();
      toast('삭제했습니다');
      refresh();
    } }, '삭제'));
  }
  buttons.append(save);

  const sheet = openSheet(shot ? '주사 기록 고치기' : '주사 기록', h('div', {},
    field('맞은 약과 용량', sel),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '맞은 날짜와 시간' }), whenInputs(st)),
    h('div', { class: 'field' },
      h('span', { class: 'field-label', text: '주사 부위 (선택)' }),
      h('span', { class: 'field-hint', text: '거울을 보듯이, 그림 왼쪽이 내 왼쪽입니다. 맞을 때마다 부위를 바꿉니다.' }),
      siteHost),
    stockRow,
    field('메모 (선택)', memoIn),
    buttons));
}

// ── 주사 설정(관리) ─────────────────────────────────────────────────
export function openManage() {
  let changed = false;
  const prefs = db.shotPrefs();
  const save = async (patch) => {
    Object.assign(prefs, patch);
    await db.setSetting('shot', { ...db.shotPrefs(), ...patch });
    changed = true;
    toast('저장했습니다');
  };
  const left = stockLeft(prefs, db.store.shots);
  const alarmCb = h('input', { type: 'checkbox', id: 'shot-alarm', checked: prefs.alarmOn });
  alarmCb.addEventListener('change', () => save({ alarmOn: alarmCb.checked }));
  const timeIn = h('input', { type: 'time', class: 'text-input', value: prefs.alarmTime, 'aria-label': '주사 알람 시각' });
  timeIn.addEventListener('change', () => { if (timeIn.value) save({ alarmTime: timeIn.value }); });

  openSheet('주사 설정', h('div', {},
    field('남은 주사 횟수', numInput(left, { min: 0, max: 99, placeholder: '세지 않음' }, (v) => save({ stockCount: v, stockSince: Date.now() })),
      '새 펜이나 상자를 받으면 맞을 수 있는 횟수를 넣으세요. 주사를 기록할 때마다 1회씩 줄어듭니다. 비워 두면 세지 않습니다.'),
    h('div', { class: 'field' },
      h('span', { class: 'field-label', text: '주사 맞는 날 알람' }),
      h('label', { class: 'check-row', for: 'shot-alarm' }, alarmCb, h('span', { text: '다음 주사일에 알람 울리기' })),
      timeIn,
      h('span', { class: 'field-hint' }, '알람은 앱이 열려 있을 때만 울립니다. 꺼져 있어도 알림을 받으려면 ', h('a', { class: 'link', href: '#/alarms', text: '알람 설정' }), '의 캘린더 파일을 쓰세요.')),
    field('시작 체중 (kg)', numInput(prefs.startKg, { min: 20, max: 300, step: 0.1, placeholder: '비우면 첫 주사 무렵 체중' }, (v) => save({ startKg: v }))),
    field('목표 체중 (kg)', numInput(prefs.goalKg, { min: 20, max: 300, step: 0.1, placeholder: '예: 70' }, (v) => save({ goalKg: v }))),
    h('p', { class: 'muted small', text: '목표 체중은 처방받은 병원과 상의해서 정하세요.' })),
  { onClose: () => { if (changed) refresh(); } });
}

// ── 주사 기록 탭 ────────────────────────────────────────────────────
function infoBox(label, value) {
  return h('div', {}, h('dt', { text: label }), h('dd', {}, value));
}

function statusCard(sum, shots, prefs) {
  const manage = h('button', { type: 'button', class: 'btn ghost sm', onclick: () => openManage() }, '관리');
  if (!sum) {
    return h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', { text: '주사 기록을 시작합니다' }), manage),
      h('p', { class: 'muted', text: '주사를 맞은 날과 부위를 적어 두면 다음 주사일, 남은 횟수, 몸에 남은 약의 양(어림값)을 보여 줍니다.' }),
      h('button', { type: 'button', class: 'btn primary big', onclick: () => openShotForm(null) }, icon('plus', 20), '첫 주사 기록하기'));
  }
  const last = sum.last;
  const left = stockLeft(prefs, shots);
  const card = h('section', { class: 'card' },
    h('div', { class: 'shot-top' },
      ddayRing(sum),
      h('div', { class: 'shot-main' }, h('strong', { text: shotName(last) }), h('span', { class: 'muted small', text: nextLine(sum) })),
      manage),
    h('dl', { class: 'shot-info' },
      infoBox('남은 횟수', left == null ? '세지 않음 (「관리」에서 넣기)' : left > 0 ? `${left}회 주사 가능` : '남은 주사 없음'),
      infoBox('최근 주사 부위', last.site ? [siteGlyph(last.site, 30), siteLabel(last.site)] : '적지 않음'),
      infoBox('마지막 주사', `${fmtDay(last.d)} ${fmtClock(localTime(last.ts))} · ${sum.daysSince === 0 ? '오늘' : `${sum.daysSince}일 전`}`)));
  if (sum.dday > 0) card.append(h('p', { class: 'shot-note', text: `${sum.drug.missed} (${sum.drug.name} 허가사항)` }));
  return card;
}

function effectsBrief(now) {
  const recent = db.store.effects.filter((e) => now - e.ts < 14 * DAY).slice(-1)[0];
  const card = h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', { text: '최근 부작용' }), h('a', { class: 'link', href: '#/shot/effects', text: recent ? '전체 보기' : '기록하기' })));
  if (!recent) card.append(h('p', { class: 'muted', text: '주사 뒤 겪은 불편한 증상이 있으면 적어 두세요.' }));
  else card.append(effectRow(recent, () => go('#/shot/effects')));
  return card;
}

function levelCard(sum, shots, now, charts) {
  const drug = sum.drug;
  const mine = shots.filter((s) => s.drug === drug.id);
  const t0 = Math.max(mine[0].ts - DAY, now - 35 * DAY);
  const t1 = now + 10 * DAY;
  const points = levelSeries(mine, drug.id, t0, t1, 3);
  if (!points.some((p) => p.t === now)) {
    points.push({ t: now, y: sum.level });
    points.sort((a, b) => a.t - b.t);
  }
  const fig = h('figure', { class: 'card chart-card' },
    h('figcaption', {}, h('span', { class: 'fig-title', text: '예상 체내 용량' }), h('span', { class: 'fig-sub', text: '반감기로 어림한 값' })),
    h('div', { class: 'level-now' },
      h('strong', { text: mg2(sum.level) }), h('span', { text: 'mg' }),
      h('span', { class: 'muted small', text: sum.rising ? '· 아직 올라가는 중' : `· 마지막 주사 뒤 최고치의 ${sum.pctOfPeak}%` })));
  const host = h('div', { class: 'chart' });
  fig.append(legend([], '세로 점선: 주사 맞은 때(용량)'), host);
  charts.push(lineChart(host, {
    series: [{ name: '예상 체내 용량', cls: 's1', points }],
    markers: mine.map((s) => ({ t: s.ts, label: doseText(s.dose) })),
    nowMark: { t: now, y: sum.level, text: '지금' },
    unit: 'mg', yFmt: (v) => String(Math.round(v * 100) / 100), yMin: 0, area: true, dots: false, endLabel: false,
    t0, t1, height: 220, label: '예상 체내 용량 그래프',
  }));

  // 표로 보기: 하루 한 줄(낮 12시 기준)
  const today = localDate(now);
  const rows = [];
  for (let t = toTs(localDate(t0), '12:00'); t <= t1; t += DAY) {
    if (t >= t0) rows.push({ d: localDate(t), y: levelAt(mine, drug.id, t) });
  }
  fig.append(h('details', { class: 'table-view' },
    h('summary', { text: '표로 보기' }),
    h('table', { class: 'data-table' },
      h('thead', {}, h('tr', {}, ['날짜 (낮 12시)', '예상 체내 용량'].map((x) => h('th', { scope: 'col', text: x })))),
      h('tbody', {}, rows.map((x) => h('tr', {},
        h('td', { text: `${fmtDay(x.d)}${x.d === today ? ' · 오늘' : ''}` }),
        h('td', { text: `${mg2(x.y)} mg` })))))));
  fig.append(h('p', { class: 'muted small', text: `${drug.name}의 반감기를 ${drug.halfLifeText}, 맞은 뒤 ${drug.peakText} 최고치(허가사항 범위 ${drug.tmaxText})로 보고 주사한 양에서 어림한 값입니다. 실제 혈중 농도나 효과와는 다를 수 있습니다.` }));
  if (mine.length < shots.length) fig.append(h('p', { class: 'muted small', text: '다른 약을 맞은 기록은 이 계산에 넣지 않았습니다.' }));
  return fig;
}

function shotRow(s) {
  const sub = [siteLabel(s.site), s.memo].filter(Boolean).join(' · ') || '부위를 적지 않음';
  return h('button', { type: 'button', class: 'shot-row', onclick: () => openShotForm(s) },
    h('span', { class: 'shot-dose' }, String(s.dose), h('small', { text: 'mg' })),
    h('span', { class: 'item-main' },
      h('strong', { text: `${fmtDay(s.d, { year: true })} ${fmtClock(localTime(s.ts))}` }),
      h('span', { class: 'muted', text: sub })),
    s.site ? siteGlyph(s.site, 34) : null);
}

function historySection(shots) {
  const card = h('div', { class: 'card list-card' });
  shotGroups(shots).forEach((g, i) => {
    const drug = SHOT_DRUG[g.drug];
    const det = h('details', { class: 'shot-group', open: i === 0 },
      h('summary', {},
        h('span', { class: 'item-ic' }, icon('syringe', 20)),
        h('span', { class: 'item-main' },
          h('strong', { text: `${drug ? drug.name : g.drug} ${doseText(g.dose)}` }),
          h('span', { class: 'muted', text: `${periodText(g.from, g.to, i === 0)} · ${g.items.length}회` })),
        h('span', { class: 'chev' }, icon('next', 18))));
    g.items.forEach((s) => det.append(shotRow(s)));
    card.append(det);
  });
  return h('section', { class: 'section' }, h('h2', { class: 'section-title', text: '주사 기록' }), card);
}

function guideCard(drug) {
  return h('section', { class: 'card' },
    h('h2', { text: `${drug.name} 알아 둘 점` }),
    h('ul', { class: 'notes' }, [drug.schedule, drug.missed, ...drug.extra, ...SHOT_COMMON_NOTES].map((t) => h('li', { text: t }))),
    srcLine(drug.sources),
    h('p', { class: 'disclaimer', text: '허가사항을 옮긴 참고 내용이며 진단이나 처방이 아닙니다.' }));
}

function shotsTab(body, charts) {
  const now = Date.now();
  const shots = db.store.shots;
  const prefs = db.shotPrefs();
  const sum = shotSummary(shots, now);
  body.append(statusCard(sum, shots, prefs));
  if (sum) body.append(effectsBrief(now), levelCard(sum, shots, now, charts), historySection(shots));
  body.append(guideCard(sum ? sum.drug : SHOT_DRUG[prefs.drug] || SHOT_DRUGS[0]));
  if (sum) body.append(fab('기록하기', () => openShotForm(null)));
}

// ── 체중 변화 탭 ────────────────────────────────────────────────────
function weightTab(body, charts) {
  const prefs = db.shotPrefs();
  const shots = db.store.shots;
  const recs = db.recordsOf('weight');
  const prog = weightProgress(recs.map((x) => ({ ts: x.ts, kg: x.v.kg })), shots, prefs);
  if (!prog) {
    body.append(h('div', { class: 'card empty-card' },
      h('p', { text: '아직 체중 기록이 없습니다. 체중을 적으면 주사를 맞은 날과 함께 변화를 보여 줍니다.' }),
      h('a', { class: 'btn primary', href: '#/input/weight', text: '체중 기록하기' }),
      h('button', { type: 'button', class: 'btn ghost', onclick: () => openManage() }, '목표 체중 정하기')));
    return;
  }

  let title;
  if (prog.goal == null) title = '목표 체중을 정해 보세요';
  else if (prog.left > 0) title = `목표까지 ${kg1(prog.left)} 남았습니다`;
  else title = '목표 체중에 도달했습니다';
  const change = prog.change < 0 ? `시작보다 ${kg1(-prog.change)} 줄었습니다` : prog.change > 0 ? `시작보다 ${kg1(prog.change)} 늘었습니다` : '시작 체중과 같습니다';
  const cell = (label, value) => h('div', {}, h('dt', { text: label }), h('dd', { text: value }));
  body.append(h('section', { class: 'card' },
    h('h2', { text: title }),
    prog.pct != null ? meter(prog.pct * 100, 100, '목표까지 온 정도') : null,
    h('dl', { class: 'trio' },
      cell('시작 체중', kg1(prog.start)),
      h('span', { class: 'trio-arrow', 'aria-hidden': 'true' }, icon('next', 16)),
      cell('현재 체중', kg1(prog.cur)),
      h('span', { class: 'trio-arrow', 'aria-hidden': 'true' }, icon('next', 16)),
      cell('목표 체중', prog.goal == null ? '–' : kg1(prog.goal))),
    h('p', { class: 'change-line', text: change }),
    h('div', { class: 'btn-row' },
      h('button', { type: 'button', class: 'btn ghost', onclick: () => openManage() }, prog.goal == null ? '목표 정하기' : '시작·목표 고치기'),
      h('a', { class: 'btn primary', href: '#/input/weight', text: '체중 기록하기' }))));

  // 그래프: 첫 주사 일주일 전부터(최대 1년). 주사가 없으면 체중 기록 전체.
  const now = Date.now();
  const t1 = toTs(localDate(now), '23:59');
  let t0 = shots.length ? shots[0].ts - 7 * DAY : recs[0].ts - DAY;
  t0 = Math.max(t0, now - 365 * DAY);
  let inRange = recs.filter((x) => x.ts >= t0);
  if (!inRange.length) { inRange = recs; t0 = recs[0].ts - DAY; }
  const fig = h('figure', { class: 'card chart-card' },
    h('figcaption', {}, h('span', { class: 'fig-title', text: '체중 변화' }), h('span', { class: 'fig-sub', text: `기록 ${inRange.length}건` })));
  if (shots.length) fig.append(legend([], '세로 점선: 주사 맞은 때(용량)'));
  const host = h('div', { class: 'chart' });
  fig.append(host);
  body.append(fig);
  charts.push(lineChart(host, {
    series: [{ name: '체중', cls: 's1', points: inRange.map((x) => ({ t: x.ts, y: x.v.kg })) }],
    markers: shots.map((s) => ({ t: s.ts, label: doseText(s.dose) })), markerGap: 400, // 용량이 바뀔 때만 글자를 적는다
    unit: 'kg', yFmt: (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1)), t0, t1, height: 230, label: '체중 변화 그래프',
  }));

  // 목록: 바로 앞 기록과의 차이를 함께 보여 준다
  const list = h('div', { class: 'card list-card' });
  const shown = [...recs].reverse().slice(0, 30);
  shown.forEach((x) => {
    const idx = recs.indexOf(x);
    const before = idx > 0 ? recs[idx - 1] : null;
    let delta = null;
    if (before) {
      const diff = Math.round((x.v.kg - before.v.kg) * 10) / 10;
      delta = diff === 0
        ? h('span', { class: 'delta', text: '변화 없음' })
        : h('span', { class: `delta ${diff < 0 ? 'down' : 'up'}`, text: `${diff < 0 ? '▼' : '▲'} ${kg1(Math.abs(diff))}` });
    }
    list.append(h('a', { class: 'rec-row', href: `#/input/weight?id=${encodeURIComponent(x.id)}` },
      h('span', { class: 'rec-main grow' },
        h('span', { class: 'rec-title big', text: kg1(x.v.kg) }),
        h('span', { class: 'rec-sub', text: `${fmtDay(x.d, { year: true })} ${fmtClock(localTime(x.ts))}` })),
      delta));
  });
  body.append(h('h2', { class: 'section-title', text: '체중 기록' }), list);
  if (recs.length > shown.length) body.append(h('a', { class: 'btn ghost wide', href: '#/records?type=weight', text: `기록 화면에서 전체 ${recs.length}건 보기` }));
  body.append(h('p', { class: 'disclaimer pad', text: DISCLAIMER }));
}

// ── 부작용 탭 ───────────────────────────────────────────────────────
function effectRow(e, onClick) {
  const lv = EFFECT_LEVEL[e.severity] || EFFECT_LEVEL[1];
  const names = e.symptoms.map((k) => EFFECT_NAME[k]).join(' · ') || '증상';
  return h('button', { type: 'button', class: 'item-row', onclick: onClick },
    h('span', { class: 'item-main' },
      h('strong', { text: names }),
      h('span', { class: 'muted', text: [`${fmtDay(e.d)} ${fmtClock(localTime(e.ts))}`, e.memo].filter(Boolean).join(' · ') })),
    badge(lv.level, lv.name, 'sm'));
}

function openEffectForm(effect) {
  const stamp = effect ? effect.ts : Date.now();
  const st = {
    symptoms: new Set(effect ? effect.symptoms : []), severity: effect ? effect.severity : 1,
    date: localDate(stamp), time: localTime(stamp), memo: effect ? effect.memo : '',
  };
  const symRow = h('div', { class: 'chips', role: 'group', 'aria-label': '증상' }, SIDE_EFFECTS.map(([k, name]) => {
    const b = h('button', { type: 'button', class: 'chip', text: name });
    const sync = () => { b.classList.toggle('on', st.symptoms.has(k)); b.setAttribute('aria-pressed', st.symptoms.has(k) ? 'true' : 'false'); };
    b.addEventListener('click', () => { if (st.symptoms.has(k)) st.symptoms.delete(k); else st.symptoms.add(k); sync(); });
    sync();
    return b;
  }));
  const sevRow = chips(EFFECT_LEVELS.map(([k, name]) => [String(k), name]), String(st.severity), (v) => { st.severity = Number(v); sevRow.select(v); }, { label: '정도' });
  const memoIn = h('input', { type: 'text', class: 'text-input', maxlength: 200, placeholder: '예: 저녁 먹고 한 시간쯤 뒤부터', value: st.memo });
  memoIn.addEventListener('input', () => { st.memo = memoIn.value; });

  const save = h('button', { type: 'button', class: 'btn primary', text: effect ? '수정 저장' : '저장' });
  save.addEventListener('click', async () => {
    if (!st.symptoms.size && !st.memo.trim()) { toast('증상을 하나 이상 고르거나 메모를 적어 주세요'); return; }
    const ts = toTs(st.date, st.time);
    if (ts > Date.now() + 5 * 60000) { toast('앞날의 시간은 기록할 수 없습니다'); return; }
    await db.saveEffect({ ...(effect || {}), ts, symptoms: [...st.symptoms], severity: st.severity, memo: st.memo });
    sheet.close();
    toast('저장했습니다');
    refresh();
  });
  const buttons = h('div', { class: 'btn-row' });
  if (effect) {
    buttons.append(h('button', { type: 'button', class: 'btn ghost danger-text', onclick: async () => {
      if (!(await confirmSheet('이 기록을 삭제할까요?', { ok: '삭제', danger: true }))) return;
      await db.deleteEffect(effect.id);
      sheet.close();
      toast('삭제했습니다');
      refresh();
    } }, '삭제'));
  }
  buttons.append(save);
  const sheet = openSheet(effect ? '부작용 기록 고치기' : '부작용 기록', h('div', {},
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '겪은 증상 (여러 개 고를 수 있음)' }), symRow),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '정도' }), sevRow),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '겪은 날짜와 시간' }), whenInputs(st)),
    field('메모 (선택)', memoIn),
    buttons));
}

function effectsTab(body) {
  body.append(h('p', { class: 'muted pad small', text: EFFECT_NOTE }));
  const list = [...db.store.effects].reverse();
  if (!list.length) {
    body.append(h('div', { class: 'card empty-card' },
      h('p', { text: '기록한 증상이 없습니다. 주사 뒤 불편한 점이 있으면 적어 두었다가 진료 때 보여 주세요.' }),
      h('button', { type: 'button', class: 'btn primary', onclick: () => openEffectForm(null) }, icon('plus', 20), '부작용 기록하기')));
    return;
  }
  const card = h('div', { class: 'card list-card' });
  list.slice(0, 100).forEach((e) => card.append(effectRow(e, () => openEffectForm(e))));
  body.append(card, fab('기록하기', () => openEffectForm(null)));
}

// ── 화면 ────────────────────────────────────────────────────────────
export function render(root, r) {
  const tab = TABS.some(([k]) => k === r.arg) ? r.arg : 'shots';
  const charts = [];
  const tabRow = chips(TABS, tab, (t) => go(t === 'shots' ? '#/shot' : `#/shot/${t}`), { label: '보기' });
  tabRow.classList.add('tabs3');
  const body = h('div', {});
  root.append(tabRow, body);
  if (tab === 'weight') weightTab(body, charts);
  else if (tab === 'effects') effectsTab(body);
  else shotsTab(body, charts);
  root.append(h('div', { class: 'fab-space' }));
  // 「오늘」 화면이나 알람에서 "기록하기"로 들어온 경우: 바로 입력 창을 연다
  if (tab === 'shots' && r.query.new) {
    history.replaceState(null, '', '#/shot');
    openShotForm(null);
  }
  return () => charts.forEach((c) => c.destroy());
}
