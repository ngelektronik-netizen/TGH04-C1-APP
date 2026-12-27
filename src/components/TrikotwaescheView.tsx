import React, { useState, useMemo } from 'react';
import {
  TrikotwaescheItem,
  LeibchenwaescheItem,
  UserRole,
  Player,
  TeamEvent,
  UiCustomListOrders,
  WaescheSubTabKey,
} from '../types/football';
import {
  Shirt,
  Plus,
  Calendar,
  Lock,
  Trash2,
  X,
  Layers,
  Edit2,
  Save,
  Check,
  GripVertical,
  ChevronUp,
  ChevronDown,
  RotateCcw,
} from 'lucide-react';
import { applyManualListOrder, moveKeyInList, stepKeyInList } from '../utils/listOrder';
import { SectionBannerContainer, SectionBannerEditButton } from './SectionBannerCustomizer';
import { SubPageTabBar, resolveSubPageTabOrder } from './SubPageTabBar';

const DEFAULT_WAESCHE_TAB_ORDER: WaescheSubTabKey[] = ['trikot', 'leibchen'];

type WaescheOrderListKey =
  | 'trikotUpcomingOrder'
  | 'trikotOtherOrder'
  | 'leibchenUpcomingOrder'
  | 'leibchenOtherOrder';

interface TrikotwaescheViewProps {
  items: TrikotwaescheItem[];
  leibchenItems: LeibchenwaescheItem[];
  userRole: UserRole;
  players: Player[];
  events?: TeamEvent[];
  onAddItem: (item: Omit<TrikotwaescheItem, 'id'>) => void;
  onAddLeibchenItem: (item: Omit<LeibchenwaescheItem, 'id'>) => void;
  onUpdateItem?: (item: TrikotwaescheItem) => void;
  onUpdateLeibchenItem?: (item: LeibchenwaescheItem) => void;
  onUpdateStatus: (id: string, status: 'Erledigt' | 'Geplant' | 'Offen') => void;
  onUpdateLeibchenStatus: (id: string, status: 'Erledigt' | 'Geplant' | 'Offen') => void;
  onDeleteItem: (id: string) => void;
  onDeleteLeibchenItem: (id: string) => void;
  onFamilyVolunteerTrikot?: (payload: {
    matchDate: string;
    opponent: string;
    playerId: string;
    customFamilyName?: string;
    isConfirmed: boolean;
    existingItemId?: string;
  }) => void;
  onFamilyVolunteerLeibchen?: (payload: {
    thursdayDate: string;
    playerId: string;
    customFamilyName?: string;
    isConfirmed: boolean;
    existingItemId?: string;
  }) => void;
  onManualSave?: () => void;
  isManualSavedSuccess?: boolean;
  onOpenLogin?: () => void;
  leibchenRhythmWeeks?: number;
  leibchenStartDate?: string;
  onUpdateLeibchenSettings?: (patch: {
    leibchenRhythmWeeks?: number;
    leibchenStartDate?: string;
  }) => void;
  listOrders?: UiCustomListOrders;
  onUpdateListOrders?: (patch: Partial<UiCustomListOrders>) => void;
}

function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoNoon(dateStr: string): Date | null {
  if (!dateStr) return null;
  const clean = dateStr.slice(0, 10);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(clean) ? new Date(`${clean}T12:00:00`) : new Date(dateStr);
  return isNaN(d.getTime()) ? null : d;
}

function addDaysIso(dateStr: string, days: number): string {
  const base = parseIsoNoon(dateStr) || new Date();
  const copy = new Date(base.getTime());
  copy.setDate(copy.getDate() + days);
  return toLocalIsoDate(copy);
}

function getNextThursdayISO(): string {
  const now = new Date();
  const day = now.getDay(); // 0=Sun, 4=Thu
  const diff = (4 - day + 7) % 7 || 7;
  const nextThu = new Date(now);
  nextThu.setDate(now.getDate() + diff);
  return toLocalIsoDate(nextThu);
}

function getIsoWeekInfo(dateStr: string): { week: number; year: number } | null {
  const d = parseIsoNoon(dateStr);
  if (!d) return null;
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { week, year: utc.getUTCFullYear() };
}

function formatKwShort(dateStr: string): string {
  const info = getIsoWeekInfo(dateStr);
  return info ? `KW ${String(info.week).padStart(2, '0')}` : '';
}

function getCurrentOrNextThursdayISO(): string {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..4=Thu..6=Sat
  const diff = day <= 4 ? 4 - day : 11 - day;
  const thu = new Date(now);
  thu.setDate(now.getDate() + diff);
  return toLocalIsoDate(thu);
}

export const TrikotwaescheView: React.FC<TrikotwaescheViewProps> = ({
  items,
  leibchenItems,
  userRole,
  players,
  events = [],
  onAddItem,
  onAddLeibchenItem,
  onUpdateItem,
  onUpdateLeibchenItem,
  onUpdateStatus,
  onUpdateLeibchenStatus,
  onDeleteItem,
  onDeleteLeibchenItem,
  onFamilyVolunteerTrikot,
  onFamilyVolunteerLeibchen,
  onManualSave,
  isManualSavedSuccess,
  onOpenLogin,
  leibchenRhythmWeeks = 3,
  leibchenStartDate,
  onUpdateLeibchenSettings,
  listOrders,
  onUpdateListOrders,
}) => {
  const effectiveRhythmWeeks = Math.max(1, Math.min(12, Math.round(leibchenRhythmWeeks || 3)));
  const effectiveRhythmDays = effectiveRhythmWeeks * 7;
  const isAdmin = userRole === 'admin' || userRole === 'trainer' || userRole === 'admin2';
  const isReadOnlyGuest = userRole === 'guest';
  const isLoggedInMember = !isReadOnlyGuest;
  const [activeTab, setActiveTab] = useState<WaescheSubTabKey>(
    () => resolveSubPageTabOrder(listOrders?.waescheTabOrder, DEFAULT_WAESCHE_TAB_ORDER)[0]
  );
  const [trikotSelectHintKey, setTrikotSelectHintKey] = useState<string | null>(null);
  const [leibchenSelectHintKey, setLeibchenSelectHintKey] = useState<string | null>(null);
  const [trikotCustomModeByDate, setTrikotCustomModeByDate] = useState<Record<string, boolean>>({});
  const [trikotCustomTextByDate, setTrikotCustomTextByDate] = useState<Record<string, string>>({});
  const [leibchenCustomModeByDate, setLeibchenCustomModeByDate] = useState<Record<string, boolean>>({});
  const [leibchenCustomTextByDate, setLeibchenCustomTextByDate] = useState<Record<string, string>>({});

  // Member Date + Name Quick Entry Modal (for Üyeler / Kasse)
  const [memberEntryKind, setMemberEntryKind] = useState<'trikot' | 'leibchen' | null>(null);
  const [memberEntryDate, setMemberEntryDate] = useState(() => toLocalIsoDate(new Date()));
  const [memberEntryOpponent, setMemberEntryOpponent] = useState('');
  const [memberEntryUseCustomName, setMemberEntryUseCustomName] = useState(false);
  const [memberEntryPlayerId, setMemberEntryPlayerId] = useState('');
  const [memberEntryCustomName, setMemberEntryCustomName] = useState('');
  const [memberEntryError, setMemberEntryError] = useState<string | null>(null);

  const openMemberEntryModal = (kind: 'trikot' | 'leibchen') => {
    setMemberEntryKind(kind);
    setMemberEntryError(null);
    if (kind === 'trikot') {
      const nextMatch = events
        .filter((e) => (e.type === 'spiel' || e.type === 'turnier') && !e.isCompleted)
        .sort((a, b) => a.date.localeCompare(b.date))[0];
      setMemberEntryDate(nextMatch?.date || toLocalIsoDate(new Date()));
      setMemberEntryOpponent(nextMatch?.opponent || nextMatch?.title || '');
    } else {
      setMemberEntryDate(getNextThursdayISO());
      setMemberEntryOpponent('');
    }
    setMemberEntryUseCustomName(false);
    setMemberEntryPlayerId('');
    setMemberEntryCustomName('');
  };

  const handleMemberEntrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberEntryKind || isReadOnlyGuest) return;
    if (!memberEntryDate) {
      setMemberEntryError('Bitte ein Datum auswählen oder eingeben.');
      return;
    }
    const cleanCustom = memberEntryCustomName.trim();
    if (memberEntryUseCustomName && !cleanCustom) {
      setMemberEntryError('Bitte einen Namen eingeben.');
      return;
    }
    if (!memberEntryUseCustomName && !memberEntryPlayerId) {
      setMemberEntryError('Bitte einen Spieler auswählen oder auf "Name eingeben" wechseln.');
      return;
    }

    if (memberEntryKind === 'trikot') {
      const existingByDate = items.find(
        (it) => it.matchDate === memberEntryDate && it.status !== 'Erledigt'
      );
      onFamilyVolunteerTrikot?.({
        matchDate: memberEntryDate,
        opponent: memberEntryOpponent.trim() || existingByDate?.opponent || 'Spieltag',
        playerId: memberEntryUseCustomName ? '' : memberEntryPlayerId,
        customFamilyName: memberEntryUseCustomName ? cleanCustom : undefined,
        isConfirmed: true,
        existingItemId: existingByDate?.id,
      });
    } else {
      const existingByDate = leibchenItems.find(
        (it) => it.thursdayDate === memberEntryDate && it.status !== 'Erledigt'
      );
      onFamilyVolunteerLeibchen?.({
        thursdayDate: memberEntryDate,
        playerId: memberEntryUseCustomName ? '' : memberEntryPlayerId,
        customFamilyName: memberEntryUseCustomName ? cleanCustom : undefined,
        isConfirmed: true,
        existingItemId: existingByDate?.id,
      });
    }
    setMemberEntryKind(null);
  };

  // Manual Drag & Drop + Touch Reorder State
  const [activeDragList, setActiveDragList] = useState<WaescheOrderListKey | null>(null);
  const [draggedItemKey, setDraggedItemKey] = useState<string | null>(null);
  const [dragOverItemKey, setDragOverItemKey] = useState<string | null>(null);

  const commitReorder = (listName: WaescheOrderListKey, nextKeys: string[]) => {
    if (!isAdmin || !onUpdateListOrders) return;
    onUpdateListOrders({ [listName]: nextKeys });
  };

  const handleReorderDrop = (
    listName: WaescheOrderListKey,
    currentKeys: string[],
    fromKey: string,
    toKey: string
  ) => {
    if (!isAdmin || !fromKey || !toKey || fromKey === toKey) return;
    const nextKeys = moveKeyInList(currentKeys, fromKey, toKey);
    commitReorder(listName, nextKeys);
  };

  const handleReorderStep = (
    listName: WaescheOrderListKey,
    currentKeys: string[],
    key: string,
    direction: 'up' | 'down'
  ) => {
    if (!isAdmin) return;
    const nextKeys = stepKeyInList(currentKeys, key, direction);
    if (nextKeys !== currentKeys) {
      commitReorder(listName, nextKeys);
    }
  };

  const clearDragState = () => {
    setActiveDragList(null);
    setDraggedItemKey(null);
    setDragOverItemKey(null);
  };

  const handleGripTouchStart = (listName: WaescheOrderListKey, key: string) => {
    if (!isAdmin) return;
    setActiveDragList(listName);
    setDraggedItemKey(key);
    setDragOverItemKey(key);
  };

  const handleGripTouchMove = (listName: WaescheOrderListKey, e: React.TouchEvent) => {
    if (!isAdmin || activeDragList !== listName || !draggedItemKey) return;
    const touch = e.touches[0];
    if (!touch) return;
    const el = document
      .elementFromPoint(touch.clientX, touch.clientY)
      ?.closest(`[data-reorder-list="${listName}"]`) as HTMLElement | null;
    const hoverKey = el?.dataset?.reorderKey;
    if (hoverKey && hoverKey !== dragOverItemKey) {
      setDragOverItemKey(hoverKey);
    }
  };

  const handleGripTouchEnd = (listName: WaescheOrderListKey, currentKeys: string[]) => {
    if (
      isAdmin &&
      activeDragList === listName &&
      draggedItemKey &&
      dragOverItemKey &&
      draggedItemKey !== dragOverItemKey
    ) {
      handleReorderDrop(listName, currentKeys, draggedItemKey, dragOverItemKey);
    }
    clearDragState();
  };

  // Modals (Add & Edit)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingTrikotItem, setEditingTrikotItem] = useState<TrikotwaescheItem | null>(null);

  const [isAddLeibchenModalOpen, setIsAddLeibchenModalOpen] = useState(false);
  const [editingLeibchenItem, setEditingLeibchenItem] = useState<LeibchenwaescheItem | null>(null);

  // Form states for Trikot
  const [matchDate, setMatchDate] = useState(() => toLocalIsoDate(new Date()));
  const [opponent, setOpponent] = useState('');
  const [selectedPlayerId, setSelectedPlayerId] = useState(players[0]?.id || 'p1');
  const [responsibleFamily, setResponsibleFamily] = useState('');
  const [status, setStatus] = useState<'Erledigt' | 'Geplant' | 'Offen'>('Geplant');
  const [notes, setNotes] = useState('');

  // Form states for Leibchen
  const [thursdayDate, setThursdayDate] = useState(getNextThursdayISO);
  const [leibchenPlayerId, setLeibchenPlayerId] = useState(players[11]?.id || players[0]?.id || 'p1');
  const [leibchenFamily, setLeibchenFamily] = useState('');
  const [leibchenStatus, setLeibchenStatus] = useState<'Erledigt' | 'Geplant' | 'Offen'>('Geplant');
  const [leibchenNotes, setLeibchenNotes] = useState('');

  // Upcoming matches and Thursday trainings for optional quick-fill in modals
  const matchEvents = useMemo(
    () =>
      events
        .filter((e) => e.type === 'spiel' || e.type === 'turnier')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [events]
  );

  const thursdayTrainings = useMemo(
    () =>
      events
        .filter((e) => {
          if (e.type !== 'training') return false;
          const d = parseIsoNoon(e.date);
          return d ? d.getDay() === 4 : false;
        })
        .sort((a, b) => a.date.localeCompare(b.date)),
    [events]
  );

  const selectablePlayers = useMemo(
    () => [...players].filter((p) => !p.isOffline).sort((a, b) => a.number - b.number),
    [players]
  );

  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);

  const allUpcomingTrikotPlans = useMemo(() => {
    const isCancelled = (ev: TeamEvent) => {
      if (ev.isCancelled) return true;
      const n = (ev.notes || '').toLowerCase();
      return (
        n.includes('abse.') ||
        n.includes('abbr.') ||
        n.includes('abgesetzt') ||
        n.includes('abgesagt') ||
        n.includes('abgebrochen') ||
        n.includes('spielabbruch') ||
        n.includes('nichtantritt')
      );
    };

    const byDate = new Map<
      string,
      { matchDate: string; opponent: string; time?: string; existingItem?: TrikotwaescheItem }
    >();

    // 1. Remaining active matches from Kalender (skip if already marked 'Erledigt')
    for (const ev of matchEvents) {
      if (ev.date < todayIso || ev.isCompleted || isCancelled(ev)) continue;
      if (!byDate.has(ev.date)) {
        const existingOpenItem = items.find(
          (it) => it.matchDate === ev.date && it.status !== 'Erledigt'
        );
        const hasCompletedItem = items.some(
          (it) => it.matchDate === ev.date && it.status === 'Erledigt'
        );
        if (hasCompletedItem && !existingOpenItem) continue;

        const opponentName =
          ev.opponent?.trim() ||
          ev.title
            .replace(/^(Meisterschaft|Kreispokal|Freundschaftsspiel|Turnier|Pokal)\s*:\s*/i, '')
            .trim() ||
          'Nächstes Spiel';
        byDate.set(ev.date, {
          matchDate: ev.date,
          opponent: opponentName,
          time: ev.time,
          existingItem: existingOpenItem,
        });
      }
    }

    // 2. Include ALL non-'Erledigt' Trikot items (stay in upper list until marked 'Erledigt')
    for (const it of items) {
      if (!it.matchDate || it.status === 'Erledigt') continue;
      if (!byDate.has(it.matchDate)) {
        byDate.set(it.matchDate, {
          matchDate: it.matchDate,
          opponent: it.opponent,
          existingItem: it,
        });
      }
    }

    const chronologicallySorted = Array.from(byDate.values()).sort((a, b) =>
      a.matchDate.localeCompare(b.matchDate)
    );
    return applyManualListOrder(
      chronologicallySorted,
      listOrders?.trikotUpcomingOrder,
      (p) => p.matchDate
    );
  }, [matchEvents, items, todayIso, listOrders?.trikotUpcomingOrder]);

  const upcomingTrikotPlans = useMemo(
    () => allUpcomingTrikotPlans.slice(0, 5),
    [allUpcomingTrikotPlans]
  );
  const extraUpcomingTrikotPlans = useMemo(
    () => allUpcomingTrikotPlans.slice(5),
    [allUpcomingTrikotPlans]
  );

  const allUpcomingLeibchenPlans = useMemo(() => {
    const sortedAsc = [...leibchenItems]
      .filter((it) => Boolean(it.thursdayDate))
      .sort((a, b) => a.thursdayDate.localeCompare(b.thursdayDate));

    const openLeibchenDates = new Set(
      sortedAsc.filter((it) => it.status !== 'Erledigt').map((it) => it.thursdayDate)
    );
    const completedLeibchenDates = new Set(
      sortedAsc
        .filter((it) => it.status === 'Erledigt' && !openLeibchenDates.has(it.thursdayDate))
        .map((it) => it.thursdayDate)
    );

    const byDate = new Map<
      string,
      { thursdayDate: string; existingItem?: LeibchenwaescheItem }
    >();

    // 1. ALL non-'Erledigt' Leibchen entries stay in the upper section sorted ascending by date until 'Erledigt'
    for (const it of sortedAsc) {
      if (it.status !== 'Erledigt') {
        if (!byDate.has(it.thursdayDate)) {
          byDate.set(it.thursdayDate, {
            thursdayDate: it.thursdayDate,
            existingItem: it,
          });
        }
      }
    }

    // 2. Fill up to 5 planned dates following the configurable weekly Thursday rhythm (never re-add already completed dates)
    const existingDates = Array.from(byDate.keys()).sort();
    let cursorDate = '';
    if (leibchenStartDate && parseIsoNoon(leibchenStartDate)) {
      let anchor = leibchenStartDate;
      let guard = 0;
      while (anchor < todayIso && guard < 120) {
        anchor = addDaysIso(anchor, effectiveRhythmDays);
        guard++;
      }
      cursorDate = anchor;
    } else if (existingDates.length > 0) {
      cursorDate = addDaysIso(existingDates[existingDates.length - 1], effectiveRhythmDays);
    } else if (sortedAsc.length > 0) {
      let candidate = sortedAsc[sortedAsc.length - 1].thursdayDate;
      let guard = 0;
      while (candidate < todayIso && guard < 120) {
        candidate = addDaysIso(candidate, effectiveRhythmDays);
        guard++;
      }
      cursorDate = candidate;
    } else {
      cursorDate =
        thursdayTrainings.find((t) => t.date >= todayIso)?.date || getNextThursdayISO();
    }

    let safety = 0;
    while (byDate.size < 5 && safety < 30) {
      if (
        cursorDate >= todayIso &&
        !byDate.has(cursorDate) &&
        !completedLeibchenDates.has(cursorDate)
      ) {
        const exactExisting = sortedAsc.find((it) => it.thursdayDate === cursorDate);
        if (!exactExisting || exactExisting.status !== 'Erledigt') {
          byDate.set(cursorDate, {
            thursdayDate: cursorDate,
            existingItem: exactExisting,
          });
        }
      }
      cursorDate = addDaysIso(cursorDate, effectiveRhythmDays);
      safety++;
    }

    const chronologicallySorted = Array.from(byDate.values()).sort((a, b) =>
      a.thursdayDate.localeCompare(b.thursdayDate)
    );
    return applyManualListOrder(
      chronologicallySorted,
      listOrders?.leibchenUpcomingOrder,
      (p) => p.thursdayDate
    );
  }, [
    leibchenItems,
    thursdayTrainings,
    todayIso,
    listOrders?.leibchenUpcomingOrder,
    effectiveRhythmDays,
    leibchenStartDate,
  ]);

  const upcomingLeibchenPlans = useMemo(
    () => allUpcomingLeibchenPlans.slice(0, 5),
    [allUpcomingLeibchenPlans]
  );
  const extraUpcomingLeibchenPlans = useMemo(
    () => allUpcomingLeibchenPlans.slice(5),
    [allUpcomingLeibchenPlans]
  );

  const handleOpenAdd = () => {
    const defaultPlayer = players[0];
    setEditingTrikotItem(null);
    setMatchDate(toLocalIsoDate(new Date()));
    setOpponent('');
    setSelectedPlayerId(defaultPlayer?.id || '');
    setResponsibleFamily(defaultPlayer ? `Familie ${defaultPlayer.firstName} (#${defaultPlayer.number})` : '');
    setStatus('Geplant');
    setNotes('');
    setIsAddModalOpen(true);
  };

  const handleOpenEditTrikot = (item: TrikotwaescheItem) => {
    setEditingTrikotItem(item);
    setMatchDate(item.matchDate);
    setOpponent(item.opponent);
    setSelectedPlayerId(item.responsiblePlayerId);
    setResponsibleFamily(item.responsibleFamily);
    setStatus(item.status);
    setNotes(item.notes || '');
    setIsAddModalOpen(true);
  };

  const handleOpenAddLeibchen = () => {
    const defaultPlayer = players[11] || players[0];
    let suggestedDate = getNextThursdayISO();
    if (leibchenItems.length > 0) {
      const sortedDates = leibchenItems
        .map((item) => item.thursdayDate)
        .filter(Boolean)
        .sort();
      const latestIso = sortedDates[sortedDates.length - 1];
      if (latestIso && parseIsoNoon(latestIso)) {
        suggestedDate = addDaysIso(latestIso, effectiveRhythmDays);
      }
    }
    setEditingLeibchenItem(null);
    setThursdayDate(suggestedDate);
    setLeibchenPlayerId(defaultPlayer?.id || '');
    setLeibchenFamily(defaultPlayer ? `Familie ${defaultPlayer.firstName} (#${defaultPlayer.number})` : '');
    setLeibchenStatus('Geplant');
    setLeibchenNotes('');
    setIsAddLeibchenModalOpen(true);
  };

  const handleOpenEditLeibchen = (item: LeibchenwaescheItem) => {
    setEditingLeibchenItem(item);
    setThursdayDate(item.thursdayDate);
    setLeibchenPlayerId(item.responsiblePlayerId);
    setLeibchenFamily(item.responsibleFamily);
    setLeibchenStatus(item.status);
    setLeibchenNotes(item.notes || '');
    setIsAddLeibchenModalOpen(true);
  };

  const handlePlayerChange = (playerId: string) => {
    setSelectedPlayerId(playerId);
    const player = players.find((p) => p.id === playerId);
    if (player) {
      setResponsibleFamily(`Familie ${player.firstName} (#${player.number})`);
    }
  };

  const handleLeibchenPlayerChange = (playerId: string) => {
    setLeibchenPlayerId(playerId);
    const player = players.find((p) => p.id === playerId);
    if (player) {
      setLeibchenFamily(`Familie ${player.firstName} (#${player.number})`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!responsibleFamily.trim()) return;

    if (editingTrikotItem && onUpdateItem) {
      onUpdateItem({
        ...editingTrikotItem,
        matchDate,
        opponent: opponent.trim() || 'Meisterschaftsspiel',
        responsiblePlayerId: selectedPlayerId,
        responsibleFamily: responsibleFamily.trim(),
        status,
        notes: notes.trim() || undefined,
      });
    } else {
      onAddItem({
        matchDate,
        opponent: opponent.trim() || 'Meisterschaftsspiel',
        responsiblePlayerId: selectedPlayerId,
        responsibleFamily: responsibleFamily.trim(),
        status,
        notes: notes.trim() || undefined,
      });
    }

    setIsAddModalOpen(false);
    setEditingTrikotItem(null);
    setOpponent('');
    setNotes('');
  };

  const handleLeibchenSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leibchenFamily.trim()) return;

    if (editingLeibchenItem && onUpdateLeibchenItem) {
      onUpdateLeibchenItem({
        ...editingLeibchenItem,
        thursdayDate,
        responsiblePlayerId: leibchenPlayerId,
        responsibleFamily: leibchenFamily.trim(),
        status: leibchenStatus,
        notes: leibchenNotes.trim() || undefined,
      });
    } else {
      onAddLeibchenItem({
        thursdayDate,
        responsiblePlayerId: leibchenPlayerId,
        responsibleFamily: leibchenFamily.trim(),
        status: leibchenStatus,
        notes: leibchenNotes.trim() || undefined,
      });
    }

    setIsAddLeibchenModalOpen(false);
    setEditingLeibchenItem(null);
    setLeibchenNotes('');
  };

  const formatDateGerman = (dateStr: string) => {
    const d = parseIsoNoon(dateStr);
    if (!d) return dateStr;
    return d.toLocaleDateString('de-DE', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <SectionBannerContainer
        sectionId="waesche"
        defaultBorderClass="border border-slate-300"
        className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm"
      >
        <div className="relative z-10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                <Shirt className="w-5 h-5 text-amber-600" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  Trikot- &amp; Leibchenwäsche
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  TG Hilgen 04 C1 · Einteilung Spieltagstrikots &amp; Trainingsleibchen ({effectiveRhythmWeeks}-Wochen-Rhythmus donnerstags)
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 sm:gap-2 shrink-0">
            {isAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('trikot');
                    handleOpenAdd();
                  }}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-bold rounded-xl shadow-sm active:scale-95 transition-all whitespace-nowrap shrink-0 ${
                    activeTab === 'trikot'
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                  }`}
                  title="Trikotwäsche manuell planen"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>Trikotwäsche planen</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('leibchen');
                    handleOpenAddLeibchen();
                  }}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-bold rounded-xl shadow-sm active:scale-95 transition-all whitespace-nowrap shrink-0 ${
                    activeTab === 'leibchen'
                      ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                  }`}
                  title="Leibchenwäsche manuell planen"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>Leibchenwäsche planen</span>
                </button>
              </>
            ) : isLoggedInMember ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('trikot');
                    openMemberEntryModal('trikot');
                  }}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-bold rounded-xl shadow-sm active:scale-95 transition-all whitespace-nowrap shrink-0 ${
                    activeTab === 'trikot'
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                  }`}
                  title="Datum & Name für Trikotwäsche eintragen"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>Trikotwäsche eintragen</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('leibchen');
                    openMemberEntryModal('leibchen');
                  }}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-bold rounded-xl shadow-sm active:scale-95 transition-all whitespace-nowrap shrink-0 ${
                    activeTab === 'leibchen'
                      ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                  }`}
                  title="Datum & Name für Leibchenwäsche eintragen"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>Leibchenwäsche eintragen</span>
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 whitespace-nowrap">
                <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Nur Lesezugriff (Bitte für Änderungen anmelden)</span>
              </div>
            )}
            {onManualSave && (
              <button
                type="button"
                onClick={onManualSave}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-black rounded-xl shadow-sm active:scale-95 transition-all whitespace-nowrap shrink-0 ${
                  isManualSavedSuccess
                    ? 'bg-red-700 text-white ring-2 ring-red-300'
                    : 'bg-red-600 hover:bg-red-700 text-white'
                }`}
                title="Änderungen im System & Cloud speichern"
              >
                {isManualSavedSuccess ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-white shrink-0" />
                    <span>Gespeichert! ✓</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5 text-white shrink-0" />
                    <span>Speichern</span>
                  </>
                )}
              </button>
            )}
            <SectionBannerEditButton sectionId="waesche" label="Trikot- & Leibchenwäsche" />
          </div>
        </div>

        {/* Compact Reorderable Tab Switcher */}
        <div className="mt-5 pt-4 border-t border-slate-200">
          <SubPageTabBar<WaescheSubTabKey>
            items={[
              {
                id: 'trikot',
                label: `Trikotwäsche-Liste (${items.length})`,
                icon: <Shirt className="w-3.5 h-3.5" />,
                tone: 'red',
                title: 'Trikotwäsche-Liste für Spiele',
              },
              {
                id: 'leibchen',
                label: `Leibchenwäsche-Liste (${leibchenItems.length})`,
                icon: <Layers className="w-3.5 h-3.5" />,
                tone: 'amber',
                title: 'Leibchenwäsche-Liste für Donnerstag-Termine',
              },
            ]}
            defaultOrder={DEFAULT_WAESCHE_TAB_ORDER}
            savedOrder={listOrders?.waescheTabOrder}
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            canReorder={isAdmin && Boolean(onUpdateListOrders)}
            onUpdateOrder={(nextOrder) => onUpdateListOrders?.({ waescheTabOrder: nextOrder })}
            colorScope="waesche"
            savedColors={listOrders?.tabColors}
            onUpdateTabColors={(nextColors) => onUpdateListOrders?.({ tabColors: nextColors })}
          />
        </div>
        </div>
      </SectionBannerContainer>

      {/* TAB 1: TRIKOTWÄSCHE - LIST VIEW */}
      {activeTab === 'trikot' && (
        <div className="space-y-4">
          {/* Rules guidance box (matching Leibchenwäsche rules style) */}
          <div className="bg-red-50 border border-red-200 rounded-3xl p-4 sm:p-5 text-xs text-red-900 space-y-1">
            <div className="flex items-center gap-2">
              <Shirt className="w-5 h-5 text-red-600 shrink-0" />
              <strong className="text-sm text-red-950 font-black">
                Regeln zur Trikotwäsche (Waschen &amp; Trocknen)
              </strong>
            </div>
            <p className="text-red-900 leading-relaxed mt-1">
              <strong>Waschen:</strong> Die Spieltrikots (Rot-Weiß &amp; Schwarz) vor dem Waschen{' '}
              <strong>auf links drehen</strong>, Reißverschlüsse schließen und bei maximal{' '}
              <strong>30°C (max. 40°C Schonwaschgang)</strong> mit Color-/Sportwaschmittel waschen{' '}
              — <strong>keinen Weichspüler</strong> verwenden.{' '}
              <strong>Trocknen:</strong> Die Trikots dürfen{' '}
              <strong>nicht in den Wäschetrockner</strong> (Rückennummern &amp; Beflockung lösen sich!),
              sondern müssen an der <strong>Luft auf einem Bügel oder Wäscheständer trocknen</strong>{' '}
              und dürfen nicht über Drucke gebügelt werden. Rückgabe pünktlich zum nächsten Training oder Spieltag in Kabine 1.
            </p>
          </div>

          {/* List Table View */}
          <div className="bg-white border border-slate-300 rounded-3xl p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div>
                <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                  Kommende {upcomingTrikotPlans.length || 5} Spiele · Trikotwäsche-Planung
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Die nächsten {upcomingTrikotPlans.length || 5} ausstehenden Spiele zur frühzeitigen Familien-Einteilung
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-0.5 rounded-full">
                  Top {upcomingTrikotPlans.length} Spiele · {items.length} gesamt
                </span>
                {isAdmin &&
                  onUpdateListOrders &&
                  (listOrders?.trikotUpcomingOrder?.length || 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateListOrders({ trikotUpcomingOrder: [] })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-bold text-[11px] transition-colors"
                      title="Manuelle Reihenfolge auf Datum-Sortierung zurücksetzen"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Standard-Sortierung</span>
                    </button>
                  )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleOpenAdd}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-xs active:scale-95 transition-all"
                    title="Trikotwäsche manuell hinzufügen"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Manuell planen</span>
                  </button>
                )}
              </div>
            </div>

            {/* Kommende 5 Spiele + Weitere kommende Spiele (alle manuell nach oben/unten verschiebbar) */}
            {allUpcomingTrikotPlans.length > 0 && (() => {
              const allUpcomingTrikotKeys = allUpcomingTrikotPlans.map((p) => p.matchDate);
              const renderUpcomingTrikotRow = (
                plan: (typeof allUpcomingTrikotPlans)[number],
                globalIdx: number,
                isExtra: boolean
              ) => {
                const existing = plan.existingItem;
                const currentPlayerId = existing?.responsiblePlayerId || '';
                const selectedPlayer = players.find((p) => p.id === currentPlayerId);
                const customSavedName =
                  !currentPlayerId &&
                  existing?.responsibleFamily &&
                  existing.responsibleFamily !== 'Noch offen'
                    ? existing.responsibleFamily
                    : '';
                const hasAssignedFamily = Boolean(currentPlayerId || customSavedName);
                const isConfirmed = Boolean(
                  hasAssignedFamily &&
                    (existing?.isFamilyConfirmed ||
                      existing?.status === 'Geplant' ||
                      existing?.status === 'Erledigt')
                );
                const isCustomInputOpen = Boolean(
                  trikotCustomModeByDate[plan.matchDate] ?? Boolean(customSavedName)
                );
                const customInputDraft =
                  trikotCustomTextByDate[plan.matchDate] ?? customSavedName;
                const isFirst = globalIdx === 0;
                const rowKey = plan.matchDate;
                const isBeingDragged =
                  activeDragList === 'trikotUpcomingOrder' && draggedItemKey === rowKey;
                const isDropTarget =
                  activeDragList === 'trikotUpcomingOrder' &&
                  dragOverItemKey === rowKey &&
                  draggedItemKey !== rowKey;

                return (
                  <div
                    key={`${plan.matchDate}-${plan.opponent}`}
                    draggable={isAdmin && Boolean(onUpdateListOrders)}
                    data-reorder-list="trikotUpcomingOrder"
                    data-reorder-key={rowKey}
                    onDragStart={(e) => {
                      const tag = (e.target as HTMLElement)?.tagName;
                      if (!isAdmin || tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') {
                        e.preventDefault();
                        return;
                      }
                      setActiveDragList('trikotUpcomingOrder');
                      setDraggedItemKey(rowKey);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (activeDragList === 'trikotUpcomingOrder' && draggedItemKey && draggedItemKey !== rowKey) {
                        e.preventDefault();
                        if (dragOverItemKey !== rowKey) setDragOverItemKey(rowKey);
                      }
                    }}
                    onDrop={(e) => {
                      if (activeDragList === 'trikotUpcomingOrder' && draggedItemKey) {
                        e.preventDefault();
                        handleReorderDrop('trikotUpcomingOrder', allUpcomingTrikotKeys, draggedItemKey, rowKey);
                      }
                      clearDragState();
                    }}
                    onDragEnd={clearDragState}
                    className={`p-3.5 sm:p-4 rounded-2xl border-2 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs ${
                      isDropTarget
                        ? 'ring-2 ring-red-500 border-red-400 bg-red-50/60 scale-[1.01]'
                        : isBeingDragged
                        ? 'opacity-60 border-dashed border-red-400 bg-red-50/40'
                        : isConfirmed
                        ? 'bg-emerald-50/70 border-emerald-400'
                        : isFirst
                        ? 'bg-red-50/70 border-red-300'
                        : isExtra
                        ? 'bg-white border-slate-200 hover:border-red-300'
                        : 'bg-slate-50/80 border-slate-200 hover:border-red-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-[240px]">
                      {isAdmin && onUpdateListOrders && (
                        <div className="flex flex-col items-center gap-0.5 shrink-0 pr-1 border-r border-slate-200/80">
                          <button
                            type="button"
                            onClick={() =>
                              handleReorderStep('trikotUpcomingOrder', allUpcomingTrikotKeys, rowKey, 'up')
                            }
                            disabled={globalIdx === 0}
                            className="p-0.5 rounded-md text-slate-600 hover:text-red-600 hover:bg-white disabled:opacity-25 disabled:pointer-events-none transition-colors"
                            title="Nach oben schieben"
                            aria-label="Trikotwäsche-Eintrag nach oben schieben"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <div
                            onTouchStart={() => handleGripTouchStart('trikotUpcomingOrder', rowKey)}
                            onTouchMove={(e) => handleGripTouchMove('trikotUpcomingOrder', e)}
                            onTouchEnd={() => handleGripTouchEnd('trikotUpcomingOrder', allUpcomingTrikotKeys)}
                            onTouchCancel={clearDragState}
                            className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 cursor-grab active:cursor-grabbing touch-none"
                            title="Festhalten und hoch-/runterziehen"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleReorderStep('trikotUpcomingOrder', allUpcomingTrikotKeys, rowKey, 'down')
                            }
                            disabled={globalIdx === allUpcomingTrikotPlans.length - 1}
                            className="p-0.5 rounded-md text-slate-600 hover:text-red-600 hover:bg-white disabled:opacity-25 disabled:pointer-events-none transition-colors"
                            title="Nach unten schieben"
                            aria-label="Trikotwäsche-Eintrag nach unten schieben"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      <div
                        className={`px-2.5 py-1.5 rounded-xl bg-white font-mono font-bold text-xs shrink-0 text-center shadow-2xs border ${
                          isFirst ? 'border-red-300 text-red-700' : 'border-slate-300 text-slate-800'
                        }`}
                      >
                        <Calendar className="w-3.5 h-3.5 mx-auto mb-0.5 text-red-600" />
                        <span>{formatDateGerman(plan.matchDate)}</span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                              isFirst
                                ? 'bg-red-600 text-white'
                                : 'bg-slate-200 text-slate-800'
                            }`}
                          >
                            {isFirst ? '1. Nächstes Spiel' : `${globalIdx + 1}. Spiel`}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                              isConfirmed
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-white text-slate-600 border-slate-200'
                            }`}
                          >
                            {isConfirmed ? '✓ Eingeteilt' : 'Noch offen'}
                          </span>
                          {isExtra && isAdmin && onUpdateListOrders && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextTop = [
                                  rowKey,
                                  ...allUpcomingTrikotKeys.filter((k) => k !== rowKey),
                                ];
                                onUpdateListOrders({ trikotUpcomingOrder: nextTop });
                              }}
                              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-black text-[10px]"
                              title="Dieses Spiel ganz nach oben in Top 5 setzen"
                            >
                              <ChevronUp className="w-3 h-3" />
                              <span>Nach oben</span>
                            </button>
                          )}
                        </div>
                        <span className="font-black text-slate-900 text-sm block truncate">
                          {plan.opponent}
                        </span>
                        {existing?.notes && (
                          <span className="text-[11px] text-slate-500 italic block mt-0.5 truncate">
                            "{existing.notes}"
                          </span>
                        )}
                        {trikotSelectHintKey === plan.matchDate && !hasAssignedFamily && (
                          <span className="text-[11px] font-bold text-rose-700 block mt-0.5">
                            Bitte Spielernamen auswählen oder Namen eingeben.
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right: Player Dropdown / Custom Name + Round Checkbox + optional Admin actions */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-2.5 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-200/80">
                      {isReadOnlyGuest ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-700">
                            {selectedPlayer
                              ? `Übernommen: #${selectedPlayer.number} ${selectedPlayer.firstName}`
                              : customSavedName
                              ? `Übernommen: ${customSavedName}`
                              : 'Noch offen'}
                          </span>
                          {onOpenLogin && (
                            <button
                              type="button"
                              onClick={onOpenLogin}
                              className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-[11px] whitespace-nowrap"
                            >
                              Login zum Eintragen →
                            </button>
                          )}
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5 flex-1 sm:flex-initial min-w-0">
                            <div className="w-8 h-8 rounded-full bg-white border border-slate-300 flex items-center justify-center font-bold text-red-600 font-mono text-xs overflow-hidden shrink-0 shadow-xs">
                              {selectedPlayer?.photoUrl ? (
                                <img
                                  src={selectedPlayer.photoUrl}
                                  alt={selectedPlayer.firstName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span>
                                  {selectedPlayer
                                    ? `#${selectedPlayer.number}`
                                    : customSavedName
                                    ? customSavedName.slice(0, 2).toUpperCase()
                                    : '#?'}
                                </span>
                              )}
                            </div>

                            {isCustomInputOpen ? (
                              <div className="flex items-center gap-1 flex-1 sm:w-56">
                                <input
                                  type="text"
                                  aria-label={`Namen für Trikotwäsche am ${plan.matchDate} eingeben`}
                                  value={customInputDraft}
                                  onChange={(e) =>
                                    setTrikotCustomTextByDate((prev) => ({
                                      ...prev,
                                      [plan.matchDate]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const val = (trikotCustomTextByDate[plan.matchDate] ?? customSavedName).trim();
                                      if (!val) {
                                        setTrikotSelectHintKey(plan.matchDate);
                                        return;
                                      }
                                      setTrikotSelectHintKey(null);
                                      onFamilyVolunteerTrikot?.({
                                        matchDate: plan.matchDate,
                                        opponent: plan.opponent,
                                        playerId: '',
                                        customFamilyName: val,
                                        isConfirmed: true,
                                        existingItemId: existing?.id,
                                      });
                                    }
                                  }}
                                  placeholder="Name / Familie eingeben..."
                                  className="flex-1 min-w-0 px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const val = (trikotCustomTextByDate[plan.matchDate] ?? customSavedName).trim();
                                    if (!val) {
                                      setTrikotSelectHintKey(plan.matchDate);
                                      return;
                                    }
                                    setTrikotSelectHintKey(null);
                                    onFamilyVolunteerTrikot?.({
                                      matchDate: plan.matchDate,
                                      opponent: plan.opponent,
                                      playerId: '',
                                      customFamilyName: val,
                                      isConfirmed: true,
                                      existingItemId: existing?.id,
                                    });
                                  }}
                                  className="px-2 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] shrink-0"
                                  title="Eingegebenen Namen speichern"
                                >
                                  OK
                                </button>
                              </div>
                            ) : (
                              <select
                                aria-label={`Spieler für Trikotwäsche am ${plan.matchDate} wählen`}
                                value={currentPlayerId}
                                onChange={(e) => {
                                  const nextPlayerId = e.target.value;
                                  setTrikotSelectHintKey(null);
                                  onFamilyVolunteerTrikot?.({
                                    matchDate: plan.matchDate,
                                    opponent: plan.opponent,
                                    playerId: nextPlayerId,
                                    isConfirmed: Boolean(nextPlayerId),
                                    existingItemId: existing?.id,
                                  });
                                }}
                                className="flex-1 sm:w-52 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 cursor-pointer"
                              >
                                <option value="">-- Spieler / Familie wählen --</option>
                                {selectablePlayers.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    #{p.number} {p.firstName} {p.lastName}
                                  </option>
                                ))}
                              </select>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setTrikotCustomModeByDate((prev) => ({
                                  ...prev,
                                  [plan.matchDate]: !isCustomInputOpen,
                                }))
                              }
                              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 shrink-0 transition-colors"
                              title={isCustomInputOpen ? 'Zur Spielerliste wechseln' : 'Namen frei eingeben'}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              if (!hasAssignedFamily) {
                                setTrikotSelectHintKey(plan.matchDate);
                                return;
                              }
                              setTrikotSelectHintKey(null);
                              onFamilyVolunteerTrikot?.({
                                matchDate: plan.matchDate,
                                opponent: plan.opponent,
                                playerId: currentPlayerId,
                                customFamilyName: !currentPlayerId ? customSavedName : undefined,
                                isConfirmed: !isConfirmed,
                                existingItemId: existing?.id,
                              });
                            }}
                            aria-label={
                              isConfirmed
                                ? 'Trikotwäsche-Zusage zurücknehmen'
                                : 'Trikotwäsche übernehmen'
                            }
                            title={
                              isConfirmed
                                ? 'Bestätigt ✓ (Klicken zum Ändern)'
                                : 'Klicken zum Bestätigen'
                            }
                            className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition-all active:scale-90 ${
                              isConfirmed
                                ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                                : 'bg-white border-slate-300 hover:border-emerald-500 text-transparent'
                            }`}
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                          </button>

                          {isAdmin && existing && (
                            <div className="flex items-center gap-1 pl-1.5 border-l border-slate-200">
                              <button
                                type="button"
                                onClick={() => onUpdateStatus(existing.id, 'Erledigt')}
                                className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10px] transition-colors whitespace-nowrap"
                                title="Als erledigt markieren"
                              >
                                ✓ Erledigt
                              </button>
                              {onUpdateItem && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditTrikot(existing)}
                                  className="p-1 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                  title="Einteilung bearbeiten"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              };

              return (
                <div className="space-y-4">
                  <div className="space-y-2.5">
                    {upcomingTrikotPlans.map((plan, planIdx) =>
                      renderUpcomingTrikotRow(plan, planIdx, false)
                    )}
                  </div>

                  {extraUpcomingTrikotPlans.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-200">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                          Weitere kommende Spiele (ab Platz 6 · {extraUpcomingTrikotPlans.length})
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400">
                          {isAdmin ? '↑ / Ziehen zum Verschieben in Top 5' : ''}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {extraUpcomingTrikotPlans.map((plan, extraIdx) =>
                          renderUpcomingTrikotRow(plan, 5 + extraIdx, true)
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {(() => {
              const topItemIds = new Set(
                allUpcomingTrikotPlans.map((p) => p.existingItem?.id).filter(Boolean)
              );
              const baseOtherTrikotItems = items
                .filter((it) => !topItemIds.has(it.id))
                .sort((a, b) => b.matchDate.localeCompare(a.matchDate));
              const otherTrikotItems = applyManualListOrder(
                baseOtherTrikotItems,
                listOrders?.trikotOtherOrder,
                (it) => it.id
              );
              const otherTrikotKeys = otherTrikotItems.map((it) => it.id);
              if (otherTrikotItems.length === 0 && upcomingTrikotPlans.length === 0) {
                return (
                  <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-2xl text-xs text-slate-500 space-y-2">
                    <p className="font-bold text-slate-700">Noch keine Trikotwäsche geplant.</p>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={handleOpenAdd}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Erste Trikotwäsche manuell planen</span>
                      </button>
                    )}
                  </div>
                );
              }
              if (otherTrikotItems.length === 0) return null;
              return (
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Bisherige &amp; weitere Einträge ({otherTrikotItems.length})
                  </div>
                  {isAdmin &&
                    onUpdateListOrders &&
                    (listOrders?.trikotOtherOrder?.length || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => onUpdateListOrders({ trikotOtherOrder: [] })}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-bold"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        <span>Standard</span>
                      </button>
                    )}
                </div>
                <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
                  {otherTrikotItems.map((item, idx) => {
                  const player = players.find((p) => p.id === item.responsiblePlayerId);
                  const isErledigt = item.status === 'Erledigt';
                  const isGeplant = item.status === 'Geplant';
                  const isBeingDragged =
                    activeDragList === 'trikotOtherOrder' && draggedItemKey === item.id;
                  const isDropTarget =
                    activeDragList === 'trikotOtherOrder' &&
                    dragOverItemKey === item.id &&
                    draggedItemKey !== item.id;

                  return (
                    <div
                      key={item.id}
                      draggable={isAdmin && Boolean(onUpdateListOrders)}
                      data-reorder-list="trikotOtherOrder"
                      data-reorder-key={item.id}
                      onDragStart={(e) => {
                        const tag = (e.target as HTMLElement)?.tagName;
                        if (!isAdmin || tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') {
                          e.preventDefault();
                          return;
                        }
                        setActiveDragList('trikotOtherOrder');
                        setDraggedItemKey(item.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        if (activeDragList === 'trikotOtherOrder' && draggedItemKey && draggedItemKey !== item.id) {
                          e.preventDefault();
                          if (dragOverItemKey !== item.id) setDragOverItemKey(item.id);
                        }
                      }}
                      onDrop={(e) => {
                        if (activeDragList === 'trikotOtherOrder' && draggedItemKey) {
                          e.preventDefault();
                          handleReorderDrop('trikotOtherOrder', otherTrikotKeys, draggedItemKey, item.id);
                        }
                        clearDragState();
                      }}
                      onDragEnd={clearDragState}
                      className={`p-3.5 sm:p-4 transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs ${
                        isDropTarget
                          ? 'bg-red-50 ring-2 ring-inset ring-red-400'
                          : isBeingDragged
                          ? 'opacity-60 bg-red-50/40'
                          : idx % 2 === 0
                          ? 'bg-white'
                          : 'bg-slate-50/60'
                      } hover:bg-red-50/40`}
                    >
                      {/* Left: Reorder + Date + Match */}
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-[240px]">
                        {isAdmin && onUpdateListOrders && (
                          <div className="flex flex-col items-center gap-0.5 shrink-0 pr-1 border-r border-slate-200">
                            <button
                              type="button"
                              onClick={() =>
                                handleReorderStep('trikotOtherOrder', otherTrikotKeys, item.id, 'up')
                              }
                              disabled={idx === 0}
                              className="p-0.5 rounded-md text-slate-600 hover:text-red-600 hover:bg-white disabled:opacity-25 disabled:pointer-events-none"
                              title="Nach oben schieben"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <div
                              onTouchStart={() => handleGripTouchStart('trikotOtherOrder', item.id)}
                              onTouchMove={(e) => handleGripTouchMove('trikotOtherOrder', e)}
                              onTouchEnd={() => handleGripTouchEnd('trikotOtherOrder', otherTrikotKeys)}
                              onTouchCancel={clearDragState}
                              className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 cursor-grab active:cursor-grabbing touch-none"
                              title="Festhalten und hoch-/runterziehen"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleReorderStep('trikotOtherOrder', otherTrikotKeys, item.id, 'down')
                              }
                              disabled={idx === otherTrikotItems.length - 1}
                              className="p-0.5 rounded-md text-slate-600 hover:text-red-600 hover:bg-white disabled:opacity-25 disabled:pointer-events-none"
                              title="Nach unten schieben"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        <div className="px-2.5 py-1.5 rounded-xl bg-slate-100 border border-slate-300 font-mono font-bold text-slate-800 text-xs shrink-0 text-center">
                          <Calendar className="w-3.5 h-3.5 mx-auto mb-0.5 text-red-600" />
                          <span>{formatDateGerman(item.matchDate)}</span>
                        </div>

                        <div>
                          <span className="font-extrabold text-slate-900 text-sm block">
                            {item.opponent}
                          </span>
                          {item.notes && (
                            <span className="text-[11px] text-slate-500 italic block mt-0.5">
                              "{item.notes}"
                            </span>
                          )}
                          {isAdmin &&
                            onUpdateListOrders &&
                            item.status !== 'Erledigt' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextTop = [
                                    item.matchDate,
                                    ...allUpcomingTrikotPlans
                                      .map((p) => p.matchDate)
                                      .filter((d) => d !== item.matchDate),
                                  ];
                                  onUpdateListOrders({ trikotUpcomingOrder: nextTop });
                                }}
                                className="mt-1 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-black text-[10px]"
                              >
                                <ChevronUp className="w-3 h-3" />
                                <span>Nach oben in Top 5</span>
                              </button>
                            )}
                        </div>
                      </div>

                      {/* Middle: Responsible Family & Player */}
                      <div className="flex items-center gap-2.5 min-w-[200px]">
                        <div className="w-8 h-8 rounded-full bg-white border border-slate-300 flex items-center justify-center font-bold text-red-600 font-mono text-xs overflow-hidden shrink-0 shadow-xs">
                          {player?.photoUrl ? (
                            <img
                              src={player.photoUrl}
                              alt={player.firstName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span>#{player?.number || '—'}</span>
                          )}
                        </div>

                        <div>
                          <span className="font-bold text-slate-900 text-xs block">
                            {player && item.responsibleFamily.startsWith('Familie ')
                              ? `Familie ${player.firstName} (#${player.number})`
                              : item.responsibleFamily}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            Spieler: {player ? `${player.firstName} (${player.position})` : 'C1-Kader'}
                          </span>
                        </div>
                      </div>

                      {/* Right: Status badge & Actions */}
                      <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-200">
                        <span
                          className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-xl border ${
                            isErledigt
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : isGeplant
                              ? 'bg-amber-50 text-amber-800 border-amber-300'
                              : 'bg-slate-100 text-slate-700 border-slate-300'
                          }`}
                        >
                          {isErledigt ? '✓ ' : ''}{item.status}
                        </span>

                        {isAdmin && (
                          <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(item.id, 'Erledigt')}
                              className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10px] transition-colors"
                              title="Als erledigt markieren"
                            >
                              ✓ Erledigt
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(item.id, 'Geplant')}
                              className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-[10px] transition-colors"
                              title="Auf Geplant setzen"
                            >
                              Geplant
                            </button>
                            {onUpdateItem && (
                              <button
                                type="button"
                                onClick={() => handleOpenEditTrikot(item)}
                                className="p-1 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                title="Einteilung bearbeiten"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteItem(item.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Einteilung löschen"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                </div>
              </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* TAB 2: LEIBCHENWÄSCHE - LIST VIEW */}
      {activeTab === 'leibchen' && (
        <div className="space-y-4">
          {/* Rules guidance box */}
          <div className="bg-amber-50 border border-amber-200 rounded-3xl p-4 sm:p-5 text-xs text-amber-900 space-y-1">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-amber-600" />
              <strong className="text-sm text-amber-950 font-black">
                Regeln zur Leibchenwäsche ({effectiveRhythmWeeks}-Wochen-Rhythmus)
              </strong>
            </div>
            <p className="text-amber-800 leading-relaxed mt-1">
              Die Trainingsleibchen (20 Stück in Rot &amp; Gelb) werden{' '}
              <strong>
                {effectiveRhythmWeeks === 1
                  ? 'jede Woche donnerstags'
                  : `alle ${effectiveRhythmWeeks} Wochen donnerstags`}
              </strong>{' '}
              nach Trainingsende (20:00 Uhr) von der eingeteilten Familie mitgenommen, bei{' '}
              <strong>40°C gewaschen</strong> und zum nächsten Dienstagstraining (18:30 Uhr) wieder frisch an die Kabine 1 mitgebracht.
            </p>
          </div>

          {/* List Table View */}
          <div className="bg-white border border-slate-300 rounded-3xl p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div>
                <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                  Kommende {upcomingLeibchenPlans.length || 5} Termine · Leibchenwäsche-Planung
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  Die nächsten {upcomingLeibchenPlans.length || 5} geplanten Donnerstage im{' '}
                  {effectiveRhythmWeeks}-Wochen-Rhythmus
                  {leibchenStartDate ? ` · Start-KW: ${formatKwShort(leibchenStartDate)}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full tabular-nums">
                  Top {upcomingLeibchenPlans.length} Termine · {effectiveRhythmWeeks}-Wochen-Rhythmus
                </span>
                {isAdmin &&
                  onUpdateListOrders &&
                  (listOrders?.leibchenUpcomingOrder?.length || 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateListOrders({ leibchenUpcomingOrder: [] })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-bold text-[11px] transition-colors"
                      title="Manuelle Reihenfolge auf Datum-Sortierung zurücksetzen"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Standard-Sortierung</span>
                    </button>
                  )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleOpenAddLeibchen}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-xs active:scale-95 transition-all"
                    title="Leibchenwäsche manuell hinzufügen"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Manuell planen</span>
                  </button>
                )}
              </div>
            </div>

            {/* Admin / Trainer Rhythm & Manual KW Settings Bar */}
            {isAdmin && onUpdateLeibchenSettings && (() => {
              const firstThu = getCurrentOrNextThursdayISO();
              const kwOptions: Array<{ iso: string; label: string }> = [];
              for (let i = 0; i < 20; i++) {
                const iso = addDaysIso(firstThu, i * 7);
                const d = parseIsoNoon(iso);
                const shortDate = d
                  ? d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
                  : iso;
                kwOptions.push({
                  iso,
                  label: `${formatKwShort(iso)} · Do., ${shortDate}`,
                });
              }
              if (leibchenStartDate && !kwOptions.some((o) => o.iso === leibchenStartDate)) {
                const d = parseIsoNoon(leibchenStartDate);
                const shortDate = d
                  ? d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
                  : leibchenStartDate;
                kwOptions.unshift({
                  iso: leibchenStartDate,
                  label: `${formatKwShort(leibchenStartDate)} · ${shortDate}`,
                });
              }

              return (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    {/* Weekly Interval Control */}
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-slate-700 whitespace-nowrap">
                        Wochen-Rhythmus:
                      </span>
                      <div className="inline-flex items-center bg-white border border-slate-300 rounded-xl overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateLeibchenSettings({
                              leibchenRhythmWeeks: Math.max(1, effectiveRhythmWeeks - 1),
                            })
                          }
                          disabled={effectiveRhythmWeeks <= 1}
                          className="px-2 py-1 font-black text-slate-700 hover:bg-slate-100 disabled:opacity-35 transition-colors cursor-pointer"
                          title="Rhythmus um 1 Woche verkürzen"
                        >
                          −
                        </button>
                        <select
                          aria-label="Leibchenwäsche Wochen-Rhythmus auswählen"
                          value={effectiveRhythmWeeks}
                          onChange={(e) =>
                            onUpdateLeibchenSettings({
                              leibchenRhythmWeeks: Number(e.target.value),
                            })
                          }
                          className="px-2 py-1 bg-white text-xs font-black text-slate-900 focus:outline-none tabular-nums cursor-pointer"
                        >
                          {Array.from({ length: 12 }, (_, idx) => idx + 1).map((w) => (
                            <option key={w} value={w}>
                              {w === 1 ? 'Alle 1 Woche (wöchentlich)' : `Alle ${w} Wochen`}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateLeibchenSettings({
                              leibchenRhythmWeeks: Math.min(12, effectiveRhythmWeeks + 1),
                            })
                          }
                          disabled={effectiveRhythmWeeks >= 12}
                          className="px-2 py-1 font-black text-slate-700 hover:bg-slate-100 disabled:opacity-35 transition-colors cursor-pointer"
                          title="Rhythmus um 1 Woche verlängern"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* Start-KW Manual Anchor Control */}
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-slate-700 whitespace-nowrap">
                        KW manuell ab:
                      </span>
                      <select
                        aria-label="Start-Kalenderwoche (KW) für Leibchenwäsche wählen"
                        value={leibchenStartDate || ''}
                        onChange={(e) =>
                          onUpdateLeibchenSettings({
                            leibchenStartDate: e.target.value,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 tabular-nums cursor-pointer"
                      >
                        <option value="">Automatisch (nach letztem Termin)</option>
                        {kwOptions.map((opt) => (
                          <option key={opt.iso} value={opt.iso}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      {leibchenStartDate && (
                        <button
                          type="button"
                          onClick={() => onUpdateLeibchenSettings({ leibchenStartDate: '' })}
                          className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-bold text-slate-600 transition-colors"
                          title="Manuelle KW-Vorgabe zurücksetzen"
                        >
                          Auto
                        </button>
                      )}
                    </div>
                  </div>

                  <span className="text-[11px] text-slate-500 font-medium tabular-nums">
                    Aktuell: {effectiveRhythmWeeks === 1 ? '1 Woche' : `${effectiveRhythmWeeks} Wochen`}
                    {upcomingLeibchenPlans[0]
                      ? ` · Nächster: ${formatKwShort(upcomingLeibchenPlans[0].thursdayDate)}`
                      : ''}
                  </span>
                </div>
              );
            })()}

            {/* Kommende 5 Termine · Automatische oberste Planungszeilen */}
            {upcomingLeibchenPlans.length > 0 && (
              <div className="space-y-2.5">
                {(() => {
                  const allUpcomingLeibchenKeys = allUpcomingLeibchenPlans.map((p) => p.thursdayDate);
                  return upcomingLeibchenPlans.map((plan, planIdx) => {
                  const existing = plan.existingItem;
                  const currentPlayerId = existing?.responsiblePlayerId || '';
                  const selectedPlayer = players.find((p) => p.id === currentPlayerId);
                  const customSavedName =
                    !currentPlayerId &&
                    existing?.responsibleFamily &&
                    existing.responsibleFamily !== 'Noch offen'
                      ? existing.responsibleFamily
                      : '';
                  const hasAssignedFamily = Boolean(currentPlayerId || customSavedName);
                  const isConfirmed = Boolean(
                    hasAssignedFamily &&
                      (existing?.isFamilyConfirmed ||
                        existing?.status === 'Geplant' ||
                        existing?.status === 'Erledigt')
                  );
                  const isCustomInputOpen = Boolean(
                    leibchenCustomModeByDate[plan.thursdayDate] ?? Boolean(customSavedName)
                  );
                  const customInputDraft =
                    leibchenCustomTextByDate[plan.thursdayDate] ?? customSavedName;
                  const isFirst = planIdx === 0;
                  const rowKey = plan.thursdayDate;
                  const isBeingDragged =
                    activeDragList === 'leibchenUpcomingOrder' && draggedItemKey === rowKey;
                  const isDropTarget =
                    activeDragList === 'leibchenUpcomingOrder' &&
                    dragOverItemKey === rowKey &&
                    draggedItemKey !== rowKey;

                  return (
                    <div
                      key={plan.thursdayDate}
                      draggable={isAdmin && Boolean(onUpdateListOrders)}
                      data-reorder-list="leibchenUpcomingOrder"
                      data-reorder-key={rowKey}
                      onDragStart={(e) => {
                        const tag = (e.target as HTMLElement)?.tagName;
                        if (!isAdmin || tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') {
                          e.preventDefault();
                          return;
                        }
                        setActiveDragList('leibchenUpcomingOrder');
                        setDraggedItemKey(rowKey);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        if (activeDragList === 'leibchenUpcomingOrder' && draggedItemKey && draggedItemKey !== rowKey) {
                          e.preventDefault();
                          if (dragOverItemKey !== rowKey) setDragOverItemKey(rowKey);
                        }
                      }}
                      onDrop={(e) => {
                        if (activeDragList === 'leibchenUpcomingOrder' && draggedItemKey) {
                          e.preventDefault();
                          handleReorderDrop('leibchenUpcomingOrder', allUpcomingLeibchenKeys, draggedItemKey, rowKey);
                        }
                        clearDragState();
                      }}
                      onDragEnd={clearDragState}
                      className={`p-3.5 sm:p-4 rounded-2xl border-2 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs ${
                        isDropTarget
                          ? 'ring-2 ring-amber-500 border-amber-400 bg-amber-50/70 scale-[1.01]'
                          : isBeingDragged
                          ? 'opacity-60 border-dashed border-amber-400 bg-amber-50/40'
                          : isConfirmed
                          ? 'bg-emerald-50/70 border-emerald-400'
                          : isFirst
                          ? 'bg-amber-50/70 border-amber-300'
                          : 'bg-slate-50/80 border-slate-200 hover:border-amber-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-[240px]">
                        {isAdmin && onUpdateListOrders && (
                          <div className="flex flex-col items-center gap-0.5 shrink-0 pr-1 border-r border-slate-200/80">
                            <button
                              type="button"
                              onClick={() =>
                                handleReorderStep('leibchenUpcomingOrder', allUpcomingLeibchenKeys, rowKey, 'up')
                              }
                              disabled={planIdx === 0}
                              className="p-0.5 rounded-md text-slate-600 hover:text-amber-700 hover:bg-white disabled:opacity-25 disabled:pointer-events-none transition-colors"
                              title="Nach oben schieben"
                              aria-label="Leibchenwäsche-Eintrag nach oben schieben"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <div
                              onTouchStart={() => handleGripTouchStart('leibchenUpcomingOrder', rowKey)}
                              onTouchMove={(e) => handleGripTouchMove('leibchenUpcomingOrder', e)}
                              onTouchEnd={() => handleGripTouchEnd('leibchenUpcomingOrder', allUpcomingLeibchenKeys)}
                              onTouchCancel={clearDragState}
                              className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 cursor-grab active:cursor-grabbing touch-none"
                              title="Festhalten und hoch-/runterziehen"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleReorderStep('leibchenUpcomingOrder', allUpcomingLeibchenKeys, rowKey, 'down')
                              }
                              disabled={planIdx === allUpcomingLeibchenPlans.length - 1}
                              className="p-0.5 rounded-md text-slate-600 hover:text-amber-700 hover:bg-white disabled:opacity-25 disabled:pointer-events-none transition-colors"
                              title="Nach unten schieben"
                              aria-label="Leibchenwäsche-Eintrag nach unten schieben"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        <div
                          className={`px-2.5 py-1.5 rounded-xl bg-white font-mono font-bold text-xs shrink-0 text-center shadow-2xs border ${
                            isFirst ? 'border-amber-300 text-amber-900' : 'border-slate-300 text-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-center gap-1 mb-0.5 text-[10px] font-black text-amber-700 tabular-nums">
                            <Calendar className="w-3 h-3 text-amber-600" />
                            <span>{formatKwShort(plan.thursdayDate)}</span>
                          </div>
                          <span>{formatDateGerman(plan.thursdayDate)}</span>
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                                isFirst
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-slate-200 text-slate-800'
                              }`}
                            >
                              {isFirst ? '1. Nächster Termin' : `${planIdx + 1}. Termin`}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                isConfirmed
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : 'bg-white text-slate-600 border-slate-200'
                              }`}
                            >
                              {isConfirmed ? '✓ Eingeteilt' : 'Noch offen'}
                            </span>
                          </div>
                          <span className="font-black text-slate-900 text-sm block truncate">
                            Trainingsleibchen (20 Stück)
                          </span>
                          {existing?.notes && (
                            <span className="text-[11px] text-slate-500 italic block mt-0.5 truncate">
                              "{existing.notes}"
                            </span>
                          )}
                          {leibchenSelectHintKey === plan.thursdayDate && !hasAssignedFamily && (
                            <span className="text-[11px] font-bold text-rose-700 block mt-0.5">
                              Bitte Spielernamen auswählen oder Namen eingeben.
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right: Player Dropdown / Custom Name + Round Checkbox + optional Admin actions */}
                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-2.5 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-200/80">
                        {isReadOnlyGuest ? (
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-700">
                              {selectedPlayer
                                ? `Übernommen: #${selectedPlayer.number} ${selectedPlayer.firstName}`
                                : customSavedName
                                ? `Übernommen: ${customSavedName}`
                                : 'Noch offen'}
                            </span>
                            {onOpenLogin && (
                              <button
                                type="button"
                                onClick={onOpenLogin}
                                className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-[11px] whitespace-nowrap"
                              >
                                Login zum Eintragen →
                              </button>
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-1.5 flex-1 sm:flex-initial min-w-0">
                              <div className="w-8 h-8 rounded-full bg-white border border-slate-300 flex items-center justify-center font-bold text-amber-700 font-mono text-xs overflow-hidden shrink-0 shadow-xs">
                                {selectedPlayer?.photoUrl ? (
                                  <img
                                    src={selectedPlayer.photoUrl}
                                    alt={selectedPlayer.firstName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span>
                                    {selectedPlayer
                                      ? `#${selectedPlayer.number}`
                                      : customSavedName
                                      ? customSavedName.slice(0, 2).toUpperCase()
                                      : '#?'}
                                  </span>
                                )}
                              </div>

                              {isCustomInputOpen ? (
                                <div className="flex items-center gap-1 flex-1 sm:w-56">
                                  <input
                                    type="text"
                                    aria-label={`Namen für Leibchenwäsche am ${plan.thursdayDate} eingeben`}
                                    value={customInputDraft}
                                    onChange={(e) =>
                                      setLeibchenCustomTextByDate((prev) => ({
                                        ...prev,
                                        [plan.thursdayDate]: e.target.value,
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        const val = (
                                          leibchenCustomTextByDate[plan.thursdayDate] ??
                                          customSavedName
                                        ).trim();
                                        if (!val) {
                                          setLeibchenSelectHintKey(plan.thursdayDate);
                                          return;
                                        }
                                        setLeibchenSelectHintKey(null);
                                        onFamilyVolunteerLeibchen?.({
                                          thursdayDate: plan.thursdayDate,
                                          playerId: '',
                                          customFamilyName: val,
                                          isConfirmed: true,
                                          existingItemId: existing?.id,
                                        });
                                      }
                                    }}
                                    placeholder="Name / Familie eingeben..."
                                    className="flex-1 min-w-0 px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const val = (
                                        leibchenCustomTextByDate[plan.thursdayDate] ??
                                        customSavedName
                                      ).trim();
                                      if (!val) {
                                        setLeibchenSelectHintKey(plan.thursdayDate);
                                        return;
                                      }
                                      setLeibchenSelectHintKey(null);
                                      onFamilyVolunteerLeibchen?.({
                                        thursdayDate: plan.thursdayDate,
                                        playerId: '',
                                        customFamilyName: val,
                                        isConfirmed: true,
                                        existingItemId: existing?.id,
                                      });
                                    }}
                                    className="px-2 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] shrink-0"
                                    title="Eingegebenen Namen speichern"
                                  >
                                    OK
                                  </button>
                                </div>
                              ) : (
                                <select
                                  aria-label={`Spieler für Leibchenwäsche am ${plan.thursdayDate} wählen`}
                                  value={currentPlayerId}
                                  onChange={(e) => {
                                    const nextPlayerId = e.target.value;
                                    setLeibchenSelectHintKey(null);
                                    onFamilyVolunteerLeibchen?.({
                                      thursdayDate: plan.thursdayDate,
                                      playerId: nextPlayerId,
                                      isConfirmed: Boolean(nextPlayerId),
                                      existingItemId: existing?.id,
                                    });
                                  }}
                                  className="flex-1 sm:w-52 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 cursor-pointer"
                                >
                                  <option value="">-- Spieler / Familie wählen --</option>
                                  {selectablePlayers.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      #{p.number} {p.firstName} {p.lastName}
                                    </option>
                                  ))}
                                </select>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  setLeibchenCustomModeByDate((prev) => ({
                                    ...prev,
                                    [plan.thursdayDate]: !isCustomInputOpen,
                                  }))
                                }
                                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 shrink-0 transition-colors"
                                title={isCustomInputOpen ? 'Zur Spielerliste wechseln' : 'Namen frei eingeben'}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                if (!hasAssignedFamily) {
                                  setLeibchenSelectHintKey(plan.thursdayDate);
                                  return;
                                }
                                setLeibchenSelectHintKey(null);
                                onFamilyVolunteerLeibchen?.({
                                  thursdayDate: plan.thursdayDate,
                                  playerId: currentPlayerId,
                                  customFamilyName: !currentPlayerId ? customSavedName : undefined,
                                  isConfirmed: !isConfirmed,
                                  existingItemId: existing?.id,
                                });
                              }}
                              aria-label={
                                isConfirmed
                                  ? 'Leibchenwäsche-Zusage zurücknehmen'
                                  : 'Leibchenwäsche übernehmen'
                              }
                              title={
                                isConfirmed
                                  ? 'Bestätigt ✓ (Klicken zum Ändern)'
                                  : 'Klicken zum Bestätigen'
                              }
                              className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition-all active:scale-90 ${
                                isConfirmed
                                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                                  : 'bg-white border-slate-300 hover:border-emerald-500 text-transparent'
                              }`}
                            >
                              <Check className="w-4 h-4 stroke-[3]" />
                            </button>

                            {isAdmin && existing && (
                              <div className="flex items-center gap-1 pl-1.5 border-l border-slate-200">
                                <button
                                  type="button"
                                  onClick={() => onUpdateLeibchenStatus(existing.id, 'Erledigt')}
                                  className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10px] transition-colors whitespace-nowrap"
                                  title="Als erledigt markieren"
                                >
                                  ✓ Erledigt
                                </button>
                                {onUpdateLeibchenItem && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditLeibchen(existing)}
                                    className="p-1 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                    title="Einteilung bearbeiten"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                });
                })()}
              </div>
            )}

            {extraUpcomingLeibchenPlans.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Weitere kommende Termine (ab Platz 6 · {extraUpcomingLeibchenPlans.length})
                  </span>
                  {isAdmin && (
                    <span className="text-[10px] font-semibold text-slate-400">
                      ↑ / Ziehen zum Verschieben in Top 5
                    </span>
                  )}
                </div>
                <div className="space-y-2">
                  {(() => {
                    const allUpcomingLeibchenKeys = allUpcomingLeibchenPlans.map((p) => p.thursdayDate);
                    return extraUpcomingLeibchenPlans.map((plan, extraIdx) => {
                      const globalIdx = 5 + extraIdx;
                      const existing = plan.existingItem;
                      const rowKey = plan.thursdayDate;
                      const selectedPlayer = players.find((p) => p.id === (existing?.responsiblePlayerId || ''));
                      return (
                        <div
                          key={plan.thursdayDate}
                          draggable={isAdmin && Boolean(onUpdateListOrders)}
                          data-reorder-list="leibchenUpcomingOrder"
                          data-reorder-key={rowKey}
                          onDragStart={(e) => {
                            if (!isAdmin) {
                              e.preventDefault();
                              return;
                            }
                            setActiveDragList('leibchenUpcomingOrder');
                            setDraggedItemKey(rowKey);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragOver={(e) => {
                            if (activeDragList === 'leibchenUpcomingOrder' && draggedItemKey && draggedItemKey !== rowKey) {
                              e.preventDefault();
                              if (dragOverItemKey !== rowKey) setDragOverItemKey(rowKey);
                            }
                          }}
                          onDrop={(e) => {
                            if (activeDragList === 'leibchenUpcomingOrder' && draggedItemKey) {
                              e.preventDefault();
                              handleReorderDrop('leibchenUpcomingOrder', allUpcomingLeibchenKeys, draggedItemKey, rowKey);
                            }
                            clearDragState();
                          }}
                          onDragEnd={clearDragState}
                          className="p-3 rounded-2xl border border-slate-200 bg-white hover:border-amber-300 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-[200px]">
                            {isAdmin && onUpdateListOrders && (
                              <div className="flex flex-col items-center gap-0.5 shrink-0 pr-1 border-r border-slate-200">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleReorderStep('leibchenUpcomingOrder', allUpcomingLeibchenKeys, rowKey, 'up')
                                  }
                                  className="p-0.5 rounded-md text-slate-600 hover:text-amber-700"
                                  title="Nach oben schieben"
                                >
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </button>
                                <div
                                  onTouchStart={() => handleGripTouchStart('leibchenUpcomingOrder', rowKey)}
                                  onTouchMove={(e) => handleGripTouchMove('leibchenUpcomingOrder', e)}
                                  onTouchEnd={() => handleGripTouchEnd('leibchenUpcomingOrder', allUpcomingLeibchenKeys)}
                                  onTouchCancel={clearDragState}
                                  className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 cursor-grab touch-none"
                                >
                                  <GripVertical className="w-3.5 h-3.5" />
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleReorderStep('leibchenUpcomingOrder', allUpcomingLeibchenKeys, rowKey, 'down')
                                  }
                                  disabled={globalIdx === allUpcomingLeibchenPlans.length - 1}
                                  className="p-0.5 rounded-md text-slate-600 hover:text-amber-700 disabled:opacity-25"
                                  title="Nach unten schieben"
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                            <span className="font-mono font-bold text-amber-700 tabular-nums">
                              {formatKwShort(plan.thursdayDate)}
                            </span>
                            <span className="font-mono font-bold text-slate-800">{formatDateGerman(plan.thursdayDate)}</span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-black text-[10px]">
                              {globalIdx + 1}. Termin
                            </span>
                            {selectedPlayer && (
                              <span className="font-bold text-emerald-800">
                                #{selectedPlayer.number} {selectedPlayer.firstName}
                              </span>
                            )}
                          </div>
                          {isAdmin && (
                            <div className="flex items-center gap-1.5">
                              {existing && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateLeibchenStatus?.(existing.id, 'Erledigt')}
                                  className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10px] transition-colors whitespace-nowrap"
                                  title="Als erledigt markieren"
                                >
                                  ✓ Erledigt
                                </button>
                              )}
                              {onUpdateListOrders && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateListOrders({
                                      leibchenUpcomingOrder: [
                                        rowKey,
                                        ...allUpcomingLeibchenKeys.filter((k) => k !== rowKey),
                                      ],
                                    })
                                  }
                                  className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-black text-[10px]"
                                >
                                  <ChevronUp className="w-3 h-3" />
                                  <span>Nach oben</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            )}

            {(() => {
              const topItemIds = new Set(
                allUpcomingLeibchenPlans.map((p) => p.existingItem?.id).filter(Boolean)
              );
              const baseOtherLeibchenItems = leibchenItems
                .filter((it) => !topItemIds.has(it.id))
                .sort((a, b) => b.thursdayDate.localeCompare(a.thursdayDate));
              const otherLeibchenItems = applyManualListOrder(
                baseOtherLeibchenItems,
                listOrders?.leibchenOtherOrder,
                (it) => it.id
              );
              const otherLeibchenKeys = otherLeibchenItems.map((it) => it.id);
              if (otherLeibchenItems.length === 0 && upcomingLeibchenPlans.length === 0) {
                return (
                  <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-2xl text-xs text-slate-500 space-y-2">
                    <p className="font-bold text-slate-700">Noch keine Leibchenwäsche geplant.</p>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={handleOpenAddLeibchen}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Erste Leibchenwäsche manuell planen</span>
                      </button>
                    )}
                  </div>
                );
              }
              if (otherLeibchenItems.length === 0) return null;
              return (
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Bisherige &amp; weitere Termine ({otherLeibchenItems.length})
                  </div>
                  {isAdmin &&
                    onUpdateListOrders &&
                    (listOrders?.leibchenOtherOrder?.length || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => onUpdateListOrders({ leibchenOtherOrder: [] })}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-bold"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        <span>Standard</span>
                      </button>
                    )}
                </div>
                <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
                  {otherLeibchenItems.map((item, idx) => {
                  const player = players.find((p) => p.id === item.responsiblePlayerId);
                  const isErledigt = item.status === 'Erledigt';
                  const isGeplant = item.status === 'Geplant';
                  const isBeingDragged =
                    activeDragList === 'leibchenOtherOrder' && draggedItemKey === item.id;
                  const isDropTarget =
                    activeDragList === 'leibchenOtherOrder' &&
                    dragOverItemKey === item.id &&
                    draggedItemKey !== item.id;

                  return (
                    <div
                      key={item.id}
                      draggable={isAdmin && Boolean(onUpdateListOrders)}
                      data-reorder-list="leibchenOtherOrder"
                      data-reorder-key={item.id}
                      onDragStart={(e) => {
                        const tag = (e.target as HTMLElement)?.tagName;
                        if (!isAdmin || tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') {
                          e.preventDefault();
                          return;
                        }
                        setActiveDragList('leibchenOtherOrder');
                        setDraggedItemKey(item.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        if (activeDragList === 'leibchenOtherOrder' && draggedItemKey && draggedItemKey !== item.id) {
                          e.preventDefault();
                          if (dragOverItemKey !== item.id) setDragOverItemKey(item.id);
                        }
                      }}
                      onDrop={(e) => {
                        if (activeDragList === 'leibchenOtherOrder' && draggedItemKey) {
                          e.preventDefault();
                          handleReorderDrop('leibchenOtherOrder', otherLeibchenKeys, draggedItemKey, item.id);
                        }
                        clearDragState();
                      }}
                      onDragEnd={clearDragState}
                      className={`p-3.5 sm:p-4 transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs ${
                        isDropTarget
                          ? 'bg-amber-50 ring-2 ring-inset ring-amber-400'
                          : isBeingDragged
                          ? 'opacity-60 bg-amber-50/40'
                          : idx % 2 === 0
                          ? 'bg-white'
                          : 'bg-slate-50/60'
                      } hover:bg-amber-50/40`}
                    >
                      {/* Left: Reorder + Date */}
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-[240px]">
                        {isAdmin && onUpdateListOrders && (
                          <div className="flex flex-col items-center gap-0.5 shrink-0 pr-1 border-r border-slate-200">
                            <button
                              type="button"
                              onClick={() =>
                                handleReorderStep('leibchenOtherOrder', otherLeibchenKeys, item.id, 'up')
                              }
                              disabled={idx === 0}
                              className="p-0.5 rounded-md text-slate-600 hover:text-amber-700 hover:bg-white disabled:opacity-25 disabled:pointer-events-none"
                              title="Nach oben schieben"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <div
                              onTouchStart={() => handleGripTouchStart('leibchenOtherOrder', item.id)}
                              onTouchMove={(e) => handleGripTouchMove('leibchenOtherOrder', e)}
                              onTouchEnd={() => handleGripTouchEnd('leibchenOtherOrder', otherLeibchenKeys)}
                              onTouchCancel={clearDragState}
                              className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 cursor-grab active:cursor-grabbing touch-none"
                              title="Festhalten und hoch-/runterziehen"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleReorderStep('leibchenOtherOrder', otherLeibchenKeys, item.id, 'down')
                              }
                              disabled={idx === otherLeibchenItems.length - 1}
                              className="p-0.5 rounded-md text-slate-600 hover:text-amber-700 hover:bg-white disabled:opacity-25 disabled:pointer-events-none"
                              title="Nach unten schieben"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        <div className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-300 font-mono font-bold text-amber-900 text-xs shrink-0 text-center">
                          <div className="flex items-center justify-center gap-1 mb-0.5 text-[10px] font-black text-amber-700 tabular-nums">
                            <Calendar className="w-3 h-3 text-amber-600" />
                            <span>{formatKwShort(item.thursdayDate)}</span>
                          </div>
                          <span>{formatDateGerman(item.thursdayDate)}</span>
                        </div>

                        <div>
                          <span className="font-extrabold text-slate-900 text-sm block">
                            Trainingsleibchen (20 Stück)
                          </span>
                          {item.notes && (
                            <span className="text-[11px] text-slate-500 italic block mt-0.5">
                              "{item.notes}"
                            </span>
                          )}
                          {isAdmin &&
                            onUpdateListOrders &&
                            item.status !== 'Erledigt' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextTop = [
                                    item.thursdayDate,
                                    ...upcomingLeibchenPlans
                                      .map((p) => p.thursdayDate)
                                      .filter((d) => d !== item.thursdayDate),
                                  ];
                                  onUpdateListOrders({ leibchenUpcomingOrder: nextTop });
                                }}
                                className="mt-1 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-black text-[10px]"
                              >
                                <ChevronUp className="w-3 h-3" />
                                <span>Nach oben in Top 5</span>
                              </button>
                            )}
                        </div>
                      </div>

                      {/* Middle: Responsible Family */}
                      <div className="flex items-center gap-2.5 min-w-[200px]">
                        <div className="w-8 h-8 rounded-full bg-white border border-slate-300 flex items-center justify-center font-bold text-amber-700 font-mono text-xs overflow-hidden shrink-0 shadow-xs">
                          {player?.photoUrl ? (
                            <img
                              src={player.photoUrl}
                              alt={player.firstName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span>#{player?.number || '—'}</span>
                          )}
                        </div>

                        <div>
                          <span className="font-bold text-slate-900 text-xs block">
                            {player && item.responsibleFamily.startsWith('Familie ')
                              ? `Familie ${player.firstName} (#${player.number})`
                              : item.responsibleFamily}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            Spieler: {player ? `${player.firstName} (${player.position})` : 'C1-Kader'}
                          </span>
                        </div>
                      </div>

                      {/* Right: Status badge & Actions */}
                      <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-200">
                        <span
                          className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-xl border ${
                            isErledigt
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : isGeplant
                              ? 'bg-amber-50 text-amber-800 border-amber-300'
                              : 'bg-slate-100 text-slate-700 border-slate-300'
                          }`}
                        >
                          {isErledigt ? '✓ ' : ''}{item.status}
                        </span>

                        {isAdmin && (
                          <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
                            <button
                              type="button"
                              onClick={() => onUpdateLeibchenStatus(item.id, 'Erledigt')}
                              className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10px] transition-colors"
                              title="Als erledigt markieren"
                            >
                              ✓ Erledigt
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateLeibchenStatus(item.id, 'Geplant')}
                              className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-[10px] transition-colors"
                              title="Auf Geplant setzen"
                            >
                              Geplant
                            </button>
                            {onUpdateLeibchenItem && (
                              <button
                                type="button"
                                onClick={() => handleOpenEditLeibchen(item)}
                                className="p-1 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                title="Einteilung bearbeiten"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteLeibchenItem(item.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Einteilung löschen"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                </div>
              </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Modal: Trikotwäsche manuell planen / bearbeiten */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-200 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Shirt className="w-5 h-5 text-red-600" />
                <span>{editingTrikotItem ? 'Trikotwäsche bearbeiten' : 'Trikotwäsche manuell planen'}</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingTrikotItem(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {matchEvents.length > 0 && (
                <div>
                  <label className="block text-slate-600 font-bold mb-1">
                    Optional: Spiel aus Kalender übernehmen
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      const ev = matchEvents.find((m) => m.id === e.target.value);
                      if (ev) {
                        setMatchDate(ev.date);
                        setOpponent(ev.opponent || ev.title);
                      }
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium"
                  >
                    <option value="">-- Manuell eingeben oder Spiel wählen --</option>
                    {matchEvents.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.date} · {ev.opponent || ev.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Spieldatum *</label>
                  <input
                    type="date"
                    required
                    value={matchDate}
                    onChange={(e) => setMatchDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Gegner / Anlass</label>
                  <input
                    type="text"
                    value={opponent}
                    onChange={(e) => setOpponent(e.target.value)}
                    placeholder="z.B. VfL Witzhelden"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Eingeteilter Spieler</label>
                <select
                  value={selectedPlayerId}
                  onChange={(e) => handlePlayerChange(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                >
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.number} {p.firstName} {p.lastName} ({p.position})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Verantwortliche Familie *</label>
                <input
                  type="text"
                  required
                  value={responsibleFamily}
                  onChange={(e) => setResponsibleFamily(e.target.value)}
                  placeholder="z.B. Familie Müller"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'Erledigt' | 'Geplant' | 'Offen')}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                >
                  <option value="Geplant">Geplant</option>
                  <option value="Erledigt">Erledigt</option>
                  <option value="Offen">Offen</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Hinweis / Notiz (optional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="z.B. Trikottasche direkt nach dem Spiel mitgenommen"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setEditingTrikotItem(null);
                  }}
                  className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-xs"
                >
                  {editingTrikotItem ? 'Änderungen speichern ✓' : 'Einteilung speichern ✓'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Leibchenwäsche manuell planen / bearbeiten */}
      {isAddLeibchenModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-200 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Layers className="w-5 h-5 text-amber-600" />
                <span>{editingLeibchenItem ? 'Leibchenwäsche bearbeiten' : 'Leibchenwäsche manuell planen (Do.)'}</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  setIsAddLeibchenModalOpen(false);
                  setEditingLeibchenItem(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleLeibchenSubmit} className="space-y-4">
              {thursdayTrainings.length > 0 && (
                <div>
                  <label className="block text-slate-600 font-bold mb-1">
                    Optional: Donnerstagstraining aus Kalender übernehmen
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setThursdayDate(e.target.value);
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium"
                  >
                    <option value="">-- Datum manuell wählen oder Training übernehmen --</option>
                    {thursdayTrainings.map((ev) => (
                      <option key={ev.id} value={ev.date}>
                        {ev.date} · {ev.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-slate-600 font-bold mb-1">
                  Kalenderwoche (KW) direkt wählen
                </label>
                <select
                  aria-label="Kalenderwoche für Leibchenwäsche auswählen"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setThursdayDate(e.target.value);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-semibold tabular-nums"
                >
                  <option value="">-- KW (Donnerstag) schnell auswählen --</option>
                  {Array.from({ length: 24 }, (_, idx) => {
                    const iso = addDaysIso(getCurrentOrNextThursdayISO(), idx * 7);
                    return (
                      <option key={iso} value={iso}>
                        {formatKwShort(iso)} · {formatDateGerman(iso)}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 font-bold">
                    Datum (Donnerstag / manuell) *
                  </label>
                  {thursdayDate && (
                    <span className="text-[11px] font-black text-amber-700 tabular-nums">
                      {formatKwShort(thursdayDate)}
                    </span>
                  )}
                </div>
                <input
                  type="date"
                  required
                  value={thursdayDate}
                  onChange={(e) => setThursdayDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Eingeteilter Spieler</label>
                <select
                  value={leibchenPlayerId}
                  onChange={(e) => handleLeibchenPlayerChange(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                >
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.number} {p.firstName} {p.lastName} ({p.position})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Verantwortliche Familie *</label>
                <input
                  type="text"
                  required
                  value={leibchenFamily}
                  onChange={(e) => setLeibchenFamily(e.target.value)}
                  placeholder="z.B. Familie Demir"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Status</label>
                <select
                  value={leibchenStatus}
                  onChange={(e) => setLeibchenStatus(e.target.value as 'Erledigt' | 'Geplant' | 'Offen')}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                >
                  <option value="Geplant">Geplant</option>
                  <option value="Erledigt">Erledigt</option>
                  <option value="Offen">Offen</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Notiz</label>
                <input
                  type="text"
                  value={leibchenNotes}
                  onChange={(e) => setLeibchenNotes(e.target.value)}
                  placeholder="z.B. Leibchen nach Donnerstagstraining mitnehmen"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddLeibchenModalOpen(false);
                    setEditingLeibchenItem(null);
                  }}
                  className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-xs"
                >
                  {editingLeibchenItem ? 'Änderungen speichern ✓' : 'Leibchenwäsche speichern ✓'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Member Quick Entry Modal: Datum & Name frei eintragen (Üyeler / Kasse) */}
      {memberEntryKind && isLoggedInMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMemberEntryKind(null);
          }}
        >
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-200 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Shirt className="w-5 h-5 text-emerald-600" />
                <span>
                  {memberEntryKind === 'trikot'
                    ? 'Trikotwäsche · Datum & Name eintragen'
                    : 'Leibchenwäsche · Datum & Name eintragen'}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setMemberEntryKind(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleMemberEntrySubmit} className="space-y-3.5">
              {memberEntryKind === 'trikot' && matchEvents.length > 0 && (
                <div>
                  <label className="block text-slate-600 font-bold mb-1">
                    Optional: Spiel aus Kalender wählen
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      const ev = matchEvents.find((m) => m.id === e.target.value);
                      if (ev) {
                        setMemberEntryDate(ev.date);
                        setMemberEntryOpponent(ev.opponent || ev.title);
                      }
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-medium"
                  >
                    <option value="">-- Spieltag auswählen oder unten Datum frei wählen --</option>
                    {matchEvents.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.date} · {ev.opponent || ev.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {memberEntryKind === 'leibchen' && thursdayTrainings.length > 0 && (
                <div>
                  <label className="block text-slate-600 font-bold mb-1">
                    Optional: Donnerstagstraining aus Kalender wählen
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setMemberEntryDate(e.target.value);
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-medium"
                  >
                    <option value="">-- Training auswählen oder unten Datum frei wählen --</option>
                    {thursdayTrainings.map((ev) => (
                      <option key={ev.id} value={ev.date}>
                        {ev.date} · {ev.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={memberEntryKind === 'trikot' ? 'grid grid-cols-2 gap-3' : ''}>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Datum *</label>
                  <input
                    type="date"
                    required
                    value={memberEntryDate}
                    onChange={(e) => setMemberEntryDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-mono font-bold"
                  />
                </div>
                {memberEntryKind === 'trikot' && (
                  <div>
                    <label className="block text-slate-700 font-bold mb-1">Gegner / Spieltag</label>
                    <input
                      type="text"
                      value={memberEntryOpponent}
                      onChange={(e) => setMemberEntryOpponent(e.target.value)}
                      placeholder="z.B. Heimspiel"
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-medium"
                    />
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 font-bold">
                    Spieler / Familie *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMemberEntryUseCustomName((prev) => !prev);
                      setMemberEntryError(null);
                    }}
                    className="text-[11px] font-black text-emerald-700 hover:underline"
                  >
                    {memberEntryUseCustomName ? '← Aus Spielerliste wählen' : 'Namen frei eingeben →'}
                  </button>
                </div>

                {memberEntryUseCustomName ? (
                  <input
                    type="text"
                    value={memberEntryCustomName}
                    onChange={(e) => setMemberEntryCustomName(e.target.value)}
                    placeholder="z.B. Familie Müller oder Elternname"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  />
                ) : (
                  <select
                    value={memberEntryPlayerId}
                    onChange={(e) => setMemberEntryPlayerId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  >
                    <option value="">-- Spieler auswählen --</option>
                    {selectablePlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.number} {p.firstName} {p.lastName}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {memberEntryError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold">
                  {memberEntryError}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setMemberEntryKind(null)}
                  className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-black text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-xs active:scale-95"
                >
                  Eintragen &amp; speichern ✓
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
