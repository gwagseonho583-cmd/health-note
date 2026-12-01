// 약 관리 · 병원 일정 관리
import * as db from '../db.js';
import { h, clear, icon, toast, openSheet, confirmSheet } from '../ui.js';
import { field, textInput } from '../forms.js';
import { buildICS, downloadBlob } from '../backup.js';
import { localDate, fmtDay, fmtClock, dayDiff } from '../util.js';

const slotName = (k) => (db.SLOTS.find(([key]) => key === k) || [k, k])[1];

function emptyCard(text) {
  return h('div', { class: 'card empty-card' }, h('p', { text }));
}

// ── 약 ───────────────────────────────────────────────────────────────
function renderMeds(root) {
  const list = h('div', {});
  root.append(
    h('p', { class: 'muted pad small' },
      '등록한 약은 「오늘」 화면에서 먹었는지 체크합니다. 먹을 시간이 되면 알람이 울리는데, 앱이 열려 있을 때만 울립니다. 시각과 꺼져 있을 때 알림 받는 방법은 ',
      h('a', { class: 'link', href: '#/alarms', text: '알람 설정' }), '에 있습니다.'),
    list,
    h('button', { type: 'button', class: 'btn primary wide', onclick: () => openForm(null) }, icon('plus', 20), '약 추가'));

  function draw() {
    clear(list);
    if (!db.store.meds.length) { list.append(emptyCard('등록한 약이 없습니다.')); return; }
    const times = db.alarmPrefs().times;
    const card = h('div', { class: 'card list-card' });
    for (const med of db.store.meds) {
      const when = med.slots.map((k) => (med.alarm !== false && med.active ? `${slotName(k)} ${fmtClock(times[k])}` : slotName(k))).join(' · ');
      const sub = [when, med.active ? (med.alarm === false ? '알람 끔' : '') : '복용 중단', med.note].filter(Boolean).join(' · ');
      card.append(h('button', { type: 'button', class: `item-row${med.active ? '' : ' off'}`, onclick: () => openForm(med) },
        h('span', { class: 'item-ic' }, icon('pill', 20)),
        h('span', { class: 'item-main' },
          h('strong', { text: med.dose ? `${med.name} ${med.dose}` : med.name }),
          h('span', { class: 'muted', text: sub || '먹는 때를 정하지 않음' })),
        icon('next', 18)));
    }
    list.append(card);
  }

  function openForm(med) {
    const state = { name: med ? med.name : '', dose: med ? med.dose : '', note: med ? med.note : '', slots: new Set(med ? med.slots : ['morning']), alarm: med ? med.alarm !== false : true };
    const alarmCb = h('input', { type: 'checkbox', id: 'med-alarm', checked: state.alarm });
    alarmCb.addEventListener('change', () => { state.alarm = alarmCb.checked; });
    const slotRow = h('div', { class: 'chips' }, db.SLOTS.map(([k, name]) => {
      const b = h('button', { type: 'button', class: 'chip', text: name });
      const sync = () => { b.classList.toggle('on', state.slots.has(k)); b.setAttribute('aria-pressed', state.slots.has(k) ? 'true' : 'false'); };
      b.addEventListener('click', () => { if (state.slots.has(k)) state.slots.delete(k); else state.slots.add(k); sync(); });
      sync();
      return b;
    }));
    const save = h('button', { type: 'button', class: 'btn primary', text: '저장' });
    save.addEventListener('click', async () => {
      if (!state.name.trim()) { toast('약 이름을 넣어 주세요'); return; }
      if (!state.slots.size) { toast('먹는 때를 하나 이상 골라 주세요'); return; }
      await db.saveMed({ ...(med || {}), name: state.name, dose: state.dose, note: state.note, slots: [...state.slots], alarm: state.alarm });
      sheet.close();
      toast('저장했습니다');
      draw();
    });
    const buttons = h('div', { class: 'btn-row' });
    if (med) {
      buttons.append(h('button', { type: 'button', class: 'btn ghost danger-text', onclick: async () => {
        if (!(await confirmSheet(`「${med.name}」을(를) 삭제할까요? 복용 체크 기록도 함께 지워집니다.`, { ok: '삭제', danger: true }))) return;
        await db.deleteMed(med.id);
        sheet.close();
        toast('삭제했습니다');
        draw();
      } }, '삭제'));
      buttons.append(h('button', { type: 'button', class: 'btn ghost', onclick: async () => {
        await db.saveMed({ ...med, active: !med.active });
        sheet.close();
        toast(med.active ? '복용 중단으로 바꿨습니다' : '다시 복용으로 바꿨습니다');
        draw();
      } }, med.active ? '복용 중단' : '다시 복용'));
    }
    buttons.append(save);
    const sheet = openSheet(med ? '약 고치기' : '약 추가', h('div', {},
      field('약 이름', textInput(state.name, { placeholder: '예: 혈압약', onInput: (v) => { state.name = v; } })),
      field('용량 (선택)', textInput(state.dose, { placeholder: '예: 1알', onInput: (v) => { state.dose = v; } })),
      h('div', { class: 'field' }, h('span', { class: 'field-label', text: '먹는 때' }), slotRow),
      h('label', { class: 'check-row', for: 'med-alarm' }, alarmCb, h('span', { text: '먹을 시간에 알람 울리기' })),
      field('메모 (선택)', textInput(state.note, { max: 200, placeholder: '예: 식후 30분', onInput: (v) => { state.note = v; } })),
      buttons));
  }

  draw();
}

// ── 병원 일정 ────────────────────────────────────────────────────────
function renderAppts(root) {
  const list = h('div', {});
  root.append(list, h('button', { type: 'button', class: 'btn primary wide', onclick: () => openForm(null) }, icon('plus', 20), '일정 추가'));

  function row(a, today) {
    const dd = dayDiff(a.date, today);
    const when = a.done ? '다녀옴' : dd === 0 ? '오늘' : dd === 1 ? '내일' : dd > 0 ? `${dd}일 뒤` : '지남';
    return h('button', { type: 'button', class: `item-row${a.done || dd < 0 ? ' off' : ''}`, onclick: () => openForm(a) },
      h('span', { class: 'dday', text: when }),
      h('span', { class: 'item-main' },
        h('strong', { text: `${fmtDay(a.date, { year: true })}${a.time ? ` ${fmtClock(a.time)}` : ''}` }),
        h('span', { class: 'muted', text: [a.place, a.memo].filter(Boolean).join(' · ') || '메모 없음' })),
      icon('next', 18));
  }

  function draw() {
    clear(list);
    const today = localDate();
    const all = [...db.store.appts].sort((a, b) => (`${a.date} ${a.time}` < `${b.date} ${b.time}` ? -1 : 1));
    if (!all.length) { list.append(emptyCard('등록한 일정이 없습니다.')); return; }
    const upcoming = all.filter((a) => !a.done && a.date >= today);
    const past = all.filter((a) => a.done || a.date < today).reverse();
    if (upcoming.length) {
      list.append(h('h2', { class: 'section-title', text: '다가오는 일정' }), h('div', { class: 'card list-card' }, upcoming.map((a) => row(a, today))));
    }
    if (past.length) {
      list.append(h('h2', { class: 'section-title', text: '지난 일정' }), h('div', { class: 'card list-card' }, past.slice(0, 30).map((a) => row(a, today))));
    }
  }

  function openForm(appt) {
    const state = { date: appt ? appt.date : localDate(), time: appt ? appt.time : '', place: appt ? appt.place : '', memo: appt ? appt.memo : '' };
    const dateIn = h('input', { type: 'date', class: 'text-input', value: state.date });
    dateIn.addEventListener('change', () => { state.date = dateIn.value; });
    const timeIn = h('input', { type: 'time', class: 'text-input', value: state.time });
    timeIn.addEventListener('change', () => { state.time = timeIn.value; });
    const save = h('button', { type: 'button', class: 'btn primary', text: '저장' });
    save.addEventListener('click', async () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(state.date)) { toast('날짜를 골라 주세요'); return; }
      await db.saveAppt({ ...(appt || {}), ...state });
      sheet.close();
      toast('저장했습니다');
      draw();
    });
    const buttons = h('div', { class: 'btn-row' });
    const extra = h('div', { class: 'btn-row' });
    if (appt) {
      buttons.append(h('button', { type: 'button', class: 'btn ghost danger-text', onclick: async () => {
        if (!(await confirmSheet('이 일정을 삭제할까요?', { ok: '삭제', danger: true }))) return;
        await db.deleteAppt(appt.id);
        sheet.close();
        toast('삭제했습니다');
        draw();
      } }, '삭제'));
      extra.append(
        h('button', { type: 'button', class: 'btn ghost', onclick: async () => {
          await db.saveAppt({ ...appt, done: !appt.done });
          sheet.close();
          toast(appt.done ? '다시 예정으로 바꿨습니다' : '다녀옴으로 표시했습니다');
          draw();
        } }, appt.done ? '다시 예정으로' : '다녀옴 표시'),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => {
          downloadBlob(`병원일정_${appt.date}.ics`, new Blob([buildICS(appt)], { type: 'text/calendar' }));
          toast('캘린더 파일을 저장했습니다. 열면 폰 캘린더에 들어갑니다.');
        } }, icon('calendar', 18), '캘린더에 넣기'));
    }
    buttons.append(save);
    const sheet = openSheet(appt ? '일정 고치기' : '일정 추가', h('div', {},
      field('날짜', dateIn),
      field('시간 (선택)', timeIn),
      field('병원·진료과 (선택)', textInput(state.place, { placeholder: '예: ○○내과', onInput: (v) => { state.place = v; } })),
      field('메모 (선택)', textInput(state.memo, { max: 200, placeholder: '예: 공복 채혈', onInput: (v) => { state.memo = v; } })),
      appt ? extra : null,
      buttons,
      appt ? h('p', { class: 'muted small', text: '「캘린더에 넣기」로 저장한 파일을 열면 하루 전 알림이 함께 등록됩니다.' }) : null));
  }

  draw();
}

export const meds = { render: renderMeds };
export const appts = { render: renderAppts };
