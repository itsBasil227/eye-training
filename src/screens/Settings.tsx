/** الإعدادات: مدة التمرين، السرعة، حجم الهدف، نقطة النظر، وتذكير 20-20-20. تُحفظ تلقائيًا. */
import { DURATION_RANGE, SPEED_RANGE, type Settings as S, type TargetSize } from '../storage/store';

const SIZES: { v: TargetSize; label: string }[] = [
  { v: 'small', label: 'صغير' },
  { v: 'medium', label: 'متوسط' },
  { v: 'large', label: 'كبير' },
];

export function Settings({ settings, onChange, onBack }: {
  settings: S;
  onChange: (patch: Partial<S>) => void;
  onBack: () => void;
}) {
  return (
    <div className="screen center">
      <div className="panel">
        <h1>الإعدادات</h1>
        <p className="sub">تُحفظ تلقائيًا وتُطبق من التمرين التالي.</p>

        <div className="field">
          <span className="label">مدة التمرين الافتراضية</span>
          <div className="range-row">
            <span className="range-end">{DURATION_RANGE.min} ث</span>
            <input
              type="range" min={DURATION_RANGE.min} max={DURATION_RANGE.max} step={DURATION_RANGE.step}
              value={settings.duration}
              onChange={(e) => onChange({ duration: Number(e.target.value) })}
              aria-label="مدة التمرين بالثواني"
            />
            <span className="range-end">{DURATION_RANGE.max} ث</span>
          </div>
          <div className="range-value">{settings.duration} ثانية</div>
        </div>

        <div className="field">
          <span className="label">السرعة</span>
          <div className="range-row">
            <span className="range-end">أبطأ</span>
            <input
              type="range" min={SPEED_RANGE.min} max={SPEED_RANGE.max} step={SPEED_RANGE.step}
              value={settings.speed}
              onChange={(e) => onChange({ speed: Number(e.target.value) })}
              aria-label="مضاعف السرعة"
            />
            <span className="range-end">أسرع</span>
          </div>
          <div className="range-value">{'⁦×' + settings.speed.toFixed(1) + '⁩'} (تؤثر على التتبّع السلس والمشتتات)</div>
        </div>

        <div className="field">
          <span className="label">حجم الهدف</span>
          <div className="options">
            {SIZES.map((s) => (
              <button key={s.v} className={'opt' + (settings.targetSize === s.v ? ' selected' : '')} onClick={() => onChange({ targetSize: s.v })}>
                {s.label}
              </button>
            ))}
          </div>
          <p className="hint-text">الحجم للرسم فقط. دائرة "النظر على الهدف" ثابتة لأن دقة الكاميرا محدودة.</p>
        </div>

        <label className="check">
          <input type="checkbox" checked={settings.showGazeDot} onChange={(e) => onChange({ showGazeDot: e.target.checked })} />
          إظهار نقطة النظر أثناء التمارين
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.reminder} onChange={(e) => onChange({ reminder: e.target.checked })} />
          تذكير بالراحة (قاعدة 20-20-20): كل 20 دقيقة انظر لشيء بعيد 20 ثانية
        </label>

        <div className="row">
          <button className="primary" onClick={onBack}>تم</button>
        </div>
      </div>
    </div>
  );
}
