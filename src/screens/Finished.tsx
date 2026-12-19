/** نهاية التمرين بدون كاميرا: ما فيه قياس، فما نعرض نتائج ولا نحفظها في السجل. */
export function Finished({ title, duration, onAgain, onHome, onCamera }: {
  title: string;
  duration: number;
  onAgain: () => void;
  onHome: () => void;
  onCamera: () => void;
}) {
  return (
    <div className="screen center">
      <div className="panel">
        <h1>انتهى التمرين</h1>
        <p className="sub">{title} · {Math.round(duration)} ثانية</p>
        <p className="note">تمرّنت بدون كاميرا، فما فيه نتيجة ولا حفظ في السجل.</p>
        <div className="row">
          <button className="primary" onClick={onAgain}>مرة أخرى</button>
          <button onClick={onHome}>الرئيسية</button>
        </div>
        <div className="links">
          <button className="link" onClick={onCamera}>تشغيل الكاميرا لقياس النظر</button>
        </div>
      </div>
    </div>
  );
}
