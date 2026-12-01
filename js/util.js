// 날짜·숫자 도우미. 날짜는 항상 "이 기기의 현지 시각"으로 다룬다
// (toISOString은 UTC라서 한국에서는 오전 9시 전 기록이 전날로 밀린다).

export const pad2 = (n) => String(n).padStart(2, '0');

export function localDate(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function localTime(ts = Date.now()) {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function parseDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function toTs(dateStr, timeStr = '00:00') {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0).getTime();
}

export function addDays(dateStr, n) {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + n);
  return localDate(d.getTime());
}

// 오늘을 끝으로 하는 n일의 날짜 목록
export function lastDays(n, todayStr = localDate()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(addDays(todayStr, -i));
  return out;
}

export function dayDiff(a, b) {
  return Math.round((parseDate(a) - parseDate(b)) / 86400000);
}

const WD = ['일', '월', '화', '수', '목', '금', '토'];

export function fmtDay(dateStr, { year = false, weekday = true } = {}) {
  const d = parseDate(dateStr);
  const base = `${year ? `${d.getFullYear()}년 ` : ''}${d.getMonth() + 1}월 ${d.getDate()}일`;
  return weekday ? `${base} (${WD[d.getDay()]})` : base;
}

export function fmtClock(timeStr) {
  if (!timeStr) return '';
  const [h, m] = timeStr.split(':').map(Number);
  const ap = h < 12 ? '오전' : '오후';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${ap} ${h12}:${pad2(m)}`;
}

export function relDay(dateStr, todayStr = localDate()) {
  const diff = dayDiff(todayStr, dateStr);
  if (diff === 0) return '오늘';
  if (diff === 1) return '어제';
  if (diff > 1 && diff < 7) return `${diff}일 전`;
  if (diff === -1) return '내일';
  const otherYear = parseDate(dateStr).getFullYear() !== parseDate(todayStr).getFullYear();
  return fmtDay(dateStr, { year: otherYear, weekday: false });
}

export function uid() {
  if (globalThis.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function numOrNull(x) {
  if (x === '' || x == null) return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
}

export const fmtInt = (n) => Number(n).toLocaleString('ko-KR');
