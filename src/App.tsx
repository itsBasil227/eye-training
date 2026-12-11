import { useState } from 'react';
import { GazeProviderRoot } from './gaze/GazeContext';
import type { AccuracyResult } from './gaze/calibration';
import { Setup } from './screens/Setup';
import { Calibration } from './screens/Calibration';
import { Home } from './screens/Home';
import { Exercise, type ExerciseResult } from './screens/Exercise';
import { Results } from './screens/Results';
import { exerciseById, type ExerciseChoice } from './exercises/catalog';

type Screen = 'setup' | 'calibration' | 'home' | 'exercise' | 'results';

export default function App() {
  const [screen, setScreen] = useState<Screen>('setup');
  const [calibration, setCalibration] = useState<AccuracyResult | null>(null);
  const [showDot, setShowDot] = useState(false);
  const [choice, setChoice] = useState<ExerciseChoice>({ id: 'pursuit', duration: 60, pattern: 'all' });
  const [result, setResult] = useState<ExerciseResult | null>(null);
  const [run, setRun] = useState(0); // مفتاح لإعادة إنشاء التمرين عند "مرة أخرى"

  const start = () => {
    setRun((r) => r + 1);
    setScreen('exercise');
  };
  const def = exerciseById(choice.id);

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
          choice={choice}
          setChoice={setChoice}
          onStart={start}
        />
      )}
      {screen === 'exercise' && (
        <Exercise
          key={run}
          id={def.id}
          title={def.title}
          showGazeDot={showDot}
          segmentLabel={def.segmentLabel}
          create={(w, h) => def.create(choice, w, h)}
          onFinish={(r) => {
            setResult(r);
            setScreen('results');
          }}
          onExit={() => setScreen('home')}
        />
      )}
      {screen === 'results' && result && (
        <Results result={result} onAgain={start} onHome={() => setScreen('home')} />
      )}
    </GazeProviderRoot>
  );
}
