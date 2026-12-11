/** السجل والتقدم: رسم لتطور الأداء مع الأيام لكل تمرين، وآخر الجلسات. */
import { useState } from 'react';
import { EXERCISES, type ExerciseId } from '../exercises/catalog';
import { byDay, localDay, type Store } from '../storage/store';
import { LineChart } from '../components/LineChart';

const pct = (v: number) => `⁦${Math.round(v)}%⁩`;
const ms = (v: number) => `${Math.round(v)} ms`;

export function History({ store, onBack }: { store: Store; onBack: () => void }) {
  const [tab, setTab] = useState<ExerciseId>('pursuit');
  const [, force] = useState(0);
  const sessions = store.sessions(tab);
  const inside = byDay(sessions, (s) => s.summary.insidePct);
  const latency = tab === 'saccades' ? byDay(sessions, (s) => s.latency?.medianMs) : [];
  const values = sessions.map((s) => s.summary.insidePct).filter((v): v is number => v !== null);
  const best = values.length ? Math.max(...values) : null;
  const recent = [...sessions].reverse().slice(0, 8);
  const total = store.sessions().length;

  const clear = () => {
    if (window.confirm('مسح كل النتائج المحفوظة؟ ما يمكن التراجع. الإعدادات تبقى.')) {
      store.clearHistory();
      force((x) => x + 1);
    }
  };

  return (
    <div className="screen center">
      <div className="panel wide">
        <h1>السجل والتقدم</h1>
        <p className="sub">نتائجك محفوظة في هذا المتصفح فقط. تقيس أداءك داخل التطبيق.</p>
        {!store.available() && <p className="warn-text">الحفظ غير متاح في هذا المتصفح، فالنتائج تبقى لين تقفل الصفحة فقط.</p>}

        <div className="options tabs">
          {EXERCISES.map((e) => (
            <button key={e.id} className={'opt' + (tab === e.id ? ' selected' : '')} onClick={() => setTab(e.id)}>
              {e.title} ({store.sessions(e.id).length})
            </button>
          ))}
        </div>

        {!sessions.length ? (
          <p className="empty">ما فيه جلسات لهذا التمرين بعد.</p>
        ) : (
          <>
            <div className="stats">
              <div><span>الجلسات</span><b>{sessions.length}</b></div>
              <div><span>أفضل نتيجة</span><b>{best === null ? '—' : pct(best)}</b></div>
              <div><span>آخر نتيجة</span><b>{values.length ? pct(values[values.length - 1]) : '—'}</b></div>
            </div>

            <h3>الوقت على الهدف (متوسط كل يوم)</h3>
            <LineChart points={inside} min={0} max={100} format={pct} unit="الوقت على الهدف" />

            {latency.length > 0 && (
              <>
                <h3>زمن الوصول في القفزات (متوسط كل يوم، الأقل أفضل)</h3>
                <LineChart
                  points={latency}
                  min={0}
                  max={Math.max(600, ...latency.map((p) => Math.ceil(p.value / 100) * 100))}
                  format={ms}
                  unit="زمن الوصول"
                />
              </>
            )}

            <h3>آخر الجلسات</h3>
            <table className="results">
              <thead>
                <tr><th>التاريخ</th><th>المدة</th><th>على الهدف</th><th>متوسط الخطأ</th>{tab === 'saccades' && <th>زمن الوصول</th>}</tr>
              </thead>
              <tbody>
                {recent.map((s, i) => (
                  <tr key={s.date + i}>
                    <td>{localDay(s.date)}</td>
                    <td className="num">{Math.round(s.duration)} ث</td>
                    <td className="num">{s.summary.insidePct === null ? '—' : pct(s.summary.insidePct)}</td>
                    <td className="num">{s.summary.meanErrorPx === null ? '—' : Math.round(s.summary.meanErrorPx) + ' بكسل'}</td>
                    {tab === 'saccades' && <td className="num">{s.latency?.medianMs == null ? '—' : ms(s.latency.medianMs)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        <div className="row">
          <button className="primary" onClick={onBack}>الرئيسية</button>
          {total > 0 && <button className="danger" onClick={clear}>مسح السجل</button>}
        </div>
      </div>
    </div>
  );
}
