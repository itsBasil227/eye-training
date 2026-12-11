/** واجهة عامة للتمارين: كل تمرين يحرّك هدفًا عبر الزمن، والتقييم منفصل عنه. */

export interface Target {
  x: number;
  y: number;
  /** نصف قطر الرسم (بكسل) */
  r: number;
  /** هل هذا الإطار يُحسب في التقييم؟ (لا أثناء الانتقال بين الأنماط مثلًا) */
  scored: boolean;
}

export interface ExerciseInstance {
  /** المدة الكلية (ثانية) */
  readonly duration: number;
  /** يقدّم التمرين بالزمن الفعلي (ثانية). الإيقاف = لا تستدعيها. */
  update(dt: number): void;
  target(): Target;
  /** اسم الجزء الحالي للعرض (مثل "دائري") */
  label(): string;
  /** مفتاح الجزء الحالي لتقسيم النتائج */
  segment(): string;
  elapsed(): number;
  done(): boolean;
  resize(w: number, h: number): void;
}
