/** نتيجة التمرين */
import type { ExerciseResult } from './Exercise';

const pct = (x: number | null) => (x === null ? '—' : `⁦${Math.round(x)}%⁩`);
const px = (x: number | null) => (x === null ? '—' : `${Math.round(x)} بكسل`);

export function Results({ result, onAgain, onHome }: { result: ExerciseResult; onAgain: () => void; onHome: () => void }) {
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
          </tbody>
        </table>

        {result.segments.length > 1 && (
          <>
            <h3>حسب النمط</h3>
            <table className="results">
              <thead><tr><th>النمط</th><th>على الهدف</th><th>متوسط الخطأ</th></tr></thead>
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
        <p className="note">النتائج تقيس أداءك داخل التطبيق فقط، ودقتها محدودة بدقة تتبّع الكاميرا.</p>
        <div className="row">
          <button className="primary" onClick={onAgain}>مرة أخرى</button>
          <button onClick={onHome}>الرئيسية</button>
        </div>
      </div>
    </div>
  );
}
