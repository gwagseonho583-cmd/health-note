// 약·주사 알람.
// 웹앱은 꺼져 있을 때 스스로 깨어날 수 없어서, 앱 화면이 열려 있는 동안에만 울린다
// (소리 + 진동 + 알림 창). 꺼져 있을 때도 울리게 하려면 「알람 설정」의 캘린더 파일을 쓴다.
import * as db from './db.js';
import { shotSummary, shotName } from './shot.js';
import { h, icon, openSheet } from './ui.js';
import { localDate, toTs, dayDiff, addDays } from './util.js';
import { go, refresh } from './nav.js';

export const RING_WINDOW = 60 * 60000;  // 정한 시각부터 이 시간 안에 앱이 열려 있으면 울린다
export const SNOOZE_MS = 10 * 60000;    // 「10분 뒤 다시」
const SNOOZE_GRACE = 30 * 60000;
const SHOT_OVERDUE_DAYS = 7;            // 주사일이 지나도 이만큼은 날마다 알린다

// ── 지금 울려야 할 알람 (순수 계산 — tests.js에서 검사한다) ──────────
// cfg: { on, times:{slot:'HH:MM'} } · slots: [[key, 이름]] · meds: 약 목록
// isTaken(date, medId, slot) · shot: { on, time, nextD, name } | null · ack: { key: {done}|{until} }
export function dueAlarms({ now, cfg, slots, meds, isTaken, shot, ack = {} }) {
  if (!cfg.on) return [];
  const today = localDate(now);
  const out = [];
  const hit = (key, at) => {
    const a = ack[key];
    if (a && a.done) return false;
    if (a && a.until) return now >= a.until && now < a.until + SNOOZE_GRACE;
    return now >= at && now < at + RING_WINDOW;
  };
  for (const [slot, slotName] of slots) {
    const time = cfg.times[slot];
    if (!time) continue;
    const pending = meds.filter((m) => m.active && m.alarm !== false && m.slots.includes(slot) && !isTaken(today, m.id, slot));
    if (!pending.length) continue;
    const key = `med|${today}|${slot}`;
    if (hit(key, toTs(today, time))) {
      out.push({
        key, kind: 'med', slot, date: today, title: `${slotName} 약 먹을 시간입니다`,
        lines: pending.map((m) => (m.dose ? `${m.name} ${m.dose}` : m.name)), medIds: pending.map((m) => m.id),
      });
    }
  }
  if (shot && shot.on && shot.nextD && today >= shot.nextD && dayDiff(today, shot.nextD) <= SHOT_OVERDUE_DAYS) {
    const key = `shot|${shot.nextD}|${today}`;
    if (hit(key, toTs(today, shot.time))) {
      const late = dayDiff(today, shot.nextD);
      out.push({
        key, kind: 'shot', date: today,
        title: late ? `주사 맞는 날이 ${late}일 지났습니다` : '오늘은 주사 맞는 날입니다',
        lines: [shot.name],
      });
    }
  }
  return out;
}

// 앞으로 울릴 알람 (설정 화면에 보여 준다). 오늘·내일의 약, 다음 주사일.
export function nextAlarms({ now, cfg, slots, meds, shot }, limit = 4) {
  if (!cfg.on) return [];
  const today = localDate(now);
  const out = [];
  for (const day of [today, addDays(today, 1)]) {
    for (const [slot, slotName] of slots) {
      const time = cfg.times[slot];
      if (!time || !meds.some((m) => m.active && m.alarm !== false && m.slots.includes(slot))) continue;
      const ts = toTs(day, time);
      if (ts > now) out.push({ ts, text: `${slotName} 약` });
    }
  }
  if (shot && shot.on && shot.nextD) {
    let day = shot.nextD > today ? shot.nextD : today;
    if (toTs(day, shot.time) <= now) day = addDays(day, 1);
    if (dayDiff(day, shot.nextD) <= SHOT_OVERDUE_DAYS) out.push({ ts: toTs(day, shot.time), text: `${shot.name} 주사` });
  }
  return out.sort((a, b) => a.ts - b.ts).slice(0, limit);
}

// ── 지금 상태 모으기 ────────────────────────────────────────────────
export function alarmInput(now = Date.now()) {
  const sp = db.shotPrefs();
  const sum = db.layout().sections.shot ? shotSummary(db.store.shots, now) : null;
  return {
    now,
    cfg: db.alarmPrefs(),
    slots: db.SLOTS,
    meds: db.store.meds,
    isTaken: db.medTaken,
    shot: sum ? { on: sp.alarmOn, time: sp.alarmTime, nextD: sum.nextD, name: shotName(sum.last) } : null,
    ack: db.getSetting('alarmAck', {}),
  };
}

async function setAck(key, value) {
  const all = { ...db.getSetting('alarmAck', {}) };
  const cutoff = Date.now() - 3 * 86400000;
  for (const [k, v] of Object.entries(all)) if (!v || (v.at || 0) < cutoff) delete all[k];
  all[key] = { ...value, at: Date.now() };
  await db.setSetting('alarmAck', all);
}

// ── 소리 · 진동 · 알림 창 ───────────────────────────────────────────
let audioCtx = null;

// 브라우저는 화면을 한 번이라도 누른 뒤에만 소리를 낼 수 있다. 처음 누를 때 미리 깨워 둔다.
export function unlockAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => { /* 아직 누른 적이 없음 */ });
    return audioCtx;
  } catch (e) { return null; }
}

function chime() {
  const ctx = unlockAudio();
  if (!ctx || ctx.state !== 'running') return;
  const t0 = ctx.currentTime + 0.02;
  [[0, 880], [0.28, 880], [0.56, 1175]].forEach(([at, freq]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0 + at);
    gain.gain.exponentialRampToValueAtTime(0.6, t0 + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.22);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0 + at);
    osc.stop(t0 + at + 0.26);
  });
}

const VIBE = [500, 200, 500, 200, 800];

function buzz() {
  try { if (navigator.vibrate) navigator.vibrate(VIBE); } catch (e) { /* 진동이 없는 기기 */ }
}

// 3초마다 소리·진동을 되풀이한다(1분). 멈추는 함수를 돌려준다.
function startEffects(prefs) {
  let n = 0;
  const tick = () => {
    if (prefs.sound) chime();
    if (prefs.vibrate) buzz();
  };
  tick();
  const id = setInterval(() => {
    n += 1;
    if (n >= 20) clearInterval(id);
    else tick();
  }, 3000);
  return () => {
    clearInterval(id);
    try { if (navigator.vibrate) navigator.vibrate(0); } catch (e) { /* 무시 */ }
  };
}

export function notifyState() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission; // 'default' | 'granted' | 'denied'
}

async function showNotification(alarm) {
  try {
    if (notifyState() !== 'granted') return;
    const opts = {
      body: alarm.lines.join(', '), tag: alarm.key, renotify: true, requireInteraction: true,
      icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', vibrate: VIBE, lang: 'ko',
    };
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (reg && reg.showNotification) await reg.showNotification(alarm.title, opts);
    else new Notification(alarm.title, opts);
  } catch (e) { /* 알림 창을 못 띄워도 화면 알람은 계속 울린다 */ }
}

async function closeNotification(tag) {
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    const list = reg && reg.getNotifications ? await reg.getNotifications({ tag }) : [];
    list.forEach((n) => n.close());
  } catch (e) { /* 무시 */ }
}

// ── 울리기 ──────────────────────────────────────────────────────────
let ringing = false;

export function ring(alarm, { test = false } = {}) {
  if (ringing) return;
  ringing = true;
  const prefs = db.alarmPrefs();
  const stopEffects = startEffects(test ? { sound: prefs.sound, vibrate: prefs.vibrate } : prefs);
  if (!test) showNotification(alarm);
  let decided = false;
  const decide = async (ack, after) => {
    decided = true;
    if (!test) await setAck(alarm.key, ack);
    sheet.close();
    if (after) await after();
  };
  const buttons = [];
  if (test) {
    buttons.push(h('button', { type: 'button', class: 'btn primary big', onclick: () => decide(null) }, '끄기'));
  } else {
    if (alarm.kind === 'med') {
      buttons.push(h('button', { type: 'button', class: 'btn primary big', onclick: () => decide({ done: true }, async () => {
        for (const id of alarm.medIds) await db.setMedTaken(alarm.date, id, alarm.slot, true);
        refresh();
      }) }, icon('check', 20), '먹었어요'));
    } else {
      buttons.push(h('button', { type: 'button', class: 'btn primary big', onclick: () => decide({ done: true }, () => go('#/shot?new=1')) }, icon('syringe', 20), '주사 기록하러 가기'));
    }
    buttons.push(h('div', { class: 'btn-row' },
      h('button', { type: 'button', class: 'btn ghost', onclick: () => decide({ until: Date.now() + SNOOZE_MS }) }, '10분 뒤 다시'),
      h('button', { type: 'button', class: 'btn ghost', onclick: () => decide({ done: true }) }, '끄기')));
  }
  const body = h('div', { class: 'alarm-body' },
    h('div', { class: 'alarm-ic', 'aria-hidden': 'true' }, icon('bell', 36)),
    h('p', { class: 'alarm-title', text: alarm.title }),
    h('ul', { class: 'alarm-lines' }, alarm.lines.map((t) => h('li', { text: t }))),
    test ? h('p', { class: 'muted small', text: '소리나 진동이 없으면 폰의 매체 음량과 진동 설정을 확인해 주세요.' }) : null,
    buttons);
  const sheet = openSheet(test ? '알람 시험' : '알람', body, {
    onClose: () => {
      stopEffects();
      if (!test) closeNotification(alarm.key);
      ringing = false;
      // 아무것도 고르지 않고 닫으면 10분 뒤 다시 알린다(놓치지 않게)
      if (!decided && !test) setAck(alarm.key, { until: Date.now() + SNOOZE_MS });
    },
  });
}

export function checkAlarms() {
  if (ringing) return;
  const due = dueAlarms(alarmInput());
  if (due.length) ring(due[0]);
}

let timer = 0;
export function startAlarms() {
  clearInterval(timer);
  timer = setInterval(checkAlarms, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkAlarms(); });
  window.addEventListener('pointerdown', unlockAudio, { capture: true, once: true });
  setTimeout(checkAlarms, 1200);
}
