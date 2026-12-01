// 화면 이동. 같은 주소로 다시 가면 화면을 새로 그린다.
export function go(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

// 지금 화면을 새로 그린다. 화면을 그리는 도중(창이 닫히면서)에 불려도 겹쳐 그리지 않도록
// 하던 일이 끝난 바로 뒤로 미루고, 여러 번 불려도 한 번만 그린다.
let queued = false;
export function refresh() {
  if (queued) return;
  queued = true;
  Promise.resolve().then(() => {
    queued = false;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}
