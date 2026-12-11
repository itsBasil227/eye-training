/**
 * التركيز: نقطة تصغر تدريجيًا وتتحرك ببطء شديد، والمستخدم يبقى عليها.
 * التقييم بدائرة قبول ثابتة (دقة الكاميرا ما تسمح بأصغر منها)؛ اللي يصغر هو الرسم فقط.
 */
import { safeArea, type ExerciseInstance, type Target } from './types';

export interface FocusOptions {
  duration: number;
  /** نصف القطر في البداية والنهاية (بكسل) */
  radiusStart?: number;
  radiusEnd?: number;
  /** سعة الانجراف البطيء (نسبة من الشاشة) و دورته (ثانية) */
  drift?: number;
  driftPeriod?: number;
}

const TAU = Math.PI * 2;
export const FOCUS_STAGES = ['big', 'medium', 'small'] as const;
export const FOCUS_STAGE_NAMES: Record<string, string> = { big: 'كبيرة', medium: 'متوسطة', small: 'صغيرة' };

export class FocusExercise implements ExerciseInstance {
  readonly duration: number;
  private t = 0;
  private w = 1;
  private h = 1;
  private o: Required<FocusOptions>;

  constructor(opts: FocusOptions, w: number, h: number) {
    this.o = { radiusStart: 30, radiusEnd: 3, drift: 0.12, driftPeriod: 24, ...opts };
    this.duration = opts.duration;
    this.w = w;
    this.h = h;
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
  }

  /** نصف القطر الحالي: يصغر بشكل أسّي (أوضح للعين من الخطي) */
  radius(): number {
    const k = Math.min(1, this.t / this.duration);
    const { radiusStart: a, radiusEnd: b } = this.o;
    return a * Math.pow(b / a, k);
  }

  update(dt: number): void {
    if (dt <= 0 || this.done()) return;
    this.t = Math.min(this.duration, this.t + dt);
  }

  target(): Target {
    const a = safeArea(this.w, this.h, this.o.drift * 2, 40);
    const u = (TAU * this.t) / this.o.driftPeriod;
    // انجراف ناعم على شكل 8 صغير يبدأ من الوسط
    const x = this.w / 2 + Math.sin(u) * (a.x1 - a.x0) / 2;
    const y = this.h / 2 + Math.sin(2 * u) * (a.y1 - a.y0) / 4;
    return { x, y, r: this.radius(), scored: true };
  }

  label(): string {
    return `النقطة ${FOCUS_STAGE_NAMES[this.segment()]}`;
  }

  segment(): string {
    const k = this.t / this.duration;
    return k < 1 / 3 ? 'big' : k < 2 / 3 ? 'medium' : 'small';
  }

  elapsed(): number {
    return this.t;
  }

  done(): boolean {
    return this.t >= this.duration - 1e-6;
  }
}
