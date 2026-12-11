import { useState } from 'react';
import { GazeProviderRoot } from './gaze/GazeContext';
import type { AccuracyResult } from './gaze/calibration';
import { Setup } from './screens/Setup';
import { Calibration } from './screens/Calibration';
import { Home, type PursuitChoice } from './screens/Home';
import { Exercise, type ExerciseResult } from './screens/Exercise';
import { Results } from './screens/Results';
import { PATTERNS, PATTERN_NAMES, PursuitExercise, type PatternId } from './exercises/pursuit';

type Screen = 'setup' | 'calibration' | 'home' | 'pursuit' | 'results';

/** إعدادات التتبّع السلس الافتراضية (تصير قابلة للتعديل في المرحلة 4) */
const PURSUIT_DEFAULTS = { speedStart: 140, speedEnd: 340, targetRadius: 22 };

export default function App() {
  const [screen, setScreen] = useState<Screen>('setup');
  const [calibration, setCalibration] = useState<AccuracyResult | null>(null);
  const [showDot, setShowDot] = useState(false);
  const [pursuit, setPursuit] = useState<PursuitChoice>({ duration: 60, pattern: 'all' });
  const [result, setResult] = useState<ExerciseResult | null>(null);
  const [run, setRun] = useState(0); // مفتاح لإعادة إنشاء التمرين عند "مرة أخرى"

  const startPursuit = () => {
    setRun((r) => r + 1);
    setScreen('pursuit');
  };

  return (
    <GazeProviderRoot>
      {screen === 'setup' && <Setup onDone={() => setScreen('calibration')} />}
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
          calibration={calibration}
          onRecalibrate={() => setScreen('calibration')}
          onSetup={() => setScreen('setup')}
          showDot={showDot}
          setShowDot={setShowDot}
          pursuit={pursuit}
          setPursuit={setPursuit}
          onStartPursuit={startPursuit}
        />
      )}
      {screen === 'pursuit' && (
        <Exercise
          key={run}
          id="pursuit"
          title="التتبّع السلس"
          showGazeDot={showDot}
          segmentLabel={(k) => PATTERN_NAMES[k as PatternId] ?? k}
          create={(w, h) =>
            new PursuitExercise(
              {
                ...PURSUIT_DEFAULTS,
                duration: pursuit.duration,
                patterns: pursuit.pattern === 'all' ? PATTERNS : [pursuit.pattern],
              },
              w,
              h,
            )
          }
          onFinish={(r) => {
            setResult(r);
            setScreen('results');
          }}
          onExit={() => setScreen('home')}
        />
      )}
      {screen === 'results' && result && (
        <Results result={result} onAgain={startPursuit} onHome={() => setScreen('home')} />
      )}
    </GazeProviderRoot>
  );
}
