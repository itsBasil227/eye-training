/**
 * التثبيت (Fixation): نقطة ثابتة في الوسط، ومشتتات تتحرك حولها بهدوء.
 * عدد المشتتات يزيد تدريجيًا. المشتتات ما تدخل منطقة الهدف حتى ما تغطيه.
 */
import type { ExerciseInstance, Extra, Target } from './types';

export interface FixationOptions {
  duration: number;
  targetRadius: number;
  /** نصف قطر المنطقة المحمية حول الهدف (عادة = دائرة القبول) */
  clearRadius: number;
  /** عدد المشتتات في البداية والنهاية */
  distractorsStart?: number;
  distractorsEnd?: number;
  distractorRadius?: number;
  /** سرعة المشتتات التقريبية (px/s) */
  speed?: number;
  rng?: () => number;
}

interface Distractor {
  /** زاوية البداية، سرعة الدوران (راديان/ثانية)، ومعاملات التموج */
  theta0: number;
  omega: number;
  wob: [number, number];
  ring: [number, number];
}

const TAU = Math.PI * 2;

export class FixationExercise implements ExerciseInstance {
  readonly duration: number;
  private t = 0;
  private w = 1;
  private h = 1;
  private ds: Distractor[] = [];
  private o: Required<FixationOptions>;

  constructor(opts: FixationOptions, w: number, h: number) {
    this.o = { distractorsStart: 2, distractorsEnd: 8, distractorRadius: 16, speed: 120, rng: Math.random, ...opts };
    this.duration = opts.duration;
    this.w = w;
    this.h = h;
    const r = this.o.rng;
    for (let i = 0; i < this.o.distractorsEnd; i++) {
      this.ds.push({
        theta0: r() * TAU,
        omega: (r() < 0.5 ? -1 : 1) * (0.15 + r() * 0.15),
        wob: [0.2 + r() * 0.3, r() * TAU],
        ring: [0.15 + r() * 0.25, r() * TAU],
      });
    }
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
  }

  /** عدد المشتتات الظاهرة الآن */
  activeCount(): number {
    const k = Math.min(1, this.t / this.duration);
    const { distractorsStart: a, distractorsEnd: b } = this.o;
    return Math.min(b, Math.floor(a + (b - a + 1) * k));
  }

  update(dt: number): void {
    if (dt <= 0 || this.done()) return;
    this.t = Math.min(this.duration, this.t + dt);
  }

  target(): Target {
    return { x: this.w / 2, y: this.h / 2, r: this.o.targetRadius, scored: true };
  }

  /**
   * مكان المشتت i عند الزمن t: يدور حول الهدف في حلقة (قطع ناقص) لا تدخل منطقة الهدف
   * ولا تطلع من الشاشة. الزاوية والبعد يتغيران بنعومة، فما فيه قفزات.
   */
  distractorAt(i: number, t: number): Extra {
    const d = this.ds[i];
    const r = this.o.distractorRadius;
    const minR = this.o.clearRadius + r + 8;
    const ax = Math.max(minR, this.w / 2 - r - 12);
    const ay = Math.max(minR, this.h / 2 - r - 12);
    const sp = this.o.speed / 120; // 1 = السرعة الافتراضية
    const theta = d.theta0 + d.omega * sp * t + 0.8 * Math.sin(d.wob[0] * sp * t + d.wob[1]);
    const s = 0.5 + 0.5 * Math.sin(d.ring[0] * sp * t + d.ring[1]); // 0..1 بين الحافة الداخلية والخارجية
    const x = Math.cos(theta) * (minR + (ax - minR) * s);
    const y = Math.sin(theta) * (minR + (ay - minR) * s);
    return { x: this.w / 2 + x, y: this.h / 2 + y, r };
  }

  extras(): Extra[] {
    const out: Extra[] = [];
    for (let i = 0; i < this.activeCount(); i++) out.push(this.distractorAt(i, this.t));
    return out;
  }

  label(): string {
    return `${this.activeCount()} مشتتات`;
  }

  segment(): string {
    return String(this.activeCount());
  }

  elapsed(): number {
    return this.t;
  }

  done(): boolean {
    return this.t >= this.duration - 1e-6;
  }
}
