// 앱 시작 · 화면 전환
import * as db from './db.js';
import { h, clear, icon, applyUi, closeAllSheets } from './ui.js';
import * as today from './views/today.js';
import * as input from './views/input.js';
import * as records from './views/records.js';
import * as stats from './views/stats.js';
import * as settings from './views/settings.js';
import * as reference from './views/reference.js';
import { meds, appts } from './views/care.js';

const TABS = [['today', '오늘', 'home'], ['input', '입력', 'pluscircle'], ['records', '기록', 'list'], ['stats', '통계', 'bars'], ['more', '설정', 'sliders']];
const VIEWS = { today, input, records, stats, more: settings, ref: reference, meds, appts };
const TITLES = { today: '내 건강수첩', input: '입력', records: '기록', stats: '통계', more: '설정', ref: '정상 범위 기준표', meds: '약 관리', appts: '병원 일정' };
const PARENT = { ref: 'more', meds: 'more', appts: 'more' };

const view = document.getElementById('view');
const title = document.getElementById('title');
const back = document.getElementById('back');
const tabs = document.getElementById('tabs');
let cleanup = null;
let lastKey = '';

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map((s) => {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  });
  const name = Object.prototype.hasOwnProperty.call(VIEWS, parts[0]) ? parts[0] : 'today';
  return { name, arg: parts[1] || '', query: Object.fromEntries(new URLSearchParams(qs)) };
}

function route() {
  const r = parseHash();
  const key = `${r.name}/${r.arg}`;
  const keepScroll = key === lastKey ? window.scrollY : 0;
  lastKey = key;
  if (cleanup) {
    try { cleanup(); } catch (e) { /* 이전 화면 정리 실패는 무시 */ }
    cleanup = null;
  }
  closeAllSheets();
  clear(view);
  const active = PARENT[r.name] || r.name;
  for (const a of tabs.children) {
    const on = a.dataset.name === active;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  title.textContent = TITLES[r.name];
  back.hidden = !PARENT[r.name];
  document.title = r.name === 'today' ? '내 건강수첩' : `${TITLES[r.name]} · 내 건강수첩`;
  try {
    cleanup = VIEWS[r.name].render(view, r) || null;
  } catch (e) {
    console.error(e);
    view.append(h('div', { class: 'card' }, h('p', { text: '화면을 그리는 중 문제가 생겼습니다. 다시 시도해 주세요.' })));
  }
  window.scrollTo(0, keepScroll);
}

async function start() {
  for (const [name, label, ic] of TABS) {
    tabs.append(h('a', { class: 'tab', href: `#/${name}`, dataset: { name } }, icon(ic), h('span', { text: label })));
  }
  back.append(icon('back'));
  back.addEventListener('click', () => {
    if (history.length > 1) history.back();
    else location.hash = '#/more';
  });
  try {
    await db.init();
  } catch (e) {
    console.error(e);
    view.append(h('div', { class: 'card' },
      h('p', { text: '이 브라우저에서는 기록 저장소를 열 수 없습니다. 사생활 보호(시크릿) 창이 아닌 일반 창에서 열어 주세요.' })));
    return;
  }
  applyUi(db.uiPrefs());
  window.addEventListener('hashchange', route);
  if (!location.hash) history.replaceState(null, '', '#/today');
  route();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => { /* 오프라인 기능 없이 계속 */ });
}

start();
