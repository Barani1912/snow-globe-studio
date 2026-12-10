import { useRef, useState } from 'react';
import type { PhotoCropState } from './crop';
import { decodeLocalPhotoFile, type DecodedPhoto } from './decode';

interface PhotoPickerProps {
  photo: DecodedPhoto | null;
  crop: PhotoCropState;
  onSelectPhoto: (photo: DecodedPhoto) => void;
  onChangeCrop: (crop: PhotoCropState) => void;
  onRemovePhoto: () => void;
}

export function PhotoPicker({
  photo,
  crop,
  onSelectPhoto,
  onChangeCrop,
  onRemovePhoto,
}: PhotoPickerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    setError(null);
    try {
      const decoded = await decodeLocalPhotoFile(file);
      onSelectPhoto(decoded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load photo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel-stack">
      <section aria-labelledby="photo-heading" className="panel-section">
        <h2 id="photo-heading" className="section-title">
          Local Photo — Save an image, not a share link
        </h2>
        <p className="helper-copy">
          Add a framed keepsake photo inside your 3D globe for PNG picture export. Your photo
          never leaves your browser and is not included in share links.
        </p>
        <p className="privacy-note">
          Privacy note: private photos will still be visible in any PNG picture you save or share.
        </p>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label="Choose local JPEG, PNG, or WebP photo"
          onChange={handleFileChange}
        />

        <div className="utility-row">
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            {busy ? 'Preparing photo…' : photo ? 'Replace Photo' : 'Choose Photo'}
          </button>
          {photo && (
            <button
              type="button"
              className="btn-ghost is-danger"
              onClick={() => {
                setError(null);
                onRemovePhoto();
              }}
            >
              Remove
            </button>
          )}
        </div>

        {error && (
          <div className="notice-banner notice-banner--warn" role="alert">
            {error}
          </div>
        )}
      </section>

      {photo && (
        <section aria-labelledby="crop-heading" className="panel-section">
          <h2 id="crop-heading" className="section-title">
            Frame Adjustment ({photo.width}×{photo.height})
          </h2>

          <div className="slider-group">
            <label htmlFor="photo-zoom" className="field-label">
              Zoom ({crop.zoom.toFixed(2)}×)
            </label>
            <input
              id="photo-zoom"
              type="range"
              min={1}
              max={2.5}
              step={0.05}
              value={crop.zoom}
              onChange={(e) =>
                onChangeCrop({ ...crop, zoom: Number(e.target.value) })
              }
            />
          </div>

          <div className="slider-group">
            <label htmlFor="photo-panx" className="field-label">
              Horizontal Crop
            </label>
            <input
              id="photo-panx"
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={crop.panX}
              onChange={(e) =>
                onChangeCrop({ ...crop, panX: Number(e.target.value) })
              }
            />
          </div>

          <div className="slider-group">
            <label htmlFor="photo-pany" className="field-label">
              Vertical Crop
            </label>
            <input
              id="photo-pany"
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={crop.panY}
              onChange={(e) =>
                onChangeCrop({ ...crop, panY: Number(e.target.value) })
              }
            />
          </div>
        </section>
      )}
    </div>
  );
}
