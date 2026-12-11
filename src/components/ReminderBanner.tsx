/** تنبيه 20-20-20: عد تنازلي 20 ثانية للنظر بعيد. */
import { useEffect, useState } from 'react';
import { REMINDER } from '../storage/reminder';

export function ReminderBanner({ onDone }: { onDone: () => void }) {
  const [left, setLeft] = useState(REMINDER.lookAwaySec);

  useEffect(() => {
    const id = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (left === 0) onDone();
  }, [left, onDone]);

  return (
    <div className="reminder" role="alert">
      <b>وقت راحة لعينك (20-20-20)</b>
      <span>انظر لشيء بعيد (6 أمتار أو أكثر) ورمّش ببطء: <b>{left}</b> ثانية.</span>
      <button onClick={onDone}>تم</button>
    </div>
  );
}
