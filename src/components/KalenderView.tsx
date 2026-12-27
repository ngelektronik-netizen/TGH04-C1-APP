import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  TeamEvent,
  EventType,
  RSVPStatus,
  UserRole,
  CarpoolRide,
  CarpoolRequest,
  Player,
  EventPerformanceRating,
  MemberAccountType,
  SpielerDesTagesSelection,
  UiCustomListOrders,
  KalenderSubTabKey,
  MatchNomination,
  TaktikBoardConfig,
} from '../types/football';
import { SpielNominierungView } from './SpielNominierungView';
import { FahrgemeinschaftenView } from './FahrgemeinschaftenView';
import {
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  CheckCircle2,
  XCircle,
  AlertCircle,
  MinusCircle,
  Download,
  Shield,
  Search,
  Plus,
  ExternalLink,
  Users,
  ChevronDown,
  ChevronUp,
  Car,
  Edit3,
  Edit2,
  Save,
  MessageSquare,
  Star,
  X,
  ClipboardList,
  CheckSquare,
  Award,
  Lock,
  Check,
  RotateCcw,
  Trophy,
  Activity,
  Bell,
  Archive,
  Ban,
  GripVertical,
} from 'lucide-react';
import { downloadEventIcs } from '../utils/calendarExport';
import { InlineMiniZickZack } from './PerformanceGraph';
import { SectionBannerContainer, SectionBannerEditButton } from './SectionBannerCustomizer';
import { SubPageTabBar, resolveSubPageTabOrder } from './SubPageTabBar';
import { applyManualListOrder, moveKeyInList, stepKeyInList } from '../utils/listOrder';
import {
  getAbsageReasonsForEvent,
  getTrainingCutoffInfo,
  sortTrainingEventsWithMorningSwitch,
} from '../utils/rsvpRules';
import { getNextScheduledReminderPreview } from '../utils/eventReminder';
import {
  computePlayerCombinedPerformanceRating,
  formatStarRatingValue,
  isCalendarEventCancelled,
} from '../utils/playerStats';
import { isAuthenticPlayerPhoto } from '../utils/photoStorage';

const FALLBACK_SQUAD_NAMES = [
  'Jonathan', 'Emil', 'Fynn', 'Ole', 'Theo', 'Anant', 'Yuesef', 'Metehan',
  'Milto', 'Furkan', 'Eyüp', 'Devran', 'Zaki', 'Elijah', 'Dominiko',
  'Shandl', 'Hasan', 'Zaynor', 'Julian', 'Nael', 'Levi', 'Layth'
];

const DEFAULT_KALENDER_TAB_ORDER: KalenderSubTabKey[] = [
  'spiele',
  'training',
  'archiv',
  'nominierung',
  'fahrgemeinschaft',
];

interface KalenderViewProps {
  events: TeamEvent[];
  players?: Player[];
  userRole: UserRole;
  onOpenNewEvent: () => void;
  onUpdateRSVP: (
    eventId: string,
    playerId: string,
    playerName: string,
    status: RSVPStatus,
    reason?: string,
    note?: string
  ) => void;
  onBatchUpdateRSVP?: (
    eventId: string,
    updates: Record<string, { status: RSVPStatus; reason?: string; note?: string }>
  ) => void;
  onAddCarpoolRide: (eventId: string, ride: CarpoolRide) => void;
  onJoinCarpoolRide: (eventId: string, rideId: string, passengerName: string) => void;
  currentPlayerName: string;
  nominations?: MatchNomination[];
  taktikConfig?: TaktikBoardConfig;
  onSaveNomination?: (nomination: MatchNomination) => void;
  carpoolRides?: CarpoolRide[];
  carpoolRequests?: CarpoolRequest[];
  onAddStandaloneCarpoolRide?: (ride: Omit<CarpoolRide, 'id'>) => void;
  onBookSeat?: (rideId: string, passengerName: string) => void;
  onFreeSeat?: (rideId: string, passengerName: string) => void;
  onDeleteRide?: (rideId: string) => void;
  onUpdateRide?: (rideId: string, updated: Partial<Omit<CarpoolRide, 'id'>>) => void;
  onAddCarpoolRequest?: (req: Omit<CarpoolRequest, 'id' | 'status'>) => void;
  onAssignRequestToRide?: (requestId: string, rideId: string, playerName: string) => void;
  onDeleteCarpoolRequest?: (requestId: string) => void;
  onUpdateEventNotes?: (eventId: string, notes: string) => void;
  onUpdateEvent?: (eventId: string, updates: Partial<TeamEvent>) => void;
  onUpdateMatchScore?: (eventId: string, scoreHome: number, scoreAway: number) => void;
  onSaveEventPerformanceRatings?: (
    eventId: string,
    ratings: Record<string, EventPerformanceRating>
  ) => void;
  onSaveEventAttendanceAndRatings?: (
    eventId: string,
    attendanceUpdates: Record<string, { status: RSVPStatus; reason?: string; note?: string }>,
    ratings: Record<string, EventPerformanceRating>,
    autoArchiveIfRated?: boolean
  ) => void;
  onQuickUpdatePlayerRating?: (eventId: string, playerId: string, score: number) => void;
  onResetPlayerEventEntry?: (eventId: string, playerId: string) => void;
  onArchiveTrainingEvent?: (
    eventId: string,
    attendanceUpdates?: Record<string, { status: RSVPStatus; reason?: string; note?: string }>,
    ratings?: Record<string, EventPerformanceRating>
  ) => void;
  onCancelTrainingEvent?: (eventId: string) => void;
  onToggleEventArchive?: (eventId: string, archived: boolean) => void;
  onManualSave?: () => void;
  isManualSavedSuccess?: boolean;
  onOpenLogin?: () => void;
  allowedPlayerIds?: string[] | null;
  accountType?: MemberAccountType;
  absageCutoffHours?: number;
  onUpdateAbsageCutoffHours?: (hours: number) => void;
  onSendEventReminderNow?: (event: TeamEvent) => void;
  listOrders?: UiCustomListOrders;
  onUpdateListOrders?: (patch: Partial<UiCustomListOrders>) => void;
  requestedEvent?: { eventId: string; nonce: number } | null;
}

export const KalenderView: React.FC<KalenderViewProps> = ({
  events,
  players = [],
  userRole,
  onOpenNewEvent,
  onUpdateRSVP,
  onBatchUpdateRSVP,
  onAddCarpoolRide,
  onJoinCarpoolRide,
  currentPlayerName,
  nominations = [],
  taktikConfig,
  onSaveNomination,
  carpoolRides = [],
  carpoolRequests = [],
  onAddStandaloneCarpoolRide,
  onBookSeat,
  onFreeSeat,
  onDeleteRide,
  onUpdateRide,
  onAddCarpoolRequest,
  onAssignRequestToRide,
  onDeleteCarpoolRequest,
  onUpdateEventNotes,
  onUpdateEvent,
  onUpdateMatchScore,
  onSaveEventPerformanceRatings,
  onSaveEventAttendanceAndRatings,
  onQuickUpdatePlayerRating,
  onResetPlayerEventEntry,
  onArchiveTrainingEvent,
  onCancelTrainingEvent,
  onToggleEventArchive,
  onManualSave,
  isManualSavedSuccess,
  onOpenLogin,
  allowedPlayerIds = null,
  accountType,
  absageCutoffHours = 2,
  onUpdateAbsageCutoffHours,
  onSendEventReminderNow,
  listOrders,
  onUpdateListOrders,
  requestedEvent = null,
}) => {
  const isAdmin = userRole === 'admin' || userRole === 'trainer' || userRole === 'admin2';
  const isReadOnlyGuest = userRole === 'guest';
  const isGuest = userRole === 'guest' || userRole === 'mitglied';
  const isRestrictedMember = userRole === 'mitglied';
  const parseTeamsFromEvent = (ev: TeamEvent) => {
    const cleanTitle = (ev.title || '')
      .replace(/^(Meisterschaft|Kreispokal|Freundschaftsspiel|Turnier|Pokal)\s*:\s*/i, '')
      .trim();
    const vsParts = cleanTitle.split(/\s+vs\.?\s+/i);
    if (vsParts.length >= 2) {
      return { homeTeam: vsParts[0].trim(), awayTeam: vsParts.slice(1).join(' vs. ').trim() };
    }
    const opp = ev.opponent || 'Gegner';
    return ev.isHome ? { homeTeam: 'TG Hilgen 04', awayTeam: opp } : { homeTeam: opp, awayTeam: 'TG Hilgen 04' };
  };
  const getSpecialScoreLabel = (ev: TeamEvent): string | null => {
    const n = (ev.notes || '').toLowerCase();
    if (n.includes('abse.') || n.includes('(abse') || n.includes('absetzung')) return 'Abgesagt';
    if (n.includes('nichtantritt') || n.includes('n.antr')) return 'Nichtantritt';
    if (
      n.includes('abbr.') ||
      n.includes('(abbr') ||
      n.includes('spielabbruch') ||
      (n.includes('abbruch') && !n.includes('abgesetzt'))
    ) {
      return 'Spielabbruch';
    }
    if (n.includes('abgesetzt') || n.includes('abgesagt')) return 'Abgesagt';
    if (n.includes('abgebrochen')) return 'Spielabbruch';
    return null;
  };
  const squadRoster: { id: string; firstName: string; label: string }[] =
    players.length > 0
      ? [...players]
          .filter((p) => !p.isOffline)
          .sort(
            (a, b) =>
              (Number(a.number) || 999) - (Number(b.number) || 999) ||
              a.firstName.localeCompare(b.firstName, 'de')
          )
          .map((p) => ({
            id: p.id,
            firstName: p.firstName,
            label: `#${p.number} ${p.firstName} ${p.lastName}`,
          }))
      : FALLBACK_SQUAD_NAMES.map((name, idx) => ({
          id: `p-${idx + 1}`,
          firstName: name,
          label: name,
        }));

  const activePlayers = players.filter((p) => !p.isOffline);
  const selectableSquadRoster = isRestrictedMember
    ? squadRoster.filter((pl) => Array.isArray(allowedPlayerIds) && allowedPlayerIds.includes(pl.id))
    : squadRoster;
  const matchedCurrentPlayer = isRestrictedMember
    ? activePlayers.find((p) => selectableSquadRoster.some((r) => r.id === p.id))
    : activePlayers.find((p) => {
        const curLower = currentPlayerName.toLowerCase().trim();
        const curFirst = currentPlayerName.split(' ')[0].toLowerCase().trim();
        return (
          p.firstName.toLowerCase() === curLower ||
          `${p.firstName} ${p.lastName}`.toLowerCase() === curLower ||
          (curFirst !== 'gast' && curFirst !== 'admin' && curFirst !== 'kasse' && curFirst !== 'trainer' && p.firstName.toLowerCase() === curFirst)
        );
      });

  const [editingNoteEventId, setEditingNoteEventId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState<string>('');
  const [editingMeetingTime, setEditingMeetingTime] = useState<string>('');
  const [editingLocation, setEditingLocation] = useState<string>('');
  const [editingAddress, setEditingAddress] = useState<string>('');
  const openEventDetailsEditor = (ev: TeamEvent) => {
    setEditingNoteEventId(ev.id);
    setEditingNoteText(ev.notes || '');
    setEditingMeetingTime(ev.meetingTime || '');
    setEditingLocation(ev.location || '');
    setEditingAddress(ev.address || '');
  };
  const [editingScoreEventId, setEditingScoreEventId] = useState<string | null>(null);
  const [editScoreHome, setEditScoreHome] = useState<number>(0);
  const [editScoreAway, setEditScoreAway] = useState<number>(0);
  const [activeKalenderPage, setActiveKalenderPage] = useState<KalenderSubTabKey>(() => {
    const initial = resolveSubPageTabOrder(
      listOrders?.kalenderTabOrder,
      DEFAULT_KALENDER_TAB_ORDER
    )[0];
    return isReadOnlyGuest && initial === 'nominierung' ? 'spiele' : initial;
  });
  useEffect(() => {
    if (isReadOnlyGuest && activeKalenderPage === 'nominierung') {
      setActiveKalenderPage('spiele');
    }
  }, [isReadOnlyGuest, activeKalenderPage]);
  const isEventListTab =
    activeKalenderPage === 'spiele' ||
    activeKalenderPage === 'training' ||
    activeKalenderPage === 'archiv';
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(null);
  const lastHandledRequestedNonceRef = useRef<number>(-1);

  const playerByIdMap = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of players) {
      map.set(p.id, p);
    }
    return map;
  }, [players]);

  const playerCombinedStarMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of players) {
      map.set(
        p.id,
        formatStarRatingValue(computePlayerCombinedPerformanceRating(p, events).rating)
      );
    }
    return map;
  }, [players, events]);

  useEffect(() => {
    if (!requestedEvent || requestedEvent.nonce === lastHandledRequestedNonceRef.current) {
      return;
    }
    lastHandledRequestedNonceRef.current = requestedEvent.nonce;
    const target = events.find((ev) => ev.id === requestedEvent.eventId);
    if (!target) return;

    const targetPage: 'spiele' | 'training' | 'archiv' = target.isArchived
      ? 'archiv'
      : target.type === 'spiel' || target.type === 'turnier'
      ? 'spiele'
      : 'training';

    setActiveKalenderPage(targetPage);
    setSearchQuery('');
    setHighlightedEventId(target.id);
  }, [requestedEvent, events]);

  const [expandedAttendees, setExpandedAttendees] = useState<Record<string, boolean>>({});
  const [expandedCarpools, setExpandedCarpools] = useState<Record<string, boolean>>({});
  const [activeReasonModalEventId, setActiveReasonModalEventId] = useState<string | null>(null);
  const [declinePlayerName, setDeclinePlayerName] = useState<string>(
    matchedCurrentPlayer?.firstName || selectableSquadRoster[0]?.firstName || squadRoster[0]?.firstName || 'Furkan'
  );
  const [declineNote, setDeclineNote] = useState<string>('');
  const [quickRsvpPlayerByEvent, setQuickRsvpPlayerByEvent] = useState<Record<string, string>>({});

  // Interactive Player Note, RSVP & Individual Rating Modal
  const [playerActionModal, setPlayerActionModal] = useState<{
    eventId: string;
    playerId: string;
    playerName: string;
    status: RSVPStatus;
    reason: string;
    note: string;
    ratingScore: number;
    ratingGoals?: number;
    ratingYellowCards?: number;
    ratingRedCards?: number;
  } | null>(null);

  const [isAddingNewAttendeeForEvent, setIsAddingNewAttendeeForEvent] = useState<string | null>(null);
  const [selectedPlayerToRegister, setSelectedPlayerToRegister] = useState<string>(
    squadRoster[0]?.firstName || 'Furkan'
  );
  const [openMotmPickerKey, setOpenMotmPickerKey] = useState<string | null>(null);

  // Unified Attendance & Performance Bewertung Modal state (all players in one list)
  const [draftRatings, setDraftRatings] = useState<Record<string, EventPerformanceRating>>({});
  const [attendanceModalEventId, setAttendanceModalEventId] = useState<string | null>(null);
  const [draftAttendance, setDraftAttendance] = useState<
    Record<string, { status: RSVPStatus; reason?: string; note?: string }>
  >({});
  const [attendanceFilterMode, setAttendanceFilterMode] = useState<
    'all' | 'zugesagt' | 'unsicher' | 'abgesagt' | 'unentschuldigt' | 'nicht_nominiert'
  >('all');

  const openAttendanceModal = (ev: TeamEvent) => {
    const initial: Record<string, { status: RSVPStatus; reason?: string; note?: string }> = {};
    for (const pl of squadRoster) {
      const att = (ev.attendees || []).find(
        (a) =>
          a.playerId === pl.id ||
          a.playerName.toLowerCase() === pl.firstName.toLowerCase()
      );
      const resolvedStatus: RSVPStatus =
        att?.status && att.status !== 'offen' ? att.status : 'zugesagt';
      initial[pl.id] = {
        status: resolvedStatus,
        reason: att?.reason || '',
        note: att?.note || '',
      };
    }
    setDraftAttendance(initial);
    setDraftRatings({ ...(ev.performanceRatings || {}) });
    setAttendanceFilterMode('all');
    setAttendanceModalEventId(ev.id);
  };

  const openPerformanceGradingModal = (ev: TeamEvent) => {
    openAttendanceModal(ev);
  };

  // New Carpool form modal
  const [carpoolModalEventId, setCarpoolModalEventId] = useState<string | null>(null);
  const [driverName, setDriverName] = useState(`Familie ${currentPlayerName.split(' ')[0]}`);
  const [totalSeats, setTotalSeats] = useState(4);
  const [departureLocation, setDepartureLocation] = useState('Kuno-Hendrichs-Sportanlage Hilgen');
  const [departureTime, setDepartureTime] = useState('11:45 Uhr');

  const spieleEventsCount = events.filter(
    (ev) => !ev.isArchived && (ev.type === 'spiel' || ev.type === 'turnier')
  ).length;
  const trainingEventsCount = events.filter(
    (ev) => !ev.isArchived && (ev.type === 'training' || ev.type === 'sonstiges')
  ).length;
  const archivedEventsCount = events.filter((ev) => Boolean(ev.isArchived)).length;

  const activeUnarchivedTrainings = events.filter(
    (ev) => !ev.isArchived && (ev.type === 'training' || ev.type === 'sonstiges')
  );
  const currentTopTrainingOrder = sortTrainingEventsWithMorningSwitch(activeUnarchivedTrainings);
  const currentTopTrainingEvent = currentTopTrainingOrder.sortedEvents[0] || null;

  const todayIso = new Date().toLocaleDateString('en-CA');
  const matchingEvents = events.filter((ev) => {
    const matchesPage =
      activeKalenderPage === 'archiv'
        ? Boolean(ev.isArchived)
        : activeKalenderPage === 'spiele'
        ? !ev.isArchived && (ev.type === 'spiel' || ev.type === 'turnier')
        : !ev.isArchived && (ev.type === 'training' || ev.type === 'sonstiges');
    const matchesSearch =
      ev.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (ev.opponent && ev.opponent.toLowerCase().includes(searchQuery.toLowerCase())) ||
      ev.location.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesPage && matchesSearch;
  });

  const upcomingEventsSorted = matchingEvents
    .filter((ev) => ev.date >= todayIso && !ev.isCompleted)
    .sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      return (a.time || '').localeCompare(b.time || '');
    });

  const pastEventsSorted = matchingEvents
    .filter((ev) => ev.date < todayIso || Boolean(ev.isCompleted))
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return (b.time || '').localeCompare(a.time || '');
    });

  const [showOlderUnarchivedTrainings, setShowOlderUnarchivedTrainings] = useState(false);

  const trainingOrderResult =
    activeKalenderPage === 'training' ? sortTrainingEventsWithMorningSwitch(matchingEvents) : null;

  const upcomingTrainingWindow = useMemo(() => {
    if (activeKalenderPage !== 'training') {
      return { primary: [] as TeamEvent[], older: [] as TeamEvent[], currentId: null as string | null };
    }
    const nonCancelledTrainings = matchingEvents.filter((ev) => !isCalendarEventCancelled(ev));
    const ordered = sortTrainingEventsWithMorningSwitch(nonCancelledTrainings);
    const chronological = [...nonCancelledTrainings].sort((a, b) => {
      const dc = a.date.localeCompare(b.date);
      if (dc !== 0) return dc;
      return (a.time || '').localeCompare(b.time || '');
    });
    const pinnedIdx = ordered.currentTrainingId
      ? chronological.findIndex((e) => e.id === ordered.currentTrainingId)
      : -1;
    const pinnedEv = pinnedIdx >= 0 ? chronological[pinnedIdx] : null;
    const laterAsc = pinnedIdx >= 0 ? chronological.slice(pinnedIdx + 1) : chronological;
    const earlierDesc = pinnedIdx > 0 ? chronological.slice(0, pinnedIdx).reverse() : [];

    // Ensure players (and members) always see 6 active upcoming trainings they can Absagen on;
    // keep pinned past-yesterday training at top only for Admin if still unarchived.
    let primary: TeamEvent[];
    if (!pinnedEv) {
      primary = chronological.slice(0, 6);
    } else if (pinnedEv.date < todayIso && !isAdmin) {
      primary = laterAsc.slice(0, 6);
    } else if (pinnedEv.date < todayIso && isAdmin) {
      primary = [pinnedEv, ...laterAsc.slice(0, 6)];
    } else {
      primary = [pinnedEv, ...laterAsc].slice(0, 6);
    }

    const primaryIds = new Set(primary.map((e) => e.id));
    const older = [
      ...earlierDesc.filter((e) => !primaryIds.has(e.id)),
      ...(pinnedEv && !primaryIds.has(pinnedEv.id) ? [pinnedEv] : []),
    ];

    return {
      primary,
      older,
      currentId: primary[0]?.id || ordered.currentTrainingId,
    };
  }, [activeKalenderPage, matchingEvents, todayIso, isAdmin]);

  const nextUpcomingEventId =
    activeKalenderPage === 'training'
      ? searchQuery.trim()
        ? trainingOrderResult?.currentTrainingId || null
        : upcomingTrainingWindow.currentId
      : activeKalenderPage === 'spiele'
      ? upcomingEventsSorted[0]?.id || null
      : null;

  const defaultFilteredEvents =
    activeKalenderPage === 'archiv'
      ? [...matchingEvents].sort((a, b) => {
          const dc = b.date.localeCompare(a.date);
          if (dc !== 0) return dc;
          return (b.time || '').localeCompare(a.time || '');
        })
      : activeKalenderPage === 'training'
      ? searchQuery.trim()
        ? trainingOrderResult?.sortedEvents || []
        : upcomingTrainingWindow.primary
      : upcomingEventsSorted.length > 0
      ? [upcomingEventsSorted[0], ...pastEventsSorted, ...upcomingEventsSorted.slice(1)]
      : pastEventsSorted;

  const activeOrderField: 'kalenderSpieleOrder' | 'kalenderTrainingOrder' | 'kalenderArchivOrder' | null =
    activeKalenderPage === 'spiele'
      ? 'kalenderSpieleOrder'
      : activeKalenderPage === 'training'
      ? 'kalenderTrainingOrder'
      : activeKalenderPage === 'archiv'
      ? 'kalenderArchivOrder'
      : null;

  const activeSavedOrder = activeOrderField ? listOrders?.[activeOrderField] : undefined;

  const filteredEvents = useMemo(
    () =>
      activeOrderField
        ? applyManualListOrder(defaultFilteredEvents, activeSavedOrder, (ev) => ev.id)
        : defaultFilteredEvents,
    [defaultFilteredEvents, activeOrderField, activeSavedOrder]
  );

  useEffect(() => {
    if (!highlightedEventId) return;
    let cancelled = false;
    let clearHighlightTimer: number | null = null;
    let retryTimer: number | null = null;

    const tryScroll = (attempt: number) => {
      if (cancelled) return;
      const el = document.getElementById(`kalender-event-${highlightedEventId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'auto', block: 'center' });
        clearHighlightTimer = window.setTimeout(() => {
          if (!cancelled) {
            setHighlightedEventId((prev) => (prev === highlightedEventId ? null : prev));
          }
        }, 2600);
        return;
      }
      if (attempt < 6) {
        retryTimer = window.setTimeout(() => tryScroll(attempt + 1), 45);
      }
    };

    const rafId = window.requestAnimationFrame(() => tryScroll(0));
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (clearHighlightTimer !== null) window.clearTimeout(clearHighlightTimer);
    };
  }, [highlightedEventId, activeKalenderPage, filteredEvents.length]);

  const canReorderEvents =
    isAdmin &&
    Boolean(onUpdateListOrders) &&
    Boolean(activeOrderField) &&
    !searchQuery.trim() &&
    filteredEvents.length > 1;

  const [draggedEventId, setDraggedEventId] = useState<string | null>(null);
  const [dragOverEventId, setDragOverEventId] = useState<string | null>(null);

  const clearEventDragState = () => {
    setDraggedEventId(null);
    setDragOverEventId(null);
  };

  const commitEventReorder = (nextKeys: string[]) => {
    if (!canReorderEvents || !activeOrderField || !onUpdateListOrders) return;
    onUpdateListOrders({ [activeOrderField]: nextKeys });
  };

  const handleEventDrop = (fromId: string, toId: string) => {
    if (!canReorderEvents || !fromId || !toId || fromId === toId) return;
    const currentKeys = filteredEvents.map((ev) => ev.id);
    commitEventReorder(moveKeyInList(currentKeys, fromId, toId));
  };

  const handleEventStep = (eventId: string, direction: 'up' | 'down') => {
    if (!canReorderEvents) return;
    const currentKeys = filteredEvents.map((ev) => ev.id);
    const nextKeys = stepKeyInList(currentKeys, eventId, direction);
    if (nextKeys !== currentKeys) {
      commitEventReorder(nextKeys);
    }
  };

  const handleEventGripTouchStart = (eventId: string) => {
    if (!canReorderEvents) return;
    setDraggedEventId(eventId);
    setDragOverEventId(eventId);
  };

  const handleEventGripTouchMove = (e: React.TouchEvent) => {
    if (!canReorderEvents || !draggedEventId) return;
    const touch = e.touches[0];
    if (!touch) return;
    const el = document
      .elementFromPoint(touch.clientX, touch.clientY)
      ?.closest('[data-reorder-list="kalender-events"]') as HTMLElement | null;
    const hoverId = el?.dataset?.reorderKey;
    if (hoverId && hoverId !== dragOverEventId) {
      setDragOverEventId(hoverId);
    }
  };

  const handleEventGripTouchEnd = () => {
    if (canReorderEvents && draggedEventId && dragOverEventId && draggedEventId !== dragOverEventId) {
      handleEventDrop(draggedEventId, dragOverEventId);
    }
    clearEventDragState();
  };

  const toggleAttendees = (id: string) => {
    setExpandedAttendees((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleCarpools = (id: string) => {
    setExpandedCarpools((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const formatDateGerman = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('de-DE', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const getEventBadge = (type: EventType) => {
    switch (type) {
      case 'spiel':
        return { label: 'Meisterschaftsspiel', color: 'bg-red-50 text-red-700 border-red-200' };
      case 'training':
        return { label: 'Training', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
      case 'turnier':
        return { label: 'Pokal / Turnier', color: 'bg-amber-50 text-amber-800 border-amber-200' };
      default:
        return { label: 'Termin', color: 'bg-slate-50 text-slate-700 border-slate-200' };
    }
  };

  const handleCreateCarpool = (e: React.FormEvent) => {
    e.preventDefault();
    if (!carpoolModalEventId) return;

    onAddCarpoolRide(carpoolModalEventId, {
      id: `cp-${Date.now()}`,
      driverName: driverName.trim(),
      totalSeats: Number(totalSeats),
      passengers: [currentPlayerName.split(' ')[0]],
      departureLocation: departureLocation.trim(),
      departureTime: departureTime.trim(),
    });

    setCarpoolModalEventId(null);
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <SectionBannerContainer
        sectionId="kalender"
        defaultBorderClass="border border-slate-200"
        className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm"
      >
        <div className="relative z-10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
              <CalendarIcon className="w-6 h-6 text-red-600 shrink-0" />
              <span>Kalender · Spiel & Training</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Dienstag 18:30-20:00 Uhr · Donnerstag 18:30-20:00 Uhr · Freitag 18:30-20:00 Uhr (Jede Woche)
            </p>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                onClick={onOpenNewEvent}
                className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 active:scale-95 rounded-xl shadow-sm transition-all whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Neuer Termin</span>
              </button>
            )}

            {activeKalenderPage !== 'nominierung' && !isGuest && onManualSave && (
              <button
                type="button"
                onClick={onManualSave}
                className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-black rounded-xl shadow-xs transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                  isManualSavedSuccess
                    ? 'bg-red-700 text-white ring-2 ring-red-300'
                    : 'bg-red-600 hover:bg-red-700 text-white'
                }`}
                title="Alle Kalenderänderungen im System speichern"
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

            <SectionBannerEditButton sectionId="kalender" label="Kalender · Spiel & Training" />
          </div>
        </div>

        {/* Sub-Page Register Tabs (Spiele, Training, Archiv, Spiel-Nominierung, Fahrgemeinschaften) & Search */}
        <div className="mt-5 pt-4 border-t border-slate-200">
          <SubPageTabBar<KalenderSubTabKey>
            defaultOrder={DEFAULT_KALENDER_TAB_ORDER}
            savedOrder={listOrders?.kalenderTabOrder}
            activeTab={activeKalenderPage}
            onSelectTab={setActiveKalenderPage}
            canReorder={isAdmin && Boolean(onUpdateListOrders)}
            onUpdateOrder={(nextOrder) => onUpdateListOrders?.({ kalenderTabOrder: nextOrder })}
            colorScope="kalender"
            savedColors={listOrders?.tabColors}
            onUpdateTabColors={(nextColors) => onUpdateListOrders?.({ tabColors: nextColors })}
            items={[
              {
                id: 'spiele',
                label: `Spiele (${spieleEventsCount})`,
                icon: <Trophy className="w-3.5 h-3.5" />,
                tone: 'red',
              },
              {
                id: 'training',
                label: `Training (${trainingEventsCount})`,
                icon: <Activity className="w-3.5 h-3.5" />,
                tone: 'emerald',
              },
              {
                id: 'archiv',
                label: `Archiv (${archivedEventsCount})`,
                icon: <Archive className="w-3.5 h-3.5" />,
                tone: 'amber',
              },
              ...(isReadOnlyGuest
                ? []
                : [
                    {
                      id: 'nominierung' as const,
                      label: 'Spiel-Nominierung',
                      icon: <ClipboardList className="w-3.5 h-3.5" />,
                      tone: 'indigo' as const,
                      title: 'Spieltags-Nominierungsliste & Aufstellung',
                    },
                  ]),
              {
                id: 'fahrgemeinschaft',
                label: 'Fahrgemeinschaften',
                icon: <Car className="w-3.5 h-3.5" />,
                tone: 'sky',
                title: 'Fahrgemeinschaften mit 5-Sitzer Sitzplatzplan',
              },
            ]}
            rightSlot={
              isEventListTab ? (
                <div className="relative min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder={
                      activeKalenderPage === 'spiele'
                        ? 'Gegner oder Spielort suchen...'
                        : activeKalenderPage === 'archiv'
                        ? 'Im Archiv suchen...'
                        : 'Training oder Ort suchen...'
                    }
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-red-500"
                  />
                </div>
              ) : undefined
            }
          />
        </div>

        {/* Training Absage-Frist Setting (Admin/Trainer configurable) & Member Info */}
        {activeKalenderPage === 'training' && (
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-600">
              <Clock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>
                Absage-Frist vor Trainingsbeginn:{' '}
                <strong className="text-slate-900">
                  {absageCutoffHours === 0 ? 'Keine Sperre' : `${absageCutoffHours} Std. vorher`}
                </strong>
                <span className="hidden sm:inline text-slate-500">
                  {' '}
                  · Aktuelles Training bleibt bis zum Morgen des nächsten Trainingstags oben
                </span>
              </span>
            </div>

            {isAdmin && onUpdateAbsageCutoffHours && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-600">Frist ändern:</span>
                <div className="inline-flex items-center rounded-xl border border-slate-300 bg-slate-50 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => onUpdateAbsageCutoffHours(Math.max(0, absageCutoffHours - 1))}
                    className="px-2 py-1 text-xs font-black text-slate-700 hover:bg-slate-200 transition-colors"
                    title="Frist um 1 Stunde verringern"
                  >
                    −
                  </button>
                  <span className="px-2.5 py-1 text-xs font-mono font-black text-slate-900 bg-white border-x border-slate-200 tabular-nums">
                    {absageCutoffHours} Std.
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateAbsageCutoffHours(Math.min(48, absageCutoffHours + 1))}
                    className="px-2 py-1 text-xs font-black text-slate-700 hover:bg-slate-200 transition-colors"
                    title="Frist um 1 Stunde erhöhen"
                  >
                    +
                  </button>
                </div>
                <select
                  aria-label="Absage-Frist in Stunden"
                  value={absageCutoffHours}
                  onChange={(e) => onUpdateAbsageCutoffHours(Number(e.target.value))}
                  className="bg-slate-50 border border-slate-300 rounded-xl px-2 py-1 text-[11px] font-bold text-slate-800"
                >
                  {[0, 1, 2, 3, 4, 6, 12, 24].map((h) => (
                    <option key={h} value={h}>
                      {h === 0 ? '0 Std. (Aus)' : `${h} Std.`}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Automatic Player Reminder Rule & Quick Send */}
        {isEventListTab && (() => {
          const nextPreview = getNextScheduledReminderPreview(matchingEvents);
          const triggerTimeLabel = nextPreview
            ? new Date(nextPreview.triggerAtMs).toLocaleString('de-DE', {
                timeZone: 'Europe/Berlin',
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })
            : null;
          return (
            <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-600 min-w-0">
                <Bell className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="leading-snug">
                  <strong className="text-emerald-700">Auto-Erinnerung aktiv (ohne Bestätigung):</strong>{' '}
                  4 Std. vor Spiel · 3 Std. vor Training (danach automatisch von Info-Tafel entfernt)
                  {nextPreview && triggerTimeLabel && (
                    <span className="text-slate-500">
                      {' '}
                      · Nächste ({nextPreview.event.opponent || nextPreview.event.title}):{' '}
                      {nextPreview.isDueNow ? 'automatisch zugestellt ✓' : `auto ${triggerTimeLabel} Uhr`}
                    </span>
                  )}
                </span>
              </div>
              {isAdmin && onSendEventReminderNow && nextPreview && (
                <button
                  type="button"
                  onClick={() => onSendEventReminderNow(nextPreview.event)}
                  className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-red-50 border border-slate-200 hover:border-red-200 text-slate-700 hover:text-red-700 font-bold text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                  title="Optional: Erinnerung sofort zusätzlich testen (läuft sonst vollautomatisch ohne Admin-Bestätigung)"
                >
                  <Bell className="w-3 h-3" />
                  <span>Sofort-Test</span>
                </button>
              )}
            </div>
          );
        })()}
        </div>
      </SectionBannerContainer>

      {isEventListTab && (
      <>
      {/* Standard-Reihenfolge Bar for Active Kalender Sub-Page when manual order is active */}
      {canReorderEvents && activeOrderField && onUpdateListOrders && (activeSavedOrder?.length || 0) > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-black text-slate-800">
            {activeKalenderPage === 'spiele' ? (
              <>
                <Trophy className="w-4 h-4 text-red-600 shrink-0" />
                <span>Spiele &amp; Turniere ({filteredEvents.length})</span>
              </>
            ) : activeKalenderPage === 'training' ? (
              <>
                <Activity className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Trainingseinheiten ({filteredEvents.length})</span>
              </>
            ) : (
              <>
                <Archive className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Archivierte Termine ({filteredEvents.length})</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateListOrders({ [activeOrderField]: [] })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-xs font-bold transition-colors"
              title="Manuelle Reihenfolge auf automatische Datums-Sortierung zurücksetzen"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Standard-Reihenfolge</span>
            </button>
          </div>
        </div>
      )}

      {/* Pinned Top Current Training Day Card on Spiele tab (so Spiele & Training always show current training at top) */}
      {activeKalenderPage === 'spiele' && currentTopTrainingEvent && !searchQuery.trim() && (() => {
        const topRatedCount = Object.values(currentTopTrainingEvent.performanceRatings || {}).filter(
          (r) => r && typeof r.score === 'number' && r.score > 0
        ).length;
        return (
          <div className="bg-emerald-50/85 border-2 border-emerald-300 rounded-3xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-600 text-white">
                  ⏭ Aktueller Trainingstag
                </span>
                <span className="text-[11px] font-mono font-bold text-emerald-900">
                  {formatDateGerman(currentTopTrainingEvent.date)} · {currentTopTrainingEvent.time} Uhr
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-emerald-900">
                  ⭐ {topRatedCount}/{squadRoster.length} bewertet
                </span>
              </div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 truncate">
                {currentTopTrainingEvent.title} · {currentTopTrainingEvent.location}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => openAttendanceModal(currentTopTrainingEvent)}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-black flex items-center gap-1.5 transition-colors shadow-2xs"
                >
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                  <span>Punkte vergeben</span>
                </button>
              )}
              {isAdmin && onCancelTrainingEvent && currentTopTrainingEvent.type === 'training' && (
                <button
                  type="button"
                  onClick={() => onCancelTrainingEvent(currentTopTrainingEvent.id)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-700 text-white text-xs font-black flex items-center gap-1.5 shadow-xs transition-all active:scale-95 whitespace-nowrap"
                  title="Training absagen & schließen (zählt nicht in die Statistik)"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Absage</span>
                </button>
              )}
              {isAdmin && onArchiveTrainingEvent && (
                <button
                  type="button"
                  onClick={() => onArchiveTrainingEvent(currentTopTrainingEvent.id)}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black flex items-center gap-1.5 shadow-xs transition-all active:scale-95 whitespace-nowrap"
                  title="Trainingstag speichern, ins Archiv verschieben & nächstes Training nach oben holen"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Speichern → Archiv</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveKalenderPage('training')}
                className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
              >
                Zum Training →
              </button>
            </div>
          </div>
        );
      })()}

      {/* Events List */}
      <div className="space-y-4">
        {filteredEvents.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center shadow-sm">
            <CalendarIcon className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">
              {activeKalenderPage === 'archiv'
                ? 'Noch keine archivierten Termine'
                : 'Keine Termine gefunden'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {activeKalenderPage === 'archiv'
                ? 'Gespeicherte Trainingstage landen automatisch hier im Archiv.'
                : 'Passe den Filter oder deine Suchanfrage an.'}
            </p>
          </div>
        ) : (
          filteredEvents.map((event, eventIdx) => {
            const badge = getEventBadge(event.type);

            const rosterWithStatus = squadRoster.map((pl) => {
              const playerObj = playerByIdMap.get(pl.id);
              const att = (event.attendees || []).find(
                (a) =>
                  a.playerId === pl.id ||
                  a.playerName.toLowerCase() === pl.firstName.toLowerCase()
              );
              const status: RSVPStatus =
                att?.status && att.status !== 'offen' ? att.status : 'zugesagt';
              const perf = event.performanceRatings?.[pl.id];
              const combinedStar = playerObj ? playerCombinedStarMap.get(playerObj.id) || null : null;
              return {
                ...pl,
                number: playerObj?.number,
                isOffline: false,
                att,
                status,
                perf,
                combinedStar,
              };
            });

            const zugesagtCount = rosterWithStatus.filter((r) => r.status === 'zugesagt').length;
            const abgesagtCount = rosterWithStatus.filter((r) => r.status === 'abgesagt').length;
            const unsicherCount = rosterWithStatus.filter((r) => r.status === 'unsicher').length;

            const ratingsCount = Object.values(event.performanceRatings || {}).filter(
              (r) => r && typeof r.score === 'number' && r.score > 0
            ).length;

            const quickPool = selectableSquadRoster;
            const selectedQuickPlayerId =
              quickRsvpPlayerByEvent[event.id] ||
              matchedCurrentPlayer?.id ||
              quickPool[0]?.id ||
              '';
            const selectedQuickPlayer =
              quickPool.find((r) => r.id === selectedQuickPlayerId) || quickPool[0];
            const myAttendeeRecord = selectedQuickPlayer
              ? (event.attendees || []).find(
                  (a) =>
                    a.playerId === selectedQuickPlayer.id ||
                    a.playerName.toLowerCase() === selectedQuickPlayer.firstName.toLowerCase()
                )
              : undefined;
            const myStatus: RSVPStatus =
              myAttendeeRecord?.status && myAttendeeRecord.status !== 'offen'
                ? myAttendeeRecord.status
                : 'zugesagt';

            const cutoffInfo = getTrainingCutoffInfo(event, absageCutoffHours);
            const isTrainingAbsageLocked =
              isRestrictedMember && event.type === 'training' && cutoffInfo.isLocked;

            const isExpanded = !!expandedAttendees[event.id];
            const isCarpoolExpanded = !!expandedCarpools[event.id];
            const carpools = event.carpools || [];
            const isTopCurrentTrainingCard =
              !event.isArchived &&
              event.type === 'training' &&
              currentTopTrainingEvent?.id === event.id;
            const isBeingDragged = draggedEventId === event.id;
            const isDropTarget =
              dragOverEventId === event.id && Boolean(draggedEventId) && draggedEventId !== event.id;
            const isCardEditing =
              editingNoteEventId === event.id || editingScoreEventId === event.id;

            return (
              <div
                key={event.id}
                id={`kalender-event-${event.id}`}
                draggable={canReorderEvents && !isCardEditing}
                data-reorder-list="kalender-events"
                data-reorder-key={event.id}
                onDragStart={(e) => {
                  const tag = (e.target as HTMLElement)?.tagName;
                  if (
                    !canReorderEvents ||
                    isCardEditing ||
                    tag === 'SELECT' ||
                    tag === 'INPUT' ||
                    tag === 'TEXTAREA'
                  ) {
                    e.preventDefault();
                    return;
                  }
                  setDraggedEventId(event.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  if (canReorderEvents && draggedEventId && draggedEventId !== event.id) {
                    e.preventDefault();
                    if (dragOverEventId !== event.id) setDragOverEventId(event.id);
                  }
                }}
                onDrop={(e) => {
                  if (canReorderEvents && draggedEventId) {
                    e.preventDefault();
                    handleEventDrop(draggedEventId, event.id);
                  }
                  clearEventDragState();
                }}
                onDragEnd={clearEventDragState}
                className={`bg-white border rounded-3xl p-4 sm:p-5 transition-colors shadow-sm scroll-mt-24 ${
                  highlightedEventId === event.id
                    ? 'border-red-500 ring-4 ring-red-500/25 shadow-md'
                    : isDropTarget
                    ? 'border-red-500 ring-2 ring-red-400/50 bg-red-50/30 scale-[1.005]'
                    : isBeingDragged
                    ? 'opacity-60 border-dashed border-red-400'
                    : isTopCurrentTrainingCard
                    ? 'border-emerald-400 ring-2 ring-emerald-500/15'
                    : event.isArchived
                    ? 'border-amber-200 bg-amber-50/15'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                {canReorderEvents && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mb-2.5 pb-2 border-b border-slate-100 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div
                      onTouchStart={() => handleEventGripTouchStart(event.id)}
                      onTouchMove={handleEventGripTouchMove}
                      onTouchEnd={handleEventGripTouchEnd}
                      onTouchCancel={clearEventDragState}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 font-bold cursor-grab active:cursor-grabbing touch-none select-none"
                      title="Festhalten und nach oben oder unten ziehen"
                    >
                      <GripVertical className="w-3.5 h-3.5 text-slate-500" />
                      <span>#{eventIdx + 1} · Ziehen</span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleEventStep(event.id, 'up')}
                        disabled={eventIdx === 0}
                        className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-slate-100 hover:bg-red-50 hover:text-red-700 border border-slate-200 hover:border-red-200 text-slate-700 font-bold disabled:opacity-30 disabled:pointer-events-none transition-colors"
                        title="Diesen Termin manuell nach oben schieben"
                        aria-label="Termin nach oben schieben"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                        <span>Nach oben</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEventStep(event.id, 'down')}
                        disabled={eventIdx === filteredEvents.length - 1}
                        className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-bold disabled:opacity-30 disabled:pointer-events-none transition-colors"
                        title="Diesen Termin manuell nach unten schieben"
                        aria-label="Termin nach unten schieben"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
                {/* Top Action Bar on Current Un-Archived Training Card (or Archived Restore Bar) */}
                {isTopCurrentTrainingCard && (
                  <div className="mb-3.5 pb-3 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2 bg-emerald-50/70 -mx-2 -mt-1 px-3 py-2.5 rounded-2xl">
                    <div className="flex items-center gap-2 text-xs font-black text-emerald-950">
                      <Activity className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Aktueller Trainingstag · Spieler unten bewerten ({ratingsCount}/{rosterWithStatus.length} Noten) &amp; speichern
                      </span>
                    </div>
                    {isAdmin && (
                      <div className="flex flex-wrap items-center gap-2">
                        {event.type === 'training' && onCancelTrainingEvent && (
                          <button
                            type="button"
                            onClick={() => onCancelTrainingEvent(event.id)}
                            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-700 text-white text-xs font-black flex items-center gap-1.5 shadow-sm transition-all active:scale-95 whitespace-nowrap"
                            title="Training absagen & schließen (findet nicht statt)"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Absage</span>
                          </button>
                        )}
                        {onArchiveTrainingEvent && (
                          <button
                            type="button"
                            onClick={() => onArchiveTrainingEvent(event.id)}
                            className="px-4 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black flex items-center gap-1.5 shadow-sm transition-all active:scale-95 whitespace-nowrap"
                            title="Bewertungen speichern, diesen Trainingstag ins Archiv verschieben & nächstes Training nach oben holen"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Speichern &amp; ins Archiv</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {event.isArchived && (
                  <div
                    className={`mb-3.5 pb-2.5 border-b flex flex-wrap items-center justify-between gap-2 -mx-2 -mt-1 px-3 py-2 rounded-2xl ${
                      isCalendarEventCancelled(event)
                        ? 'border-rose-200 bg-rose-50/80'
                        : 'border-amber-200 bg-amber-50/70'
                    }`}
                  >
                    <div
                      className={`flex items-center gap-2 text-xs font-black ${
                        isCalendarEventCancelled(event) ? 'text-rose-900' : 'text-amber-950'
                      }`}
                    >
                      {isCalendarEventCancelled(event) ? (
                        <>
                          <Ban className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>Training abgesagt / geschlossen · Zählt nicht in der Statistik</span>
                        </>
                      ) : (
                        <>
                          <Archive className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>Archivierter Trainingstag / Termin · {ratingsCount} Leistungsnoten gespeichert</span>
                        </>
                      )}
                    </div>
                    {isAdmin && onToggleEventArchive && (
                      <button
                        type="button"
                        onClick={() => onToggleEventArchive(event.id, false)}
                        className="px-3 py-1 rounded-xl bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold flex items-center gap-1 transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Aus Archiv holen</span>
                      </button>
                    )}
                  </div>
                )}
                <div className="flex flex-col lg:flex-row lg:items-stretch justify-between gap-4">
                  {/* Left Column (Narrowed/Compact): Event Info, Clickable for Performance Grades & Quick Actions */}
                  <div
                    onClick={() => openPerformanceGradingModal(event)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openPerformanceGradingModal(event);
                      }
                    }}
                    title="Klicken um Spiel-/Trainings-Leistungsnoten für alle Spieler zu vergeben oder anzusehen"
                    className="lg:w-[355px] xl:w-[390px] shrink-0 space-y-2.5 cursor-pointer rounded-2xl p-2 -m-2 hover:bg-slate-50/90 transition-colors flex flex-col justify-between text-left"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {nextUpcomingEventId === event.id && (
                          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md border bg-sky-50 text-sky-800 border-sky-300">
                            {activeKalenderPage === 'spiele'
                              ? '⏭ Nächstes Spiel'
                              : event.date <= todayIso
                              ? '⏭ Aktuelles Training'
                              : '⏭ Nächstes Training'}
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${badge.color}`}
                        >
                          {badge.label}
                        </span>

                        {event.isHome !== undefined && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${
                              event.isHome
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : 'bg-blue-50 text-blue-700 border-blue-200'
                            }`}
                          >
                            {event.isHome ? 'Heim' : 'Auswärts'}
                          </span>
                        )}

                        {event.jerseyColor && (
                          <span className="text-[11px] text-slate-600 flex items-center gap-1 font-medium">
                            <Shield className="w-3 h-3 text-red-600" />
                            <span>{event.jerseyColor}</span>
                          </span>
                        )}

                        <span
                          className={`ml-auto text-[10px] font-bold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${
                            ratingsCount > 0
                              ? 'bg-amber-50 text-amber-800 border-amber-300'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                          <span>{ratingsCount > 0 ? `Noten (${ratingsCount})` : 'Noten geben'}</span>
                        </span>
                      </div>

                      <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight leading-snug hover:text-red-600 transition-colors">
                        {event.title}
                      </h2>

                      {/* Ergebnis direkt unter den Mannschaften */}
                      {(event.type === 'spiel' || event.type === 'turnier') && (() => {
                        const { homeTeam, awayTeam } = parseTeamsFromEvent(event);
                        const hasNumericScore =
                          typeof event.scoreHome === 'number' && typeof event.scoreAway === 'number';
                        const specialLabel = getSpecialScoreLabel(event);
                        const hilgenGoals = event.isHome ? event.scoreHome : event.scoreAway;
                        const oppGoals = event.isHome ? event.scoreAway : event.scoreHome;
                        const scoreBadgeClass =
                          hasNumericScore && typeof hilgenGoals === 'number' && typeof oppGoals === 'number'
                            ? hilgenGoals > oppGoals
                              ? 'bg-emerald-700 text-white'
                              : hilgenGoals < oppGoals
                              ? 'bg-red-700 text-white'
                              : 'bg-slate-800 text-white'
                            : specialLabel
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-slate-200 text-slate-600';

                        return (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span
                                className={`font-bold truncate flex-1 ${
                                  homeTeam.toLowerCase().includes('hilgen') ? 'text-red-700 font-black' : 'text-slate-800'
                                }`}
                              >
                                {homeTeam}
                              </span>

                              {editingScoreEventId === event.id ? (
                                <div className="flex items-center gap-1 shrink-0">
                                  <input
                                    type="number"
                                    min={0}
                                    max={99}
                                    value={editScoreHome}
                                    onChange={(e) => setEditScoreHome(Math.max(0, Number(e.target.value)))}
                                    className="w-10 p-1 text-center font-bold font-mono text-xs bg-white border border-slate-300 rounded-lg"
                                  />
                                  <span className="font-bold text-slate-400">:</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={99}
                                    value={editScoreAway}
                                    onChange={(e) => setEditScoreAway(Math.max(0, Number(e.target.value)))}
                                    className="w-10 p-1 text-center font-bold font-mono text-xs bg-white border border-slate-300 rounded-lg"
                                  />
                                </div>
                              ) : (
                                <span
                                  className={`px-2.5 py-0.5 rounded-lg font-black font-mono text-xs tabular-nums shrink-0 ${scoreBadgeClass}`}
                                >
                                  {hasNumericScore
                                    ? `${event.scoreHome} : ${event.scoreAway}`
                                    : specialLabel || '– : –'}
                                </span>
                              )}

                              <span
                                className={`font-bold truncate flex-1 text-right ${
                                  awayTeam.toLowerCase().includes('hilgen') ? 'text-red-700 font-black' : 'text-slate-800'
                                }`}
                              >
                                {awayTeam}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2 text-[10px]">
                              <span className="font-bold text-slate-500">
                                {hasNumericScore
                                  ? `Ergebnis: ${event.scoreHome} : ${event.scoreAway}`
                                  : specialLabel
                                  ? `Status: ${specialLabel}`
                                  : 'Ergebnis: Noch offen'}
                              </span>

                              {isAdmin && onUpdateMatchScore && (
                                editingScoreEventId === event.id ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onUpdateMatchScore(event.id, editScoreHome, editScoreAway);
                                        setEditingScoreEventId(null);
                                      }}
                                      className="px-2 py-0.5 bg-red-600 hover:bg-red-500 text-white font-bold rounded-md"
                                    >
                                      OK ✓
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingScoreEventId(null)}
                                      className="px-1.5 py-0.5 text-slate-600 hover:bg-slate-200 font-bold rounded-md"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingScoreEventId(event.id);
                                      setEditScoreHome(event.scoreHome ?? 0);
                                      setEditScoreAway(event.scoreAway ?? 0);
                                    }}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200"
                                  >
                                    <Edit3 className="w-2.5 h-2.5 text-red-600" />
                                    <span>{hasNumericScore ? 'Ändern' : 'Eintragen'}</span>
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        );
                      })()}

                      <div className="space-y-1 text-xs text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          <span className="tabular-nums">
                            <strong className="text-slate-900">{formatDateGerman(event.date)}</strong> · {event.time} Uhr
                            {event.endTime ? `–${event.endTime}` : ''}
                          </span>
                        </div>

                        {(event.meetingTime || event.type !== 'training' || isAdmin) && (
                          <div className="inline-flex items-center gap-1.5 text-[11px] text-amber-800 font-bold bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                            <span>
                              Treffpunkt: {event.meetingTime || '60 Min vor Anpfiff'}
                            </span>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEventDetailsEditor(event);
                                }}
                                className="p-0.5 rounded hover:bg-amber-200/70 text-amber-900 transition-colors"
                                title="Treffpunkt & Ort bearbeiten"
                              >
                                <Edit2 className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                        )}

                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          <span className="truncate text-[11px]">
                            {event.location}
                            {event.address && event.address !== event.location
                              ? ` · ${event.address}`
                              : ''}
                          </span>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEventDetailsEditor(event);
                              }}
                              className="p-0.5 rounded hover:bg-slate-200 text-slate-600 hover:text-red-600 transition-colors shrink-0"
                              title="Ort & Adresse bearbeiten"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                          )}
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                              `${event.location} ${event.address}`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-red-600 hover:text-red-700 font-bold inline-flex items-center gap-0.5 ml-auto shrink-0 underline text-[11px]"
                            title="In Google Maps öffnen"
                          >
                            <span>Karte</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>

                      {/* Compact Trainer Note & Treffpunkt/Ort Editor */}
                      <div onClick={(e) => e.stopPropagation()}>
                        {editingNoteEventId === event.id ? (
                          <div className="bg-amber-50 border border-amber-300 rounded-xl p-2.5 space-y-2 text-xs">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              <div>
                                <label className="block text-[10px] font-black uppercase text-amber-900 mb-0.5">
                                  Treffpunkt (Uhrzeit / Info)
                                </label>
                                <input
                                  type="text"
                                  value={editingMeetingTime}
                                  onChange={(e) => setEditingMeetingTime(e.target.value)}
                                  placeholder="z.B. 13:45 (Treffpunkt Hilgen)"
                                  className="w-full bg-white border border-amber-300 rounded-lg p-1.5 text-xs text-slate-900"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-black uppercase text-amber-900 mb-0.5">
                                  Ort / Sportplatz
                                </label>
                                <input
                                  type="text"
                                  value={editingLocation}
                                  onChange={(e) => setEditingLocation(e.target.value)}
                                  placeholder="z.B. Stadion Hilgen"
                                  className="w-full bg-white border border-amber-300 rounded-lg p-1.5 text-xs text-slate-900"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[10px] font-black uppercase text-amber-900 mb-0.5">
                                Adresse (für Karte)
                              </label>
                              <input
                                type="text"
                                value={editingAddress}
                                onChange={(e) => setEditingAddress(e.target.value)}
                                placeholder="Straße, PLZ Ort"
                                className="w-full bg-white border border-amber-300 rounded-lg p-1.5 text-xs text-slate-900"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-black uppercase text-amber-900 mb-0.5">
                                Hinweis Trainerteam
                              </label>
                              <textarea
                                rows={2}
                                value={editingNoteText}
                                onChange={(e) => setEditingNoteText(e.target.value)}
                                placeholder="Hinweis Trainerteam..."
                                className="w-full bg-white border border-amber-300 rounded-lg p-2 text-xs text-slate-900"
                              />
                            </div>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingNoteEventId(null)}
                                className="px-2.5 py-1 rounded-lg font-bold text-slate-600 hover:bg-slate-200 text-[11px]"
                              >
                                Abbrechen
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (onUpdateEvent) {
                                    onUpdateEvent(event.id, {
                                      notes: editingNoteText.trim(),
                                      meetingTime: editingMeetingTime.trim() || undefined,
                                      location: editingLocation.trim() || event.location,
                                      address: editingAddress.trim(),
                                    });
                                  } else if (onUpdateEventNotes) {
                                    onUpdateEventNotes(event.id, editingNoteText.trim());
                                  }
                                  setEditingNoteEventId(null);
                                }}
                                className="px-3 py-1 rounded-lg font-bold text-white bg-red-600 hover:bg-red-500 text-[11px] flex items-center gap-1"
                              >
                                <Save className="w-3 h-3" />
                                <span>Speichern</span>
                              </button>
                            </div>
                          </div>
                        ) : event.notes ? (
                          <div className="flex items-start justify-between gap-2 text-[11px] bg-slate-50 border border-slate-200 rounded-xl p-2">
                            <p className="text-slate-700 flex-1 leading-snug line-clamp-2">
                              <span className="font-bold text-slate-900">Hinweis:</span> {event.notes}
                            </p>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => openEventDetailsEditor(event)}
                                className="shrink-0 p-1 rounded-md bg-white border border-slate-300 text-slate-600 hover:text-red-600"
                                title="Treffpunkt, Ort & Hinweis ändern"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ) : isAdmin ? (
                          <button
                            type="button"
                            onClick={() => openEventDetailsEditor(event)}
                            className="text-[11px] text-slate-500 hover:text-red-600 font-bold inline-flex items-center gap-1 py-1 px-2 rounded-lg bg-slate-50 border border-dashed border-slate-300 w-full justify-center"
                          >
                            <Edit2 className="w-3 h-3 text-red-600" />
                            <span>Treffpunkt / Ort / Hinweis bearbeiten</span>
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {/* Bei Spielen: Spieler des Tages (Defensiv · Mittelfeld · Angriff) direkt im linken Bereich statt Zick-Zack; bei Training: Mini Zick-Zack */}
                    {event.type === 'spiel' || event.type === 'turnier' ? (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="p-2.5 rounded-2xl bg-slate-50/90 border border-slate-200 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-black text-slate-800">
                            <Award className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span>Spieler des Tages</span>
                          </div>
                          <span className="text-[10px] font-bold text-slate-500">
                            Defensiv · Mittelfeld · Angriff
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-1.5">
                          {(
                            [
                              {
                                key: 'abwehrPlayerId' as keyof SpielerDesTagesSelection,
                                label: 'Defensiv',
                                badgeClass: 'bg-sky-100 text-sky-900 border-sky-200',
                                cardClass: 'bg-white border-sky-200/90',
                                matchPositions: ['Abwehr', 'Torwart'] as string[],
                              },
                              {
                                key: 'mittelfeldPlayerId' as keyof SpielerDesTagesSelection,
                                label: 'Mittelfeld',
                                badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
                                cardClass: 'bg-white border-emerald-200/90',
                                matchPositions: ['Mittelfeld'] as string[],
                              },
                              {
                                key: 'offensivPlayerId' as keyof SpielerDesTagesSelection,
                                label: 'Angriff',
                                badgeClass: 'bg-rose-100 text-rose-900 border-rose-200',
                                cardClass: 'bg-white border-rose-200/90',
                                matchPositions: ['Sturm'] as string[],
                              },
                            ]
                          ).map((zone) => {
                            const selectedId = event.spielerDesTages?.[zone.key];
                            const selectedPlayer =
                              activePlayers.find((p) => p.id === selectedId) ||
                              players.find((p) => p.id === selectedId);
                            const pickerKey = `${event.id}:${zone.key}`;
                            const isPickerOpen = isAdmin && openMotmPickerKey === pickerKey;
                            const sortedCandidates = [...activePlayers].sort((a, b) => {
                              const aMatch = zone.matchPositions.includes(a.position) ? 0 : 1;
                              const bMatch = zone.matchPositions.includes(b.position) ? 0 : 1;
                              if (aMatch !== bMatch) return aMatch - bMatch;
                              return (Number(a.number) || 999) - (Number(b.number) || 999);
                            });

                            const selectMotmPlayer = (playerId?: string) => {
                              if (!onUpdateEvent) return;
                              const nextSel: SpielerDesTagesSelection = {
                                ...(event.spielerDesTages || {}),
                              };
                              if (playerId) {
                                nextSel[zone.key] = playerId;
                              } else {
                                delete nextSel[zone.key];
                              }
                              onUpdateEvent(event.id, { spielerDesTages: nextSel });
                              setOpenMotmPickerKey(null);
                            };

                            return (
                              <div key={zone.key} className="relative">
                                <div
                                  className={`px-2 py-1.5 rounded-xl border ${zone.cardClass} flex items-center justify-between gap-2 shadow-2xs`}
                                >
                                  <button
                                    type="button"
                                    disabled={!isAdmin || !onUpdateEvent}
                                    onClick={() => {
                                      if (!isAdmin || !onUpdateEvent) return;
                                      setOpenMotmPickerKey((prev) =>
                                        prev === pickerKey ? null : pickerKey
                                      );
                                    }}
                                    className={`flex items-center gap-2 min-w-0 flex-1 text-left ${
                                      isAdmin && onUpdateEvent ? 'cursor-pointer' : 'cursor-default'
                                    }`}
                                  >
                                    <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                                      {selectedPlayer ? (
                                        isAuthenticPlayerPhoto(selectedPlayer.photoUrl) ? (
                                          <img
                                            src={selectedPlayer.photoUrl}
                                            alt={selectedPlayer.firstName}
                                            className="w-full h-full object-cover"
                                          />
                                        ) : (
                                          <span className="text-[11px] font-black font-mono text-slate-700">
                                            #{selectedPlayer.number}
                                          </span>
                                        )
                                      ) : (
                                        <Award className="w-3.5 h-3.5 text-slate-300" />
                                      )}
                                    </div>

                                    <div className="min-w-0 flex-1 flex items-center justify-between gap-1.5">
                                      <span
                                        className={`inline-block px-1.5 py-0.5 rounded border text-[9px] font-black uppercase tracking-wide shrink-0 ${zone.badgeClass}`}
                                      >
                                        {zone.label}
                                      </span>
                                      {selectedPlayer ? (
                                        <span className="text-[11px] font-black text-slate-900 truncate">
                                          #{selectedPlayer.number} {selectedPlayer.firstName}
                                        </span>
                                      ) : (
                                        <span className="text-[10px] font-bold text-slate-400 truncate">
                                          {isAdmin ? 'Spieler wählen ▾' : 'Noch offen'}
                                        </span>
                                      )}
                                    </div>
                                  </button>

                                  {isAdmin && selectedPlayer && onUpdateEvent && (
                                    <button
                                      type="button"
                                      onClick={() => selectMotmPlayer(undefined)}
                                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0 transition-colors"
                                      title="Auswahl entfernen"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>

                                {isPickerOpen && (
                                  <div className="mt-1 bg-white border border-slate-300 rounded-xl shadow-lg max-h-52 overflow-y-auto z-30 p-1 space-y-0.5">
                                    <div className="flex items-center justify-between px-2 py-1 border-b border-slate-100 text-[10px] font-black uppercase text-slate-500">
                                      <span>{zone.label} auswählen</span>
                                      <button
                                        type="button"
                                        onClick={() => setOpenMotmPickerKey(null)}
                                        className="text-slate-400 hover:text-slate-700"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                    {sortedCandidates.map((cand) => {
                                      const isZoneMatch = zone.matchPositions.includes(cand.position);
                                      const isSelected = cand.id === selectedId;
                                      return (
                                        <button
                                          key={cand.id}
                                          type="button"
                                          onClick={() => selectMotmPlayer(cand.id)}
                                          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs transition-colors ${
                                            isSelected
                                              ? 'bg-red-50 text-red-900 font-black'
                                              : 'hover:bg-slate-100 text-slate-800 font-bold'
                                          }`}
                                        >
                                          <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                                            {isAuthenticPlayerPhoto(cand.photoUrl) ? (
                                              <img
                                                src={cand.photoUrl}
                                                alt={cand.firstName}
                                                className="w-full h-full object-cover"
                                              />
                                            ) : (
                                              <span className="text-[10px] font-mono font-black text-slate-600">
                                                #{cand.number}
                                              </span>
                                            )}
                                          </div>
                                          <div className="min-w-0 flex-1">
                                            <div className="truncate">
                                              #{cand.number} {cand.firstName} {cand.lastName}
                                            </div>
                                            <div className="text-[10px] font-semibold text-slate-500">
                                              {cand.position}
                                              {isZoneMatch ? ' · Empfohlen' : ''}
                                            </div>
                                          </div>
                                          {isSelected && <Check className="w-3.5 h-3.5 text-red-600 shrink-0" />}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <InlineMiniZickZack
                        player={
                          players.find((p) => p.id === selectedQuickPlayer?.id) ||
                          players.find((p) => !p.isOffline) ||
                          players[0]
                        }
                        allPlayers={players.filter((p) => !p.isOffline)}
                        onSelectPlayerId={(pid) =>
                          setQuickRsvpPlayerByEvent((prev) => ({
                            ...prev,
                            [event.id]: pid,
                          }))
                        }
                        events={events}
                        mode="training"
                        instanceKey={event.id}
                      />
                    )}

                    {/* Quick RSVP & Footer Buttons inside Left Compact Column */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="pt-2 border-t border-slate-200 space-y-2"
                    >
                      {/* Quick RSVP (Nur für freigegebene Logins & Trainer/Admin; Gast = Nur Lesen) */}
                      {isReadOnlyGuest ? (
                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-2 flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-amber-900 flex items-center gap-1">
                            <Lock className="w-3 h-3 shrink-0" />
                            <span>Nur Lesezugriff — Zu-/Absagen nach Login</span>
                          </span>
                          {onOpenLogin && (
                            <button
                              type="button"
                              onClick={onOpenLogin}
                              className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-black text-[10px] shrink-0"
                            >
                              Login →
                            </button>
                          )}
                        </div>
                      ) : isRestrictedMember && selectableSquadRoster.length === 0 ? (
                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-2 text-[11px] font-bold text-amber-900 flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Kein Spieler mit diesem Login verknüpft — bitte beim Admin/Trainer verknüpfen lassen.
                          </span>
                        </div>
                      ) : (
                        <>
                          {/* Spieler auswählen für Zu-/Absage (für Mitglieder strikt auf eigenes Profil / eigenes Kind begrenzt) */}
                          <div className="flex items-center gap-1.5">
                            <label
                              htmlFor={`quick-rsvp-${event.id}`}
                              className="text-[10px] font-black text-slate-600 uppercase tracking-wide shrink-0"
                            >
                              {accountType === 'eltern' && isRestrictedMember ? 'Mein Kind:' : 'Spieler:'}
                            </label>
                            {isRestrictedMember && selectableSquadRoster.length === 1 ? (
                              <div className="flex-1 min-w-0 bg-slate-100 border border-slate-300 rounded-xl px-2.5 py-1 text-[11px] font-black text-slate-900 flex items-center justify-between gap-1.5 truncate">
                                <span className="truncate">{selectableSquadRoster[0].label}</span>
                                <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                              </div>
                            ) : (
                              <select
                                id={`quick-rsvp-${event.id}`}
                                value={selectedQuickPlayer?.id || ''}
                                onChange={(e) =>
                                  setQuickRsvpPlayerByEvent((prev) => ({
                                    ...prev,
                                    [event.id]: e.target.value,
                                  }))
                                }
                                className="flex-1 min-w-0 bg-slate-50 border border-slate-300 rounded-xl px-2 py-1 text-[11px] font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                              >
                                {selectableSquadRoster.map((pl) => (
                                  <option key={pl.id} value={pl.id}>
                                    {pl.label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>

                          <div className="grid grid-cols-3 gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                if (isReadOnlyGuest) {
                                  onOpenLogin?.();
                                  return;
                                }
                                if (!selectedQuickPlayer) return;
                                onUpdateRSVP(
                                  event.id,
                                  selectedQuickPlayer.id,
                                  selectedQuickPlayer.firstName,
                                  'zugesagt'
                                );
                              }}
                              className={`py-1.5 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 ${
                                myStatus === 'zugesagt'
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : 'bg-slate-50 hover:bg-emerald-50 border border-slate-200 text-slate-700'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Dabei</span>
                            </button>

                            <button
                              type="button"
                              disabled={isTrainingAbsageLocked}
                              onClick={() => {
                                if (isReadOnlyGuest) {
                                  onOpenLogin?.();
                                  return;
                                }
                                if (isTrainingAbsageLocked || !selectedQuickPlayer) return;
                                setDeclinePlayerName(selectedQuickPlayer.firstName);
                                setDeclineNote(myAttendeeRecord?.note || '');
                                setActiveReasonModalEventId(event.id);
                              }}
                              title={
                                isTrainingAbsageLocked
                                  ? `Absage-Frist abgelaufen (mind. ${absageCutoffHours} Std. vor Training)`
                                  : 'Zu-/Absage & Grund auswählen'
                              }
                              className={`py-1.5 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 ${
                                isTrainingAbsageLocked
                                  ? 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed'
                                  : myStatus === 'abgesagt'
                                  ? 'bg-rose-600 text-white shadow-xs'
                                  : 'bg-slate-50 hover:bg-rose-50 border border-slate-200 text-slate-700'
                              }`}
                            >
                              {isTrainingAbsageLocked ? (
                                <Lock className="w-3 h-3" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {isTrainingAbsageLocked
                                  ? 'Gesperrt'
                                  : myStatus === 'abgesagt'
                                  ? 'Abgesagt'
                                  : 'Absagen'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (isReadOnlyGuest) {
                                  onOpenLogin?.();
                                  return;
                                }
                                if (!selectedQuickPlayer) return;
                                onUpdateRSVP(
                                  event.id,
                                  selectedQuickPlayer.id,
                                  selectedQuickPlayer.firstName,
                                  'unsicher',
                                  'Prüfung / Unklar'
                                );
                              }}
                              className={`py-1.5 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 ${
                                myStatus === 'unsicher'
                                  ? 'bg-amber-500 text-white shadow-xs'
                                  : 'bg-slate-50 hover:bg-amber-50 border border-slate-200 text-slate-700'
                              }`}
                            >
                              <AlertCircle className="w-3.5 h-3.5" />
                              <span>Unsicher</span>
                            </button>
                          </div>

                          {isTrainingAbsageLocked && (
                            <p className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 flex items-center gap-1">
                              <Lock className="w-3 h-3 shrink-0" />
                              <span>
                                Absage-Frist abgelaufen (nur bis {absageCutoffHours} Std. vor Training möglich)
                              </span>
                            </p>
                          )}
                        </>
                      )}

                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => downloadEventIcs(event)}
                          className="text-slate-600 hover:text-slate-900 font-bold flex items-center gap-1"
                          title="In eigenen Kalender (.ics) laden"
                        >
                          <Download className="w-3 h-3" />
                          <span>.ics</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openPerformanceGradingModal(event)}
                          className="text-amber-700 hover:text-amber-800 font-black flex items-center gap-1 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-lg"
                          title="Leistungsnoten für diesen Termin vergeben"
                        >
                          <Award className="w-3 h-3" />
                          <span>Leistungsnoten</span>
                        </button>

                        {event.type === 'spiel' && (
                          <button
                            type="button"
                            onClick={() => toggleCarpools(event.id)}
                            className="text-amber-700 hover:text-amber-800 font-bold flex items-center gap-1"
                          >
                            <Car className="w-3 h-3" />
                            <span>({carpools.length})</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => toggleAttendees(event.id)}
                          className="text-red-600 hover:text-red-700 font-bold flex items-center gap-0.5"
                          title="Notizen & Details der Rückmeldungen einblenden"
                        >
                          <span>Notizen</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Full Squad Attendance Status (Dabei ✓ / Fehlt ✗ / Unsicher !) */}
                  <div className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex flex-col justify-between gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <div className="flex flex-wrap items-center gap-2 font-black text-xs text-slate-800">
                        <Users className="w-4 h-4 text-red-600 shrink-0" />
                        <span>Kader-Status ({rosterWithStatus.length})</span>
                        {isAdmin ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openAttendanceModal(event)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black shadow-2xs transition-colors whitespace-nowrap"
                              title="Teilnahme (Dabei / Fehlt / Unsicher) & Leistungsnoten (1–10) für alle Spieler in einem Fenster bearbeiten"
                            >
                              <CheckSquare className="w-3 h-3" />
                              <span>Teilnahme &amp; Noten</span>
                            </button>
                            {!event.isArchived && !isTopCurrentTrainingCard && (
                              <>
                                {event.type === 'training' && onCancelTrainingEvent && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onCancelTrainingEvent(event.id);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-700 text-white text-[11px] font-black shadow-2xs transition-colors whitespace-nowrap"
                                    title="Training absagen & schließen (findet nicht statt)"
                                  >
                                    <Ban className="w-3 h-3" />
                                    <span>Absage</span>
                                  </button>
                                )}
                                {onArchiveTrainingEvent && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onArchiveTrainingEvent(event.id);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[11px] font-black shadow-2xs transition-colors whitespace-nowrap"
                                    title={
                                      event.type === 'training'
                                        ? 'Trainingstag speichern & ins Archiv verschieben'
                                        : 'Spiel / Termin ins Archiv verschieben'
                                    }
                                  >
                                    <Archive className="w-3 h-3" />
                                    <span>
                                      {event.type === 'training' ? 'Speichern & ins Archiv' : 'Ins Archiv'}
                                    </span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-200/80 text-slate-600 text-[10px] font-bold">
                            <Lock className="w-2.5 h-2.5" />
                            <span>Nur Trainer/Admin bearbeitbar</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums font-black">
                        <span className="text-emerald-700 flex items-center gap-1" title="Dabei">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{zugesagtCount} Dabei</span>
                        </span>
                        <span className="text-rose-700 flex items-center gap-1" title="Fehlt">
                          <XCircle className="w-3.5 h-3.5 text-rose-600" />
                          <span>{abgesagtCount} Fehlt</span>
                        </span>
                        <span className="text-amber-700 flex items-center gap-1" title="Unsicher">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                          <span>{unsicherCount} Unsicher</span>
                        </span>
                      </div>
                    </div>

                    {/* All Squad Players Grid with direct front-face Dropdowns (Dabei/Fehlt/Unsicher + Bewertung 1–10) & Edit/Abbrechen Icons */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                      {rosterWithStatus.map((item) => {
                        const isZugesagt = item.status === 'zugesagt';
                        const isAbgesagt = item.status === 'abgesagt';
                        const isUnsicher = item.status === 'unsicher';
                        const currentScore = item.perf?.score || 0;

                        const baseClass = `p-2.5 rounded-xl border text-left flex flex-col gap-1.5 transition-all ${
                          isZugesagt
                            ? 'bg-emerald-50/90 border-emerald-200'
                            : isAbgesagt
                            ? 'bg-rose-50/90 border-rose-200'
                            : isUnsicher
                            ? 'bg-amber-50/90 border-amber-200'
                            : 'bg-white border-slate-200'
                        } ${item.isOffline ? 'opacity-60' : ''}`;

                        const statusIcon = isZugesagt ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : isAbgesagt ? (
                          <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        ) : isUnsicher ? (
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        ) : (
                          <MinusCircle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                        );

                        if (!isAdmin) {
                          return (
                            <div
                              key={item.id}
                              title={
                                item.att?.reason
                                  ? `${item.firstName}: ${item.att.reason}${item.att.note ? ` (${item.att.note})` : ''}`
                                  : `${item.firstName}: ${item.status} (nur Trainer/Admin bearbeitbar)`
                              }
                              className={`${baseClass} cursor-default`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1 min-w-0">
                                  {item.number !== undefined && (
                                    <span className="text-[10px] font-mono font-bold text-slate-400 shrink-0 tabular-nums">
                                      #{item.number}
                                    </span>
                                  )}
                                  <span
                                    className={`text-xs font-bold truncate ${
                                      isZugesagt
                                        ? 'text-emerald-950'
                                        : isAbgesagt
                                        ? 'text-rose-950'
                                        : isUnsicher
                                        ? 'text-amber-950'
                                        : 'text-slate-700'
                                    }`}
                                  >
                                    {item.firstName}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                {(item.perf?.goals || 0) > 0 && (
                                  <span
                                    className="inline-flex items-center gap-0.5 text-[9.5px] font-mono font-black px-1 py-0.2 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 tabular-nums"
                                    title={`${item.perf?.goals} Tor(e) in diesem Spiel`}
                                  >
                                    <span>⚽</span>
                                    <span>{item.perf?.goals}</span>
                                  </span>
                                )}
                                {(item.perf?.yellowCards || 0) > 0 && (
                                  <span
                                    className="inline-flex items-center gap-0.5 text-[9.5px] font-mono font-black px-1 py-0.2 rounded bg-yellow-100 text-amber-950 border border-yellow-400 tabular-nums"
                                    title={`${item.perf?.yellowCards} Gelbe Karte(n)`}
                                  >
                                    <span>🟨</span>
                                    <span>{item.perf?.yellowCards}</span>
                                  </span>
                                )}
                                {(item.perf?.redCards || 0) > 0 && (
                                  <span
                                    className="inline-flex items-center gap-0.5 text-[9.5px] font-mono font-black px-1 py-0.2 rounded bg-rose-100 text-rose-900 border border-rose-400 tabular-nums"
                                    title={`${item.perf?.redCards} Rote Karte(n)`}
                                  >
                                    <span>🟥</span>
                                    <span>{item.perf?.redCards}</span>
                                  </span>
                                )}
                                {item.combinedStar && (
                                  <span
                                    className="inline-flex items-center gap-0.5 text-[9.5px] font-mono font-black px-1 py-0.2 rounded bg-amber-50 text-amber-900 border border-amber-200 tabular-nums"
                                    title="Gesamt-Ø Spiel & Training"
                                  >
                                    <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-400" />
                                    <span>{item.combinedStar}</span>
                                  </span>
                                )}
                                {currentScore > 0 && (
                                  <span
                                    className="text-[10px] font-mono font-black px-1 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-300 tabular-nums"
                                    title={`Termin-Note: ${currentScore}/10`}
                                  >
                                    {currentScore}
                                  </span>
                                )}
                                {statusIcon}
                              </div>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div key={item.id} className={baseClass}>
                          {/* Top Row: #Nr Name + Unified Star + Status Icon + Pencil (Edit) + Abbrechen (Reset) */}
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1 min-w-0">
                              {statusIcon}
                              {item.number !== undefined && (
                                <span className="text-[10px] font-mono font-bold text-slate-400 shrink-0 tabular-nums">
                                  #{item.number}
                                </span>
                              )}
                              <span
                                className={`text-xs font-black truncate ${
                                  isZugesagt
                                    ? 'text-emerald-950'
                                    : isAbgesagt
                                    ? 'text-rose-950'
                                    : isUnsicher
                                    ? 'text-amber-950'
                                    : 'text-slate-800'
                                }`}
                              >
                                {item.firstName}
                              </span>
                              {item.combinedStar && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[9px] font-mono font-black px-1 py-0.2 rounded bg-amber-50 text-amber-900 border border-amber-200 shrink-0 tabular-nums"
                                  title="Gesamt-Ø Spiel & Training"
                                >
                                  <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-400" />
                                  <span>{item.combinedStar}</span>
                                </span>
                              )}
                              {(item.perf?.goals || 0) > 0 && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[9px] font-mono font-black px-1 py-0.2 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 shrink-0 tabular-nums"
                                  title={`${item.perf?.goals} Tor(e) in diesem Spiel`}
                                >
                                  <span>⚽</span>
                                  <span>{item.perf?.goals}</span>
                                </span>
                              )}
                              {(item.perf?.yellowCards || 0) > 0 && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[9px] font-mono font-black px-1 py-0.2 rounded bg-yellow-100 text-amber-950 border border-yellow-400 shrink-0 tabular-nums"
                                  title={`${item.perf?.yellowCards} Gelbe Karte(n)`}
                                >
                                  <span>🟨</span>
                                  <span>{item.perf?.yellowCards}</span>
                                </span>
                              )}
                              {(item.perf?.redCards || 0) > 0 && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[9px] font-mono font-black px-1 py-0.2 rounded bg-rose-100 text-rose-900 border border-rose-400 shrink-0 tabular-nums"
                                  title={`${item.perf?.redCards} Rote Karte(n)`}
                                >
                                  <span>🟥</span>
                                  <span>{item.perf?.redCards}</span>
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setIsAddingNewAttendeeForEvent(null);
                                  setPlayerActionModal({
                                    eventId: event.id,
                                    playerId: item.id,
                                    playerName: item.firstName,
                                    status: item.status,
                                    reason: item.att?.reason || '',
                                    note: item.att?.note || '',
                                    ratingScore: currentScore,
                                    ratingGoals: item.perf?.goals || 0,
                                    ratingYellowCards: item.perf?.yellowCards || 0,
                                    ratingRedCards: item.perf?.redCards || 0,
                                  });
                                }}
                                className="p-1 rounded-lg bg-white/80 hover:bg-white border border-slate-200 text-slate-600 hover:text-red-600 transition-colors"
                                title="Notiz, Grund, Tore, Karten oder Bewertung im Detail bearbeiten"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (onResetPlayerEventEntry) {
                                      onResetPlayerEventEntry(event.id, item.id);
                                    } else if (onSaveEventAttendanceAndRatings) {
                                      const nextRatings = { ...(event.performanceRatings || {}) };
                                      delete nextRatings[item.id];
                                      onSaveEventAttendanceAndRatings(
                                        event.id,
                                        { [item.id]: { status: 'offen', reason: undefined, note: undefined } },
                                        nextRatings,
                                        false
                                      );
                                    } else {
                                      onUpdateRSVP(event.id, item.id, item.firstName, 'offen');
                                    }
                                  }}
                                  className="p-1 rounded-lg bg-white/80 hover:bg-rose-50 border border-slate-200 hover:border-rose-300 text-slate-500 hover:text-rose-600 transition-colors"
                                  title="Zurücksetzen (Status → Standard Dabei & Bewertung löschen)"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {/* Bottom Row: Instant-Save Dropdowns (Dabei/Fehlt/Unsicher + Bewertung 1–10) */}
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="grid grid-cols-2 gap-1.5"
                            >
                              {(() => {
                                const isMatchCard =
                                  event.type === 'spiel' || event.type === 'turnier';
                                return (
                                  <select
                                    aria-label={`Status für ${item.firstName}`}
                                    value={
                                      item.status === 'abgesagt' &&
                                      item.att?.reason === 'Unentschuldigt'
                                        ? 'unentschuldigt'
                                        : isMatchCard &&
                                          item.status === 'abgesagt' &&
                                          item.att?.reason === 'Nicht nominiert'
                                        ? 'nicht_nominiert'
                                        : item.status
                                    }
                                    onChange={(e) => {
                                      const rawVal = e.target.value;
                                      if (rawVal === 'unentschuldigt') {
                                        onUpdateRSVP(
                                          event.id,
                                          item.id,
                                          item.firstName,
                                          'abgesagt',
                                          'Unentschuldigt',
                                          item.att?.note
                                        );
                                        return;
                                      }
                                      if (rawVal === 'nicht_nominiert') {
                                        onUpdateRSVP(
                                          event.id,
                                          item.id,
                                          item.firstName,
                                          'abgesagt',
                                          'Nicht nominiert',
                                          item.att?.note
                                        );
                                        return;
                                      }
                                      const nextStatus = rawVal as RSVPStatus;
                                      onUpdateRSVP(
                                        event.id,
                                        item.id,
                                        item.firstName,
                                        nextStatus,
                                        nextStatus === 'abgesagt'
                                          ? item.att?.reason &&
                                            item.att.reason !== 'Unentschuldigt' &&
                                            item.att.reason !== 'Nicht nominiert'
                                            ? item.att.reason
                                            : 'Abgemeldet'
                                          : undefined,
                                        item.att?.note
                                      );
                                    }}
                                    className={`w-full rounded-lg px-1.5 py-1 text-[11px] font-bold border focus:outline-none focus:ring-1 focus:ring-red-500 cursor-pointer ${
                                      isZugesagt
                                        ? 'bg-emerald-600 text-white border-emerald-700'
                                        : isAbgesagt && item.att?.reason === 'Unentschuldigt'
                                        ? 'bg-rose-800 text-white border-rose-900'
                                        : isMatchCard &&
                                          isAbgesagt &&
                                          item.att?.reason === 'Nicht nominiert'
                                        ? 'bg-slate-700 text-white border-slate-800'
                                        : isAbgesagt
                                        ? 'bg-rose-600 text-white border-rose-700'
                                        : isUnsicher
                                        ? 'bg-amber-500 text-white border-amber-600'
                                        : 'bg-white text-slate-700 border-slate-300'
                                    }`}
                                  >
                                    <option value="zugesagt" className="bg-white text-emerald-800">
                                      Dabei ✓
                                    </option>
                                    <option value="abgesagt" className="bg-white text-rose-800">
                                      Fehlt ✗
                                    </option>
                                    {isMatchCard && (
                                      <option
                                        value="nicht_nominiert"
                                        className="bg-white text-slate-800 font-bold"
                                      >
                                        Nicht nominiert
                                      </option>
                                    )}
                                    <option
                                      value="unentschuldigt"
                                      className="bg-white text-rose-900 font-bold"
                                    >
                                      Unentschuldigt ⚠
                                    </option>
                                    <option value="unsicher" className="bg-white text-amber-800">
                                      Unsicher !
                                    </option>
                                  </select>
                                );
                              })()}

                              <select
                                aria-label={`Bewertung für ${item.firstName}`}
                                value={currentScore}
                                onChange={(e) => {
                                  const nextScore = Number(e.target.value);
                                  if (onQuickUpdatePlayerRating) {
                                    onQuickUpdatePlayerRating(event.id, item.id, nextScore);
                                  } else if (onSaveEventAttendanceAndRatings) {
                                    const nextRatings = { ...(event.performanceRatings || {}) };
                                    if (nextScore > 0) {
                                      nextRatings[item.id] = {
                                        score: nextScore,
                                        ...(item.perf?.note ? { note: item.perf.note } : {}),
                                        updatedAt: new Date().toISOString(),
                                      };
                                    } else {
                                      delete nextRatings[item.id];
                                    }
                                    onSaveEventAttendanceAndRatings(
                                      event.id,
                                      {
                                        [item.id]: {
                                          status: item.status,
                                          reason: item.att?.reason,
                                          note: item.att?.note,
                                        },
                                      },
                                      nextRatings
                                    );
                                  }
                                }}
                                className={`w-full rounded-lg px-1.5 py-1 text-[11px] font-mono font-black border focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer tabular-nums ${
                                  currentScore >= 8
                                    ? 'bg-emerald-100 text-emerald-950 border-emerald-400'
                                    : currentScore >= 5
                                    ? 'bg-amber-100 text-amber-950 border-amber-400'
                                    : currentScore > 0
                                    ? 'bg-rose-100 text-rose-950 border-rose-400'
                                    : 'bg-white text-slate-600 border-slate-300'
                                }`}
                              >
                                <option value={0}>Note: –</option>
                                {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                                  <option key={n} value={n}>
                                    Note: {n}/10
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                  </div>
                </div>

                {/* Expanded Carpool Info (when clicked) */}
                {isCarpoolExpanded && carpools.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                    {carpools.map((cp) => (
                      <div
                        key={cp.id}
                        className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-black text-sky-950 truncate">{cp.driverName}</div>
                          <div className="text-[11px] text-sky-800 truncate">
                            {cp.departureTime} · {cp.departureLocation}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (isReadOnlyGuest) {
                              onOpenLogin?.();
                              return;
                            }
                            onJoinCarpoolRide(event.id, cp.id, matchedCurrentPlayer?.firstName || currentPlayerName);
                          }}
                          className={`px-2 py-1 rounded-lg font-bold text-[10px] shrink-0 ${
                            isReadOnlyGuest
                              ? 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                              : 'bg-sky-600 hover:bg-sky-500 text-white'
                          }`}
                        >
                          {isReadOnlyGuest
                            ? `🔒 Login (${cp.passengers.length}/${cp.totalSeats - 1})`
                            : `Mitfahren (${cp.passengers.length}/${cp.totalSeats - 1})`}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Expanded Attendee Notes List */}
                {isExpanded && (
                  <div className="mt-4 pt-4 border-t border-slate-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-red-600" />
                          <span>Rückmeldungen &amp; Notizen im Detail ({(event.attendees || []).length})</span>
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {isAdmin
                            ? 'Klicke auf einen Namen, um Grund oder Notiz zu bearbeiten.'
                            : 'Übersicht der Rückmeldungen (Änderungen nur für Trainer/Admin).'}
                        </p>
                      </div>

                      {isAdmin && (
                        <button
                          onClick={() => {
                            const defaultRoster = squadRoster[0];
                            setIsAddingNewAttendeeForEvent(event.id);
                            setSelectedPlayerToRegister(defaultRoster?.firstName || 'Furkan');
                            setPlayerActionModal({
                              eventId: event.id,
                              playerId: defaultRoster?.id || 'p1',
                              playerName: defaultRoster?.firstName || 'Furkan',
                              status: 'zugesagt',
                              reason: '',
                              note: '',
                              ratingScore: 0,
                              ratingGoals: 0,
                              ratingYellowCards: 0,
                              ratingRedCards: 0,
                            });
                          }}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-slate-800 flex items-center gap-1 transition-colors self-start sm:self-auto"
                        >
                          <Plus className="w-3.5 h-3.5 text-red-600" />
                          <span>Spieler-Status eintragen</span>
                        </button>
                      )}
                    </div>

                    {/* Interactive Attendee Cards Grid (offline Spieler ausgeblendet) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {(event.attendees || [])
                        .filter((att) => {
                          const matched = players.find(
                            (p) =>
                              p.id === att.playerId ||
                              p.firstName.toLowerCase() === att.playerName.toLowerCase()
                          );
                          return !matched?.isOffline;
                        })
                        .map((att, idx) => {
                        const resolvedAttStatus =
                          att.status && att.status !== 'offen' ? att.status : 'zugesagt';
                        const isZugesagt = resolvedAttStatus === 'zugesagt';
                        const isAbgesagt = resolvedAttStatus === 'abgesagt';
                        const isUnsicher = resolvedAttStatus === 'unsicher';

                        const inner = (
                          <>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className={`text-xs font-black text-slate-900 transition-colors truncate ${isAdmin ? 'group-hover:text-red-600' : ''}`}>
                                  {att.playerName}
                                </span>
                                {att.note && (
                                  <span
                                    className="text-[10px] bg-red-100 text-red-700 px-1 rounded flex items-center gap-0.5 font-bold shrink-0"
                                    title={`Notiz: ${att.note}`}
                                  >
                                    <MessageSquare className="w-2.5 h-2.5" />
                                    <span>Notiz</span>
                                  </span>
                                )}
                              </div>

                              {att.reason && (
                                <p className="text-[10px] text-slate-500 italic mt-0.5 truncate">
                                  {att.reason}
                                </p>
                              )}

                              {att.note && (
                                <p className="text-[10px] text-slate-700 font-semibold mt-1 bg-white/80 rounded px-1.5 py-0.5 border border-slate-200/80 truncate">
                                  "{att.note}"
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {isZugesagt ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              ) : isAbgesagt ? (
                                <XCircle className="w-4 h-4 text-rose-600" />
                              ) : isUnsicher ? (
                                <AlertCircle className="w-4 h-4 text-amber-600" />
                              ) : (
                                <MinusCircle className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                          </>
                        );

                        const cardStyle = `p-2.5 rounded-xl border text-left flex items-start justify-between gap-2 transition-all group ${
                          isZugesagt
                            ? 'bg-emerald-50/70 border-emerald-200'
                            : isAbgesagt
                            ? 'bg-rose-50/70 border-rose-200'
                            : isUnsicher
                            ? 'bg-amber-50/70 border-amber-200'
                            : 'bg-slate-50 border-slate-200'
                        }`;

                        if (!isAdmin) {
                          return (
                            <div key={idx} className={cardStyle}>
                              {inner}
                            </div>
                          );
                        }

                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setIsAddingNewAttendeeForEvent(null);
                              setPlayerActionModal({
                                eventId: event.id,
                                playerId: att.playerId,
                                playerName: att.playerName,
                                status: att.status,
                                reason: att.reason || '',
                                note: att.note || '',
                                ratingScore: event.performanceRatings?.[att.playerId]?.score || 0,
                                ratingGoals: event.performanceRatings?.[att.playerId]?.goals || 0,
                                ratingYellowCards: event.performanceRatings?.[att.playerId]?.yellowCards || 0,
                                ratingRedCards: event.performanceRatings?.[att.playerId]?.redCards || 0,
                              });
                            }}
                            className={`${cardStyle} hover:shadow-xs`}
                            title="Klicken zum Bearbeiten von Zu-/Absage & Notiz"
                          >
                            {inner}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Optional collapsible older unarchived trainings for Admin only (keeps the 6 upcoming trainings clean at top) */}
      {isAdmin &&
        activeKalenderPage === 'training' &&
        !searchQuery.trim() &&
        upcomingTrainingWindow.older.length > 0 && (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowOlderUnarchivedTrainings((prev) => !prev)}
              className="w-full py-2.5 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200/80 border border-slate-300 text-xs font-black text-slate-700 flex items-center justify-between transition-colors"
            >
              <span>
                Vergangene unarchivierte Trainingstage ({upcomingTrainingWindow.older.length})
              </span>
              {showOlderUnarchivedTrainings ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {showOlderUnarchivedTrainings && (
              <div className="mt-3 space-y-3">
                {upcomingTrainingWindow.older.map((oldEv) => (
                  <div
                    key={oldEv.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-mono font-bold text-slate-500">
                        {formatDateGerman(oldEv.date)} · {oldEv.time} Uhr
                      </div>
                      <div className="text-sm font-black text-slate-900 truncate">
                        {oldEv.title}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openAttendanceModal(oldEv)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
                      >
                        Noten / Anwesenheit
                      </button>
                      {onArchiveTrainingEvent && (
                        <button
                          type="button"
                          onClick={() => onArchiveTrainingEvent(oldEv.id)}
                          className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black"
                        >
                          Ins Archiv
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </>
      )}

      {activeKalenderPage === 'nominierung' &&
        (isReadOnlyGuest ? (
          <div className="bg-white border border-slate-300 rounded-3xl p-8 text-center max-w-lg mx-auto my-8 space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6 text-amber-700" />
            </div>
            <h2 className="text-lg font-black text-slate-900">Spiel-Nominierung geschützt</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Die Spiel-Nominierung ist nur für angemeldete Mitglieder sichtbar.
            </p>
            {onOpenLogin && (
              <button
                type="button"
                onClick={onOpenLogin}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black transition-colors"
              >
                Jetzt anmelden
              </button>
            )}
          </div>
        ) : (
          onSaveNomination && (
            <SpielNominierungView
              players={players}
              events={events}
              nominations={nominations}
              userRole={userRole}
              currentUsername={currentPlayerName}
              onSaveNomination={onSaveNomination}
              onUpdateEvent={onUpdateEvent}
              onManualSave={onManualSave}
              isManualSavedSuccess={isManualSavedSuccess}
              taktikConfig={taktikConfig}
            />
          )
        ))}

      {activeKalenderPage === 'fahrgemeinschaft' && onAddStandaloneCarpoolRide && onBookSeat && onFreeSeat && onDeleteRide && onAddCarpoolRequest && onAssignRequestToRide && onDeleteCarpoolRequest && (
        <FahrgemeinschaftenView
          embedded
          rides={carpoolRides}
          requests={carpoolRequests}
          events={events}
          players={players}
          userRole={userRole}
          currentUsername={currentPlayerName}
          onOpenLogin={onOpenLogin}
          onAddRide={onAddStandaloneCarpoolRide}
          onBookSeat={onBookSeat}
          onFreeSeat={onFreeSeat}
          onDeleteRide={onDeleteRide}
          onUpdateRide={onUpdateRide}
          onAddRequest={onAddCarpoolRequest}
          onAssignRequestToRide={onAssignRequestToRide}
          onDeleteRequest={onDeleteCarpoolRequest}
          onManualSave={onManualSave}
          isManualSavedSuccess={isManualSavedSuccess}
          listOrders={listOrders}
          onUpdateListOrders={onUpdateListOrders}
        />
      )}

      {/* Player Action Modal (Zu-/Absage & Notiz eintragen) */}
      {playerActionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-red-600" />
                <h3 className="text-base font-black text-slate-900">
                  Zu-/Absage & Notiz verwalten
                </h3>
              </div>
              <button
                onClick={() => setPlayerActionModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {isAddingNewAttendeeForEvent ? (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Spieler auswählen</label>
                  <select
                    value={selectedPlayerToRegister}
                    onChange={(e) => setSelectedPlayerToRegister(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs font-bold"
                  >
                    {squadRoster.map((pl) => (
                      <option key={pl.id} value={pl.firstName}>
                        {pl.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between">
                  <span className="font-bold text-slate-700">Spieler:</span>
                  <span className="font-black text-slate-900 text-sm">{playerActionModal.playerName}</span>
                </div>
              )}

              {/* Status Switcher Buttons */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Teilnahme-Status</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPlayerActionModal((prev) => (prev ? { ...prev, status: 'zugesagt', reason: '' } : null))
                    }
                    className={`py-2 rounded-xl text-xs font-bold transition-all ${
                      playerActionModal.status === 'zugesagt'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    Dabei ✓
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPlayerActionModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              status: 'abgesagt',
                              reason: prev.reason === 'Unentschuldigt' ? '' : prev.reason,
                            }
                          : null
                      )
                    }
                    className={`py-2 rounded-xl text-xs font-bold transition-all ${
                      playerActionModal.status === 'abgesagt' && playerActionModal.reason !== 'Unentschuldigt'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    Fehlt ✗
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPlayerActionModal((prev) =>
                        prev ? { ...prev, status: 'abgesagt', reason: 'Unentschuldigt' } : null
                      )
                    }
                    className={`py-2 rounded-xl text-xs font-bold transition-all ${
                      playerActionModal.status === 'abgesagt' && playerActionModal.reason === 'Unentschuldigt'
                        ? 'bg-rose-800 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-rose-100 text-slate-700'
                    }`}
                  >
                    Unentschuldigt
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPlayerActionModal((prev) => (prev ? { ...prev, status: 'unsicher' } : null))
                    }
                    className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 ${
                      playerActionModal.status === 'unsicher'
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Unsicher !</span>
                  </button>
                </div>
              </div>

              {/* Reason selection if absent */}
              {playerActionModal.status === 'abgesagt' && (() => {
                const modalEv = events.find((ev) => ev.id === playerActionModal.eventId);
                const reasons = getAbsageReasonsForEvent(modalEv);
                return (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Grund der Absage</label>
                    <select
                      value={playerActionModal.reason}
                      onChange={(e) =>
                        setPlayerActionModal((prev) =>
                          prev ? { ...prev, reason: e.target.value } : null
                        )
                      }
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs"
                    >
                      <option value="">Grund wählen...</option>
                      {reasons.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                      {playerActionModal.reason &&
                        !reasons.includes(playerActionModal.reason) && (
                          <option value={playerActionModal.reason}>{playerActionModal.reason}</option>
                        )}
                    </select>
                  </div>
                );
              })()}

              {/* Individual Performance Grade (1–10) & Match Goals */}
              {isAdmin && (() => {
                const modalEvObj = events.find((ev) => ev.id === playerActionModal.eventId);
                const isMatchEv = modalEvObj?.type === 'spiel' || modalEvObj?.type === 'turnier';
                const currentGoals = playerActionModal.ratingGoals || 0;
                return (
                  <div className="space-y-2.5">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">
                        Leistungsnote / Bewertung (1–10)
                      </label>
                      <div className="flex items-center gap-1 flex-wrap">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                          const isSelected = playerActionModal.ratingScore === val;
                          return (
                            <button
                              key={val}
                              type="button"
                              onClick={() =>
                                setPlayerActionModal((prev) =>
                                  prev ? { ...prev, ratingScore: isSelected ? 0 : val } : null
                                )
                              }
                              className={`w-7 h-7 rounded-lg font-mono font-black text-xs tabular-nums transition-all ${
                                isSelected
                                  ? val >= 8
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : val >= 5
                                    ? 'bg-amber-500 text-white shadow-xs'
                                    : 'bg-rose-600 text-white shadow-xs'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                              }`}
                            >
                              {val}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {isMatchEv && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                          <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                            <span>⚽</span>
                            <span>Tore in diesem Spiel</span>
                          </span>
                          <div className="inline-flex items-center rounded-xl border border-emerald-300 bg-white overflow-hidden">
                            <button
                              type="button"
                              onClick={() =>
                                setPlayerActionModal((prev) =>
                                  prev
                                    ? { ...prev, ratingGoals: Math.max(0, (prev.ratingGoals || 0) - 1) }
                                    : null
                                )
                              }
                              className="px-2.5 py-1 text-xs font-black text-slate-700 hover:bg-slate-100"
                            >
                              −
                            </button>
                            <span className="px-3 py-1 text-xs font-mono font-black text-emerald-900 tabular-nums border-x border-emerald-200">
                              {currentGoals}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setPlayerActionModal((prev) =>
                                  prev
                                    ? { ...prev, ratingGoals: Math.min(20, (prev.ratingGoals || 0) + 1) }
                                    : null
                                )
                              }
                              className="px-2.5 py-1 text-xs font-black text-emerald-700 hover:bg-emerald-50"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex items-center justify-between p-2 rounded-xl bg-yellow-50/80 border border-yellow-300">
                            <span className="font-bold text-amber-950 flex items-center gap-1">
                              <span>🟨</span>
                              <span>Gelbe Karte</span>
                            </span>
                            <div className="inline-flex items-center rounded-lg border border-yellow-400 bg-white overflow-hidden">
                              <button
                                type="button"
                                onClick={() =>
                                  setPlayerActionModal((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          ratingYellowCards: Math.max(0, (prev.ratingYellowCards || 0) - 1),
                                        }
                                      : null
                                  )
                                }
                                className="px-2 py-0.5 text-xs font-black text-slate-700 hover:bg-slate-100"
                              >
                                −
                              </button>
                              <span className="px-2 py-0.5 text-xs font-mono font-black text-amber-950 tabular-nums border-x border-yellow-300">
                                {playerActionModal.ratingYellowCards || 0}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPlayerActionModal((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          ratingYellowCards: Math.min(2, (prev.ratingYellowCards || 0) + 1),
                                        }
                                      : null
                                  )
                                }
                                className="px-2 py-0.5 text-xs font-black text-amber-800 hover:bg-yellow-50"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center justify-between p-2 rounded-xl bg-rose-50/80 border border-rose-300">
                            <span className="font-bold text-rose-950 flex items-center gap-1">
                              <span>🟥</span>
                              <span>Rote Karte</span>
                            </span>
                            <div className="inline-flex items-center rounded-lg border border-rose-400 bg-white overflow-hidden">
                              <button
                                type="button"
                                onClick={() =>
                                  setPlayerActionModal((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          ratingRedCards: Math.max(0, (prev.ratingRedCards || 0) - 1),
                                        }
                                      : null
                                  )
                                }
                                className="px-2 py-0.5 text-xs font-black text-slate-700 hover:bg-slate-100"
                              >
                                −
                              </button>
                              <span className="px-2 py-0.5 text-xs font-mono font-black text-rose-950 tabular-nums border-x border-rose-300">
                                {playerActionModal.ratingRedCards || 0}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPlayerActionModal((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          ratingRedCards: Math.min(1, (prev.ratingRedCards || 0) + 1),
                                        }
                                      : null
                                  )
                                }
                                className="px-2 py-0.5 text-xs font-black text-rose-700 hover:bg-rose-50"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Note for coach & team */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Persönliche Notiz / Bemerkung an den Trainer
                </label>
                <textarea
                  rows={2}
                  value={playerActionModal.note}
                  onChange={(e) =>
                    setPlayerActionModal((prev) => (prev ? { ...prev, note: e.target.value } : null))
                  }
                  placeholder="z.B. Komme 10 Min. später wegen Nachhilfe oder fahre direkt nach Solingen..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs focus:ring-1 focus:ring-red-500"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                {!isAddingNewAttendeeForEvent && isAdmin ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (onResetPlayerEventEntry) {
                        onResetPlayerEventEntry(playerActionModal.eventId, playerActionModal.playerId);
                      } else {
                        setPlayerActionModal((prev) =>
                          prev
                            ? {
                                ...prev,
                                status: 'offen',
                                reason: '',
                                note: '',
                                ratingScore: 0,
                                ratingGoals: 0,
                                ratingYellowCards: 0,
                                ratingRedCards: 0,
                              }
                            : null
                        );
                        return;
                      }
                      setPlayerActionModal(null);
                    }}
                    className="px-3 py-2 font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl flex items-center gap-1 text-xs"
                    title="Status auf Offen zurücksetzen & Bewertung löschen"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Zurücksetzen</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPlayerActionModal(null)}
                    className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const targetPlayer = isAddingNewAttendeeForEvent
                        ? selectedPlayerToRegister
                        : playerActionModal.playerName;
                      const rosterMatch = squadRoster.find(
                        (r) => r.firstName.toLowerCase() === targetPlayer.toLowerCase()
                      );
                      const targetPlayerId =
                        rosterMatch?.id || playerActionModal.playerId || `p-${targetPlayer.toLowerCase()}`;
                      const targetEventObj = events.find((ev) => ev.id === playerActionModal.eventId);

                      if (isAdmin && onSaveEventAttendanceAndRatings && targetEventObj) {
                        const nextRatings = { ...(targetEventObj.performanceRatings || {}) };
                        const goalsVal = Math.max(0, Math.floor(playerActionModal.ratingGoals || 0));
                        const yellowVal = Math.max(0, Math.floor(playerActionModal.ratingYellowCards || 0));
                        const redVal = Math.max(0, Math.floor(playerActionModal.ratingRedCards || 0));
                        if (playerActionModal.ratingScore > 0 || goalsVal > 0 || yellowVal > 0 || redVal > 0) {
                          nextRatings[targetPlayerId] = {
                            score: playerActionModal.ratingScore,
                            ...(goalsVal > 0 ? { goals: goalsVal } : {}),
                            ...(yellowVal > 0 ? { yellowCards: yellowVal } : {}),
                            ...(redVal > 0 ? { redCards: redVal } : {}),
                            ...(playerActionModal.note.trim() ? { note: playerActionModal.note.trim() } : {}),
                            updatedAt: new Date().toISOString(),
                          };
                        } else {
                          delete nextRatings[targetPlayerId];
                        }
                        onSaveEventAttendanceAndRatings(
                          playerActionModal.eventId,
                          {
                            [targetPlayerId]: {
                              status: playerActionModal.status,
                              reason: playerActionModal.reason || undefined,
                              note: playerActionModal.note || undefined,
                            },
                          },
                          nextRatings,
                          false
                        );
                      } else {
                        onUpdateRSVP(
                          playerActionModal.eventId,
                          targetPlayerId,
                          rosterMatch?.firstName || targetPlayer,
                          playerActionModal.status,
                          playerActionModal.reason || undefined,
                          playerActionModal.note || undefined
                        );
                      }
                      setPlayerActionModal(null);
                    }}
                    className="px-5 py-2 font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-xs"
                  >
                    Speichern ✓
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reason Modal for Direct Decline Button (Zu-/Absage & Notiz · 1-Click Grund + Auto-Close) */}
      {activeReasonModalEventId && (() => {
        const modalEvent = events.find((ev) => ev.id === activeReasonModalEventId);
        const modalPool = selectableSquadRoster;
        const resolvedDeclinePlayer =
          modalPool.find((r) => r.firstName.toLowerCase() === declinePlayerName.toLowerCase()) ||
          modalPool[0];
        const modalCutoffLocked =
          Boolean(
            isRestrictedMember &&
              modalEvent &&
              modalEvent.type === 'training' &&
              getTrainingCutoffInfo(modalEvent, absageCutoffHours).isLocked
          );

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white border border-slate-200 rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <h3 className="text-base font-black text-slate-900">Zu-/Absage &amp; Notiz</h3>
                <button
                  type="button"
                  onClick={() => setActiveReasonModalEventId(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-500">
                Wähle den Grund aus — die Absage wird direkt gespeichert und das Fenster schließt automatisch.
              </p>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {accountType === 'eltern' && isRestrictedMember ? 'Mein Kind:' : 'Spieler:'}
                  </label>
                  {isRestrictedMember && modalPool.length <= 1 ? (
                    <div className="w-full bg-slate-100 border border-slate-200 rounded-xl p-2 text-slate-900 text-xs font-black flex items-center justify-between">
                      <span>{resolvedDeclinePlayer?.label || 'Kein Spieler verknüpft'}</span>
                      <Lock className="w-3.5 h-3.5 text-slate-500" />
                    </div>
                  ) : (
                    <select
                      value={resolvedDeclinePlayer?.firstName || declinePlayerName}
                      onChange={(e) => setDeclinePlayerName(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-slate-900 text-xs font-bold"
                    >
                      {modalPool.map((pl) => (
                        <option key={pl.id} value={pl.firstName}>
                          {pl.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Notiz an Trainer (optional):</label>
                  <input
                    type="text"
                    value={declineNote}
                    onChange={(e) => setDeclineNote(e.target.value)}
                    placeholder="z.B. Arzttermin um 18 Uhr..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-slate-900 text-xs"
                  />
                </div>

                {modalCutoffLocked ? (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>
                      Absage-Frist abgelaufen (nur bis {absageCutoffHours} Std. vor Training möglich).
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1.5 pt-1">
                    <label className="block font-bold text-slate-700">Grund auswählen (speichert sofort):</label>
                    {getAbsageReasonsForEvent(
                      events.find((ev) => ev.id === activeReasonModalEventId)
                    ).map((reason) => (
                      <button
                        key={reason}
                        type="button"
                        disabled={!resolvedDeclinePlayer}
                        onClick={() => {
                          if (isReadOnlyGuest) {
                            setActiveReasonModalEventId(null);
                            onOpenLogin?.();
                            return;
                          }
                          if (!resolvedDeclinePlayer) return;
                          onUpdateRSVP(
                            activeReasonModalEventId,
                            resolvedDeclinePlayer.id,
                            resolvedDeclinePlayer.firstName,
                            'abgesagt',
                            reason,
                            declineNote.trim() || undefined
                          );
                          setDeclineNote('');
                          setActiveReasonModalEventId(null);
                        }}
                        className="w-full text-left p-2.5 rounded-xl bg-slate-50 hover:bg-rose-50 hover:text-rose-700 border border-slate-200 font-bold transition-colors disabled:opacity-50"
                      >
                        {reason}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setActiveReasonModalEventId(null)}
                className="w-full py-2 text-slate-500 hover:text-slate-800 text-xs font-bold"
              >
                Abbrechen
              </button>
            </div>
          </div>
        );
      })()}

      {/* Unified Attendance & Performance Rating Modal (Dabei/Fehlt/Unsicher + 1–10 Bewertung per player) */}
      {attendanceModalEventId && (() => {
        const targetEvent = events.find((e) => e.id === attendanceModalEventId);
        if (!targetEvent) return null;

        const rosterList = squadRoster.map((pl) => {
          const pObj = players.find((p) => p.id === pl.id);
          const entry = draftAttendance[pl.id] || {
            status: 'zugesagt' as RSVPStatus,
            reason: '',
            note: '',
          };
          const resolvedStatus: RSVPStatus =
            entry.status && entry.status !== 'offen' ? entry.status : 'zugesagt';
          return {
            ...pl,
            number: pObj?.number,
            position: pObj?.position,
            status: resolvedStatus,
            reason: entry.reason || '',
            note: entry.note || '',
            score: draftRatings[pl.id]?.score || 0,
            goals: draftRatings[pl.id]?.goals || 0,
            yellowCards: draftRatings[pl.id]?.yellowCards || 0,
            redCards: draftRatings[pl.id]?.redCards || 0,
            ratingNote: draftRatings[pl.id]?.note || '',
          };
        });

        const dabeiCount = rosterList.filter((r) => r.status === 'zugesagt').length;
        const unsicherCount = rosterList.filter((r) => r.status === 'unsicher').length;
        const unentschuldigtCount = rosterList.filter(
          (r) => r.status === 'abgesagt' && r.reason === 'Unentschuldigt'
        ).length;
        const nichtNominiertCount = rosterList.filter(
          (r) => r.status === 'abgesagt' && r.reason === 'Nicht nominiert'
        ).length;
        const fehltCount = rosterList.filter((r) => r.status === 'abgesagt').length;

        const ratedScores = Object.values(draftRatings)
          .map((r) => r?.score)
          .filter((s): s is number => typeof s === 'number' && s > 0);
        const totalMatchGoals = Object.values(draftRatings).reduce(
          (sum, r) => sum + (typeof r?.goals === 'number' && r.goals > 0 ? Math.floor(r.goals) : 0),
          0
        );
        const avgScore =
          ratedScores.length > 0
            ? (ratedScores.reduce((a, b) => a + b, 0) / ratedScores.length).toFixed(1)
            : '–';

        const visibleRoster =
          attendanceFilterMode === 'all'
            ? rosterList
            : attendanceFilterMode === 'unentschuldigt'
            ? rosterList.filter((r) => r.status === 'abgesagt' && r.reason === 'Unentschuldigt')
            : attendanceFilterMode === 'nicht_nominiert'
            ? rosterList.filter((r) => r.status === 'abgesagt' && r.reason === 'Nicht nominiert')
            : rosterList.filter((r) => r.status === attendanceFilterMode);

        const isTraining = targetEvent.type === 'training';

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
              {/* Modal Header */}
              <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Users className="w-5 h-5 text-emerald-600" />
                    <h3 className="text-base sm:text-lg font-black text-slate-900">
                      {isTraining ? 'Training: Teilnahme & Bewertung' : 'Spiel: Teilnahme, Bewertung & Tore'}
                    </h3>
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-300 tabular-nums">
                      {dabeiCount} Dabei · {unsicherCount} Unsicher · {fehltCount} Fehlt
                    </span>
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 tabular-nums">
                      Ø {avgScore} ({ratedScores.length}/{rosterList.length} Noten)
                    </span>
                    {!isTraining && (
                      <span className="text-[11px] font-mono font-black px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-900 border border-emerald-300 tabular-nums">
                        ⚽ {totalMatchGoals} {totalMatchGoals === 1 ? 'Tor' : 'Tore'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1 font-medium">
                    {targetEvent.title} · {formatDateGerman(targetEvent.date)} ({targetEvent.time} Uhr)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setAttendanceModalEventId(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Filter & Quick Tools Bar */}
              <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white text-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setAttendanceFilterMode('all')}
                    className={`px-3 py-1 rounded-xl font-bold transition-colors whitespace-nowrap ${
                      attendanceFilterMode === 'all'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Alle ({rosterList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttendanceFilterMode('zugesagt')}
                    className={`px-3 py-1 rounded-xl font-bold transition-colors whitespace-nowrap ${
                      attendanceFilterMode === 'zugesagt'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Dabei ({dabeiCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttendanceFilterMode('unsicher')}
                    className={`px-3 py-1 rounded-xl font-bold transition-colors whitespace-nowrap ${
                      attendanceFilterMode === 'unsicher'
                        ? 'bg-amber-500 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Unsicher ({unsicherCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttendanceFilterMode('abgesagt')}
                    className={`px-3 py-1 rounded-xl font-bold transition-colors whitespace-nowrap ${
                      attendanceFilterMode === 'abgesagt'
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Fehlt ({fehltCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttendanceFilterMode('unentschuldigt')}
                    className={`px-3 py-1 rounded-xl font-bold transition-colors whitespace-nowrap ${
                      attendanceFilterMode === 'unentschuldigt'
                        ? 'bg-rose-800 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Unentschuldigt ({unentschuldigtCount})
                  </button>
                  {!isTraining && (
                    <button
                      type="button"
                      onClick={() => setAttendanceFilterMode('nicht_nominiert')}
                      className={`px-3 py-1 rounded-xl font-bold transition-colors whitespace-nowrap ${
                        attendanceFilterMode === 'nicht_nominiert'
                          ? 'bg-slate-800 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Nicht nominiert ({nichtNominiertCount})
                    </button>
                  )}
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setDraftRatings((prev) => {
                          const next = { ...prev };
                          for (const r of rosterList) {
                            if (r.status === 'zugesagt' && (!next[r.id] || !next[r.id].score)) {
                              next[r.id] = {
                                score: 8,
                                note: next[r.id]?.note || '',
                                updatedAt: new Date().toISOString(),
                              };
                            }
                          }
                          return next;
                        });
                      }}
                      className="px-2.5 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[11px] whitespace-nowrap"
                    >
                      Dabei mit 8/10 vorbelegen
                    </button>
                  </div>
                )}
              </div>

              {/* Players Attendance + Individual Rating Selection List */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
                {visibleRoster.length === 0 ? (
                  <div className="text-center py-8 text-xs text-slate-500">
                    Keine Spieler in dieser Kategorie.
                  </div>
                ) : (
                  visibleRoster.map((pl) => {
                    const isDabei = pl.status === 'zugesagt';
                    const isUnsicher = pl.status === 'unsicher';
                    const isFehlt = pl.status === 'abgesagt';

                    return (
                      <div
                        key={pl.id}
                        className="p-3 rounded-2xl border border-slate-200 bg-slate-50/80 space-y-2"
                      >
                        {/* Top Line: Player Info + Attendance Toggle Buttons */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-[160px]">
                            {pl.number !== undefined && (
                              <span className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 font-mono font-black text-xs text-red-600 tabular-nums shrink-0">
                                #{pl.number}
                              </span>
                            )}
                            <div className="min-w-0 flex items-center gap-2">
                              <span className="text-xs font-black text-slate-900 truncate">
                                {pl.firstName}
                              </span>
                              {pl.position && (
                                <span className="text-[10px] text-slate-500 font-medium hidden sm:inline">
                                  · {pl.position}
                                </span>
                              )}
                              {pl.score > 0 && (
                                <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 tabular-nums">
                                  Note {pl.score}/10
                                </span>
                              )}
                              {!isTraining && pl.goals > 0 && (
                                <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 tabular-nums">
                                  ⚽ {pl.goals}
                                </span>
                              )}
                              {!isTraining && pl.yellowCards > 0 && (
                                <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-yellow-100 text-amber-950 border border-yellow-400 tabular-nums">
                                  🟨 {pl.yellowCards}
                                </span>
                              )}
                              {!isTraining && pl.redCards > 0 && (
                                <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-400 tabular-nums">
                                  🟥 {pl.redCards}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() =>
                                setDraftAttendance((prev) => ({
                                  ...prev,
                                  [pl.id]: { ...prev[pl.id], status: 'zugesagt', reason: '' },
                                }))
                              }
                              className={`px-2.5 py-1.5 rounded-xl font-bold text-[11px] flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                                isDabei
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : 'bg-white hover:bg-emerald-50 text-slate-700 border border-slate-200'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Dabei</span>
                            </button>

                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() =>
                                setDraftAttendance((prev) => ({
                                  ...prev,
                                  [pl.id]: { ...prev[pl.id], status: 'unsicher' },
                                }))
                              }
                              className={`px-2.5 py-1.5 rounded-xl font-bold text-[11px] flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                                isUnsicher
                                  ? 'bg-amber-500 text-white shadow-xs'
                                  : 'bg-white hover:bg-amber-50 text-slate-700 border border-slate-200'
                              }`}
                            >
                              <AlertCircle className="w-3.5 h-3.5" />
                              <span>Unsicher</span>
                            </button>

                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() =>
                                setDraftAttendance((prev) => ({
                                  ...prev,
                                  [pl.id]: {
                                    ...prev[pl.id],
                                    status: 'abgesagt',
                                    reason:
                                      prev[pl.id]?.reason === 'Unentschuldigt' ||
                                      prev[pl.id]?.reason === 'Nicht nominiert'
                                        ? ''
                                        : prev[pl.id]?.reason || '',
                                  },
                                }))
                              }
                              className={`px-2.5 py-1.5 rounded-xl font-bold text-[11px] flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                                isFehlt &&
                                pl.reason !== 'Unentschuldigt' &&
                                (isTraining || pl.reason !== 'Nicht nominiert')
                                  ? 'bg-rose-600 text-white shadow-xs'
                                  : 'bg-white hover:bg-rose-50 text-slate-700 border border-slate-200'
                              }`}
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Fehlt</span>
                            </button>

                            {!isTraining && (
                              <button
                                type="button"
                                disabled={!isAdmin}
                                onClick={() =>
                                  setDraftAttendance((prev) => ({
                                    ...prev,
                                    [pl.id]: {
                                      ...prev[pl.id],
                                      status: 'abgesagt',
                                      reason: 'Nicht nominiert',
                                    },
                                  }))
                                }
                                className={`px-2.5 py-1.5 rounded-xl font-bold text-[11px] flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                                  isFehlt && pl.reason === 'Nicht nominiert'
                                    ? 'bg-slate-800 text-white shadow-xs'
                                    : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                                }`}
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>Nicht nominiert</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() =>
                                setDraftAttendance((prev) => ({
                                  ...prev,
                                  [pl.id]: {
                                    ...prev[pl.id],
                                    status: 'abgesagt',
                                    reason: 'Unentschuldigt',
                                  },
                                }))
                              }
                              className={`px-2.5 py-1.5 rounded-xl font-bold text-[11px] flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                                isFehlt && pl.reason === 'Unentschuldigt'
                                  ? 'bg-rose-800 text-white shadow-xs'
                                  : 'bg-white hover:bg-rose-50 text-slate-700 border border-slate-200'
                              }`}
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>Unentschuldigt</span>
                            </button>
                          </div>
                        </div>

                        {/* Bottom Line: Individual 1–10 Bewertung + Tore (bei Spielen) + Grund/Notiz */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider flex items-center gap-1 mr-0.5">
                              <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                              <span>Bewertung:</span>
                            </span>
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                              const isSelected = pl.score === val;
                              return (
                                <button
                                  key={val}
                                  type="button"
                                  disabled={!isAdmin}
                                  onClick={() => {
                                    setDraftRatings((prev) => {
                                      const next = { ...prev };
                                      const existingGoals = prev[pl.id]?.goals || 0;
                                      const existingYellow = prev[pl.id]?.yellowCards || 0;
                                      const existingRed = prev[pl.id]?.redCards || 0;
                                      if (isSelected) {
                                        if (existingGoals > 0 || existingYellow > 0 || existingRed > 0) {
                                          next[pl.id] = {
                                            ...prev[pl.id],
                                            score: 0,
                                            ...(existingGoals > 0 ? { goals: existingGoals } : {}),
                                            ...(existingYellow > 0 ? { yellowCards: existingYellow } : {}),
                                            ...(existingRed > 0 ? { redCards: existingRed } : {}),
                                            updatedAt: new Date().toISOString(),
                                          };
                                        } else {
                                          delete next[pl.id];
                                        }
                                      } else {
                                        next[pl.id] = {
                                          score: val,
                                          ...(existingGoals > 0 ? { goals: existingGoals } : {}),
                                          ...(existingYellow > 0 ? { yellowCards: existingYellow } : {}),
                                          ...(existingRed > 0 ? { redCards: existingRed } : {}),
                                          note: prev[pl.id]?.note || '',
                                          updatedAt: new Date().toISOString(),
                                        };
                                      }
                                      return next;
                                    });
                                  }}
                                  className={`w-6 h-6 rounded-lg font-mono font-black text-[11px] tabular-nums transition-all ${
                                    isSelected
                                      ? val >= 8
                                        ? 'bg-emerald-600 text-white shadow-xs'
                                        : val >= 5
                                        ? 'bg-amber-500 text-white shadow-xs'
                                        : 'bg-rose-600 text-white shadow-xs'
                                      : isAdmin
                                      ? 'bg-white hover:bg-slate-200 text-slate-700 border border-slate-200'
                                      : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                                  }`}
                                >
                                  {val}
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            {!isTraining && (
                              <>
                                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xl bg-emerald-50 border border-emerald-200 shrink-0">
                                  <span className="text-[10px] font-black text-emerald-900">⚽ Tore:</span>
                                  <button
                                    type="button"
                                    disabled={!isAdmin || pl.goals <= 0}
                                    onClick={() => {
                                      setDraftRatings((prev) => {
                                        const cur = prev[pl.id];
                                        const nextGoals = Math.max(0, (cur?.goals || 0) - 1);
                                        const next = { ...prev };
                                        if (
                                          (cur?.score || 0) === 0 &&
                                          nextGoals === 0 &&
                                          (cur?.yellowCards || 0) === 0 &&
                                          (cur?.redCards || 0) === 0 &&
                                          !cur?.note
                                        ) {
                                          delete next[pl.id];
                                        } else {
                                          next[pl.id] = {
                                            score: cur?.score || 0,
                                            ...(nextGoals > 0 ? { goals: nextGoals } : {}),
                                            ...(cur?.yellowCards ? { yellowCards: cur.yellowCards } : {}),
                                            ...(cur?.redCards ? { redCards: cur.redCards } : {}),
                                            ...(cur?.note ? { note: cur.note } : {}),
                                            updatedAt: new Date().toISOString(),
                                          };
                                        }
                                        return next;
                                      });
                                    }}
                                    className="w-5 h-5 rounded-md bg-white border border-emerald-200 text-slate-700 hover:bg-slate-100 font-black text-xs disabled:opacity-40"
                                  >
                                    −
                                  </button>
                                  <span className="w-5 text-center font-mono font-black text-xs text-emerald-900 tabular-nums">
                                    {pl.goals}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={!isAdmin}
                                    onClick={() => {
                                      setDraftRatings((prev) => {
                                        const cur = prev[pl.id];
                                        const nextGoals = Math.min(20, (cur?.goals || 0) + 1);
                                        return {
                                          ...prev,
                                          [pl.id]: {
                                            score: cur?.score || 0,
                                            goals: nextGoals,
                                            ...(cur?.yellowCards ? { yellowCards: cur.yellowCards } : {}),
                                            ...(cur?.redCards ? { redCards: cur.redCards } : {}),
                                            ...(cur?.note ? { note: cur.note } : {}),
                                            updatedAt: new Date().toISOString(),
                                          },
                                        };
                                      });
                                    }}
                                    className="w-5 h-5 rounded-md bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-100 font-black text-xs disabled:opacity-40"
                                  >
                                    +
                                  </button>
                                </div>

                                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xl bg-yellow-50 border border-yellow-300 shrink-0">
                                  <span className="text-[10px] font-black text-amber-950">🟨:</span>
                                  <button
                                    type="button"
                                    disabled={!isAdmin || pl.yellowCards <= 0}
                                    onClick={() => {
                                      setDraftRatings((prev) => {
                                        const cur = prev[pl.id];
                                        const nextY = Math.max(0, (cur?.yellowCards || 0) - 1);
                                        const next = { ...prev };
                                        if (
                                          (cur?.score || 0) === 0 &&
                                          (cur?.goals || 0) === 0 &&
                                          nextY === 0 &&
                                          (cur?.redCards || 0) === 0 &&
                                          !cur?.note
                                        ) {
                                          delete next[pl.id];
                                        } else {
                                          next[pl.id] = {
                                            score: cur?.score || 0,
                                            ...(cur?.goals ? { goals: cur.goals } : {}),
                                            ...(nextY > 0 ? { yellowCards: nextY } : {}),
                                            ...(cur?.redCards ? { redCards: cur.redCards } : {}),
                                            ...(cur?.note ? { note: cur.note } : {}),
                                            updatedAt: new Date().toISOString(),
                                          };
                                        }
                                        return next;
                                      });
                                    }}
                                    className="w-5 h-5 rounded-md bg-white border border-yellow-300 text-slate-700 hover:bg-slate-100 font-black text-xs disabled:opacity-40"
                                  >
                                    −
                                  </button>
                                  <span className="w-4 text-center font-mono font-black text-xs text-amber-950 tabular-nums">
                                    {pl.yellowCards}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={!isAdmin || pl.yellowCards >= 2}
                                    onClick={() => {
                                      setDraftRatings((prev) => {
                                        const cur = prev[pl.id];
                                        const nextY = Math.min(2, (cur?.yellowCards || 0) + 1);
                                        return {
                                          ...prev,
                                          [pl.id]: {
                                            score: cur?.score || 0,
                                            ...(cur?.goals ? { goals: cur.goals } : {}),
                                            yellowCards: nextY,
                                            ...(cur?.redCards ? { redCards: cur.redCards } : {}),
                                            ...(cur?.note ? { note: cur.note } : {}),
                                            updatedAt: new Date().toISOString(),
                                          },
                                        };
                                      });
                                    }}
                                    className="w-5 h-5 rounded-md bg-white border border-yellow-300 text-amber-800 hover:bg-yellow-100 font-black text-xs disabled:opacity-40"
                                  >
                                    +
                                  </button>
                                </div>

                                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xl bg-rose-50 border border-rose-300 shrink-0">
                                  <span className="text-[10px] font-black text-rose-950">🟥:</span>
                                  <button
                                    type="button"
                                    disabled={!isAdmin || pl.redCards <= 0}
                                    onClick={() => {
                                      setDraftRatings((prev) => {
                                        const cur = prev[pl.id];
                                        const nextR = Math.max(0, (cur?.redCards || 0) - 1);
                                        const next = { ...prev };
                                        if (
                                          (cur?.score || 0) === 0 &&
                                          (cur?.goals || 0) === 0 &&
                                          (cur?.yellowCards || 0) === 0 &&
                                          nextR === 0 &&
                                          !cur?.note
                                        ) {
                                          delete next[pl.id];
                                        } else {
                                          next[pl.id] = {
                                            score: cur?.score || 0,
                                            ...(cur?.goals ? { goals: cur.goals } : {}),
                                            ...(cur?.yellowCards ? { yellowCards: cur.yellowCards } : {}),
                                            ...(nextR > 0 ? { redCards: nextR } : {}),
                                            ...(cur?.note ? { note: cur.note } : {}),
                                            updatedAt: new Date().toISOString(),
                                          };
                                        }
                                        return next;
                                      });
                                    }}
                                    className="w-5 h-5 rounded-md bg-white border border-rose-300 text-slate-700 hover:bg-slate-100 font-black text-xs disabled:opacity-40"
                                  >
                                    −
                                  </button>
                                  <span className="w-4 text-center font-mono font-black text-xs text-rose-950 tabular-nums">
                                    {pl.redCards}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={!isAdmin || pl.redCards >= 1}
                                    onClick={() => {
                                      setDraftRatings((prev) => {
                                        const cur = prev[pl.id];
                                        const nextR = Math.min(1, (cur?.redCards || 0) + 1);
                                        return {
                                          ...prev,
                                          [pl.id]: {
                                            score: cur?.score || 0,
                                            ...(cur?.goals ? { goals: cur.goals } : {}),
                                            ...(cur?.yellowCards ? { yellowCards: cur.yellowCards } : {}),
                                            redCards: nextR,
                                            ...(cur?.note ? { note: cur.note } : {}),
                                            updatedAt: new Date().toISOString(),
                                          },
                                        };
                                      });
                                    }}
                                    className="w-5 h-5 rounded-md bg-white border border-rose-300 text-rose-700 hover:bg-rose-100 font-black text-xs disabled:opacity-40"
                                  >
                                    +
                                  </button>
                                </div>
                              </>
                            )}

                            {isFehlt && (() => {
                              const reasons = getAbsageReasonsForEvent(targetEvent);
                              return (
                                <select
                                  aria-label={`Absagegrund für ${pl.firstName}`}
                                  disabled={!isAdmin}
                                  value={pl.reason}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setDraftAttendance((prev) => ({
                                      ...prev,
                                      [pl.id]: {
                                        ...prev[pl.id],
                                        status: 'abgesagt',
                                        reason: val,
                                      },
                                    }));
                                  }}
                                  className="sm:w-36 bg-white border border-rose-200 rounded-xl px-2 py-1 text-[11px] font-bold text-slate-800 disabled:bg-slate-100"
                                >
                                  <option value="">Grund wählen...</option>
                                  {reasons.map((r) => (
                                    <option key={r} value={r}>
                                      {r}
                                    </option>
                                  ))}
                                  {pl.reason && !reasons.includes(pl.reason) && (
                                    <option value={pl.reason}>{pl.reason}</option>
                                  )}
                                </select>
                              );
                            })()}

                            <input
                              type="text"
                              disabled={!isAdmin}
                              value={isFehlt ? pl.reason : pl.ratingNote || pl.note}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (isFehlt) {
                                  setDraftAttendance((prev) => ({
                                    ...prev,
                                    [pl.id]: {
                                      ...prev[pl.id],
                                      status: prev[pl.id]?.status || 'abgesagt',
                                      reason: val,
                                    },
                                  }));
                                } else {
                                  setDraftAttendance((prev) => ({
                                    ...prev,
                                    [pl.id]: {
                                      ...prev[pl.id],
                                      status: prev[pl.id]?.status || 'offen',
                                      note: val,
                                    },
                                  }));
                                  setDraftRatings((prev) => ({
                                    ...prev,
                                    [pl.id]: {
                                      score: prev[pl.id]?.score || 0,
                                      ...(prev[pl.id]?.goals ? { goals: prev[pl.id].goals } : {}),
                                      ...(prev[pl.id]?.yellowCards ? { yellowCards: prev[pl.id].yellowCards } : {}),
                                      ...(prev[pl.id]?.redCards ? { redCards: prev[pl.id].redCards } : {}),
                                      note: val,
                                      updatedAt: new Date().toISOString(),
                                    },
                                  }));
                                }
                              }}
                              placeholder={isFehlt ? 'Absagegrund (z.B. Krank / Unentschuldigt)...' : 'Notiz / Trainer-Feedback...'}
                              className="sm:w-44 bg-white border border-slate-200 rounded-xl px-2.5 py-1 text-[11px] text-slate-800 placeholder:text-slate-400 disabled:bg-slate-100"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 font-medium">
                  {isTraining
                    ? 'Dabei/Fehlt/Unsicher & Noten (1–10) werden direkt gemeinsam gespeichert & im Kader angezeigt.'
                    : 'Teilnahme, Noten (1–10), Tore & Karten werden direkt gespeichert & in der Statistik angezeigt.'}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAttendanceModalEventId(null)}
                    className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-200 text-xs"
                  >
                    {isAdmin ? 'Abbrechen' : 'Schließen'}
                  </button>
                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-2">
                      {!targetEvent.isArchived && isTraining && onCancelTrainingEvent && (
                        <button
                          type="button"
                          onClick={() => {
                            onCancelTrainingEvent(targetEvent.id);
                            setAttendanceModalEventId(null);
                          }}
                          className="px-3.5 py-2 rounded-xl font-black text-white bg-slate-800 hover:bg-rose-700 text-xs shadow-sm flex items-center gap-1.5 whitespace-nowrap"
                          title="Training absagen & schließen (findet nicht statt)"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Absage</span>
                        </button>
                      )}
                      {!targetEvent.isArchived && onArchiveTrainingEvent && (
                        <button
                          type="button"
                          onClick={() => {
                            const cleanedRatings: Record<string, EventPerformanceRating> = {};
                            for (const [pid, val] of Object.entries(draftRatings)) {
                              const g = typeof val?.goals === 'number' && val.goals > 0 ? Math.floor(val.goals) : 0;
                              const y = typeof val?.yellowCards === 'number' && val.yellowCards > 0 ? Math.floor(val.yellowCards) : 0;
                              const r = typeof val?.redCards === 'number' && val.redCards > 0 ? Math.floor(val.redCards) : 0;
                              if (val && ((typeof val.score === 'number' && val.score > 0) || g > 0 || y > 0 || r > 0)) {
                                cleanedRatings[pid] = {
                                  score: val.score || 0,
                                  ...(g > 0 ? { goals: g } : {}),
                                  ...(y > 0 ? { yellowCards: y } : {}),
                                  ...(r > 0 ? { redCards: r } : {}),
                                  ...(val.note && val.note.trim() ? { note: val.note.trim() } : {}),
                                  updatedAt: val.updatedAt || new Date().toISOString(),
                                };
                              }
                            }
                            onArchiveTrainingEvent(targetEvent.id, draftAttendance, cleanedRatings);
                            setAttendanceModalEventId(null);
                          }}
                          className="px-4 py-2 rounded-xl font-black text-white bg-red-700 hover:bg-red-600 text-xs shadow-sm flex items-center gap-1.5"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Speichern &amp; ins Archiv ✓</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          const cleanedRatings: Record<string, EventPerformanceRating> = {};
                          for (const [pid, val] of Object.entries(draftRatings)) {
                            const g = typeof val?.goals === 'number' && val.goals > 0 ? Math.floor(val.goals) : 0;
                            const y = typeof val?.yellowCards === 'number' && val.yellowCards > 0 ? Math.floor(val.yellowCards) : 0;
                            const r = typeof val?.redCards === 'number' && val.redCards > 0 ? Math.floor(val.redCards) : 0;
                            if (val && ((typeof val.score === 'number' && val.score > 0) || g > 0 || y > 0 || r > 0)) {
                              cleanedRatings[pid] = {
                                score: val.score || 0,
                                ...(g > 0 ? { goals: g } : {}),
                                ...(y > 0 ? { yellowCards: y } : {}),
                                ...(r > 0 ? { redCards: r } : {}),
                                ...(val.note && val.note.trim() ? { note: val.note.trim() } : {}),
                                updatedAt: val.updatedAt || new Date().toISOString(),
                              };
                            }
                          }

                          if (onSaveEventAttendanceAndRatings) {
                            onSaveEventAttendanceAndRatings(
                              targetEvent.id,
                              draftAttendance,
                              cleanedRatings,
                              isTraining
                            );
                          } else if (onBatchUpdateRSVP && onSaveEventPerformanceRatings) {
                            onBatchUpdateRSVP(targetEvent.id, draftAttendance);
                            onSaveEventPerformanceRatings(targetEvent.id, cleanedRatings);
                          }
                          setAttendanceModalEventId(null);
                        }}
                        className="px-5 py-2 rounded-xl font-black text-white bg-red-600 hover:bg-red-500 text-xs shadow-sm flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Speichern ✓</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
