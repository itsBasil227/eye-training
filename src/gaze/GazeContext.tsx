/** يوصّل مزوّد النظر ونقطة النظر المنعّمة لكل الشاشات */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { GazePoint, GazeProvider } from './GazeProvider';
import { GazeSmoother } from './smoothing';
import { WebGazerProvider } from './WebGazerProvider';
import { MouseGazeProvider } from './MouseGazeProvider';

export interface GazeContextValue {
  provider: GazeProvider;
  /** آخر نقطة نظر منعّمة (ref حتى ما يعيد رسم React كل إطار) */
  latest: React.MutableRefObject<GazePoint | null>;
  /** اشتراك بالنقاط المنعّمة */
  subscribe(fn: (p: GazePoint | null) => void): () => void;
}

const Ctx = createContext<GazeContextValue | null>(null);

function createProvider(): GazeProvider {
  const q = new URLSearchParams(location.search);
  return q.get('gaze') === 'mouse' ? new MouseGazeProvider() : new WebGazerProvider();
}

export function GazeProviderRoot({ children }: { children: ReactNode }) {
  const provider = useMemo(createProvider, []);
  const latest = useRef<GazePoint | null>(null);
  // للاختبار أثناء التطوير فقط (ما يدخل في نسخة النشر)
  if (import.meta.env.DEV) (window as unknown as { __gazeLatest?: typeof latest }).__gazeLatest = latest;
  const subs = useRef(new Set<(p: GazePoint | null) => void>());
  const [smoother] = useState(() => new GazeSmoother());

  useEffect(() => {
    const off = provider.onGaze((raw) => {
      const s = raw ? smoother.push(raw) : null;
      latest.current = s;
      subs.current.forEach((f) => f(s));
    });
    return () => {
      off();
    };
  }, [provider, smoother]);

  useEffect(() => () => provider.stop(), [provider]);

  const value = useMemo<GazeContextValue>(() => ({
    provider,
    latest,
    subscribe(fn) {
      subs.current.add(fn);
      return () => subs.current.delete(fn);
    },
  }), [provider]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGaze(): GazeContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useGaze must be inside GazeProviderRoot');
  return v;
}
