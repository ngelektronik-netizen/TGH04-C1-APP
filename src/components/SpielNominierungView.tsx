import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Player,
  TeamEvent,
  MatchNomination,
  UserRole,
  PlayerPosition,
  TaktikBoardConfig,
} from '../types/football';
import {
  computePlayerMatchTrainingStats,
  computePlayerCombinedPerformanceRating,
  formatStarRatingValue,
} from '../utils/playerStats';
import {
  Trophy,
  Users,
  CheckCircle2,
  Calendar,
  Clock,
  MapPin,
  Share2,
  Copy,
  Check,
  Save,
  Shield,
  Search,
  ArrowRight,
  ArrowLeft,
  X,
  AlertCircle,
  HelpCircle,
  GripVertical,
  ChevronUp,
  ChevronDown,
  Edit2,
  RotateCcw,
  Star,
} from 'lucide-react';

interface SpielNominierungViewProps {
  players: Player[];
  events: TeamEvent[];
  nominations: MatchNomination[];
  userRole: UserRole;
  currentUsername: string;
  onSaveNomination: (nomination: MatchNomination) => void;
  onUpdateEvent?: (eventId: string, updates: Partial<TeamEvent>) => void;
  onManualSave?: () => void;
  isManualSavedSuccess?: boolean;
  taktikConfig?: TaktikBoardConfig;
}

type DragSource = 'startelf' | 'bank' | 'pool';

interface DragItem {
  source: DragSource;
  index: number;
  playerId: string;
}

export const SpielNominierungView: React.FC<SpielNominierungViewProps> = ({
  players,
  events,
  nominations,
  userRole,
  currentUsername,
  onSaveNomination,
  onUpdateEvent,
  onManualSave,
  isManualSavedSuccess,
  taktikConfig,
}) => {
  const isAdmin = userRole === 'admin' || userRole === 'trainer' || userRole === 'admin2';

  // Only matches & tournaments (sorted chronologically by date & time)
  const matchEvents = useMemo(
    () =>
      events
        .filter((e) => e.type === 'spiel' || e.type === 'turnier')
        .sort((a, b) => {
          const d = a.date.localeCompare(b.date);
          if (d !== 0) return d;
          return (a.time || '').localeCompare(b.time || '');
        }),
    [events]
  );

  const defaultMatchEventId = useMemo(() => {
    const todayStr = new Date().toLocaleDateString('en-CA');
    const nextUpcoming = matchEvents.find((e) => !e.isCompleted && e.date >= todayStr);
    const anyUncompleted = matchEvents.find((e) => !e.isCompleted);
    return nextUpcoming?.id || anyUncompleted?.id || matchEvents[0]?.id || '';
  }, [matchEvents]);

  const [selectedEventId, setSelectedEventId] = useState<string>(defaultMatchEventId);

  useEffect(() => {
    if (!selectedEventId || !matchEvents.some((e) => e.id === selectedEventId)) {
      setSelectedEventId(defaultMatchEventId);
    }
  }, [matchEvents, selectedEventId, defaultMatchEventId]);

  const selectedEvent = matchEvents.find((e) => e.id === selectedEventId) || matchEvents[0];
  const validPlayerIds = useMemo(() => new Set(players.map((p) => p.id)), [players]);

  const taktikLineup = useMemo(() => {
    if (!taktikConfig || !Array.isArray(taktikConfig.positions)) {
      return { startingElevenIds: [] as string[], substituteIds: [] as string[] };
    }
    const startIds: string[] = [];
    const seenStart = new Set<string>();
    for (const pos of taktikConfig.positions) {
      const pid = pos.assignedPlayerId;
      if (pid && validPlayerIds.has(pid) && !seenStart.has(pid)) {
        seenStart.add(pid);
        startIds.push(pid);
        if (startIds.length >= 11) break;
      }
    }
    const subIds: string[] = [];
    const seenSub = new Set<string>();
    if (Array.isArray(taktikConfig.substitutePlayerIds)) {
      for (const pid of taktikConfig.substitutePlayerIds) {
        if (pid && validPlayerIds.has(pid) && !seenStart.has(pid) && !seenSub.has(pid)) {
          seenSub.add(pid);
          subIds.push(pid);
          if (subIds.length >= 5) break;
        }
      }
    }
    return { startingElevenIds: startIds, substituteIds: subIds };
  }, [taktikConfig, validPlayerIds]);

  const savedNomination = useMemo(
    () => nominations.find((n) => n.eventId === selectedEvent?.id) || null,
    [nominations, selectedEvent?.id]
  );

  const activeNomination = useMemo(() => {
    const isEmptyDraft =
      savedNomination &&
      savedNomination.status === 'Entwurf' &&
      savedNomination.startingElevenIds.length === 0 &&
      savedNomination.substituteIds.length === 0;
    if (savedNomination && !isEmptyDraft) return savedNomination;
    return {
      eventId: selectedEvent?.id || '',
      matchTitle: selectedEvent?.title || '',
      matchDate: selectedEvent?.date || '',
      opponent: selectedEvent?.opponent || '',
      startingElevenIds: taktikLineup.startingElevenIds,
      substituteIds: taktikLineup.substituteIds,
      status: savedNomination?.status || ('Entwurf' as const),
      notes: savedNomination?.notes || 'Offizieller Spieltagskader TG Hilgen 04 C1.',
    };
  }, [savedNomination, selectedEvent?.id, selectedEvent?.title, selectedEvent?.date, selectedEvent?.opponent, taktikLineup]);

  const [startingEleven, setStartingEleven] = useState<string[]>(
    activeNomination.startingElevenIds.filter((id) => validPlayerIds.has(id))
  );
  const [substitutes, setSubstitutes] = useState<string[]>(
    activeNomination.substituteIds.filter((id) => validPlayerIds.has(id))
  );
  const [notes, setNotes] = useState<string>(activeNomination.notes || '');
  const [copied, setCopied] = useState(false);
  const [isNominationSavedSuccess, setIsNominationSavedSuccess] = useState(false);
  const [warningBanner, setWarningBanner] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const lastLoadedEventIdRef = useRef<string>(selectedEvent?.id || '');
  const lastSyncedSignatureRef = useRef<string>('');
  const lastLocalEditAtRef = useRef<number>(0);

  const markLocalEdit = () => {
    lastLocalEditAtRef.current = Date.now();
    setHasUnsavedChanges(true);
  };

  // Drag and drop & reorder state
  const [draggedItem, setDraggedItem] = useState<DragItem | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<{ section: DragSource; index: number } | null>(null);
  const [poolCustomOrder, setPoolCustomOrder] = useState<string[]>([]);

  // Filters for Right-Side Players Pool
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPosition, setFilterPosition] = useState<PlayerPosition | 'Alle' | 'Zugesagt' | 'Abgesagt'>('Alle');
  const [isEditingMatchMeta, setIsEditingMatchMeta] = useState(false);
  const [editMeetingTime, setEditMeetingTime] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editAddress, setEditAddress] = useState('');

  // Keep local state synchronized ONLY on event switch or genuine external cloud/server updates
  // when trainer is NOT actively arranging unsaved players in Startelf/Bank.
  useEffect(() => {
    const evId = selectedEvent?.id || '';
    const nextStart = activeNomination.startingElevenIds.filter((id) => validPlayerIds.has(id));
    const nextSubs = activeNomination.substituteIds.filter((id) => validPlayerIds.has(id));
    const nextNotes = activeNomination.notes || '';
    const nextSig = JSON.stringify({ s: nextStart, b: nextSubs, n: nextNotes });
    const eventSwitched = evId !== lastLoadedEventIdRef.current;

    if (eventSwitched) {
      lastLoadedEventIdRef.current = evId;
      lastSyncedSignatureRef.current = nextSig;
      setStartingEleven(nextStart);
      setSubstitutes(nextSubs);
      setNotes(nextNotes);
      setHasUnsavedChanges(false);
      setIsEditingMatchMeta(false);
      return;
    }

    // Ignore background polling updates while user has unsaved drag/drop edits or just edited < 5s ago
    if (hasUnsavedChanges || Date.now() - lastLocalEditAtRef.current < 5000) {
      return;
    }

    if (nextSig !== lastSyncedSignatureRef.current && (savedNomination || taktikLineup.startingElevenIds.length > 0 || taktikLineup.substituteIds.length > 0)) {
      lastSyncedSignatureRef.current = nextSig;
      setStartingEleven(nextStart);
      setSubstitutes(nextSubs);
      setNotes(nextNotes);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEvent?.id, savedNomination, activeNomination, hasUnsavedChanges]);

  useEffect(() => {
    if (!isEditingMatchMeta && selectedEvent) {
      setEditMeetingTime(selectedEvent.meetingTime || '');
      setEditLocation(selectedEvent.location || '');
      setEditAddress(selectedEvent.address || '');
    }
  }, [
    isEditingMatchMeta,
    selectedEvent?.id,
    selectedEvent?.meetingTime,
    selectedEvent?.location,
    selectedEvent?.address,
  ]);

  useEffect(() => {
    setStartingEleven((prev) => {
      const next = prev.filter((id) => validPlayerIds.has(id));
      return next.length === prev.length ? prev : next;
    });
    setSubstitutes((prev) => {
      const next = prev.filter((id) => validPlayerIds.has(id));
      return next.length === prev.length ? prev : next;
    });
    setPoolCustomOrder((prev) => {
      const next = prev.filter((id) => validPlayerIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [validPlayerIds]);

  const flushDraftToParentRef = useRef<() => void>(() => {});
  flushDraftToParentRef.current = () => {
    if (!isAdmin || !selectedEvent) return;
    const hasMetaChange =
      isEditingMatchMeta &&
      Boolean(onUpdateEvent) &&
      ((editMeetingTime.trim() || undefined) !== selectedEvent.meetingTime ||
        (editLocation.trim() || selectedEvent.location) !== selectedEvent.location ||
        editAddress.trim() !== (selectedEvent.address || ''));

    if (!hasUnsavedChanges && !hasMetaChange) return;

    lastLocalEditAtRef.current = Date.now();
    if (isEditingMatchMeta && onUpdateEvent) {
      const nextMeeting = editMeetingTime.trim() || undefined;
      const nextLoc = editLocation.trim() || selectedEvent.location;
      const nextAddr = editAddress.trim();
      if (
        nextMeeting !== selectedEvent.meetingTime ||
        nextLoc !== selectedEvent.location ||
        nextAddr !== (selectedEvent.address || '')
      ) {
        onUpdateEvent(selectedEvent.id, {
          meetingTime: nextMeeting,
          location: nextLoc,
          address: nextAddr,
        });
      }
      setIsEditingMatchMeta(false);
    }

    if (hasUnsavedChanges) {
      const nextSig = JSON.stringify({ s: startingEleven, b: substitutes, n: notes.trim() });
      lastSyncedSignatureRef.current = nextSig;
      setHasUnsavedChanges(false);
      onSaveNomination({
        eventId: selectedEvent.id,
        matchTitle: selectedEvent.title,
        matchDate: selectedEvent.date,
        opponent: selectedEvent.opponent || selectedEvent.title,
        startingElevenIds: startingEleven,
        substituteIds: substitutes,
        status: 'Veröffentlicht',
        notes: notes.trim(),
        publishedAt:
          new Date().toLocaleDateString('de-DE', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }) + ' Uhr',
      });
    }
  };

  useEffect(() => {
    const onFlushDrafts = () => {
      flushDraftToParentRef.current();
    };
    window.addEventListener('tgh04-flush-pending-drafts', onFlushDrafts);
    return () => window.removeEventListener('tgh04-flush-pending-drafts', onFlushDrafts);
  }, []);

  const handleSelectEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    setWarningBanner(null);
  };

  // Reorder functions
  const moveStartelfItem = (fromIdx: number, toIdx: number) => {
    if (!isAdmin) return;
    if (toIdx < 0 || toIdx >= startingEleven.length) return;
    markLocalEdit();
    setStartingEleven((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, item);
      return copy;
    });
  };

  const moveBankItem = (fromIdx: number, toIdx: number) => {
    if (!isAdmin) return;
    if (toIdx < 0 || toIdx >= substitutes.length) return;
    markLocalEdit();
    setSubstitutes((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, item);
      return copy;
    });
  };

  const movePoolItem = (fromIdx: number, toIdx: number) => {
    if (!isAdmin) return;
    const currentPoolIds = filteredPoolPlayers.map((p) => p.id);
    if (toIdx < 0 || toIdx >= currentPoolIds.length) return;
    const copy = [...currentPoolIds];
    const [item] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, item);
    setPoolCustomOrder(copy);
  };

  // Drag and drop events
  const handleDragStart = (e: React.DragEvent, source: DragSource, index: number, playerId: string) => {
    if (!isAdmin) return;
    setDraggedItem({ source, index, playerId });
    e.dataTransfer.setData('text/plain', playerId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, section: DragSource, index: number) => {
    if (!isAdmin) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverTarget?.section !== section || dragOverTarget?.index !== index) {
      setDragOverTarget({ section, index });
    }
  };

  const handleDragEnd = () => {
    setDraggedItem(null);
    setDragOverTarget(null);
  };

  const handleDrop = (e: React.DragEvent, targetSection: DragSource, targetIndex: number) => {
    if (!isAdmin) return;
    e.preventDefault();
    if (!draggedItem) return;

    const { source, index: sourceIndex, playerId } = draggedItem;

    if (source === targetSection) {
      if (source === 'startelf') {
        moveStartelfItem(sourceIndex, targetIndex);
      } else if (source === 'bank') {
        moveBankItem(sourceIndex, targetIndex);
      } else if (source === 'pool') {
        movePoolItem(sourceIndex, targetIndex);
      }
      handleDragEnd();
      return;
    }

    // Moving across sections
    markLocalEdit();
    if (source === 'startelf') {
      setStartingEleven((prev) => prev.filter((id) => id !== playerId));
    } else if (source === 'bank') {
      setSubstitutes((prev) => prev.filter((id) => id !== playerId));
    }

    if (targetSection === 'startelf') {
      setSubstitutes((prev) => prev.filter((id) => id !== playerId));
      setStartingEleven((prev) => {
        const copy = prev.filter((id) => id !== playerId);
        const insertAt = Math.min(targetIndex, copy.length);
        copy.splice(insertAt, 0, playerId);
        return copy.slice(0, 11);
      });
    } else if (targetSection === 'bank') {
      setStartingEleven((prev) => prev.filter((id) => id !== playerId));
      setSubstitutes((prev) => {
        const copy = prev.filter((id) => id !== playerId);
        const insertAt = Math.min(targetIndex, copy.length);
        copy.splice(insertAt, 0, playerId);
        return copy;
      });
    } else if (targetSection === 'pool') {
      setStartingEleven((prev) => prev.filter((id) => id !== playerId));
      setSubstitutes((prev) => prev.filter((id) => id !== playerId));
    }

    handleDragEnd();
  };

  // Move player from right pool to Starting Eleven (Left)
  const moveToStartingEleven = (playerId: string) => {
    if (!isAdmin) return;
    if (startingEleven.includes(playerId)) return;
    if (startingEleven.length >= 11) {
      setWarningBanner('Die Startelf darf maximal 11 Spieler umfassen! Entferne zuerst einen Spieler aus der Startelf.');
      setTimeout(() => setWarningBanner(null), 4000);
      return;
    }
    const targetPlayer = players.find((p) => p.id === playerId);
    const targetRsvp = targetPlayer ? getPlayerRsvp(targetPlayer) : undefined;
    if (targetRsvp?.status === 'abgesagt') {
      setWarningBanner(
        `⚠️ Hinweis: #${targetPlayer?.number} ${targetPlayer?.firstName} hat für dieses Spiel abgesagt (${targetRsvp.reason || 'Absage'})!`
      );
    } else if (targetPlayer && (targetPlayer.status === 'Verletzt' || targetPlayer.status === 'Abwesend')) {
      setWarningBanner(
        `⚠️ Hinweis: #${targetPlayer.number} ${targetPlayer.firstName} ist aktuell als "${targetPlayer.status}" markiert!`
      );
    } else {
      setWarningBanner(null);
    }
    markLocalEdit();
    setSubstitutes((prev) => prev.filter((id) => id !== playerId));
    setStartingEleven((prev) => [...prev, playerId]);
  };

  // Move player from right pool to Substitutes (Left)
  const moveToSubstitutes = (playerId: string) => {
    if (!isAdmin) return;
    if (substitutes.includes(playerId)) return;
    const targetPlayer = players.find((p) => p.id === playerId);
    const targetRsvp = targetPlayer ? getPlayerRsvp(targetPlayer) : undefined;
    if (targetRsvp?.status === 'abgesagt') {
      setWarningBanner(
        `⚠️ Hinweis: #${targetPlayer?.number} ${targetPlayer?.firstName} hat für dieses Spiel abgesagt (${targetRsvp.reason || 'Absage'})!`
      );
    } else if (targetPlayer && (targetPlayer.status === 'Verletzt' || targetPlayer.status === 'Abwesend')) {
      setWarningBanner(
        `⚠️ Hinweis: #${targetPlayer.number} ${targetPlayer.firstName} ist aktuell als "${targetPlayer.status}" markiert!`
      );
    }
    markLocalEdit();
    setStartingEleven((prev) => prev.filter((id) => id !== playerId));
    setSubstitutes((prev) => [...prev, playerId]);
  };

  // Remove player completely from nomination back to right pool
  const removeFromNomination = (playerId: string) => {
    if (!isAdmin) return;
    markLocalEdit();
    setStartingEleven((prev) => prev.filter((id) => id !== playerId));
    setSubstitutes((prev) => prev.filter((id) => id !== playerId));
  };

  // Empty Startelf & Ersatzbank completely back into Pool and save empty nomination so fallback never refills it
  const handleEmptyAll = () => {
    if (!isAdmin || !selectedEvent) return;
    lastLocalEditAtRef.current = Date.now();
    setStartingEleven([]);
    setSubstitutes([]);
    setHasUnsavedChanges(false);
    setWarningBanner(null);
    const emptySig = JSON.stringify({ s: [], b: [], n: notes.trim() });
    lastSyncedSignatureRef.current = emptySig;
    onSaveNomination({
      eventId: selectedEvent.id,
      matchTitle: selectedEvent.title,
      matchDate: selectedEvent.date,
      opponent: selectedEvent.opponent || selectedEvent.title,
      startingElevenIds: [],
      substituteIds: [],
      status: 'Veröffentlicht',
      notes: notes.trim(),
      publishedAt:
        new Date().toLocaleDateString('de-DE', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }) + ' Uhr',
    });
    if (onManualSave) onManualSave();
  };

  const handleSave = () => {
    if (!selectedEvent) return;
    lastLocalEditAtRef.current = Date.now();
    if (isAdmin && onUpdateEvent && isEditingMatchMeta) {
      const nextMeeting = editMeetingTime.trim() || undefined;
      const nextLoc = editLocation.trim() || selectedEvent.location;
      const nextAddr = editAddress.trim();
      if (
        nextMeeting !== selectedEvent.meetingTime ||
        nextLoc !== selectedEvent.location ||
        nextAddr !== (selectedEvent.address || '')
      ) {
        onUpdateEvent(selectedEvent.id, {
          meetingTime: nextMeeting,
          location: nextLoc,
          address: nextAddr,
        });
      }
      setIsEditingMatchMeta(false);
    }
    const nextSig = JSON.stringify({ s: startingEleven, b: substitutes, n: notes.trim() });
    lastSyncedSignatureRef.current = nextSig;
    setHasUnsavedChanges(false);
    onSaveNomination({
      eventId: selectedEvent.id,
      matchTitle: selectedEvent.title,
      matchDate: selectedEvent.date,
      opponent: selectedEvent.opponent || selectedEvent.title,
      startingElevenIds: startingEleven,
      substituteIds: substitutes,
      status: 'Veröffentlicht',
      notes: notes.trim(),
      publishedAt: new Date().toLocaleDateString('de-DE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' Uhr',
    });
    setIsNominationSavedSuccess(true);
    if (onManualSave) onManualSave();
    setTimeout(() => setIsNominationSavedSuccess(false), 2500);
  };

  // WhatsApp share URL
  const whatsappShareUrl = useMemo(() => {
    if (!selectedEvent) return '#';

    const startelfNames = startingEleven
      .map((id, idx) => {
        const p = players.find((pl) => pl.id === id);
        return p ? `${idx + 1}. #${p.number} ${p.firstName} ${p.lastName} (${p.position})` : '';
      })
      .filter(Boolean)
      .join('\n');

    const bankNames = substitutes
      .map((id, idx) => {
        const p = players.find((pl) => pl.id === id);
        return p ? `${idx + 1}. #${p.number} ${p.firstName} ${p.lastName} (${p.position})` : '';
      })
      .filter(Boolean)
      .join('\n');

    const timeMatch = /(\d{1,2})[:.](\d{2})/.exec((selectedEvent.time || '').trim());
    const oneHourBeforeLabel = timeMatch
      ? (() => {
          const total = (Number(timeMatch[1]) * 60 + Number(timeMatch[2]) - 60 + 1440) % 1440;
          return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(
            2,
            '0'
          )} Uhr`;
        })()
      : '60 Min vor Anpfiff';
    const homeAwayText = selectedEvent.isHome ? '🏠 Heimspiel' : '🚌 Auswärtsspiel';

    const text = encodeURIComponent(
      `📋 KADER-NOMINIERUNG TG HILGEN 04 C1\n` +
      `Spiel: ${selectedEvent.title} (${homeAwayText})\n` +
      `Datum: ${selectedEvent.date} um ${selectedEvent.time} Uhr\n` +
      `Treffpunkt: ${selectedEvent.meetingTime || oneHourBeforeLabel}\n` +
      `Ort: ${selectedEvent.location}\n\n` +
      `STARTELF (11):\n${startelfNames}\n\n` +
      `ERSATZBANK (${substitutes.length}):\n${bankNames}\n\n` +
      `Hinweis: ${notes}\n` +
      `Bitte pünktlich sein! Auf geht's TG Hilgen 04! 🔴⚪`
    );

    return `https://wa.me/?text=${text}`;
  }, [selectedEvent, startingEleven, substitutes, players, notes]);

  const handleCopyList = () => {
    if (!selectedEvent) return;

    const startelfNames = startingEleven
      .map((id, idx) => {
        const p = players.find((pl) => pl.id === id);
        return p ? `${idx + 1}. #${p.number} ${p.firstName} ${p.lastName} (${p.position})` : '';
      })
      .filter(Boolean)
      .join('\n');

    const bankNames = substitutes
      .map((id, idx) => {
        const p = players.find((pl) => pl.id === id);
        return p ? `${idx + 1}. #${p.number} ${p.firstName} ${p.lastName} (${p.position})` : '';
      })
      .filter(Boolean)
      .join('\n');

    const timeMatch = /(\d{1,2})[:.](\d{2})/.exec((selectedEvent.time || '').trim());
    const oneHourBeforeLabel = timeMatch
      ? (() => {
          const total = (Number(timeMatch[1]) * 60 + Number(timeMatch[2]) - 60 + 1440) % 1440;
          return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(
            2,
            '0'
          )} Uhr`;
        })()
      : '60 Min vor Anpfiff';
    const homeAwayText = selectedEvent.isHome ? '🏠 Heimspiel' : '🚌 Auswärtsspiel';

    const text =
      `📋 KADER-NOMINIERUNG TG HILGEN 04 C1\n` +
      `Spiel: ${selectedEvent.title} (${homeAwayText})\n` +
      `Datum: ${selectedEvent.date} um ${selectedEvent.time} Uhr\n` +
      `Treffpunkt: ${selectedEvent.meetingTime || oneHourBeforeLabel}\n` +
      `Ort: ${selectedEvent.location}\n\n` +
      `STARTELF (11):\n${startelfNames}\n\n` +
      `ERSATZBANK (${substitutes.length}):\n${bankNames}\n\n` +
      `Hinweis: ${notes}`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  // Filter pool players for Right Column: Exclude players already in Startelf or Ersatzbank!
  const unassignedPool = useMemo(() => {
    const raw = players.filter((player) => {
      return !startingEleven.includes(player.id) && !substitutes.includes(player.id);
    });

    return [...raw].sort((a, b) => {
      if (!!a.isOffline !== !!b.isOffline) {
        return a.isOffline ? 1 : -1;
      }
      if (poolCustomOrder.length > 0) {
        const idxA = poolCustomOrder.indexOf(a.id);
        const idxB = poolCustomOrder.indexOf(b.id);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
      }
      return 0;
    });
  }, [players, startingEleven, substitutes, poolCustomOrder]);

  const filteredPoolPlayers = unassignedPool.filter((player) => {
    const fullName = `${player.firstName} ${player.lastName}`.toLowerCase();
    const matchesSearch =
      fullName.includes(searchQuery.toLowerCase()) ||
      player.number.toString().includes(searchQuery);

    if (!matchesSearch) return false;

    if (filterPosition === 'Alle') return true;
    if (filterPosition === 'Zugesagt') {
      const rsvp = (selectedEvent?.attendees || []).find(
        (a) => a.playerId === player.id || a.playerName.toLowerCase() === player.firstName.toLowerCase()
      );
      return rsvp?.status === 'zugesagt';
    }
    if (filterPosition === 'Abgesagt') {
      const rsvp = (selectedEvent?.attendees || []).find(
        (a) => a.playerId === player.id || a.playerName.toLowerCase() === player.firstName.toLowerCase()
      );
      return rsvp?.status === 'abgesagt';
    }
    return player.position === filterPosition;
  });

  const getPlayerRsvp = (player: Player) =>
    (selectedEvent?.attendees || []).find(
      (a) => a.playerId === player.id || a.playerName.toLowerCase() === player.firstName.toLowerCase()
    );

  const renderRightRsvpBadge = (
    player: Player,
    rsvp: ReturnType<typeof getPlayerRsvp>
  ) => {
    const isCancelled = rsvp?.status === 'abgesagt';
    const isAccepted = rsvp?.status === 'zugesagt';
    const isUncertain = rsvp?.status === 'unsicher';
    const hasHealthWarning = player.status === 'Verletzt' || player.status === 'Abwesend' || player.status === 'Angeschlagen';

    return (
      <div className="flex flex-col items-end gap-1 shrink-0">
        {isCancelled ? (
          <div className="px-2 py-1 rounded-xl bg-rose-600 text-white border border-rose-700 text-right shadow-2xs">
            <div className="text-[10px] font-black uppercase tracking-wide leading-tight">
              ✗ Abgesagt
            </div>
            <div className="text-[10px] font-bold text-rose-100 leading-tight">
              {rsvp?.reason || 'Fehlt'}
            </div>
          </div>
        ) : isAccepted ? (
          <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-300 text-[10px] font-black whitespace-nowrap">
            ✓ Zugesagt
          </span>
        ) : isUncertain ? (
          <div className="px-2 py-1 rounded-xl bg-amber-50 text-amber-900 border border-amber-300 text-right">
            <div className="text-[10px] font-black leading-tight">? Unsicher</div>
            {rsvp?.reason && (
              <div className="text-[9px] font-bold text-amber-700 leading-tight">{rsvp.reason}</div>
            )}
          </div>
        ) : (
          <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-bold whitespace-nowrap">
            ○ Offen
          </span>
        )}
        {hasHealthWarning && (
          <span className="px-1.5 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-300 text-[9px] font-black whitespace-nowrap">
            ⚠️ {player.status}
          </span>
        )}
      </div>
    );
  };

  const poolZugesagtCount = unassignedPool.filter((p) => getPlayerRsvp(p)?.status === 'zugesagt').length;
  const poolAbgesagtCount = unassignedPool.filter((p) => getPlayerRsvp(p)?.status === 'abgesagt').length;

  const cancelledNominatedPlayers = useMemo(() => {
    const allNominatedIds = [...startingEleven, ...substitutes];
    return allNominatedIds
      .map((id) => players.find((p) => p.id === id))
      .filter((p): p is Player => Boolean(p))
      .map((player) => ({ player, rsvp: getPlayerRsvp(player) }))
      .filter(({ rsvp }) => rsvp?.status === 'abgesagt');
  }, [startingEleven, substitutes, players, selectedEvent]);

  const handleRemoveCancelledFromLineup = () => {
    if (!isAdmin) return;
    markLocalEdit();
    const cancelledIds = new Set(cancelledNominatedPlayers.map((item) => item.player.id));
    setStartingEleven((prev) => prev.filter((id) => !cancelledIds.has(id)));
    setSubstitutes((prev) => prev.filter((id) => !cancelledIds.has(id)));
  };

  return (
    <div className="space-y-6">
      {/* Inline warning banner */}
      {warningBanner && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{warningBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setWarningBanner(null)}
            className="text-amber-700 hover:text-amber-900 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white border border-slate-300 rounded-3xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center">
                <Trophy className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  Spiel-Nominierung & Aufstellung · TG Hilgen 04 C1
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Spieler per Drag & Drop oder Pfeilen nach oben/unten sortieren. Spieler in Startelf oder Bank verschwinden sofort aus dem Pool.
                </p>
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs transition-all active:scale-95"
            >
              <Share2 className="w-4 h-4" />
              <span>WhatsApp Aufgebot teilen</span>
            </a>

            <button
              onClick={handleCopyList}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-300 transition-colors"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Kopiert!' : 'Kopieren'}</span>
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={handleEmptyAll}
                  disabled={startingEleven.length === 0 && substitutes.length === 0}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs shadow-xs transition-all active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed"
                  title="Alle Spieler aus Startelf und Ersatzbank zurück in den Pool schieben"
                >
                  <RotateCcw className="w-4 h-4 text-amber-700" />
                  <span>Entleeren</span>
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl font-black text-xs shadow-md transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                    isNominationSavedSuccess || isManualSavedSuccess
                      ? 'bg-red-700 text-white ring-2 ring-red-300 shadow-red-600/20'
                      : hasUnsavedChanges
                      ? 'bg-red-600 hover:bg-red-700 text-white ring-2 ring-amber-400 shadow-red-600/30'
                      : 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/20'
                  }`}
                  title="Kader-Aufstellung speichern"
                >
                  {isNominationSavedSuccess || isManualSavedSuccess ? (
                    <>
                      <Check className="w-4 h-4 text-white" />
                      <span>Gespeichert! ✓</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4 text-white" />
                      <span>Speichern</span>
                    </>
                  )}
                </button>
              </>
            )}

            {!isAdmin && userRole !== 'guest' && onManualSave && (
              <button
                type="button"
                onClick={onManualSave}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl font-black text-xs shadow-md transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                  isManualSavedSuccess
                    ? 'bg-red-700 text-white ring-2 ring-red-300'
                    : 'bg-red-600 hover:bg-red-700 text-white'
                }`}
                title="Nominierung speichern"
              >
                {isManualSavedSuccess ? <Check className="w-4 h-4 text-white" /> : <Save className="w-4 h-4 text-white" />}
                <span>{isManualSavedSuccess ? 'Gespeichert! ✓' : 'Speichern'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Match Selector Dropdown */}
        <div className="mt-5 pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Spiel auswählen:
            </span>
            <select
              value={selectedEventId}
              onChange={(e) => handleSelectEvent(e.target.value)}
              className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 cursor-pointer"
            >
              {matchEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.date} · {ev.title} ({ev.isHome ? 'Heim' : 'Auswärts'})
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs text-slate-500 font-medium flex items-center gap-2">
            <Shield className="w-4 h-4 text-red-600" />
            <span>Kadergröße: <strong>{players.length} Spieler</strong></span>
            <span>·</span>
            <span className="text-emerald-700 font-bold">Startelf: {startingEleven.length}/11</span>
            <span>·</span>
            <span className="text-amber-700 font-bold">Bank: {substitutes.length}</span>
            <span>·</span>
            <span className="text-slate-700 font-bold">Pool: {filteredPoolPlayers.length} frei</span>
          </div>
        </div>
      </div>

      {/* Selected Match Info Card */}
      {selectedEvent && (
        <div className="space-y-3">
          <div className="bg-red-50/60 border border-red-200 rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-black text-red-900 uppercase">
                  Nächstes Pflichtspiel:
                </span>
                <span className="font-extrabold text-slate-900 text-sm">
                  {selectedEvent.title}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-red-100 text-red-800 border border-red-300">
                  {selectedEvent.isHome ? '🏠 Heimspiel' : '🚌 Auswärtsspiel'}
                </span>
              </div>
              {isEditingMatchMeta && isAdmin ? (
                <div className="bg-white/95 border border-red-200 rounded-2xl p-3 space-y-2 mt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="block text-[10px] font-black uppercase text-red-800 mb-0.5">
                        Treffpunkt (Uhrzeit / Info)
                      </label>
                      <input
                        type="text"
                        value={editMeetingTime}
                        onChange={(e) => setEditMeetingTime(e.target.value)}
                        placeholder="z.B. 13:45 (Treffpunkt Hilgen)"
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase text-red-800 mb-0.5">
                        Ort / Sportplatz
                      </label>
                      <input
                        type="text"
                        value={editLocation}
                        onChange={(e) => setEditLocation(e.target.value)}
                        placeholder="z.B. Sportplatz Hilgen"
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                  <div className="text-xs">
                    <label className="block text-[10px] font-black uppercase text-red-800 mb-0.5">
                      Adresse
                    </label>
                    <input
                      type="text"
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      placeholder="Straße, PLZ Ort"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingMatchMeta(false)}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100"
                    >
                      Abbrechen
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (onUpdateEvent) {
                          onUpdateEvent(selectedEvent.id, {
                            meetingTime: editMeetingTime.trim() || undefined,
                            location: editLocation.trim() || selectedEvent.location,
                            address: editAddress.trim(),
                          });
                        }
                        setIsEditingMatchMeta(false);
                      }}
                      className="px-3 py-1 rounded-lg text-xs font-bold text-white bg-red-600 hover:bg-red-500 flex items-center gap-1"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Treffpunkt & Ort speichern</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-red-700 text-[11px] flex items-center gap-3 flex-wrap">
                  <span className="flex items-center gap-1 font-mono font-bold">
                    <Calendar className="w-3.5 h-3.5 text-red-600" />
                    {selectedEvent.date} · {selectedEvent.time} Uhr
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-red-600" />
                    Treffpunkt: <strong>{selectedEvent.meetingTime || '60 Min vor Anpfiff'}</strong>
                  </span>
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-red-600" />
                    <span>
                      <strong>{selectedEvent.location}</strong>
                      {selectedEvent.address && selectedEvent.address !== selectedEvent.location
                        ? ` (${selectedEvent.address})`
                        : ''}
                    </span>
                  </span>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${selectedEvent.location} ${selectedEvent.address || ''}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-red-700 hover:text-red-900 font-bold underline"
                    title="In Google Maps öffnen"
                  >
                    Karte
                  </a>
                  {isAdmin && onUpdateEvent && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditMeetingTime(selectedEvent.meetingTime || '');
                        setEditLocation(selectedEvent.location || '');
                        setEditAddress(selectedEvent.address || '');
                        setIsEditingMatchMeta(true);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white hover:bg-red-100 text-red-700 border border-red-200 font-bold text-[11px] transition-colors"
                      title="Treffpunkt & Ort manuell bearbeiten"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Treffpunkt / Ort ändern</span>
                    </button>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1">
                <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">
                  ✓ {(selectedEvent.attendees || []).filter((a) => a.status === 'zugesagt').length} Dabei
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-800 font-bold border border-rose-200">
                  ✗ {(selectedEvent.attendees || []).filter((a) => a.status === 'abgesagt').length} Abgesagt
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 font-bold border border-amber-200">
                  ? {(selectedEvent.attendees || []).filter((a) => a.status === 'unsicher').length} Unsicher
                </span>
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className="text-[10px] font-bold uppercase text-red-600 block">Kaderstatus</span>
              <span className="font-black text-red-950 text-xs">
                {startingEleven.length === 11 ? '✓ Startelf komplett' : `Noch ${11 - startingEleven.length} Plätze in Startelf`}
              </span>
            </div>
          </div>

          {cancelledNominatedPlayers.length > 0 && (
            <div className="bg-rose-50 border-2 border-rose-300 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-start gap-2 text-rose-900">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-black block">
                    Achtung: {cancelledNominatedPlayers.length} nominierte(r) Spieler hat/haben abgesagt!
                  </strong>
                  <span className="text-[11px] text-rose-800">
                    {cancelledNominatedPlayers
                      .map(({ player, rsvp }) => `${player.firstName}${rsvp?.reason ? ` (${rsvp.reason})` : ''}`)
                      .join(', ')}
                  </span>
                </div>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleRemoveCancelledFromLineup}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shrink-0 transition-colors"
                >
                  Abgesagte aus Aufstellung entfernen
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* TWO-COLUMN WORKBENCH: 
          LEFT: Nominated Squad (Startelf & Bank) 
          RIGHT: All Players Pool (from which coach picks into Startelf or Bank) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* LEFT COLUMN (lg:col-span-6): Startelf (11) & Ersatzbank */}
        <div className="lg:col-span-6 space-y-6">
          
          {/* SECTION 1: STARTELF (11 SPIELER) */}
          <div
            className="bg-white border border-slate-300 rounded-3xl p-5 shadow-sm space-y-4"
            onDragOver={(e) => handleDragOver(e, 'startelf', startingEleven.length)}
            onDrop={(e) => handleDrop(e, 'startelf', startingEleven.length)}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-xs font-mono">
                  11
                </span>
                <div>
                  <h2 className="text-base font-black text-slate-900">
                    Startelf ({startingEleven.length}/11 Spieler)
                  </h2>
                  <p className="text-[10px] text-slate-500">Ziehen (Grip) oder Pfeile zum Sortieren</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={handleEmptyAll}
                      disabled={startingEleven.length === 0 && substitutes.length === 0}
                      className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold flex items-center gap-1 transition-colors disabled:opacity-45"
                      title="Startelf & Ersatzbank leeren (zurück in Pool)"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Entleeren</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSave}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                        isNominationSavedSuccess
                          ? 'bg-red-700 text-white ring-2 ring-red-300'
                          : 'bg-red-600 hover:bg-red-700 text-white'
                      }`}
                      title="Aktuelle Startelf & Ersatzbank dauerhaft speichern"
                    >
                      <Save className="w-3 h-3" />
                      <span>{isNominationSavedSuccess ? 'Gespeichert ✓' : 'Speichern'}</span>
                    </button>
                  </>
                )}
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-lg border ${
                  startingEleven.length === 11
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-amber-50 text-amber-800 border-amber-300'
                }`}>
                  {startingEleven.length === 11 ? '✓ Vollständig (11)' : `${startingEleven.length} von 11 gewählt`}
                </span>
              </div>
            </div>

            {startingEleven.length === 0 ? (
              <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="font-bold text-slate-700 text-xs">Noch keine Spieler in der Startelf</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Klicke rechts im Pool bei einem Spieler auf <strong>"+ Startelf"</strong> oder ziehe ihn hierher.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {startingEleven.map((id, index) => {
                  const player = players.find((p) => p.id === id);
                  if (!player) return null;

                  const stats = computePlayerMatchTrainingStats(player, events);
                  const trainingLabel =
                    stats.trainGesamt > 0
                      ? `${stats.trainDabei}/${stats.trainGesamt} (${stats.trainPct}%)`
                      : `${stats.trainDabei} Tr. (${stats.trainPct}%)`;
                  const isFit = player.status === 'Fit';
                  const rsvp = (selectedEvent?.attendees || []).find(
                    (a) => a.playerId === player.id || a.playerName.toLowerCase() === player.firstName.toLowerCase()
                  );

                  const isDropTarget = dragOverTarget?.section === 'startelf' && dragOverTarget?.index === index;

                  return (
                    <div
                      key={player.id}
                      draggable={isAdmin}
                      onDragStart={(e) => handleDragStart(e, 'startelf', index, player.id)}
                      onDragOver={(e) => handleDragOver(e, 'startelf', index)}
                      onDrop={(e) => handleDrop(e, 'startelf', index)}
                      onDragEnd={handleDragEnd}
                      className={`p-2.5 rounded-2xl border transition-all flex items-center justify-between gap-2 text-xs select-none ${
                        isDropTarget
                          ? 'border-emerald-500 ring-2 ring-emerald-400 bg-emerald-50/80'
                          : rsvp?.status === 'abgesagt'
                          ? 'bg-rose-50/80 border-rose-300 hover:border-rose-400'
                          : 'bg-slate-50 border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {/* Drag Handle & Up/Down Arrows */}
                        {isAdmin && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <span className="p-1 cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-700" title="Gedrückt halten & verschieben">
                              <GripVertical className="w-4 h-4" />
                            </span>
                            <div className="flex flex-col gap-0.5">
                              <button
                                type="button"
                                onClick={() => moveStartelfItem(index, index - 1)}
                                disabled={index === 0}
                                className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-20 transition-opacity"
                                title="Nach oben verschieben"
                              >
                                <ChevronUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveStartelfItem(index, index + 1)}
                                disabled={index === startingEleven.length - 1}
                                className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-20 transition-opacity"
                                title="Nach unten verschieben"
                              >
                                <ChevronDown className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        )}

                        <span className="font-mono text-slate-400 font-bold text-xs w-4 shrink-0 text-center">
                          {index + 1}.
                        </span>

                        {/* Player Photo */}
                        <div className="w-9 h-9 rounded-2xl bg-white border border-slate-300 flex items-center justify-center font-bold text-red-600 font-mono text-xs overflow-hidden shrink-0 shadow-xs">
                          {player.photoUrl ? (
                            <img
                              src={player.photoUrl}
                              alt={player.firstName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span>#{player.number}</span>
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5 truncate">
                            <span>#{player.number} {player.firstName} {player.lastName}</span>
                            {player.isCaptain && (
                              <span className="text-[9px] font-black px-1 rounded bg-amber-100 text-amber-800 border border-amber-300">
                                C
                              </span>
                            )}
                            {player.isViceCaptain && (
                              <span className="text-[9px] font-black px-1 rounded bg-slate-200 text-slate-700">
                                VC
                              </span>
                            )}
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-amber-50 border border-amber-200 text-[9.5px] font-black text-amber-900 font-mono shrink-0"
                              title="Gesamt-Ø Spiel & Training"
                            >
                              <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-400" />
                              <span>{formatStarRatingValue(computePlayerCombinedPerformanceRating(player, events).rating)}</span>
                            </span>
                          </div>

                          {/* Stats line: Fit + Einsätze + Training */}
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]">
                            <span className={`font-bold px-1 rounded ${
                              isFit ? 'text-emerald-700 bg-emerald-100' : 'text-amber-700 bg-amber-100'
                            }`}>
                              {player.status}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-blue-700 font-semibold">
                              ⚽ {stats.spieleDabei} Sp.
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-emerald-700 font-semibold">
                              🏋️ {trainingLabel}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right Side: Rückmeldung + Actions */}
                      <div className="flex items-center gap-2 shrink-0">
                        {renderRightRsvpBadge(player, rsvp)}
                        {isAdmin && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveToSubstitutes(player.id)}
                              className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold transition-colors"
                              title="Auf Ersatzbank verschieben"
                            >
                              Auf Bank
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFromNomination(player.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Aus Kader entfernen (zurück in Liste)"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* SECTION 2: ERSATZBANK */}
          <div
            className="bg-white border border-slate-300 rounded-3xl p-5 shadow-sm space-y-4"
            onDragOver={(e) => handleDragOver(e, 'bank', substitutes.length)}
            onDrop={(e) => handleDrop(e, 'bank', substitutes.length)}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-xs font-mono">
                  B
                </span>
                <div>
                  <h2 className="text-base font-black text-slate-900">
                    Ersatzbank ({substitutes.length} Auswechselspieler)
                  </h2>
                  <p className="text-[10px] text-slate-500">Ziehen (Grip) oder Pfeile zum Sortieren</p>
                </div>
              </div>
              <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg">
                Auswechselspieler
              </span>
            </div>

            {substitutes.length === 0 ? (
              <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                <p className="font-bold text-slate-600 text-xs">Noch keine Auswechselspieler auf der Bank</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Klicke rechts in der Spielerliste auf <strong>"+ Bank"</strong> oder ziehe Spieler hierher.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {substitutes.map((id, index) => {
                  const player = players.find((p) => p.id === id);
                  if (!player) return null;

                  const stats = computePlayerMatchTrainingStats(player, events);
                  const trainingLabel =
                    stats.trainGesamt > 0
                      ? `${stats.trainDabei}/${stats.trainGesamt} (${stats.trainPct}%)`
                      : `${stats.trainDabei} Tr. (${stats.trainPct}%)`;
                  const isFit = player.status === 'Fit';
                  const rsvp = (selectedEvent?.attendees || []).find(
                    (a) => a.playerId === player.id || a.playerName.toLowerCase() === player.firstName.toLowerCase()
                  );

                  const isDropTarget = dragOverTarget?.section === 'bank' && dragOverTarget?.index === index;

                  return (
                    <div
                      key={player.id}
                      draggable={isAdmin}
                      onDragStart={(e) => handleDragStart(e, 'bank', index, player.id)}
                      onDragOver={(e) => handleDragOver(e, 'bank', index)}
                      onDrop={(e) => handleDrop(e, 'bank', index)}
                      onDragEnd={handleDragEnd}
                      className={`p-2.5 rounded-2xl border transition-all flex items-center justify-between gap-2 text-xs select-none ${
                        isDropTarget
                          ? 'border-amber-500 ring-2 ring-amber-400 bg-amber-50/80'
                          : rsvp?.status === 'abgesagt'
                          ? 'bg-rose-50/80 border-rose-300 hover:border-rose-400'
                          : 'bg-slate-50 border-slate-200 hover:border-amber-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {/* Drag Handle & Up/Down Arrows */}
                        {isAdmin && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <span className="p-1 cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-700" title="Gedrückt halten & verschieben">
                              <GripVertical className="w-4 h-4" />
                            </span>
                            <div className="flex flex-col gap-0.5">
                              <button
                                type="button"
                                onClick={() => moveBankItem(index, index - 1)}
                                disabled={index === 0}
                                className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-20 transition-opacity"
                                title="Nach oben verschieben"
                              >
                                <ChevronUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveBankItem(index, index + 1)}
                                disabled={index === substitutes.length - 1}
                                className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-20 transition-opacity"
                                title="Nach unten verschieben"
                              >
                                <ChevronDown className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        )}

                        <span className="font-mono text-slate-400 font-bold text-xs w-4 shrink-0 text-center">
                          B{index + 1}.
                        </span>

                        {/* Player Photo */}
                        <div className="w-9 h-9 rounded-2xl bg-white border border-slate-300 flex items-center justify-center font-bold text-amber-700 font-mono text-xs overflow-hidden shrink-0 shadow-xs">
                          {player.photoUrl ? (
                            <img
                              src={player.photoUrl}
                              alt={player.firstName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span>#{player.number}</span>
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5 truncate">
                            <span>#{player.number} {player.firstName} {player.lastName}</span>
                            <span className="text-[10px] text-slate-500 font-normal">({player.position})</span>
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-amber-50 border border-amber-200 text-[9.5px] font-black text-amber-900 font-mono shrink-0"
                              title="Gesamt-Ø Spiel & Training"
                            >
                              <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-400" />
                              <span>{formatStarRatingValue(computePlayerCombinedPerformanceRating(player, events).rating)}</span>
                            </span>
                          </div>

                          {/* Stats line: Fit + Einsätze + Training */}
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]">
                            <span className={`font-bold px-1 rounded ${
                              isFit ? 'text-emerald-700 bg-emerald-100' : 'text-amber-700 bg-amber-100'
                            }`}>
                              {player.status}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-blue-700 font-semibold">
                              ⚽ {stats.spieleDabei} Sp.
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-emerald-700 font-semibold">
                              🏋️ {trainingLabel}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right Side: Rückmeldung + Actions */}
                      <div className="flex items-center gap-2 shrink-0">
                        {renderRightRsvpBadge(player, rsvp)}
                        {isAdmin && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveToStartingEleven(player.id)}
                              className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold transition-colors"
                              title="In die Startelf befördern"
                            >
                              In Startelf ⬆
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFromNomination(player.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Aus Kader entfernen (zurück in Liste)"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Trainer Match Notes */}
          <div className="bg-white border border-slate-300 rounded-3xl p-5 shadow-sm space-y-2">
            <label className="text-xs font-bold text-slate-700 block">
              Trainerhinweise & Ansage für das Spiel (WhatsApp-Nachricht):
            </label>
            <textarea
              rows={2}
              value={notes}
              disabled={!isAdmin}
              onChange={(e) => {
                markLocalEdit();
                setNotes(e.target.value);
              }}
              placeholder="z.B. Treffpunkt 60 Minuten vor Anpfiff. Schienbeinschoner und rotes Ausweichtrikot einpacken!"
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500 font-medium disabled:opacity-70"
            />
          </div>
        </div>

        {/* RIGHT COLUMN (lg:col-span-6): All Players Pool */}
        <div
          className="lg:col-span-6 bg-white border border-slate-300 rounded-3xl p-5 shadow-sm space-y-4"
          onDragOver={(e) => handleDragOver(e, 'pool', filteredPoolPlayers.length)}
          onDrop={(e) => handleDrop(e, 'pool', filteredPoolPlayers.length)}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-slate-100 text-slate-800 font-bold flex items-center justify-center text-xs font-mono">
                {filteredPoolPlayers.length}
              </span>
              <div>
                <h2 className="text-base font-black text-slate-900">
                  Verfügbarer Spieler-Pool ({filteredPoolPlayers.length} frei)
                </h2>
                <p className="text-[10px] text-slate-500">
                  Kader-Pool: Nominierte Spieler verschwinden sofort. Ziehen oder Pfeile zum Ordnen.
                </p>
              </div>
            </div>
            <span className="text-[11px] font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-lg">
              {filteredPoolPlayers.length} frei ({startingEleven.length + substitutes.length} nominiert)
            </span>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="space-y-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                placeholder="Spieler suchen (Name oder Nummer)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500 font-medium"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(['Alle', 'Zugesagt', 'Abgesagt', 'Torwart', 'Abwehr', 'Mittelfeld', 'Sturm'] as const).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setFilterPosition(pos)}
                  className={`px-2.5 py-1 rounded-xl font-bold text-[11px] transition-all border ${
                    filterPosition === pos
                      ? pos === 'Abgesagt'
                        ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                        : 'bg-red-600 text-white border-red-600 shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {pos === 'Zugesagt'
                    ? `✓ Zugesagt (${poolZugesagtCount})`
                    : pos === 'Abgesagt'
                    ? `✗ Abgesagt (${poolAbgesagtCount})`
                    : pos}
                </button>
              ))}
            </div>
          </div>

          {/* Players Pool List */}
          {filteredPoolPlayers.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-300 rounded-2xl space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <div className="font-black text-slate-900 text-sm">
                Keine weiteren Spieler im Pool
              </div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Alle nominierten Spieler wurden links in die Startelf ({startingEleven.length}) oder auf die Ersatzbank ({substitutes.length}) verschoben. Entferne links einen Spieler, um ihn wieder hierher zurückzubringen.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[750px] overflow-y-auto pr-1">
              {filteredPoolPlayers.map((player, index) => {
                const stats = computePlayerMatchTrainingStats(player, events);
                const trainingLabel =
                  stats.trainGesamt > 0
                    ? `${stats.trainDabei}/${stats.trainGesamt} (${stats.trainPct}%)`
                    : `${stats.trainDabei} Tr. (${stats.trainPct}%)`;
                const isFit = player.status === 'Fit';
                const rsvp = (selectedEvent?.attendees || []).find(
                  (a) => a.playerId === player.id || a.playerName.toLowerCase() === player.firstName.toLowerCase()
                );

                const isDropTarget = dragOverTarget?.section === 'pool' && dragOverTarget?.index === index;
                const isAbsentOrSick =
                  rsvp?.status === 'abgesagt' ||
                  player.status === 'Verletzt' ||
                  player.status === 'Abwesend';

                return (
                  <div
                    key={player.id}
                    draggable={isAdmin}
                    onDragStart={(e) => handleDragStart(e, 'pool', index, player.id)}
                    onDragOver={(e) => handleDragOver(e, 'pool', index)}
                    onDrop={(e) => handleDrop(e, 'pool', index)}
                    onDragEnd={handleDragEnd}
                    className={`p-3 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs select-none ${
                      isDropTarget
                        ? 'border-red-500 ring-2 ring-red-400 bg-red-50/80'
                        : isAbsentOrSick
                        ? 'bg-rose-50/70 border-rose-300 hover:border-rose-400'
                        : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    {/* Left: Drag grip + Avatar + Details + STATS */}
                    <div className="flex items-center gap-2.5 min-w-0">
                      {/* Drag grip + Up/Down arrows */}
                      {isAdmin && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <span className="p-1 cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-700" title="Gedrückt halten & verschieben">
                            <GripVertical className="w-4 h-4" />
                          </span>
                          <div className="flex flex-col gap-0.5">
                            <button
                              type="button"
                              onClick={() => movePoolItem(index, index - 1)}
                              disabled={index === 0}
                              className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-20 transition-opacity"
                              title="Nach oben verschieben"
                            >
                              <ChevronUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => movePoolItem(index, index + 1)}
                              disabled={index === filteredPoolPlayers.length - 1}
                              className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-20 transition-opacity"
                              title="Nach unten verschieben"
                            >
                              <ChevronDown className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Big Clear Avatar */}
                      <div className="w-11 h-11 rounded-2xl bg-slate-100 border border-slate-300 flex items-center justify-center font-bold text-red-600 font-mono text-sm overflow-hidden shrink-0 shadow-xs">
                        {player.photoUrl ? (
                          <img
                            src={player.photoUrl}
                            alt={player.firstName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>#{player.number}</span>
                        )}
                      </div>

                      <div className="min-w-0">
                        {/* Name + Position + Strong Foot + Unified Star */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-extrabold text-slate-900 text-sm">
                            #{player.number} {player.firstName} {player.lastName}
                          </span>
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] font-black text-amber-900 font-mono shrink-0"
                            title="Gesamt-Ø Spiel & Training"
                          >
                            <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                            <span>{formatStarRatingValue(computePlayerCombinedPerformanceRating(player, events).rating)}</span>
                          </span>
                          <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200">
                            {player.position}
                          </span>
                          <span className="text-[10px] text-slate-500 font-semibold">
                            👟 {player.strongFoot === 'Rechts' ? 'Rechtsfuß' : player.strongFoot === 'Links' ? 'Linksfuß' : 'Beidfüßig'}
                          </span>
                        </div>

                        {/* STATS: Fit + Einsätze + Training Anzahl + Prozent */}
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black border ${
                              isFit
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            <span>{isFit ? '✓' : '⚠️'}</span>
                            <span>{player.status}</span>
                          </span>

                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                            <span>⚽</span>
                            <span>{stats.spieleDabei} Einsätze</span>
                          </span>

                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <span>🏋️</span>
                            <span>{trainingLabel}</span>
                          </span>

                          {player.isOffline && (
                            <span className="text-[10px] font-black text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.2 rounded">
                              💤 Offline (Pausiert)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Rückmeldung status (rechts beim Spielerprofil) + Quick Action Buttons (+ Startelf / + Bank) */}
                    <div className="flex items-center justify-end gap-2 shrink-0 self-end sm:self-center flex-wrap">
                      {renderRightRsvpBadge(player, rsvp)}
                      {isAdmin && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => moveToStartingEleven(player.id)}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold text-xs shadow-xs active:scale-95 transition-all ${
                              isAbsentOrSick
                                ? 'bg-slate-200 hover:bg-emerald-600 text-slate-700 hover:text-white'
                                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                            }`}
                            title={
                              isAbsentOrSick
                                ? 'Achtung: Spieler ist abgesagt/krank! Trotzdem in Startelf stellen?'
                                : 'In Startelf aufstellen (wandert nach links)'
                            }
                          >
                            <span>+ Startelf</span>
                            <ArrowLeft className="w-3.5 h-3.5 hidden sm:inline" />
                          </button>

                          <button
                            type="button"
                            onClick={() => moveToSubstitutes(player.id)}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold text-xs shadow-xs active:scale-95 transition-all ${
                              isAbsentOrSick
                                ? 'bg-slate-200 hover:bg-amber-500 text-slate-700 hover:text-white'
                                : 'bg-amber-500 hover:bg-amber-400 text-white'
                            }`}
                            title={
                              isAbsentOrSick
                                ? 'Achtung: Spieler ist abgesagt/krank! Trotzdem auf Ersatzbank setzen?'
                                : 'Auf Ersatzbank setzen (wandert nach links)'
                            }
                          >
                            <span>+ Bank</span>
                            <ArrowLeft className="w-3.5 h-3.5 hidden sm:inline" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
