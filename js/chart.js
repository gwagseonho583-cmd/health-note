// 그래프 — 외부 라이브러리 없이 SVG로 그린다.
// 선은 계열 색(--series-*), 판정 색(--lv-*)은 구간 비율 막대에서만 쓴다.
import { h, svg, clear } from './ui.js';
import { pad2 } from './util.js';

function niceStep(range, count) {
  const raw = range / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  const s = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return s * mag;
}

export function ticksFor(min, max, count = 4) {
  if (!(max > min)) { min -= 1; max += 1; }
  const step = niceStep(max - min, count);
  const lo = Math.floor(min / step + 1e-9) * step;
  const hi = Math.ceil(max / step - 1e-9) * step;
  const out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

const dayLabel = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
const whenLabel = (t) => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };

// opts: { series:[{name, cls:'s1'|'s2', points:[{t, y, note?}]}], band:{from,to,label}|null,
//         refs:[{y,label}], unit, yFmt, t0, t1, height, label, tipWhen,
//         markers:[{t, label}]  세로 점선(예: 주사 맞은 날)과 그 위의 짧은 글자,
//         yMin                  세로축 아래 끝을 이 값으로 고정,
//         area                  선 아래를 옅게 칠한다(계열이 하나일 때),
//         dots:false            점을 찍지 않는다(촘촘한 곡선),
//         endLabel:false        끝점 값을 적지 않는다,
//         nowMark:{t, y, text}  "지금" 위치에 빈 동그라미와 글자 }
export function lineChart(host, opts) {
  let lastW = 0;
  let ro = null;

  function draw() {
    const W = Math.max(220, Math.floor(host.clientWidth || 320));
    lastW = W;
    clear(host);
    const { series, band = null, refs = [], unit = '', height = 230, markers = [] } = opts;
    const yFmt = opts.yFmt || ((v) => String(v));
    const all = series.flatMap((s) => s.points);
    if (!all.length) {
      host.append(h('p', { class: 'muted', text: '표시할 기록이 없습니다.' }));
      return;
    }
    // 오른쪽 여백은 끝점 값을 적는 자리, 위쪽은 세로 점선의 글자 자리
    const M = { l: 42, r: 46, t: markers.length ? 30 : 16, b: 26 };
    const pw = W - M.l - M.r;
    const ph = height - M.t - M.b;

    let t0 = opts.t0 ?? Math.min(...all.map((p) => p.t));
    let t1 = opts.t1 ?? Math.max(...all.map((p) => p.t));
    if (!(t1 > t0)) { t0 -= 43200000; t1 += 43200000; }

    let lo = Math.min(...all.map((p) => p.y));
    let hi = Math.max(...all.map((p) => p.y));
    for (const r of refs) { lo = Math.min(lo, r.y); hi = Math.max(hi, r.y); }
    // 기록이 모두 정상 범위 밖이어도 띠의 경계가 보이도록 축에 넣는다
    if (band) {
      for (const edge of [band.from, band.to]) {
        if (edge != null) { lo = Math.min(lo, edge); hi = Math.max(hi, edge); }
      }
    }
    const padY = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1;
    const tk = ticksFor(opts.yMin != null ? opts.yMin : lo - padY, hi + padY, 4);
    const y0 = tk[0];
    const y1 = tk[tk.length - 1];
    const X = (t) => M.l + ((t - t0) / (t1 - t0)) * pw;
    const Y = (v) => M.t + (1 - (v - y0) / (y1 - y0)) * ph;

    const root = svg('svg', { width: W, height, viewBox: `0 0 ${W} ${height}`, role: 'img', tabindex: '0', 'aria-label': opts.label || '추이 그래프' });

    // 정상 범위 띠
    if (band) {
      const top = Y(band.to != null ? Math.min(band.to, y1) : y1);
      const bot = Y(band.from != null ? Math.max(band.from, y0) : y0);
      if (bot > top) {
        root.append(svg('rect', { class: 'band', x: M.l, y: top, width: pw, height: bot - top }));
        if (band.label) root.append(svg('text', { class: 'band-lbl', x: W - M.r - 4, y: top + 13, 'text-anchor': 'end', text: band.label }));
      }
    }

    // 눈금선과 세로축 숫자 (기준선 숫자와 겹치는 눈금 숫자는 뺀다)
    const refYs = refs.map((r) => Y(r.y));
    for (const v of tk) {
      const y = Y(v);
      root.append(svg('line', { class: v === y0 ? 'axis' : 'grid', x1: M.l, x2: W - M.r, y1: y, y2: y }));
      if (!refYs.some((ry) => Math.abs(ry - y) < 11)) {
        root.append(svg('text', { class: 'tick', x: M.l - 6, y: y + 4, 'text-anchor': 'end', text: yFmt(v) }));
      }
    }
    // 가로축 날짜
    const xt = pw < 260 ? 3 : 4;
    for (let i = 0; i < xt; i++) {
      const t = t0 + ((t1 - t0) * i) / (xt - 1);
      const anchor = i === 0 ? 'start' : i === xt - 1 ? 'end' : 'middle';
      root.append(svg('text', { class: 'tick', x: X(t), y: height - 7, 'text-anchor': anchor, text: dayLabel(t) }));
    }

    // 기준선 (끊긴 선 = 기준). 값은 세로축에 굵게 적고, 뜻은 범례에서 설명한다.
    for (const r of refs) {
      const y = Y(r.y);
      root.append(svg('line', { class: 'ref', x1: M.l, x2: W - M.r, y1: y, y2: y }));
      root.append(svg('text', { class: 'tick ref-tick', x: M.l - 6, y: y + 4, 'text-anchor': 'end', text: yFmt(r.y) }));
    }

    // 세로 점선 표시(주사 맞은 날 등). 글자는 서로 겹치지 않을 때만 적는다.
    let lastLblX = -Infinity;
    let lastLbl = '';
    const sameGap = opts.markerGap || 34; // 같은 글자가 이어질 때 다시 적는 간격(px)
    for (const mk of markers) {
      if (mk.t < t0 || mk.t > t1) continue;
      const x = X(mk.t);
      root.append(svg('line', { class: 'mark-line', x1: x.toFixed(1), x2: x.toFixed(1), y1: M.t - 5, y2: M.t + ph }));
      if (mk.label && (x - lastLblX >= sameGap || (mk.label !== lastLbl && x - lastLblX >= 18))) {
        root.append(svg('text', { class: 'mark-lbl', x: x.toFixed(1), y: M.t - 10, 'text-anchor': 'middle', text: mk.label }));
        lastLblX = x;
        lastLbl = mk.label;
      }
    }

    // 선과 점
    series.forEach((s) => {
      const pts = s.points;
      if (!pts.length) return;
      if (pts.length > 1) {
        const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
        if (opts.area) {
          root.append(svg('path', { class: `area ${s.cls}`, d: `${d}L${X(pts[pts.length - 1].t).toFixed(1)},${Y(y0).toFixed(1)}L${X(pts[0].t).toFixed(1)},${Y(y0).toFixed(1)}Z` }));
        }
        root.append(svg('path', { class: `line ${s.cls}`, d }));
      }
      if (opts.dots !== false) {
        const showDots = pts.length <= 20;
        pts.forEach((p, i) => {
          if (showDots || i === pts.length - 1) root.append(svg('circle', { class: `dot ${s.cls}`, cx: X(p.t).toFixed(1), cy: Y(p.y).toFixed(1), r: 4 }));
        });
      }
      // 끝점에만 값을 적는다 (이름은 범례가 알려 준다)
      if (opts.endLabel !== false) {
        const last = pts[pts.length - 1];
        root.append(svg('text', { class: 'end-lbl', x: X(last.t) + 9, y: Y(last.y) + 4, text: yFmt(last.y) }));
      }
    });

    // "지금" 표시: 빈 동그라미 + 값
    if (opts.nowMark && opts.nowMark.t >= t0 && opts.nowMark.t <= t1) {
      const nx = X(opts.nowMark.t);
      const ny = Y(opts.nowMark.y);
      // 글자는 점의 오른쪽 위에 둔다(내려가는 곡선과 겹치지 않는 쪽). 오른쪽 끝에 붙었을 때만 왼쪽.
      const left = nx > W - M.r - 4;
      root.append(svg('circle', { class: 'now-dot', cx: nx.toFixed(1), cy: ny.toFixed(1), r: 5.5 }));
      if (opts.nowMark.text) {
        root.append(svg('text', { class: 'end-lbl', x: nx + (left ? -9 : 9), y: ny - 9, 'text-anchor': left ? 'end' : 'start', text: opts.nowMark.text }));
      }
    }

    // 짚어 보기: 세로선이 가장 가까운 기록에 붙고, 그 시점의 모든 값을 보여 준다
    const times = [...new Set(all.map((p) => p.t))].sort((a, b) => a - b);
    const cross = svg('line', { class: 'cross', y1: M.t, y2: M.t + ph, visibility: 'hidden' });
    const marks = series.map((s) => svg('circle', { class: `dot hl ${s.cls}`, r: 6, visibility: 'hidden' }));
    const hit = svg('rect', { class: 'hit', x: M.l, y: M.t, width: pw, height: ph });
    root.append(cross, ...marks, hit);
    const tip = h('div', { class: 'tip', hidden: true });
    host.append(root, tip);

    let cur = -1;
    function show(i) {
      cur = Math.max(0, Math.min(times.length - 1, i));
      const t = times[cur];
      const x = X(t);
      cross.setAttribute('x1', x);
      cross.setAttribute('x2', x);
      cross.setAttribute('visibility', 'visible');
      clear(tip);
      tip.append(h('div', { class: 'tip-when', text: (opts.tipWhen || whenLabel)(t) }));
      let note = '';
      series.forEach((s, k) => {
        const p = s.points.find((q) => q.t === t);
        if (!p) { marks[k].setAttribute('visibility', 'hidden'); return; }
        marks[k].setAttribute('cx', x);
        marks[k].setAttribute('cy', Y(p.y));
        marks[k].setAttribute('visibility', 'visible');
        tip.append(h('div', { class: 'tip-row' },
          h('span', { class: `tip-key ${s.cls}` }),
          h('strong', { text: `${yFmt(p.y)}${unit ? ` ${unit}` : ''}` }),
          series.length > 1 ? h('span', { class: 'tip-name', text: s.name }) : null));
        if (p.note && !note) note = p.note;
      });
      if (note) tip.append(h('div', { class: 'tip-note', text: note }));
      tip.hidden = false;
      // 짚은 곳 옆에 두되, 좁은 화면에서 자리가 없으면 반대쪽 구석에 붙인다
      const tw = tip.offsetWidth || 150;
      let left;
      if (x + 12 + tw <= W - 2) left = x + 12;
      else if (x - 12 - tw >= 2) left = x - 12 - tw;
      else left = x < W / 2 ? W - tw - 2 : 2;
      tip.style.left = `${left}px`;
      tip.style.top = `${M.t}px`;
    }
    function hide() {
      cur = -1;
      cross.setAttribute('visibility', 'hidden');
      marks.forEach((c) => c.setAttribute('visibility', 'hidden'));
      tip.hidden = true;
    }
    function nearestIdx(clientX) {
      const x = clientX - root.getBoundingClientRect().left;
      let best = 0;
      let dist = Infinity;
      times.forEach((t, i) => {
        const d = Math.abs(X(t) - x);
        if (d < dist) { dist = d; best = i; }
      });
      return best;
    }
    hit.addEventListener('pointermove', (e) => show(nearestIdx(e.clientX)));
    hit.addEventListener('pointerdown', (e) => show(nearestIdx(e.clientX)));
    hit.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
    root.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); show(cur < 0 ? times.length - 1 : cur + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); show(cur < 0 ? times.length - 1 : cur - 1); }
      else if (e.key === 'Escape') hide();
    });
    root.addEventListener('blur', hide);
  }

  draw();
  if (window.ResizeObserver) {
    ro = new ResizeObserver(() => {
      const w = Math.floor(host.clientWidth);
      if (w && Math.abs(w - lastW) > 2) draw();
    });
    ro.observe(host);
  }
  return { destroy() { if (ro) ro.disconnect(); } };
}

// 범례: 계열이 둘 이상이면 선 모양 열쇠, 기준선이 있으면 점선의 뜻
export function legend(series, refNote = '') {
  return h('div', { class: 'legend' },
    series.map((s) => h('span', { class: 'legend-item' }, h('span', { class: `legend-key ${s.cls}` }), s.name)),
    refNote ? h('span', { class: 'legend-item' }, h('span', { class: 'legend-key dash' }), refNote) : null);
}

// 구간별 비율: 가로 막대 + 이름 + 값 (판정 색은 이름·기호와 함께 쓴다)
export function distBars(host, items) {
  const wrap = h('div', { class: 'dist' });
  for (const it of items) {
    wrap.append(h('div', { class: 'dist-row', tabindex: '0', title: `${it.label} (${it.text}): ${it.count}건` },
      h('span', { class: 'dist-label' }, h('span', { class: `sw lv-${it.level}` }), it.label),
      h('span', { class: 'dist-track' }, h('span', { class: `dist-fill lv-${it.level}`, style: { width: `${it.pct.toFixed(1)}%` } })),
      h('span', { class: 'dist-val', text: `${Math.round(it.pct)}% · ${it.count}건` })));
  }
  host.append(wrap);
}
