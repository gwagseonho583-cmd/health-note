// 전체 기준표: 모든 항목의 구간과 출처
import { METRICS, DISCLAIMER } from '../ranges.js';
import { hintFor, normalWeightRange, ageOf } from '../classify.js';
import * as db from '../db.js';
import { h } from '../ui.js';
import { tablesCard } from './common.js';

export function render(root) {
  const c = db.ctx();
  const p = db.profile();
  root.append(h('p', { class: 'disclaimer pad', text: DISCLAIMER }));

  const mine = h('section', { class: 'card' }, h('h2', { text: '내 기준' }));
  const lines = [];
  const r = normalWeightRange(p.heightCm);
  if (r) lines.push(`키 ${p.heightCm}cm → 정상 체중 ${r[0].toFixed(1)}–${r[1].toFixed(1)}kg`);
  if (p.sex) lines.push(`${p.sex === 'M' ? '남자' : '여자'} → 허리둘레 ${p.sex === 'M' ? 90 : 85}cm 미만이 정상`);
  const age = ageOf(c);
  if (age != null) lines.push(`${age}세 → ${hintFor('sleep', c).replace('권장', '권장 수면')}`);
  if (lines.length) mine.append(h('ul', { class: 'notes big' }, lines.map((t) => h('li', { text: t }))));
  if (lines.length < 3) {
    mine.append(h('p', { class: 'muted small' }, '키·성별·태어난 해를 넣으면 내 기준을 계산합니다. ', h('a', { class: 'link', href: '#/more', text: '설정에서 넣기' })));
  }
  root.append(mine);

  for (const m of METRICS) {
    root.append(h('h2', { class: 'section-title', text: m.name }));
    const card = tablesCard(m.id, c, null, { disclaimer: false });
    const hint = hintFor(m.id, c);
    if (hint) card.prepend(h('p', { class: 'ref-hint', text: hint }));
    root.append(card);
  }
}
