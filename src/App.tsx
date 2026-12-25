import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { Analytics } from '@vercel/analytics/react';
import type { ShakeSignal } from './features/globe3d/FluidSnowSystem';
import { GlobeStage } from './features/globe3d/GlobeStage';
import type { BuilderTab, SheetSnap } from './features/builder/Builder';
import {
  DEFAULT_PHOTO_CROP,
  renderCroppedPhotoCanvas,
  type PhotoCropState,
} from './features/photo/crop';
import { releaseDecodedPhoto, type DecodedPhoto } from './features/photo/decode';
import { useShake } from './features/sensors/useShake';
import { decodeGlobeConfig } from './features/share/codec';
import { RecipientView } from './features/share/RecipientView';
import { trackEvent } from './shared/analytics';
import { SnowGlobeAudio } from './shared/audio';
import { PALETTES, SCENE_META } from './shared/palettes';
import {
  DEFAULT_GLOBE_CONFIG,
  cloneConfig,
  createDeterministicConfig,
  isConfigEdited,
  stripPersonalFields,
  type BaseStyle,
  type GlobeConfig,
  type OrnamentKind,
  type OrnamentSlot,
  type PaletteId,
  type SceneId,
  type SnowDensity,
  type SnowStyle,
  type SongId,
} from './shared/schema';
import {
  detectRecommendedQualityTier,
  loadUserSettings,
  saveUserSettings,
  type UserSettings,
} from './shared/settings';

const Builder = lazy(() =>
  import('./features/builder/Builder').then((m) => ({ default: m.Builder })),
);

type ConfigAction =
  | { type: 'replace'; config: GlobeConfig }
  | { type: 'scene'; scene: SceneId }
  | { type: 'base'; base: BaseStyle }
  | { type: 'palette'; palette: PaletteId }
  | { type: 'snow'; snow: SnowDensity }
  | { type: 'snowStyle'; snowStyle: SnowStyle }
  | { type: 'setOrnament'; slot: OrnamentSlot; kind: OrnamentKind | null }
  | { type: 'clearOrnaments' }
  | { type: 'greeting'; greeting: string }
  | { type: 'baseText'; baseText: string }
  | { type: 'to'; to: string }
  | { type: 'from'; from: string }
  | { type: 'randomize'; seed: number }
  | { type: 'reset' };

function configReducer(state: GlobeConfig, action: ConfigAction): GlobeConfig {
  switch (action.type) {
    case 'replace':
      return cloneConfig(action.config);
    case 'scene':
      return { ...state, scene: action.scene };
    case 'base':
      return { ...state, base: action.base };
    case 'palette':
      return { ...state, palette: action.palette };
    case 'snow':
      return { ...state, snow: action.snow };
    case 'snowStyle':
      return { ...state, snowStyle: action.snowStyle };
    case 'setOrnament': {
      const next = state.ornaments.filter((o) => o.slot !== action.slot);
      if (action.kind !== null) {
        next.push({ slot: action.slot, kind: action.kind });
        next.sort((a, b) => a.slot - b.slot);
      }
      return { ...state, ornaments: next };
    }
    case 'clearOrnaments':
      return { ...state, ornaments: [] };
    case 'greeting':
      return { ...state, greeting: action.greeting };
    case 'baseText':
      return { ...state, baseText: action.baseText || undefined };
    case 'to':
      return { ...state, to: action.to || undefined };
    case 'from':
      return { ...state, from: action.from || undefined };
    case 'randomize':
      return {
        ...createDeterministicConfig(action.seed),
        greeting: state.greeting,
        ...(state.to ? { to: state.to } : {}),
        ...(state.from ? { from: state.from } : {}),
      };
    case 'reset':
      return cloneConfig(DEFAULT_GLOBE_CONFIG);
    default:
      return state;
  }
}

export function App() {
  const initialDecode = useMemo(
    () => decodeGlobeConfig(typeof window !== 'undefined' ? window.location.hash : ''),
    [],
  );

  const [config, dispatch] = useReducer(configReducer, initialDecode.config);
  const [isRecipientMode, setIsRecipientMode] = useState<boolean>(
    () => initialDecode.hasConfig && initialDecode.ok,
  );
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>('closed');
  const [dragHeightVh, setDragHeightVh] = useState<number | null>(null);
  const [builderTab, setBuilderTab] = useState<BuilderTab>('scene');
  const [linkNotice, setLinkNotice] = useState<string | null>(
    initialDecode.error ?? null,
  );

  const [settings, setSettings] = useState<UserSettings>(() => loadUserSettings());
  const [paused, setPaused] = useState(false);
  const [showTapHint, setShowTapHint] = useState(true);
  const [shakeSignal, setShakeSignal] = useState<ShakeSignal>({
    nonce: 1,
    strength: 0.7,
    dirX: 0.15,
    dirZ: 0,
    morphText: false,
  });
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  // Local P0 Photo state (never stored in URL or localStorage)
  const [localPhoto, setLocalPhoto] = useState<DecodedPhoto | null>(null);
  const localPhotoRef = useRef<DecodedPhoto | null>(null);
  const hadHashRef = useRef<boolean>(initialDecode.hasConfig);
  const [photoCrop, setPhotoCrop] = useState<PhotoCropState>(DEFAULT_PHOTO_CROP);
  const [photoCanvas] = useState<HTMLCanvasElement | null>(() =>
    typeof document !== 'undefined' ? document.createElement('canvas') : null,
  );
  const [photoCropVersion, setPhotoCropVersion] = useState(0);

  const croppedPhotoCanvas = localPhoto ? photoCanvas : null;

  const webglCanvasGetterRef = useRef<(() => HTMLCanvasElement | null) | null>(null);
  const audioRef = useRef<SnowGlobeAudio | null>(null);

  const getAudio = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new SnowGlobeAudio();
    }
    return audioRef.current;
  }, []);

  useEffect(() => {
    saveUserSettings(settings);
    const audio = getAudio();
    audio.setSong(settings.song);
    if (settings.muted) {
      audio.setMuted(true);
      return;
    }
    // Defer initial audio start until after first globe frame so playback never competes with WebGL startup
    const timer = window.setTimeout(() => {
      audio.setMuted(false);
    }, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [getAudio, settings]);

  useEffect(() => {
    if (initialDecode.hasConfig && initialDecode.ok) {
      trackEvent('referral_landing');
    } else {
      if (initialDecode.hasConfig && !initialDecode.ok) {
        trackEvent('error_code', 'invalid_link');
      }
      trackEvent('landing_view');
    }
    return () => {
      audioRef.current?.dispose();
    };
  }, [initialDecode.hasConfig, initialDecode.ok]);

  const handleRemovePhoto = useCallback(() => {
    if (localPhotoRef.current) {
      releaseDecodedPhoto(localPhotoRef.current);
      localPhotoRef.current = null;
    }
    setLocalPhoto(null);
    setPhotoCrop(DEFAULT_PHOTO_CROP);
    if (photoCanvas) {
      const ctx = photoCanvas.getContext('2d');
      ctx?.clearRect(0, 0, photoCanvas.width, photoCanvas.height);
    }
  }, [photoCanvas]);

  // Listen for external hash changes (e.g. opening #g=... or Back to '/')
  useEffect(() => {
    const onHashChange = () => {
      const res = decodeGlobeConfig(window.location.hash);
      if (res.hasConfig) {
        hadHashRef.current = true;
        dispatch({ type: 'replace', config: res.config });
        handleRemovePhoto();
        setIsRecipientMode(res.ok);
        setSheetSnap('closed');
        setDragHeightVh(null);
        setBuilderTab('scene');
        setLinkNotice(res.error ?? null);
      } else if (
        hadHashRef.current &&
        (window.location.hash === '' || window.location.hash === '#')
      ) {
        hadHashRef.current = false;
        dispatch({ type: 'reset' });
        handleRemovePhoto();
        setIsRecipientMode(false);
        setSheetSnap('closed');
        setDragHeightVh(null);
        setBuilderTab('scene');
        setLinkNotice(null);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [handleRemovePhoto]);

  // Release decoded photo on unmount
  useEffect(() => {
    return () => {
      if (localPhotoRef.current) {
        releaseDecodedPhoto(localPhotoRef.current);
        localPhotoRef.current = null;
      }
    };
  }, []);

  const effectiveTier = useMemo(() => {
    if (settings.quality === 'auto') {
      return detectRecommendedQualityTier(false);
    }
    return settings.quality;
  }, [settings.quality]);

  const triggerShake = useCallback(
    (strength = 1.0, dirX = 0.2, dirZ = -0.1) => {
      setPaused(false);
      setShakeSignal((prev) => ({
        nonce: prev.nonce + 1,
        strength,
        dirX,
        dirZ,
        morphText: true,
      }));
      audioRef.current?.playShakeChime(strength);
      setLiveAnnouncement('Snow is swirling inside the globe.');
    },
    [],
  );

  const shakeSensor = useShake(
    useCallback(
      (strength: number) => {
        triggerShake(strength, 0.35, 0.15);
      },
      [triggerShake],
    ),
    settings.reduceMotion,
  );

  const handleGlobeInteractionShake = useCallback(
    (strength = 1.0, dirX = 0.2, dirZ = -0.1) => {
      setShowTapHint(false);
      // On iOS Safari, gently request motion permission on the user's first globe tap
      if (
        shakeSensor.supported &&
        shakeSensor.needsPermissionPrompt &&
        shakeSensor.permissionState === 'idle' &&
        !settings.reduceMotion
      ) {
        void shakeSensor.enableShake();
      }
      triggerShake(strength, dirX, dirZ);
    },
    [shakeSensor, settings.reduceMotion, triggerShake],
  );

  const handleSelectSong = useCallback((song: SongId) => {
    setSettings((prev) => ({ ...prev, song, muted: false }));
  }, []);

  const handleToggleMute = () => {
    setSettings((prev) => {
      const nextMuted = !prev.muted;
      audioRef.current?.setMuted(nextMuted);
      return { ...prev, muted: nextMuted };
    });
  };

  const handleToggleSettings = () => {
    if (sheetSnap === 'closed') {
      trackEvent('experience_started');
      setDragHeightVh(null);
      setSheetSnap('half');
    } else {
      setDragHeightVh(null);
      setSheetSnap('closed');
    }
  };

  const handleToggleReduceMotion = () => {
    setSettings((prev) => {
      const nextReduce = !prev.reduceMotion;
      return {
        ...prev,
        reduceMotion: nextReduce,
        motionPreference: nextReduce ? 'reduce' : 'full',
      };
    });
  };

  const handleSelectPhoto = (nextPhoto: DecodedPhoto) => {
    if (localPhotoRef.current) {
      releaseDecodedPhoto(localPhotoRef.current);
    }
    localPhotoRef.current = nextPhoto;
    setLocalPhoto(nextPhoto);
    setPhotoCrop(DEFAULT_PHOTO_CROP);
    if (photoCanvas) {
      renderCroppedPhotoCanvas(nextPhoto, DEFAULT_PHOTO_CROP, photoCanvas);
      setPhotoCropVersion((v) => v + 1);
    }
  };

  const handleChangeCrop = (nextCrop: PhotoCropState) => {
    setPhotoCrop(nextCrop);
    if (localPhoto && photoCanvas) {
      renderCroppedPhotoCanvas(localPhoto, nextCrop, photoCanvas);
      setPhotoCropVersion((v) => v + 1);
    }
  };

  const handleResetAll = () => {
    dispatch({ type: 'reset' });
    handleRemovePhoto();
    setLiveAnnouncement('Snow globe reset to default scene.');
  };

  const handleSavePicture = async (): Promise<Blob | null> => {
    if (isExporting) return null;
    const canvas = webglCanvasGetterRef.current?.();
    if (!canvas) return null;

    setIsExporting(true);
    try {
      const { renderKeepsakePngBlob, triggerBlobDownload } = await import(
        './features/share/exportPng'
      );
      const blob = await renderKeepsakePngBlob({ webglCanvas: canvas, config });
      triggerBlobDownload(blob, 'christmas-snow-globe.png');
      trackEvent('export_success');
      setLiveAnnouncement('Saved snow globe picture.');
      return blob;
    } catch {
      trackEvent('error_code', 'export_failed');
      return null;
    } finally {
      setIsExporting(false);
    }
  };

  const handleMakeYourOwn = () => {
    trackEvent('experience_started');
    dispatch({ type: 'replace', config: stripPersonalFields(config) });
    handleRemovePhoto();
    setIsRecipientMode(false);
    setBuilderTab('scene');
    setDragHeightVh(null);
    setSheetSnap('half');
  };

  const settingsOpen = sheetSnap !== 'closed';
  const activeVh =
    dragHeightVh !== null
      ? dragHeightVh
      : sheetSnap === 'full'
        ? 94
        : sheetSnap === 'half'
          ? 50
          : 0;

  const palette = PALETTES[config.palette];
  const globeAriaLabel = `Interactive 3D snow globe showing ${SCENE_META[config.scene].label} in ${palette.label} lighting. ${config.greeting}`;

  const rootStyle = {
    background: `radial-gradient(circle at 50% 42%, ${palette.backdropBottom} 0%, ${palette.backdropTop} 75%, #04070e 100%)`,
  } as React.CSSProperties;

  return (
    <div
      className={`app-shell ${settingsOpen ? 'is-settings-open' : ''} ${dragHeightVh !== null ? 'is-sheet-dragging' : ''} ${isRecipientMode && !settingsOpen ? 'is-recipient-view' : ''}`}
      style={rootStyle}
    >
      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      {/* Top-Left Title + Subtle Tap Hint + Top-Right Music & Settings Icon HUD */}
      <div className="top-brand-title" aria-hidden="true">
        Make a Wish
      </div>

      {showTapHint && !settingsOpen && (
        <div className="globe-tap-hint" aria-hidden="true">
          Click the globe to spell your wish ✨
        </div>
      )}

      <div className="floating-hud" role="toolbar" aria-label="Snow globe controls">
        <button
          type="button"
          className={`hud-icon-btn ${!settings.muted ? 'is-sound-on' : 'is-sound-off'}`}
          aria-label={settings.muted ? 'Turn sound on' : 'Turn sound off'}
          aria-pressed={!settings.muted}
          title={settings.muted ? 'Music Off' : 'Music On'}
          onClick={handleToggleMute}
        >
          {settings.muted ? (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                d="M9 18V5l12-2v13"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="6" cy="18" r="3" fill="none" stroke="currentColor" strokeWidth="1.9" />
              <circle cx="18" cy="16" r="3" fill="none" stroke="currentColor" strokeWidth="1.9" />
              <path
                d="M3 3l18 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                className="music-note-bounce"
                d="M9 18V5l12-2v13"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="6" cy="18" r="3" fill="none" stroke="currentColor" strokeWidth="1.9" />
              <circle cx="18" cy="16" r="3" fill="none" stroke="currentColor" strokeWidth="1.9" />
            </svg>
          )}
        </button>

        <button
          type="button"
          className={`hud-icon-btn hud-settings-btn ${settingsOpen ? 'is-open' : ''}`}
          aria-label={settingsOpen ? 'Close settings' : 'Open settings'}
          aria-expanded={settingsOpen}
          title={settingsOpen ? 'Close settings' : 'Customize globe'}
          onClick={handleToggleSettings}
        >
          {settingsOpen ? (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                d="M18 6L6 18M6 6l12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <circle
                cx="12"
                cy="12"
                r="3.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
              />
              <path
                d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </button>
      </div>

      {linkNotice && (
        <div className="top-notice" role="status">
          <span>{linkNotice}</span>
          <button
            type="button"
            className="btn-link"
            onClick={() => setLinkNotice(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <main className="main-layout">
        {/* Centered 3D Crystal Snow Globe Stage */}
        <div className="globe-viewport">
          <div className="globe-scale-frame">
            <GlobeStage
              config={config}
              tier={effectiveTier}
              paused={paused}
              reduceMotion={settings.reduceMotion}
              drawerOpen={settingsOpen}
              recipientCompact={isRecipientMode && !settingsOpen}
              sheetFraction={activeVh / 100}
              shakeSignal={shakeSignal}
              localPhotoCanvas={croppedPhotoCanvas}
              localPhotoVersion={photoCropVersion}
              onUserShake={handleGlobeInteractionShake}
              onRegisterCanvas={(getter) => {
                webglCanvasGetterRef.current = getter;
              }}
              ariaLabel={globeAriaLabel}
            />
          </div>
        </div>

        {/* Bottom 5-Icon Quick Customization Dock (inspired by reference) */}
        {!isRecipientMode && !settingsOpen && (
          <nav className="bottom-dock" aria-label="Quick customization">
            <button
              type="button"
              className="dock-btn"
              onClick={() => {
                trackEvent('experience_started');
                setBuilderTab('scene');
                setDragHeightVh(null);
                setSheetSnap('half');
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <circle cx="12" cy="10.5" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="M12 7l-3 5h6l-3-5z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                <path d="M7.5 18.5h9l1 2.5h-11l1-2.5z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
              </svg>
              <span>Scene</span>
            </button>

            <button
              type="button"
              className="dock-btn"
              onClick={() => {
                trackEvent('experience_started');
                setBuilderTab('colors');
                setDragHeightVh(null);
                setSheetSnap('half');
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path
                  d="M12 3a9 9 0 0 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.4 0-1.1.9-2 2-2h2.3A4.7 4.7 0 0 0 22 9.6C22 5.4 17.5 3 12 3z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
                <circle cx="7.5" cy="10.5" r="1.2" fill="currentColor" />
                <circle cx="10.5" cy="7.5" r="1.2" fill="currentColor" />
                <circle cx="15" cy="8" r="1.2" fill="currentColor" />
              </svg>
              <span>Colors</span>
            </button>

            <button
              type="button"
              className="dock-btn"
              onClick={() => {
                trackEvent('experience_started');
                setBuilderTab('decorate');
                setDragHeightVh(null);
                setSheetSnap('half');
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path
                  d="M12 2.5l2.4 5.2 5.6.7-4.1 3.9 1.1 5.6L12 15.1l-5 2.8 1.1-5.6L4 8.4l5.6-.7L12 2.5z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
              <span>Decorate</span>
            </button>

            <button
              type="button"
              className="dock-btn"
              onClick={() => {
                trackEvent('experience_started');
                setBuilderTab('message');
                setDragHeightVh(null);
                setSheetSnap('half');
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="M4 7l8 6 8-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
              </svg>
              <span>Message</span>
            </button>

            <button
              type="button"
              className="dock-btn"
              onClick={() => {
                trackEvent('experience_started');
                setBuilderTab('send');
                setDragHeightVh(null);
                setSheetSnap('half');
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path
                  d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <path
                  d="M12 3v12M7.5 7.5L12 3l4.5 4.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>Share</span>
            </button>
          </nav>
        )}

        {/* Recipient Greeting Overlay (shown only when opened from a shared #g= link while settings are closed) */}
        {isRecipientMode && !settingsOpen && (
          <RecipientView
            config={config}
            isPreviewMode={false}
            paused={paused}
            reduceMotion={settings.reduceMotion}
            isExporting={isExporting}
            shakeSensor={shakeSensor}
            onShakeGlobe={() => triggerShake(1.15)}
            onTogglePause={() => setPaused((p) => !p)}
            onToggleReduceMotion={handleToggleReduceMotion}
            onSavePicture={handleSavePicture}
            onMakeYourOwn={handleMakeYourOwn}
          />
        )}

        {/* Slide-in Settings Panel (Mobile 50% draggable bottom sheet / Desktop 40% right panel) */}
        <Suspense fallback={null}>
          <Builder
            isOpen={settingsOpen}
            sheetSnap={sheetSnap}
            dragHeightVh={dragHeightVh}
            activeTab={builderTab}
            config={config}
            isEdited={isConfigEdited(config) || Boolean(localPhoto)}
            photo={localPhoto}
            crop={photoCrop}
            isExporting={isExporting}
            paused={paused}
            reduceMotion={settings.reduceMotion}
            selectedSong={settings.song}
            shakeSensor={shakeSensor}
            onChangeTab={setBuilderTab}
            onChangeSheetSnap={(snap) => {
              setDragHeightVh(null);
              setSheetSnap(snap);
            }}
            onChangeDragHeightVh={setDragHeightVh}
            onClose={() => {
              setDragHeightVh(null);
              setSheetSnap('closed');
            }}
            onSelectScene={(scene) => dispatch({ type: 'scene', scene })}
            onSelectBase={(base) => dispatch({ type: 'base', base })}
            onSelectPalette={(paletteId) =>
              dispatch({ type: 'palette', palette: paletteId })
            }
            onSelectSnow={(snow) => dispatch({ type: 'snow', snow })}
            onSelectSnowStyle={(snowStyle) =>
              dispatch({ type: 'snowStyle', snowStyle })
            }
            onSelectSong={handleSelectSong}
            onSetOrnament={(slot, kind) =>
              dispatch({ type: 'setOrnament', slot, kind })
            }
            onClearOrnaments={() => dispatch({ type: 'clearOrnaments' })}
            onChangeGreeting={(greeting) => dispatch({ type: 'greeting', greeting })}
            onChangeBaseText={(baseText) => dispatch({ type: 'baseText', baseText })}
            onChangeTo={(to) => dispatch({ type: 'to', to })}
            onChangeFrom={(from) => dispatch({ type: 'from', from })}
            onSelectPhoto={handleSelectPhoto}
            onChangeCrop={handleChangeCrop}
            onRemovePhoto={handleRemovePhoto}
            onRandomize={() => {
              const nextSeed = Math.floor(Math.random() * 0xffffffff) >>> 0;
              dispatch({ type: 'randomize', seed: nextSeed });
              triggerShake(0.95);
            }}
            onReset={handleResetAll}
            onSavePicture={handleSavePicture}
            onMakeItSnow={() => triggerShake(1.1)}
            onTogglePause={() => setPaused((p) => !p)}
            onToggleReduceMotion={handleToggleReduceMotion}
          />
        </Suspense>
      </main>
      <Analytics />
    </div>
  );
}

export default App;
