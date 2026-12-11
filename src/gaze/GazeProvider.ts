/**
 * واجهة تتبّع النظر. باقي التطبيق يتعامل معها فقط،
 * فتبديل WebGazer بـ WebEyeTrack (أو غيره) = تنفيذ جديد لهذه الواجهة.
 */

/** نقطة نظر على الشاشة بالبكسل (إحداثيات النافذة) */
export interface GazePoint {
  x: number;
  y: number;
  /** وقت القياس بالملي ثانية (performance.now) */
  t: number;
}

/** معلومات الوجه في صورة الكاميرا، بإحداثيات نسبية 0..1 */
export interface FaceInfo {
  box: { x: number; y: number; w: number; h: number };
  /** ميلان خط العينين بالدرجات (0 = مستقيم) */
  tiltDeg: number;
}

export type GazeListener = (p: GazePoint | null) => void;

export interface GazeProvider {
  /** اسم للعرض/التشخيص */
  readonly name: string;
  /** يطلب إذن الكاميرا ويبدأ التتبع */
  start(): Promise<void>;
  /** يوقف الكاميرا ويحرر كل شي */
  stop(): void;
  isRunning(): boolean;
  /** نقاط النظر الخام (بدون تنعيم) — يرجع دالة لإلغاء الاشتراك */
  onGaze(listener: GazeListener): () => void;
  /** يضيف نقطة معايرة: المستخدم يطالع (x, y) الآن */
  addCalibrationPoint(x: number, y: number): void;
  /** يمسح بيانات المعايرة */
  clearCalibration(): Promise<void>;
  /** إظهار/إخفاء معاينة الكاميرا وإطار الوجه */
  setPreviewVisible(visible: boolean): void;
  /** الوجه الحالي أو null إذا ما انكشف */
  getFace(): FaceInfo | null;
  /** متوسط سطوع صورة الكاميرا 0..255 أو null */
  getBrightness(): number | null;
}
