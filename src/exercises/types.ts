/** واجهة عامة للتمارين: كل تمرين يحرّك هدفًا عبر الزمن، والتقييم منفصل عنه. */

export interface Target {
  x: number;
  y: number;
  /** نصف قطر الرسم (بكسل) */
  r: number;
  /** هل هذا الإطار يُحسب في التقييم؟ (لا أثناء الانتقال بين الأنماط مثلًا) */
  scored: boolean;
}

/** عنصر إضافي يُرسم فقط (مثل المشتتات) ولا يُقيَّم */
export interface Extra {
  x: number;
  y: number;
  r: number;
}

export interface ExerciseInstance {
  /** المدة الكلية (ثانية) */
  readonly duration: number;
  /** يقدّم التمرين بالزمن الفعلي (ثانية). الإيقاف = لا تستدعيها. */
  update(dt: number): void;
  target(): Target;
  /** عناصر للرسم فقط (اختياري) */
  extras?(): Extra[];
  /**
   * رقم يزيد كل مرة يظهر الهدف فجأة في مكان جديد (اختياري).
   * الشاشة تقيس منه زمن وصول النظر (القفزات).
   */
  onset?(): number;
  /** اسم الجزء الحالي للعرض (مثل "دائري") */
  label(): string;
  /** مفتاح الجزء الحالي لتقسيم النتائج */
  segment(): string;
  elapsed(): number;
  done(): boolean;
  resize(w: number, h: number): void;
}

/** مولد أرقام عشوائية قابل للتكرار (للاختبارات) */
export function seeded(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** الحدود الآمنة للهدف: وسط الشاشة فقط حتى ما يحرك المستخدم رأسه */
export function safeArea(w: number, h: number, span: number, margin: number) {
  const hw = Math.max(0, Math.min(w / 2 - margin, (w * span) / 2));
  const hh = Math.max(0, Math.min(h / 2 - margin, (h * span) / 2));
  return { x0: w / 2 - hw, x1: w / 2 + hw, y0: h / 2 - hh, y1: h / 2 + hh };
}
