/** قائمة التمارين: كل تمرين بوصفه وطريقة إنشائه، عشان الرئيسية والتطبيق يتعاملون معها بنفس الطريقة. */
import { acceptanceRadius } from '../gaze/calibration';
import type { ExerciseInstance } from './types';
import { PATTERNS, PATTERN_NAMES, PursuitExercise, type PatternId } from './pursuit';
import { SaccadeExercise } from './saccades';
import { FixationExercise } from './fixation';
import { FocusExercise, FOCUS_STAGE_NAMES } from './focus';
import { TARGET_RADIUS, type Settings } from '../storage/store';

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
  /** وصف بديل بدون كاميرا (إذا الوصف الأصلي يذكر القياس) */
  descriptionNoCamera?: string;
  create(choice: ExerciseChoice, w: number, h: number, settings: Settings): ExerciseInstance;
  segmentLabel(key: string): string;
}

/** السرعات الأساسية (تُضرب في مضاعف السرعة من الإعدادات) */
export const BASE = { speedStart: 140, speedEnd: 340, distractorSpeed: 120 };

export const EXERCISES: ExerciseDef[] = [
  {
    id: 'pursuit',
    title: 'التتبّع السلس',
    description: 'هدف يتحرك بنعومة والسرعة تزيد تدريجيًا. تابعه بعينك بدون ما تحرك رأسك.',
    create: (c, w, h, st) =>
      new PursuitExercise(
        {
          duration: c.duration,
          patterns: c.pattern === 'all' ? PATTERNS : [c.pattern],
          speedStart: BASE.speedStart * st.speed,
          speedEnd: BASE.speedEnd * st.speed,
          targetRadius: TARGET_RADIUS[st.targetSize],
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
    descriptionNoCamera: 'الهدف يظهر فجأة في مكان جديد. انقل نظرك له بأسرع ما تقدر.',
    create: (c, w, h, st) => new SaccadeExercise({ duration: c.duration, targetRadius: TARGET_RADIUS[st.targetSize] }, w, h),
    segmentLabel: (k) => k,
  },
  {
    id: 'fixation',
    title: 'التثبيت',
    description: 'ثبّت نظرك على النقطة في الوسط، وتجاهل المشتتات اللي تتحرك حولها. عددها يزيد مع الوقت.',
    create: (c, w, h, st) =>
      new FixationExercise(
        {
          duration: c.duration,
          targetRadius: TARGET_RADIUS[st.targetSize],
          clearRadius: acceptanceRadius(w, h),
          speed: BASE.distractorSpeed * st.speed,
        },
        w,
        h,
      ),
    segmentLabel: (k) => `${k} مشتتات`,
  },
  {
    id: 'focus',
    title: 'التركيز',
    description: 'نقطة تتحرك ببطء شديد وتصغر تدريجيًا. خلك عليها لين آخر لحظة.',
    // النقطة تبدأ بحجم الهدف المختار (أكبر بقليل) وتصغر لين 3 بكسل
    create: (c, w, h, st) => new FocusExercise({ duration: c.duration, radiusStart: TARGET_RADIUS[st.targetSize] * 1.35 }, w, h),
    segmentLabel: (k) => `النقطة ${FOCUS_STAGE_NAMES[k] ?? k}`,
  },
];

export function exerciseById(id: ExerciseId): ExerciseDef {
  return EXERCISES.find((e) => e.id === id) ?? EXERCISES[0];
}
