import { useCallback, useRef, useState } from 'react';
import type {
  BaseStyle,
  GlobeConfig,
  OrnamentKind,
  OrnamentSlot,
  PaletteId,
  SceneId,
  SnowDensity,
  SnowStyle,
  SongId,
} from '../../shared/schema';
import type { PhotoCropState } from '../photo/crop';
import type { DecodedPhoto } from '../photo/decode';
import { PhotoPicker } from '../photo/PhotoPicker';
import type { UseShakeReturn } from '../sensors/useShake';
import { Greeting } from './Greeting';
import { Ornaments } from './Ornaments';
import { ScenePicker } from './ScenePicker';
import { SendPanel } from './SendPanel';

export type BuilderTab = 'scene' | 'colors' | 'decorate' | 'message' | 'photo' | 'send';
export type SheetSnap = 'closed' | 'half' | 'full';

interface BuilderProps {
  isOpen: boolean;
  sheetSnap: SheetSnap;
  dragHeightVh: number | null;
  activeTab: BuilderTab;
  config: GlobeConfig;
  isEdited: boolean;
  photo: DecodedPhoto | null;
  crop: PhotoCropState;
  isExporting: boolean;
  paused: boolean;
  reduceMotion: boolean;
  selectedSong: SongId;
  shakeSensor: UseShakeReturn;
  onChangeTab: (tab: BuilderTab) => void;
  onChangeSheetSnap: (snap: SheetSnap) => void;
  onChangeDragHeightVh: (vh: number | null) => void;
  onClose: () => void;
  onSelectScene: (scene: SceneId) => void;
  onSelectBase: (base: BaseStyle) => void;
  onSelectPalette: (palette: PaletteId) => void;
  onSelectSnow: (snow: SnowDensity) => void;
  onSelectSnowStyle: (style: SnowStyle) => void;
  onSelectSong: (song: SongId) => void;
  onSetOrnament: (slot: OrnamentSlot, kind: OrnamentKind | null) => void;
  onClearOrnaments: () => void;
  onChangeGreeting: (value: string) => void;
  onChangeBaseText: (value: string) => void;
  onChangeTo: (value: string) => void;
  onChangeFrom: (value: string) => void;
  onSelectPhoto: (photo: DecodedPhoto) => void;
  onChangeCrop: (crop: PhotoCropState) => void;
  onRemovePhoto: () => void;
  onRandomize: () => void;
  onReset: () => void;
  onSavePicture: () => Promise<Blob | null>;
  onMakeItSnow: () => void;
  onTogglePause: () => void;
  onToggleReduceMotion: () => void;
}

const TABS: { id: BuilderTab; label: string }[] = [
  { id: 'scene', label: 'Scene' },
  { id: 'colors', label: 'Colors' },
  { id: 'decorate', label: 'Decorate' },
  { id: 'message', label: 'Message' },
  { id: 'photo', label: 'Photo' },
  { id: 'send', label: 'Send' },
];

export function Builder({
  isOpen,
  sheetSnap,
  dragHeightVh,
  activeTab,
  config,
  isEdited,
  photo,
  crop,
  isExporting,
  paused,
  reduceMotion,
  selectedSong,
  shakeSensor,
  onChangeTab,
  onChangeSheetSnap,
  onChangeDragHeightVh,
  onClose,
  onSelectScene,
  onSelectBase,
  onSelectPalette,
  onSelectSnow,
  onSelectSnowStyle,
  onSelectSong,
  onSetOrnament,
  onClearOrnaments,
  onChangeGreeting,
  onChangeBaseText,
  onChangeTo,
  onChangeFrom,
  onSelectPhoto,
  onChangeCrop,
  onRemovePhoto,
  onRandomize,
  onReset,
  onSavePicture,
  onMakeItSnow,
  onTogglePause,
  onToggleReduceMotion,
}: BuilderProps) {
  const dragStateRef = useRef<{
    active: boolean;
    startY: number;
    startVh: number;
    latestVh: number;
  }>({
    active: false,
    startY: 0,
    startVh: 50,
    latestVh: 50,
  });

  const [isDragging, setIsDragging] = useState(false);

  const handleDragStart = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (window.innerWidth >= 960) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const baseVh = sheetSnap === 'full' ? 94 : 50;
      dragStateRef.current = {
        active: true,
        startY: e.clientY,
        startVh: baseVh,
        latestVh: baseVh,
      };
      setIsDragging(true);
      onChangeDragHeightVh(baseVh);
    },
    [sheetSnap, onChangeDragHeightVh],
  );

  const handleDragMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const st = dragStateRef.current;
      if (!st.active) return;
      const vhDelta = ((st.startY - e.clientY) / Math.max(320, window.innerHeight)) * 100;
      const nextVh = Math.max(18, Math.min(96, st.startVh + vhDelta));
      st.latestVh = nextVh;
      onChangeDragHeightVh(nextVh);
    },
    [onChangeDragHeightVh],
  );

  const handleDragEnd = useCallback(() => {
    const st = dragStateRef.current;
    if (!st.active) return;
    st.active = false;
    setIsDragging(false);
    onChangeDragHeightVh(null);

    if (st.latestVh < 32) {
      onClose();
    } else if (st.latestVh >= 68) {
      onChangeSheetSnap('full');
    } else {
      onChangeSheetSnap('half');
    }
  }, [onChangeDragHeightVh, onChangeSheetSnap, onClose]);

  const effectiveVh =
    dragHeightVh !== null
      ? dragHeightVh
      : sheetSnap === 'full'
        ? 94
        : sheetSnap === 'half'
          ? 50
          : 0;

  const isFullSheet = sheetSnap === 'full' || (dragHeightVh !== null && dragHeightVh >= 82);

  return (
    <aside
      className={`builder-panel ${isOpen ? 'is-open' : ''} ${isFullSheet ? 'is-full' : ''} ${isDragging ? 'is-dragging' : ''}`}
      style={
        dragHeightVh !== null
          ? ({ height: `${dragHeightVh}dvh`, transform: 'translate3d(0, 0, 0)' } as React.CSSProperties)
          : undefined
      }
      aria-label="Snow Globe Settings"
      aria-hidden={!isOpen}
    >
      {/* Mobile Bottom Sheet Drag Handle */}
      <div
        className="sheet-handle-zone"
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
        role="slider"
        aria-label="Drag to resize customization panel"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(effectiveVh)}
        tabIndex={isOpen ? 0 : -1}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            onChangeSheetSnap('full');
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (sheetSnap === 'full') onChangeSheetSnap('half');
            else onClose();
          }
        }}
      >
        <span className="sheet-handle-pill" aria-hidden="true" />
      </div>

      <div className="builder-header">
        <div className="builder-title-row">
          <h1 className="builder-title">Customize Globe</h1>

          <div className="builder-header-actions">
            {isFullSheet ? (
              <button
                type="button"
                className="icon-pill-btn"
                onClick={() => onChangeSheetSnap('half')}
                aria-label="Back to globe split view"
                title="Back to globe split view"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path
                    d="M15 18l-6-6 6-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>Back</span>
              </button>
            ) : (
              <button
                type="button"
                className="icon-pill-btn mobile-only-btn"
                onClick={() => onChangeSheetSnap('full')}
                aria-label="Expand customization fullscreen"
                title="Expand fullscreen"
              >
                <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                  <path
                    d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>Full</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Animated Studio Action Chips */}
        <div className="studio-quick-bar">
          <button
            type="button"
            className="btn-chip btn-chip--accent"
            onClick={onMakeItSnow}
          >
            Make It Snow
          </button>

          <button
            type="button"
            className="btn-chip"
            aria-pressed={paused}
            onClick={onTogglePause}
          >
            {paused ? 'Resume' : 'Pause'}
          </button>

          <button
            type="button"
            className="btn-chip"
            aria-pressed={reduceMotion}
            onClick={onToggleReduceMotion}
          >
            {reduceMotion ? 'Low Motion On' : 'Low Motion'}
          </button>

          {shakeSensor.supported &&
            shakeSensor.needsPermissionPrompt &&
            !reduceMotion &&
            shakeSensor.permissionState !== 'denied' &&
            !shakeSensor.enabled && (
              <button
                type="button"
                className="btn-chip"
                onClick={() => void shakeSensor.enableShake()}
              >
                Enable Shake
              </button>
            )}
        </div>

        <div className="builder-tabs" role="tablist" aria-label="Customization steps">
          {TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`tabpanel-${tab.id}`}
                tabIndex={isOpen ? 0 : -1}
                className={`tab-btn ${selected ? 'is-selected' : ''}`}
                onClick={() => onChangeTab(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="builder-body"
        role="tabpanel"
        id={`tabpanel-${activeTab}`}
        aria-labelledby={`tab-${activeTab}`}
      >
        {(activeTab === 'scene' || activeTab === 'colors') && (
          <ScenePicker
            config={config}
            isEdited={isEdited}
            focusColorsFirst={activeTab === 'colors'}
            selectedSong={selectedSong}
            onSelectScene={onSelectScene}
            onSelectBase={onSelectBase}
            onSelectPalette={onSelectPalette}
            onSelectSnow={onSelectSnow}
            onSelectSnowStyle={onSelectSnowStyle}
            onSelectSong={onSelectSong}
            onRandomize={onRandomize}
            onReset={onReset}
          />
        )}

        {activeTab === 'decorate' && (
          <Ornaments
            ornaments={config.ornaments}
            onSetSlot={onSetOrnament}
            onClearAll={onClearOrnaments}
          />
        )}

        {activeTab === 'message' && (
          <Greeting
            greeting={config.greeting}
            baseText={config.baseText ?? ''}
            to={config.to ?? ''}
            from={config.from ?? ''}
            onChangeGreeting={onChangeGreeting}
            onChangeBaseText={onChangeBaseText}
            onChangeTo={onChangeTo}
            onChangeFrom={onChangeFrom}
          />
        )}

        {activeTab === 'photo' && (
          <PhotoPicker
            photo={photo}
            crop={crop}
            onSelectPhoto={onSelectPhoto}
            onChangeCrop={onChangeCrop}
            onRemovePhoto={onRemovePhoto}
          />
        )}

        {activeTab === 'send' && (
          <SendPanel
            config={config}
            hasLocalPhoto={Boolean(photo)}
            isExporting={isExporting}
            onSavePicture={onSavePicture}
          />
        )}
      </div>
    </aside>
  );
}
