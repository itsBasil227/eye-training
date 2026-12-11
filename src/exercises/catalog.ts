/** قائمة التمارين: كل تمرين بوصفه وطريقة إنشائه، عشان الرئيسية والتطبيق يتعاملون معها بنفس الطريقة. */
import { acceptanceRadius } from '../gaze/calibration';
import type { ExerciseInstance } from './types';
import { PATTERNS, PATTERN_NAMES, PursuitExercise, type PatternId } from './pursuit';
import { SaccadeExercise } from './saccades';
import { FixationExercise } from './fixation';
import { FocusExercise, FOCUS_STAGE_NAMES } from './focus';

export type ExerciseId = 'pursuit' | 'saccades' | 'fixation' | 'focus';

export interface ExerciseChoice {
  id: ExerciseId;
  duration: number;
  /** للتتبّع السلس فقط */
  pattern: PatternId | 'all';
}

export interface ExerciseDef {
  id: ExerciseId;
  title: string;
  description: string;
  create(choice: ExerciseChoice, w: number, h: number): ExerciseInstance;
  segmentLabel(key: string): string;
}

/** قيم افتراضية (تصير قابلة للتعديل من الإعدادات في المرحلة 4) */
export const DEFAULTS = { targetRadius: 22, speedStart: 140, speedEnd: 340 };

export const EXERCISES: ExerciseDef[] = [
  {
    id: 'pursuit',
    title: 'التتبّع السلس',
    description: 'هدف يتحرك بنعومة والسرعة تزيد تدريجيًا. تابعه بعينك بدون ما تحرك رأسك.',
    create: (c, w, h) =>
      new PursuitExercise(
        {
          duration: c.duration,
          patterns: c.pattern === 'all' ? PATTERNS : [c.pattern],
          speedStart: DEFAULTS.speedStart,
          speedEnd: DEFAULTS.speedEnd,
          targetRadius: DEFAULTS.targetRadius,
        },
        w,
        h,
      ),
    segmentLabel: (k) => PATTERN_NAMES[k as PatternId] ?? k,
  },
  {
    id: 'saccades',
    title: 'القفزات',
    description: 'الهدف يظهر فجأة في مكان جديد. انقل نظرك له بأسرع ما تقدر، ونقيس زمن وصول النظر.',
    create: (c, w, h) => new SaccadeExercise({ duration: c.duration, targetRadius: DEFAULTS.targetRadius }, w, h),
    segmentLabel: (k) => k,
  },
  {
    id: 'fixation',
    title: 'التثبيت',
    description: 'ثبّت نظرك على النقطة في الوسط، وتجاهل المشتتات اللي تتحرك حولها. عددها يزيد مع الوقت.',
    create: (c, w, h) =>
      new FixationExercise(
        { duration: c.duration, targetRadius: DEFAULTS.targetRadius, clearRadius: acceptanceRadius(w, h) },
        w,
        h,
      ),
    segmentLabel: (k) => `${k} مشتتات`,
  },
  {
    id: 'focus',
    title: 'التركيز',
    description: 'نقطة تتحرك ببطء شديد وتصغر تدريجيًا. خلك عليها لين آخر لحظة.',
    create: (c, w, h) => new FocusExercise({ duration: c.duration }, w, h),
    segmentLabel: (k) => `النقطة ${FOCUS_STAGE_NAMES[k] ?? k}`,
  },
];

export function exerciseById(id: ExerciseId): ExerciseDef {
  return EXERCISES.find((e) => e.id === id) ?? EXERCISES[0];
}
