/** نقطة النظر على الشاشة (اختيارية). تتحدث بدون إعادة رسم React. */
import { useEffect, useRef } from 'react';
import { useGaze } from '../gaze/GazeContext';

export function GazeDot({ visible }: { visible: boolean }) {
  const { subscribe } = useGaze();
  const el = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!visible) return;
    return subscribe((p) => {
      const d = el.current;
      if (!d) return;
      d.style.opacity = p ? '1' : '0';
      if (p) d.style.transform = `translate(${p.x}px, ${p.y}px)`;
    });
  }, [visible, subscribe]);

  if (!visible) return null;
  return <div ref={el} className="gaze-dot" aria-hidden="true" />;
}
