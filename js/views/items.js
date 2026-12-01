// 항목 편집: 쓰는 항목만 켜고, 보이는 순서를 바꾼다
import { METRIC } from '../ranges.js';
import * as db from '../db.js';
import { h, clear, icon, toast, confirmSheet } from '../ui.js';

const GROUPS = [['measure', '측정 항목'], ['habit', '생활 습관']];
const SECTIONS = [
  ['meds', '오늘 먹을 약', '먹었는지 체크하는 칸'],
  ['appts', '병원 일정', '다가오는 진료 일정'],
  ['shot', '다이어트 주사', '마운자로·위고비 주사 기록'],
];

export function render(root) {
  const host = h('div', {});
  root.append(
    h('p', { class: 'muted pad small', text: '쓰는 항목만 켜 두세요. 꺼도 그동안 적은 기록은 지워지지 않고 「기록」 화면에서 계속 볼 수 있습니다. 화살표로 보이는 순서를 바꿉니다.' }),
    host);

  let lay = db.layout();
  const save = async () => { await db.saveLayout(lay); };

  function countRecords(id) {
    let n = 0;
    for (const r of db.store.records) if (r.type === id) n += 1;
    return n;
  }

  function draw(focusKey) {
    clear(host);
    for (const [group, title] of GROUPS) {
      const list = lay.items.filter((x) => METRIC[x.id].group === group);
      const card = h('div', { class: 'card list-card' });
      list.forEach((item, i) => {
        const m = METRIC[item.id];
        const id = `item-${item.id}`;
        const n = countRecords(item.id);
        const cb = h('input', { type: 'checkbox', id, checked: item.shown });
        cb.addEventListener('change', async () => {
          if (!cb.checked && lay.items.filter((x) => x.shown).length <= 1) {
            cb.checked = true;
            toast('항목을 하나 이상 켜 두어야 합니다');
            return;
          }
          item.shown = cb.checked;
          await save();
          row.classList.toggle('off', !item.shown);
        });
        const move = async (delta) => {
          const other = list[i + delta];
          if (!other) return;
          const a = lay.items.indexOf(item);
          const b = lay.items.indexOf(other);
          lay.items[a] = other;
          lay.items[b] = item;
          await save();
          draw(`${item.id}:${delta}`);
        };
        const row = h('div', { class: `edit-row${item.shown ? '' : ' off'}` },
          h('label', { class: 'check-row', for: id }, cb,
            h('span', {}, h('strong', { text: m.name }), h('span', { class: 'check-sub', text: n ? `기록 ${n}건` : '기록 없음' }))),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': `${m.name} 위로 옮기기`, disabled: i === 0, dataset: { key: `${item.id}:-1` }, onclick: () => move(-1) }, icon('up', 20)),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': `${m.name} 아래로 옮기기`, disabled: i === list.length - 1, dataset: { key: `${item.id}:1` }, onclick: () => move(1) }, icon('down', 20)));
        card.append(row);
      });
      host.append(h('h2', { class: 'section-title', text: title }), card);
    }

    const secCard = h('div', { class: 'card list-card' });
    for (const [key, name, sub] of SECTIONS) {
      const id = `sec-${key}`;
      const cb = h('input', { type: 'checkbox', id, checked: lay.sections[key] });
      cb.addEventListener('change', async () => { lay.sections[key] = cb.checked; await save(); });
      secCard.append(h('div', { class: 'edit-row' },
        h('label', { class: 'check-row', for: id }, cb, h('span', {}, h('strong', { text: name }), h('span', { class: 'check-sub', text: sub })))));
    }
    host.append(h('h2', { class: 'section-title', text: '오늘 화면에 보일 칸' }), secCard);

    host.append(h('button', { type: 'button', class: 'btn ghost wide', onclick: async () => {
      if (!(await confirmSheet('모든 항목을 다시 켜고 처음 순서로 되돌릴까요? 기록은 그대로 둡니다.', { ok: '되돌리기' }))) return;
      await db.setSetting('layout', {});
      lay = db.layout();
      draw();
      toast('처음 상태로 되돌렸습니다');
    } }, '처음 상태로 되돌리기'));

    // 순서를 바꾼 뒤에도 누르던 화살표에 초점을 둔다(연달아 누를 수 있게)
    if (focusKey) {
      const btn = host.querySelector(`[data-key="${focusKey}"]`);
      if (btn && !btn.disabled) btn.focus();
    }
  }

  draw();
}
