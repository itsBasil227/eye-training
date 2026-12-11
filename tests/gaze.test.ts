import { describe, expect, it } from 'vitest';
import { GazeSmoother, OneEuro } from '../src/gaze/smoothing';
import { acceptanceRadius, accuracyTestPoints, calibrationPoints, scoreAccuracy } from '../src/gaze/calibration';
import { faceChecks, lightCheck, readyForCalibration, tiltFromEyes } from '../src/gaze/faceChecks';

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}
const noise = (r: () => number, amp: number) => (r() + r() + r() - 1.5) * amp;

describe('smoothing', () => {
  it('reduces jitter on a fixed point', () => {
    const s = new GazeSmoother();
    const r = rng(1);
    let rawErr = 0, smErr = 0, n = 0;
    for (let i = 0; i < 300; i++) {
      const raw = { x: 500 + noise(r, 80), y: 400 + noise(r, 80), t: i * 33 };
      const out = s.push(raw)!;
      if (i > 30) {
        rawErr += Math.hypot(raw.x - 500, raw.y - 400);
        smErr += Math.hypot(out.x - 500, out.y - 400);
        n++;
      }
    }
    expect(smErr / n).toBeLessThan((rawErr / n) * 0.5);
  });

  it('follows a real gaze jump within ~0.5 s', () => {
    const s = new GazeSmoother();
    let out = { x: 0, y: 0, t: 0 };
    for (let i = 0; i < 60; i++) out = s.push({ x: 200, y: 200, t: i * 33 })!;
    for (let i = 60; i < 75; i++) out = s.push({ x: 1200, y: 700, t: i * 33 })!;
    expect(Math.hypot(out.x - 1200, out.y - 700)).toBeLessThan(60);
  });

  it('ignores a single outlier spike', () => {
    const s = new GazeSmoother();
    for (let i = 0; i < 30; i++) s.push({ x: 300, y: 300, t: i * 33 });
    const out = s.push({ x: 1800, y: 1000, t: 30 * 33 })!;
    expect(Math.hypot(out.x - 300, out.y - 300)).toBeLessThan(5);
    const back = s.push({ x: 300, y: 300, t: 31 * 33 })!;
    expect(Math.hypot(back.x - 300, back.y - 300)).toBeLessThan(5);
  });

  it('ignores NaN input', () => {
    const s = new GazeSmoother();
    s.push({ x: 100, y: 100, t: 0 });
    expect(s.push({ x: NaN, y: 5, t: 33 })).toEqual(expect.objectContaining({ x: 100, y: 100 }));
  });

  it('OneEuro converges to a constant', () => {
    const f = new OneEuro();
    let v = 0;
    for (let i = 0; i < 100; i++) v = f.filter(42, i * 33);
    expect(v).toBeCloseTo(42, 5);
  });
});

describe('calibration', () => {
  it('has 9 points inside the screen with a margin', () => {
    const pts = calibrationPoints(1600, 900);
    expect(pts).toHaveLength(9);
    for (const p of pts) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(1600);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(900);
    }
    expect(new Set(pts.map((p) => `${p.x},${p.y}`)).size).toBe(9);
  });

  it('test points differ from calibration points', () => {
    const c = new Set(calibrationPoints(1600, 900).map((p) => `${p.x},${p.y}`));
    const t = accuracyTestPoints(1600, 900).filter((p) => !(p.x === 800 && p.y === 450));
    for (const p of t) expect(c.has(`${p.x},${p.y}`)).toBe(false);
  });

  it('acceptance radius is never below 100 px', () => {
    expect(acceptanceRadius(400, 300)).toBe(100);
    expect(acceptanceRadius(1920, 1080)).toBeGreaterThan(100);
  });

  it('scores accuracy and verdicts', () => {
    const target = { x: 500, y: 500 };
    const near = Array.from({ length: 8 }, () => ({ x: 520, y: 510 }));
    const far = Array.from({ length: 2 }, () => ({ x: 900, y: 500 }));
    const r = scoreAccuracy([{ target, gazes: [...near, ...far] }], 120);
    expect(r.accuracyPct).toBeCloseTo(80);
    expect(r.verdict).toBe('good');
    expect(r.meanErrorPx).toBeCloseTo((8 * Math.hypot(20, 10) + 2 * 400) / 10);
    expect(scoreAccuracy([{ target, gazes: [...near.slice(0, 5), ...far, ...far] }], 120).verdict).toBe('ok');
    expect(scoreAccuracy([{ target, gazes: far }], 120).verdict).toBe('poor');
    expect(scoreAccuracy([{ target, gazes: [] }], 120).verdict).toBe('nodata');
  });
});

describe('face checks', () => {
  const good = { box: { x: 0.35, y: 0.3, w: 0.3, h: 0.4 }, tiltDeg: 2 };

  it('passes a centred, straight, still face in good light', () => {
    const c = [lightCheck(120), ...faceChecks(good, good)];
    expect(c.every((x) => x.status === 'ok')).toBe(true);
    expect(readyForCalibration(c)).toBe(true);
  });

  it('blocks when no face or too dark or too far/close', () => {
    expect(readyForCalibration(faceChecks(null, null))).toBe(false);
    expect(lightCheck(30).status).toBe('bad');
    expect(faceChecks({ ...good, box: { ...good.box, w: 0.12 } }, null).find((c) => c.id === 'distance')!.status).toBe('bad');
    expect(faceChecks({ ...good, box: { ...good.box, w: 0.7 } }, null).find((c) => c.id === 'distance')!.status).toBe('bad');
  });

  it('warns on tilt, off-centre and head movement (without blocking)', () => {
    const tilted = faceChecks({ ...good, tiltDeg: 15 }, good);
    expect(tilted.find((c) => c.id === 'tilt')!.status).toBe('warn');
    const moved = faceChecks({ ...good, box: { ...good.box, x: 0.45 } }, good);
    expect(moved.find((c) => c.id === 'still')!.status).toBe('warn');
    const off = faceChecks({ ...good, box: { ...good.box, x: 0.05, y: 0.05 } }, null);
    expect(off.find((c) => c.id === 'center')!.status).toBe('warn');
    expect(readyForCalibration([lightCheck(120), ...tilted])).toBe(true);
  });

  it('computes eye-line tilt in either image direction', () => {
    expect(tiltFromEyes([0, 0], [10, 0])).toBeCloseTo(0);
    expect(tiltFromEyes([10, 0], [0, 0])).toBeCloseTo(0);
    expect(Math.abs(tiltFromEyes([0, 0], [10, 1]))).toBeCloseTo(5.71, 1);
  });
});
