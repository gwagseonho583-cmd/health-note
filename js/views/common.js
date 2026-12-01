// 여러 화면이 함께 쓰는 조각: 색 막대, 기준표, 기록 한 줄 설명
import { SOURCES, METRIC, DISCLAIMER, tagLabel } from '../ranges.js';
import { classify, tablesFor, shortValue, valueText, unitOf } from '../classify.js';
import * as db from '../db.js';
import { h } from '../ui.js';
import { localTime, relDay } from '../util.js';

// 숫자에 바로 붙여 쓰는 단위 (그 밖의 mmHg·mg/dL은 한 칸 띄운다)
const TIGHT_UNITS = new Set(['%', '℃', '보', '분', 'kg', 'cm', 'mL', '회/분']);

export function withUnit(type, v) {
  const u = unitOf(type);
  const t = valueText(type, v);
  if (!u || type === 'lipid') return t;
  return TIGHT_UNITS.has(u) ? `${t}${u}` : `${t} ${u}`;
}

export function describeRecord(rec) {
  const m = METRIC[rec.type];
  const res = classify(rec.type, rec.v, db.ctx(rec.tag));
  const valueStr = withUnit(rec.type, rec.v);
  const judged = res.level !== 'none';
  return { m, res, valueStr, judged, title: judged ? res.label : `${m.name} ${valueStr}` };
}

// 기록 한 줄의 둘째 줄: 시간 · (항목 값) · 구분 · 맥박 · 메모
export function recordSub(rec, d, { name = true, date = false } = {}) {
  const bits = [date ? `${relDay(rec.d)} ${localTime(rec.ts)}` : localTime(rec.ts)];
  if (d.judged) {
    if (name) bits.push(rec.type === 'bp' ? d.m.name : `${d.m.name} ${d.valueStr}`);
    else if (rec.type !== 'bp') bits.push(d.valueStr);
  }
  const tl = tagLabel(rec.type, rec.tag);
  if (tl) bits.push(tl);
  if (rec.type === 'bp' && rec.v.pulse != null) bits.push(`맥박 ${rec.v.pulse}`);
  if (rec.type === 'weight' && d.res.sub) bits.push(d.res.sub);
  if (rec.memo) bits.push(rec.memo);
  return bits.join(' · ');
}

// 값이 들어간 색 동그라미
export function recDot(type, v, level) {
  const parts = shortValue(type, v);
  const small = parts.some((p) => p.length > 4);
  const el = h('span', { class: `rec-dot lv-${level}${parts.length > 1 ? ' two' : ''}${small ? ' small' : ''}`, 'aria-hidden': 'true' });
  parts.forEach((p) => el.append(h('span', { text: p })));
  return el;
}

// 판정 색 막대 + 현재 위치 표식
export function scaleBar(segs, res) {
  const bar = h('div', { class: 'scale-bar', role: 'img', 'aria-label': `판정 막대: 현재 ${res.label}` });
  segs.forEach((s) => bar.append(h('span', { class: `seg lv-${s.level}${res.key === s.key ? ' on' : ''}`, title: `${s.label}: ${s.text}` })));
  if (res.pos != null) bar.append(h('i', { class: 'scale-marker', style: { left: `${(res.pos * 100).toFixed(1)}%` } }));
  return bar;
}

export function alertBox(text) {
  return h('div', { class: 'alert', role: 'alert' },
    h('span', { class: 'alert-ic', 'aria-hidden': 'true', text: '!' }),
    h('p', { text }));
}

export function sourcesLine(type) {
  const srcs = ((METRIC[type] && METRIC[type].sources) || []).map((k) => SOURCES[k]).filter(Boolean);
  if (!srcs.length) return null;
  return h('p', { class: 'src' }, '출처: ', srcs.map((s, i) => [
    i ? ' · ' : '',
    s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', text: s.text }) : s.text,
  ]));
}

// 기준표 카드: 현재 판정 줄을 굵게 표시한다
export function tablesCard(type, ctx, res, { disclaimer = true } = {}) {
  const m = METRIC[type];
  const card = h('section', { class: 'card table-card' });
  const partKey = res && res.parts ? Object.fromEntries(res.parts.map((p) => [p.field, p.key])) : {};
  for (const t of tablesFor(type, ctx)) {
    if (t.title) card.append(h('h3', { class: 'table-title', text: t.title }));
    card.append(h('table', { class: 'ref-table' },
      h('thead', {}, h('tr', {}, t.head.map((x) => h('th', { scope: 'col', text: x })))),
      h('tbody', {}, t.rows.map((row) => {
        const on = !!res && (t.field ? partKey[t.field] === row.key : !res.parts && res.key === row.key);
        return h('tr', { class: on ? 'on' : null },
          h('th', { scope: 'row' }, h('span', { class: `sw lv-${row.level}` }), row.label),
          row.cells.map((c) => h('td', { text: c })));
      }))));
  }
  if (m.notes && m.notes.length) card.append(h('ul', { class: 'notes' }, m.notes.map((n) => h('li', { text: n }))));
  const src = sourcesLine(type);
  if (src) card.append(src);
  if (disclaimer) card.append(h('p', { class: 'disclaimer', text: DISCLAIMER }));
  return card;
}
