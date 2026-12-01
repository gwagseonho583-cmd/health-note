// 화면 이동. 같은 주소로 다시 가면 화면을 새로 그린다.
export function go(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

export function refresh() {
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
