import { useState } from 'react';
import type { GlobeConfig } from '../../shared/schema';
import type { UseShakeReturn } from '../sensors/useShake';

interface RecipientViewProps {
  config: GlobeConfig;
  isPreviewMode: boolean;
  paused: boolean;
  reduceMotion: boolean;
  isExporting: boolean;
  shakeSensor: UseShakeReturn;
  onShakeGlobe: () => void;
  onTogglePause: () => void;
  onToggleReduceMotion: () => void;
  onSavePicture: () => Promise<Blob | null>;
  onMakeYourOwn: () => void;
  onBackToEditor?: () => void;
}

export function RecipientView({
  config,
  isPreviewMode,
  paused,
  reduceMotion,
  isExporting,
  shakeSensor,
  onShakeGlobe,
  onTogglePause,
  onToggleReduceMotion,
  onSavePicture,
  onMakeYourOwn,
  onBackToEditor,
}: RecipientViewProps) {
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const showSensorButton =
    shakeSensor.supported &&
    shakeSensor.needsPermissionPrompt &&
    !reduceMotion &&
    shakeSensor.permissionState !== 'denied';

  const handleSaveClick = async () => {
    setExportStatus(null);
    const blob = await onSavePicture();
    if (!blob) {
      setExportStatus('Could not capture PNG right now — please tap Save Picture to retry.');
    }
  };

  return (
    <section className="recipient-overlay" aria-label="Snow Globe Greeting">
      <div className="greeting-card">
        {config.to && (
          <p className="greeting-alias" dir="auto">
            To {config.to}
          </p>
        )}

        <h1 className="greeting-headline" dir="auto">
          {config.greeting || 'Warm Winter Wishes'}
        </h1>

        {config.from && (
          <p className="greeting-from" dir="auto">
            From {config.from}
          </p>
        )}

        <div className="recipient-actions">
          <button
            type="button"
            className="btn-primary"
            onClick={onShakeGlobe}
          >
            {paused ? 'Replay Snowfall' : 'Make It Snow'}
          </button>

          <button
            type="button"
            className="btn-secondary"
            disabled={isExporting}
            onClick={() => void handleSaveClick()}
          >
            {isExporting ? 'Saving…' : 'Save Picture'}
          </button>

          {isPreviewMode && onBackToEditor ? (
            <button
              type="button"
              className="btn-chip btn-chip--accent"
              onClick={onBackToEditor}
            >
              Back to Editor
            </button>
          ) : (
            <button
              type="button"
              className="btn-chip btn-chip--accent"
              onClick={onMakeYourOwn}
            >
              Make Your Own
            </button>
          )}
        </div>

        {(showSensorButton || paused || reduceMotion) && (
          <div className="recipient-subcontrols">
            {paused && (
              <button
                type="button"
                className="btn-chip"
                onClick={onTogglePause}
                aria-pressed={paused}
              >
                Resume
              </button>
            )}

            {reduceMotion && (
              <button
                type="button"
                className="btn-chip"
                aria-pressed={reduceMotion}
                onClick={onToggleReduceMotion}
              >
                ✓ Reduce Motion On
              </button>
            )}

            {showSensorButton && (
              <button
                type="button"
                className="btn-chip"
                aria-pressed={shakeSensor.enabled}
                onClick={() => {
                  if (shakeSensor.enabled) {
                    shakeSensor.disableShake();
                  } else {
                    void shakeSensor.enableShake();
                  }
                }}
              >
                {shakeSensor.enabled ? '✓ Shake Sensor On' : 'Enable Shake'}
              </button>
            )}
          </div>
        )}

        {showSensorButton && shakeSensor.permissionState === 'idle' && !shakeSensor.enabled && (
          <p className="sensor-note">
            Motion is processed locally on your device — never stored or sent.
          </p>
        )}

        {(shakeSensor.permissionState === 'denied' ||
          shakeSensor.permissionState === 'error') && (
          <p className="sensor-note" role="status">
            Motion permission unavailable — tap the globe or use Make It Snow anytime.
          </p>
        )}

        {exportStatus && (
          <p className="sensor-note" role="status">
            {exportStatus}
          </p>
        )}
      </div>
    </section>
  );
}
