import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Crosshair,
  Image as ImageIcon,
  Loader2,
  Move,
  Palette,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  ClubProfile,
  HeroBannerStyleConfig,
  HeroBorderGlowMode,
  SectionBannerId,
} from '../types/football';
import { compressPhotoDataUrl, readFileAsDataUrl } from '../utils/photoStorage';

export const HERO_PRESET_SCENES: Array<{
  id: string;
  label: string;
  badge: string;
  svgDataUrl: string;
}> = [
  {
    id: 'preset:christmas',
    label: 'Weihnachten',
    badge: 'Festlich',
    svgDataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#7f1d1d"/><stop offset="50%" stop-color="#14532d"/><stop offset="100%" stop-color="#991b1b"/></linearGradient><radialGradient id="g" cx="50%" cy="30%" r="60%"><stop offset="0%" stop-color="#fde68a" stop-opacity="0.55"/><stop offset="100%" stop-color="#fde68a" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="420" fill="url(#bg)"/><rect width="1200" height="420" fill="url(#g)"/><g fill="#ffffff" opacity="0.72"><circle cx="110" cy="70" r="4"/><circle cx="240" cy="110" r="3"/><circle cx="380" cy="55" r="5"/><circle cx="520" cy="95" r="3.5"/><circle cx="690" cy="60" r="4.5"/><circle cx="840" cy="120" r="3"/><circle cx="990" cy="75" r="5"/><circle cx="1110" cy="105" r="3.5"/><circle cx="170" cy="210" r="3"/><circle cx="440" cy="240" r="4"/><circle cx="760" cy="220" r="3"/><circle cx="1040" cy="230" r="4"/></g><g fill="#052e16" opacity="0.55"><polygon points="80,420 140,220 200,420"/><polygon points="160,420 230,190 300,420"/><polygon points="920,420 990,200 1060,420"/><polygon points="1010,420 1090,175 1170,420"/></g><path d="M0 375 Q300 345 600 378 T1200 370 L1200 420 L0 420 Z" fill="#fef2f2" opacity="0.38"/><g fill="#fbbf24" opacity="0.85"><polygon points="600,42 610,68 638,68 615,84 624,110 600,94 576,110 585,84 562,68 590,68"/></g></svg>`
      ),
  },
  {
    id: 'preset:snow',
    label: 'Schneefall',
    badge: 'Winter',
    svgDataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0ea5e9"/><stop offset="55%" stop-color="#bae6fd"/><stop offset="100%" stop-color="#f0f9ff"/></linearGradient></defs><rect width="1200" height="420" fill="url(#sky)"/><path d="M0 340 Q220 285 450 330 T920 320 T1200 345 L1200 420 L0 420 Z" fill="#ffffff" opacity="0.72"/><g fill="#ffffff" opacity="0.88"><circle cx="95" cy="60" r="6"/><circle cx="195" cy="145" r="4"/><circle cx="310" cy="80" r="7"/><circle cx="430" cy="175" r="5"/><circle cx="560" cy="65" r="6"/><circle cx="670" cy="135" r="4.5"/><circle cx="790" cy="70" r="7"/><circle cx="910" cy="155" r="5"/><circle cx="1030" cy="85" r="6"/><circle cx="1130" cy="165" r="4.5"/><circle cx="140" cy="255" r="5"/><circle cx="370" cy="260" r="4"/><circle cx="610" cy="235" r="6"/><circle cx="850" cy="250" r="5"/><circle cx="1090" cy="245" r="5"/></g></svg>`
      ),
  },
  {
    id: 'preset:soccer',
    label: 'Fußball-Arena',
    badge: 'Sport',
    svgDataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="pitch" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#065f46"/><stop offset="50%" stop-color="#15803d"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs><rect width="1200" height="420" fill="url(#pitch)"/><g stroke="#ffffff" stroke-opacity="0.34" stroke-width="4" fill="none"><rect x="40" y="35" width="1120" height="350" rx="8"/><line x1="600" y1="35" x2="600" y2="385"/><circle cx="600" cy="210" r="78"/><rect x="40" y="110" width="140" height="200"/><rect x="1020" y="110" width="140" height="200"/></g><circle cx="600" cy="210" r="24" fill="#ffffff" fill-opacity="0.22"/><circle cx="240" cy="90" r="90" fill="#ffffff" fill-opacity="0.08"/><circle cx="960" cy="90" r="90" fill="#ffffff" fill-opacity="0.08"/></svg>`
      ),
  },
];

export const HERO_GLOW_MODES: Array<{
  id: HeroBorderGlowMode;
  label: string;
  desc: string;
  previewClass: string;
}> = [
  {
    id: 'none',
    label: 'Aus',
    desc: 'Standard-Rahmen',
    previewClass: 'bg-slate-100 border-slate-300 text-slate-700',
  },
  {
    id: 'christmas',
    label: 'Weihnachtslicht',
    desc: 'Lichterkette & warmer Glanz',
    previewClass: 'bg-gradient-to-r from-red-50 via-amber-50 to-emerald-50 border-amber-400 text-red-900',
  },
  {
    id: 'winter',
    label: 'Winter-Eislicht',
    desc: 'Kühler Eis-Schimmer',
    previewClass: 'bg-sky-50 border-sky-400 text-sky-900',
  },
  {
    id: 'gold',
    label: 'Gold-Glanz',
    desc: 'Festlicher Gold-Rahmen',
    previewClass: 'bg-amber-50 border-amber-400 text-amber-900',
  },
  {
    id: 'red',
    label: 'TGH Rot-Weiß',
    desc: 'Vereins-Leuchteffekt',
    previewClass: 'bg-red-50 border-red-400 text-red-900',
  },
];

export const SECTION_BG_COLOR_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Original', hex: '' },
  { label: 'Weiß', hex: '#ffffff' },
  { label: 'Hellgrau', hex: '#e2e8f0' },
  { label: 'Schiefer', hex: '#334155' },
  { label: 'Dunkel', hex: '#0f172a' },
  { label: 'Rot', hex: '#dc2626' },
  { label: 'Rosa', hex: '#ffe4e6' },
  { label: 'Eisblau', hex: '#dbeafe' },
  { label: 'Blau', hex: '#2563eb' },
  { label: 'Mint', hex: '#d1fae5' },
  { label: 'Smaragd', hex: '#059669' },
  { label: 'Gold-Sand', hex: '#fef3c7' },
  { label: 'Bernstein', hex: '#d97706' },
  { label: 'Violett', hex: '#7c3aed' },
];

export const BORDER_GLOW_COLOR_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'TGH Rot', hex: '#ef4444' },
  { label: 'Rubin', hex: '#be123c' },
  { label: 'Weiß', hex: '#ffffff' },
  { label: 'Gold', hex: '#f59e0b' },
  { label: 'Sonnengelb', hex: '#eab308' },
  { label: 'Orange', hex: '#f97316' },
  { label: 'Koralle', hex: '#fb7185' },
  { label: 'Pink', hex: '#ec4899' },
  { label: 'Violett', hex: '#8b5cf6' },
  { label: 'Lila', hex: '#7c3aed' },
  { label: 'Indigo', hex: '#4f46e5' },
  { label: 'Königsblau', hex: '#2563eb' },
  { label: 'Himmelblau', hex: '#0ea5e9' },
  { label: 'Cyan', hex: '#06b6d4' },
  { label: 'Türkis', hex: '#14b8a6' },
  { label: 'Smaragd', hex: '#10b981' },
  { label: 'Neon-Grün', hex: '#22c55e' },
  { label: 'Anthrazit', hex: '#334155' },
];

export function hexToRgbTuple(hex?: string): [number, number, number] | null {
  const cleanHex = (hex || '').trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(cleanHex)) return null;
  return [
    parseInt(cleanHex.slice(1, 3), 16),
    parseInt(cleanHex.slice(3, 5), 16),
    parseInt(cleanHex.slice(5, 7), 16),
  ];
}

export function buildGlowContainerStyle(
  glowMode: HeroBorderGlowMode,
  borderGlowColor?: string,
  borderGlowOpacity = 0.75
): React.CSSProperties | undefined {
  if (!glowMode || glowMode === 'none') return undefined;
  const alpha =
    typeof borderGlowOpacity === 'number' && !isNaN(borderGlowOpacity)
      ? Math.max(0.05, Math.min(1, borderGlowOpacity))
      : 0.75;

  if (glowMode === 'custom') {
    const rgb = hexToRgbTuple(borderGlowColor) || [239, 68, 68];
    const [r, g, b] = rgb;
    const rgbStr = `${r}, ${g}, ${b}`;
    const borderAlpha = Math.max(0.12, Math.min(1, alpha));
    const ringMin = Number(Math.max(0.08, Math.min(1, alpha * 0.68)).toFixed(3));
    const ringMax = Number(Math.max(0.14, Math.min(1, alpha * 0.96)).toFixed(3));
    const blurMin = Number(Math.max(0.05, Math.min(1, alpha * 0.56)).toFixed(3));
    const blurMax = Number(Math.max(0.1, Math.min(1, alpha * 0.85)).toFixed(3));
    const softMin = Number(Math.max(0.03, Math.min(1, alpha * 0.28)).toFixed(3));
    const softMax = Number(Math.max(0.06, Math.min(1, alpha * 0.48)).toFixed(3));
    return {
      borderColor: `rgba(${rgbStr}, ${borderAlpha})`,
      ['--tgh-glow-rgb' as string]: rgbStr,
      ['--tgh-glow-ring-min' as string]: String(ringMin),
      ['--tgh-glow-ring-max' as string]: String(ringMax),
      ['--tgh-glow-blur-min' as string]: String(blurMin),
      ['--tgh-glow-blur-max' as string]: String(blurMax),
      ['--tgh-glow-soft-min' as string]: String(softMin),
      ['--tgh-glow-soft-max' as string]: String(softMax),
    };
  }

  return {
    ['--tgh-glow-scale' as string]: String(Number(alpha.toFixed(2))),
  };
}

export function blendHexOverWhite(
  baseHex?: string,
  colorOpacity = 0.3
): string | undefined {
  const cleanHex = (baseHex || '').trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(cleanHex)) return undefined;

  const alpha =
    typeof colorOpacity === 'number' && !isNaN(colorOpacity)
      ? Math.max(0.05, Math.min(1, colorOpacity))
      : 0.3;

  const r = parseInt(cleanHex.slice(1, 3), 16);
  const g = parseInt(cleanHex.slice(3, 5), 16);
  const b = parseInt(cleanHex.slice(5, 7), 16);

  const outR = Math.round(255 * (1 - alpha) + r * alpha);
  const outG = Math.round(255 * (1 - alpha) + g * alpha);
  const outB = Math.round(255 * (1 - alpha) + b * alpha);

  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(outR)}${toHex(outG)}${toHex(outB)}`;
}

export function isDarkHexColor(hex?: string): boolean {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum < 0.45;
}

export function resolveHeroBackgroundSrc(raw?: string): string {
  if (!raw) return '';
  const preset = HERO_PRESET_SCENES.find((p) => p.id === raw);
  return preset ? preset.svgDataUrl : raw;
}

export function getSavedSectionStyle(
  clubProfile: ClubProfile | undefined,
  sectionId: SectionBannerId
): HeroBannerStyleConfig {
  const fromMap = clubProfile?.sectionBannerStyles?.[sectionId];
  const raw = sectionId === 'hero' ? fromMap || clubProfile?.heroBannerStyle : fromMap;
  const validGlowColor =
    typeof raw?.borderGlowColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.borderGlowColor)
      ? raw.borderGlowColor
      : undefined;
  return {
    backgroundImage: raw?.backgroundImage || undefined,
    backgroundOpacity:
      typeof raw?.backgroundOpacity === 'number'
        ? Math.max(0.05, Math.min(0.9, raw.backgroundOpacity))
        : 0.3,
    borderGlowMode: raw?.borderGlowMode || (validGlowColor ? 'custom' : 'none'),
    borderGlowColor: validGlowColor,
    borderGlowOpacity:
      typeof raw?.borderGlowOpacity === 'number' && !isNaN(raw.borderGlowOpacity)
        ? Math.max(0.05, Math.min(1, Number(raw.borderGlowOpacity.toFixed(2))))
        : 0.75,
    backgroundPosX:
      typeof raw?.backgroundPosX === 'number'
        ? Math.max(0, Math.min(100, Math.round(raw.backgroundPosX)))
        : 50,
    backgroundPosY:
      typeof raw?.backgroundPosY === 'number'
        ? Math.max(0, Math.min(100, Math.round(raw.backgroundPosY)))
        : 50,
    backgroundZoom:
      typeof raw?.backgroundZoom === 'number'
        ? Math.max(1, Math.min(2.2, Number(raw.backgroundZoom.toFixed(2))))
        : 1,
    backgroundColor:
      typeof raw?.backgroundColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.backgroundColor)
        ? raw.backgroundColor
        : undefined,
    backgroundColorOpacity:
      typeof raw?.backgroundColorOpacity === 'number' && !isNaN(raw.backgroundColorOpacity)
        ? Math.max(0.05, Math.min(1, Number(raw.backgroundColorOpacity.toFixed(2))))
        : 0.3,
  };
}

export function getSectionGlowBorderClass(
  glowMode: HeroBorderGlowMode,
  fallbackClass = 'border border-slate-300'
): string {
  if (glowMode === 'christmas') return 'border-2 border-amber-400 tgh-hero-glow-christmas';
  if (glowMode === 'winter') return 'border-2 border-sky-400 tgh-hero-glow-winter';
  if (glowMode === 'gold') return 'border-2 border-amber-400 tgh-hero-glow-gold';
  if (glowMode === 'red') return 'border-2 border-red-500 tgh-hero-glow-red';
  if (glowMode === 'custom') return 'border-2 tgh-hero-glow-custom';
  return fallbackClass;
}

interface SectionBannerContextValue {
  canEdit: boolean;
  getEffectiveStyle: (sectionId: SectionBannerId) => HeroBannerStyleConfig;
  openSectionEditor: (sectionId: SectionBannerId, label: string) => void;
}

const SectionBannerContext = createContext<SectionBannerContextValue | null>(null);

export const SectionBannerProvider: React.FC<{
  clubProfile: ClubProfile;
  canEdit: boolean;
  onSaveSectionStyle: (sectionId: SectionBannerId, style?: HeroBannerStyleConfig) => void;
  children: React.ReactNode;
}> = ({ clubProfile, canEdit, onSaveSectionStyle, children }) => {
  const [editingSection, setEditingSection] = useState<{
    id: SectionBannerId;
    label: string;
  } | null>(null);
  const [styleDraft, setStyleDraft] = useState<HeroBannerStyleConfig>({
    backgroundOpacity: 0.3,
    borderGlowMode: 'none',
    borderGlowColor: undefined,
    borderGlowOpacity: 0.75,
    backgroundPosX: 50,
    backgroundPosY: 50,
    backgroundZoom: 1,
    backgroundColor: undefined,
    backgroundColorOpacity: 0.3,
  });
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isDraggingPreview, setIsDraggingPreview] = useState(false);
  const dragOriginRef = useRef<{
    clientX: number;
    clientY: number;
    startPosX: number;
    startPosY: number;
  } | null>(null);

  const nudgePosition = (dx: number, dy: number) => {
    setStyleDraft((prev) => ({
      ...prev,
      backgroundPosX: Math.max(0, Math.min(100, Math.round((prev.backgroundPosX ?? 50) + dx))),
      backgroundPosY: Math.max(0, Math.min(100, Math.round((prev.backgroundPosY ?? 50) + dy))),
    }));
  };

  const openSectionEditor = useCallback(
    (sectionId: SectionBannerId, label: string) => {
      if (!canEdit) return;
      setStyleDraft(getSavedSectionStyle(clubProfile, sectionId));
      setImageError(null);
      setEditingSection({ id: sectionId, label });
    },
    [canEdit, clubProfile]
  );

  const getEffectiveStyle = useCallback(
    (sectionId: SectionBannerId): HeroBannerStyleConfig => {
      if (editingSection && editingSection.id === sectionId) {
        return styleDraft;
      }
      return getSavedSectionStyle(clubProfile, sectionId);
    },
    [clubProfile, editingSection, styleDraft]
  );

  const contextValue = useMemo<SectionBannerContextValue>(
    () => ({
      canEdit,
      getEffectiveStyle,
      openSectionEditor,
    }),
    [canEdit, getEffectiveStyle, openSectionEditor]
  );

  const handleImageUpload = async (file?: File | null) => {
    if (!file) return;
    setImageBusy(true);
    setImageError(null);
    try {
      const raw = await readFileAsDataUrl(file);
      const compressed = await compressPhotoDataUrl(raw, 960, 0.72);
      if (!compressed || compressed.length > 180000) {
        setImageError('Bild ist zu groß. Bitte ein kleineres Bild wählen.');
      } else {
        setStyleDraft((prev) => ({
          ...prev,
          backgroundImage: compressed,
          backgroundOpacity: prev.backgroundOpacity ?? 0.3,
        }));
      }
    } catch {
      setImageError('Bild konnte nicht geladen werden.');
    } finally {
      setImageBusy(false);
    }
  };

  return (
    <SectionBannerContext.Provider value={contextValue}>
      {children}

      {editingSection && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          onClick={() => setEditingSection(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-red-50 via-white to-amber-50">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-red-600 text-white flex items-center justify-center shadow-xs shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-black text-base text-slate-900 truncate">
                    {editingSection.label}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Hintergrundfarbe, Transparenz, Bild &amp; Rahmen-Beleuchtung
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingSection(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-black uppercase tracking-wider text-slate-600 inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-red-600" />
                    <span>Hintergrundbild</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors">
                    {imageBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>Eigenes Foto hochladen</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        void handleImageUpload(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {imageError && (
                  <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {imageError}
                  </p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setStyleDraft((prev) => ({ ...prev, backgroundImage: undefined }))
                    }
                    className={`p-2 rounded-xl border text-left transition-all ${
                      !styleDraft.backgroundImage
                        ? 'border-red-500 bg-red-50 ring-2 ring-red-200'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    <div className="h-12 rounded-lg bg-white border border-dashed border-slate-300 flex items-center justify-center text-[11px] font-bold text-slate-400 mb-1.5">
                      Kein Bild
                    </div>
                    <span className="block text-xs font-bold text-slate-800">Original</span>
                  </button>

                  {HERO_PRESET_SCENES.map((preset) => {
                    const isSelected = styleDraft.backgroundImage === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          setStyleDraft((prev) => ({
                            ...prev,
                            backgroundImage: preset.id,
                          }))
                        }
                        className={`p-2 rounded-xl border text-left transition-all ${
                          isSelected
                            ? 'border-red-500 bg-red-50 ring-2 ring-red-200'
                            : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                        }`}
                      >
                        <img
                          src={preset.svgDataUrl}
                          alt={preset.label}
                          className="w-full h-12 object-cover rounded-lg mb-1.5 border border-slate-200"
                        />
                        <span className="block text-xs font-bold text-slate-800 truncate">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {styleDraft.backgroundImage &&
                  !HERO_PRESET_SCENES.some((p) => p.id === styleDraft.backgroundImage) && (
                    <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={styleDraft.backgroundImage}
                          alt="Eigenes Hintergrundbild"
                          className="w-12 h-10 object-cover rounded-lg border border-emerald-300 shrink-0"
                        />
                        <span className="text-xs font-bold text-emerald-900 truncate">
                          Eigenes Foto aktiv (Live-Vorschau im Bereich)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setStyleDraft((prev) => ({ ...prev, backgroundImage: undefined }))
                        }
                        className="text-xs font-bold text-rose-600 hover:underline shrink-0"
                      >
                        Entfernen
                      </button>
                    </div>
                  )}
              </div>

              <div className="space-y-2 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="section-opacity-slider"
                    className="text-xs font-black uppercase tracking-wider text-slate-700"
                  >
                    Transparenz / Deckkraft
                  </label>
                  <span className="text-xs font-black text-red-600 bg-white border border-red-200 px-2.5 py-0.5 rounded-full">
                    {Math.round((styleDraft.backgroundOpacity ?? 0.3) * 100)}%
                  </span>
                </div>
                <input
                  id="section-opacity-slider"
                  type="range"
                  min={5}
                  max={90}
                  step={5}
                  value={Math.round((styleDraft.backgroundOpacity ?? 0.3) * 100)}
                  onChange={(e) => {
                    const pct = Number(e.target.value);
                    setStyleDraft((prev) => ({
                      ...prev,
                      backgroundOpacity: Math.max(0.05, Math.min(0.9, pct / 100)),
                    }));
                  }}
                  className="w-full accent-red-600 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                  <span>Sehr dezent (5%)</span>
                  <span>Ausgewogen (30%)</span>
                  <span>Kräftig (90%)</span>
                </div>
              </div>

              {resolveHeroBackgroundSrc(styleDraft.backgroundImage) && (
                <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-700 inline-flex items-center gap-1.5">
                      <Move className="w-3.5 h-3.5 text-red-600" />
                      <span>Bild ausrichten (Ziehen &amp; Zentrieren)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setStyleDraft((prev) => ({
                          ...prev,
                          backgroundPosX: 50,
                          backgroundPosY: 50,
                          backgroundZoom: 1,
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-bold text-slate-700 transition-colors"
                    >
                      <Crosshair className="w-3 h-3 text-red-600" />
                      <span>Zentrieren</span>
                    </button>
                  </div>

                  {/* Interactive Drag & Touch Pan Box */}
                  <div
                    onPointerDown={(e) => {
                      e.preventDefault();
                      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                      setIsDraggingPreview(true);
                      dragOriginRef.current = {
                        clientX: e.clientX,
                        clientY: e.clientY,
                        startPosX: styleDraft.backgroundPosX ?? 50,
                        startPosY: styleDraft.backgroundPosY ?? 50,
                      };
                    }}
                    onPointerMove={(e) => {
                      if (!dragOriginRef.current) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const dx = e.clientX - dragOriginRef.current.clientX;
                      const dy = e.clientY - dragOriginRef.current.clientY;
                      const deltaPctX = -(dx / Math.max(1, rect.width)) * 110;
                      const deltaPctY = -(dy / Math.max(1, rect.height)) * 110;
                      setStyleDraft((prev) => ({
                        ...prev,
                        backgroundPosX: Math.max(
                          0,
                          Math.min(100, Math.round(dragOriginRef.current!.startPosX + deltaPctX))
                        ),
                        backgroundPosY: Math.max(
                          0,
                          Math.min(100, Math.round(dragOriginRef.current!.startPosY + deltaPctY))
                        ),
                      }));
                    }}
                    onPointerUp={(e) => {
                      if ((e.currentTarget as HTMLDivElement).hasPointerCapture(e.pointerId)) {
                        (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
                      }
                      dragOriginRef.current = null;
                      setIsDraggingPreview(false);
                    }}
                    onPointerCancel={() => {
                      dragOriginRef.current = null;
                      setIsDraggingPreview(false);
                    }}
                    className={`relative h-32 sm:h-36 rounded-2xl border-2 border-dashed bg-white overflow-hidden touch-none select-none transition-colors ${
                      isDraggingPreview
                        ? 'border-red-500 cursor-grabbing ring-2 ring-red-200'
                        : 'border-slate-300 hover:border-red-400 cursor-grab'
                    }`}
                  >
                    <img
                      src={resolveHeroBackgroundSrc(styleDraft.backgroundImage)}
                      alt="Vorschau Bildposition"
                      draggable={false}
                      className="w-full h-full object-cover pointer-events-none select-none"
                      style={{
                        opacity: Math.max(0.15, Math.min(0.95, styleDraft.backgroundOpacity ?? 0.3)),
                        objectPosition: `${styleDraft.backgroundPosX ?? 50}% ${styleDraft.backgroundPosY ?? 50}%`,
                        transform:
                          (styleDraft.backgroundZoom ?? 1) !== 1
                            ? `scale(${styleDraft.backgroundZoom})`
                            : undefined,
                        transformOrigin: `${styleDraft.backgroundPosX ?? 50}% ${
                          styleDraft.backgroundPosY ?? 50
                        }%`,
                      }}
                    />
                    {/* Center Reference Crosshair */}
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="w-6 h-px bg-red-500/45" />
                    </div>
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="h-6 w-px bg-red-500/45" />
                    </div>
                    <div className="absolute bottom-2 inset-x-2 pointer-events-none flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-slate-900/75 text-white text-[10px] font-bold">
                        ↕↔ Hier ziehen zum Verschieben
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white/90 border border-slate-200 text-slate-800 text-[10px] font-mono font-bold">
                        X {styleDraft.backgroundPosX ?? 50}% · Y {styleDraft.backgroundPosY ?? 50}%
                      </span>
                    </div>
                  </div>

                  {/* Quick Directional Buttons */}
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => nudgePosition(-5, 0)}
                      title="Nach links schieben"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Links</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgePosition(0, -5)}
                      title="Nach oben schieben"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                      <span>Oben</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgePosition(0, 5)}
                      title="Nach unten schieben"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                      <span>Unten</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgePosition(5, 0)}
                      title="Nach rechts schieben"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700"
                    >
                      <span>Rechts</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Fine Sliders: Horizontal, Vertical & Zoom */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] font-bold text-slate-600">
                        <span>Links ↔ Rechts</span>
                        <span>{styleDraft.backgroundPosX ?? 50}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={styleDraft.backgroundPosX ?? 50}
                        onChange={(e) =>
                          setStyleDraft((prev) => ({
                            ...prev,
                            backgroundPosX: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-red-600 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] font-bold text-slate-600">
                        <span>Oben ↕ Unten</span>
                        <span>{styleDraft.backgroundPosY ?? 50}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={styleDraft.backgroundPosY ?? 50}
                        onChange={(e) =>
                          setStyleDraft((prev) => ({
                            ...prev,
                            backgroundPosY: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-red-600 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] font-bold text-slate-600">
                        <span>Zoom</span>
                        <span>{Math.round((styleDraft.backgroundZoom ?? 1) * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={100}
                        max={220}
                        step={5}
                        value={Math.round((styleDraft.backgroundZoom ?? 1) * 100)}
                        onChange={(e) =>
                          setStyleDraft((prev) => ({
                            ...prev,
                            backgroundZoom: Number((Number(e.target.value) / 100).toFixed(2)),
                          }))
                        }
                        className="w-full accent-red-600 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Background Color & Transparency Control */}
              {(() => {
                const draftColorOpacity = Math.max(
                  0.05,
                  Math.min(1, styleDraft.backgroundColorOpacity ?? 0.3)
                );
                const draftColorPct = Math.round(draftColorOpacity * 100);
                const hasColor = Boolean(styleDraft.backgroundColor);
                const previewBgHex = blendHexOverWhite(
                  styleDraft.backgroundColor,
                  draftColorOpacity
                );
                const previewIsDark = isDarkHexColor(previewBgHex);
                return (
                  <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-black uppercase tracking-wider text-slate-700 inline-flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5 text-red-600" />
                        <span>Hintergrundfarbe &amp; Transparenz</span>
                      </label>

                      <div className="flex items-center gap-2">
                        <label
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-bold text-slate-700 cursor-pointer"
                          title="Beliebige Farbe auswählen"
                        >
                          <input
                            type="color"
                            value={styleDraft.backgroundColor || '#ffffff'}
                            onChange={(e) =>
                              setStyleDraft((prev) => ({
                                ...prev,
                                backgroundColor: e.target.value,
                                backgroundColorOpacity: prev.backgroundColorOpacity ?? 0.3,
                              }))
                            }
                            className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                          />
                          <span>Eigene Farbe</span>
                        </label>
                        {hasColor && (
                          <button
                            type="button"
                            onClick={() =>
                              setStyleDraft((prev) => ({
                                ...prev,
                                backgroundColor: undefined,
                                backgroundColorOpacity: 0.3,
                              }))
                            }
                            className="px-2 py-1 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-[11px] font-bold text-slate-600 hover:text-rose-700"
                          >
                            Original
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {SECTION_BG_COLOR_PRESETS.map((preset) => {
                        const isSelected =
                          (styleDraft.backgroundColor || '') === preset.hex;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() =>
                              setStyleDraft((prev) => ({
                                ...prev,
                                backgroundColor: preset.hex || undefined,
                                backgroundColorOpacity: prev.backgroundColorOpacity ?? 0.3,
                              }))
                            }
                            title={preset.label}
                            aria-label={`Farbe: ${preset.label}`}
                            className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                              isSelected
                                ? 'ring-2 ring-red-500 border-red-500 bg-white text-slate-900 shadow-2xs'
                                : 'border-slate-300 bg-white/85 hover:bg-white text-slate-700'
                            }`}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0"
                              style={{
                                backgroundColor: preset.hex || '#ffffff',
                              }}
                            />
                            <span className="hidden sm:inline">{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div
                      className={`space-y-2 pt-2 border-t border-slate-200/80 transition-opacity ${
                        hasColor ? 'opacity-100' : 'opacity-55'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="section-color-opacity-slider"
                          className="text-xs font-black uppercase tracking-wider text-slate-700"
                        >
                          Farb-Transparenz / Deckkraft
                        </label>
                        <span className="text-xs font-black text-red-600 bg-white border border-red-200 px-2.5 py-0.5 rounded-full">
                          {draftColorPct}%
                        </span>
                      </div>
                      <input
                        id="section-color-opacity-slider"
                        type="range"
                        min={5}
                        max={100}
                        step={5}
                        disabled={!hasColor}
                        value={draftColorPct}
                        onChange={(e) => {
                          const pct = Number(e.target.value);
                          setStyleDraft((prev) => ({
                            ...prev,
                            backgroundColorOpacity: Math.max(0.05, Math.min(1, pct / 100)),
                          }));
                        }}
                        aria-label="Transparenz der Hintergrundfarbe einstellen"
                        className="w-full accent-red-600 cursor-pointer disabled:cursor-not-allowed"
                      />
                      <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                        <span>Sehr dezent (5%)</span>
                        <span>Ausgewogen (30%)</span>
                        <span>Voll (100%)</span>
                      </div>
                    </div>

                    <div
                      className="rounded-xl border border-slate-300 px-3 py-2 flex items-center justify-between gap-2 transition-colors"
                      style={{
                        backgroundColor: previewBgHex || '#ffffff',
                        color: previewIsDark ? '#ffffff' : '#0f172a',
                      }}
                    >
                      <span className="text-xs font-black truncate">
                        {editingSection.label} · Farb-Vorschau
                      </span>
                      <span className="text-[10px] font-mono opacity-80 shrink-0">
                        {hasColor ? `${draftColorPct}%` : 'Original'}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-black uppercase tracking-wider text-slate-600 inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-red-600" />
                    <span>Rahmen-Beleuchtung</span>
                  </label>

                  {(styleDraft.borderGlowMode || 'none') !== 'none' && (
                    <button
                      type="button"
                      onClick={() =>
                        setStyleDraft((prev) => ({
                          ...prev,
                          borderGlowMode: 'none',
                          borderGlowColor: undefined,
                        }))
                      }
                      className="px-2 py-0.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-[11px] font-bold text-slate-600 hover:text-rose-700"
                    >
                      Licht ausschalten
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {HERO_GLOW_MODES.map((mode) => {
                    const isSelected = (styleDraft.borderGlowMode || 'none') === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          setStyleDraft((prev) => ({
                            ...prev,
                            borderGlowMode: mode.id,
                            borderGlowColor: mode.id === 'none' ? undefined : prev.borderGlowColor,
                            borderGlowOpacity: prev.borderGlowOpacity ?? 0.75,
                          }))
                        }
                        className={`px-3 py-2.5 rounded-xl border text-left transition-all ${mode.previewClass} ${
                          isSelected ? 'ring-2 ring-red-500 shadow-xs' : 'opacity-85 hover:opacity-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black">{mode.label}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </div>
                        <span className="text-[11px] opacity-80 block">{mode.desc}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Many Border Glow Colors + Glow Opacity/Transparency */}
                {(() => {
                  const draftGlowMode: HeroBorderGlowMode = styleDraft.borderGlowMode || 'none';
                  const draftGlowOpacity = Math.max(
                    0.05,
                    Math.min(1, styleDraft.borderGlowOpacity ?? 0.75)
                  );
                  const draftGlowPct = Math.round(draftGlowOpacity * 100);
                  const isGlowActive = draftGlowMode !== 'none';
                  const previewGlowStyle = buildGlowContainerStyle(
                    draftGlowMode,
                    styleDraft.borderGlowColor,
                    draftGlowOpacity
                  );

                  return (
                    <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-black uppercase tracking-wider text-slate-700 inline-flex items-center gap-1.5">
                          <Palette className="w-3.5 h-3.5 text-red-600" />
                          <span>Leucht-Farben (Viele Farben)</span>
                        </span>

                        <label
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-bold text-slate-700 cursor-pointer"
                          title="Beliebige Leuchtfarbe wählen"
                        >
                          <input
                            type="color"
                            value={styleDraft.borderGlowColor || '#ef4444'}
                            onChange={(e) =>
                              setStyleDraft((prev) => ({
                                ...prev,
                                borderGlowMode: 'custom',
                                borderGlowColor: e.target.value,
                                borderGlowOpacity: prev.borderGlowOpacity ?? 0.75,
                              }))
                            }
                            className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                          />
                          <span>Eigene Farbe</span>
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {BORDER_GLOW_COLOR_PRESETS.map((preset) => {
                          const isSelected =
                            draftGlowMode === 'custom' &&
                            (styleDraft.borderGlowColor || '').toLowerCase() ===
                              preset.hex.toLowerCase();
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() =>
                                setStyleDraft((prev) => ({
                                  ...prev,
                                  borderGlowMode: 'custom',
                                  borderGlowColor: preset.hex,
                                  borderGlowOpacity: prev.borderGlowOpacity ?? 0.75,
                                }))
                              }
                              title={`Rahmenfarbe: ${preset.label}`}
                              aria-label={`Rahmen-Beleuchtung Farbe: ${preset.label}`}
                              className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                                isSelected
                                  ? 'ring-2 ring-red-500 border-red-500 bg-white text-slate-900 shadow-2xs'
                                  : 'border-slate-300 bg-white/90 hover:bg-white text-slate-700'
                              }`}
                            >
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0"
                                style={{
                                  backgroundColor: preset.hex,
                                  boxShadow: `0 0 6px ${preset.hex}`,
                                }}
                              />
                              <span className="hidden sm:inline">{preset.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div
                        className={`space-y-2 pt-2 border-t border-slate-200/80 transition-opacity ${
                          isGlowActive ? 'opacity-100' : 'opacity-55'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="section-glow-opacity-slider"
                            className="text-xs font-black uppercase tracking-wider text-slate-700"
                          >
                            Leucht-Transparenz / Deckkraft
                          </label>
                          <span className="text-xs font-black text-red-600 bg-white border border-red-200 px-2.5 py-0.5 rounded-full">
                            {draftGlowPct}%
                          </span>
                        </div>
                        <input
                          id="section-glow-opacity-slider"
                          type="range"
                          min={5}
                          max={100}
                          step={5}
                          disabled={!isGlowActive}
                          value={draftGlowPct}
                          onChange={(e) => {
                            const pct = Number(e.target.value);
                            setStyleDraft((prev) => ({
                              ...prev,
                              borderGlowOpacity: Math.max(0.05, Math.min(1, pct / 100)),
                            }));
                          }}
                          aria-label="Transparenz der Rahmen-Beleuchtung einstellen"
                          className="w-full accent-red-600 cursor-pointer disabled:cursor-not-allowed"
                        />
                        <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                          <span>Sehr dezent (5%)</span>
                          <span>Mittel (50%)</span>
                          <span>Stark (100%)</span>
                        </div>
                      </div>

                      <div
                        className={`rounded-xl px-3 py-2.5 bg-white flex items-center justify-between gap-2 transition-all ${getSectionGlowBorderClass(
                          draftGlowMode,
                          'border border-slate-300'
                        )}`}
                        style={previewGlowStyle}
                      >
                        <span className="text-xs font-black text-slate-800 truncate">
                          {editingSection.label} · Rahmen-Licht Vorschau
                        </span>
                        <span className="text-[10px] font-mono text-slate-600 shrink-0">
                          {isGlowActive
                            ? `${
                                draftGlowMode === 'custom'
                                  ? styleDraft.borderGlowColor || '#ef4444'
                                  : HERO_GLOW_MODES.find((m) => m.id === draftGlowMode)?.label ||
                                    draftGlowMode
                              } · ${draftGlowPct}%`
                            : 'Aus'}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const targetId = editingSection.id;
                  setStyleDraft({
                    backgroundImage: undefined,
                    backgroundOpacity: 0.3,
                    borderGlowMode: 'none',
                    borderGlowColor: undefined,
                    borderGlowOpacity: 0.75,
                    backgroundPosX: 50,
                    backgroundPosY: 50,
                    backgroundZoom: 1,
                    backgroundColor: undefined,
                    backgroundColorOpacity: 0.3,
                  });
                  onSaveSectionStyle(targetId, undefined);
                  setEditingSection(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Zurücksetzen</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSection(null)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900"
                >
                  Abbrechen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSaveSectionStyle(editingSection.id, styleDraft);
                    setEditingSection(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-red-600 hover:bg-red-500 text-white shadow-xs transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Übernehmen &amp; Speichern</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </SectionBannerContext.Provider>
  );
};

export function useSectionBannerStyle(sectionId: SectionBannerId) {
  const ctx = useContext(SectionBannerContext);
  const style: HeroBannerStyleConfig = ctx
    ? ctx.getEffectiveStyle(sectionId)
    : {
        backgroundOpacity: 0.3,
        borderGlowMode: 'none',
        borderGlowOpacity: 0.75,
        backgroundColorOpacity: 0.3,
      };
  const bgSrc = resolveHeroBackgroundSrc(style.backgroundImage);
  const opacity = Math.max(0.05, Math.min(0.9, style.backgroundOpacity ?? 0.3));
  const glowMode: HeroBorderGlowMode = style.borderGlowMode || 'none';
  const glowOpacity = Math.max(0.05, Math.min(1, style.borderGlowOpacity ?? 0.75));
  const glowContainerStyle = buildGlowContainerStyle(
    glowMode,
    style.borderGlowColor,
    glowOpacity
  );
  const resolvedBgColor = blendHexOverWhite(
    style.backgroundColor,
    style.backgroundColorOpacity ?? 0.3
  );
  const isDarkBg = isDarkHexColor(resolvedBgColor);
  const hasCustomization =
    Boolean(bgSrc) || glowMode !== 'none' || Boolean(resolvedBgColor);

  return {
    canEdit: Boolean(ctx?.canEdit),
    style,
    bgSrc,
    opacity,
    glowMode,
    glowOpacity,
    glowContainerStyle,
    resolvedBgColor,
    isDarkBg,
    hasCustomization,
    openEditor: (label: string) => ctx?.openSectionEditor(sectionId, label),
    getBorderClass: (fallbackClass = 'border border-slate-300') =>
      getSectionGlowBorderClass(glowMode, fallbackClass),
  };
}

export const SectionBannerBackdrop: React.FC<{
  sectionId: SectionBannerId;
  compact?: boolean;
}> = ({ sectionId, compact = false }) => {
  const { style, bgSrc, opacity, glowMode, glowOpacity, isDarkBg } = useSectionBannerStyle(sectionId);
  const posX = Math.max(0, Math.min(100, style.backgroundPosX ?? 50));
  const posY = Math.max(0, Math.min(100, style.backgroundPosY ?? 50));
  const zoom = Math.max(1, Math.min(2.2, style.backgroundZoom ?? 1));
  const bulbCount = compact ? 14 : 18;
  const bulbSizeClass = compact ? 'w-1.5 h-1.5' : 'w-2 h-2';

  return (
    <>
      {bgSrc && (
        <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
          <img
            src={bgSrc}
            alt=""
            aria-hidden="true"
            decoding="async"
            className="w-full h-full object-cover"
            style={{
              opacity,
              objectPosition: `${posX}% ${posY}%`,
              transform: zoom !== 1 ? `scale(${zoom})` : undefined,
              transformOrigin: `${posX}% ${posY}%`,
            }}
          />
          <div
            className={`absolute inset-0 ${
              isDarkBg
                ? 'bg-gradient-to-r from-slate-950/60 via-slate-950/35 to-slate-950/60'
                : 'bg-gradient-to-r from-white/55 via-white/30 to-white/55'
            }`}
          />
        </div>
      )}

      {glowMode === 'christmas' && (
        <div
          className="pointer-events-none select-none"
          aria-hidden="true"
          style={{ opacity: glowOpacity }}
        >
          <div className="absolute top-1 inset-x-3 sm:inset-x-4 flex items-center justify-between z-20">
            {Array.from({ length: bulbCount }).map((_, idx) => {
              const palette = [
                'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.95)]',
                'bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.95)]',
                'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.95)]',
                'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.95)]',
              ];
              return (
                <span
                  key={`${sectionId}-top-bulb-${idx}`}
                  className={`${bulbSizeClass} rounded-full ${palette[idx % palette.length]} ${
                    idx % 2 === 0 ? 'tgh-bulb-a' : 'tgh-bulb-b'
                  }`}
                />
              );
            })}
          </div>
          <div className="absolute bottom-1 inset-x-3 sm:inset-x-4 flex items-center justify-between z-20">
            {Array.from({ length: bulbCount }).map((_, idx) => {
              const palette = [
                'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.95)]',
                'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.95)]',
                'bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.95)]',
                'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.95)]',
              ];
              return (
                <span
                  key={`${sectionId}-bot-bulb-${idx}`}
                  className={`${bulbSizeClass} rounded-full ${palette[idx % palette.length]} ${
                    idx % 2 === 0 ? 'tgh-bulb-b' : 'tgh-bulb-a'
                  }`}
                />
              );
            })}
          </div>
        </div>
      )}
    </>
  );
};

export const SectionBannerEditButton: React.FC<{
  sectionId: SectionBannerId;
  label: string;
  className?: string;
  size?: 'sm' | 'md';
}> = ({ sectionId, label, className = '', size = 'md' }) => {
  const { canEdit, hasCustomization, openEditor } = useSectionBannerStyle(sectionId);
  if (!canEdit) return null;

  const dims = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const iconDims = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        openEditor(label);
      }}
      title={`Hintergrundbild, Transparenz & Beleuchtung für "${label}" anpassen`}
      aria-label={`Hintergrund & Licht für ${label} anpassen`}
      className={`${dims} rounded-full border shadow-xs flex items-center justify-center transition-colors shrink-0 ${
        hasCustomization
          ? 'bg-red-600 text-white border-white hover:bg-red-500'
          : 'bg-white/95 text-slate-700 border-slate-300 hover:text-red-600 hover:border-red-300'
      } ${className}`}
    >
      <Sparkles className={iconDims} />
    </button>
  );
};

export const SectionBannerContainer: React.FC<{
  sectionId: SectionBannerId;
  defaultBorderClass?: string;
  className?: string;
  compact?: boolean;
  as?: 'div' | 'footer';
  designRoot?: string;
  children: React.ReactNode;
}> = ({
  sectionId,
  defaultBorderClass = 'border border-slate-300',
  className = '',
  compact = false,
  as = 'div',
  designRoot,
  children,
}) => {
  const { getBorderClass, glowContainerStyle, resolvedBgColor, isDarkBg } =
    useSectionBannerStyle(sectionId);
  const Tag = as;
  const mergedStyle: React.CSSProperties | undefined =
    resolvedBgColor || glowContainerStyle
      ? {
          ...(glowContainerStyle || {}),
          ...(resolvedBgColor ? { backgroundColor: resolvedBgColor } : {}),
        }
      : undefined;

  return (
    <Tag
      {...(designRoot ? { 'data-design-root': designRoot } : {})}
      {...(isDarkBg ? { 'data-banner-dark': 'true' } : {})}
      style={mergedStyle}
      className={`relative overflow-hidden transition-colors duration-150 ${getBorderClass(
        defaultBorderClass
      )} ${className}`}
    >
      <SectionBannerBackdrop sectionId={sectionId} compact={compact} />
      {children}
    </Tag>
  );
};

