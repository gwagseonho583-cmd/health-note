// 걸음 측정 — 웹앱은 폰에 들어 있는 만보기 센서 값을 읽을 수 없다.
// 그래서 이 화면이 켜져 있는 동안 움직임 센서(가속도) 값으로 걸음을 센다.
// 화면이 꺼지거나 다른 앱으로 넘어가면 브라우저가 센서 값을 주지 않아 세지 못한다.
import * as db from './db.js';
import { localDate, toTs } from './util.js';

const MIN_GAP_MS = 250;  // 이보다 촘촘한 흔들림은 걸음으로 보지 않는다
const MAX_GAP_MS = 2000; // 이보다 뜸하면 걷기가 끊긴 것으로 본다
const MIN_RUN = 4;       // 연달아 이만큼 이어져야 걸음으로 친다(한두 번 흔든 것은 버린다)
const MIN_SWING = 0.8;   // 걸음으로 볼 최소 흔들림(m/s²)

// ── 걸음 검출 (순수 계산 — tests.js에서 가짜 신호로 검사한다) ───────
// push(가속도 크기 m/s², 시각 ms) → 이번에 새로 확정된 걸음 수
export function createStepDetector() {
  let started = false;
  let gravity = 0; // 느리게 따라가는 평균(중력)
  let swing = 0;   // 평균을 뺀 흔들림(잔떨림을 걸러 낸 값)
  let envelope = 0; // 최근 흔들림의 크기
  let lastT = 0;
  let above = false;
  let lastStepT = -Infinity;
  let run = 0;
  return {
    push(mag, t) {
      if (!Number.isFinite(mag) || !Number.isFinite(t)) return 0;
      if (!started) { started = true; gravity = mag; lastT = t; return 0; }
      let dt = (t - lastT) / 1000;
      lastT = t;
      if (!(dt > 0)) return 0;
      if (dt > 0.5) { above = false; run = 0; dt = 0.02; } // 센서가 끊겼다가 이어졌다
      gravity += (mag - gravity) * Math.min(1, dt / 1.0);
      swing += ((mag - gravity) - swing) * Math.min(1, dt / 0.06);
      envelope = Math.max(Math.abs(swing), envelope * Math.exp(-dt / 2));
      const threshold = Math.max(MIN_SWING, envelope * 0.35);
      let add = 0;
      if (!above && swing > threshold) {
        above = true;
        const gap = t - lastStepT;
        if (gap >= MIN_GAP_MS) {
          run = gap <= MAX_GAP_MS ? run + 1 : 1;
          lastStepT = t;
          if (run === MIN_RUN) add = MIN_RUN;
          else if (run > MIN_RUN) add = 1;
        }
      } else if (above && swing < threshold * 0.3) above = false;
      return add;
    },
  };
}

// ── 측정 상태 (화면을 옮겨 다녀도 이어진다) ─────────────────────────
const st = { on: false, day: '', base: 0, session: 0, events: 0, detector: null, wake: null, savedAt: 0, savedCount: -1, check: 0 };
const listeners = new Set();
const emit = (ev) => listeners.forEach((fn) => { try { fn(ev); } catch (e) { /* 화면 쪽 오류는 무시 */ } });

async function persist(force) {
  if (!st.on && !force) return;
  const count = st.base + st.session;
  if (count === st.savedCount) return;
  const rec = db.dayRecords('steps', st.day)[0];
  if (!rec && count === 0) return;
  const isToday = st.day === localDate();
  st.savedCount = count;
  st.savedAt = Date.now();
  try {
    await db.saveRecord({
      id: rec ? rec.id : undefined, createdAt: rec ? rec.createdAt : undefined, type: 'steps',
      ts: isToday ? Date.now() : toTs(st.day, '23:59'), v: { count }, tag: '', memo: rec ? rec.memo : '',
    });
  } catch (e) { st.savedCount = -1; }
}

// 자정을 넘기면 새 날의 기록으로 넘어간다
async function rollover() {
  const today = localDate();
  if (today === st.day) return;
  await persist(true);
  const rec = db.dayRecords('steps', today)[0];
  st.day = today;
  st.base = rec ? rec.v.count : 0;
  st.session = 0;
  st.savedCount = -1;
}

function onMotion(e) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null || a.y == null || a.z == null) return;
  st.events += 1;
  const add = st.detector.push(Math.hypot(a.x, a.y, a.z), e.timeStamp);
  if (!add) return;
  if (localDate() !== st.day) { rollover().then(() => emit('step')); return; }
  st.session += add;
  emit('step');
  if (Date.now() - st.savedAt > 10000 || st.base + st.session - st.savedCount >= 20) persist();
}

async function holdWake() {
  try {
    if (!st.on || st.wake || !navigator.wakeLock || document.hidden) return;
    st.wake = await navigator.wakeLock.request('screen');
    st.wake.addEventListener('release', () => { st.wake = null; });
  } catch (e) { st.wake = null; /* 화면 켜 두기를 못 써도 측정은 계속 */ }
}

function onVisibility() {
  if (document.hidden) persist();
  else holdWake();
}

export const pedometer = {
  get on() { return st.on; },
  get count() { return st.base + st.session; },
  get session() { return st.session; },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  // 반드시 누르는 동작 안에서 부른다(아이폰은 이때 센서 사용을 묻는다)
  async start() {
    if (st.on) return { ok: true };
    if (typeof DeviceMotionEvent === 'undefined') return { ok: false, reason: 'unsupported' };
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        if ((await DeviceMotionEvent.requestPermission()) !== 'granted') return { ok: false, reason: 'denied' };
      } catch (e) { return { ok: false, reason: 'denied' }; }
    }
    const today = localDate();
    const rec = db.dayRecords('steps', today)[0];
    Object.assign(st, { on: true, day: today, base: rec ? rec.v.count : 0, session: 0, events: 0, detector: createStepDetector(), savedAt: Date.now(), savedCount: rec ? rec.v.count : -1 });
    window.addEventListener('devicemotion', onMotion);
    document.addEventListener('visibilitychange', onVisibility);
    holdWake();
    // 센서 값이 전혀 오지 않으면(PC 등) 바로 멈추고 알린다
    clearTimeout(st.check);
    st.check = setTimeout(() => { if (st.on && st.events === 0) pedometer.stop().then(() => emit('nosensor')); }, 3000);
    emit('start');
    return { ok: true };
  },

  async stop() {
    if (!st.on) return;
    clearTimeout(st.check);
    window.removeEventListener('devicemotion', onMotion);
    document.removeEventListener('visibilitychange', onVisibility);
    await persist(true);
    st.on = false;
    if (st.wake) { try { await st.wake.release(); } catch (e) { /* 이미 풀림 */ } st.wake = null; }
    emit('stop');
  },
};
