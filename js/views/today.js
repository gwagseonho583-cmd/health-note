// 오늘 화면: 약 체크 · 병원 일정 · 최근 측정 · 생활 습관
import { METRICS, DISCLAIMER, EXERCISE } from '../ranges.js';
import { hintFor, exerciseSummary, durText, valueText } from '../classify.js';
import * as db from '../db.js';
import { h, badge, icon, toast, meter } from '../ui.js';
import { describeRecord } from './common.js';
import { localDate, localTime, lastDays, fmtDay, fmtClock, relDay, dayDiff, fmtInt } from '../util.js';
import { refresh } from '../nav.js';

function welcome() {
  const p = db.profile();
  return h('section', { class: 'card welcome' },
    h('h2', { text: '내 건강수첩을 시작합니다' }),
    h('p', { text: '수치를 적으면 정상 범위와 바로 비교해 드립니다. 기록은 이 기기 안에만 저장됩니다.' }),
    h('p', { class: 'muted small', text: '먼저 기록할 항목을 골라 보세요.' }),
    h('div', { class: 'btn-row' },
      h('a', { class: 'btn primary', href: '#/input/bp', text: '혈압' }),
      h('a', { class: 'btn ghost', href: '#/input/glucose', text: '혈당' }),
      h('a', { class: 'btn ghost', href: '#/input/weight', text: '체중' })),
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
    card.append(h('p', { class: 'muted', text: '먹는 약을 등록하면 여기서 먹었는지 체크할 수 있습니다.' }));
    return card;
  }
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
    card.append(h('div', { class: 'slot-name', text: slotName }));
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

function measures() {
  const wrap = h('section', { class: 'section' }, h('h2', { class: 'section-title', text: '최근 측정' }));
  const grid = h('div', { class: 'mcards' });
  const missing = [];
  for (const m of METRICS.filter((x) => x.group === 'measure')) {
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

function habits(today) {
  const g = db.goals();
  const card = h('div', { class: 'card habit-card' });

  const stepsRec = db.dayRecords('steps', today).slice(-1)[0];
  const steps = stepsRec ? stepsRec.v.count : 0;
  card.append(habitRow('걸음 수', `${fmtInt(steps)} / ${fmtInt(g.steps)}보`,
    h('a', { class: 'btn ghost sm', href: '#/input/steps', text: '입력' }), meter(steps, g.steps, '오늘 걸음 수')));

  const water = db.dayRecords('water', today).reduce((a, x) => a + x.v.ml, 0);
  const quick = h('span', { class: 'quick-inline' }, [200, 300].map((ml) => h('button', {
    type: 'button', class: 'btn ghost sm', 'aria-label': `물 ${ml}mL 더하기`,
    onclick: async () => {
      await db.saveRecord({ type: 'water', ts: Date.now(), v: { ml }, tag: '', memo: '' });
      toast(`물 ${ml}mL를 기록했습니다`);
      refresh();
    },
  }, `+${ml}`)));
  card.append(habitRow('물', `${fmtInt(water)} / ${fmtInt(g.waterMl)}mL`, quick, meter(water, g.waterMl, '오늘 마신 물')));

  const sleepRec = db.latest('sleep');
  const sleepRecent = sleepRec && dayDiff(today, sleepRec.d) <= 1 ? sleepRec : null;
  const sleepInfo = sleepRecent ? describeRecord(sleepRecent) : null;
  card.append(habitRow('수면',
    sleepRecent ? `${durText(sleepRecent.v.min)} (${relDay(sleepRecent.d)})` : `기록 없음 · ${hintFor('sleep', db.ctx())}`,
    h('a', { class: 'btn ghost sm', href: '#/input/sleep', text: '입력' }),
    sleepInfo ? badge(sleepInfo.res.level, sleepInfo.res.label, 'sm') : null));

  const s = exerciseSummary(db.store.records, today, lastDays(7, today));
  card.append(habitRow('운동 (최근 7일)',
    `유산소 ${s.aerobic}/${EXERCISE.weeklyMin}분 · 근력 ${s.strengthDays}/${EXERCISE.strengthDays}일`,
    h('a', { class: 'btn ghost sm', href: '#/input/exercise', text: '입력' }),
    meter(s.aerobic, EXERCISE.weeklyMin, '최근 7일 유산소 운동')));

  return h('section', { class: 'section' }, h('h2', { class: 'section-title', text: '생활 습관' }), card);
}

export function render(root) {
  const today = localDate();
  root.append(h('p', { class: 'today-date', text: fmtDay(today, { year: true }) }));
  if (!db.store.records.length) root.append(welcome());
  const notice = backupNotice();
  if (notice) root.append(notice);
  root.append(medsCard(today), apptCard(today), measures(), habits(today), h('p', { class: 'disclaimer pad', text: DISCLAIMER }));
}
