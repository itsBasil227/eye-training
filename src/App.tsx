import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GazeProviderRoot } from './gaze/GazeContext';
import type { AccuracyResult } from './gaze/calibration';
import { Setup } from './screens/Setup';
import { Calibration } from './screens/Calibration';
import { Home } from './screens/Home';
import { Exercise, type ExerciseResult } from './screens/Exercise';
import { Results } from './screens/Results';
import { Finished } from './screens/Finished';
import { History } from './screens/History';
import { Settings } from './screens/Settings';
import { ReminderBanner } from './components/ReminderBanner';
import { exerciseById, type ExerciseChoice } from './exercises/catalog';
import { Store, browserBackend, type Settings as SettingsT } from './storage/store';
import { ReminderTimer } from './storage/reminder';

type Screen = 'setup' | 'calibration' | 'home' | 'exercise' | 'results' | 'finished' | 'history' | 'settings';

export default function App() {
  const store = useMemo(() => new Store(browserBackend()), []);
  const [settings, setSettingsState] = useState<SettingsT>(() => store.settings());
  const [screen, setScreen] = useState<Screen>(() => (store.settings().skipCamera ? 'home' : 'setup'));
  const [calibration, setCalibration] = useState<AccuracyResult | null>(null);
  const [choice, setChoice] = useState<ExerciseChoice>(() => ({ id: 'pursuit', duration: store.settings().duration, pattern: 'all' }));
  const [result, setResult] = useState<ExerciseResult | null>(null);
  const [saved, setSaved] = useState(true);
  const [run, setRun] = useState(0); // مفتاح لإعادة إنشاء التمرين عند "مرة أخرى"
  const [reminding, setReminding] = useState(false);

  const updateSettings = (patch: Partial<SettingsT>) => {
    const s = store.setSettings(patch);
    setSettingsState(s);
    if (patch.duration !== undefined) setChoice((c) => ({ ...c, duration: s.duration }));
  };

  // تذكير 20-20-20: يعد الوقت والصفحة ظاهرة فقط
  const timer = useRef(new ReminderTimer());
  useEffect(() => {
    if (!settings.reminder) {
      timer.current.reset();
      return;
    }
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 5);
      last = now;
      if (document.hidden || reminding) return;
      if (timer.current.add(dt)) {
        setReminding(true);
        dispatchEvent(new Event('eye-reminder')); // يوقف التمرين إذا كان شغال
      }
    }, 1000);
    return () => clearInterval(id);
  }, [settings.reminder, reminding]);
  const endReminder = useCallback(() => setReminding(false), []);
  // للاختبار أثناء التطوير فقط: تشغيل التذكير فورًا
  if (import.meta.env.DEV) {
    (window as unknown as { __remindNow?: () => void }).__remindNow = () => {
      setReminding(true);
      dispatchEvent(new Event('eye-reminder'));
    };
  }

  const start = () => {
    setRun((r) => r + 1);
    setScreen('exercise');
  };
  const def = exerciseById(choice.id);
  const noCamera = settings.skipCamera;

  return (
    <GazeProviderRoot>
      {screen === 'setup' && (
        <Setup
          onDone={() => {
            updateSettings({ skipCamera: false });
            setScreen('calibration');
          }}
          onSkip={() => {
            updateSettings({ skipCamera: true });
            setCalibration(null);
            setScreen('home');
          }}
        />
      )}
      {screen === 'calibration' && (
        <Calibration
          onBack={() => setScreen('setup')}
          onDone={(r) => {
            setCalibration(r);
            setScreen('home');
          }}
        />
      )}
      {screen === 'home' && (
        <Home
          noCamera={noCamera}
          calibration={calibration}
          onRecalibrate={() => setScreen('calibration')}
          onSetup={() => setScreen('setup')}
          showDot={settings.showGazeDot}
          setShowDot={(v) => updateSettings({ showGazeDot: v })}
          choice={choice}
          setChoice={setChoice}
          onStart={start}
          onHistory={() => setScreen('history')}
          onSettings={() => setScreen('settings')}
        />
      )}
      {screen === 'exercise' && (
        <Exercise
          key={run}
          id={def.id}
          title={def.title}
          showGazeDot={settings.showGazeDot}
          measure={!noCamera}
          segmentLabel={def.segmentLabel}
          create={(w, h) => def.create(choice, w, h, settings)}
          onFinish={(r) => {
            if (noCamera) {
              setScreen('finished');
              return;
            }
            setSaved(store.addSession(r));
            setResult(r);
            setScreen('results');
          }}
          onExit={() => setScreen('home')}
        />
      )}
      {screen === 'results' && result && (
        <Results result={result} saved={saved} onAgain={start} onHome={() => setScreen('home')} onHistory={() => setScreen('history')} />
      )}
      {screen === 'finished' && (
        <Finished
          title={def.title}
          duration={choice.duration}
          onAgain={start}
          onHome={() => setScreen('home')}
          onCamera={() => setScreen('setup')}
        />
      )}
      {screen === 'history' && <History store={store} onBack={() => setScreen('home')} />}
      {screen === 'settings' && (
        <Settings settings={settings} onChange={updateSettings} onBack={() => setScreen('home')} />
      )}
      {reminding && <ReminderBanner onDone={endReminder} />}
    </GazeProviderRoot>
  );
}
