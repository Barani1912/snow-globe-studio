import { useState } from 'react';
import { ORNAMENT_META } from '../../shared/palettes';
import {
  ORNAMENT_KINDS,
  ORNAMENT_SLOTS,
  type OrnamentKind,
  type OrnamentPlacement,
  type OrnamentSlot,
} from '../../shared/schema';

const SLOT_LABELS: Record<OrnamentSlot, string> = {
  0: 'Front Left',
  1: 'Center Left',
  2: 'Center Right',
  3: 'Front Right',
  4: 'Back Left',
  5: 'Back Right',
};

interface OrnamentsProps {
  ornaments: OrnamentPlacement[];
  onSetSlot: (slot: OrnamentSlot, kind: OrnamentKind | null) => void;
  onClearAll: () => void;
}

export function Ornaments({ ornaments, onSetSlot, onClearAll }: OrnamentsProps) {
  const [activeSlot, setActiveSlot] = useState<OrnamentSlot>(0);

  const bySlot = new Map<OrnamentSlot, OrnamentKind>(
    ornaments.map((o) => [o.slot, o.kind]),
  );
  const activeKind = bySlot.get(activeSlot) ?? null;

  return (
    <div className="panel-stack">
      <section aria-labelledby="slots-heading" className="panel-section">
        <div className="section-header-row">
          <h2 id="slots-heading" className="section-title">
            Ornament Spots ({ornaments.length}/6)
          </h2>
          {ornaments.length > 0 && (
            <button
              type="button"
              className="btn-link"
              onClick={onClearAll}
            >
              Clear all
            </button>
          )}
        </div>
        <p className="helper-copy">
          Pick a spot around the snowbank, then choose an ornament to place inside.
        </p>

        <div className="option-grid option-grid--3">
          {ORNAMENT_SLOTS.map((slot) => {
            const current = bySlot.get(slot);
            const selected = activeSlot === slot;
            return (
              <button
                key={slot}
                type="button"
                className={`slot-btn ${selected ? 'is-selected' : ''} ${
                  current ? 'has-item' : ''
                }`}
                aria-pressed={selected}
                onClick={() => setActiveSlot(slot)}
              >
                <span className="slot-name">{SLOT_LABELS[slot]}</span>
                <span className="slot-val">
                  {current ? ORNAMENT_META[current].shortLabel : 'Empty'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="kind-heading" className="panel-section">
        <h2 id="kind-heading" className="section-title">
          Choose Ornament for {SLOT_LABELS[activeSlot]}
        </h2>
        <div className="option-grid option-grid--2">
          {ORNAMENT_KINDS.map((kind) => {
            const meta = ORNAMENT_META[kind];
            const selected = activeKind === kind;
            return (
              <button
                key={kind}
                type="button"
                className={`choice-card ${selected ? 'is-selected' : ''}`}
                aria-pressed={selected}
                onClick={() => onSetSlot(activeSlot, kind)}
              >
                <span className="choice-header">
                  <span className="choice-title">{meta.label}</span>
                  {selected && (
                    <span className="choice-check" aria-hidden="true">
                      ✓
                    </span>
                  )}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            className={`choice-card ${activeKind === null ? 'is-selected' : ''}`}
            aria-pressed={activeKind === null}
            onClick={() => onSetSlot(activeSlot, null)}
          >
            <span className="choice-header">
              <span className="choice-title">Remove / Empty</span>
              {activeKind === null && (
                <span className="choice-check" aria-hidden="true">
                  ✓
                </span>
              )}
            </span>
          </button>
        </div>
      </section>
    </div>
  );
}
