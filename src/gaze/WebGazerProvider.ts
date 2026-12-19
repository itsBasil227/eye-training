/**
 * تنفيذ GazeProvider باستخدام WebGazer.js (GPL-3.0).
 * كل المعالجة داخل المتصفح: الفيديو ما يطلع من الجهاز، ونموذج الوجه يُخدم من ملفات محلية.
 */
import type { FaceInfo, GazeListener, GazeProvider } from './GazeProvider';
import { tiltFromEyes } from './faceChecks';

// WebGazer ما عنده أنواع TypeScript؛ نعرّف الجزء اللي نستخدمه فقط
interface WebGazerApi {
  params: Record<string, unknown>;
  begin(onFail?: () => void): Promise<WebGazerApi>;
  end(): WebGazerApi;
  setGazeListener(fn: (data: { x: number; y: number } | null, elapsed: number) => void): WebGazerApi;
  clearGazeListener(): WebGazerApi;
  recordScreenPosition(x: number, y: number, type?: string): WebGazerApi;
  clearData(): Promise<void>;
  showVideoPreview(v: boolean): WebGazerApi;
  showPredictionPoints(v: boolean): WebGazerApi;
  showFaceOverlay(v: boolean): WebGazerApi;
  showFaceFeedbackBox(v: boolean): WebGazerApi;
  saveDataAcrossSessions(v: boolean): WebGazerApi;
  applyKalmanFilter(v: boolean): WebGazerApi;
  removeMouseEventListeners(): WebGazerApi;
  getTracker(): { getPositions(): number[][] | null };
  getVideoElementCanvas(): HTMLCanvasElement | null;
}

/** يحمّل ملف WebGazer الجاهز (public/webgazer/webgazer.js) مرة واحدة */
let loading: Promise<WebGazerApi> | null = null;
function loadWebGazer(): Promise<WebGazerApi> {
  const w = window as unknown as { webgazer?: WebGazerApi };
  if (w.webgazer) return Promise.resolve(w.webgazer);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = new URL('webgazer/webgazer.js', document.baseURI).href;
    s.async = true;
    s.onload = () => (w.webgazer ? resolve(w.webgazer) : reject(new Error('تعذر تحميل WebGazer.')));
    s.onerror = () => {
      loading = null;
      reject(new Error('تعذر تحميل ملفات التتبع. حدّث الصفحة وحاول مرة ثانية.'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** أرقام نقاط زاويتي العين الخارجيتين في MediaPipe FaceMesh */
const EYE_OUTER_A = 33;
const EYE_OUTER_B = 263;

export class WebGazerProvider implements GazeProvider {
  readonly name = 'WebGazer';
  private wg: WebGazerApi | null = null;
  private running = false;
  private listeners = new Set<GazeListener>();
  private sampler: HTMLCanvasElement | null = null;

  async start(): Promise<void> {
    if (this.running) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('المتصفح ما يدعم الكاميرا. جرّب Chrome أو Edge أو Firefox حديث.');
    }
    const wg = await loadWebGazer();
    this.wg = wg;

    // ملفات نموذج الوجه من نفس الموقع (scripts/copy-mediapipe.mjs)
    wg.params.faceMeshSolutionPath = new URL('webgazer/mediapipe/face_mesh', document.baseURI).href;
    wg.saveDataAcrossSessions(false); // لا نحفظ بيانات المعايرة بين الجلسات
    wg.applyKalmanFilter(false);      // التنعيم عندنا (smoothing.ts)
    wg.params.showGazeDot = false;

    wg.setGazeListener((data) => {
      const p = data && Number.isFinite(data.x) && Number.isFinite(data.y)
        ? { x: data.x, y: data.y, t: performance.now() }
        : null;
      this.listeners.forEach((l) => l(p));
    });

    await wg.begin();
    // المعايرة يدوية فقط: ما نخلي حركة الماوس أو الضغطات العادية تدرّب النموذج
    wg.removeMouseEventListeners();
    wg.showPredictionPoints(false);
    this.running = true;
  }

  stop(): void {
    if (!this.wg) return;
    // end() في WebGazer ما يطفي الكاميرا، فنوقف البث بأنفسنا
    const video = document.getElementById('webgazerVideoFeed') as HTMLVideoElement | null;
    (video?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    document.body.classList.remove('gaze-preview');
    try {
      this.wg.clearGazeListener();
      this.wg.end();
    } catch {
      /* تجاهل */
    }
    this.running = false;
  }

  isRunning(): boolean {
    return this.running;
  }

  onGaze(listener: GazeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  addCalibrationPoint(x: number, y: number): void {
    this.wg?.recordScreenPosition(x, y, 'click');
  }

  async clearCalibration(): Promise<void> {
    await this.wg?.clearData();
  }

  setPreviewVisible(visible: boolean): void {
    if (!this.wg || !this.running) return;
    this.wg.showVideoPreview(visible);
    this.wg.showFaceOverlay(visible);
    this.wg.showFaceFeedbackBox(visible);
    document.body.classList.toggle('gaze-preview', visible);
  }

  getFace(): FaceInfo | null {
    const canvas = this.wg?.getVideoElementCanvas();
    const pts = this.wg?.getTracker().getPositions();
    if (!canvas || !pts || pts.length < 264 || !canvas.width) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    }
    const W = canvas.width, H = canvas.height;
    const a = pts[EYE_OUTER_A], b = pts[EYE_OUTER_B];
    return {
      box: { x: minX / W, y: minY / H, w: (maxX - minX) / W, h: (maxY - minY) / H },
      tiltDeg: tiltFromEyes([a[0], a[1]], [b[0], b[1]]),
    };
  }

  getBrightness(): number | null {
    const src = this.wg?.getVideoElementCanvas();
    if (!src || !src.width) return null;
    if (!this.sampler) {
      this.sampler = document.createElement('canvas');
      this.sampler.width = 32;
      this.sampler.height = 24;
    }
    const ctx = this.sampler.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(src, 0, 0, 32, 24);
    const d = ctx.getImageData(0, 0, 32, 24).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    return sum / (d.length / 4);
  }
}
