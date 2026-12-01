// 굴려서 고르는 숫자 — 세로로 스크롤하면 가운데 줄에 멈춘 값이 선택된다.
// 손가락으로 굴리기, 마우스 휠, 숫자 누르기, 화살표 키를 모두 받는다.
import { h } from './ui.js';

export const ITEM_H = 46; // css의 .wheel-item 높이와 같아야 한다

function nearest(values, v) {
  let best = 0;
  let dist = Infinity;
  values.forEach((x, i) => {
    const d = Math.abs(x - v);
    if (d < dist) { dist = d; best = i; }
  });
  return best;
}

export function createWheel({ values, value, label = '', format = String, onChange }) {
  let idx = nearest(values, value);
  const items = values.map((v, i) => h('div', { class: 'wheel-item', dataset: { i: String(i) }, text: format(v) }));
  const scroller = h('div', { class: 'wheel-scroll' }, h('div', { class: 'wheel-pad' }), items, h('div', { class: 'wheel-pad' }));
  const el = h('div', {
    class: 'wheel', role: 'spinbutton', tabindex: '0', 'aria-label': label,
    'aria-valuemin': values[0], 'aria-valuemax': values[values.length - 1],
  }, scroller);

  const clampIdx = (i) => Math.max(0, Math.min(values.length - 1, i));

  function mark(i) {
    items[idx].classList.remove('sel');
    idx = i;
    items[idx].classList.add('sel');
    el.setAttribute('aria-valuenow', values[idx]);
    el.setAttribute('aria-valuetext', format(values[idx]));
  }
  mark(idx);

  function scrollToIndex(i, smooth) {
    scroller.scrollTo({ top: i * ITEM_H, behavior: smooth ? 'smooth' : 'auto' });
  }

  // 한 칸씩 옮길 때: 바로 옮기고 바로 알린다
  function step(delta) {
    const n = clampIdx(idx + delta);
    if (n !== idx) {
      mark(n);
      if (onChange) onChange(values[n]);
    }
    scrollToIndex(n, false);
  }

  let raf = 0;
  scroller.addEventListener('scroll', () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const n = clampIdx(Math.round(scroller.scrollTop / ITEM_H));
      if (n !== idx) {
        mark(n);
        if (onChange) onChange(values[n]);
      }
    });
  }, { passive: true });

  let acc = 0;
  scroller.addEventListener('wheel', (e) => {
    e.preventDefault();
    acc += e.deltaY;
    const steps = Math.trunc(acc / 40);
    if (steps) {
      acc -= steps * 40;
      step(Math.sign(steps) * Math.min(Math.abs(steps), 3));
    }
  }, { passive: false });

  scroller.addEventListener('click', (e) => {
    const item = e.target.closest('.wheel-item');
    if (item) scrollToIndex(Number(item.dataset.i), true);
  });

  el.addEventListener('keydown', (e) => {
    const moves = { ArrowUp: -1, ArrowDown: 1, PageUp: -10, PageDown: 10 };
    if (e.key in moves) { e.preventDefault(); step(moves[e.key]); }
    else if (e.key === 'Home') { e.preventDefault(); step(-values.length); }
    else if (e.key === 'End') { e.preventDefault(); step(values.length); }
  });

  // 화면에 붙은 다음 프레임에 처음 위치로 옮긴다
  requestAnimationFrame(() => scrollToIndex(idx, false));

  return {
    el,
    get value() { return values[idx]; },
  };
}
