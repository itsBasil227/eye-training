/**
 * تذكير 20-20-20 (توصية الأكاديمية الأمريكية لطب العيون):
 * كل 20 دقيقة شاشة، انظر لشيء بعيد (~6 أمتار) لمدة 20 ثانية.
 * يعدّ الوقت والصفحة ظاهرة فقط.
 */
export const REMINDER = { everySec: 20 * 60, lookAwaySec: 20 };

export class ReminderTimer {
  private active = 0;
  constructor(private everySec = REMINDER.everySec) {}

  /** يرجع true مرة واحدة كل everySec */
  add(dt: number): boolean {
    if (!(dt > 0)) return false;
    this.active += dt;
    if (this.active >= this.everySec) {
      this.active = 0;
      return true;
    }
    return false;
  }

  reset(): void {
    this.active = 0;
  }

  elapsed(): number {
    return this.active;
  }
}
