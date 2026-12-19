import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, Store, byDay, localDay, sanitizeSettings, type StorageBackend } from '../src/storage/store';
import { ReminderTimer } from '../src/storage/reminder';
import type { ExerciseResult } from '../src/screens/Exercise';

function mem(): StorageBackend & { raw: Record<string, string> } {
  const raw: Record<string, string> = {};
  return { raw, getItem: (k) => (k in raw ? raw[k] : null), setItem: (k, v) => { raw[k] = String(v); } };
}

function result(exercise: string, date: string, insidePct: number | null, medianMs?: number): ExerciseResult {
  return {
    exercise, title: exercise, date, duration: 60, radius: 110,
    summary: { insidePct, meanErrorPx: 50, trackingPct: 100, seconds: 60 },
    segments: [],
    latency: medianMs === undefined ? undefined : { medianMs, arrivedPct: 100, count: 10 },
  };
}

describe('store', () => {
  it('keeps sessions and settings after reopening', () => {
    const b = mem();
    const s1 = new Store(b);
    expect(s1.addSession(result('pursuit', '2026-12-10T10:00:00Z', 70))).toBe(true);
    s1.setSettings({ duration: 90, speed: 1.3, targetSize: 'large', reminder: false });
    const s2 = new Store(b);
    expect(s2.sessions('pursuit')).toHaveLength(1);
    expect(s2.settings()).toMatchObject({ duration: 90, speed: 1.3, targetSize: 'large', reminder: false });
  });

  it('survives blocked or full storage (keeps data in memory)', () => {
    const bad: StorageBackend = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); } };
    const s = new Store(bad);
    expect(s.available()).toBe(false);
    expect(s.addSession(result('focus', '2026-12-10T10:00:00Z', 50))).toBe(false);
    expect(s.sessions()).toHaveLength(1);
    const none = new Store(null);
    none.addSession(result('focus', '2026-12-10T10:00:00Z', 50));
    expect(none.sessions()).toHaveLength(1);
  });

  it('ignores corrupted data', () => {
    const b = mem();
    b.raw['eye-gaze-training.v1'] = '{not json';
    expect(new Store(b).sessions()).toHaveLength(0);
    b.raw['eye-gaze-training.v1'] = JSON.stringify({ sessions: [{ bad: 1 }, result('fixation', '2026-12-10T10:00:00Z', 1)], settings: 'x' });
    const s = new Store(b);
    expect(s.sessions()).toHaveLength(1);
    expect(s.settings()).toEqual(DEFAULT_SETTINGS);
  });

  it('clearing history keeps settings', () => {
    const b = mem();
    const s = new Store(b);
    s.addSession(result('pursuit', '2026-12-10T10:00:00Z', 70));
    s.setSettings({ targetSize: 'small' });
    s.clearHistory();
    const s2 = new Store(b);
    expect(s2.sessions()).toHaveLength(0);
    expect(s2.settings().targetSize).toBe('small');
  });

  it('remembers skipping the camera, and old saved settings default to using it', () => {
    const b = mem();
    new Store(b).setSettings({ skipCamera: true });
    expect(new Store(b).settings().skipCamera).toBe(true);
    expect(sanitizeSettings({ duration: 60 }).skipCamera).toBe(false);
  });

  it('settings are clamped and validated', () => {
    expect(sanitizeSettings({ duration: 5, speed: 9, targetSize: 'huge', showGazeDot: 'yes' })).toEqual({
      ...DEFAULT_SETTINGS, duration: 30, speed: 1.6,
    });
    expect(sanitizeSettings({ duration: 1000, speed: 0 })).toMatchObject({ duration: 180, speed: 0.5 });
  });
});

describe('progress by day', () => {
  it('averages per local day, in order, skipping empty values', () => {
    const d = (h: number, day: number) => new Date(2026, 11, day, h).toISOString();
    const pts = byDay(
      [
        result('pursuit', d(9, 11), 60),
        result('pursuit', d(10, 9), 40),
        result('pursuit', d(20, 11), 80),
        result('pursuit', d(12, 10), null),
      ],
      (s) => s.summary.insidePct,
    );
    expect(pts.map((p) => p.day)).toEqual(['2026-12-09', '2026-12-11']);
    expect(pts[1]).toMatchObject({ value: 70, count: 2 });
    expect(localDay(d(23, 5))).toBe('2026-12-05');
  });

  it('works with optional metrics (latency)', () => {
    const pts = byDay(
      [result('saccades', '2026-12-10T10:00:00Z', 50, 400), result('saccades', '2026-12-10T11:00:00Z', 50)],
      (s) => s.latency?.medianMs,
    );
    expect(pts).toHaveLength(1);
    expect(pts[0]).toMatchObject({ value: 400, count: 1 });
  });
});

describe('20-20-20 reminder', () => {
  it('fires once every 20 minutes of visible time', () => {
    const r = new ReminderTimer();
    let fired = 0;
    for (let i = 0; i < 20 * 60 - 1; i++) if (r.add(1)) fired++;
    expect(fired).toBe(0);
    if (r.add(1)) fired++;
    expect(fired).toBe(1);
    for (let i = 0; i < 20 * 60; i++) if (r.add(1)) fired++;
    expect(fired).toBe(2);
    expect(r.add(0)).toBe(false);
    expect(r.add(NaN)).toBe(false);
  });
});
