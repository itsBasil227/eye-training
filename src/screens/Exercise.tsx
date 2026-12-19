/**
 * شاشة التمرين: عد تنازلي، ثم الهدف يتحرك، والتقييم لكل إطار.
 * الهدف أخضر لما النظر عليه وأحمر لما يبعد (بتأخير بسيط حتى ما يومض).
 * Space إيقاف مؤقت · Esc خروج · إيقاف تلقائي عند ترك النافذة (وقت التوقف ما ينحسب).
 */
import { useEffect, useRef, useState } from 'react';
import { useGaze } from '../gaze/GazeContext';
import { acceptanceRadius } from '../gaze/calibration';
import type { ExerciseInstance } from '../exercises/types';
import { Hysteresis, ScoreTracker, type Summary } from '../scoring/metrics';
import { LatencyTracker, type LatencySummary } from '../scoring/latency';

export interface ExerciseResult {
  exercise: string;
  title: string;
  date: string;
  duration: number;
  radius: number;
  summary: Summary;
  segments: { key: string; label: string; summary: Summary }[];
  /** للقفزات فقط: زمن وصول النظر */
  latency?: LatencySummary;
}

const COUNTDOWN = 3;
/** نقطة نظر أقدم من هذا (ملي ثانية) = ما فيه قياس */
const STALE_MS = 250;

const COLORS = {
  bg: '#14171c',
  on: '#8fbf9a',
  off: '#c98f86',
  ring: 'rgba(230, 235, 241, 0.10)',
  dot: 'rgba(111, 147, 179, 0.8)',
  neutral: '#aab3be',
  distractor: '#5d6672',
  plain: '#e6ebf1',
};

export function Exercise({ id, title, create, segmentLabel, showGazeDot, measure, onFinish, onExit }: {
  id: string;
  title: string;
  create: (w: number, h: number) => ExerciseInstance;
  segmentLabel: (key: string) => string;
  showGazeDot: boolean;
  /** false = بدون كاميرا: الهدف بلون ثابت وما فيه تقييم */
  measure: boolean;
  onFinish: (r: ExerciseResult) => void;
  onExit: () => void;
}) {
  const { latest } = useGaze();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [hud, setHud] = useState({ label: '', left: 0, inside: null as number | null, countdown: COUNTDOWN });

  const setPause = (p: boolean) => {
    pausedRef.current = p;
    setPaused(p);
  };

  useEffect(() => {
    const cv = canvas.current!;
    const ctx = cv.getContext('2d')!;
    let w = 0, h = 0, dpr = 1;
    const fit = () => {
      dpr = window.devicePixelRatio || 1;
      w = innerWidth;
      h = innerHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();

    const ex = create(w, h);
    // للاختبار أثناء التطوير فقط (ما يدخل في نسخة النشر)
    if (import.meta.env.DEV) (window as unknown as { __exercise?: ExerciseInstance }).__exercise = ex;
    const radius = acceptanceRadius(w, h);
    const score = new ScoreTracker(radius);
    const color = new Hysteresis();
    const latency = ex.onset ? new LatencyTracker() : null;
    let lastOnset = -1;
    let countdown = COUNTDOWN;
    let last = 0;
    let raf = 0;
    let hudTimer = 0;
    let finished = false;

    const onResize = () => {
      fit();
      ex.resize(w, h);
    };
    addEventListener('resize', onResize);

    const frame = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      const running = !pausedRef.current;

      let on = false;
      let scoredNow = false;
      if (running && dt > 0) {
        if (countdown > 0) countdown -= dt;
        else {
          ex.update(dt);
          const tg = ex.target();
          scoredNow = tg.scored;
          const g = measure ? latest.current : null;
          const gaze = g && now - g.t <= STALE_MS ? g : null;
          const inside = tg.scored ? score.add(dt, gaze, tg, ex.segment()) : null;
          if (latency && ex.onset) {
            const o = ex.onset();
            // الإطار اللي ظهر فيه الهدف الجديد هو بداية القياس
            if (o !== lastOnset) {
              lastOnset = o;
              latency.onset(ex.elapsed());
            } else latency.frame(ex.elapsed(), inside);
          }
          on = color.update(inside, dt);
        }
      } else {
        on = color.update(null, 0);
        scoredNow = ex.target().scored && countdown <= 0;
      }

      // رسم
      const tg = ex.target();
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, w, h);
      // المشتتات (رمادية، بدون وميض)
      if (ex.extras) {
        ctx.fillStyle = COLORS.distractor;
        for (const d of ex.extras()) {
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // دائرة القبول (خفيفة) حتى يعرف المستخدم قد إيش لازم يكون قريب
      if (measure) {
        ctx.beginPath();
        ctx.arc(tg.x, tg.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = COLORS.ring;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, tg.r, 0, Math.PI * 2);
      // رمادي وقت العد التنازلي والانتقال بين الأنماط (ما يُقيَّم)
      ctx.fillStyle = !measure ? COLORS.plain : countdown > 0 || !scoredNow ? COLORS.neutral : on ? COLORS.on : COLORS.off;
      ctx.fill();
      if (tg.r >= 10) {
        ctx.beginPath();
        ctx.arc(tg.x, tg.y, Math.max(3, tg.r * 0.18), 0, Math.PI * 2);
        ctx.fillStyle = '#14171c';
        ctx.fill();
      }

      if (measure && showGazeDot && latest.current && now - latest.current.t <= STALE_MS) {
        ctx.beginPath();
        ctx.arc(latest.current.x, latest.current.y, 9, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 2;
        ctx.fillStyle = COLORS.dot;
        ctx.fill();
        ctx.stroke();
      }

      if (now - hudTimer > 200) {
        hudTimer = now;
        setHud({
          label: ex.label(),
          left: Math.max(0, Math.ceil(ex.duration - ex.elapsed())),
          inside: score.summary().insidePct,
          countdown: Math.max(0, Math.ceil(countdown)),
        });
      }

      if (ex.done() && !finished) {
        finished = true;
        onFinish({
          exercise: id,
          title,
          date: new Date().toISOString(),
          duration: ex.duration,
          radius,
          summary: score.summary(),
          segments: score.segments().map((s) => ({ ...s, label: segmentLabel(s.key) })),
          latency: latency?.summary(),
        });
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) setPause(!pausedRef.current);
      } else if (e.code === 'Escape') {
        onExit();
      }
    };
    const autoPause = () => setPause(true);
    // تذكير 20-20-20 من التطبيق يوقف التمرين
    addEventListener('eye-reminder', autoPause);
    const onVis = () => document.hidden && autoPause();
    addEventListener('keydown', onKey);
    addEventListener('blur', autoPause);
    document.addEventListener('visibilitychange', onVis);

    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', onResize);
      removeEventListener('keydown', onKey);
      removeEventListener('blur', autoPause);
      removeEventListener('eye-reminder', autoPause);
      document.removeEventListener('visibilitychange', onVis);
    };
    // التمرين يُنشأ مرة واحدة عند فتح الشاشة
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mm = Math.floor(hud.left / 60), ss = String(hud.left % 60).padStart(2, '0');
  return (
    <div className="screen exercise">
      <canvas ref={canvas} className="stage" />
      <div className="hud">
        <span>{title} · {hud.label}</span>
        {measure && <span>على الهدف <b>{hud.inside === null ? '—' : '\u2066' + Math.round(hud.inside) + '%\u2069'}</b></span>}
        <span dir="ltr" className="time">{mm}:{ss}</span>
      </div>
      {hud.countdown > 0 && !paused && <div className="countdown">{hud.countdown}</div>}
      <div className="hint"><kbd>Space</kbd> إيقاف مؤقت · <kbd>Esc</kbd> خروج · حرّك عينك فقط</div>
      {paused && (
        <div className="overlay">
          <div className="panel small">
            <h2>متوقف مؤقتًا</h2>
            <p className="sub">وقت التوقف ما ينحسب. اضغط <kbd>Space</kbd> للمتابعة أو <kbd>Esc</kbd> للخروج.</p>
            <div className="row">
              <button className="primary" onClick={() => setPause(false)}>متابعة</button>
              <button onClick={onExit}>خروج</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
