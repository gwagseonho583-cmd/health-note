// 화면 부품 도우미. 사용자가 쓴 글자는 항상 textContent로만 넣는다(innerHTML 금지).
import { LEVELS } from './ranges.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function setAttrs(el, attrs) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k === 'text') el.textContent = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'style') {
      // style 속성 문자열 대신 CSSOM으로 넣는다 (CSP에서 인라인 스타일을 막기 때문)
      for (const [p, val] of Object.entries(v)) {
        if (p.startsWith('--')) el.style.setProperty(p, val);
        else el.style[p] = val;
      }
    } else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
}

function appendKids(el, kids) {
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
}

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  setAttrs(el, attrs);
  appendKids(el, kids);
  return el;
}

export function svg(tag, attrs, ...kids) {
  const el = document.createElementNS(SVG_NS, tag);
  setAttrs(el, attrs);
  appendKids(el, kids);
  return el;
}

export function clear(el) {
  el.replaceChildren();
}

// ── 아이콘 (선 그림, 24×24) ─────────────────────────────────────────
const ICONS = {
  home: ['M3 11l9-8 9 8', 'M5 10v10h5v-6h4v6h5V10'],
  plus: ['M12 5v14', 'M5 12h14'],
  pluscircle: [['circle', { cx: 12, cy: 12, r: 9 }], 'M12 8v8', 'M8 12h8'],
  list: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4.5 6h.01', 'M4.5 12h.01', 'M4.5 18h.01'],
  bars: ['M5 20V11', 'M12 20V4', 'M19 20v-6'],
  sliders: ['M4 7h9', 'M17 7h3', 'M4 17h3', 'M11 17h9', ['circle', { cx: 15, cy: 7, r: 2 }], ['circle', { cx: 9, cy: 17, r: 2 }]],
  calendar: [['rect', { x: 3, y: 5, width: 18, height: 16, rx: 2 }], 'M3 10h18', 'M8 3v4', 'M16 3v4'],
  back: ['M15 5l-7 7 7 7'],
  next: ['M9 5l7 7-7 7'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  check: ['M5 12.5l4.5 4.5L19 7'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'],
  edit: ['M4 20h4L19 9l-4-4L4 16z'],
  download: ['M12 4v11', 'M7 11l5 5 5-5', 'M5 20h14'],
  upload: ['M12 16V5', 'M7 9l5-5 5 5', 'M5 20h14'],
  share: [['circle', { cx: 6, cy: 12, r: 2.5 }], ['circle', { cx: 18, cy: 6, r: 2.5 }], ['circle', { cx: 18, cy: 18, r: 2.5 }], 'M8.2 10.8l7.6-3.6', 'M8.2 13.2l7.6 3.6'],
  pill: ['M10.5 4.2a4.6 4.6 0 0 1 6.5 6.5l-6.8 6.8a4.6 4.6 0 0 1-6.5-6.5z', 'M7.3 7.6l6.4 6.4'],
  hospital: [['rect', { x: 4, y: 4, width: 16, height: 16, rx: 2 }], 'M12 8v8', 'M8 12h8'],
  book: ['M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z', 'M5 17a3 3 0 0 1 3-3h11'],
  user: [['circle', { cx: 12, cy: 8, r: 4 }], 'M4 21a8 8 0 0 1 16 0'],
  up: ['M5 15l7-7 7 7'],
  down: ['M5 9l7 7 7-7'],
  syringe: ['M18 3l3 3', 'M19.5 4.5L16 8', 'M14 6l4 4', 'M15 7l-8 8 2 2 8-8', 'M8 16l-5 5'],
  bell: ['M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z', 'M10 21h4'],
  walk: ['M3 12h4l3-7 4 14 3-7h4'],
  alert: [['circle', { cx: 12, cy: 12, r: 9 }], 'M12 7.5V13', 'M12 16.5h.01'],
  scale: [['rect', { x: 4, y: 4, width: 16, height: 16, rx: 3 }], 'M8.5 10a5 5 0 0 1 7 0', 'M12 10.5l1.5-2'],
};

export function icon(name, size = 24) {
  const el = svg('svg', {
    viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
    'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ic',
  });
  for (const part of ICONS[name] || []) {
    if (typeof part === 'string') el.append(svg('path', { d: part }));
    else el.append(svg(part[0], part[1]));
  }
  return el;
}

// ── 판정 배지: 색 + 기호 + 글자 ─────────────────────────────────────
export function badge(level, label, size = '') {
  const L = LEVELS[level] || LEVELS.none;
  return h('span', { class: `badge lv-${level}${size ? ` ${size}` : ''}` },
    h('span', { class: 'badge-ic', 'aria-hidden': 'true', text: L.icon }),
    h('span', { class: 'badge-text', text: label }));
}

// ── 고르는 단추 줄 ──────────────────────────────────────────────────
export function chips(options, current, onPick, { scroll = false, label = '' } = {}) {
  const row = h('div', { class: `chips${scroll ? ' scroll' : ''}`, role: 'group', 'aria-label': label || null });
  for (const [value, text] of options) {
    const b = h('button', { type: 'button', class: 'chip', text, dataset: { value } });
    b.addEventListener('click', () => onPick(value));
    row.append(b);
  }
  row.select = (value) => {
    for (const b of row.children) {
      const on = b.dataset.value === value;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };
  row.select(current);
  if (scroll) {
    requestAnimationFrame(() => {
      const on = row.querySelector('.chip.on');
      if (on) row.scrollLeft = Math.max(0, on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2);
    });
  }
  return row;
}

// ── 진행 막대 (채운 부분과 같은 색의 옅은 바탕) ─────────────────────
export function meter(value, goal, label = '') {
  const pct = goal > 0 ? Math.max(0, Math.min(100, (value / goal) * 100)) : 0;
  return h('div', {
    class: 'meter', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': goal,
    'aria-valuenow': Math.round(value), 'aria-label': label || null,
  }, h('i', { style: { width: `${pct}%` } }));
}

// ── 짧은 알림 ───────────────────────────────────────────────────────
let toastTimer = 0;
export function toast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

// ── 아래에서 올라오는 창 ────────────────────────────────────────────
const openSheets = new Set();

// 화면을 옮길 때 열려 있던 창을 모두 닫는다
export function closeAllSheets() {
  [...openSheets].forEach((close) => close());
}

export function openSheet(title, content, { onClose } = {}) {
  const prevFocus = document.activeElement;
  let closed = false;
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' },
    h('div', { class: 'sheet-head' },
      h('h2', { text: title }),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': '닫기', onclick: () => close() }, icon('close'))),
    h('div', { class: 'sheet-body' }, content));
  const backdrop = h('div', { class: 'sheet-backdrop' }, panel);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  function onKey(e) { if (e.key === 'Escape') close(); }
  function close() {
    if (closed) return;
    closed = true;
    openSheets.delete(close);
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    if (prevFocus && prevFocus.isConnected && prevFocus.focus) prevFocus.focus();
    if (onClose) onClose();
  }
  openSheets.add(close);
  document.addEventListener('keydown', onKey);
  document.body.append(backdrop);
  panel.focus();
  return { close, panel };
}

export function confirmSheet(message, { ok = '확인', cancel = '취소', danger = false } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    const sheet = openSheet('확인', h('div', {},
      h('p', { class: 'confirm-msg', text: message }),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn ghost', onclick: () => sheet.close() }, cancel),
        h('button', { type: 'button', class: `btn ${danger ? 'danger' : 'primary'}`, onclick: () => { answer = true; sheet.close(); } }, ok))),
    { onClose: () => resolve(answer) });
  });
}

// 글자 크기·화면 모드 적용
export function applyUi(prefs) {
  const root = document.documentElement;
  root.dataset.font = String(prefs.fontScale || 0);
  if (prefs.theme === 'light' || prefs.theme === 'dark') root.dataset.theme = prefs.theme;
  else delete root.dataset.theme;
}
