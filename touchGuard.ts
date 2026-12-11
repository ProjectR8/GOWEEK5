/**
 * Страницу нельзя приблизить щипком и сдвинуть вбок «в полях».
 * iOS (WKWebView в Telegram) игнорирует user-scalable=no, поэтому жесты масштаба гасим сами.
 */
export function installTouchGuard() {
  const stop = (event: Event) => event.preventDefault();

  ['gesturestart', 'gesturechange', 'gestureend'].forEach((type) =>
    document.addEventListener(type, stop, { passive: false }),
  );

  // щипок двумя пальцами
  document.addEventListener(
    'touchmove',
    (event) => {
      if (event.touches.length > 1 && event.cancelable) event.preventDefault();
    },
    { passive: false },
  );

  // если страницу всё же сдвинуло по горизонтали — возвращаем на место
  window.addEventListener(
    'scroll',
    () => {
      if (window.scrollX !== 0) window.scrollTo(0, window.scrollY);
    },
    { passive: true },
  );
}
