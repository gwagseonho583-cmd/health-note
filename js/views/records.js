// 기록 화면: 항목 필터 · 검색 · 달력 · 날짜별 목록 · 수정/삭제
import { METRIC, tagLabel } from '../ranges.js';
import * as db from '../db.js';
import { h, clear, badge, icon, openSheet, confirmSheet, toast } from '../ui.js';
import { recDot, describeRecord, recordSub, alertBox } from './common.js';
import { localDate, localTime, fmtDay, fmtClock, pad2, parseDate } from '../util.js';
import { go } from '../nav.js';

// 물·걸음 같은 생활 습관 기록이 목록을 덮지 않도록 처음에는 측정 기록만 보여 준다
const GROUPS = { measure: '측정 기록', habit: '생활 습관', all: '모든 항목' };
const st = { type: 'measure', search: '', date: '', limit: 100 };

function matches(rec, q) {
  return (rec.memo || '').toLowerCase().includes(q)
    || tagLabel(rec.type, rec.tag).toLowerCase().includes(q)
    || METRIC[rec.type].name.toLowerCase().includes(q);
}

function typeMatch(rec) {
  const m = METRIC[rec.type];
  if (!m) return false;
  if (st.type === 'all') return true;
  return st.type in GROUPS ? m.group === st.type : rec.type === st.type;
}

const filterName = () => GROUPS[st.type] || METRIC[st.type].name;

function filtered() {
  const q = st.search.trim().toLowerCase();
  return db.store.records
    .filter((rec) => typeMatch(rec) && (!st.date || rec.d === st.date) && (!q || matches(rec, q)))
    .reverse();
}

export function render(root, r) {
  if (r.query.type && (r.query.type in GROUPS || METRIC[r.query.type])) st.type = r.query.type;
  if (r.query.date !== undefined) st.date = /^\d{4}-\d{2}-\d{2}$/.test(r.query.date) ? r.query.date : '';
  st.limit = 100;

  // 항목 고르기: 켜 둔 항목 + 꺼 두었어도 기록이 남아 있는 항목
  const used = new Set(db.store.records.map((rec) => rec.type));
  const options = db.layout().items.filter((x) => x.shown || used.has(x.id) || x.id === st.type).map((x) => METRIC[x.id]);
  const select = h('select', { class: 'select', 'aria-label': '항목 필터' },
    Object.entries(GROUPS).map(([value, text]) => h('option', { value, text })),
    options.map((m) => h('option', { value: m.id, text: m.name })));
  select.value = st.type;
  select.addEventListener('change', () => { st.type = select.value; st.limit = 100; drawList(); });

  const search = h('input', { type: 'search', class: 'search-input', placeholder: '메모·구분 검색', value: st.search, 'aria-label': '메모·구분 검색' });
  search.addEventListener('input', () => { st.search = search.value; st.limit = 100; drawList(); });

  const dateHost = h('div', { class: 'date-filter' });
  const listHost = h('div', { class: 'rec-list' });
  const fab = h('button', { type: 'button', class: 'fab', 'aria-label': '달력에서 날짜 고르기', onclick: () => openCalendar() }, icon('calendar'));
  root.append(h('div', { class: 'filter-bar' }, search, select), dateHost, listHost, fab);

  function drawDateChip() {
    clear(dateHost);
    if (!st.date) return;
    dateHost.append(h('button', { type: 'button', class: 'chip on', onclick: () => { st.date = ''; drawList(); } },
      `${fmtDay(st.date, { year: true })} 기록만 보는 중 · 전체 보기`));
  }

  function drawList() {
    drawDateChip();
    clear(listHost);
    const all = filtered();
    if (!all.length) {
      const none = db.store.records.length === 0;
      listHost.append(h('div', { class: 'card empty-card' },
        h('p', { text: none ? '아직 기록이 없습니다.' : '조건에 맞는 기록이 없습니다.' }),
        none ? h('a', { class: 'btn primary', href: '#/input', text: '첫 기록 남기기' }) : null));
      return;
    }
    let day = '';
    let group = null;
    for (const rec of all.slice(0, st.limit)) {
      if (rec.d !== day) {
        day = rec.d;
        listHost.append(h('h2', { class: 'day-head', text: fmtDay(day, { year: parseDate(day).getFullYear() !== new Date().getFullYear() }) }));
        group = h('div', { class: 'card list-card' });
        listHost.append(group);
      }
      const d = describeRecord(rec);
      const row = h('button', { type: 'button', class: 'rec-row' },
        recDot(rec.type, rec.v, d.res.level),
        h('span', { class: 'rec-main' },
          h('span', { class: 'rec-title', text: d.title }),
          h('span', { class: 'rec-sub', text: recordSub(rec, d) })));
      row.addEventListener('click', () => openDetail(rec));
      group.append(row);
    }
    if (all.length > st.limit) {
      listHost.append(h('button', { type: 'button', class: 'btn ghost wide', onclick: () => { st.limit += 100; drawList(); } }, `더 보기 (${all.length - st.limit}건 남음)`));
    }
  }

  function openDetail(rec) {
    const d = describeRecord(rec);
    const rows = [['날짜', `${fmtDay(rec.d, { year: true })} ${fmtClock(localTime(rec.ts))}`]];
    const tl = tagLabel(rec.type, rec.tag);
    if (tl) rows.push(['구분', tl]);
    if (rec.type === 'bp' && rec.v.pulse != null) rows.push(['맥박', `${rec.v.pulse}회/분`]);
    if (d.res.sub) rows.push(['참고', d.res.sub]);
    if (rec.memo) rows.push(['메모', rec.memo]);
    const body = h('div', { class: 'detail' },
      h('div', { class: 'detail-top' },
        recDot(rec.type, rec.v, d.res.level),
        h('div', {}, h('div', { class: 'detail-value', text: `${d.m.name} ${d.valueStr}` }), badge(d.res.level, d.res.label))),
      d.res.alert ? alertBox(d.res.alert) : null,
      h('dl', { class: 'detail-list' }, rows.map(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })])),
      (d.res.notes || []).map((n) => h('p', { class: 'scale-note', text: n })),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn ghost danger-text', onclick: async () => {
          if (!(await confirmSheet('이 기록을 삭제할까요? 되돌릴 수 없습니다.', { ok: '삭제', danger: true }))) return;
          await db.deleteRecord(rec.id);
          sheet.close();
          toast('삭제했습니다');
          drawList();
        } }, '삭제'),
        h('button', { type: 'button', class: 'btn primary', onclick: () => { sheet.close(); go(`#/input/${rec.type}?id=${encodeURIComponent(rec.id)}`); } }, '수정')));
    const sheet = openSheet('기록 상세', body);
  }

  function openCalendar() {
    let ym = (st.date || localDate()).slice(0, 7);
    const body = h('div', { class: 'cal' });
    const sheet = openSheet('날짜 고르기', body);
    const today = localDate();

    function shift(n) {
      const [y, mo] = ym.split('-').map(Number);
      const d = new Date(y, mo - 1 + n, 1);
      ym = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
      draw();
    }

    function draw() {
      clear(body);
      const [y, mo] = ym.split('-').map(Number);
      const counts = {};
      for (const rec of db.store.records) {
        if (typeMatch(rec) && rec.d.startsWith(ym)) counts[rec.d] = (counts[rec.d] || 0) + 1;
      }
      body.append(h('div', { class: 'cal-head' },
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': '이전 달', onclick: () => shift(-1) }, icon('back')),
        h('strong', { text: `${y}년 ${mo}월` }),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': '다음 달', onclick: () => shift(1) }, icon('next'))));
      const grid = h('div', { class: 'cal-grid' });
      ['일', '월', '화', '수', '목', '금', '토'].forEach((w) => grid.append(h('span', { class: 'cal-wd', text: w })));
      const lead = new Date(y, mo - 1, 1).getDay();
      const days = new Date(y, mo, 0).getDate();
      for (let i = 0; i < lead; i++) grid.append(h('span', {}));
      for (let dnum = 1; dnum <= days; dnum++) {
        const ds = `${ym}-${pad2(dnum)}`;
        const n = counts[ds] || 0;
        const cell = h('button', {
          type: 'button', disabled: !n,
          class: `cal-day${n ? ' has' : ''}${ds === today ? ' today' : ''}${ds === st.date ? ' sel' : ''}`,
          'aria-label': `${mo}월 ${dnum}일${n ? `, 기록 ${n}건` : ', 기록 없음'}`,
        }, h('span', { text: String(dnum) }), n ? h('i', { class: 'cal-dot' }) : null);
        if (n) cell.addEventListener('click', () => { st.date = ds; sheet.close(); drawList(); });
        grid.append(cell);
      }
      body.append(grid,
        h('p', { class: 'muted small', text: `점이 있는 날에 기록이 있습니다 (${filterName()}).` }),
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'btn ghost', onclick: () => { st.date = ''; sheet.close(); drawList(); } }, '전체 날짜 보기'),
          h('button', { type: 'button', class: 'btn primary', onclick: () => sheet.close() }, '닫기')));
    }
    draw();
  }

  drawList();
}
