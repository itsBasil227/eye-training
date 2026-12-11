/**
 * مزوّد تجريبي للتطوير والاختبار: "النظر" = مكان الماوس مع تذبذب صناعي يشبه الكاميرا.
 * يُفعّل بإضافة ?gaze=mouse للرابط. ما يستخدم الكاميرا.
 */
import type { FaceInfo, GazeListener, GazeProvider } from './GazeProvider';

export class MouseGazeProvider implements GazeProvider {
  readonly name = 'Mouse (تجريبي)';
  private running = false;
  private listeners = new Set<GazeListener>();
  private mx = innerWidth / 2;
  private my = innerHeight / 2;
  private timer = 0;
  private onMove = (e: MouseEvent) => {
    this.mx = e.clientX;
    this.my = e.clientY;
  };

  constructor(private noisePx = 40) {}

  async start(): Promise<void> {
    if (this.running) return;
    addEventListener('mousemove', this.onMove);
    // ~30 قياس في الثانية مثل الكاميرا
    this.timer = window.setInterval(() => {
      const n = () => (Math.random() + Math.random() + Math.random() - 1.5) * this.noisePx;
      const p = { x: this.mx + n(), y: this.my + n(), t: performance.now() };
      this.listeners.forEach((l) => l(p));
    }, 33);
    this.running = true;
  }

  stop(): void {
    removeEventListener('mousemove', this.onMove);
    clearInterval(this.timer);
    this.running = false;
  }

  isRunning(): boolean {
    return this.running;
  }

  onGaze(listener: GazeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  addCalibrationPoint(): void {}
  async clearCalibration(): Promise<void> {}
  setPreviewVisible(): void {}

  getFace(): FaceInfo | null {
    return { box: { x: 0.35, y: 0.3, w: 0.3, h: 0.4 }, tiltDeg: 0 };
  }

  getBrightness(): number | null {
    return 128;
  }
}
