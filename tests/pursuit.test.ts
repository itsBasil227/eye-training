import { describe, expect, it } from 'vitest';
import { PATTERNS, PursuitExercise, type PatternId } from '../src/exercises/pursuit';
import { Hysteresis, ScoreTracker } from '../src/scoring/metrics';

const base = { speedStart: 150, speedEnd: 300, targetRadius: 22 };

function runAt(hz: number, seconds: number, patterns: PatternId[] = PATTERNS, w = 1600, h = 900) {
  const ex = new PursuitExercise({ ...base, duration: 60, patterns }, w, h);
  const steps = Math.round(seconds * hz);
  for (let i = 0; i < steps; i++) ex.update(1 / hz);
  return ex;
}

describe('pursuit motion', () => {
  it('ends at the same place on 60Hz, 144Hz and 240Hz', () => {
    for (const p of PATTERNS) {
      const a = runAt(60, 9, [p]).target(), b = runAt(144, 9, [p]).target(), c = runAt(240, 9, [p]).target();
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.5);
      expect(Math.hypot(a.x - c.x, a.y - c.y)).toBeLessThan(0.5);
    }
  });

  it('stays inside a safe margin of the screen', () => {
    for (const [w, h] of [[1600, 900], [800, 600], [2560, 1440]]) {
      const ex = new PursuitExercise({ ...base, duration: 60, patterns: PATTERNS }, w, h);
      for (let i = 0; i < 60 * 60; i++) {
        ex.update(1 / 60);
        const t = ex.target();
        expect(t.x).toBeGreaterThanOrEqual(w * 0.125 - 1);
        expect(t.x).toBeLessThanOrEqual(w * 0.875 + 1);
        expect(t.y).toBeGreaterThanOrEqual(h * 0.125 - 1);
        expect(t.y).toBeLessThanOrEqual(h * 0.875 + 1);
      }
    }
  });

  it('moves at the ramped speed (average px/s)', () => {
    const ex = new PursuitExercise({ ...base, duration: 60, patterns: ['circle'] }, 1600, 900);
    let prev = ex.target(), dist = 0;
    const dt = 1 / 120;
    for (let i = 0; i < 60 * 120; i++) {
      ex.update(dt);
      const t = ex.target();
      dist += Math.hypot(t.x - prev.x, t.y - prev.y);
      prev = t;
    }
    // متوسط تدرج خطي من 150 إلى 300 = 225
    expect(dist / 60).toBeGreaterThan(225 * 0.97);
    expect(dist / 60).toBeLessThan(225 * 1.03);
    expect(ex.speed()).toBeCloseTo(300);
  });

  it('goes through all patterns in order, each a quarter of the time', () => {
    const ex = new PursuitExercise({ ...base, duration: 60, patterns: PATTERNS }, 1600, 900);
    const seen: [string, number][] = [];
    for (let i = 0; i < 60 * 60; i++) {
      ex.update(1 / 60);
      if (!seen.length || seen[seen.length - 1][0] !== ex.segment()) seen.push([ex.segment(), ex.elapsed()]);
    }
    expect(seen.map((s) => s[0])).toEqual(PATTERNS);
    expect(seen[1][1]).toBeCloseTo(15, 1);
    expect(seen[2][1]).toBeCloseTo(30, 1);
    expect(seen[3][1]).toBeCloseTo(45, 1);
    expect(ex.done()).toBe(true);
  });

  it('glides smoothly between patterns and does not score the glide', () => {
    const ex = new PursuitExercise({ ...base, duration: 60, patterns: PATTERNS }, 1600, 900);
    let prev = ex.target(), maxStep = 0, unscored = 0;
    for (let i = 0; i < 60 * 60; i++) {
      ex.update(1 / 60);
      const t = ex.target();
      maxStep = Math.max(maxStep, Math.hypot(t.x - prev.x, t.y - prev.y));
      if (!t.scored) unscored++;
      prev = t;
    }
    expect(maxStep).toBeLessThan(25); // ما فيه قفزات
    expect(unscored / 60).toBeCloseTo(3, 0); // 3 انتقالات × ثانية
  });

  it('dt <= 0 does not move', () => {
    const ex = runAt(60, 2, ['horizontal']);
    const a = ex.target();
    ex.update(0);
    ex.update(-1);
    expect(ex.target()).toEqual(a);
  });
});

describe('scoring', () => {
  it('time-weighted inside %, mean error and tracking %', () => {
    const s = new ScoreTracker(100);
    const tgt = { x: 500, y: 500 };
    for (let i = 0; i < 60; i++) s.add(1 / 60, { x: 530, y: 540 }, tgt, 'a'); // 1s inside (d=50)
    for (let i = 0; i < 60; i++) s.add(1 / 60, { x: 800, y: 500 }, tgt, 'a'); // 1s outside (d=300)
    for (let i = 0; i < 60; i++) s.add(1 / 60, null, tgt, 'b'); // 1s no gaze
    const r = s.summary();
    expect(r.insidePct).toBeCloseTo(50);
    expect(r.meanErrorPx).toBeCloseTo(175);
    expect(r.trackingPct).toBeCloseTo(66.67, 1);
    expect(r.seconds).toBeCloseTo(3);
    const segs = Object.fromEntries(s.segments().map((x) => [x.key, x.summary]));
    expect(segs.a.insidePct).toBeCloseTo(50);
    expect(segs.b.insidePct).toBeNull();
    expect(segs.b.trackingPct).toBe(0);
  });

  it('frame rate does not change the score', () => {
    const run = (hz: number) => {
      const s = new ScoreTracker(100);
      for (let i = 0; i < hz * 10; i++) {
        const t = i / hz;
        s.add(1 / hz, { x: 500 + (t % 2 < 1.3 ? 0 : 400), y: 500 }, { x: 500, y: 500 });
      }
      return s.summary().insidePct!;
    };
    expect(Math.abs(run(60) - run(144))).toBeLessThan(1);
  });

  it('hysteresis avoids flicker', () => {
    const h = new Hysteresis(0.1, 0.2);
    expect(h.update(true, 0.05)).toBe(false);
    expect(h.update(true, 0.06)).toBe(true);
    expect(h.update(false, 0.1)).toBe(true); // خروج قصير ما يغير اللون
    expect(h.update(true, 0.1)).toBe(true);
    expect(h.update(false, 0.25)).toBe(false);
  });
});
