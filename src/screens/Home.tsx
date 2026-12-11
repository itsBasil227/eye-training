/**
 * الرئيسية (المرحلة 1): حالة المعايرة + اختبار نظر حر.
 * الأهداف تتلون أخضر لما النظر عليها — نفس التغذية الراجعة اللي بتستخدمها التمارين.
 */
import { useEffect, useRef, useState } from 'react';
import { useGaze } from '../gaze/GazeContext';
import { acceptanceRadius, type AccuracyResult } from '../gaze/calibration';
import { GazeDot } from '../components/GazeDot';

export function Home({ calibration, onRecalibrate, onSetup }: {
  calibration: AccuracyResult | null;
  onRecalibrate: () => void;
  onSetup: () => void;
}) {
  const [showDot, setShowDot] = useState(true);
  const [playground, setPlayground] = useState(false);

  if (playground) return <Playground showDot={showDot} onExit={() => setPlayground(false)} />;

  return (
    <div className="screen center">
      <div className="panel">
        <h1>Eye Training</h1>
        <p className="sub">تدريب التتبّع البصري والتركيز بعينك فقط.</p>

        {calibration && (
          <div className="status">
            دقة المعايرة: <b>{Math.round(calibration.accuracyPct)}%</b> · متوسط الخطأ {Math.round(calibration.meanErrorPx)} بكسل
          </div>
        )}

        <div className="card muted">
          <b>التمارين</b>
          <span>التتبّع السلس، القفزات، التثبيت، والتركيز — تُضاف في المراحل القادمة.</span>
        </div>

        <button className="primary" onClick={() => setPlayground(true)}>جرّب تتبّع النظر</button>
        <label className="check">
          <input type="checkbox" checked={showDot} onChange={(e) => setShowDot(e.target.checked)} />
          إظهار نقطة النظر
        </label>
        <div className="links">
          <button className="link" onClick={onRecalibrate}>إعادة المعايرة</button>
          <button className="link" onClick={onSetup}>إعداد الكاميرا</button>
        </div>
        <p className="note">توقف إذا حسيت بصداع أو دوخة أو تعب بعينك. النتائج تقيس أداءك داخل التطبيق فقط.</p>
      </div>
    </div>
  );
}

/** ساحة تجربة: 5 أهداف ثابتة تتلون حسب النظر */
function Playground({ showDot, onExit }: { showDot: boolean; onExit: () => void }) {
  const { subscribe } = useGaze();
  const [active, setActive] = useState<number | null>(null);
  const radius = acceptanceRadius(innerWidth, innerHeight);
  const targets = useRef([
    { x: 0.5, y: 0.5 }, { x: 0.2, y: 0.25 }, { x: 0.8, y: 0.25 }, { x: 0.2, y: 0.75 }, { x: 0.8, y: 0.75 },
  ]);

  useEffect(() => {
    const off = subscribe((g) => {
      if (!g) return setActive(null);
      let hit: number | null = null;
      targets.current.forEach((t, i) => {
        if (Math.hypot(g.x - t.x * innerWidth, g.y - t.y * innerHeight) <= radius) hit = i;
      });
      setActive(hit);
    });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onExit(); };
    addEventListener('keydown', onKey);
    return () => { off(); removeEventListener('keydown', onKey); };
  }, [subscribe, radius, onExit]);

  return (
    <div className="screen playground">
      <div className="calib-help">
        <b>تجربة تتبّع النظر</b>
        <span>طالع أي دائرة: تصير خضراء لما يكون نظرك عليها. <kbd>Esc</kbd> للرجوع.</span>
        <button className="link" onClick={onExit}>رجوع</button>
      </div>
      {targets.current.map((t, i) => (
        <div
          key={i}
          className={'target' + (active === i ? ' on' : '')}
          style={{ left: t.x * innerWidth, top: t.y * innerHeight }}
        />
      ))}
      <GazeDot visible={showDot} />
    </div>
  );
}
