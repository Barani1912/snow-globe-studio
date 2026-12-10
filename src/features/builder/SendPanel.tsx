import { useMemo, useState } from 'react';
import {
  hasCustomText,
  type GlobeConfig,
} from '../../shared/schema';
import {
  MAX_TOTAL_URL_BYTES,
  encodeGlobeConfig,
} from '../share/codec';
import {
  canShareFiles,
  copyLinkToClipboard,
  shareGlobeLink,
  shareImageFile,
} from '../share/share';
import { trackEvent } from '../../shared/analytics';

interface SendPanelProps {
  config: GlobeConfig;
  hasLocalPhoto: boolean;
  isExporting: boolean;
  onSavePicture: () => Promise<Blob | null>;
}

export function SendPanel({
  config,
  hasLocalPhoto,
  isExporting,
  onSavePicture,
}: SendPanelProps) {
  const needsConsent = useMemo(() => hasCustomText(config), [config]);
  const [consentChecked, setConsentChecked] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);

  const origin =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://snowglobe.local';

  const encoded = useMemo(() => encodeGlobeConfig(config, origin), [config, origin]);
  const canGenerateLink = encoded.ok && (!needsConsent || consentChecked);
  const canWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const fileShareSupported = useMemo(() => canShareFiles(), []);

  const handleCopy = async () => {
    if (!canGenerateLink) return;
    setShareNote(null);
    const outcome = await copyLinkToClipboard(encoded.url);
    if (outcome === 'copied') {
      setCopyStatus('copied');
      trackEvent('experience_completed');
    } else {
      setCopyStatus('manual');
    }
  };

  const handleShare = async () => {
    if (!canGenerateLink) return;
    setShareNote(null);
    trackEvent('share_clicked');
    const outcome = await shareGlobeLink(encoded.url);
    if (outcome === 'shared') {
      trackEvent('experience_completed');
    } else if (outcome === 'failed' || outcome === 'unsupported') {
      setCopyStatus('manual');
      setShareNote('System share is unavailable here — copy the link below instead.');
    }
    // Note: 'cancelled' is intentionally silent per spec
  };

  const handleSavePicture = async () => {
    setExportNote(null);
    const blob = await onSavePicture();
    if (!blob) {
      setExportNote('Could not capture PNG right now. Please try again.');
      return;
    }
    setExportNote('Saved 1080×1350 PNG keepsake.');
  };

  const handleSharePicture = async () => {
    setExportNote(null);
    const blob = await onSavePicture();
    if (!blob) return;
    const outcome = await shareImageFile(blob);
    if (outcome === 'shared') {
      trackEvent('export_success');
    }
  };

  return (
    <div className="panel-stack">
      <section aria-labelledby="send-preview-heading" className="panel-section">
        <div className="section-header-row">
          <h2 id="send-preview-heading" className="section-title">
            Included in Share Link
          </h2>
          <span className={`meter-text ${!encoded.ok ? 'is-error' : ''}`}>
            {encoded.urlBytes}/{MAX_TOTAL_URL_BYTES} B
          </span>
        </div>

        <div className="preview-summary-card">
          {config.to && (
            <p className="summary-line" dir="auto">
              <strong>To:</strong> {config.to}
            </p>
          )}
          <p className="summary-line" dir="auto">
            <strong>Message:</strong> {config.greeting || '(No greeting text)'}
          </p>
          {config.from && (
            <p className="summary-line" dir="auto">
              <strong>From:</strong> {config.from}
            </p>
          )}
        </div>

        {hasLocalPhoto && (
          <div className="notice-banner notice-banner--warn" role="status">
            Your photo is only in the saved image; the link contains the decorative globe.
          </div>
        )}

        {!encoded.ok && encoded.error && (
          <div className="notice-banner notice-banner--warn" role="alert">
            {encoded.error}
          </div>
        )}

        {needsConsent && (
          <label className="consent-row">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
            />
            <span>
              I understand anyone with this link can read my greeting and names.
            </span>
          </label>
        )}

        <div className="action-stack">
          <button
            type="button"
            className="btn-primary"
            disabled={!canGenerateLink}
            onClick={handleCopy}
          >
            {copyStatus === 'copied' ? 'Link Copied to Clipboard' : 'Copy Link'}
          </button>

          {canWebShare && (
            <button
              type="button"
              className="btn-secondary"
              disabled={!canGenerateLink}
              onClick={handleShare}
            >
              Share Globe Link
            </button>
          )}
        </div>

        {shareNote && <p className="helper-copy">{shareNote}</p>}

        {copyStatus === 'manual' && encoded.ok && (
          <div className="manual-copy-box">
            <label htmlFor="manual-share-url" className="field-label">
              Copy manually:
            </label>
            <input
              id="manual-share-url"
              type="text"
              readOnly
              className="text-input"
              value={encoded.url}
              onFocus={(e) => e.currentTarget.select()}
            />
          </div>
        )}
      </section>

      <section aria-labelledby="keepsake-heading" className="panel-section">
        <h2 id="keepsake-heading" className="section-title">
          Keepsake Picture (1080×1350 PNG)
        </h2>
        <p className="helper-copy">
          Downloads a high-resolution studio portrait card with your greeting
          {hasLocalPhoto ? ' and local framed photo.' : '.'}
        </p>

        <div className="utility-row">
          <button
            type="button"
            className="btn-secondary"
            disabled={isExporting}
            onClick={handleSavePicture}
          >
            {isExporting ? 'Rendering PNG…' : 'Save Picture'}
          </button>

          {fileShareSupported && (
            <button
              type="button"
              className="btn-ghost"
              disabled={isExporting}
              onClick={handleSharePicture}
            >
              Share Image
            </button>
          )}
        </div>

        {exportNote && (
          <p className="helper-copy" role="status">
            {exportNote}
          </p>
        )}
      </section>

      <p className="helper-copy">
        Music: &ldquo;Jingle Bells Calm&rdquo; by Kevin MacLeod (incompetech.com), CC BY 4.0.
      </p>
    </div>
  );
}
