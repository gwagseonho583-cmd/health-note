// 알람 설정: 약 먹는 시각 · 주사 알람 · 소리/진동 · 알림 허용 · 폰 캘린더에 넣기
import * as db from '../db.js';
import { h, icon, toast } from '../ui.js';
import { alarmInput, nextAlarms, ring, notifyState, unlockAudio } from '../alarm.js';
import { shotSummary, shotName } from '../shot.js';
import { buildMedAlarmICS, buildShotAlarmICS, downloadBlob } from '../backup.js';
import { localDate, localTime, fmtClock, relDay } from '../util.js';

function checkRow(id, label, checked, onChange, sub) {
  const cb = h('input', { type: 'checkbox', id, checked });
  cb.addEventListener('change', () => onChange(cb.checked));
  return h('label', { class: 'check-row', for: id }, cb,
    h('span', {}, h('strong', { text: label }), sub ? h('span', { class: 'check-sub', text: sub }) : null));
}

export function render(root) {
  const cfg = db.alarmPrefs();
  const sp = db.shotPrefs();
  const saveCfg = async () => { await db.setSetting('alarm', cfg); };
  const saveShot = async (patch) => { Object.assign(sp, patch); await db.setSetting('shot', { ...db.shotPrefs(), ...patch }); };

  // ── 한계 안내 ──
  root.append(h('section', { class: 'card notice' },
    h('h2', { text: '알람이 울리는 조건' }),
    h('p', { text: '이 앱은 웹앱이라서, 앱 화면이 열려 있을 때만 알람(소리·진동)이 울립니다. 앱을 닫았거나 폰 화면이 꺼져 있으면 울리지 않습니다.' }),
    h('p', { class: 'muted small', text: '정한 시각에서 1시간 안에 앱을 열면 그때 울립니다. 꺼져 있을 때도 알림을 받으려면 맨 아래 「폰 캘린더에 알람 넣기」를 쓰세요.' })));

  // ── 켜기·소리·진동 ──
  const nextHost = h('p', { class: 'muted small' });
  function drawNext() {
    const list = nextAlarms(alarmInput());
    nextHost.textContent = !cfg.on ? '알람이 꺼져 있습니다.'
      : list.length ? `다음 알람: ${list.map((a) => `${relDay(localDate(a.ts))} ${fmtClock(localTime(a.ts))} ${a.text}`).join(' · ')}`
        : '울릴 알람이 없습니다. 약을 등록하거나 주사를 기록하면 생깁니다.';
  }
  root.append(h('section', { class: 'card' },
    h('h2', { text: '알람' }),
    checkRow('al-on', '알람 켜기', cfg.on, async (v) => { cfg.on = v; await saveCfg(); drawNext(); }),
    checkRow('al-sound', '소리', cfg.sound, async (v) => { cfg.sound = v; await saveCfg(); }),
    checkRow('al-vibe', '진동', cfg.vibrate, async (v) => { cfg.vibrate = v; await saveCfg(); }, '진동은 안드로이드 폰에서만 됩니다. 아이폰과 PC는 소리만 납니다.'),
    nextHost,
    h('div', { class: 'btn-row' },
      h('button', { type: 'button', class: 'btn ghost', onclick: () => {
        unlockAudio();
        ring({ key: 'test', kind: 'test', title: '알람이 이렇게 울립니다', lines: ['아침 약 · 예시'] }, { test: true });
      } }, icon('bell', 18), '알람 시험해 보기'))));

  // ── 약 먹는 시각 ──
  const timeCard = h('section', { class: 'card' },
    h('h2', { text: '약 먹는 시각' }),
    h('p', { class: 'muted small', text: '약마다 정해 둔 먹는 때(아침·점심·저녁·취침 전)에 맞춰 울립니다. 그 시간대 약을 모두 먹었다고 체크하면 울리지 않습니다.' }));
  const grid = h('div', { class: 'time-grid' });
  for (const [slot, name] of db.SLOTS) {
    const n = db.store.meds.filter((m) => m.active && m.alarm !== false && m.slots.includes(slot)).length;
    const input = h('input', { type: 'time', class: 'text-input', value: cfg.times[slot], id: `al-${slot}` });
    input.addEventListener('change', async () => {
      if (!input.value) { input.value = cfg.times[slot]; return; }
      cfg.times[slot] = input.value;
      await saveCfg();
      drawNext();
      toast(`${name} 알람을 ${fmtClock(input.value)}로 바꿨습니다`);
    });
    grid.append(h('label', { class: 'time-row', for: `al-${slot}` },
      h('span', {}, h('strong', { text: name }), h('span', { class: 'check-sub', text: n ? `알람 켠 약 ${n}개` : '알람 켠 약 없음' })),
      input));
  }
  timeCard.append(grid, h('a', { class: 'link', href: '#/meds', text: '약 관리에서 약마다 알람 켜고 끄기' }));
  root.append(timeCard);

  // ── 주사 알람 ──
  if (db.layout().sections.shot) {
    const sum = shotSummary(db.store.shots, Date.now());
    const timeIn = h('input', { type: 'time', class: 'text-input', value: sp.alarmTime, 'aria-label': '주사 알람 시각' });
    timeIn.addEventListener('change', async () => {
      if (!timeIn.value) { timeIn.value = sp.alarmTime; return; }
      await saveShot({ alarmTime: timeIn.value });
      drawNext();
      toast(`주사 알람을 ${fmtClock(timeIn.value)}로 바꿨습니다`);
    });
    root.append(h('section', { class: 'card' },
      h('h2', { text: '다이어트 주사 알람' }),
      checkRow('al-shot', '주사 맞는 날에 알람 울리기', sp.alarmOn, async (v) => { await saveShot({ alarmOn: v }); drawNext(); },
        sum ? `${shotName(sum.last)} · 마지막 주사에서 ${sum.drug.intervalDays}일 뒤` : '주사를 기록하면 다음 주사일을 계산합니다'),
      h('label', { class: 'time-row' }, h('span', {}, h('strong', { text: '울릴 시각' })), timeIn),
      h('p', { class: 'muted small', text: '주사일이 지나도 기록하지 않았으면 일주일 동안 날마다 같은 시각에 다시 알립니다.' })));
  }

  // ── 알림 창 허용 ──
  const permCard = h('section', { class: 'card' });
  function drawPerm() {
    const state = notifyState();
    permCard.replaceChildren(h('h2', { text: '알림 창' }));
    if (state === 'granted') {
      permCard.append(h('p', { text: '알림이 허용돼 있습니다 ✓' }),
        h('p', { class: 'muted small', text: '앱이 다른 창 뒤에 열려 있을 때도 알림 창으로 알려 줍니다.' }));
    } else if (state === 'default') {
      permCard.append(
        h('p', { class: 'muted', text: '허용하면 앱이 다른 창 뒤에 열려 있을 때도 알림 창과 진동으로 알려 줍니다.' }),
        h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn primary', onclick: async () => {
          try { await Notification.requestPermission(); } catch (e) { /* 예전 브라우저 */ }
          drawPerm();
        } }, '알림 허용하기')));
    } else if (state === 'denied') {
      permCard.append(h('p', { class: 'muted', text: '이 브라우저에서 알림이 차단돼 있습니다. 주소창의 자물쇠(사이트 설정)에서 알림을 「허용」으로 바꾸면 쓸 수 있습니다. 화면 알람(소리·진동)은 그대로 울립니다.' }));
    } else {
      permCard.append(h('p', { class: 'muted', text: '이 브라우저는 알림 창을 지원하지 않습니다. 화면 알람(소리·진동)은 그대로 울립니다.' }));
    }
  }
  drawPerm();
  root.append(permCard);

  // ── 폰 캘린더에 넣기 ──
  const calCard = h('section', { class: 'card' },
    h('h2', { text: '폰 캘린더에 알람 넣기' }),
    h('p', { class: 'muted small', text: '앱이 꺼져 있어도 알림을 받는 방법입니다. 아래 파일을 저장해서 열면 폰 캘린더(삼성 캘린더·구글 캘린더)에 되풀이 일정으로 들어가고, 정한 시각에 캘린더가 알려 줍니다.' }));
  const medBtn = h('button', { type: 'button', class: 'btn ghost', onclick: () => {
    const text = buildMedAlarmICS({ times: cfg.times, slots: db.SLOTS, meds: db.store.meds, today: localDate() });
    if (!text) { toast('알람을 켠 약이 없습니다'); return; }
    downloadBlob('약_알람.ics', new Blob([text], { type: 'text/calendar' }));
    toast('캘린더 파일을 저장했습니다. 열면 폰 캘린더에 들어갑니다.');
  } }, icon('calendar', 18), '약 알람 파일 저장');
  const buttons = h('div', { class: 'btn-row wrap' }, medBtn);
  if (db.layout().sections.shot) {
    buttons.append(h('button', { type: 'button', class: 'btn ghost', onclick: () => {
      const sum = shotSummary(db.store.shots, Date.now());
      if (!sum) { toast('주사를 먼저 기록해 주세요'); return; }
      const today = localDate();
      const text = buildShotAlarmICS({ nextD: sum.nextD > today ? sum.nextD : today, time: sp.alarmTime, name: sum.drug.name, intervalDays: sum.drug.intervalDays });
      downloadBlob('주사_알람.ics', new Blob([text], { type: 'text/calendar' }));
      toast('캘린더 파일을 저장했습니다. 열면 폰 캘린더에 들어갑니다.');
    } }, icon('calendar', 18), '주사 알람 파일 저장'));
  }
  calCard.append(buttons, h('ul', { class: 'notes' },
    h('li', { text: '시각이나 약을 바꾸면 캘린더에서 예전 일정을 지우고 파일을 다시 넣으세요.' }),
    h('li', { text: '주사 요일이 바뀌면(늦게 맞았을 때 등) 주사 알람 파일도 다시 넣어야 합니다.' }),
    h('li', { text: '소리·진동은 폰 캘린더 앱의 알림 설정을 따릅니다.' })));
  root.append(calCard);

  drawNext();
}
