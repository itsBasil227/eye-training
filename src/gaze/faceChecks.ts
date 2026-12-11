/** فحوصات شاشة الإعداد: الإضاءة، ثبات الرأس واستقامته، المسافة. منطق خالص. */
import type { FaceInfo } from './GazeProvider';

export type CheckStatus = 'ok' | 'warn' | 'bad';

export interface Check {
  id: 'face' | 'light' | 'distance' | 'center' | 'tilt' | 'still';
  status: CheckStatus;
  message: string;
}

export const LIMITS = {
  /** سطوع أقل من هذا = إضاءة ضعيفة */
  darkBelow: 60,
  /** سطوع أعلى من هذا = إضاءة قوية جدًا (غالبًا ضوء خلفك أو مباشر على الكاميرا) */
  brightAbove: 210,
  /** عرض الوجه نسبةً لعرض الصورة */
  faceTooFar: 0.22,
  faceTooClose: 0.5,
  /** بعد مركز الوجه عن مركز الصورة (نسبة) */
  offCenter: 0.18,
  /** ميلان الرأس المسموح (درجات) */
  maxTiltDeg: 8,
  /** حركة مركز الوجه بين القياسات (نسبة) = رأس غير ثابت */
  maxMove: 0.03,
};

export function lightCheck(brightness: number | null): Check {
  if (brightness === null) return { id: 'light', status: 'warn', message: 'جاري قياس الإضاءة…' };
  if (brightness < LIMITS.darkBelow) return { id: 'light', status: 'bad', message: 'الإضاءة ضعيفة. شغّل نور قدّامك أو اقترب من مصدر ضوء.' };
  if (brightness > LIMITS.brightAbove) return { id: 'light', status: 'warn', message: 'الإضاءة قوية جدًا. لا يكون الضوء خلفك أو موجّه على الكاميرا.' };
  return { id: 'light', status: 'ok', message: 'الإضاءة كافية.' };
}

export function faceChecks(face: FaceInfo | null, prev: FaceInfo | null): Check[] {
  if (!face) {
    return [{ id: 'face', status: 'bad', message: 'ما انكشف وجهك. خل وجهك كامل قدّام الكاميرا.' }];
  }
  const out: Check[] = [{ id: 'face', status: 'ok', message: 'تم اكتشاف الوجه.' }];
  const w = face.box.w;
  if (w < LIMITS.faceTooFar) out.push({ id: 'distance', status: 'bad', message: 'أنت بعيد. اقترب من الشاشة قليلًا (حوالي 50 إلى 70 سم).' });
  else if (w > LIMITS.faceTooClose) out.push({ id: 'distance', status: 'bad', message: 'أنت قريب جدًا. ابتعد عن الشاشة قليلًا.' });
  else out.push({ id: 'distance', status: 'ok', message: 'المسافة مناسبة.' });

  const cx = face.box.x + face.box.w / 2, cy = face.box.y + face.box.h / 2;
  const off = Math.hypot(cx - 0.5, cy - 0.5);
  out.push(off > LIMITS.offCenter
    ? { id: 'center', status: 'warn', message: 'حرّك رأسك لين يصير وجهك في وسط الإطار.' }
    : { id: 'center', status: 'ok', message: 'وجهك في الوسط.' });

  out.push(Math.abs(face.tiltDeg) > LIMITS.maxTiltDeg
    ? { id: 'tilt', status: 'warn', message: 'رأسك مائل. خلّه مستقيم.' }
    : { id: 'tilt', status: 'ok', message: 'رأسك مستقيم.' });

  if (prev) {
    const pcx = prev.box.x + prev.box.w / 2, pcy = prev.box.y + prev.box.h / 2;
    const move = Math.hypot(cx - pcx, cy - pcy);
    out.push(move > LIMITS.maxMove
      ? { id: 'still', status: 'warn', message: 'ثبّت رأسك، وحرّك عينك فقط.' }
      : { id: 'still', status: 'ok', message: 'رأسك ثابت.' });
  }
  return out;
}

/** جاهز للمعايرة إذا ما فيه أي فحص "bad" */
export function readyForCalibration(checks: Check[]): boolean {
  return checks.length > 0 && checks.every((c) => c.status !== 'bad');
}

/** ميلان خط العينين من نقطتي زاويتي العين (بأي وحدة) */
export function tiltFromEyes(left: [number, number], right: [number, number]): number {
  const deg = (Math.atan2(right[1] - left[1], right[0] - left[0]) * 180) / Math.PI;
  // الصورة قد تكون معكوسة؛ نرجّع أصغر زاوية عن الأفقي
  if (deg > 90) return deg - 180;
  if (deg < -90) return deg + 180;
  return deg;
}
