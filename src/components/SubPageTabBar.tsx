import React, { useState, useEffect } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Palette,
  RotateCcw,
  X,
} from 'lucide-react';
import { SubPageTabColorId } from '../types/football';

export type SubPageTabTone = 'red' | 'slate' | 'emerald' | 'sky' | 'indigo' | 'amber';

export interface SubPageTabItem<T extends string> {
  id: T;
  label: string;
  icon: React.ReactNode;
  tone?: SubPageTabTone;
  title?: string;
}

export interface RegisterTabColorStyle {
  id: SubPageTabColorId;
  label: string;
  swatchClass: string;
  dotClass: string;
  activeDefaultClass: string;
  activeColoredClass: string;
  inactiveColoredClass: string;
}

export const REGISTER_TAB_COLORS: RegisterTabColorStyle[] = [
  {
    id: 'default',
    label: 'Standard',
    swatchClass: 'bg-white border-slate-400',
    dotClass: 'bg-slate-400',
    activeDefaultClass:
      'bg-white text-slate-900 border-slate-300 border-t-[3px] border-t-slate-700',
    activeColoredClass:
      'bg-white text-slate-900 border-slate-300 border-t-[3px] border-t-slate-700',
    inactiveColoredClass:
      'bg-slate-200/75 hover:bg-white/90 text-slate-700 border-slate-300/80 border-t-[3px] border-t-transparent',
  },
  {
    id: 'red',
    label: 'Rot',
    swatchClass: 'bg-red-600 border-red-700',
    dotClass: 'bg-red-600',
    activeDefaultClass:
      'bg-white text-red-800 border-slate-300 border-t-[3px] border-t-red-600',
    activeColoredClass:
      'bg-gradient-to-b from-red-100/95 via-red-50/80 to-white text-red-950 border-red-300 border-t-[3px] border-t-red-600',
    inactiveColoredClass:
      'bg-red-50/90 hover:bg-red-100 text-red-900 border-red-200 border-t-[3px] border-t-red-400',
  },
  {
    id: 'blue',
    label: 'Blau',
    swatchClass: 'bg-blue-600 border-blue-700',
    dotClass: 'bg-blue-600',
    activeDefaultClass:
      'bg-white text-blue-800 border-slate-300 border-t-[3px] border-t-blue-600',
    activeColoredClass:
      'bg-gradient-to-b from-blue-100/95 via-blue-50/80 to-white text-blue-950 border-blue-300 border-t-[3px] border-t-blue-600',
    inactiveColoredClass:
      'bg-blue-50/90 hover:bg-blue-100 text-blue-900 border-blue-200 border-t-[3px] border-t-blue-400',
  },
  {
    id: 'emerald',
    label: 'Grün',
    swatchClass: 'bg-emerald-600 border-emerald-700',
    dotClass: 'bg-emerald-600',
    activeDefaultClass:
      'bg-white text-emerald-800 border-slate-300 border-t-[3px] border-t-emerald-600',
    activeColoredClass:
      'bg-gradient-to-b from-emerald-100/95 via-emerald-50/80 to-white text-emerald-950 border-emerald-300 border-t-[3px] border-t-emerald-600',
    inactiveColoredClass:
      'bg-emerald-50/90 hover:bg-emerald-100 text-emerald-900 border-emerald-200 border-t-[3px] border-t-emerald-400',
  },
  {
    id: 'amber',
    label: 'Gold',
    swatchClass: 'bg-amber-500 border-amber-600',
    dotClass: 'bg-amber-500',
    activeDefaultClass:
      'bg-white text-amber-900 border-slate-300 border-t-[3px] border-t-amber-500',
    activeColoredClass:
      'bg-gradient-to-b from-amber-100/95 via-amber-50/85 to-white text-amber-950 border-amber-300 border-t-[3px] border-t-amber-500',
    inactiveColoredClass:
      'bg-amber-50/95 hover:bg-amber-100 text-amber-950 border-amber-200 border-t-[3px] border-t-amber-400',
  },
  {
    id: 'violet',
    label: 'Violett',
    swatchClass: 'bg-violet-600 border-violet-700',
    dotClass: 'bg-violet-600',
    activeDefaultClass:
      'bg-white text-violet-800 border-slate-300 border-t-[3px] border-t-violet-600',
    activeColoredClass:
      'bg-gradient-to-b from-violet-100/95 via-violet-50/80 to-white text-violet-950 border-violet-300 border-t-[3px] border-t-violet-600',
    inactiveColoredClass:
      'bg-violet-50/90 hover:bg-violet-100 text-violet-900 border-violet-200 border-t-[3px] border-t-violet-400',
  },
  {
    id: 'sky',
    label: 'Eisblau',
    swatchClass: 'bg-sky-600 border-sky-700',
    dotClass: 'bg-sky-600',
    activeDefaultClass:
      'bg-white text-sky-800 border-slate-300 border-t-[3px] border-t-sky-600',
    activeColoredClass:
      'bg-gradient-to-b from-sky-100/95 via-sky-50/80 to-white text-sky-950 border-sky-300 border-t-[3px] border-t-sky-600',
    inactiveColoredClass:
      'bg-sky-50/90 hover:bg-sky-100 text-sky-900 border-sky-200 border-t-[3px] border-t-sky-400',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    swatchClass: 'bg-indigo-600 border-indigo-700',
    dotClass: 'bg-indigo-600',
    activeDefaultClass:
      'bg-white text-indigo-800 border-slate-300 border-t-[3px] border-t-indigo-600',
    activeColoredClass:
      'bg-gradient-to-b from-indigo-100/95 via-indigo-50/80 to-white text-indigo-950 border-indigo-300 border-t-[3px] border-t-indigo-600',
    inactiveColoredClass:
      'bg-indigo-50/90 hover:bg-indigo-100 text-indigo-900 border-indigo-200 border-t-[3px] border-t-indigo-400',
  },
  {
    id: 'rose',
    label: 'Rosa',
    swatchClass: 'bg-rose-600 border-rose-700',
    dotClass: 'bg-rose-600',
    activeDefaultClass:
      'bg-white text-rose-800 border-slate-300 border-t-[3px] border-t-rose-600',
    activeColoredClass:
      'bg-gradient-to-b from-rose-100/95 via-rose-50/80 to-white text-rose-950 border-rose-300 border-t-[3px] border-t-rose-600',
    inactiveColoredClass:
      'bg-rose-50/90 hover:bg-rose-100 text-rose-900 border-rose-200 border-t-[3px] border-t-rose-400',
  },
  {
    id: 'teal',
    label: 'Türkis',
    swatchClass: 'bg-teal-600 border-teal-700',
    dotClass: 'bg-teal-600',
    activeDefaultClass:
      'bg-white text-teal-800 border-slate-300 border-t-[3px] border-t-teal-600',
    activeColoredClass:
      'bg-gradient-to-b from-teal-100/95 via-teal-50/80 to-white text-teal-950 border-teal-300 border-t-[3px] border-t-teal-600',
    inactiveColoredClass:
      'bg-teal-50/90 hover:bg-teal-100 text-teal-900 border-teal-200 border-t-[3px] border-t-teal-400',
  },
  {
    id: 'slate',
    label: 'Dunkel',
    swatchClass: 'bg-slate-800 border-slate-900',
    dotClass: 'bg-slate-800',
    activeDefaultClass:
      'bg-white text-slate-900 border-slate-300 border-t-[3px] border-t-slate-900',
    activeColoredClass:
      'bg-gradient-to-b from-slate-300/80 via-slate-100 to-white text-slate-950 border-slate-400 border-t-[3px] border-t-slate-900',
    inactiveColoredClass:
      'bg-slate-200/90 hover:bg-slate-300/80 text-slate-900 border-slate-300 border-t-[3px] border-t-slate-700',
  },
];

const COLOR_MAP: Record<SubPageTabColorId, RegisterTabColorStyle> = REGISTER_TAB_COLORS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SubPageTabColorId, RegisterTabColorStyle>
);

export function getRegisterTabClasses(
  isActive: boolean,
  customColor: SubPageTabColorId | undefined,
  defaultTone: SubPageTabTone = 'red'
): { tabClass: string; dotClass: string } {
  const effectiveCustom = customColor && customColor !== 'default' ? customColor : undefined;
  if (effectiveCustom) {
    const palette = COLOR_MAP[effectiveCustom] || COLOR_MAP.red;
    return {
      tabClass: isActive ? palette.activeColoredClass : palette.inactiveColoredClass,
      dotClass: palette.dotClass,
    };
  }
  const tonePalette = COLOR_MAP[defaultTone] || COLOR_MAP.red;
  return {
    tabClass: isActive
      ? tonePalette.activeDefaultClass
      : COLOR_MAP.default.inactiveColoredClass,
    dotClass: tonePalette.dotClass,
  };
}

export function resolveSubPageTabOrder<T extends string>(
  saved: T[] | undefined,
  defaultOrder: readonly T[]
): T[] {
  if (!Array.isArray(saved) || saved.length === 0) {
    return [...defaultOrder];
  }
  const valid = saved.filter((id): id is T => defaultOrder.includes(id));
  const missing = defaultOrder.filter((id) => !valid.includes(id));
  return [...valid, ...missing];
}

interface SubPageTabBarProps<T extends string> {
  items: SubPageTabItem<T>[];
  defaultOrder: readonly T[];
  savedOrder?: T[];
  activeTab: T;
  onSelectTab: (id: T) => void;
  canReorder?: boolean;
  onUpdateOrder?: (nextOrder: T[]) => void;
  colorScope?: string;
  savedColors?: Record<string, SubPageTabColorId>;
  onUpdateTabColors?: (nextColors: Record<string, SubPageTabColorId>) => void;
  rightSlot?: React.ReactNode;
}

export function SubPageTabBar<T extends string>({
  items,
  defaultOrder,
  savedOrder,
  activeTab,
  onSelectTab,
  canReorder = false,
  onUpdateOrder,
  colorScope,
  savedColors,
  onUpdateTabColors,
  rightSlot,
}: SubPageTabBarProps<T>) {
  const orderedIds = resolveSubPageTabOrder(savedOrder, defaultOrder);
  const itemMap = new Map<T, SubPageTabItem<T>>();
  for (const item of items) {
    itemMap.set(item.id, item);
  }
  const orderedItems = orderedIds
    .map((id) => itemMap.get(id))
    .filter((x): x is SubPageTabItem<T> => Boolean(x));

  const getColorKey = (id: T) => (colorScope ? `${colorScope}:${id}` : id);

  const canColorize = canReorder && Boolean(onUpdateTabColors) && Boolean(colorScope);
  const canMove = canReorder && Boolean(onUpdateOrder) && orderedItems.length > 1;
  const canCustomize = canMove || canColorize;

  const isCustomOrder = orderedIds.some((id, idx) => defaultOrder[idx] !== id);
  const hasCustomColor = Boolean(
    colorScope &&
      savedColors &&
      orderedItems.some((item) => {
        const c = savedColors[getColorKey(item.id)];
        return c && c !== 'default';
      })
  );

  const [isCustomizing, setIsCustomizing] = useState(false);
  const [editingTabId, setEditingTabId] = useState<T>(activeTab);
  const [draggedTabId, setDraggedTabId] = useState<T | null>(null);
  const [dragOverTabId, setDragOverTabId] = useState<T | null>(null);

  useEffect(() => {
    setEditingTabId(activeTab);
  }, [activeTab]);

  const handleMove = (id: T, delta: -1 | 1) => {
    if (!onUpdateOrder) return;
    const idx = orderedIds.indexOf(id);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= orderedIds.length) return;
    const next = [...orderedIds];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    onUpdateOrder(next);
  };

  const handleDropReorder = (fromId: T, toId: T) => {
    if (!onUpdateOrder || fromId === toId) return;
    const fromIdx = orderedIds.indexOf(fromId);
    const toIdx = orderedIds.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...orderedIds];
    const [removed] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, removed);
    onUpdateOrder(next);
  };

  const handleSetColor = (id: T, color: SubPageTabColorId) => {
    if (!onUpdateTabColors || !colorScope) return;
    const key = getColorKey(id);
    const nextColors = { ...(savedColors || {}) };
    if (color === 'default') {
      delete nextColors[key];
    } else {
      nextColors[key] = color;
    }
    onUpdateTabColors(nextColors);
  };

  const handleResetAll = () => {
    if (onUpdateOrder && isCustomOrder) {
      onUpdateOrder([...defaultOrder]);
    }
    if (onUpdateTabColors && colorScope && savedColors) {
      const nextColors = { ...savedColors };
      for (const item of orderedItems) {
        delete nextColors[getColorKey(item.id)];
      }
      onUpdateTabColors(nextColors);
    }
  };

  const selectedEditingItem = itemMap.get(editingTabId) || orderedItems[0];
  const selectedEditingIndex = selectedEditingItem
    ? orderedItems.findIndex((x) => x.id === selectedEditingItem.id)
    : -1;
  const selectedEditingColor: SubPageTabColorId = selectedEditingItem
    ? savedColors?.[getColorKey(selectedEditingItem.id)] || 'default'
    : 'default';

  return (
    <div className="space-y-2">
      {/* Edge Browser / Excel Register Tab Strip */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 bg-slate-100/90 border border-slate-200/90 border-b-2 border-b-slate-300 rounded-t-2xl px-2 sm:px-2.5 pt-1.5">
        <div
          role="tablist"
          aria-label="Unterseiten-Register"
          className="flex items-end gap-1 overflow-x-auto no-scrollbar pt-0.5 min-w-0"
        >
          {orderedItems.map((item) => {
            const isActive = activeTab === item.id;
            const customColor = savedColors?.[getColorKey(item.id)];
            const { tabClass, dotClass } = getRegisterTabClasses(
              isActive,
              customColor,
              item.tone || 'red'
            );
            const isDragging = draggedTabId === item.id;
            const isDragOver = dragOverTabId === item.id && draggedTabId !== item.id;

            return (
              <div
                key={item.id}
                role="tab"
                aria-selected={isActive}
                draggable={canMove}
                onDragStart={(e) => {
                  if (!canMove) return;
                  setDraggedTabId(item.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', item.id);
                }}
                onDragOver={(e) => {
                  if (!canMove || !draggedTabId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverTabId !== item.id) {
                    setDragOverTabId(item.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverTabId === item.id) {
                    setDragOverTabId(null);
                  }
                }}
                onDrop={(e) => {
                  if (!canMove || !draggedTabId) return;
                  e.preventDefault();
                  handleDropReorder(draggedTabId, item.id);
                  setDraggedTabId(null);
                  setDragOverTabId(null);
                }}
                onDragEnd={() => {
                  setDraggedTabId(null);
                  setDragOverTabId(null);
                }}
                onContextMenu={(e) => {
                  if (!canCustomize) return;
                  e.preventDefault();
                  setEditingTabId(item.id);
                  setIsCustomizing(true);
                }}
                className={`group relative flex items-center rounded-t-xl rounded-b-none border border-b-0 transition-colors duration-75 select-none whitespace-nowrap shrink-0 ${tabClass} ${
                  isActive
                    ? 'z-10 -mb-[2px] pb-[7px] pt-[6px] shadow-[0_-2px_6px_rgba(15,23,42,0.06)]'
                    : 'mb-0 pb-[5px] pt-[5px] opacity-95 hover:opacity-100'
                } ${isDragging ? 'opacity-45' : ''} ${
                  isDragOver ? 'ring-2 ring-red-500 ring-offset-1' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    if (isCustomizing) {
                      setEditingTabId(item.id);
                    }
                  }}
                  title={
                    canCustomize
                      ? `${item.title || item.label} (Ziehen zum Verschieben · Rechtsklick für Farbe)`
                      : item.title || item.label
                  }
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-0.5 text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  {canMove && isCustomizing && (
                    <GripVertical className="w-3 h-3 opacity-50 shrink-0 -ml-1" />
                  )}
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass} ${
                      customColor && customColor !== 'default' ? 'opacity-100' : 'opacity-65'
                    }`}
                  />
                  <span className="shrink-0 flex items-center">{item.icon}</span>
                  <span className="tabular-nums">{item.label}</span>
                </button>
              </div>
            );
          })}

          {/* Compact Customize Toggle (Palette icon only) */}
          {canCustomize && (
            <button
              type="button"
              onClick={() => {
                setEditingTabId(activeTab);
                setIsCustomizing((prev) => !prev);
              }}
              title="Register-Tabs verschieben & farblich anpassen"
              aria-label="Register-Tabs verschieben & farblich anpassen"
              className={`mb-[3px] ml-1 w-7 h-7 inline-flex items-center justify-center rounded-full border text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isCustomizing
                  ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                  : hasCustomColor || isCustomOrder
                  ? 'bg-white hover:bg-slate-50 border-red-300 text-red-700'
                  : 'bg-white/80 hover:bg-white border-slate-300 text-slate-700'
              }`}
            >
              <Palette className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
        </div>

        {rightSlot && <div className="shrink-0 pb-1.5">{rightSlot}</div>}
      </div>

      {/* Inline Compact Register Customize Bar (Move Left/Right + 11 Excel Sheet Colors + Reset) */}
      {canCustomize && isCustomizing && selectedEditingItem && (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs shadow-2xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1 mr-1">
              <ArrowLeftRight className="w-3.5 h-3.5 text-red-600" />
              <span>Tab:</span>
            </span>

            {orderedItems.map((item) => {
              const isSelected = selectedEditingItem.id === item.id;
              const customColor = savedColors?.[getColorKey(item.id)];
              const dotClass =
                (customColor && COLOR_MAP[customColor]?.dotClass) ||
                COLOR_MAP[item.tone || 'red'].dotClass;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setEditingTabId(item.id);
                    onSelectTab(item.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
                  <span className="truncate max-w-[130px]">{item.label}</span>
                </button>
              );
            })}

            {canMove && (
              <div className="flex items-center gap-1 ml-1 pl-2 border-l border-slate-300">
                <button
                  type="button"
                  disabled={selectedEditingIndex <= 0}
                  onClick={() => handleMove(selectedEditingItem.id, -1)}
                  title={`${selectedEditingItem.label} nach links verschieben`}
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-[11px] font-bold disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-default"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Links</span>
                </button>
                <button
                  type="button"
                  disabled={
                    selectedEditingIndex === -1 ||
                    selectedEditingIndex >= orderedItems.length - 1
                  }
                  onClick={() => handleMove(selectedEditingItem.id, 1)}
                  title={`${selectedEditingItem.label} nach rechts verschieben`}
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-[11px] font-bold disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-default"
                >
                  <span className="hidden md:inline">Rechts</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {canColorize && (
              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl px-2 py-1">
                <span className="text-[10px] font-bold text-slate-500 mr-1">Farbe:</span>
                {REGISTER_TAB_COLORS.map((colorOpt) => {
                  const isColorActive = selectedEditingColor === colorOpt.id;
                  return (
                    <button
                      key={colorOpt.id}
                      type="button"
                      onClick={() => handleSetColor(selectedEditingItem.id, colorOpt.id)}
                      title={`Register-Farbe: ${colorOpt.label}`}
                      aria-label={`Register-Farbe ${colorOpt.label}`}
                      className={`w-4 h-4 rounded-full border transition-transform cursor-pointer flex items-center justify-center ${colorOpt.swatchClass} ${
                        isColorActive
                          ? 'ring-2 ring-offset-1 ring-slate-900 scale-110'
                          : 'hover:scale-110'
                      }`}
                    >
                      {isColorActive && colorOpt.id !== 'default' && (
                        <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {(isCustomOrder || hasCustomColor) && (
              <button
                type="button"
                onClick={handleResetAll}
                title="Reihenfolge & Farben zurücksetzen"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-slate-700 hover:text-rose-700 text-[11px] font-bold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Standard</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsCustomizing(false)}
              title="Anpassung schließen"
              className="p-1 rounded-lg bg-slate-200/80 hover:bg-slate-300 text-slate-700 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
