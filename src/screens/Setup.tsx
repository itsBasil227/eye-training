/** شاشة الإعداد: إذن الكاميرا، معاينة مع إطار الوجه، وتنبيهات الإضاءة والرأس والمسافة. */
import { useEffect, useRef, useState } from 'react';
import { useGaze } from '../gaze/GazeContext';
import { faceChecks, lightCheck, readyForCalibration, type Check } from '../gaze/faceChecks';
import type { FaceInfo } from '../gaze/GazeProvider';

type Phase = 'intro' | 'starting' | 'running' | 'error';

const ICON: Record<Check['status'], string> = { ok: '✓', warn: '!', bad: '✕' };

export function Setup({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const { provider } = useGaze();
  const [phase, setPhase] = useState<Phase>(provider.isRunning() ? 'running' : 'intro');
  const [error, setError] = useState('');
  const [checks, setChecks] = useState<Check[]>([]);
  const prevFace = useRef<FaceInfo | null>(null);
  const skipped = useRef(false);

  function skip() {
    skipped.current = true;
    provider.stop();
    onSkip();
  }

  async function start() {
    setPhase('starting');
    setError('');
    try {
      await provider.start();
      // تخطى المستخدم والكاميرا لسه تشتغل: نطفيها
      if (skipped.current) return provider.stop();
      setPhase('running');
    } catch (e) {
      setError(cameraErrorMessage(e));
      setPhase('error');
    }
  }

  // المعاينة تظهر في هذه الشاشة فقط
  useEffect(() => {
    if (phase !== 'running') return;
    provider.setPreviewVisible(true);
    // نحط معاينة WebGazer (عنصر ثابت يضيفه هو للصفحة) فوق مكانها في اللوحة
    const place = () => {
      const box = document.getElementById('webgazerVideoContainer');
      const slot = document.querySelector('.preview-slot');
      if (!box || !slot) return;
      const r = slot.getBoundingClientRect();
      box.style.setProperty('top', `${r.top + (r.height - box.offsetHeight) / 2}px`, 'important');
      box.style.setProperty('left', `${r.left + (r.width - box.offsetWidth) / 2}px`, 'important');
    };
    place();
    addEventListener('resize', place);
    const id = window.setInterval(() => {
      place();
      const face = provider.getFace();
      setChecks([lightCheck(provider.getBrightness()), ...faceChecks(face, prevFace.current)]);
      prevFace.current = face;
    }, 400);
    return () => {
      clearInterval(id);
      removeEventListener('resize', place);
      provider.setPreviewVisible(false);
    };
  }, [phase, provider]);

  const ready = readyForCalibration(checks);

  return (
    <div className="screen center">
      <div className="panel">
        <h1>تجهيز الكاميرا</h1>

        {phase === 'intro' && (
          <>
            <p className="sub">التطبيق يستخدم كاميرا جهازك ليعرف وين تطالع.</p>
            <ul className="bullets">
              <li>كل التحليل داخل متصفحك. الفيديو ما يُحفظ وما يُرسل لأي سيرفر.</li>
              <li>اجلس في مكان مضاء، والضوء قدّامك مو خلفك.</li>
              <li>خل الشاشة على بعد ذراع تقريبًا، ورأسك ثابت ومستقيم.</li>
            </ul>
            <button className="primary" onClick={start}>السماح بالكاميرا</button>
          </>
        )}

        {phase === 'starting' && <p className="sub">جاري تشغيل الكاميرا وتحميل نموذج الوجه… وافق على طلب الكاميرا إذا ظهر لك.</p>}

        {phase === 'error' && (
          <>
            <p className="error">{error}</p>
            <button className="primary" onClick={start}>حاول مرة ثانية</button>
          </>
        )}

        {phase === 'running' && (
          <>
            <p className="sub">عدّل جلستك لين تصير كل التنبيهات خضراء.</p>
            <div className="preview-slot" aria-hidden="true" />
            <ul className="checks">
              {checks.map((c) => (
                <li key={c.id} className={c.status}>
                  <span className="icon">{ICON[c.status]}</span>
                  {c.message}
                </li>
              ))}
            </ul>
            <button className="primary" disabled={!ready} onClick={onDone}>
              متابعة للمعايرة
            </button>
            {!ready && checks.length > 0 && (
              <button className="link" onClick={onDone}>تابع رغم التنبيهات</button>
            )}
          </>
        )}

        <button className="secondary-wide skip" onClick={skip}>تخطي الكاميرا</button>
        <p className="note">بدون كاميرا تشتغل كل التمارين، لكن بدون معايرة ولا قياس للنظر.</p>
      </div>
    </div>
  );
}

function cameraErrorMessage(e: unknown): string {
  const name = (e as { name?: string })?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'ما تم السماح بالكاميرا. اسمح لها من أيقونة القفل بجانب عنوان الموقع، ثم حاول مرة ثانية.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'ما لقينا كاميرا متصلة بالجهاز.';
  if (name === 'NotReadableError') return 'الكاميرا مستخدمة في برنامج ثاني. اقفله وحاول مرة ثانية.';
  return (e as Error)?.message || 'تعذر تشغيل الكاميرا.';
}
