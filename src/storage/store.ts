/**
 * الحفظ في localStorage: نتائج الجلسات والإعدادات.
 * كل قراءة وكتابة داخل try/catch: إذا التخزين ممنوع أو ممتلئ أو تالف،
 * التطبيق يكمل والبيانات تبقى في الذاكرة لين تقفل الصفحة.
 */
import type { ExerciseResult } from '../screens/Exercise';

export type TargetSize = 'small' | 'medium' | 'large';

export interface Settings {
  /** مدة التمرين الافتراضية (ثانية) */
  duration: number;
  /** مضاعف السرعة (1 = الافتراضي) */
  speed: number;
  targetSize: TargetSize;
  showGazeDot: boolean;
  /** تذكير 20-20-20 */
  reminder: boolean;
  /** التمرين بدون كاميرا (بدون معايرة ولا قياس) */
  skipCamera: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  duration: 60,
  speed: 1,
  targetSize: 'medium',
  showGazeDot: false,
  reminder: true,
  skipCamera: false,
};

export const TARGET_RADIUS: Record<TargetSize, number> = { small: 16, medium: 22, large: 30 };
export const SPEED_RANGE = { min: 0.5, max: 1.6, step: 0.1 };
export const DURATION_RANGE = { min: 30, max: 180, step: 15 };

export interface StorageBackend {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

interface Data {
  sessions: ExerciseResult[];
  settings: Settings;
}

const KEY = 'eye-gaze-training.v1';
const MAX_SESSIONS = 1000;

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

/** يصحّح الإعدادات المحفوظة (قيم ناقصة أو خارج الحدود) */
export function sanitizeSettings(raw: unknown): Settings {
  const s = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Partial<Settings>;
  if (typeof r.duration === 'number' && Number.isFinite(r.duration)) s.duration = clamp(Math.round(r.duration), DURATION_RANGE.min, DURATION_RANGE.max);
  if (typeof r.speed === 'number' && Number.isFinite(r.speed)) s.speed = clamp(r.speed, SPEED_RANGE.min, SPEED_RANGE.max);
  if (r.targetSize === 'small' || r.targetSize === 'medium' || r.targetSize === 'large') s.targetSize = r.targetSize;
  if (typeof r.showGazeDot === 'boolean') s.showGazeDot = r.showGazeDot;
  if (typeof r.reminder === 'boolean') s.reminder = r.reminder;
  if (typeof r.skipCamera === 'boolean') s.skipCamera = r.skipCamera;
  return s;
}

function isResult(x: unknown): x is ExerciseResult {
  const r = x as ExerciseResult;
  return !!r && typeof r.exercise === 'string' && typeof r.date === 'string' && !!r.summary && typeof r.summary === 'object';
}

export class Store {
  private data: Data = { sessions: [], settings: { ...DEFAULT_SETTINGS } };
  private ok: boolean;

  constructor(private backend: StorageBackend | null) {
    this.ok = !!backend;
    if (!backend) return;
    try {
      const raw = backend.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw) as Partial<Data>;
        if (Array.isArray(d.sessions)) this.data.sessions = d.sessions.filter(isResult);
        this.data.settings = sanitizeSettings(d.settings);
      }
    } catch {
      this.ok = false; // بيانات تالفة أو تخزين ممنوع: نبدأ من جديد في الذاكرة
    }
  }

  /** هل الحفظ شغال؟ (للتنبيه في الواجهة) */
  available(): boolean {
    return this.ok;
  }

  private persist(): boolean {
    if (!this.backend) return false;
    try {
      this.backend.setItem(KEY, JSON.stringify(this.data));
      this.ok = true;
    } catch {
      this.ok = false;
    }
    return this.ok;
  }

  addSession(r: ExerciseResult): boolean {
    this.data.sessions.push(r);
    if (this.data.sessions.length > MAX_SESSIONS) this.data.sessions.splice(0, this.data.sessions.length - MAX_SESSIONS);
    return this.persist();
  }

  sessions(exercise?: string): ExerciseResult[] {
    return this.data.sessions.filter((s) => !exercise || s.exercise === exercise);
  }

  clearHistory(): boolean {
    this.data.sessions = [];
    return this.persist();
  }

  settings(): Settings {
    return { ...this.data.settings };
  }

  setSettings(patch: Partial<Settings>): Settings {
    this.data.settings = sanitizeSettings({ ...this.data.settings, ...patch });
    this.persist();
    return this.settings();
  }
}

/** localStorage إذا متاح فعلًا (بعض المتصفحات تمنعه في الوضع الخاص) */
export function browserBackend(): StorageBackend | null {
  try {
    const ls = window.localStorage;
    const probe = KEY + '.probe';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return null;
  }
}

// ---------- تجميع التقدم حسب الأيام ----------

export interface DayPoint {
  /** YYYY-MM-DD بالتوقيت المحلي */
  day: string;
  value: number;
  count: number;
}

export function localDay(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** متوسط قيمة لكل يوم (الأيام بالترتيب)، ويتجاهل الجلسات بدون قيمة */
export function byDay(sessions: ExerciseResult[], metric: (s: ExerciseResult) => number | null | undefined): DayPoint[] {
  const m = new Map<string, { sum: number; count: number }>();
  for (const s of sessions) {
    const v = metric(s);
    if (v === null || v === undefined || !Number.isFinite(v)) continue;
    const k = localDay(s.date);
    const e = m.get(k) ?? { sum: 0, count: 0 };
    e.sum += v;
    e.count++;
    m.set(k, e);
  }
  return [...m.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([day, e]) => ({ day, value: e.sum / e.count, count: e.count }));
}
