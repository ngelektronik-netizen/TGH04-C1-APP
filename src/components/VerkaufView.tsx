import React, { useState, useMemo, useRef } from 'react';
import {
  ChatMessage,
  Player,
  TeamEvent,
  TeamOfficial,
  UserRole,
  VerkaufListMeta,
  VerkaufMaterialItem,
} from '../types/football';
import type { NavTab } from './Header';
import {
  ShoppingBag,
  MessageSquare,
  Send,
  Check,
  Trash2,
  Shield,
  User,
  Package,
  AlertCircle,
  Calendar,
  Trophy,
  Save,
  Plus,
  List,
  Pencil,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
} from 'lucide-react';
import { SectionBannerContainer, SectionBannerEditButton } from './SectionBannerCustomizer';

interface VerkaufViewProps {
  items: VerkaufMaterialItem[];
  messages: ChatMessage[];
  events: TeamEvent[];
  verkaufMeta: VerkaufListMeta;
  players: Player[];
  officials: TeamOfficial[];
  userRole: UserRole;
  currentUser: string;
  chatSenderName: string;
  onChangeChatSenderName: (name: string) => void;
  onUpdateVerkaufMeta: (meta: VerkaufListMeta) => void;
  onClearAllItems: () => void;
  onAddItem: (material: string, quantity: string, unit: string, creatorName: string) => void;
  onUpdateItem: (itemId: string, updates: Partial<VerkaufMaterialItem>) => void;
  onDeleteItem: (itemId: string) => void;
  onSendMessage: (content: string, senderName: string) => void;
  onDeleteMessage?: (messageId: string) => void;
  onNavigateTab?: (tab: NavTab) => void;
  onOpenLogin?: () => void;
  onManualSave?: () => void;
  isManualSavedSuccess?: boolean;
  materialPresets?: string[];
  onUpdateMaterialPresets?: (nextPresets: string[]) => void;
}

export function sanitizeVerkaufMaterialLabel(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const withoutParens = trimmed
    .replace(/\s*\((?:süt|sut|şeker|seker)\)/gi, '')
    .trim();
  const lower = withoutParens.toLowerCase();
  if (lower === 'süt' || lower === 'sut') return 'Milch';
  if (lower === 'şeker' || lower === 'seker') return 'Zucker';
  return withoutParens;
}

export const DEFAULT_VERKAUF_PRESETS = [
  'Milch',
  'Zucker',
  'Wasser',
  'Kaffee',
  'Brötchen',
  'Würstchen',
  'Kuchen / Gebäck',
  'Pappbecher',
  'Servietten',
  'Ketchup & Senf',
  'Capri-Sun / Saft',
  'Cola / Eistee',
  'Obst',
  'Eiswürfel',
];

const UNIT_PRESETS = [
  'Paket',
  'Karton',
  'Flasche',
  'Stück',
  'Packung',
  'Kiste',
  'Liter',
  'kg',
  'Beutel',
];

type ListFilterMode = 'all' | 'open' | 'claimed';

function formatGermanDateWithDay(dateStr: string): string {
  if (!dateStr) return 'Datum wählen';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('de-DE', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatCompactMatchDate(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('de-DE', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export const VerkaufView: React.FC<VerkaufViewProps> = ({
  items,
  messages,
  events,
  verkaufMeta,
  players,
  officials,
  userRole,
  currentUser,
  chatSenderName,
  onChangeChatSenderName,
  onUpdateVerkaufMeta,
  onClearAllItems,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onSendMessage,
  onDeleteMessage,
  onNavigateTab,
  onOpenLogin,
  onManualSave,
  isManualSavedSuccess,
  materialPresets,
  onUpdateMaterialPresets,
}) => {
  // Form state for Material list
  const [materialInput, setMaterialInput] = useState('');
  const [quantityInput, setQuantityInput] = useState('');
  const [unitInput, setUnitInput] = useState('Paket');
  const [isCustomUnitMode, setIsCustomUnitMode] = useState(false);
  const [itemFormError, setItemFormError] = useState<string | null>(null);
  const [confirmDeleteItemId, setConfirmDeleteItemId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [listFilter, setListFilter] = useState<ListFilterMode>('all');
  const [manualNameRowIds, setManualNameRowIds] = useState<Record<string, boolean>>({});
  const materialInputRef = useRef<HTMLInputElement | null>(null);

  // Editable Schnellauswahl state
  const [isEditingPresets, setIsEditingPresets] = useState(false);
  const [newPresetInput, setNewPresetInput] = useState('');
  const [presetError, setPresetError] = useState<string | null>(null);
  const [draggedPresetIdx, setDraggedPresetIdx] = useState<number | null>(null);

  // Verkaufs-Chat state
  const [chatText, setChatText] = useState('');
  const [chatNameError, setChatNameError] = useState<string | null>(null);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const chatNameInputRef = useRef<HTMLInputElement | null>(null);

  const activePresets = useMemo(() => {
    const rawList = Array.isArray(materialPresets)
      ? materialPresets
      : DEFAULT_VERKAUF_PRESETS;
    const seen = new Set<string>();
    const cleaned: string[] = [];
    for (const entry of rawList) {
      const label = sanitizeVerkaufMaterialLabel(entry);
      if (!label) continue;
      const key = label.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        cleaned.push(label);
      }
    }
    return cleaned;
  }, [materialPresets]);

  const isCustomPresetList = useMemo(() => {
    if (activePresets.length !== DEFAULT_VERKAUF_PRESETS.length) return true;
    return activePresets.some((p, i) => p !== DEFAULT_VERKAUF_PRESETS[i]);
  }, [activePresets]);

  const handleAddPreset = () => {
    if (!onUpdateMaterialPresets) return;
    const label = sanitizeVerkaufMaterialLabel(newPresetInput);
    if (!label) {
      setPresetError('Bitte Artikelnamen eingeben.');
      return;
    }
    if (activePresets.some((p) => p.toLowerCase() === label.toLowerCase())) {
      setPresetError(`„${label}“ ist bereits in der Schnellauswahl.`);
      return;
    }
    setPresetError(null);
    onUpdateMaterialPresets([...activePresets, label]);
    setNewPresetInput('');
  };

  const handleRemovePreset = (idx: number) => {
    if (!onUpdateMaterialPresets) return;
    onUpdateMaterialPresets(activePresets.filter((_, i) => i !== idx));
  };

  const handleMovePreset = (fromIdx: number, toIdx: number) => {
    if (!onUpdateMaterialPresets) return;
    if (
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= activePresets.length ||
      toIdx >= activePresets.length ||
      fromIdx === toIdx
    ) {
      return;
    }
    const next = [...activePresets];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onUpdateMaterialPresets(next);
  };

  const normalizeName = (s: string) => s.toLowerCase().split(' (')[0].trim();
  const isReadOnlyGuest = userRole === 'guest';
  const isStrictAdmin = userRole === 'admin' || userRole === 'admin2';
  const isAdminOrTrainer = isStrictAdmin || userRole === 'trainer';

  const matchEvents = useMemo(
    () =>
      [...events]
        .filter((e) => e.type === 'spiel' || e.type === 'turnier')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [events]
  );

  const selectedMatchDropdownValue = useMemo(() => {
    if (verkaufMeta.matchEventId && matchEvents.some((e) => e.id === verkaufMeta.matchEventId)) {
      return verkaufMeta.matchEventId;
    }
    return 'manual';
  }, [verkaufMeta.matchEventId, matchEvents]);

  const isGenericGuest =
    isReadOnlyGuest ||
    normalizeName(currentUser) === 'gast' ||
    normalizeName(currentUser) === 'gast / spieler';

  // Unique selectable names grouped clearly
  const { playerNames, officialNames, allNameSet } = useMemo(() => {
    const pNames: string[] = [];
    const oNames: string[] = [];
    const seen = new Set<string>();

    players
      .filter((p) => !p.isOffline && p.firstName)
      .sort((a, b) => a.number - b.number)
      .forEach((p) => {
        const label = p.firstName.trim();
        const key = label.toLowerCase();
        if (label && !seen.has(key)) {
          seen.add(key);
          pNames.push(label);
        }
      });

    officials.forEach((o) => {
      const label = (o.name || '').trim();
      const key = label.toLowerCase();
      if (label && !seen.has(key)) {
        seen.add(key);
        oNames.push(label);
      }
    });

    return {
      playerNames: pNames,
      officialNames: oNames,
      allNameSet: new Set([...pNames, ...oNames]),
    };
  }, [players, officials]);

  const flatNameSuggestions = useMemo(() => {
    const list = [...playerNames, ...officialNames];
    const trimmed = chatSenderName.trim();
    if (trimmed && !list.some((n) => n.toLowerCase() === trimmed.toLowerCase())) {
      return [trimmed, ...list];
    }
    return list;
  }, [playerNames, officialNames, chatSenderName]);

  const claimedCount = useMemo(
    () => items.filter((item) => item.isChecked).length,
    [items]
  );
  const openCount = items.length - claimedCount;
  const progressPercent = items.length > 0 ? Math.round((claimedCount / items.length) * 100) : 0;

  const filteredItems = useMemo(() => {
    if (listFilter === 'open') return items.filter((it) => !it.isChecked);
    if (listFilter === 'claimed') return items.filter((it) => it.isChecked);
    return items;
  }, [items, listFilter]);

  const activeSenderDisplay =
    chatSenderName.trim() || (!isGenericGuest ? currentUser.split(' (')[0].trim() : '');

  const handleCreateItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyGuest) {
      onOpenLogin?.();
      return;
    }
    const cleanMat = materialInput.trim();
    if (!cleanMat) {
      setItemFormError('Bitte ein Material aus der Schnellauswahl wählen oder eingeben.');
      materialInputRef.current?.focus();
      return;
    }
    setItemFormError(null);
    const creatorName = activeSenderDisplay || 'Team';
    onAddItem(cleanMat, quantityInput.trim(), unitInput.trim(), creatorName);
    setMaterialInput('');
    setQuantityInput('');
  };

  const handleToggleRoundCheck = (item: VerkaufMaterialItem) => {
    if (isReadOnlyGuest) {
      onOpenLogin?.();
      return;
    }
    const nextChecked = !item.isChecked;
    const nextBroughtBy = nextChecked
      ? item.broughtBy.trim() || activeSenderDisplay
      : item.broughtBy;
    onUpdateItem(item.id, {
      isChecked: nextChecked,
      broughtBy: nextBroughtBy,
    });
  };

  const handleSendVerkaufChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyGuest) {
      onOpenLogin?.();
      return;
    }
    if (!chatText.trim()) return;
    const chosenName = chatSenderName.trim() || (!isGenericGuest ? currentUser.trim() : '');
    if (!chosenName) {
      setChatNameError(
        'Bitte gib zuerst deinen Namen ein, damit jeder sieht, wer im Verkaufs-Chat schreibt.'
      );
      chatNameInputRef.current?.focus();
      return;
    }
    setChatNameError(null);
    onSendMessage(chatText.trim(), chosenName);
    setChatText('');
  };

  return (
    <div className="space-y-6">
      {/* Header Banner + Switcher between Allgemein & Verkauf */}
      <SectionBannerContainer
        sectionId="verkauf"
        defaultBorderClass="border border-slate-300"
        className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm"
      >
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Verkauf &amp; Einkaufsliste
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 mt-0.5 tabular-nums">
                <span className="font-semibold text-emerald-700">
                  {claimedCount} von {items.length} übernommen
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>{openCount} offen</span>
                {verkaufMeta.opponent && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-semibold text-slate-800">{verkaufMeta.opponent}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
            {!isReadOnlyGuest && onManualSave && (
              <button
                type="button"
                onClick={onManualSave}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isManualSavedSuccess
                    ? 'bg-red-700 text-white ring-2 ring-red-300'
                    : 'bg-red-600 hover:bg-red-700 text-white'
                }`}
                title="Verkauf & Einkaufsliste speichern"
              >
                {isManualSavedSuccess ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-white" />
                    <span>Gespeichert</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5 text-white" />
                    <span>Speichern</span>
                  </>
                )}
              </button>
            )}

            <SectionBannerEditButton sectionId="verkauf" label="Verkauf & Einkaufsliste" />
          </div>
        </div>
      </SectionBannerContainer>

      {/* Main 2-Column Layout: Left = Einkaufsliste, Right = Verkaufs-Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (7 cols): Material & Mitbringliste */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
          {/* Header + Progress + Clear List */}
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="space-y-1 flex-1 min-w-[200px]">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-amber-600 shrink-0" />
                <h2 className="text-base sm:text-lg font-black text-slate-900">
                  Einkaufs- &amp; Mitbringliste
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Artikel auswählen oder eintragen, Zuständigkeit festlegen und abhaken.
              </p>
              {items.length > 0 && (
                <div className="pt-1.5 flex items-center gap-3 max-w-sm">
                  <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-slate-600 tabular-nums shrink-0">
                    {progressPercent}% erledigt ({claimedCount}/{items.length})
                  </span>
                </div>
              )}
            </div>

            {isStrictAdmin && items.length > 0 && (
              <div className="shrink-0">
                {!confirmClearAll ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-700 hover:text-rose-700 text-xs font-bold transition-colors cursor-pointer"
                    title="Komplette Einkaufsliste als Admin leeren"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Liste leeren</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1 text-[11px]">
                    <span className="font-bold text-rose-900">Alles löschen?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllItems();
                        setConfirmClearAll(false);
                      }}
                      className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                    >
                      Ja
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer"
                    >
                      Nein
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Match Assignment Strip (Clean single structured block without redundant pills) */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
            {isReadOnlyGuest ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <Trophy className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Spiel gegen: {verkaufMeta.opponent || 'Noch nicht festgelegt'}</span>
                </div>
                <div className="flex items-center gap-1.5 font-semibold text-slate-600 tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <span>{formatGermanDateWithDay(verkaufMeta.date)}</span>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-7 space-y-1">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                      <Trophy className="w-3.5 h-3.5 text-amber-600" />
                      <span>Spieltag / Gegner auswählen</span>
                    </label>
                    <div className="flex flex-col sm:flex-row gap-1.5">
                      <select
                        aria-label="Spiel gegen auswählen"
                        value={selectedMatchDropdownValue}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === 'manual') {
                            onUpdateVerkaufMeta({
                              ...verkaufMeta,
                              matchEventId: 'manual',
                            });
                            return;
                          }
                          const ev = matchEvents.find((m) => m.id === val);
                          if (ev) {
                            onUpdateVerkaufMeta({
                              matchEventId: ev.id,
                              opponent: ev.opponent || ev.title,
                              date: ev.date,
                            });
                          }
                        }}
                        className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-500 cursor-pointer"
                      >
                        <option value="manual">Manuelles Spiel / Event</option>
                        {matchEvents.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            {ev.opponent || ev.title} ({formatCompactMatchDate(ev.date)})
                          </option>
                        ))}
                      </select>
                      {selectedMatchDropdownValue === 'manual' && (
                        <input
                          type="text"
                          value={verkaufMeta.opponent}
                          onChange={(e) =>
                            onUpdateVerkaufMeta({
                              ...verkaufMeta,
                              matchEventId: 'manual',
                              opponent: e.target.value,
                            })
                          }
                          placeholder="Gegner eingeben..."
                          className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-500"
                        />
                      )}
                    </div>
                  </div>

                  <div className="sm:col-span-5 space-y-1">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                      <Calendar className="w-3.5 h-3.5 text-amber-600" />
                      <span>Spiel-Datum</span>
                    </label>
                    <input
                      type="date"
                      aria-label="Spiel-Datum für Verkaufsliste"
                      value={verkaufMeta.date || ''}
                      onChange={(e) =>
                        onUpdateVerkaufMeta({
                          ...verkaufMeta,
                          date: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-500 tabular-nums"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 text-[11px] text-slate-600">
                  <span>
                    Heimspiel-Verkauf:{' '}
                    <strong className="text-slate-900">
                      {verkaufMeta.opponent || 'Noch kein Gegner gewählt'}
                    </strong>
                  </span>
                  <span className="font-semibold text-slate-700 tabular-nums">
                    {formatGermanDateWithDay(verkaufMeta.date)}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Add Material Form (Clean Quick-Pick Presets + Sleek 1-Line Form) */}
          {isReadOnlyGuest ? (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="text-amber-950">
                <strong className="font-bold block">Nur Lesezugriff (Gast-Modus)</strong>
                <span className="text-[11px] text-amber-800">
                  Zum Eintragen oder Übernehmen bitte mit deinem Spieler-/Eltern-Login anmelden.
                </span>
              </div>
              {onOpenLogin && (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Login öffnen →
                </button>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleCreateItem}
              className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Neuen Artikel hinzufügen
                  </span>
                  <span className="hidden sm:inline text-[11px] text-slate-400">
                    Schnellauswahl klicken oder frei eingeben
                  </span>
                </div>
                {onUpdateMaterialPresets && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingPresets((prev) => !prev);
                      setPresetError(null);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      isEditingPresets
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                    title="Schnellauswahl hinzufügen, entfernen oder sortieren"
                  >
                    {isEditingPresets ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Fertig</span>
                      </>
                    ) : (
                      <>
                        <Pencil className="w-3 h-3" />
                        <span>Anpassen</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Preset Quick-Pick Strip (Normal vs. Customize Mode) */}
              {isEditingPresets && onUpdateMaterialPresets ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700">
                      Schnellauswahl bearbeiten ({activePresets.length} Artikel · Ziehen oder ←/→ zum Sortieren)
                    </span>
                    {isCustomPresetList && (
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateMaterialPresets(DEFAULT_VERKAUF_PRESETS);
                          setPresetError(null);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-slate-700 hover:text-rose-700 text-[10px] font-bold cursor-pointer"
                        title="Standard-Artikel wiederherstellen"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Standard</span>
                      </button>
                    )}
                  </div>

                  {activePresets.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      Keine Artikel in der Schnellauswahl. Unten einen neuen Artikel hinzufügen.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activePresets.map((preset, idx) => (
                        <div
                          key={`${preset}-${idx}`}
                          draggable
                          onDragStart={(e) => {
                            setDraggedPresetIdx(idx);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (draggedPresetIdx !== null && draggedPresetIdx !== idx) {
                              handleMovePreset(draggedPresetIdx, idx);
                            }
                            setDraggedPresetIdx(null);
                          }}
                          onDragEnd={() => setDraggedPresetIdx(null)}
                          className={`inline-flex items-center gap-1 pl-1.5 pr-1 py-1 rounded-lg border bg-white text-[11px] font-semibold text-slate-800 select-none cursor-grab active:cursor-grabbing ${
                            draggedPresetIdx === idx ? 'opacity-45 border-amber-400' : 'border-slate-300'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMovePreset(idx, idx - 1)}
                            title="Nach links verschieben"
                            className="p-0.5 rounded hover:bg-slate-100 text-slate-500 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                          >
                            <ChevronLeft className="w-3 h-3" />
                          </button>
                          <span className="px-0.5">{preset}</span>
                          <button
                            type="button"
                            disabled={idx === activePresets.length - 1}
                            onClick={() => handleMovePreset(idx, idx + 1)}
                            title="Nach rechts verschieben"
                            className="p-0.5 rounded hover:bg-slate-100 text-slate-500 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                          >
                            <ChevronRight className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemovePreset(idx)}
                            title={`${preset} entfernen`}
                            className="p-0.5 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <input
                      type="text"
                      value={newPresetInput}
                      onChange={(e) => {
                        setNewPresetInput(e.target.value);
                        if (presetError) setPresetError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddPreset();
                        }
                      }}
                      placeholder="Neuen Schnellauswahl-Artikel hinzufügen..."
                      className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddPreset}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Hinzufügen</span>
                    </button>
                  </div>
                  {presetError && (
                    <p className="text-[11px] font-semibold text-rose-700">{presetError}</p>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {activePresets.length === 0 ? (
                    <span className="text-[11px] text-slate-400">
                      Keine Schnellauswahl vorhanden — über „Anpassen“ hinzufügen.
                    </span>
                  ) : (
                    activePresets.map((preset) => {
                      const isSelected =
                        materialInput.trim().toLowerCase() === preset.toLowerCase();
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setMaterialInput(preset);
                            if (itemFormError) setItemFormError(null);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          {preset}
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {itemFormError && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{itemFormError}</span>
                </div>
              )}

              {/* Clean Single-Row Input Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                <div className="sm:col-span-5 space-y-1">
                  <label
                    htmlFor="verkauf-material-input"
                    className="block text-[11px] font-bold text-slate-600"
                  >
                    Artikel *
                  </label>
                  <input
                    id="verkauf-material-input"
                    ref={materialInputRef}
                    type="text"
                    list="verkauf-material-datalist"
                    value={materialInput}
                    onChange={(e) => {
                      setMaterialInput(e.target.value);
                      if (itemFormError) setItemFormError(null);
                    }}
                    placeholder="z.B. Milch, Kaffee, Brötchen..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-500"
                  />
                  <datalist id="verkauf-material-datalist">
                    {activePresets.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label
                    htmlFor="verkauf-menge-input"
                    className="block text-[11px] font-bold text-slate-600"
                  >
                    Menge
                  </label>
                  <input
                    id="verkauf-menge-input"
                    type="text"
                    value={quantityInput}
                    onChange={(e) => setQuantityInput(e.target.value)}
                    placeholder="z.B. 5"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-500 tabular-nums"
                  />
                </div>

                <div className="sm:col-span-3 space-y-1">
                  <label
                    htmlFor="verkauf-einheit-input"
                    className="block text-[11px] font-bold text-slate-600"
                  >
                    Einheit
                  </label>
                  {isCustomUnitMode ? (
                    <div className="flex items-center gap-1">
                      <input
                        id="verkauf-einheit-input"
                        type="text"
                        value={unitInput}
                        onChange={(e) => setUnitInput(e.target.value)}
                        placeholder="Eigene Einheit..."
                        className="w-full min-w-0 px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomUnitMode(false);
                          if (!UNIT_PRESETS.includes(unitInput)) setUnitInput('Paket');
                        }}
                        title="Zur Standard-Auswahl"
                        className="p-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-600 shrink-0 cursor-pointer"
                      >
                        <List className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <select
                      id="verkauf-einheit-input"
                      aria-label="Einheit auswählen"
                      value={UNIT_PRESETS.includes(unitInput) ? unitInput : '__custom__'}
                      onChange={(e) => {
                        if (e.target.value === '__custom__') {
                          setIsCustomUnitMode(true);
                          setUnitInput('');
                        } else {
                          setUnitInput(e.target.value);
                        }
                      }}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-500 cursor-pointer"
                    >
                      {UNIT_PRESETS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                      <option value="__custom__">+ Eigene Einheit...</option>
                    </select>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Hinzufügen</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Filter Strip + Checklist Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setListFilter('all')}
                  className={`px-3 py-1 text-xs font-bold rounded-md transition-colors tabular-nums cursor-pointer ${
                    listFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Alle ({items.length})
                </button>
                <button
                  type="button"
                  onClick={() => setListFilter('open')}
                  className={`px-3 py-1 text-xs font-bold rounded-md transition-colors tabular-nums cursor-pointer ${
                    listFilter === 'open'
                      ? 'bg-white text-amber-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Offen ({openCount})
                </button>
                <button
                  type="button"
                  onClick={() => setListFilter('claimed')}
                  className={`px-3 py-1 text-xs font-bold rounded-md transition-colors tabular-nums cursor-pointer ${
                    listFilter === 'claimed'
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Übernommen ({claimedCount})
                </button>
              </div>

              {!isReadOnlyGuest && activeSenderDisplay && (
                <span className="text-[11px] text-slate-500">
                  Schnellübernahme als:{' '}
                  <strong className="text-slate-800">{activeSenderDisplay}</strong>
                </span>
              )}
            </div>

            {items.length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                Noch keine Artikel auf der Einkaufsliste. Oben einen Artikel auswählen oder eintippen und auf{' '}
                <strong>Hinzufügen</strong> klicken.
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-500">
                Keine Einträge in diesem Filter ({listFilter === 'open' ? 'Offen' : 'Übernommen'}).
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
                {/* Desktop Column Header */}
                <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-4 py-2.5 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <div className="col-span-5">Artikel</div>
                  <div className="col-span-2">Menge</div>
                  <div className="col-span-5">Zuständig / Auswahl</div>
                </div>

                {filteredItems.map((item) => {
                  const mengeDisplay = [item.quantity, item.unit].filter(Boolean).join(' ') || '—';
                  const canDelete =
                    isAdminOrTrainer ||
                    (item.createdBy &&
                      activeSenderDisplay &&
                      normalizeName(item.createdBy) === normalizeName(activeSenderDisplay));
                  const isConfirming = confirmDeleteItemId === item.id;
                  const trimmedBroughtBy = (item.broughtBy || '').trim();
                  const isKnownMemberName = Boolean(
                    trimmedBroughtBy && allNameSet.has(trimmedBroughtBy)
                  );
                  const isManualInputRow =
                    Boolean(manualNameRowIds[item.id]) ||
                    (Boolean(trimmedBroughtBy) && !isKnownMemberName);

                  return (
                    <div
                      key={item.id}
                      className={`px-3.5 sm:px-4 py-3 transition-colors ${
                        item.isChecked
                          ? 'bg-emerald-50/45 hover:bg-emerald-50/70'
                          : 'bg-white hover:bg-slate-50/80'
                      }`}
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3 items-center">
                        {/* Check + Article Name */}
                        <div className="sm:col-span-5 flex items-center justify-between gap-2.5 min-w-0">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => handleToggleRoundCheck(item)}
                              aria-label={
                                item.isChecked
                                  ? `${item.material} abwählen`
                                  : `${item.material} übernehmen`
                              }
                              title={
                                isReadOnlyGuest
                                  ? 'Nur mit Spieler-/Eltern-Login änderbar'
                                  : item.isChecked
                                  ? 'Übernommen (Klicken zum Zurücksetzen)'
                                  : 'Klicken zum Übernehmen'
                              }
                              className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                item.isChecked
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-white border-slate-300 hover:border-emerald-500 text-transparent'
                              } ${isReadOnlyGuest ? 'opacity-65 cursor-not-allowed' : ''}`}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </button>

                            <div className="min-w-0">
                              <span
                                className={`text-sm font-bold block truncate ${
                                  item.isChecked ? 'text-emerald-950' : 'text-slate-900'
                                }`}
                              >
                                {sanitizeVerkaufMaterialLabel(item.material)}
                              </span>
                              <span className="text-[11px] text-slate-500 block truncate">
                                {item.isChecked
                                  ? trimmedBroughtBy
                                    ? `Übernommen von ${trimmedBroughtBy}`
                                    : 'Übernommen'
                                  : 'Noch offen'}
                              </span>
                            </div>
                          </div>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteItemId((prev) =>
                                  prev === item.id ? null : item.id
                                )
                              }
                              className="sm:hidden p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                              title="Eintrag löschen"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Quantity */}
                        <div className="sm:col-span-2 flex items-center pl-8 sm:pl-0">
                          <span className="text-xs font-bold text-slate-800 bg-slate-100 border border-slate-200/80 px-2.5 py-1 rounded-lg tabular-nums">
                            {mengeDisplay}
                          </span>
                        </div>

                        {/* Person Assignment (Clean unified Dropdown OR Full-Width Manual Input) + Delete */}
                        <div className="sm:col-span-5 flex items-center gap-1.5 pl-8 sm:pl-0">
                          <div className="flex-1 min-w-0">
                            {isReadOnlyGuest ? (
                              <span className="text-xs font-semibold text-slate-700 block truncate">
                                {trimmedBroughtBy ? trimmedBroughtBy : 'Noch offen'}
                              </span>
                            ) : isManualInputRow ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={item.broughtBy}
                                  onChange={(e) =>
                                    onUpdateItem(item.id, {
                                      broughtBy: e.target.value,
                                      isChecked: Boolean(e.target.value.trim()),
                                    })
                                  }
                                  placeholder="Name eingeben..."
                                  className="w-full min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setManualNameRowIds((prev) => {
                                      const next = { ...prev };
                                      delete next[item.id];
                                      return next;
                                    })
                                  }
                                  title="Zur Kader-Auswahl wechseln"
                                  className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 shrink-0 cursor-pointer"
                                >
                                  <List className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1">
                                <select
                                  aria-label={`Person für ${item.material} auswählen`}
                                  value={isKnownMemberName ? trimmedBroughtBy : ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === '__manual__') {
                                      setManualNameRowIds((prev) => ({
                                        ...prev,
                                        [item.id]: true,
                                      }));
                                      return;
                                    }
                                    if (!val) {
                                      onUpdateItem(item.id, {
                                        broughtBy: '',
                                        isChecked: false,
                                      });
                                      return;
                                    }
                                    onUpdateItem(item.id, {
                                      broughtBy: val,
                                      isChecked: true,
                                    });
                                  }}
                                  className={`w-full min-w-0 px-2.5 py-1.5 rounded-lg border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer ${
                                    item.isChecked
                                      ? 'border-emerald-300 bg-white text-emerald-950'
                                      : 'border-slate-300 bg-white text-slate-700'
                                  }`}
                                >
                                  <option value="">Person wählen...</option>
                                  {playerNames.length > 0 && (
                                    <optgroup label="Spieler & Familien">
                                      {playerNames.map((n) => (
                                        <option key={`p-${n}`} value={n}>
                                          {n}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                  {officialNames.length > 0 && (
                                    <optgroup label="Trainerteam">
                                      {officialNames.map((n) => (
                                        <option key={`o-${n}`} value={n}>
                                          {n}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                  <option value="__manual__">Freien Namen eingeben...</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setManualNameRowIds((prev) => ({
                                      ...prev,
                                      [item.id]: true,
                                    }))
                                  }
                                  title="Freien Namen eingeben"
                                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-800 shrink-0 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteItemId((prev) =>
                                  prev === item.id ? null : item.id
                                )
                              }
                              className="hidden sm:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                              title="Eintrag löschen"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isConfirming && (
                        <div className="mt-2.5 pt-2 border-t border-rose-200 flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-rose-800">
                            &bdquo;{sanitizeVerkaufMaterialLabel(item.material)}&ldquo; entfernen?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteItem(item.id);
                                setConfirmDeleteItemId(null);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                            >
                              Ja, löschen
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteItemId(null)}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                            >
                              Abbrechen
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (5 cols): Verkaufs-Chat */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col h-[640px]">
          <div className="pb-3.5 border-b border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-amber-600" />
                <div>
                  <h2 className="text-base font-black text-slate-900">Verkaufs-Chat</h2>
                  <p className="text-[11px] text-slate-500">
                    Absprachen für Stand &amp; Schichtplanung
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-slate-500 tabular-nums">
                {messages.length} {messages.length === 1 ? 'Nachricht' : 'Nachrichten'}
              </span>
            </div>

            {/* Required Sender Name Bar (Hidden for Read-Only Guest) */}
            {!isReadOnlyGuest && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <label
                  htmlFor="verkauf-chat-name"
                  className="block text-[11px] font-bold text-slate-700"
                >
                  Absendername für Chat &amp; Übernahme *
                </label>
                <div className="grid grid-cols-12 gap-1.5">
                  <select
                    aria-label="Name aus Liste wählen"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        onChangeChatSenderName(e.target.value);
                        setChatNameError(null);
                      }
                    }}
                    className="col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer"
                  >
                    <option value="">Auswählen...</option>
                    {flatNameSuggestions.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                  <input
                    id="verkauf-chat-name"
                    ref={chatNameInputRef}
                    type="text"
                    value={chatSenderName}
                    onChange={(e) => {
                      onChangeChatSenderName(e.target.value);
                      if (chatNameError) setChatNameError(null);
                    }}
                    placeholder={
                      !isGenericGuest
                        ? currentUser
                        : 'Name eingeben (z.B. Ole)...'
                    }
                    className="col-span-7 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                </div>
                {chatNameError && (
                  <p className="text-[11px] font-semibold text-rose-700">{chatNameError}</p>
                )}
              </div>
            )}
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto space-y-3.5 py-3.5 pr-1 scrollbar-thin">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
                <MessageSquare className="w-8 h-8 text-slate-300 mb-2" />
                <p className="text-xs font-bold text-slate-600">
                  Noch keine Verkaufs-Nachrichten
                </p>
                <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
                  Namen oben eintragen und z.B. absprechen, wer wann am Verkaufsstand hilft.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isAdminMsg = msg.authorRole === 'Admin';
                const isMe =
                  Boolean(activeSenderDisplay) &&
                  normalizeName(msg.authorName) === normalizeName(activeSenderDisplay);
                const canDeleteMsg = Boolean(onDeleteMessage && (isAdminOrTrainer || isMe));
                const isConfirming = confirmDeleteMsgId === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] mb-1 px-1">
                      <span className="font-bold text-slate-800 flex items-center gap-1">
                        {isAdminMsg ? (
                          <Shield className="w-3 h-3 text-red-600" />
                        ) : (
                          <User className="w-3 h-3 text-amber-600" />
                        )}
                        {msg.authorName}
                      </span>
                      <span className="text-slate-400 text-[10px] font-mono tabular-nums">
                        {msg.timestamp}
                      </span>
                      {canDeleteMsg && !isConfirming && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMsgId(msg.id)}
                          className="p-0.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Nachricht löschen"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {isConfirming && onDeleteMessage && (
                      <div className="mb-1 px-2 py-1 rounded-lg bg-rose-50 border border-rose-200 flex items-center gap-1.5 text-[10px] font-bold">
                        <span className="text-rose-900">Löschen?</span>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteMessage(msg.id);
                            setConfirmDeleteMsgId(null);
                          }}
                          className="px-2 py-0.5 rounded bg-rose-600 text-white cursor-pointer"
                        >
                          Ja
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMsgId(null)}
                          className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 cursor-pointer"
                        >
                          Nein
                        </button>
                      </div>
                    )}

                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        isMe
                          ? 'bg-amber-600 text-white rounded-tr-none font-medium'
                          : 'bg-slate-50 text-slate-800 border border-slate-200 rounded-tl-none font-medium'
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Send Message Input */}
          {isReadOnlyGuest ? (
            <div className="pt-3 border-t border-slate-200">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-amber-900">
                  Nur Lesezugriff (Gast) — Login nötig zum Schreiben.
                </span>
                {onOpenLogin && (
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                  >
                    Anmelden
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSendVerkaufChat}
              className="pt-3 border-t border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                required
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Nachricht zum Verkauf schreiben..."
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
              >
                <span>Senden</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
