/**
 * القفزات (Saccades): الهدف يظهر فجأة في مكان عشوائي، والمستخدم ينقل نظره له بسرعة.
 * المدة بين القفزات عشوائية حتى ما يتوقعها. زمن الوصول يُقاس في الشاشة (onset).
 */
import { safeArea, type ExerciseInstance, type Target } from './types';

export interface SaccadeOptions {
  duration: number;
  targetRadius: number;
  /** مدة بقاء الهدف في مكانه (ثانية) */
  holdMin?: number;
  holdMax?: number;
  /** أقل مسافة بين مكانين متتاليين (نسبة من أصغر بُعد للشاشة) */
  minJump?: number;
  span?: number;
  rng?: () => number;
}

export class SaccadeExercise implements ExerciseInstance {
  readonly duration: number;
  private t = 0;
  private next = 0;
  private count = 0;
  private pos = { x: 0, y: 0 };
  private w = 1;
  private h = 1;
  private o: Required<SaccadeOptions>;

  constructor(opts: SaccadeOptions, w: number, h: number) {
    this.o = { holdMin: 1.3, holdMax: 2.2, minJump: 0.3, span: 0.75, rng: Math.random, ...opts };
    this.duration = opts.duration;
    this.w = w;
    this.h = h;
    this.pos = { x: w / 2, y: h / 2 };
    this.jump();
  }

  resize(w: number, h: number): void {
    // نحافظ على المكان النسبي
    this.pos = { x: (this.pos.x / this.w) * w, y: (this.pos.y / this.h) * h };
    this.w = w;
    this.h = h;
  }

  private jump(): void {
    const a = safeArea(this.w, this.h, this.o.span, this.o.targetRadius + 16);
    const minD = this.o.minJump * Math.min(this.w, this.h);
    let p = this.pos;
    for (let i = 0; i < 50; i++) {
      const c = { x: a.x0 + this.o.rng() * (a.x1 - a.x0), y: a.y0 + this.o.rng() * (a.y1 - a.y0) };
      p = c;
      if (Math.hypot(c.x - this.pos.x, c.y - this.pos.y) >= minD) break;
    }
    this.pos = p;
    this.count++;
    this.next = this.t + this.o.holdMin + this.o.rng() * (this.o.holdMax - this.o.holdMin);
  }

  update(dt: number): void {
    if (dt <= 0 || this.done()) return;
    this.t = Math.min(this.duration, this.t + dt);
    // لا قفزة جديدة إذا ما يكفي الوقت لوصول النظر
    if (this.t >= this.next && this.t + this.o.holdMin <= this.duration) this.jump();
  }

  target(): Target {
    return { x: this.pos.x, y: this.pos.y, r: this.o.targetRadius, scored: true };
  }

  onset(): number {
    return this.count;
  }

  label(): string {
    return `قفزة ${this.count}`;
  }

  segment(): string {
    return '';
  }

  elapsed(): number {
    return this.t;
  }

  done(): boolean {
    return this.t >= this.duration - 1e-6;
  }
}
