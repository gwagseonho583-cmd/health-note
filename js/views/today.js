// 오늘 화면: 약 체크 · 병원 일정 · 다이어트 주사 · 최근 측정 · 생활 습관
// 무엇을 보일지와 순서는 「항목 편집」(#/items)에서 정한다.
import { DISCLAIMER, EXERCISE } from '../ranges.js';
import { hintFor, exerciseSummary, durText, valueText } from '../classify.js';
import { shotSummary, shotName, stockLeft, siteLabel } from '../shot.js';
import * as db from '../db.js';
import { h, clear, badge, icon, toast, meter, openSheet } from '../ui.js';
import { describeRecord } from './common.js';
import { ddayRing, nextLine } from './shot.js';
import { pedometer } from '../pedometer.js';
import { localDate, localTime, lastDays, fmtDay, fmtClock, relDay, dayDiff, fmtInt } from '../util.js';
import { refresh } from '../nav.js';

function welcome() {
  const p = db.profile();
  const first = db.shownMetrics('measure').slice(0, 3);
  return h('section', { class: 'card welcome' },
    h('h2', { text: '내 건강수첩을 시작합니다' }),
    h('p', { text: '수치를 적으면 정상 범위와 바로 비교해 드립니다. 기록은 이 기기 안에만 저장됩니다.' }),
    first.length ? h('p', { class: 'muted small', text: '먼저 기록할 항목을 골라 보세요.' }) : null,
    first.length ? h('div', { class: 'btn-row' }, first.map((m, i) => h('a', { class: `btn ${i ? 'ghost' : 'primary'}`, href: `#/input/${m.id}`, text: m.name }))) : null,
    p.heightCm && p.sex ? null : h('p', { class: 'muted small' },
      '키와 성별을 넣으면 정상 체중과 허리둘레 기준을 계산합니다. ',
      h('a', { class: 'link', href: '#/more', text: '설정에서 넣기' })));
}

function backupNotice() {
  if (db.store.records.length < 5) return null;
  const last = db.getSetting('lastBackupAt', 0);
  const days = last ? Math.floor((Date.now() - last) / 86400000) : null;
  if (days != null && days < 30) return null;
  return h('section', { class: 'card notice' },
    h('p', { text: days == null
      ? '아직 백업한 적이 없습니다. 폰을 바꾸거나 브라우저 자료를 지우면 기록이 사라질 수 있습니다.'
      : `마지막 백업이 ${days}일 전입니다. 백업 파일을 새로 저장해 두세요.` }),
    h('a', { class: 'btn ghost', href: '#/more', text: '백업하러 가기' }));
}

function medsCard(today) {
  const meds = db.store.meds.filter((m) => m.active && m.slots.length);
  const card = h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', { text: '오늘 먹을 약' }), h('a', { class: 'link', href: '#/meds', text: meds.length ? '약 관리' : '약 등록' })));
  if (!meds.length) {
    card.append(h('p', { class: 'muted', text: '먹는 약을 등록하면 여기서 먹었는지 체크하고, 먹을 시간에 알람을 받을 수 있습니다.' }));
    return card;
  }
  const alarm = db.alarmPrefs();
  const status = h('p', { class: 'muted small' });
  const total = meds.reduce((a, m) => a + m.slots.length, 0);
  function drawStatus() {
    let taken = 0;
    for (const m of meds) for (const s of m.slots) if (db.medTaken(today, m.id, s)) taken += 1;
    status.textContent = taken >= total ? '오늘 약을 모두 먹었습니다 ✓' : `${total}번 중 ${taken}번 먹음 · 남은 ${total - taken}번`;
  }
  for (const [slot, slotName] of db.SLOTS) {
    const list = meds.filter((m) => m.slots.includes(slot));
    if (!list.length) continue;
    const rings = alarm.on && list.some((m) => m.alarm !== false);
    card.append(h('div', { class: 'slot-name' }, slotName,
      rings ? h('a', { class: 'slot-alarm', href: '#/alarms', 'aria-label': `${slotName} 알람 ${fmtClock(alarm.times[slot])}, 알람 설정 열기` }, icon('bell', 14), fmtClock(alarm.times[slot])) : null));
    for (const med of list) {
      const id = `med-${med.id}-${slot}`;
      const cb = h('input', { type: 'checkbox', id, checked: db.medTaken(today, med.id, slot) });
      cb.addEventListener('change', async () => {
        await db.setMedTaken(today, med.id, slot, cb.checked);
        drawStatus();
      });
      card.append(h('label', { class: 'check-row', for: id }, cb,
        h('span', {}, h('strong', { text: med.name }), med.dose ? h('span', { class: 'muted', text: ` ${med.dose}` }) : null)));
    }
  }
  drawStatus();
  card.append(status);
  return card;
}

function apptCard(today) {
  const upcoming = db.store.appts
    .filter((a) => !a.done && a.date >= today)
    .sort((a, b) => (`${a.date} ${a.time}` < `${b.date} ${b.time}` ? -1 : 1));
  const card = h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', { text: '병원 일정' }), h('a', { class: 'link', href: '#/appts', text: upcoming.length ? '일정 관리' : '일정 등록' })));
  if (!upcoming.length) {
    card.append(h('p', { class: 'muted', text: '다가오는 진료 일정이 없습니다.' }));
    return card;
  }
  for (const a of upcoming.slice(0, 2)) {
    const dd = dayDiff(a.date, today);
    card.append(h('div', { class: 'appt-row' },
      h('span', { class: 'dday', text: dd === 0 ? '오늘' : dd === 1 ? '내일' : `${dd}일 뒤` }),
      h('span', { class: 'appt-main' },
        h('strong', { text: `${fmtDay(a.date)}${a.time ? ` ${fmtClock(a.time)}` : ''}` }),
        a.place || a.memo ? h('span', { class: 'muted small', text: [a.place, a.memo].filter(Boolean).join(' · ') }) : null)));
  }
  if (upcoming.length > 2) card.append(h('p', { class: 'muted small', text: `그 밖에 ${upcoming.length - 2}건이 더 있습니다.` }));
  return card;
}

function shotCard() {
  const shots = db.store.shots;
  const sum = shotSummary(shots, Date.now());
  const card = h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', { text: '다이어트 주사' }), h('a', { class: 'link', href: '#/shot', text: sum ? '기록 보기' : '시작하기' })));
  if (!sum) {
    card.append(
      h('p', { class: 'muted', text: '마운자로·위고비 주사를 맞은 날을 적어 두면 다음 주사일과 남은 횟수를 알려 줍니다.' }),
      h('div', { class: 'btn-row' }, h('a', { class: 'btn ghost', href: '#/shot?new=1' }, icon('plus', 18), '첫 주사 기록하기')));
    return card;
  }
  const left = stockLeft(db.shotPrefs(), shots);
  const bits = [left == null ? '' : left > 0 ? `남은 횟수 ${left}회` : '남은 주사 없음', sum.last.site ? `최근 부위 ${siteLabel(sum.last.site)}` : ''].filter(Boolean);
  card.append(
    h('a', { class: 'shot-top as-link', href: '#/shot' },
      ddayRing(sum),
      h('span', { class: 'shot-main' },
        h('strong', { text: shotName(sum.last) }),
        h('span', { class: 'muted small', text: nextLine(sum) }),
        bits.length ? h('span', { class: 'muted small', text: bits.join(' · ') }) : null)),
    h('div', { class: 'btn-row' }, h('a', { class: `btn ${sum.dday >= 0 ? 'primary' : 'ghost'}`, href: '#/shot?new=1' }, icon('plus', 18), '주사 기록하기')));
  return card;
}

function sectionHead(title) {
  return h('div', { class: 'section-head' },
    h('h2', { class: 'section-title', text: title }),
    h('a', { class: 'link', href: '#/items', text: '편집' }));
}

function measures() {
  const shown = db.shownMetrics('measure');
  if (!shown.length) return null;
  const wrap = h('section', { class: 'section' }, sectionHead('최근 측정'));
  const grid = h('div', { class: 'mcards' });
  const missing = [];
  for (const m of shown) {
    const rec = db.latest(m.id);
    if (!rec) { missing.push(m); continue; }
    const d = describeRecord(rec);
    grid.append(h('a', { class: 'mcard', href: `#/input/${m.id}` },
      h('div', { class: 'mcard-top' },
        h('span', { class: 'mcard-name', text: m.name }),
        h('span', { class: 'mcard-when', text: `${relDay(rec.d)} ${localTime(rec.ts)}` })),
      h('div', { class: `mcard-value${m.id === 'lipid' ? ' long' : ''}` },
        valueText(m.id, rec.v),
        m.id === 'lipid' ? null : h('span', { class: 'mcard-unit', text: ` ${m.unit}` })),
      badge(d.res.level, d.res.label, 'sm'),
      h('div', { class: 'mcard-hint', text: hintFor(m.id, db.ctx(rec.tag)) })));
  }
  if (grid.children.length) wrap.append(grid);
  if (missing.length) {
    wrap.append(h('div', { class: 'add-chips' }, missing.map((m) => h('a', { class: 'chip add', href: `#/input/${m.id}` }, icon('plus', 16), m.name))));
  }
  return wrap;
}

function habitRow(name, valueStr, action, bar) {
  return h('div', { class: 'habit-row' },
    h('div', { class: 'habit-line' }, h('strong', { text: name }), h('span', { class: 'habit-val', text: valueStr }), action),
    bar);
}

// ── 걸음 수: 직접 넣거나, 화면이 켜져 있는 동안 움직임으로 센다 ─────
function startPedometer(done) {
  const run = async () => {
    const res = await pedometer.start();
    if (!res.ok) toast(res.reason === 'denied' ? '움직임 센서 사용이 허용되지 않았습니다' : '이 기기에서는 움직임 센서를 쓸 수 없습니다');
    done();
  };
  if (db.getSetting('pedIntroSeen', false)) { run(); return; }
  const sheet = openSheet('걸음 측정', h('div', {},
    h('p', { text: '웹앱은 폰에 들어 있는 만보기 센서 값을 읽을 수 없습니다. 그래서 이 화면이 켜져 있는 동안 폰의 움직임으로 걸음을 셉니다.' }),
    h('ul', { class: 'notes' },
      h('li', { text: '측정하는 동안 화면이 꺼지지 않게 해 둡니다. 화면을 끄거나 다른 앱으로 넘어가면 세지 못합니다.' }),
      h('li', { text: '폰을 손에 들거나 주머니에 넣고 걸으세요. 실제 걸음과 조금 차이가 날 수 있습니다.' }),
      h('li', { text: '하루 전체 걸음 수는 삼성 헬스 같은 만보기 앱의 숫자를 「입력」으로 넣는 쪽이 정확합니다.' })),
    h('div', { class: 'btn-row' },
      h('button', { type: 'button', class: 'btn ghost', onclick: () => sheet.close() }, '취소'),
      h('button', { type: 'button', class: 'btn primary', onclick: () => {
        // 센서 사용 허락은 "누른 바로 그 순간"에 물어야 해서, 다른 일보다 먼저 측정을 시작한다
        sheet.close();
        run();
        db.setSetting('pedIntroSeen', true);
      } }, '측정 시작'))));
}

function stepsRow(today, g, cleanups) {
  const val = h('span', { class: 'habit-val' });
  const barHost = h('div', {});
  const note = h('p', { class: 'habit-note', hidden: true, text: '화면이 켜져 있는 동안만 셉니다. 화면이 꺼지지 않게 해 두었습니다.' });
  const btn = h('button', { type: 'button', class: 'btn ghost sm' });
  function draw() {
    const on = pedometer.on;
    const rec = db.dayRecords('steps', today).slice(-1)[0];
    const steps = on ? pedometer.count : rec ? rec.v.count : 0;
    val.textContent = `${on ? '측정 중 · ' : ''}${fmtInt(steps)} / ${fmtInt(g.steps)}보`;
    barHost.replaceChildren(meter(steps, g.steps, '오늘 걸음 수'));
    btn.textContent = on ? '중지' : '측정';
    btn.classList.toggle('primary', on);
    btn.classList.toggle('ghost', !on);
    btn.setAttribute('aria-label', on ? '걸음 측정 중지' : '걸음 측정 시작');
    note.hidden = !on;
  }
  btn.addEventListener('click', async () => {
    if (pedometer.on) {
      await pedometer.stop();
      toast(`걸음 측정을 멈췄습니다 (이번에 ${fmtInt(pedometer.session)}보)`);
    } else startPedometer(draw);
  });
  cleanups.push(pedometer.subscribe((ev) => {
    if (ev === 'nosensor') toast('움직임 센서 값이 오지 않아 측정을 멈췄습니다. 폰에서 열어 주세요.');
    draw();
  }));
  draw();
  return h('div', { class: 'habit-row' },
    h('div', { class: 'habit-line' },
      h('strong', { text: '걸음 수' }), val,
      h('span', { class: 'quick-inline' }, btn, h('a', { class: 'btn ghost sm', href: '#/input/steps', text: '입력' }))),
    barHost, note);
}

// ── 물: 빠른 단추 + 직접 입력 ───────────────────────────────────────
async function addWater(ml) {
  await db.saveRecord({ type: 'water', ts: Date.now(), v: { ml }, tag: '', memo: '' });
  db.requestPersist();
  toast(`물 ${fmtInt(ml)}mL를 기록했습니다`);
}

function openWaterSheet(today, goalMl) {
  let changed = false;
  const input = h('input', {
    class: 'num-input', type: 'number', inputmode: 'numeric', min: 10, max: 3000, step: 10, placeholder: '0', 'aria-label': '마신 양 (mL)',
  });
  const total = h('p', { class: 'muted small' });
  const listHost = h('div', { class: 'mini-list' });

  function drawList() {
    const recs = db.dayRecords('water', today);
    total.textContent = `오늘 마신 양 ${fmtInt(recs.reduce((a, x) => a + x.v.ml, 0))} / ${fmtInt(goalMl)}mL`;
    clear(listHost);
    for (const rec of [...recs].reverse()) {
      listHost.append(h('div', { class: 'mini-row' },
        h('span', { class: 'mini-when', text: fmtClock(localTime(rec.ts)) }),
        h('strong', { text: `${fmtInt(rec.v.ml)}mL` }),
        h('button', { type: 'button', class: 'btn ghost sm danger-text', 'aria-label': `${fmtClock(localTime(rec.ts))} ${rec.v.ml}mL 기록 지우기`, onclick: async () => {
          await db.deleteRecord(rec.id);
          changed = true;
          drawList();
        } }, '지우기')));
    }
  }

  const add = async () => {
    const n = Math.round(Number(input.value));
    if (input.value === '' || !Number.isFinite(n) || n < 10 || n > 3000) { toast('10~3000 사이로 넣어 주세요'); input.focus(); return; }
    await addWater(n);
    changed = true;
    sheet.close();
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });

  const sheet = openSheet('물 마신 양', h('div', {},
    h('label', { class: 'num-wrap big' }, input, h('span', { class: 'num-unit', text: 'mL' })),
    h('div', { class: 'quick' }, [100, 150, 200, 250, 300, 500].map((ml) => h('button', {
      type: 'button', class: 'chip', onclick: () => { input.value = ml; input.focus(); },
    }, `${ml}mL`))),
    h('button', { type: 'button', class: 'btn primary big', onclick: add }, '기록'),
    h('h3', { class: 'mini-title', text: '오늘 기록' }),
    total, listHost,
    h('p', { class: 'muted small' }, '빠른 단추의 양은 ', h('a', { class: 'link', href: '#/more', text: '설정 › 내 목표' }), '에서 바꿉니다.')),
  { onClose: () => { if (changed) refresh(); } });
  drawList();
  input.focus();
}

function waterRow(today, g) {
  const water = db.dayRecords('water', today).reduce((a, x) => a + x.v.ml, 0);
  const quick = h('span', { class: 'quick-inline' },
    db.waterQuick().map((ml) => h('button', {
      type: 'button', class: 'btn ghost sm', 'aria-label': `물 ${ml}mL 더하기`,
      onclick: async () => { await addWater(ml); refresh(); },
    }, `+${ml}`)),
    h('button', { type: 'button', class: 'btn ghost sm', 'aria-label': '물 마신 양 직접 입력', onclick: () => openWaterSheet(today, g.waterMl) }, icon('edit', 16), '직접'));
  return habitRow('물', `${fmtInt(water)} / ${fmtInt(g.waterMl)}mL`, quick, meter(water, g.waterMl, '오늘 마신 물'));
}

function sleepRow(today) {
  const sleepRec = db.latest('sleep');
  const recent = sleepRec && dayDiff(today, sleepRec.d) <= 1 ? sleepRec : null;
  const info = recent ? describeRecord(recent) : null;
  return habitRow('수면',
    recent ? `${durText(recent.v.min)} (${relDay(recent.d)})` : `기록 없음 · ${hintFor('sleep', db.ctx())}`,
    h('a', { class: 'btn ghost sm', href: '#/input/sleep', text: '입력' }),
    info ? badge(info.res.level, info.res.label, 'sm') : null);
}

function exerciseRow(today) {
  const s = exerciseSummary(db.store.records, today, lastDays(7, today));
  return habitRow('운동 (최근 7일)',
    `유산소 ${s.aerobic}/${EXERCISE.weeklyMin}분 · 근력 ${s.strengthDays}/${EXERCISE.strengthDays}일`,
    h('a', { class: 'btn ghost sm', href: '#/input/exercise', text: '입력' }),
    meter(s.aerobic, EXERCISE.weeklyMin, '최근 7일 유산소 운동'));
}

function habits(today, cleanups) {
  const shown = db.shownMetrics('habit');
  if (!shown.length) return null;
  const g = db.goals();
  const card = h('div', { class: 'card habit-card' });
  for (const m of shown) {
    if (m.id === 'steps') card.append(stepsRow(today, g, cleanups));
    else if (m.id === 'water') card.append(waterRow(today, g));
    else if (m.id === 'sleep') card.append(sleepRow(today));
    else if (m.id === 'exercise') card.append(exerciseRow(today));
  }
  return h('section', { class: 'section' }, sectionHead('생활 습관'), card);
}

export function render(root) {
  const today = localDate();
  const cleanups = [];
  const lay = db.layout();
  root.append(h('div', { class: 'today-head' },
    h('p', { class: 'today-date', text: fmtDay(today, { year: true }) }),
    h('a', { class: 'link ic-link', href: '#/items' }, icon('sliders', 16), '항목 편집')));
  if (!db.store.records.length && !db.store.shots.length) root.append(welcome());
  const notice = backupNotice();
  if (notice) root.append(notice);
  if (lay.sections.meds) root.append(medsCard(today));
  if (lay.sections.appts) root.append(apptCard(today));
  if (lay.sections.shot) root.append(shotCard());
  const m = measures();
  if (m) root.append(m);
  const hb = habits(today, cleanups);
  if (hb) root.append(hb);
  root.append(h('p', { class: 'disclaimer pad', text: DISCLAIMER }));
  return () => cleanups.forEach((fn) => fn());
}
