/*
 * Курсори сайту — звичайні CSS-курсори (стрілка, рука, спінер), правила в site.css.
 * Тут лише спінер на час переходу між сторінками: старт по кліку на внутрішнє посилання, стоп — коли змінився шлях.
 */
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { startLoadingCursor } from '../lib/loadingCursor.js';

const NAV_TIMEOUT_MS = 10000; // запобіжник: якщо перехід так і не стався — прибрати спінер

/** Внутрішнє посилання на іншу сторінку, яке відкриється в цій же вкладці. */
function isInternalNav(e) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
  if (!a || a.hasAttribute('download') || (a.target && a.target !== '_self')) return false;
  const url = new URL(a.href, window.location.href);
  return url.origin === window.location.origin && url.pathname !== window.location.pathname;
}

function NavLoadingCursor() {
  const { pathname } = useLocation();
  const stop = useRef(null);
  const timeout = useRef(0);
  const finish = () => {
    window.clearTimeout(timeout.current);
    stop.current?.();
    stop.current = null;
  };

  useEffect(() => {
    // capture: раніше за обробник <Link>, тобто до того, як роутер змінить шлях
    const onClick = (e) => {
      if (stop.current || !isInternalNav(e)) return;
      stop.current = startLoadingCursor();
      timeout.current = window.setTimeout(finish, NAV_TIMEOUT_MS);
    };
    document.addEventListener('click', onClick, true);
    return () => { document.removeEventListener('click', onClick, true); finish(); };
  }, []);

  useEffect(finish, [pathname]);
  return null;
}

/** Обгортка сайту: спінер на переходах. Ставити всередині роутера. */
export function CursorRoot({ children }) {
  return (
    <>
      <NavLoadingCursor />
      {children}
    </>
  );
}
