import { useEffect, useRef, useState } from 'react';
import { season } from './season.js';
import hat from './assets/santa-hat.svg';
import './santa-hat.css';

/**
 * Шапка Санти, що падає на BE в логотипі. Батько — position: relative, його лівий верхній кут є початком координат.
 * Розмір і місце задають --be-w (ширина BE), --be-top (верх літер), --be-left. Пауза перед падінням — --hat-at.
 * Зʼявляється лише в браузері: сторінки сайту зібрані наперед, і дата збірки не має вирішувати, чи є шапка.
 * Падає, коли логотип видно: інакше у футері це сталося б без глядача.
 */
export default function SantaHat() {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  const [seen, setSeen] = useState(false);
  useEffect(() => { setOn(season().holiday); }, []);
  useEffect(() => {
    if (!on) return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); }
    });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [on]);
  if (!on) return null;
  return (
    <span ref={ref} className={`hat ${seen ? 'is-falling' : ''}`} aria-hidden="true">
      <img src={hat} alt="" width="400" height="330" draggable="false" />
    </span>
  );
}
