import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Palette,
  Undo2,
  RotateCcw,
  Save,
  X,
  Move,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Check,
  Minimize2,
  Maximize2,
  MousePointerClick,
  Layers,
  Trash2,
  Type,
  Box,
} from 'lucide-react';
import {
  UiCustomDesignConfig,
  UiElementStyle,
  UiPageThemeConfig,
  UiHeroButtonId,
  UiQuickCardId,
} from '../types/football';
import { NavTab } from './Header';

interface DesignStudioProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: NavTab;
  savedDesign?: UiCustomDesignConfig;
  onSaveDesign: (design: UiCustomDesignConfig) => void;
  onDraftPreviewChange?: (draft: UiCustomDesignConfig | null) => void;
  canEdit: boolean;
}

const TAB_LABELS: Record<NavTab, string> = {
  uebersicht: 'Übersicht',
  kalender: 'Kalender',
  nominierung: 'Nominierung',
  kader: 'Kader',
  kasse: 'Mannschaftskasse',
  trikotwaesche: 'Wäsche',
  fahrgemeinschaft: 'Fahrgemeinschaft',
  galerie: 'Galerie',
  verkauf: 'Verkauf',
  verantwortliche: 'Statistiken',
  taktik: 'Taktiktafel',
};

const BG_COLOR_SWATCHES = [
  { label: 'Weiß', value: '#ffffff' },
  { label: 'Hellgrau', value: '#f1f5f9' },
  { label: 'Eisblau', value: '#eff6ff' },
  { label: 'Blau', value: '#2563eb' },
  { label: 'Hellgrün', value: '#d1fae5' },
  { label: 'Smaragd', value: '#059669' },
  { label: 'Rot', value: '#dc2626' },
  { label: 'Hellrot', value: '#fee2e2' },
  { label: 'Bernstein', value: '#f59e0b' },
  { label: 'Hellgelb', value: '#fef3c7' },
  { label: 'Violett', value: '#7c3aed' },
  { label: 'Dunkelgrau', value: '#334155' },
  { label: 'Schwarz', value: '#0f172a' },
];

const TEXT_COLOR_SWATCHES = [
  { label: 'Dunkel', value: '#0f172a' },
  { label: 'Weiß', value: '#ffffff' },
  { label: 'Grau', value: '#475569' },
  { label: 'Rot', value: '#dc2626' },
  { label: 'Smaragd', value: '#047857' },
  { label: 'Blau', value: '#1d4ed8' },
  { label: 'Bernstein', value: '#b45309' },
  { label: 'Violett', value: '#6d28d9' },
];

const BORDER_COLOR_SWATCHES = [
  { label: 'Grau', value: '#cbd5e1' },
  { label: 'Rot', value: '#dc2626' },
  { label: 'Smaragd', value: '#10b981' },
  { label: 'Blau', value: '#3b82f6' },
  { label: 'Bernstein', value: '#f59e0b' },
  { label: 'Violett', value: '#8b5cf6' },
  { label: 'Schwarz', value: '#0f172a' },
  { label: 'Transparent', value: 'transparent' },
];

const PAGE_BG_SWATCHES = [
  { label: 'Standard', value: '#d9e0ea' },
  { label: 'Hellweiß', value: '#f8fafc' },
  { label: 'Soft-Grau', value: '#e2e8f0' },
  { label: 'Eisblau', value: '#dbeafe' },
  { label: 'Mint', value: '#d1fae5' },
  { label: 'Warm-Sand', value: '#fef3c7' },
  { label: 'Rosé', value: '#ffe4e6' },
  { label: 'Schiefer', value: '#1e293b' },
  { label: 'Dunkel', value: '#0f172a' },
];

const DEFAULT_HERO_ORDER: UiHeroButtonId[] = ['club', 'edit', 'save'];
const DEFAULT_CARD_ORDER: UiQuickCardId[] = [
  'kalender',
  'kader',
  'verantwortliche',
  'kasse',
  'fahrgemeinschaft',
  'trikotwaesche',
  'galerie',
  'verkauf',
];

function sanitizeColor(val?: string): string | null {
  if (!val) return null;
  if (val === 'transparent') return 'transparent';
  if (/^#[0-9a-fA-F]{3,8}$/.test(val.trim())) return val.trim();
  return null;
}

function clampNum(val: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function escapeAttrValue(val: string): string {
  return val.replace(/["\\]/g, '\\$&');
}

function describeElement(el: HTMLElement): string {
  const designId = el.getAttribute('data-design-id');
  if (designId) {
    if (designId.startsWith('hero-btn-')) return `Oberer Button`;
    if (designId.startsWith('quick-card-')) return `Bereichs-Kachel`;
    if (designId.startsWith('kader-photo-')) return `Spieler-Foto / Rahmen`;
    if (designId.startsWith('kader-card-')) return `Spieler-Profilkarte`;
    if (designId === 'app-header') return `Kopfzeile`;
    if (designId === 'app-footer') return `Fußzeile`;
  }
  const tag = el.tagName.toLowerCase();
  const rawText = (el.innerText || el.getAttribute('title') || el.getAttribute('aria-label') || '')
    .replace(/\s+/g, ' ')
    .trim();
  const shortText = rawText.length > 26 ? `${rawText.slice(0, 26)}…` : rawText;

  if (tag === 'button' || el.getAttribute('role') === 'button') {
    return shortText ? `Button: "${shortText}"` : 'Button';
  }
  if (tag === 'a') {
    return shortText ? `Link: "${shortText}"` : 'Link';
  }
  if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
    return shortText ? `Überschrift: "${shortText}"` : 'Überschrift';
  }
  if (tag === 'table') return 'Tabelle';
  if (tag === 'input' || tag === 'select' || tag === 'textarea') return 'Eingabefeld';
  if (tag === 'span') return shortText ? `Label: "${shortText}"` : 'Text-Label';
  return shortText ? `Bereich: "${shortText}"` : 'Bereich / Box';
}

function pickBestTargetElement(rawTarget: EventTarget | null): HTMLElement | null {
  if (!(rawTarget instanceof HTMLElement)) return null;
  if (
    rawTarget.closest('[data-design-studio="true"]') ||
    rawTarget.closest('[data-design-allow-nav="true"]') ||
    rawTarget.closest('nav[aria-label="Hauptnavigation"]')
  ) {
    return null;
  }

  const scopeRoot =
    rawTarget.closest('[data-design-scope]') ||
    rawTarget.closest('[data-design-root="header"]') ||
    rawTarget.closest('[data-design-root="footer-actions"]') ||
    rawTarget.closest('[data-design-root="footer"]');
  if (!scopeRoot) return null;

  // Prefer closest meaningful interactive or card container if target is a decorative icon/path/text inside a button or card
  const directDesignEl = rawTarget.closest('[data-design-id]');
  if (directDesignEl instanceof HTMLElement && scopeRoot.contains(directDesignEl)) {
    const insideButton = rawTarget.closest('button, a, [role="button"]');
    if (insideButton instanceof HTMLElement && directDesignEl.contains(insideButton) && insideButton !== directDesignEl) {
      return insideButton;
    }
    return directDesignEl;
  }

  const closestBtnOrRole = rawTarget.closest('button, a, [role="button"], input, select, textarea');
  if (closestBtnOrRole instanceof HTMLElement && scopeRoot.contains(closestBtnOrRole)) {
    return closestBtnOrRole;
  }

  // Avoid selecting SVG internals; climb to SVG or parent
  if (rawTarget.closest('svg')) {
    const svgParent = rawTarget.closest('svg')?.parentElement;
    if (svgParent instanceof HTMLElement && scopeRoot.contains(svgParent)) {
      return svgParent;
    }
  }

  if (rawTarget === scopeRoot) return null;
  return rawTarget;
}

function buildDesignKeyAndSelector(
  el: HTMLElement,
  activeTab: NavTab
): { key: string; scope: string; selector: string; fullCssSelector: string } | null {
  const mainScope = el.closest('[data-design-scope]') as HTMLElement | null;
  const headerScope = el.closest('[data-design-root="header"]') as HTMLElement | null;
  const footerActionsScope = el.closest('[data-design-root="footer-actions"]') as HTMLElement | null;
  const footerScope = el.closest('[data-design-root="footer"]') as HTMLElement | null;

  let scope = activeTab as string;
  let rootEl: HTMLElement | null = mainScope;
  let rootAttrSelector = `[data-design-scope="${escapeAttrValue(activeTab)}"]`;

  if (headerScope) {
    scope = 'global';
    rootEl = headerScope;
    rootAttrSelector = '[data-design-root="header"]';
  } else if (footerActionsScope) {
    scope = 'global';
    rootEl = footerActionsScope;
    rootAttrSelector = '[data-design-root="footer-actions"]';
  } else if (footerScope) {
    scope = 'global';
    rootEl = footerScope;
    rootAttrSelector = '[data-design-root="footer"]';
  }

  if (!rootEl) return null;

  const explicitId = el.getAttribute('data-design-id');
  if (explicitId) {
    const sel = `[data-design-id="${escapeAttrValue(explicitId)}"]`;
    return {
      key: `${scope}::id:${explicitId}`,
      scope,
      selector: sel,
      fullCssSelector: `${rootAttrSelector} ${sel}`,
    };
  }

  const parts: string[] = [];
  let cursor: HTMLElement | null = el;
  let anchorPrefix = rootAttrSelector;

  while (cursor && cursor !== rootEl) {
    const ancestorId = cursor.getAttribute('data-design-id');
    if (ancestorId) {
      anchorPrefix = `${rootAttrSelector} [data-design-id="${escapeAttrValue(ancestorId)}"]`;
      break;
    }
    const parent: HTMLElement | null = cursor.parentElement;
    if (!parent) break;
    const tag = cursor.tagName.toLowerCase();
    const sameTagSiblings = Array.from(parent.children).filter(
      (child) => child.tagName.toLowerCase() === tag
    );
    const index = sameTagSiblings.indexOf(cursor) + 1;
    parts.unshift(`${tag}:nth-of-type(${Math.max(1, index)})`);
    cursor = parent;
  }

  const relSelector = parts.join(' > ');
  if (!relSelector) return null;

  return {
    key: `${scope}::path:${anchorPrefix === rootAttrSelector ? '' : `${anchorPrefix}|`}${relSelector}`,
    scope,
    selector: relSelector,
    fullCssSelector: `${anchorPrefix} > ${relSelector}`,
  };
}

function keyToCssSelector(key: string): { scope: string; cssSelector: string } | null {
  const firstSep = key.indexOf('::');
  if (firstSep === -1) return null;
  const scope = key.slice(0, firstSep);
  const rest = key.slice(firstSep + 2);

  if (rest.startsWith('id:')) {
    const idVal = rest.slice(3);
    const sel = `[data-design-id="${escapeAttrValue(idVal)}"]`;
    if (scope === 'global') {
      return { scope, cssSelector: sel };
    }
    return {
      scope,
      cssSelector: `[data-design-scope="${escapeAttrValue(scope)}"] ${sel}`,
    };
  }

  if (rest.startsWith('path:')) {
    const body = rest.slice(5);
    const pipeIdx = body.indexOf('|');
    if (pipeIdx !== -1) {
      const anchor = body.slice(0, pipeIdx);
      const path = body.slice(pipeIdx + 1);
      return { scope, cssSelector: `${anchor} > ${path}` };
    }
    if (scope === 'global') {
      return { scope, cssSelector: body };
    }
    return {
      scope,
      cssSelector: `[data-design-scope="${escapeAttrValue(scope)}"] > ${body}`,
    };
  }

  return null;
}

function buildStylesheetText(
  design: UiCustomDesignConfig,
  activeTab: NavTab,
  isOpen: boolean
): string {
  const rules: string[] = [];

  // 1. Page & Global Themes
  const globalTheme = design.pageThemes?.global;
  const tabTheme = design.pageThemes?.[activeTab];
  const scopePrefix = `[data-design-scope="${escapeAttrValue(activeTab)}"]`;
  const mergedPageBg = sanitizeColor(tabTheme?.pageBgColor || globalTheme?.pageBgColor);
  const mergedSurfaceBg = sanitizeColor(tabTheme?.surfaceBgColor || globalTheme?.surfaceBgColor);
  const mergedAccent = sanitizeColor(tabTheme?.accentColor || globalTheme?.accentColor);
  const mergedText = sanitizeColor(tabTheme?.textColor || globalTheme?.textColor);
  const mergedFontScale = tabTheme?.fontScalePercent ?? globalTheme?.fontScalePercent;
  const mergedCardBorderWidth = tabTheme?.cardBorderWidth ?? globalTheme?.cardBorderWidth;
  const mergedCardPadding = tabTheme?.cardPaddingPx ?? globalTheme?.cardPaddingPx;
  const mergedCardRadius = tabTheme?.cardBorderRadius ?? globalTheme?.cardBorderRadius;

  if (mergedPageBg) {
    rules.push(
      `[data-design-root="app-shell"] { background-color: ${mergedPageBg} !important; }`
    );
  }
  if (mergedSurfaceBg) {
    rules.push(
      `${scopePrefix} .bg-white { background-color: ${mergedSurfaceBg} !important; }`
    );
  }
  if (mergedAccent) {
    rules.push(
      `${scopePrefix} .bg-red-600 { background-color: ${mergedAccent} !important; border-color: ${mergedAccent} !important; }`,
      `${scopePrefix} .text-red-600 { color: ${mergedAccent} !important; }`
    );
  }
  if (mergedText) {
    rules.push(
      `${scopePrefix} .text-slate-900 { color: ${mergedText} !important; }`
    );
  }
  if (typeof mergedFontScale === 'number' && mergedFontScale !== 100) {
    const f = clampNum(mergedFontScale, 75, 140, 100) / 100;
    const scaleEntries: Array<[string, number]> = [
      ['.text-\\[10px\\]', 10],
      ['.text-\\[11px\\]', 11],
      ['.text-xs', 12],
      ['.text-sm', 14],
      ['.text-base', 16],
      ['.text-lg', 18],
      ['.text-xl', 20],
      ['.text-2xl', 24],
      ['.text-3xl', 30],
      ['.text-4xl', 36],
    ];
    for (const [cls, basePx] of scaleEntries) {
      rules.push(`${scopePrefix} ${cls} { font-size: ${(basePx * f).toFixed(1)}px !important; }`);
    }
  }
  if (
    typeof mergedCardBorderWidth === 'number' ||
    typeof mergedCardPadding === 'number' ||
    (mergedCardRadius && mergedCardRadius !== 'default')
  ) {
    const cardDecls: string[] = [];
    if (typeof mergedCardBorderWidth === 'number') {
      const cbw = clampNum(mergedCardBorderWidth, 0, 10, 1);
      cardDecls.push(`border-width: ${cbw}px !important;`);
      if (cbw > 0) cardDecls.push(`border-style: solid !important;`);
    }
    if (typeof mergedCardPadding === 'number') {
      const cpad = clampNum(mergedCardPadding, 6, 48, 20);
      cardDecls.push(`padding: ${cpad}px !important;`);
    }
    if (mergedCardRadius && mergedCardRadius !== 'default') {
      const cRadMap: Record<string, string> = {
        sharp: '6px',
        soft: '14px',
        rounded: '28px',
      };
      if (cRadMap[mergedCardRadius]) {
        cardDecls.push(`border-radius: ${cRadMap[mergedCardRadius]} !important;`);
      }
    }
    if (cardDecls.length > 0) {
      rules.push(`${scopePrefix} .rounded-3xl { ${cardDecls.join(' ')} }`);
    }
  }

  // 2. Per-Element Styles & Offsets
  const stylesMap = design.elementStyles || {};
  for (const [key, st] of Object.entries(stylesMap)) {
    const parsed = keyToCssSelector(key);
    if (!parsed) continue;
    if (parsed.scope !== 'global' && parsed.scope !== activeTab) continue;

    const decls: string[] = [];
    const bg = sanitizeColor(st.bgColor);
    if (bg) {
      decls.push(`background-color: ${bg} !important; background-image: none !important;`);
    }
    const tc = sanitizeColor(st.textColor);
    if (tc) {
      decls.push(`color: ${tc} !important;`);
    }
    const bc = sanitizeColor(st.borderColor);
    if (bc) {
      decls.push(`border-color: ${bc} !important;`);
      if (bc !== 'transparent') {
        decls.push(`border-style: solid !important;`);
      }
    }
    if (typeof st.borderWidth === 'number' && Number.isFinite(st.borderWidth)) {
      const bw = clampNum(st.borderWidth, 0, 12, 1);
      decls.push(`border-width: ${bw}px !important;`);
      if (bw > 0) {
        decls.push(`border-style: solid !important;`);
      }
    }
    if (st.borderRadius && st.borderRadius !== 'default') {
      const radiusMap: Record<string, string> = {
        sharp: '4px',
        soft: '12px',
        rounded: '24px',
        pill: '9999px',
      };
      if (radiusMap[st.borderRadius]) {
        decls.push(`border-radius: ${radiusMap[st.borderRadius]} !important;`);
      }
    }
    if (st.shadow && st.shadow !== 'default') {
      const shadowMap: Record<string, string> = {
        none: 'none',
        soft: '0 4px 14px rgba(15, 23, 42, 0.10)',
        strong: '0 14px 32px rgba(15, 23, 42, 0.24)',
      };
      if (shadowMap[st.shadow]) {
        decls.push(`box-shadow: ${shadowMap[st.shadow]} !important;`);
      }
    }
    const hasFontSize = typeof st.fontSize === 'number' && Number.isFinite(st.fontSize);
    const fs = hasFontSize ? clampNum(st.fontSize, 9, 48, 14) : null;
    if (fs !== null) {
      decls.push(`font-size: ${fs}px !important; line-height: 1.35 !important;`);
    }
    if (st.fontWeight && st.fontWeight !== 'default') {
      const fwMap: Record<string, string> = {
        normal: '500',
        bold: '700',
        black: '900',
      };
      if (fwMap[st.fontWeight]) {
        decls.push(`font-weight: ${fwMap[st.fontWeight]} !important;`);
      }
    }
    if (typeof st.paddingPx === 'number' && Number.isFinite(st.paddingPx)) {
      const pad = clampNum(st.paddingPx, 0, 48, 12);
      decls.push(`padding: ${pad}px !important;`);
    }
    if (typeof st.boxWidthPx === 'number' && Number.isFinite(st.boxWidthPx)) {
      const bwPx = clampNum(st.boxWidthPx, 24, 1400, 120);
      decls.push(`width: ${bwPx}px !important; max-width: 100% !important;`);
    }
    if (typeof st.boxHeightPx === 'number' && Number.isFinite(st.boxHeightPx)) {
      const bhPx = clampNum(st.boxHeightPx, 20, 900, 120);
      decls.push(`min-height: ${bhPx}px !important;`);
      if (
        key.includes('::id:kader-photo-') ||
        parsed.cssSelector.endsWith('button') ||
        parsed.cssSelector.includes('> button')
      ) {
        decls.push(`height: ${bhPx}px !important;`);
      }
    }
    const ox = clampNum(st.offsetX, -400, 400, 0);
    const oy = clampNum(st.offsetY, -400, 400, 0);
    const sc = clampNum(st.scale, 60, 160, 100);
    const isHeroActionBtn = key.includes('::id:hero-btn-');
    const desktopTranslateRules: string[] = [];

    if (!isHeroActionBtn && (ox !== 0 || oy !== 0)) {
      const scaleDec = (sc / 100).toFixed(2);
      desktopTranslateRules.push(
        `${parsed.cssSelector} { transform: translate(${ox}px, ${oy}px)${sc !== 100 ? ` scale(${scaleDec})` : ''} !important; position: relative !important; z-index: 5 !important; }`
      );
      if (sc !== 100) {
        decls.push(`transform: scale(${scaleDec}) !important;`);
      }
    } else if (sc !== 100) {
      const scaleDec = (sc / 100).toFixed(2);
      decls.push(`transform: scale(${scaleDec}) !important;`);
    }
    if (typeof st.order === 'number' && Number.isFinite(st.order)) {
      decls.push(`order: ${clampNum(st.order, -50, 50, 0)} !important;`);
    }

    if (decls.length > 0) {
      rules.push(`${parsed.cssSelector} { ${decls.join(' ')} }`);
      if (tc) {
        rules.push(
          `${parsed.cssSelector} > span, ${parsed.cssSelector} > strong, ${parsed.cssSelector} > p, ${parsed.cssSelector} > div > span, ${parsed.cssSelector} > div > strong { color: ${tc} !important; }`
        );
      }
      if (fs !== null) {
        rules.push(
          `${parsed.cssSelector} > span, ${parsed.cssSelector} > strong, ${parsed.cssSelector} > p, ${parsed.cssSelector} > a, ${parsed.cssSelector} > label, ${parsed.cssSelector} > h1, ${parsed.cssSelector} > h2, ${parsed.cssSelector} > h3, ${parsed.cssSelector} > div > span, ${parsed.cssSelector} > div > strong, ${parsed.cssSelector} > div > p { font-size: ${fs}px !important; line-height: 1.35 !important; }`
        );
      }
    }
    if (desktopTranslateRules.length > 0) {
      rules.push(`@media (min-width: 1024px) { ${desktopTranslateRules.join(' ')} }`);
    }
  }

  // 3. Interactive Design Mode Visual Outlines
  if (isOpen) {
    rules.push(
      `[data-design-hover="true"] { outline: 2px dashed #2563eb !important; outline-offset: 2px !important; cursor: grab !important; }`,
      `[data-design-selected="true"] { outline: 2px solid #dc2626 !important; outline-offset: 2px !important; }`
    );
  }

  return rules.join('\n');
}

export const DesignStudio: React.FC<DesignStudioProps> = ({
  isOpen,
  onClose,
  activeTab,
  savedDesign,
  onSaveDesign,
  onDraftPreviewChange,
  canEdit,
}) => {
  const [draftDesign, setDraftDesign] = useState<UiCustomDesignConfig>(savedDesign || {});
  const [undoStack, setUndoStack] = useState<UiCustomDesignConfig[]>([]);
  const [studioTab, setStudioTab] = useState<'element' | 'page'>('element');
  const [pageScopeMode, setPageScopeMode] = useState<'current' | 'global'>('current');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedLabel, setSelectedLabel] = useState<string>('');
  const [hoveredLabel, setHoveredLabel] = useState<string>('');
  const [isMinimized, setIsMinimized] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [confirmClosePrompt, setConfirmClosePrompt] = useState(false);

  const selectedElRef = useRef<HTMLElement | null>(null);
  const hoveredElRef = useRef<HTMLElement | null>(null);
  const draftDesignRef = useRef<UiCustomDesignConfig>(draftDesign);
  draftDesignRef.current = draftDesign;

  // Sync draft when savedDesign updates while studio is closed
  useEffect(() => {
    if (!isOpen) {
      setDraftDesign(savedDesign || {});
      setUndoStack([]);
      setSelectedKey(null);
      setSelectedLabel('');
      setConfirmClosePrompt(false);
    }
  }, [isOpen, savedDesign]);

  // Notify parent for Overview native preview (heroButtonOrder, quickCardOrder, etc.)
  useEffect(() => {
    if (onDraftPreviewChange) {
      onDraftPreviewChange(isOpen ? draftDesign : null);
    }
  }, [isOpen, draftDesign, onDraftPreviewChange]);

  const activeDesign = isOpen ? draftDesign : savedDesign || {};
  const hasUnsavedChanges = useMemo(() => {
    if (!isOpen) return false;
    return JSON.stringify(draftDesign || {}) !== JSON.stringify(savedDesign || {});
  }, [isOpen, draftDesign, savedDesign]);

  // Inject dynamic stylesheet cleanly into <head>
  useEffect(() => {
    const styleId = 'tg-design-studio-styles';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    const hasRules =
      isOpen ||
      Boolean(activeDesign?.pageThemes && Object.keys(activeDesign.pageThemes).length > 0) ||
      Boolean(activeDesign?.elementStyles && Object.keys(activeDesign.elementStyles).length > 0);
    if (!hasRules) {
      if (styleEl && styleEl.textContent) {
        styleEl.textContent = '';
      }
      return;
    }
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    const nextCss = buildStylesheetText(activeDesign, activeTab, isOpen);
    if (styleEl.textContent !== nextCss) {
      styleEl.textContent = nextCss;
    }
  }, [activeDesign, activeTab, isOpen]);

  const commitDraft = useCallback((nextDraft: UiCustomDesignConfig) => {
    setUndoStack((prev) => [...prev.slice(-49), draftDesignRef.current]);
    setDraftDesign(nextDraft);
    setConfirmClosePrompt(false);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previousState = prev[prev.length - 1];
      setDraftDesign(previousState);
      return prev.slice(0, -1);
    });
  }, []);

  // Keyboard Ctrl+Z / Cmd+Z Undo while Design Mode is open
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleUndo]);

  // Cleanup DOM highlight attributes when closing or changing tabs
  const clearDomHighlightAttrs = useCallback(() => {
    if (hoveredElRef.current) {
      hoveredElRef.current.removeAttribute('data-design-hover');
      hoveredElRef.current = null;
    }
    if (selectedElRef.current) {
      selectedElRef.current.removeAttribute('data-design-selected');
      selectedElRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearDomHighlightAttrs();
    if (isOpen) {
      setSelectedKey((prev) => (prev === null ? prev : null));
      setSelectedLabel((prev) => (prev === '' ? prev : ''));
      setHoveredLabel((prev) => (prev === '' ? prev : ''));
    }
  }, [activeTab, isOpen, clearDomHighlightAttrs]);

  // Interactive Hover, Click-to-Select, and Drag-to-Move handlers in Capture Phase
  useEffect(() => {
    if (!isOpen || !canEdit) return;

    let dragState: {
      el: HTMLElement;
      key: string;
      label: string;
      startX: number;
      startY: number;
      origOffsetX: number;
      origOffsetY: number;
      preDragDraft: UiCustomDesignConfig;
      moved: boolean;
    } | null = null;

    const handlePointerMove = (e: PointerEvent) => {
      if (dragState) {
        const dx = Math.round(e.clientX - dragState.startX);
        const dy = Math.round(e.clientY - dragState.startY);
        if (!dragState.moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
          dragState.moved = true;
        }
        if (dragState.moved) {
          const nextX = clampNum(dragState.origOffsetX + dx, -400, 400, 0);
          const nextY = clampNum(dragState.origOffsetY + dy, -400, 400, 0);
          const curDraft = draftDesignRef.current;
          const prevElStyle = curDraft.elementStyles?.[dragState.key] || {};
          setDraftDesign({
            ...curDraft,
            elementStyles: {
              ...(curDraft.elementStyles || {}),
              [dragState.key]: {
                ...prevElStyle,
                offsetX: nextX,
                offsetY: nextY,
              },
            },
          });
        }
        return;
      }

      const target = pickBestTargetElement(e.target);
      if (hoveredElRef.current && hoveredElRef.current !== target) {
        hoveredElRef.current.removeAttribute('data-design-hover');
        hoveredElRef.current = null;
      }
      if (target) {
        target.setAttribute('data-design-hover', 'true');
        hoveredElRef.current = target;
        setHoveredLabel(describeElement(target));
      } else {
        setHoveredLabel('');
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const target = pickBestTargetElement(e.target);
      if (!target) return;

      const resolved = buildDesignKeyAndSelector(target, activeTab);
      if (!resolved) return;

      const existingStyle = draftDesignRef.current.elementStyles?.[resolved.key] || {};
      dragState = {
        el: target,
        key: resolved.key,
        label: describeElement(target),
        startX: e.clientX,
        startY: e.clientY,
        origOffsetX: clampNum(existingStyle.offsetX, -400, 400, 0),
        origOffsetY: clampNum(existingStyle.offsetY, -400, 400, 0),
        preDragDraft: draftDesignRef.current,
        moved: false,
      };
    };

    const handlePointerUp = () => {
      if (!dragState) return;
      const finished = dragState;
      dragState = null;

      if (selectedElRef.current && selectedElRef.current !== finished.el) {
        selectedElRef.current.removeAttribute('data-design-selected');
      }
      finished.el.setAttribute('data-design-selected', 'true');
      selectedElRef.current = finished.el;
      setSelectedKey(finished.key);
      setSelectedLabel(finished.label);
      setStudioTab('element');

      if (finished.moved) {
        setUndoStack((prev) => [...prev.slice(-49), finished.preDragDraft]);
      }
    };

    const handleClickCapture = (e: MouseEvent) => {
      const target = pickBestTargetElement(e.target);
      if (!target) return;
      e.preventDefault();
      e.stopPropagation();
    };

    document.addEventListener('pointermove', handlePointerMove, true);
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('pointerup', handlePointerUp, true);
    document.addEventListener('click', handleClickCapture, true);

    return () => {
      document.removeEventListener('pointermove', handlePointerMove, true);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('pointerup', handlePointerUp, true);
      document.removeEventListener('click', handleClickCapture, true);
    };
  }, [isOpen, canEdit, activeTab]);

  if (!isOpen || !canEdit) return null;

  const selectedStyle: UiElementStyle =
    (selectedKey && draftDesign.elementStyles?.[selectedKey]) || {};

  const updateSelectedElementStyle = (patch: Partial<UiElementStyle>) => {
    if (!selectedKey) return;
    const prevElStyle = draftDesign.elementStyles?.[selectedKey] || {};
    const merged: UiElementStyle = { ...prevElStyle, ...patch };
    commitDraft({
      ...draftDesign,
      elementStyles: {
        ...(draftDesign.elementStyles || {}),
        [selectedKey]: merged,
      },
    });
  };

  const resetSelectedElement = () => {
    if (!selectedKey) return;
    const nextStyles = { ...(draftDesign.elementStyles || {}) };
    delete nextStyles[selectedKey];
    commitDraft({
      ...draftDesign,
      elementStyles: nextStyles,
    });
  };

  const reorderSelectedWithSibling = (direction: -1 | 1) => {
    if (!selectedKey) return;

    // 1. Native Hero Buttons order on Übersicht
    if (selectedKey.endsWith('::id:hero-btn-club') || selectedKey.endsWith('::id:hero-btn-edit') || selectedKey.endsWith('::id:hero-btn-save')) {
      const btnId = selectedKey.split('hero-btn-')[1] as UiHeroButtonId;
      const curOrder =
        Array.isArray(draftDesign.heroButtonOrder) && draftDesign.heroButtonOrder.length > 0
          ? [...draftDesign.heroButtonOrder]
          : [...DEFAULT_HERO_ORDER];
      const idx = curOrder.indexOf(btnId);
      const targetIdx = idx + direction;
      if (idx !== -1 && targetIdx >= 0 && targetIdx < curOrder.length) {
        [curOrder[idx], curOrder[targetIdx]] = [curOrder[targetIdx], curOrder[idx]];
        commitDraft({ ...draftDesign, heroButtonOrder: curOrder });
      }
      return;
    }

    // 2. Native Quick Cards order on Übersicht
    if (selectedKey.includes('::id:quick-card-')) {
      const cardId = selectedKey.split('quick-card-')[1] as UiQuickCardId;
      const curOrder =
        Array.isArray(draftDesign.quickCardOrder) &&
        draftDesign.quickCardOrder.length > 0 &&
        draftDesign.quickCardOrder.includes('verkauf')
          ? [...draftDesign.quickCardOrder]
          : [...DEFAULT_CARD_ORDER];
      const idx = curOrder.indexOf(cardId);
      const targetIdx = idx + direction;
      if (idx !== -1 && targetIdx >= 0 && targetIdx < curOrder.length) {
        [curOrder[idx], curOrder[targetIdx]] = [curOrder[targetIdx], curOrder[idx]];
        commitDraft({ ...draftDesign, quickCardOrder: curOrder });
      }
      return;
    }

    // 3. Universal sibling order shift for any flex/grid item on any page
    const nextOrder = clampNum((selectedStyle.order ?? 0) + direction, -50, 50, 0);
    updateSelectedElementStyle({ order: nextOrder });
  };

  const targetPageThemeKey = pageScopeMode === 'global' ? 'global' : activeTab;
  const currentPageTheme: UiPageThemeConfig =
    draftDesign.pageThemes?.[targetPageThemeKey] || {};

  const updatePageTheme = (patch: Partial<UiPageThemeConfig>) => {
    commitDraft({
      ...draftDesign,
      pageThemes: {
        ...(draftDesign.pageThemes || {}),
        [targetPageThemeKey]: {
          ...currentPageTheme,
          ...patch,
        },
      },
    });
  };

  const handleResetCurrentPage = () => {
    const nextElementStyles: Record<string, UiElementStyle> = {};
    for (const [k, v] of Object.entries(draftDesign.elementStyles || {})) {
      if (!k.startsWith(`${activeTab}::`)) {
        nextElementStyles[k] = v;
      }
    }
    const nextPageThemes = { ...(draftDesign.pageThemes || {}) };
    delete nextPageThemes[activeTab];
    commitDraft({
      ...draftDesign,
      elementStyles: nextElementStyles,
      pageThemes: nextPageThemes,
      ...(activeTab === 'uebersicht'
        ? {
            heroButtonOrder: undefined,
            heroButtonColors: undefined,
            heroButtonsAlign: undefined,
            heroButtonsGap: undefined,
            heroButtonsShift: undefined,
            quickCardOrder: undefined,
            quickCardColors: undefined,
          }
        : {}),
    });
  };

  const handleResetAllDesign = () => {
    commitDraft({});
  };

  const handleDiscardUnsaved = () => {
    setDraftDesign(savedDesign || {});
    setUndoStack([]);
    setConfirmClosePrompt(false);
  };

  const handleSave = () => {
    onSaveDesign(draftDesign);
    setUndoStack([]);
    setConfirmClosePrompt(false);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2000);
  };

  const handleAttemptClose = () => {
    if (hasUnsavedChanges) {
      setConfirmClosePrompt(true);
      setIsMinimized(false);
    } else {
      onClose();
    }
  };

  return (
    <div
      data-design-studio="true"
      className="fixed bottom-4 right-4 z-50 w-[min(95vw,440px)] bg-white border-2 border-slate-900 rounded-3xl shadow-2xl overflow-hidden text-xs"
    >
      {/* Top Studio Header Bar */}
      <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Palette className="w-4 h-4 text-red-400 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <strong className="font-black text-xs sm:text-sm truncate">
                Design &amp; Farben Studio
              </strong>
              <span className="px-1.5 py-0.5 rounded bg-red-600 text-[10px] font-bold whitespace-nowrap">
                {TAB_LABELS[activeTab]}
              </span>
            </div>
            <p className="text-[10px] text-slate-300 truncate">
              {hoveredLabel || selectedLabel || 'Beliebiges Element auf der Seite anklicken oder ziehen'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsMinimized((prev) => !prev)}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            title={isMinimized ? 'Editor vergrößern' : 'Editor minimieren'}
          >
            {isMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleAttemptClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            title="Design & Farben schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Primary Action Strip: Undo / Discard / Save */}
      <div className="bg-slate-100 border-b border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold transition-colors disabled:opacity-40"
            title="Letzten Schritt rückgängig machen (Strg+Z)"
          >
            <Undo2 className="w-3.5 h-3.5 text-red-600" />
            <span>Rückgängig{undoStack.length > 0 ? ` (${undoStack.length})` : ''}</span>
          </button>

          {hasUnsavedChanges && (
            <button
              type="button"
              onClick={handleDiscardUnsaved}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 font-bold transition-colors"
              title="Alle ungespeicherten Änderungen rückgängig machen"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Verwerfen</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleSave}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-black shadow-xs transition-all active:scale-95 whitespace-nowrap shrink-0 ${
            justSaved
              ? 'bg-red-700 text-white ring-2 ring-red-300'
              : 'bg-red-600 hover:bg-red-700 text-white'
          }`}
        >
          {justSaved ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Gespeichert! ✓</span>
            </>
          ) : (
            <>
              <Save className="w-3.5 h-3.5" />
              <span>Speichern</span>
            </>
          )}
        </button>
      </div>

      {/* Inline Unsaved Confirmation Prompt when closing */}
      {confirmClosePrompt && (
        <div className="bg-amber-50 border-b border-amber-200 px-3.5 py-2.5 space-y-2">
          <p className="text-[11px] font-bold text-amber-950">
            Änderungen noch nicht gespeichert. Speichern oder rückgängig machen?
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                handleSave();
                onClose();
              }}
              className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white font-black text-[11px]"
            >
              Speichern &amp; Schließen
            </button>
            <button
              type="button"
              onClick={() => {
                handleDiscardUnsaved();
                onClose();
              }}
              className="px-3 py-1 rounded-lg bg-white border border-slate-300 text-slate-800 font-bold text-[11px]"
            >
              Rückgängig &amp; Schließen
            </button>
            <button
              type="button"
              onClick={() => setConfirmClosePrompt(false)}
              className="px-2 py-1 text-slate-600 font-semibold text-[11px]"
            >
              Weiter
            </button>
          </div>
        </div>
      )}

      {/* Body Controls (collapsible) */}
      {!isMinimized && (
        <div className="p-3.5 max-h-[58vh] overflow-y-auto space-y-3.5">
          {/* Mode Tabs: Element vs Whole Page */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
            <button
              type="button"
              onClick={() => setStudioTab('element')}
              className={`py-1.5 px-2.5 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors ${
                studioTab === 'element'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <MousePointerClick className="w-3.5 h-3.5" />
              <span>Einzelnes Element</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioTab('page')}
              className={`py-1.5 px-2.5 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors ${
                studioTab === 'page'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Ganze Seite / Global</span>
            </button>
          </div>

          {studioTab === 'element' ? (
            selectedKey ? (
              <div className="space-y-3.5">
                <div className="bg-red-50 border border-red-200 rounded-2xl p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-red-700 block">
                      Ausgewählt auf {TAB_LABELS[activeTab]}
                    </span>
                    <strong className="text-xs font-black text-slate-900 truncate block">
                      {selectedLabel}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={resetSelectedElement}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-red-100 border border-red-200 text-red-700 text-[11px] font-bold shrink-0"
                    title="Nur dieses Element zurücksetzen"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                {/* 1. Background Color */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-700 text-[11px] uppercase tracking-wider">
                      Hintergrundfarbe
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label className="text-[10px] font-bold text-slate-500 cursor-pointer flex items-center gap-1">
                        <span>Frei:</span>
                        <input
                          type="color"
                          value={sanitizeColor(selectedStyle.bgColor) && selectedStyle.bgColor !== 'transparent' ? selectedStyle.bgColor! : '#ffffff'}
                          onChange={(e) => updateSelectedElementStyle({ bgColor: e.target.value })}
                          className="w-6 h-5 p-0 border border-slate-300 rounded cursor-pointer"
                        />
                      </label>
                      {selectedStyle.bgColor && (
                        <button
                          type="button"
                          onClick={() => updateSelectedElementStyle({ bgColor: undefined })}
                          className="text-[10px] font-bold text-red-600 hover:underline"
                        >
                          Standard
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {BG_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.value}
                        type="button"
                        onClick={() => updateSelectedElementStyle({ bgColor: sw.value })}
                        title={sw.label}
                        className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform ${
                          selectedStyle.bgColor === sw.value
                            ? 'scale-120 ring-2 ring-slate-900'
                            : 'hover:scale-110'
                        }`}
                      >
                        <svg className="w-6 h-6 rounded-full" viewBox="0 0 24 24" aria-hidden="true">
                          <circle cx="12" cy="12" r="10.5" fill={sw.value} stroke="#94a3b8" strokeWidth="1.5" />
                        </svg>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Text Color */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-700 text-[11px] uppercase tracking-wider">
                      Textfarbe
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label className="text-[10px] font-bold text-slate-500 cursor-pointer flex items-center gap-1">
                        <span>Frei:</span>
                        <input
                          type="color"
                          value={sanitizeColor(selectedStyle.textColor) || '#0f172a'}
                          onChange={(e) => updateSelectedElementStyle({ textColor: e.target.value })}
                          className="w-6 h-5 p-0 border border-slate-300 rounded cursor-pointer"
                        />
                      </label>
                      {selectedStyle.textColor && (
                        <button
                          type="button"
                          onClick={() => updateSelectedElementStyle({ textColor: undefined })}
                          className="text-[10px] font-bold text-red-600 hover:underline"
                        >
                          Standard
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {TEXT_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.value}
                        type="button"
                        onClick={() => updateSelectedElementStyle({ textColor: sw.value })}
                        title={sw.label}
                        className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform ${
                          selectedStyle.textColor === sw.value
                            ? 'scale-120 ring-2 ring-slate-900'
                            : 'hover:scale-110'
                        }`}
                      >
                        <svg className="w-6 h-6 rounded-full" viewBox="0 0 24 24" aria-hidden="true">
                          <circle cx="12" cy="12" r="10.5" fill={sw.value} stroke="#94a3b8" strokeWidth="1.5" />
                        </svg>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. Border Color */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-700 text-[11px] uppercase tracking-wider">
                      Rahmenfarbe
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label className="text-[10px] font-bold text-slate-500 cursor-pointer flex items-center gap-1">
                        <span>Frei:</span>
                        <input
                          type="color"
                          value={sanitizeColor(selectedStyle.borderColor) && selectedStyle.borderColor !== 'transparent' ? selectedStyle.borderColor! : '#cbd5e1'}
                          onChange={(e) => updateSelectedElementStyle({ borderColor: e.target.value })}
                          className="w-6 h-5 p-0 border border-slate-300 rounded cursor-pointer"
                        />
                      </label>
                      {selectedStyle.borderColor && (
                        <button
                          type="button"
                          onClick={() => updateSelectedElementStyle({ borderColor: undefined })}
                          className="text-[10px] font-bold text-red-600 hover:underline"
                        >
                          Standard
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {BORDER_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.value}
                        type="button"
                        onClick={() => updateSelectedElementStyle({ borderColor: sw.value })}
                        title={sw.label}
                        className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform ${
                          selectedStyle.borderColor === sw.value
                            ? 'scale-120 ring-2 ring-slate-900'
                            : 'hover:scale-110'
                        }`}
                      >
                        <svg className="w-6 h-6 rounded-full" viewBox="0 0 24 24" aria-hidden="true">
                          <circle
                            cx="12"
                            cy="12"
                            r="10.5"
                            fill={sw.value === 'transparent' ? '#ffffff' : sw.value}
                            stroke={sw.value === 'transparent' ? '#dc2626' : '#64748b'}
                            strokeWidth="1.5"
                            strokeDasharray={sw.value === 'transparent' ? '3 2' : undefined}
                          />
                        </svg>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4. Position (Move X/Y) & Order (Swap Siblings) */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-700 text-[11px] uppercase tracking-wider flex items-center gap-1">
                      <Move className="w-3.5 h-3.5 text-red-600" />
                      <span>Position &amp; Platzierung</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      X: {selectedStyle.offsetX || 0}px · Y: {selectedStyle.offsetY || 0}px
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedElementStyle({
                            offsetX: clampNum((selectedStyle.offsetX || 0) - 8, -400, 400, 0),
                          })
                        }
                        className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300"
                        title="Nach links schieben"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedElementStyle({
                            offsetY: clampNum((selectedStyle.offsetY || 0) - 8, -400, 400, 0),
                          })
                        }
                        className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300"
                        title="Nach oben schieben"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedElementStyle({
                            offsetY: clampNum((selectedStyle.offsetY || 0) + 8, -400, 400, 0),
                          })
                        }
                        className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300"
                        title="Nach unten schieben"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedElementStyle({
                            offsetX: clampNum((selectedStyle.offsetX || 0) + 8, -400, 400, 0),
                          })
                        }
                        className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300"
                        title="Nach rechts schieben"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedElementStyle({ offsetX: 0, offsetY: 0 })}
                        className="px-2 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[10px] font-bold"
                        title="Position auf 0 zurücksetzen"
                      >
                        0,0
                      </button>
                    </div>

                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => reorderSelectedWithSibling(-1)}
                        className="px-2 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[10px] font-bold flex items-center gap-0.5"
                        title="Reihenfolge nach links / oben tauschen"
                      >
                        <ChevronLeft className="w-3 h-3" />
                        <span>Vor</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => reorderSelectedWithSibling(1)}
                        className="px-2 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[10px] font-bold flex items-center gap-0.5"
                        title="Reihenfolge nach rechts / unten tauschen"
                      >
                        <span>Zurück</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Tipp: Du kannst jedes Element auch direkt mit der Maus auf der Seite greifen und verschieben!
                  </p>
                </div>

                {/* 5. Typography Size & Weight */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-700 text-[11px] uppercase tracking-wider flex items-center gap-1">
                      <Type className="w-3.5 h-3.5 text-red-600" />
                      <span>Schriftgröße &amp; Schriftstärke</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono font-bold text-slate-700">
                        {selectedStyle.fontSize ? `${selectedStyle.fontSize} px` : 'Standard'}
                      </span>
                      {selectedStyle.fontSize && (
                        <button
                          type="button"
                          onClick={() => updateSelectedElementStyle({ fontSize: undefined })}
                          className="text-[10px] font-bold text-red-600 hover:underline"
                        >
                          Std
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElementStyle({
                          fontSize: clampNum((selectedStyle.fontSize || 14) - 1, 9, 48, 14),
                        })
                      }
                      className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 font-black"
                      title="Schrift kleiner"
                    >
                      A-
                    </button>
                    <input
                      type="range"
                      min={9}
                      max={48}
                      value={selectedStyle.fontSize || 14}
                      onChange={(e) =>
                        updateSelectedElementStyle({ fontSize: Number(e.target.value) })
                      }
                      className="flex-1 accent-red-600 cursor-pointer"
                      aria-label="Schriftgröße in Pixel"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElementStyle({
                          fontSize: clampNum((selectedStyle.fontSize || 14) + 1, 9, 48, 14),
                        })
                      }
                      className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 font-black"
                      title="Schrift größer"
                    >
                      A+
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {[11, 13, 15, 18, 22, 28].map((px) => (
                      <button
                        key={px}
                        type="button"
                        onClick={() => updateSelectedElementStyle({ fontSize: px })}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold border ${
                          selectedStyle.fontSize === px
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {px}px
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 pt-0.5">
                    <span className="text-[10px] font-bold text-slate-500 mr-1">Stärke:</span>
                    {(
                      [
                        { id: 'default', label: 'Std' },
                        { id: 'normal', label: 'Normal' },
                        { id: 'bold', label: 'Fett' },
                        { id: 'black', label: 'Extra' },
                      ] as const
                    ).map((fw) => (
                      <button
                        key={fw.id}
                        type="button"
                        onClick={() => updateSelectedElementStyle({ fontWeight: fw.id })}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                          (selectedStyle.fontWeight || 'default') === fw.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {fw.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 6. Frame Size: Border Width, Padding, Box Width/Height & Scale */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-700 text-[11px] uppercase tracking-wider flex items-center gap-1">
                      <Box className="w-3.5 h-3.5 text-red-600" />
                      <span>Rahmengröße, Dicke &amp; Abstand</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {selectedStyle.scale || 100}%
                    </span>
                  </div>

                  {/* Border Width */}
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[10px] font-bold text-slate-500 mr-1">Rahmen:</span>
                    <button
                      type="button"
                      onClick={() => updateSelectedElementStyle({ borderWidth: undefined })}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                        selectedStyle.borderWidth === undefined
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      Std
                    </button>
                    {[0, 1, 2, 3, 4, 6].map((bw) => (
                      <button
                        key={bw}
                        type="button"
                        onClick={() => updateSelectedElementStyle({ borderWidth: bw })}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold border ${
                          selectedStyle.borderWidth === bw
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {bw}px
                      </button>
                    ))}
                  </div>

                  {/* Padding */}
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[10px] font-bold text-slate-500 mr-1">Abstand:</span>
                    <button
                      type="button"
                      onClick={() => updateSelectedElementStyle({ paddingPx: undefined })}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                        selectedStyle.paddingPx === undefined
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      Std
                    </button>
                    {[4, 8, 12, 18, 24, 32].map((pad) => (
                      <button
                        key={pad}
                        type="button"
                        onClick={() => updateSelectedElementStyle({ paddingPx: pad })}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold border ${
                          selectedStyle.paddingPx === pad
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {pad}px
                      </button>
                    ))}
                  </div>

                  {/* Width & Height sliders */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-bold text-slate-600">Breite</span>
                        <div className="flex items-center gap-1">
                          <span className="font-mono font-bold text-slate-800">
                            {selectedStyle.boxWidthPx ? `${selectedStyle.boxWidthPx}px` : 'Auto'}
                          </span>
                          {selectedStyle.boxWidthPx && (
                            <button
                              type="button"
                              onClick={() => updateSelectedElementStyle({ boxWidthPx: undefined })}
                              className="text-red-600 font-bold"
                            >
                              Std
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={40}
                        max={700}
                        step={4}
                        value={selectedStyle.boxWidthPx || 200}
                        onChange={(e) =>
                          updateSelectedElementStyle({ boxWidthPx: Number(e.target.value) })
                        }
                        className="w-full accent-red-600 cursor-pointer"
                        aria-label="Rahmenbreite in Pixel"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-bold text-slate-600">Höhe</span>
                        <div className="flex items-center gap-1">
                          <span className="font-mono font-bold text-slate-800">
                            {selectedStyle.boxHeightPx ? `${selectedStyle.boxHeightPx}px` : 'Auto'}
                          </span>
                          {selectedStyle.boxHeightPx && (
                            <button
                              type="button"
                              onClick={() => updateSelectedElementStyle({ boxHeightPx: undefined })}
                              className="text-red-600 font-bold"
                            >
                              Std
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={24}
                        max={520}
                        step={4}
                        value={selectedStyle.boxHeightPx || 120}
                        onChange={(e) =>
                          updateSelectedElementStyle({ boxHeightPx: Number(e.target.value) })
                        }
                        className="w-full accent-red-600 cursor-pointer"
                        aria-label="Rahmenhöhe in Pixel"
                      />
                    </div>
                  </div>

                  {/* Overall Scale % */}
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <span className="text-[10px] font-bold text-slate-500 mr-1">Größe:</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElementStyle({
                          scale: clampNum((selectedStyle.scale || 100) - 5, 60, 160, 100),
                        })
                      }
                      className="px-2 py-0.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 font-black text-[10px]"
                    >
                      −
                    </button>
                    {[75, 90, 100, 115, 130].map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => updateSelectedElementStyle({ scale: sc })}
                        className={`px-1.5 py-0.5 rounded-lg text-[10px] font-mono font-bold border ${
                          (selectedStyle.scale || 100) === sc
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {sc}%
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElementStyle({
                          scale: clampNum((selectedStyle.scale || 100) + 5, 60, 160, 100),
                        })
                      }
                      className="px-2 py-0.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 font-black text-[10px]"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* 7. Corner Radius & Shadow */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="block font-black text-slate-700 text-[10px] uppercase tracking-wider mb-1">
                      Ecken / Form
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { id: 'default', label: 'Std' },
                          { id: 'sharp', label: 'Eckig' },
                          { id: 'soft', label: 'Soft' },
                          { id: 'rounded', label: 'Rund' },
                          { id: 'pill', label: 'Kapsel' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSelectedElementStyle({ borderRadius: opt.id })}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                            (selectedStyle.borderRadius || 'default') === opt.id
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block font-black text-slate-700 text-[10px] uppercase tracking-wider mb-1">
                      Schatten
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { id: 'default', label: 'Std' },
                          { id: 'none', label: 'Flach' },
                          { id: 'soft', label: 'Weich' },
                          { id: 'strong', label: 'Stark' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSelectedElementStyle({ shadow: opt.id })}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                            (selectedStyle.shadow || 'default') === opt.id
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
                <MousePointerClick className="w-7 h-7 text-red-600 mx-auto" />
                <p className="font-black text-slate-900 text-xs">
                  Klicke auf ein beliebiges Element auf &bdquo;{TAB_LABELS[activeTab]}&ldquo;
                </p>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Jeder Button, jede Karte, Überschrift, Tabelle oder Box kann angeklickt, direkt verschoben und farblich angepasst werden. Über das Menü oben kannst du auf jede andere Seite wechseln.
                </p>
              </div>
            )
          ) : (
            <div className="space-y-3.5">
              {/* Current Page vs Global Toggle */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setPageScopeMode('current')}
                  className={`py-1 px-2 rounded-lg text-[11px] font-bold ${
                    pageScopeMode === 'current'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Nur {TAB_LABELS[activeTab]}
                </button>
                <button
                  type="button"
                  onClick={() => setPageScopeMode('global')}
                  className={`py-1 px-2 rounded-lg text-[11px] font-bold ${
                    pageScopeMode === 'global'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Alle Seiten (Global)
                </button>
              </div>

              {/* Page Background */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-black text-slate-700 text-[11px] uppercase tracking-wider">
                    Seiten-Hintergrund
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={sanitizeColor(currentPageTheme.pageBgColor) || '#d9e0ea'}
                      onChange={(e) => updatePageTheme({ pageBgColor: e.target.value })}
                      className="w-6 h-5 p-0 border border-slate-300 rounded cursor-pointer"
                    />
                    {currentPageTheme.pageBgColor && (
                      <button
                        type="button"
                        onClick={() => updatePageTheme({ pageBgColor: undefined })}
                        className="text-[10px] font-bold text-red-600 hover:underline"
                      >
                        Standard
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PAGE_BG_SWATCHES.map((sw) => (
                    <button
                      key={sw.value}
                      type="button"
                      onClick={() => updatePageTheme({ pageBgColor: sw.value })}
                      title={sw.label}
                      className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform ${
                        currentPageTheme.pageBgColor === sw.value
                          ? 'scale-120 ring-2 ring-slate-900'
                          : 'hover:scale-110'
                      }`}
                    >
                      <svg className="w-6 h-6 rounded-full" viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="12" cy="12" r="10.5" fill={sw.value} stroke="#94a3b8" strokeWidth="1.5" />
                      </svg>
                    </button>
                  ))}
                </div>
              </div>

              {/* Card Surfaces Background */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-black text-slate-700 text-[11px] uppercase tracking-wider">
                    Karten- &amp; Boxen-Farbe
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={sanitizeColor(currentPageTheme.surfaceBgColor) || '#ffffff'}
                      onChange={(e) => updatePageTheme({ surfaceBgColor: e.target.value })}
                      className="w-6 h-5 p-0 border border-slate-300 rounded cursor-pointer"
                    />
                    {currentPageTheme.surfaceBgColor && (
                      <button
                        type="button"
                        onClick={() => updatePageTheme({ surfaceBgColor: undefined })}
                        className="text-[10px] font-bold text-red-600 hover:underline"
                      >
                        Standard
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {BG_COLOR_SWATCHES.slice(0, 10).map((sw) => (
                    <button
                      key={sw.value}
                      type="button"
                      onClick={() => updatePageTheme({ surfaceBgColor: sw.value })}
                      title={sw.label}
                      className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform ${
                        currentPageTheme.surfaceBgColor === sw.value
                          ? 'scale-120 ring-2 ring-slate-900'
                          : 'hover:scale-110'
                      }`}
                    >
                      <svg className="w-6 h-6 rounded-full" viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="12" cy="12" r="10.5" fill={sw.value} stroke="#94a3b8" strokeWidth="1.5" />
                      </svg>
                    </button>
                  ))}
                </div>
              </div>

              {/* Accent & Text Color */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-700 text-[10px] uppercase">
                      Akzentfarbe
                    </span>
                    {currentPageTheme.accentColor && (
                      <button
                        type="button"
                        onClick={() => updatePageTheme({ accentColor: undefined })}
                        className="text-[10px] font-bold text-red-600"
                      >
                        Std
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {['#dc2626', '#059669', '#2563eb', '#f59e0b', '#7c3aed', '#0f172a'].map(
                      (col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => updatePageTheme({ accentColor: col })}
                          className={`w-5 h-5 rounded-full flex items-center justify-center ${
                            currentPageTheme.accentColor === col ? 'ring-2 ring-slate-900 scale-115' : ''
                          }`}
                        >
                          <svg className="w-5 h-5 rounded-full" viewBox="0 0 20 20" aria-hidden="true">
                            <circle cx="10" cy="10" r="8.5" fill={col} stroke="#94a3b8" strokeWidth="1.2" />
                          </svg>
                        </button>
                      )
                    )}
                    <input
                      type="color"
                      value={sanitizeColor(currentPageTheme.accentColor) || '#dc2626'}
                      onChange={(e) => updatePageTheme({ accentColor: e.target.value })}
                      className="w-6 h-5 p-0 border border-slate-300 rounded cursor-pointer"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-700 text-[10px] uppercase">
                      Haupt-Textfarbe
                    </span>
                    {currentPageTheme.textColor && (
                      <button
                        type="button"
                        onClick={() => updatePageTheme({ textColor: undefined })}
                        className="text-[10px] font-bold text-red-600"
                      >
                        Std
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {['#0f172a', '#1e293b', '#ffffff', '#dc2626', '#047857', '#1d4ed8'].map(
                      (col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => updatePageTheme({ textColor: col })}
                          className={`w-5 h-5 rounded-full flex items-center justify-center ${
                            currentPageTheme.textColor === col ? 'ring-2 ring-slate-900 scale-115' : ''
                          }`}
                        >
                          <svg className="w-5 h-5 rounded-full" viewBox="0 0 20 20" aria-hidden="true">
                            <circle cx="10" cy="10" r="8.5" fill={col} stroke="#94a3b8" strokeWidth="1.2" />
                          </svg>
                        </button>
                      )
                    )}
                    <input
                      type="color"
                      value={sanitizeColor(currentPageTheme.textColor) || '#0f172a'}
                      onChange={(e) => updatePageTheme({ textColor: e.target.value })}
                      className="w-6 h-5 p-0 border border-slate-300 rounded cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* Page-wide Typography & Card Frame Sizing */}
              <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-700 text-[10px] uppercase">
                      Schriftgröße ({pageScopeMode === 'global' ? 'Alle Seiten' : TAB_LABELS[activeTab]})
                    </span>
                    {currentPageTheme.fontScalePercent && currentPageTheme.fontScalePercent !== 100 && (
                      <button
                        type="button"
                        onClick={() => updatePageTheme({ fontScalePercent: undefined })}
                        className="text-[10px] font-bold text-red-600"
                      >
                        Std
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {[85, 92, 100, 110, 120, 130].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() =>
                          updatePageTheme({ fontScalePercent: pct === 100 ? undefined : pct })
                        }
                        className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border ${
                          (currentPageTheme.fontScalePercent || 100) === pct
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="font-black text-slate-700 text-[10px] uppercase block">
                    Karten-Rahmenstärke &amp; Größe
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updatePageTheme({ cardBorderWidth: undefined })}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                        currentPageTheme.cardBorderWidth === undefined
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      Rahmen Std
                    </button>
                    {[0, 1, 2, 3, 4].map((cbw) => (
                      <button
                        key={cbw}
                        type="button"
                        onClick={() => updatePageTheme({ cardBorderWidth: cbw })}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold border ${
                          currentPageTheme.cardBorderWidth === cbw
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {cbw}px
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <button
                      type="button"
                      onClick={() => updatePageTheme({ cardPaddingPx: undefined })}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                        currentPageTheme.cardPaddingPx === undefined
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      Abstand Std
                    </button>
                    {[
                      { px: 12, label: 'Kompakt' },
                      { px: 20, label: 'Normal' },
                      { px: 28, label: 'Groß' },
                    ].map((opt) => (
                      <button
                        key={opt.px}
                        type="button"
                        onClick={() => updatePageTheme({ cardPaddingPx: opt.px })}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                          currentPageTheme.cardPaddingPx === opt.px
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                    {(
                      [
                        { id: 'default', label: 'Ecken Std' },
                        { id: 'sharp', label: 'Eckig' },
                        { id: 'soft', label: 'Soft' },
                        { id: 'rounded', label: 'Rund' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updatePageTheme({ cardBorderRadius: opt.id })}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                          (currentPageTheme.cardBorderRadius || 'default') === opt.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Reset Page / Reset All */}
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleResetCurrentPage}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-[11px]"
                >
                  {TAB_LABELS[activeTab]} zurücksetzen
                </button>
                <button
                  type="button"
                  onClick={handleResetAllDesign}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 font-bold text-[11px]"
                >
                  Alles auf Standard
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
