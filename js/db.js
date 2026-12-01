// 저장소 — 기록은 이 기기의 IndexedDB에만 저장한다(서버 없음).
// 양이 적어서 시작할 때 전부 메모리(store)로 읽고, 화면은 store만 본다.
import { METRIC, DEFAULT_GOALS } from './ranges.js';
import { localDate, uid } from './util.js';

const DB_NAME = 'health-note';
const DB_VERSION = 1;
const STORE_NAMES = ['records', 'meds', 'medLogs', 'appointments', 'settings'];

export const SLOTS = [['morning', '아침'], ['noon', '점심'], ['evening', '저녁'], ['bed', '취침 전']];
const SLOT_KEYS = SLOTS.map(([k]) => k);

// 항목별 값 열쇠 (가져오기 검사에 쓴다). 앞의 required 개만큼은 반드시 있어야 한다.
const V_KEYS = {
  bp: { keys: ['sys', 'dia', 'pulse'], required: 2 },
  glucose: { keys: ['mgdl'], required: 1 },
  weight: { keys: ['kg'], required: 1 },
  waist: { keys: ['cm'], required: 1 },
  hr: { keys: ['bpm'], required: 1 },
  temp: { keys: ['c'], required: 1 },
  spo2: { keys: ['pct'], required: 1 },
  lipid: { keys: ['tc', 'ldl', 'hdl', 'tg'], required: 0 },
  hba1c: { keys: ['pct'], required: 1 },
  steps: { keys: ['count'], required: 1 },
  exercise: { keys: ['min'], required: 1 },
  sleep: { keys: ['min'], required: 1 },
  water: { keys: ['ml'], required: 1 },
};

export const store = { records: [], meds: [], medLogs: new Map(), appts: [], settings: {} };

let dbPromise = null;

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const rq = indexedDB.open(DB_NAME, DB_VERSION);
      rq.onupgradeneeded = () => {
        const db = rq.result;
        for (const name of STORE_NAMES) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: name === 'settings' ? 'key' : 'id' });
        }
      };
      rq.onsuccess = () => resolve(rq.result);
      rq.onerror = () => reject(rq.error);
    });
  }
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('저장이 취소됐습니다.'));
  });
}

async function getAll(name) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const rq = db.transaction(name).objectStore(name).getAll();
    rq.onsuccess = () => resolve(rq.result);
    rq.onerror = () => reject(rq.error);
  });
}

async function write(name, fn) {
  const db = await openDB();
  const tx = db.transaction(name, 'readwrite');
  fn(tx.objectStore(name));
  return txDone(tx);
}

function sortRecords() {
  store.records.sort((a, b) => a.ts - b.ts || (a.createdAt || 0) - (b.createdAt || 0));
}

function upsert(list, item) {
  const i = list.findIndex((x) => x.id === item.id);
  if (i >= 0) list[i] = item;
  else list.push(item);
}

export async function init() {
  const [records, meds, medLogs, appts, settings] = await Promise.all(STORE_NAMES.map(getAll));
  store.records = records;
  sortRecords();
  store.meds = meds.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  store.medLogs = new Map(medLogs.map((l) => [l.id, l]));
  store.appts = appts;
  store.settings = Object.fromEntries(settings.map((s) => [s.key, s.value]));
}

// ── 설정 ─────────────────────────────────────────────────────────────
export function getSetting(key, fallback) {
  const v = store.settings[key];
  return v === undefined ? fallback : v;
}

export async function setSetting(key, value) {
  store.settings[key] = value;
  await write('settings', (s) => s.put({ key, value }));
}

export const profile = () => getSetting('profile', {});
export const goals = () => ({ ...DEFAULT_GOALS, ...getSetting('goals', {}) });
export const targets = () => getSetting('targets', {});
export const uiPrefs = () => ({ fontScale: 0, theme: 'auto', inputMode: 'wheel', ...getSetting('ui', {}) });

// 판정에 넘기는 내 정보
export function ctx(tag) {
  const p = profile();
  return { tag, sex: p.sex || '', birthYear: p.birthYear || null, heightCm: p.heightCm || null, targets: targets() };
}

// ── 기록 ─────────────────────────────────────────────────────────────
export async function saveRecord(input) {
  const now = Date.now();
  const rec = {
    id: input.id || uid(),
    type: input.type,
    ts: input.ts,
    d: localDate(input.ts),
    v: input.v,
    tag: input.tag || '',
    memo: (input.memo || '').trim().slice(0, 200),
    createdAt: input.createdAt || now,
    updatedAt: now,
  };
  await write('records', (s) => s.put(rec));
  upsert(store.records, rec);
  sortRecords();
  return rec;
}

export async function deleteRecord(id) {
  await write('records', (s) => s.delete(id));
  store.records = store.records.filter((r) => r.id !== id);
}

export function recordsOf(type, from = -Infinity, to = Infinity) {
  return store.records.filter((r) => r.type === type && r.ts >= from && r.ts <= to);
}

export function latest(type, pred) {
  for (let i = store.records.length - 1; i >= 0; i--) {
    const r = store.records[i];
    if (r.type === type && (!pred || pred(r))) return r;
  }
  return null;
}

export function dayRecords(type, d) {
  return store.records.filter((r) => r.type === type && r.d === d);
}

// ── 약 ───────────────────────────────────────────────────────────────
const str = (s, max) => (typeof s === 'string' ? s.trim().slice(0, max) : '');

export async function saveMed(input) {
  const med = {
    id: input.id || uid(),
    name: str(input.name, 60),
    dose: str(input.dose, 60),
    slots: SLOT_KEYS.filter((k) => (input.slots || []).includes(k)),
    note: str(input.note, 200),
    active: input.active !== false,
    createdAt: input.createdAt || Date.now(),
  };
  await write('meds', (s) => s.put(med));
  upsert(store.meds, med);
  return med;
}

export async function deleteMed(id) {
  const logIds = [...store.medLogs.values()].filter((l) => l.medId === id).map((l) => l.id);
  await write('meds', (s) => s.delete(id));
  if (logIds.length) await write('medLogs', (s) => logIds.forEach((x) => s.delete(x)));
  store.meds = store.meds.filter((m) => m.id !== id);
  logIds.forEach((x) => store.medLogs.delete(x));
}

export const medLogId = (date, medId, slot) => `${date}|${medId}|${slot}`;

export function medTaken(date, medId, slot) {
  return store.medLogs.has(medLogId(date, medId, slot));
}

export async function setMedTaken(date, medId, slot, taken) {
  const id = medLogId(date, medId, slot);
  if (taken) {
    const log = { id, date, medId, slot, takenAt: Date.now() };
    await write('medLogs', (s) => s.put(log));
    store.medLogs.set(id, log);
  } else {
    await write('medLogs', (s) => s.delete(id));
    store.medLogs.delete(id);
  }
}

// ── 병원 일정 ────────────────────────────────────────────────────────
export async function saveAppt(input) {
  const appt = {
    id: input.id || uid(),
    date: input.date,
    time: input.time || '',
    place: str(input.place, 60),
    memo: str(input.memo, 200),
    done: !!input.done,
    createdAt: input.createdAt || Date.now(),
  };
  await write('appointments', (s) => s.put(appt));
  upsert(store.appts, appt);
  return appt;
}

export async function deleteAppt(id) {
  await write('appointments', (s) => s.delete(id));
  store.appts = store.appts.filter((a) => a.id !== id);
}

// ── 백업 ─────────────────────────────────────────────────────────────
export function exportData() {
  return {
    app: 'health-note',
    version: 1,
    exportedAt: new Date().toISOString(),
    records: store.records,
    meds: store.meds,
    medLogs: [...store.medLogs.values()],
    appointments: store.appts,
    settings: store.settings,
  };
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
// 실제로 있는 날짜인지까지 본다 (2026-02-31 같은 값은 버린다)
const DATE_RE = {
  test(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  },
};

function intIn(x, lo, hi) {
  if (x === '' || x == null) return null;
  const n = Math.round(Number(x));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
}

function numIn(x, lo, hi) {
  if (x === '' || x == null) return null;
  const n = Number(x);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
}

function cleanRecord(r) {
  if (!r || typeof r !== 'object' || !METRIC[r.type] || !r.v || typeof r.v !== 'object') return null;
  const ts = Number(r.ts);
  if (!Number.isFinite(ts) || ts <= 0) return null;
  const spec = V_KEYS[r.type];
  const v = {};
  for (const k of spec.keys) {
    const n = Number(r.v[k]);
    if (r.v[k] != null && r.v[k] !== '' && Number.isFinite(n) && n >= 0 && n < 1e6) v[k] = n;
  }
  if (spec.keys.slice(0, spec.required).some((k) => v[k] == null) || !Object.keys(v).length) return null;
  const tags = (METRIC[r.type].tags || []).map(([k]) => k);
  return {
    id: str(r.id, 64) || uid(),
    type: r.type,
    ts,
    d: localDate(ts),
    v,
    tag: tags.includes(r.tag) ? r.tag : '',
    memo: str(r.memo, 200),
    createdAt: Number(r.createdAt) || ts,
    updatedAt: Number(r.updatedAt) || ts,
  };
}

function cleanMed(m) {
  if (!m || typeof m !== 'object' || !str(m.name, 60)) return null;
  return {
    id: str(m.id, 64) || uid(),
    name: str(m.name, 60),
    dose: str(m.dose, 60),
    slots: SLOT_KEYS.filter((k) => Array.isArray(m.slots) && m.slots.includes(k)),
    note: str(m.note, 200),
    active: m.active !== false,
    createdAt: Number(m.createdAt) || Date.now(),
  };
}

function cleanAppt(a) {
  if (!a || typeof a !== 'object' || !DATE_RE.test(a.date || '')) return null;
  return {
    id: str(a.id, 64) || uid(),
    date: a.date,
    time: TIME_RE.test(a.time || '') ? a.time : '',
    place: str(a.place, 60),
    memo: str(a.memo, 200),
    done: !!a.done,
    createdAt: Number(a.createdAt) || Date.now(),
  };
}

export function cleanSettings(s) {
  const out = {};
  if (!s || typeof s !== 'object') return out;
  if (s.profile && typeof s.profile === 'object') {
    out.profile = {
      sex: ['M', 'F'].includes(s.profile.sex) ? s.profile.sex : '',
      birthYear: intIn(s.profile.birthYear, 1900, 2100),
      heightCm: numIn(s.profile.heightCm, 80, 250),
    };
  }
  if (s.goals && typeof s.goals === 'object') {
    out.goals = {
      steps: intIn(s.goals.steps, 100, 100000) ?? DEFAULT_GOALS.steps,
      waterMl: intIn(s.goals.waterMl, 100, 5000) ?? DEFAULT_GOALS.waterMl,
    };
  }
  if (s.targets && typeof s.targets === 'object') {
    const t = {};
    if (s.targets.bp && typeof s.targets.bp === 'object') {
      const sys = intIn(s.targets.bp.sys, 90, 200);
      const dia = intIn(s.targets.bp.dia, 50, 130);
      if (sys && dia) t.bp = { sys, dia };
    }
    if (s.targets.glucose && typeof s.targets.glucose === 'object') {
      const g = {};
      const f = intIn(s.targets.glucose.fastingMax, 70, 300);
      const p = intIn(s.targets.glucose.post2hMax, 70, 400);
      if (f) g.fastingMax = f;
      if (p) g.post2hMax = p;
      if (f || p) t.glucose = g;
    }
    out.targets = t;
  }
  if (s.ui && typeof s.ui === 'object') {
    out.ui = {
      fontScale: [0, 1, 2].includes(s.ui.fontScale) ? s.ui.fontScale : 0,
      theme: ['auto', 'light', 'dark'].includes(s.ui.theme) ? s.ui.theme : 'auto',
      inputMode: ['wheel', 'type'].includes(s.ui.inputMode) ? s.ui.inputMode : 'wheel',
    };
  }
  return out;
}

// 백업 파일 내용을 검사해서 쓸 수 있는 것만 남긴다 (모르는 항목·깨진 값은 버린다)
export function sanitizeBackup(data) {
  if (!data || typeof data !== 'object' || data.app !== 'health-note') {
    throw new Error('내 건강수첩 백업 파일이 아닙니다.');
  }
  const arr = (x) => (Array.isArray(x) ? x : []);
  const meds = arr(data.meds).map(cleanMed).filter(Boolean);
  const medIds = new Set(meds.map((m) => m.id));
  const medLogs = arr(data.medLogs)
    .filter((l) => l && DATE_RE.test(l.date || '') && SLOT_KEYS.includes(l.slot) && medIds.has(l.medId))
    .map((l) => ({ id: medLogId(l.date, l.medId, l.slot), date: l.date, medId: l.medId, slot: l.slot, takenAt: Number(l.takenAt) || Date.now() }));
  return {
    records: arr(data.records).map(cleanRecord).filter(Boolean),
    meds,
    medLogs,
    appointments: arr(data.appointments).map(cleanAppt).filter(Boolean),
    settings: cleanSettings(data.settings),
  };
}

// mode: 'merge'(기존 기록에 합치기) | 'replace'(전부 바꾸기)
export async function importData(data, mode) {
  const clean = sanitizeBackup(data);
  const db = await openDB();
  const tx = db.transaction(STORE_NAMES, 'readwrite');
  if (mode === 'replace') STORE_NAMES.forEach((n) => tx.objectStore(n).clear());
  clean.records.forEach((r) => tx.objectStore('records').put(r));
  clean.meds.forEach((m) => tx.objectStore('meds').put(m));
  clean.medLogs.forEach((l) => tx.objectStore('medLogs').put(l));
  clean.appointments.forEach((a) => tx.objectStore('appointments').put(a));
  for (const [key, value] of Object.entries(clean.settings)) {
    if (mode === 'replace' || store.settings[key] === undefined) tx.objectStore('settings').put({ key, value });
  }
  await txDone(tx);
  await init();
  return { records: clean.records.length, meds: clean.meds.length, appointments: clean.appointments.length };
}

export async function clearAll() {
  const db = await openDB();
  const tx = db.transaction(STORE_NAMES, 'readwrite');
  STORE_NAMES.forEach((n) => tx.objectStore(n).clear());
  await txDone(tx);
  await init();
}

// 브라우저가 저장 공간이 모자랄 때 기록을 지우지 않도록 요청한다
export async function requestPersist() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch (e) { /* 지원하지 않는 브라우저 */ }
  return false;
}
