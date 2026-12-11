/** نتيجة التمرين */
import type { ExerciseResult } from './Exercise';

const pct = (x: number | null) => (x === null ? '—' : `⁦${Math.round(x)}%⁩`);
const px = (x: number | null) => (x === null ? '—' : `${Math.round(x)} بكسل`);

export function Results({ result, saved, onAgain, onHome, onHistory }: {
  result: ExerciseResult;
  saved: boolean;
  onAgain: () => void;
  onHome: () => void;
  onHistory: () => void;
}) {
  const s = result.summary;
  const lowTracking = s.trackingPct !== null && s.trackingPct < 70;
  return (
    <div className="screen center">
      <div className="panel">
        <h1>النتيجة</h1>
        <p className="sub">{result.title} · {Math.round(result.duration)} ثانية</p>

        <div className="headline">
          <div className="num">{pct(s.insidePct)}</div>
          <div className="label">من الوقت كان نظرك داخل دائرة الهدف (نصف قطرها {result.radius} بكسل)</div>
        </div>

        <table className="results">
          <tbody>
            <tr><td>متوسط الخطأ</td><td className="num">{px(s.meanErrorPx)}</td></tr>
            <tr><td>وقت التقاط النظر</td><td className="num">{pct(s.trackingPct)}</td></tr>
            {result.latency && (
              <>
                <tr><td>وسيط زمن الوصول للهدف (تقريبي)</td><td className="num">{result.latency.medianMs === null ? '—' : Math.round(result.latency.medianMs) + ' ملي ثانية'}</td></tr>
                <tr><td>الأهداف اللي وصلها نظرك</td><td className="num">{pct(result.latency.arrivedPct)} من {result.latency.count}</td></tr>
              </>
            )}
          </tbody>
        </table>

        {result.segments.length > 1 && (
          <>
            <h3>حسب المرحلة</h3>
            <table className="results">
              <thead><tr><th>المرحلة</th><th>على الهدف</th><th>متوسط الخطأ</th></tr></thead>
              <tbody>
                {result.segments.map((g) => (
                  <tr key={g.key}>
                    <td>{g.label}</td>
                    <td className="num">{pct(g.summary.insidePct)}</td>
                    <td className="num">{px(g.summary.meanErrorPx)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {lowTracking && (
          <p className="warn-text">الكاميرا ما التقطت نظرك أغلب الوقت. تأكد من الإضاءة وإن وجهك ظاهر، أو أعد المعايرة.</p>
        )}
        {result.latency && (
          <p className="note">زمن الوصول تقريبي: الكاميرا تلتقط حوالي 30 صورة في الثانية، والتنعيم يضيف تأخيرًا، فالرقم أعلى من زمن حركة العين الفعلي.</p>
        )}
        {!saved && <p className="warn-text">تعذر حفظ النتيجة في هذا المتصفح، فما بتظهر في السجل بعد إغلاق الصفحة.</p>}
        <p className="note">النتائج تقيس أداءك داخل التطبيق فقط، ودقتها محدودة بدقة تتبّع الكاميرا.</p>
        <div className="row">
          <button className="primary" onClick={onAgain}>مرة أخرى</button>
          <button onClick={onHistory}>السجل</button>
          <button onClick={onHome}>الرئيسية</button>
        </div>
      </div>
    </div>
  );
}
