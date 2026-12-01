// 내보내기: 백업(JSON), 표(CSV), 캘린더(ICS). 파일은 이 기기에서 만들어 저장·공유만 한다.
import * as db from './db.js';
import { METRIC, tagLabel, SIDE_EFFECTS, EFFECT_LEVELS } from './ranges.js';
import { classify } from './classify.js';
import { SHOT_DRUG, siteLabel } from './shot.js';
import { localDate, localTime, pad2, addDays } from './util.js';

export function downloadBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function canShareFile(name, mime) {
  try {
    const file = new File(['x'], name, { type: mime });
    return !!(navigator.canShare && navigator.canShare({ files: [file] }));
  } catch (e) {
    return false;
  }
}

// 'shared' | 'cancelled' | 'failed'
export async function shareFile(name, mime, text) {
  try {
    const file = new File([text], name, { type: mime });
    await navigator.share({ files: [file], title: name });
    return 'shared';
  } catch (e) {
    return e && e.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

export const backupName = () => `건강수첩_백업_${localDate()}.json`;
export const csvName = () => `건강수첩_기록_${localDate()}.csv`;

export function buildBackup() {
  return JSON.stringify(db.exportData(), null, 1);
}

function csvCell(x) {
  let s = x == null ? '' : String(x);
  // 엑셀이 수식으로 읽지 않도록 막는다
  if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// 한 값에 한 줄(엑셀에서 걸러 보기 쉬운 형태). 맨 앞 BOM은 엑셀 한글 깨짐 방지.
export function buildCSV() {
  const rows = [['날짜', '시간', '항목', '세부', '값', '단위', '구분', '판정', '메모']];
  for (const r of [...db.store.records].reverse()) {
    const m = METRIC[r.type];
    if (!m) continue;
    const res = classify(r.type, r.v, db.ctx(r.tag));
    const base = [r.d, localTime(r.ts), m.name];
    const tag = tagLabel(r.type, r.tag);
    const label = res.level === 'none' ? '' : res.label;
    const memo = r.memo || '';
    if (r.type === 'bp') {
      rows.push([...base, '수축기', r.v.sys, 'mmHg', tag, label, memo]);
      rows.push([...base, '이완기', r.v.dia, 'mmHg', tag, label, memo]);
      if (r.v.pulse != null) rows.push([...base, '맥박', r.v.pulse, '회/분', tag, '', memo]);
    } else if (r.type === 'lipid') {
      for (const p of res.parts || []) rows.push([...base, p.name, p.value, 'mg/dL', tag, p.label, memo]);
    } else if (r.type === 'sleep') {
      rows.push([...base, '', r.v.min, '분', tag, label, memo]);
    } else {
      const f = m.fields[0];
      rows.push([...base, '', r.v[f.key], f.unit, tag, label, memo]);
    }
  }
  // \uB2E4\uC774\uC5B4\uD2B8 \uC8FC\uC0AC\uC640 \uC8FC\uC0AC \uB4A4 \uC99D\uC0C1\uB3C4 \uAC19\uC740 \uD45C\uC5D0 \uC774\uC5B4 \uBD99\uC778\uB2E4
  for (const s of [...db.store.shots].reverse()) {
    const drug = SHOT_DRUG[s.drug];
    rows.push([s.d, localTime(s.ts), '\uB2E4\uC774\uC5B4\uD2B8 \uC8FC\uC0AC', drug ? drug.name : s.drug, s.dose, 'mg', siteLabel(s.site), '', s.memo || '']);
  }
  const effectName = Object.fromEntries(SIDE_EFFECTS);
  const levelName = Object.fromEntries(EFFECT_LEVELS.map(([k, name]) => [k, name]));
  for (const e of [...db.store.effects].reverse()) {
    rows.push([e.d, localTime(e.ts), '\uC8FC\uC0AC \uB4A4 \uC99D\uC0C1', e.symptoms.map((k) => effectName[k]).join(' \u00B7 '), '', '', levelName[e.severity] || '', '', e.memo || '']);
  }
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
}

function icsText(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

// 병원 일정 하나를 캘린더 파일로 (하루 전 알림 포함)
export function buildICS(a) {
  const day = a.date.replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//health-note//KO', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', `UID:${a.id}@health-note`, `DTSTAMP:${stamp}`];
  if (a.time) {
    const [hh, mm] = a.time.split(':').map(Number);
    const [y, mo, d] = a.date.split('-').map(Number);
    const end = new Date(y, mo - 1, d, hh + 1, mm);
    const endStr = `${end.getFullYear()}${pad2(end.getMonth() + 1)}${pad2(end.getDate())}T${pad2(end.getHours())}${pad2(end.getMinutes())}00`;
    lines.push(`DTSTART:${day}T${pad2(hh)}${pad2(mm)}00`, `DTEND:${endStr}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${addDays(a.date, 1).replace(/-/g, '')}`);
  }
  lines.push(`SUMMARY:${icsText(`병원 진료${a.place ? ` - ${a.place}` : ''}`)}`);
  if (a.place) lines.push(`LOCATION:${icsText(a.place)}`);
  if (a.memo) lines.push(`DESCRIPTION:${icsText(a.memo)}`);
  lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText('병원 진료 알림')}`, 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n');
}

// ── 되풀이 알람을 폰 캘린더에 넣는 파일 ─────────────────────────────
// 앱이 꺼져 있어도 폰 캘린더가 정한 시각에 알려 준다. events: [{ uid, date, time, rule, title, desc }]
function repeatICS(events) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//health-note//KO', 'CALSCALE:GREGORIAN'];
  for (const ev of events) {
    const [hh, mm] = ev.time.split(':').map(Number);
    lines.push(
      'BEGIN:VEVENT', `UID:${ev.uid}@health-note`, `DTSTAMP:${stamp}`,
      `DTSTART:${ev.date.replace(/-/g, '')}T${pad2(hh)}${pad2(mm)}00`, 'DURATION:PT10M', `RRULE:${ev.rule}`,
      `SUMMARY:${icsText(ev.title)}`);
    if (ev.desc) lines.push(`DESCRIPTION:${icsText(ev.desc)}`);
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(ev.title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

// 약 먹는 때마다 날마다 되풀이되는 일정. 알람을 켠 약이 없으면 ''.
export function buildMedAlarmICS({ times, slots, meds, today }) {
  const events = [];
  for (const [slot, slotName] of slots) {
    const list = meds.filter((m) => m.active && m.alarm !== false && m.slots.includes(slot));
    if (!list.length || !times[slot]) continue;
    events.push({
      uid: `med-${slot}`, date: today, time: times[slot], rule: 'FREQ=DAILY', title: `${slotName} 약 먹기`,
      desc: list.map((m) => (m.dose ? `${m.name} ${m.dose}` : m.name)).join('\n'),
    });
  }
  return events.length ? repeatICS(events) : '';
}

// 주사 맞는 날: 다음 주사일부터 간격(일)마다 되풀이
export function buildShotAlarmICS({ nextD, time, name, intervalDays }) {
  const rule = intervalDays % 7 === 0 ? `FREQ=WEEKLY;INTERVAL=${intervalDays / 7}` : `FREQ=DAILY;INTERVAL=${intervalDays}`;
  return repeatICS([{ uid: 'shot', date: nextD, time, rule, title: `${name} 주사 맞는 날`, desc: '내 건강수첩에서 넣은 알림' }]);
}
