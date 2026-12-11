/** المعايرة: 9 نقاط × 5 ضغطات، ثم اختبار دقة سريع. */
import { useEffect, useRef, useState } from 'react';
import { useGaze } from '../gaze/GazeContext';
import {
  CALIBRATION, acceptanceRadius, accuracyTestPoints, calibrationPoints, scoreAccuracy,
  type AccuracyResult, type Pt, type PointSamples,
} from '../gaze/calibration';

type Stage = 'clicks' | 'test' | 'result';

export function Calibration({ onDone, onBack }: { onDone: (r: AccuracyResult) => void; onBack: () => void }) {
  const { provider, subscribe } = useGaze();
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight });
  const [stage, setStage] = useState<Stage>('clicks');
  const [clicks, setClicks] = useState<number[]>(() => Array(9).fill(0));
  const [testIdx, setTestIdx] = useState(0);
  const [result, setResult] = useState<AccuracyResult | null>(null);
  const samples = useRef<PointSamples[]>([]);

  useEffect(() => {
    const on = () => setSize({ w: innerWidth, h: innerHeight });
    addEventListener('resize', on);
    return () => removeEventListener('resize', on);
  }, []);

  // بداية جديدة: نمسح أي معايرة سابقة
  useEffect(() => {
    void provider.clearCalibration();
  }, [provider]);

  const points = calibrationPoints(size.w, size.h);
  const done = clicks.filter((c) => c >= CALIBRATION.clicksPerPoint).length;

  function clickPoint(i: number, p: Pt) {
    if (clicks[i] >= CALIBRATION.clicksPerPoint) return;
    provider.addCalibrationPoint(p.x, p.y);
    setClicks((c) => c.map((v, k) => (k === i ? v + 1 : v)));
  }

  useEffect(() => {
    if (stage === 'clicks' && done === 9) {
      const t = setTimeout(() => {
        samples.current = [];
        setTestIdx(0);
        setStage('test');
      }, 400);
      return () => clearTimeout(t);
    }
  }, [done, stage]);

  // اختبار الدقة: نقطة كل testPointSec، نجمع النظر بعد testSettleSec
  const testPoints = accuracyTestPoints(size.w, size.h);
  useEffect(() => {
    if (stage !== 'test') return;
    const target = testPoints[testIdx];
    const entry: PointSamples = { target, gazes: [] };
    const t0 = performance.now();
    const off = subscribe((g) => {
      if (g && performance.now() - t0 >= CALIBRATION.testSettleSec * 1000) entry.gazes.push({ x: g.x, y: g.y });
    });
    const timer = setTimeout(() => {
      off();
      samples.current.push(entry); // نضيفها بعد اكتمالها فقط
      if (testIdx + 1 < testPoints.length) setTestIdx(testIdx + 1);
      else {
        setResult(scoreAccuracy(samples.current, acceptanceRadius(size.w, size.h)));
        setStage('result');
      }
    }, CALIBRATION.testPointSec * 1000);
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [stage, testIdx]); // testPoints و size ثابتة خلال الاختبار

  function restart() {
    void provider.clearCalibration();
    setClicks(Array(9).fill(0));
    setResult(null);
    setStage('clicks');
  }

  if (stage === 'result' && result) {
    return <ResultView result={result} radius={acceptanceRadius(size.w, size.h)} onRetry={restart} onContinue={() => onDone(result)} />;
  }

  return (
    <div className="screen calib">
      <div className="calib-help">
        {stage === 'clicks' ? (
          <>
            <b>المعايرة ({done} من 9)</b>
            <span>طالع النقطة نفسها واضغط عليها {CALIBRATION.clicksPerPoint} مرات. ثبّت رأسك وحرّك عينك فقط.</span>
          </>
        ) : (
          <>
            <b>اختبار الدقة ({testIdx + 1} من {testPoints.length})</b>
            <span>طالع النقطة بدون ما تضغط.</span>
          </>
        )}
        {stage === 'clicks' && <button className="link" onClick={onBack}>رجوع</button>}
      </div>

      {stage === 'clicks' &&
        points.map((p, i) => {
          const c = clicks[i];
          const full = c >= CALIBRATION.clicksPerPoint;
          return (
            <button
              key={i}
              className={'calib-dot' + (full ? ' done' : '')}
              style={{ left: p.x, top: p.y, ['--fill' as string]: c / CALIBRATION.clicksPerPoint }}
              onClick={() => clickPoint(i, p)}
              aria-label={`نقطة ${i + 1}: ${c} من ${CALIBRATION.clicksPerPoint}`}
            >
              {full ? '✓' : CALIBRATION.clicksPerPoint - c}
            </button>
          );
        })}

      {stage === 'test' && (
        <div className="test-dot" key={testIdx} style={{ left: testPoints[testIdx].x, top: testPoints[testIdx].y }} />
      )}
    </div>
  );
}

const VERDICT = {
  good: { title: 'دقة جيدة', text: 'تقدر تبدأ التمارين.' },
  ok: { title: 'دقة متوسطة', text: 'تقدر تكمل، لكن إعادة المعايرة قد تحسّن النتائج.' },
  poor: { title: 'الدقة ضعيفة', text: 'ننصح بإعادة المعايرة: حسّن الإضاءة، ثبّت رأسك، وطالع مركز النقطة بالضبط وقت الضغط.' },
  nodata: { title: 'ما وصلت بيانات نظر', text: 'تأكد إن وجهك ظاهر للكاميرا وأعد المعايرة.' },
};

function ResultView({ result, radius, onRetry, onContinue }: {
  result: AccuracyResult; radius: number; onRetry: () => void; onContinue: () => void;
}) {
  const v = VERDICT[result.verdict];
  const weak = result.verdict === 'poor' || result.verdict === 'nodata';
  return (
    <div className="screen center">
      <div className="panel">
        <h1>نتيجة المعايرة</h1>
        <div className={'headline ' + result.verdict}>
          <div className="num">{'\u2066' + Math.round(result.accuracyPct) + '%\u2069'}</div>
          <div className="label">من نظراتك كانت داخل دائرة الهدف (نصف قطرها {radius} بكسل)</div>
        </div>
        <p className={'verdict ' + result.verdict}><b>{v.title}.</b> {v.text}</p>
        <p className="note">متوسط الخطأ: {Math.round(result.meanErrorPx)} بكسل · {result.samples} قياس</p>
        <div className="row">
          {weak ? (
            <>
              <button className="primary" onClick={onRetry}>إعادة المعايرة</button>
              <button onClick={onContinue}>متابعة على أي حال</button>
            </>
          ) : (
            <>
              <button className="primary" onClick={onContinue}>متابعة</button>
              <button onClick={onRetry}>إعادة المعايرة</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
