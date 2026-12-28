// Переходы между экранами; отдельный модуль, чтобы экраны не зависели от app.js.
let render = () => {};
export const onRender = (fn) => { render = fn; };
export const refresh = () => render();
export function go(path) {
  if (location.hash === '#' + path) render();
  else location.hash = path;
}
