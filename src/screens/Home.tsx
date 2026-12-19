/** الرئيسية: حالة المعايرة، اختيار التمرين ومدته، وساحة تجربة النظر. */
import { useEffect, useRef, useState } from 'react';
import { useGaze } from '../gaze/GazeContext';
import { acceptanceRadius, type AccuracyResult } from '../gaze/calibration';
import { GazeDot } from '../components/GazeDot';
import { PATTERNS, PATTERN_NAMES } from '../exercises/pursuit';
import { EXERCISES, exerciseById, type ExerciseChoice } from '../exercises/catalog';

const DURATIONS = [30, 60, 90, 120, 180];

export function Home({ noCamera, calibration, onRecalibrate, onSetup, showDot, setShowDot, choice, setChoice, onStart, onHistory, onSettings }: {
  noCamera: boolean;
  calibration: AccuracyResult | null;
  onRecalibrate: () => void;
  onSetup: () => void;
  showDot: boolean;
  setShowDot: (v: boolean) => void;
  choice: ExerciseChoice;
  setChoice: (c: ExerciseChoice) => void;
  onStart: () => void;
  onHistory: () => void;
  onSettings: () => void;
}) {
  const [playground, setPlayground] = useState(false);
  const def = exerciseById(choice.id);

  if (playground) return <Playground showDot={showDot} onExit={() => setPlayground(false)} />;

  return (
    <div className="screen center">
      <div className="panel">
        <h1>Eye Training</h1>
        <p className="sub">تدريب التتبّع البصري والتركيز بعينك فقط.</p>

        {noCamera && <div className="status">بدون كاميرا: التمارين تشتغل بدون قياس للنظر.</div>}
        {!noCamera && calibration && (
          <div className="status">
            دقة المعايرة: <b>{'\u2066' + Math.round(calibration.accuracyPct) + '%\u2069'}</b> · متوسط الخطأ {Math.round(calibration.meanErrorPx)} بكسل
          </div>
        )}

        <div className="exercise-card">
          <div className="field">
            <span className="label">التمرين</span>
            <div className="options">
              {EXERCISES.map((e) => (
                <button
                  key={e.id}
                  className={'opt' + (choice.id === e.id ? ' selected' : '')}
                  onClick={() => setChoice({ ...choice, id: e.id })}
                >
                  {e.title}
                </button>
              ))}
            </div>
          </div>
          <p className="ex-desc">{(noCamera && def.descriptionNoCamera) || def.description}</p>
          {choice.id === 'pursuit' && <div className="field">
            <span className="label">المسار</span>
            <div className="options">
              {(['all', ...PATTERNS] as const).map((p) => (
                <button
                  key={p}
                  className={'opt' + (choice.pattern === p ? ' selected' : '')}
                  onClick={() => setChoice({ ...choice, pattern: p })}
                >
                  {p === 'all' ? 'الكل بالترتيب' : PATTERN_NAMES[p]}
                </button>
              ))}
            </div>
          </div>}
          <div className="field">
            <span className="label">المدة</span>
            <div className="options">
              {[...new Set([...DURATIONS, choice.duration])].sort((a, b) => a - b).map((d) => (
                <button
                  key={d}
                  className={'opt' + (choice.duration === d ? ' selected' : '')}
                  onClick={() => setChoice({ ...choice, duration: d })}
                >
                  {d} ثانية
                </button>
              ))}
            </div>
          </div>
          <button className="primary" onClick={onStart}>ابدأ {def.title}</button>
        </div>

        {!noCamera && (
          <>
            <button className="secondary-wide" onClick={() => setPlayground(true)}>جرّب تتبّع النظر بحرية</button>
            <label className="check">
              <input type="checkbox" checked={showDot} onChange={(e) => setShowDot(e.target.checked)} />
              إظهار نقطة النظر
            </label>
          </>
        )}
        <div className="links">
          <button className="link" onClick={onHistory}>السجل والتقدم</button>
          <button className="link" onClick={onSettings}>الإعدادات</button>
          {!noCamera && <button className="link" onClick={onRecalibrate}>إعادة المعايرة</button>}
          <button className="link" onClick={onSetup}>{noCamera ? 'تشغيل الكاميرا' : 'إعداد الكاميرا'}</button>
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
