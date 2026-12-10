import { useState } from 'react';
import {
  BASE_META,
  PALETTES,
  SCENE_META,
  SNOW_META,
} from '../../shared/palettes';
import {
  BASE_STYLES,
  PALETTE_IDS,
  SCENE_IDS,
  SNOW_DENSITIES,
  type BaseStyle,
  type GlobeConfig,
  type PaletteId,
  type SceneId,
  type SnowDensity,
} from '../../shared/schema';

interface ScenePickerProps {
  config: GlobeConfig;
  isEdited: boolean;
  focusColorsFirst?: boolean;
  onSelectScene: (scene: SceneId) => void;
  onSelectBase: (base: BaseStyle) => void;
  onSelectPalette: (palette: PaletteId) => void;
  onSelectSnow: (snow: SnowDensity) => void;
  onRandomize: () => void;
  onReset: () => void;
}

function LightingMoodSection({
  selectedPalette,
  onSelectPalette,
}: {
  selectedPalette: PaletteId;
  onSelectPalette: (palette: PaletteId) => void;
}) {
  return (
    <section aria-labelledby="palette-heading" className="panel-section">
      <h2 id="palette-heading" className="section-title">
        Lighting Mood &amp; Colors
      </h2>
      <div className="option-list">
        {PALETTE_IDS.map((id) => {
          const spec = PALETTES[id];
          const selected = selectedPalette === id;
          return (
            <button
              key={id}
              type="button"
              className={`palette-row ${selected ? 'is-selected' : ''}`}
              aria-pressed={selected}
              onClick={() => onSelectPalette(id)}
            >
              <span className="swatch-trio" aria-hidden="true">
                {spec.swatchColors.map((hex, i) => (
                  <span
                    key={i}
                    className="swatch-dot"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </span>
              <span className="palette-copy">
                <span className="choice-title">{spec.label}</span>
                <span className="choice-sub">{spec.description}</span>
              </span>
              <span className="choice-badge" aria-hidden="true">
                {selected ? 'Selected' : ''}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function PedestalBaseSection({
  selectedBase,
  onSelectBase,
}: {
  selectedBase: BaseStyle;
  onSelectBase: (base: BaseStyle) => void;
}) {
  return (
    <section aria-labelledby="base-heading" className="panel-section">
      <h2 id="base-heading" className="section-title">
        Pedestal Base
      </h2>
      <div className="option-grid option-grid--3">
        {BASE_STYLES.map((id) => {
          const meta = BASE_META[id];
          const selected = selectedBase === id;
          return (
            <button
              key={id}
              type="button"
              className={`choice-card choice-card--compact ${selected ? 'is-selected' : ''}`}
              aria-pressed={selected}
              onClick={() => onSelectBase(id)}
            >
              <span
                className="base-chip"
                style={{ backgroundColor: meta.swatch }}
                aria-hidden="true"
              />
              <span className="choice-title">{meta.label}</span>
              {selected && <span className="sr-only">(Selected)</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function ScenePicker({
  config,
  isEdited,
  focusColorsFirst = false,
  onSelectScene,
  onSelectBase,
  onSelectPalette,
  onSelectSnow,
  onRandomize,
  onReset,
}: ScenePickerProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const handleResetClick = () => {
    if (!isEdited) {
      onReset();
      return;
    }
    if (confirmReset) {
      setConfirmReset(false);
      onReset();
    } else {
      setConfirmReset(true);
    }
  };

  if (focusColorsFirst) {
    return (
      <div className="panel-stack">
        <LightingMoodSection
          selectedPalette={config.palette}
          onSelectPalette={onSelectPalette}
        />
        <PedestalBaseSection
          selectedBase={config.base}
          onSelectBase={onSelectBase}
        />
      </div>
    );
  }

  return (
    <div className="panel-stack">
      <section aria-labelledby="scene-heading" className="panel-section">
        <h2 id="scene-heading" className="section-title">
          Miniature Scene
        </h2>
        <div className="option-grid option-grid--2">
          {SCENE_IDS.map((id) => {
            const meta = SCENE_META[id];
            const selected = config.scene === id;
            return (
              <button
                key={id}
                type="button"
                className={`choice-card ${selected ? 'is-selected' : ''}`}
                aria-pressed={selected}
                onClick={() => onSelectScene(id)}
              >
                <span className="choice-header">
                  <span className="choice-title">{meta.label}</span>
                  {selected && (
                    <span className="choice-check" aria-hidden="true">
                      ✓
                    </span>
                  )}
                </span>
                <span className="choice-sub">{meta.subtitle}</span>
              </button>
            );
          })}
        </div>
      </section>

      <LightingMoodSection
        selectedPalette={config.palette}
        onSelectPalette={onSelectPalette}
      />

      <PedestalBaseSection
        selectedBase={config.base}
        onSelectBase={onSelectBase}
      />

      <section aria-labelledby="snow-heading" className="panel-section">
        <h2 id="snow-heading" className="section-title">
          Snow Density
        </h2>
        <div className="segmented-row" role="group" aria-label="Snowfall density">
          {SNOW_DENSITIES.map((id) => {
            const meta = SNOW_META[id];
            const selected = config.snow === id;
            return (
              <button
                key={id}
                type="button"
                className={`segment-btn ${selected ? 'is-selected' : ''}`}
                aria-pressed={selected}
                onClick={() => onSelectSnow(id)}
              >
                {selected && <span aria-hidden="true">✓ </span>}
                {meta.label}
              </button>
            );
          })}
        </div>
      </section>

      <div className="utility-row">
        <button type="button" className="btn-secondary" onClick={onRandomize}>
          Randomize Globe
        </button>
        <button
          type="button"
          className={`btn-ghost ${confirmReset ? 'is-danger' : ''}`}
          onClick={handleResetClick}
          onBlur={() => setConfirmReset(false)}
        >
          {confirmReset ? 'Confirm Reset?' : 'Reset'}
        </button>
      </div>
    </div>
  );
}
