// 입력 칸 도우미
import { h, toast } from './ui.js';

export function field(label, control, hint) {
  return h('label', { class: 'field' },
    h('span', { class: 'field-label', text: label }),
    control,
    hint ? h('span', { class: 'field-hint', text: hint }) : null);
}

export function textInput(value, { max = 60, placeholder = '', type = 'text', onInput } = {}) {
  const el = h('input', { type, class: 'text-input', maxlength: max, placeholder, value: value || '' });
  if (onInput) el.addEventListener('input', () => onInput(el.value));
  return el;
}

// 숫자 칸: 칸을 떠날 때 범위를 검사해서 넘긴다. 비우면 null.
export function numInput(value, { min, max, step = 1, placeholder = '' }, onCommit) {
  const el = h('input', {
    type: 'number', class: 'text-input', inputmode: step < 1 ? 'decimal' : 'numeric',
    min, max, step, placeholder, value: value ?? '',
  });
  let last = value ?? null;
  el.addEventListener('change', () => {
    if (el.value === '') { last = null; onCommit(null); return; }
    const n = Number(el.value);
    if (!Number.isFinite(n) || n < min || n > max) {
      toast(`${min}~${max} 사이로 넣어 주세요`);
      el.value = last ?? '';
      return;
    }
    last = step >= 1 ? Math.round(n) : Math.round(n * 10) / 10;
    el.value = last;
    onCommit(last);
  });
  return el;
}
