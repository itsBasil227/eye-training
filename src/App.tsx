import { useState } from 'react';
import { GazeProviderRoot } from './gaze/GazeContext';
import type { AccuracyResult } from './gaze/calibration';
import { Setup } from './screens/Setup';
import { Calibration } from './screens/Calibration';
import { Home } from './screens/Home';

type Screen = 'setup' | 'calibration' | 'home';

export default function App() {
  const [screen, setScreen] = useState<Screen>('setup');
  const [calibration, setCalibration] = useState<AccuracyResult | null>(null);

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
        />
      )}
    </GazeProviderRoot>
  );
}
