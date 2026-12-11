import { describe, expect, it } from 'vitest';
import { SaccadeExercise } from '../src/exercises/saccades';
import { FixationExercise } from '../src/exercises/fixation';
import { FocusExercise } from '../src/exercises/focus';
import { seeded } from '../src/exercises/types';
import { LatencyTracker, median } from '../src/scoring/latency';

const W = 1600, H = 900;

describe('saccades', () => {
  it('jumps to new random places, far enough apart, inside the safe area', () => {
    const ex = new SaccadeExercise({ duration: 60, targetRadius: 22, rng: seeded(3) }, W, H);
    let last = ex.target(), lastOnset = ex.onset(), jumps = 0;
    const holds: number[] = [];
    let since = 0;
    for (let i = 0; i < 60 * 60; i++) {
      ex.update(1 / 60);
      since += 1 / 60;
      const t = ex.target();
      expect(t.x).toBeGreaterThanOrEqual(W * 0.125 - 1);
      expect(t.x).toBeLessThanOrEqual(W * 0.875 + 1);
      expect(t.y).toBeGreaterThanOrEqual(H * 0.125 - 1);
      expect(t.y).toBeLessThanOrEqual(H * 0.875 + 1);
      if (ex.onset() !== lastOnset) {
        expect(Math.hypot(t.x - last.x, t.y - last.y)).toBeGreaterThanOrEqual(0.3 * H - 1);
        holds.push(since);
        since = 0;
        jumps++;
        lastOnset = ex.onset();
      }
      last = t;
    }
    expect(jumps).toBeGreaterThan(25);
    for (const h of holds) {
      expect(h).toBeGreaterThanOrEqual(1.3 - 0.02);
      expect(h).toBeLessThanOrEqual(2.2 + 0.02);
    }
    expect(ex.done()).toBe(true);
  });

  it('no new target in the last moment of the session', () => {
    const ex = new SaccadeExercise({ duration: 20, targetRadius: 22, rng: seeded(9) }, W, H);
    let lastOnsetT = 0, o = ex.onset();
    for (let i = 0; i < 20 * 60; i++) {
      ex.update(1 / 60);
      if (ex.onset() !== o) { o = ex.onset(); lastOnsetT = ex.elapsed(); }
    }
    expect(lastOnsetT).toBeLessThanOrEqual(20 - 1.3 + 1e-6);
  });
});

describe('fixation', () => {
  it('target stays in the centre; distractors stay on screen and outside the clear zone', () => {
    const clear = 120;
    const ex = new FixationExercise({ duration: 60, targetRadius: 22, clearRadius: clear, rng: seeded(5) }, W, H);
    for (let i = 0; i < 60 * 60; i++) {
      ex.update(1 / 60);
      const t = ex.target();
      expect(t.x).toBe(W / 2);
      expect(t.y).toBe(H / 2);
      for (const d of ex.extras()) {
        expect(Math.hypot(d.x - W / 2, d.y - H / 2)).toBeGreaterThanOrEqual(clear + d.r);
        expect(d.x - d.r).toBeGreaterThanOrEqual(0);
        expect(d.x + d.r).toBeLessThanOrEqual(W);
        expect(d.y - d.r).toBeGreaterThanOrEqual(0);
        expect(d.y + d.r).toBeLessThanOrEqual(H);
      }
    }
  });

  it('distractor count grows from 2 to 8, and they move smoothly', () => {
    const ex = new FixationExercise({ duration: 60, targetRadius: 22, clearRadius: 120, rng: seeded(6) }, W, H);
    const counts = new Set<number>();
    let prev = ex.extras(), maxStep = 0;
    for (let i = 0; i < 60 * 60; i++) {
      ex.update(1 / 60);
      const cur = ex.extras();
      counts.add(cur.length);
      for (let k = 0; k < Math.min(prev.length, cur.length); k++) {
        maxStep = Math.max(maxStep, Math.hypot(cur[k].x - prev[k].x, cur[k].y - prev[k].y));
      }
      prev = cur;
    }
    expect(Math.min(...counts)).toBe(2);
    expect(Math.max(...counts)).toBe(8);
    expect(maxStep).toBeLessThan(15); // ما فيه قفزات
  });
});

describe('focus', () => {
  it('shrinks from 30 to 3 px and drifts slowly near the centre', () => {
    const ex = new FocusExercise({ duration: 60 }, W, H);
    expect(ex.target().r).toBeCloseTo(30);
    let prevR = 31, prev = ex.target(), maxSpeed = 0;
    for (let i = 0; i < 60 * 60; i++) {
      ex.update(1 / 60);
      const t = ex.target();
      expect(t.r).toBeLessThanOrEqual(prevR + 1e-9);
      expect(Math.abs(t.x - W / 2)).toBeLessThanOrEqual(W * 0.12 + 1);
      expect(Math.abs(t.y - H / 2)).toBeLessThanOrEqual(H * 0.12 + 1);
      maxSpeed = Math.max(maxSpeed, Math.hypot(t.x - prev.x, t.y - prev.y) * 60);
      prevR = t.r;
      prev = t;
    }
    expect(ex.target().r).toBeCloseTo(3);
    expect(maxSpeed).toBeLessThan(80); // بطيء جدًا
    expect(ex.segment()).toBe('small');
  });
});

describe('latency', () => {
  it('measures time until gaze enters and stays in the circle', () => {
    const l = new LatencyTracker(1.2, 0.1);
    const dt = 1 / 60;
    let t = 0;
    l.onset(t);
    for (let i = 0; i < 18; i++) { t += dt; l.frame(t, false); } // 300ms خارج
    for (let i = 0; i < 12; i++) { t += dt; l.frame(t, true); }  // دخل وبقي
    const s = l.summary();
    expect(s.count).toBe(1);
    expect(s.medianMs!).toBeGreaterThan(300);
    expect(s.medianMs!).toBeLessThan(320);
    expect(s.arrivedPct).toBe(100);
  });

  it('a brief pass through the circle does not count as arrival', () => {
    const l = new LatencyTracker(1.2, 0.1);
    let t = 0;
    l.onset(0);
    for (let i = 0; i < 3; i++) { t += 1 / 60; l.frame(t, true); } // 50ms فقط
    for (let i = 0; i < 6; i++) { t += 1 / 60; l.frame(t, false); }
    for (let i = 0; i < 10; i++) { t += 1 / 60; l.frame(t, true); }
    // دخل من جديد عند الإطار العاشر (166.7ms) وبقي
    expect(l.summary().medianMs!).toBeCloseTo(166.7, 0);
  });

  it('counts misses on timeout or when the next target appears', () => {
    const l = new LatencyTracker(1.2, 0.1);
    let t = 0;
    l.onset(t);
    for (let i = 0; i < 90; i++) { t += 1 / 60; l.frame(t, false); } // ما وصل
    l.onset(t);
    l.onset(t + 0.5); // الهدف تغير قبل الوصول
    const s = l.summary();
    expect(s.count).toBe(2);
    expect(s.arrivedPct).toBe(0);
    expect(s.medianMs).toBeNull();
  });

  it('median', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});
