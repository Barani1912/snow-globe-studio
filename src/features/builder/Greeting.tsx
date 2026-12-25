import { useMemo } from 'react';
import {
  GREETING_PRESETS,
  MAX_ALIAS_BYTES,
  MAX_ALIAS_GRAPHEMES,
  MAX_BASE_TEXT_BYTES,
  MAX_BASE_TEXT_GRAPHEMES,
  MAX_GREETING_BYTES,
  MAX_GREETING_GRAPHEMES,
  countGraphemes,
  sanitizeUserText,
  utf8ByteLength,
} from '../../shared/schema';
import { wrapUnicodeText } from '../share/textLayout';

interface GreetingProps {
  greeting: string;
  baseText: string;
  to: string;
  from: string;
  onChangeGreeting: (value: string) => void;
  onChangeBaseText: (value: string) => void;
  onChangeTo: (value: string) => void;
  onChangeFrom: (value: string) => void;
}

const SEASONAL_EXAMPLES = [
  ...GREETING_PRESETS,
  'இனிய கிறிஸ்துமஸ் நல்வாழ்த்துக்கள்',
] as const;

let measureCtx: CanvasRenderingContext2D | null = null;
function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (measureCtx) return measureCtx;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  measureCtx = c.getContext('2d');
  return measureCtx;
}

export function Greeting({
  greeting,
  baseText,
  to,
  from,
  onChangeGreeting,
  onChangeBaseText,
  onChangeTo,
  onChangeFrom,
}: GreetingProps) {
  const gCount = countGraphemes(greeting);
  const gBytes = utf8ByteLength(greeting);
  const baseCount = countGraphemes(baseText);
  const toCount = countGraphemes(to);
  const fromCount = countGraphemes(from);

  const cardFit = useMemo(() => {
    const trimmed = greeting.trim();
    if (!trimmed) return null;
    const ctx = getMeasureCtx();
    if (!ctx) return null;
    ctx.font =
      '700 50px "Mountains of Christmas", "Cormorant Garamond", "Noto Sans Tamil", "Noto Sans Arabic", serif';
    return wrapUnicodeText(ctx, trimmed, 1080 - 190, 3);
  }, [greeting]);

  const handleGreetingInput = (raw: string) => {
    const clean = sanitizeUserText(
      raw,
      MAX_GREETING_GRAPHEMES,
      MAX_GREETING_BYTES,
      true,
    );
    // Preserve trailing space/newline while actively typing if within limits
    if (!clean.truncated && countGraphemes(raw) <= MAX_GREETING_GRAPHEMES && utf8ByteLength(raw) <= MAX_GREETING_BYTES) {
      onChangeGreeting(raw.normalize('NFC'));
    } else {
      onChangeGreeting(clean.text);
    }
  };

  const handleBaseTextInput = (raw: string) => {
    const clean = sanitizeUserText(
      raw,
      MAX_BASE_TEXT_GRAPHEMES,
      MAX_BASE_TEXT_BYTES,
      false,
    );
    if (!clean.truncated && countGraphemes(raw) <= MAX_BASE_TEXT_GRAPHEMES && utf8ByteLength(raw) <= MAX_BASE_TEXT_BYTES) {
      onChangeBaseText(raw.normalize('NFC'));
    } else {
      onChangeBaseText(clean.text);
    }
  };

  const handleAliasInput = (
    raw: string,
    setter: (v: string) => void,
  ) => {
    const clean = sanitizeUserText(
      raw,
      MAX_ALIAS_GRAPHEMES,
      MAX_ALIAS_BYTES,
      false,
    );
    if (!clean.truncated && countGraphemes(raw) <= MAX_ALIAS_GRAPHEMES && utf8ByteLength(raw) <= MAX_ALIAS_BYTES) {
      setter(raw.normalize('NFC'));
    } else {
      setter(clean.text);
    }
  };

  return (
    <div className="panel-stack">
      <section aria-labelledby="presets-heading" className="panel-section">
        <h2 id="presets-heading" className="section-title">
          Seasonal Presets
        </h2>
        <div className="chip-row">
          {SEASONAL_EXAMPLES.map((preset) => {
            const selected = greeting.trim() === preset;
            return (
              <button
                key={preset}
                type="button"
                className={`chip-btn ${selected ? 'is-selected' : ''}`}
                aria-pressed={selected}
                dir="auto"
                onClick={() => onChangeGreeting(preset)}
              >
                {selected && <span aria-hidden="true">✓ </span>}
                {preset}
              </button>
            );
          })}
        </div>
      </section>

      <section aria-label="Custom greeting editor" className="panel-section">
        <div className="section-header-row">
          <label htmlFor="greeting-input" className="section-title">
            Your Greeting
          </label>
          <span className="meter-text" aria-live="polite">
            {gCount}/{MAX_GREETING_GRAPHEMES} chars · {gBytes}/{MAX_GREETING_BYTES} B
          </span>
        </div>

        <textarea
          id="greeting-input"
          className="text-input text-input--area"
          rows={3}
          dir="auto"
          value={greeting}
          placeholder="Write a warm winter note in any language…"
          onChange={(e) => handleGreetingInput(e.target.value)}
        />
        <p className="helper-copy">
          {cardFit?.truncated
            ? 'Note: Greeting is longer than 3 lines on the keepsake PNG card and will show an ellipsis (full text remains visible on the web card).'
            : cardFit
              ? `Tap or click the globe to form this message in falling snow · Fits keepsake card (${cardFit.lines.length}/3 ${cardFit.lines.length === 1 ? 'line' : 'lines'}).`
              : 'Tap or click the globe to form this message in falling snow. Supports English, Tamil, Arabic RTL & emoji.'}
        </p>
      </section>

      <section aria-labelledby="base-text-heading" className="panel-section">
        <div className="section-header-row">
          <label htmlFor="base-text-input" id="base-text-heading" className="section-title">
            Base Text (Printed on Pedestal)
          </label>
          <span className="meter-text">
            {baseCount}/{MAX_BASE_TEXT_GRAPHEMES}
          </span>
        </div>
        <input
          id="base-text-input"
          type="text"
          className="text-input"
          dir="auto"
          value={baseText}
          placeholder="e.g. Happy Holidays (leave blank to use greeting)"
          onChange={(e) => handleBaseTextInput(e.target.value)}
        />
      </section>

      <section aria-labelledby="aliases-heading" className="panel-section">
        <h2 id="aliases-heading" className="section-title">
          Names (Optional)
        </h2>
        <div className="field-pair">
          <div className="field-group">
            <div className="section-header-row">
              <label htmlFor="to-input" className="field-label">
                To
              </label>
              <span className="meter-text">
                {toCount}/{MAX_ALIAS_GRAPHEMES}
              </span>
            </div>
            <input
              id="to-input"
              type="text"
              className="text-input"
              dir="auto"
              value={to}
              placeholder="First name or nickname"
              onChange={(e) => handleAliasInput(e.target.value, onChangeTo)}
            />
          </div>

          <div className="field-group">
            <div className="section-header-row">
              <label htmlFor="from-input" className="field-label">
                From
              </label>
              <span className="meter-text">
                {fromCount}/{MAX_ALIAS_GRAPHEMES}
              </span>
            </div>
            <input
              id="from-input"
              type="text"
              className="text-input"
              dir="auto"
              value={from}
              placeholder="Your name"
              onChange={(e) => handleAliasInput(e.target.value, onChangeFrom)}
            />
          </div>
        </div>
        <p className="privacy-note">
          Privacy reminder: anyone who opens your link can read this text. Avoid addresses,
          phone numbers, or private details.
        </p>
      </section>
    </div>
  );
}
