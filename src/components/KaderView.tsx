import React, { useState, useMemo, useEffect } from 'react';
import {
  Player,
  PlayerPosition,
  UserRole,
  TeamEvent,
  RSVPStatus,
  MatchNomination,
  TaktikBoardConfig,
  TeamOfficial,
  ClubProfile,
  KaderSubTabKey,
  UiCustomListOrders,
} from '../types/football';
import {
  Users,
  Search,
  Plus,
  Camera,
  Phone,
  MessageCircle,
  Trash2,
  Save,
  Check,
  Power,
  PowerOff,
  Edit3,
  X,
  AlertTriangle,
  Lock,
  Calendar,
  Award,
  ClipboardList,
  Shield,
} from 'lucide-react';
import { SpielNominierungView } from './SpielNominierungView';
import { VerantwortlicheView } from './VerantwortlicheView';
import { TaktiktafelView } from './TaktiktafelView';
import { SubPageTabBar, resolveSubPageTabOrder } from './SubPageTabBar';
import {
  computePlayerMatchTrainingStats,
  computePlayerCombinedPerformanceRating,
  computePlayerTotalGoals,
  formatStarRatingValue,
} from '../utils/playerStats';
import { compressPhotoDataUrl } from '../services/teamSyncService';
import { SectionBannerContainer, SectionBannerEditButton } from './SectionBannerCustomizer';

export type KaderSubTab = KaderSubTabKey;

export const DEFAULT_KADER_TAB_ORDER: KaderSubTab[] = [
  'kader',
  'trainerteam',
  'nominierung',
  'taktik',
];

interface KaderViewProps {
  players: Player[];
  events?: TeamEvent[];
  nominations?: MatchNomination[];
  userRole: UserRole;
  currentUsername?: string;
  subTab?: KaderSubTab;
  onChangeSubTab?: (tab: KaderSubTab) => void;
  onSaveNomination?: (nomination: MatchNomination) => void;
  onSelectPlayer: (player: Player) => void;
  onOpenAddPlayer: () => void;
  onUpdatePlayerRating: (playerId: string, delta: number) => void;
  onResetPlayerRatingAuto?: (playerId: string) => void;
  onUpdatePhoto: (playerId: string, photoUrl: string) => void;
  onUpdatePlayerStrongFoot: (playerId: string, strongFoot: 'Rechts' | 'Links' | 'Beidfüßig') => void;
  onUpdateRSVP?: (
    eventId: string,
    playerId: string,
    playerName: string,
    status: RSVPStatus,
    reason?: string,
    note?: string
  ) => void;
  onDeletePlayer?: (playerId: string) => void;
  onTogglePlayerOffline?: (playerId: string) => void;
  onUpdatePlayerNumber?: (playerId: string, newNumber: number) => void;
  onSwapPlayerNumbers?: (playerIdA: string, playerIdB: string) => void;
  onManualSave?: () => void;
  isManualSavedSuccess?: boolean;
  onUpdateEvent?: (eventId: string, updates: Partial<TeamEvent>) => void;
  onSetCaptain?: (playerId: string) => void;
  onSetViceCaptain?: (playerId: string) => void;
  taktikConfig?: TaktikBoardConfig;
  onUpdateTaktik?: (config: TaktikBoardConfig) => void;
  onSaveTaktikAsStart?: (config: TaktikBoardConfig) => void;
  onOpenLogin?: () => void;
  officials?: TeamOfficial[];
  onAddOfficial?: (official: Omit<TeamOfficial, 'id'>) => void;
  onUpdateOfficial?: (official: TeamOfficial) => void;
  onDeleteOfficial?: (id: string) => void;
  clubProfile?: ClubProfile;
  onEditClubProfile?: () => void;
  listOrders?: UiCustomListOrders;
  onUpdateListOrders?: (patch: Partial<UiCustomListOrders>) => void;
}

export const KaderView: React.FC<KaderViewProps> = ({
  players,
  events = [],
  nominations = [],
  userRole,
  currentUsername = 'Gast',
  subTab,
  onChangeSubTab,
  onSaveNomination,
  onSelectPlayer,
  onOpenAddPlayer,
  onUpdatePlayerRating,
  onResetPlayerRatingAuto,
  onUpdatePhoto,
  onUpdateEvent,
  onUpdatePlayerStrongFoot,
  onUpdateRSVP,
  onDeletePlayer,
  onTogglePlayerOffline,
  onUpdatePlayerNumber,
  onSwapPlayerNumbers,
  onManualSave,
  isManualSavedSuccess,
  onSetCaptain,
  onSetViceCaptain,
  taktikConfig,
  onUpdateTaktik,
  onSaveTaktikAsStart,
  onOpenLogin,
  officials = [],
  onAddOfficial,
  onUpdateOfficial,
  onDeleteOfficial,
  clubProfile,
  onEditClubProfile,
  listOrders,
  onUpdateListOrders,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<KaderSubTab>(
    () => resolveSubPageTabOrder(listOrders?.kaderTabOrder, DEFAULT_KADER_TAB_ORDER)[0]
  );
  const activeSubTab: KaderSubTab = subTab ?? internalSubTab;
  const handleSelectSubTab = (next: KaderSubTab) => {
    setInternalSubTab(next);
    onChangeSubTab?.(next);
  };

  const [selectedPosition, setSelectedPosition] = useState<PlayerPosition | 'Alle' | 'Offline' | 'Abgesagt'>('Alle');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeletePlayer, setConfirmDeletePlayer] = useState<Player | null>(null);
  const [editingNumberPlayerId, setEditingNumberPlayerId] = useState<string | null>(null);
  const [tempJerseyNumber, setTempJerseyNumber] = useState<string>('');
  const [uploadError, setUploadError] = useState<string | null>(null);

  const isAdmin = userRole === 'admin' || userRole === 'trainer' || userRole === 'admin2';
  const isReadOnlyGuest = userRole === 'guest';

  React.useEffect(() => {
    if (isReadOnlyGuest && (activeSubTab === 'nominierung' || activeSubTab === 'taktik')) {
      setInternalSubTab('kader');
      onChangeSubTab?.('kader');
    }
  }, [isReadOnlyGuest, activeSubTab, onChangeSubTab]);

  const sortedEvents = useMemo(
    () =>
      [...events].sort((a, b) => {
        const d = a.date.localeCompare(b.date);
        if (d !== 0) return d;
        return (a.time || '').localeCompare(b.time || '');
      }),
    [events]
  );

  const defaultEventId = useMemo(() => {
    const now = new Date();
    const todayStr = now.toLocaleDateString('en-CA');
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const upcoming = sortedEvents.find((e) => {
      if (e.isCompleted) return false;
      if (e.date > todayStr) return true;
      if (e.date === todayStr) {
        const cutoffTime = (e.endTime || e.time || '23:59').slice(0, 5);
        return cutoffTime >= nowHHMM;
      }
      return false;
    });
    return (
      upcoming?.id ||
      sortedEvents.find((e) => !e.isCompleted)?.id ||
      sortedEvents[sortedEvents.length - 1]?.id ||
      ''
    );
  }, [sortedEvents]);

  const [selectedEventId, setSelectedEventId] = useState<string>(defaultEventId);
  const [hasManualEventSelection, setHasManualEventSelection] = useState(false);

  useEffect(() => {
    if (!hasManualEventSelection && defaultEventId) {
      setSelectedEventId(defaultEventId);
      return;
    }
    if (!selectedEventId || !sortedEvents.some((e) => e.id === selectedEventId)) {
      setSelectedEventId(defaultEventId);
      setHasManualEventSelection(false);
    }
  }, [sortedEvents, selectedEventId, defaultEventId, hasManualEventSelection]);

  const selectedEvent = useMemo(
    () => sortedEvents.find((e) => e.id === selectedEventId) || sortedEvents[0],
    [sortedEvents, selectedEventId]
  );

  const rsvpLookup = useMemo(() => {
    const byId = new Map<string, NonNullable<TeamEvent['attendees']>[number]>();
    const byName = new Map<string, NonNullable<TeamEvent['attendees']>[number]>();
    for (const att of selectedEvent?.attendees || []) {
      if (att.playerId) byId.set(att.playerId, att);
      if (att.playerName) byName.set(att.playerName.toLowerCase(), att);
    }
    return { byId, byName };
  }, [selectedEvent]);

  const getPlayerRsvp = (player: Player) =>
    rsvpLookup.byId.get(player.id) || rsvpLookup.byName.get(player.firstName.toLowerCase());

  const {
    activePlayers,
    offlinePlayersCount,
    abgesagtOrSickCount,
    zugesagtCount,
  } = useMemo(() => {
    const active: Player[] = [];
    let offlineCount = 0;
    let abgesagt = 0;
    let zugesagt = 0;
    for (const p of players) {
      if (p.isOffline) {
        offlineCount += 1;
        continue;
      }
      active.push(p);
      const rsvp =
        rsvpLookup.byId.get(p.id) || rsvpLookup.byName.get(p.firstName.toLowerCase());
      if (rsvp?.status === 'abgesagt' || p.status === 'Verletzt' || p.status === 'Abwesend') {
        abgesagt += 1;
      }
      if (rsvp?.status !== 'abgesagt' && rsvp?.status !== 'unsicher') {
        zugesagt += 1;
      }
    }
    return {
      activePlayers: active,
      offlinePlayersCount: offlineCount,
      abgesagtOrSickCount: abgesagt,
      zugesagtCount: zugesagt,
    };
  }, [players, rsvpLookup]);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return players
      .filter((player) => {
        if (selectedPosition === 'Offline') {
          if (!player.isOffline) return false;
        } else if (selectedPosition === 'Abgesagt') {
          if (player.isOffline) return false;
          const rsvp =
            rsvpLookup.byId.get(player.id) ||
            rsvpLookup.byName.get(player.firstName.toLowerCase());
          const isAbsent =
            rsvp?.status === 'abgesagt' ||
            player.status === 'Verletzt' ||
            player.status === 'Abwesend';
          if (!isAbsent) return false;
        } else if (selectedPosition !== 'Alle') {
          if (player.position !== selectedPosition) return false;
        }
        if (!q) return true;
        const fullName = `${player.firstName} ${player.lastName}`.toLowerCase();
        return fullName.includes(q) || player.number.toString().includes(q);
      })
      .sort((a, b) => {
        if (!!a.isOffline !== !!b.isOffline) {
          return a.isOffline ? 1 : -1;
        }
        return (
          (Number(a.number) || 999) - (Number(b.number) || 999) ||
          a.firstName.localeCompare(b.firstName, 'de')
        );
      });
  }, [players, selectedPosition, searchQuery, rsvpLookup]);

  const playerMetricsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        computedStats: ReturnType<typeof computePlayerMatchTrainingStats>;
        latestMatchPerf?: { score: number; date: string; title: string; note?: string };
        avgMatchNote: string | null;
        latestTrainPerf?: { score: number; date: string; title: string; note?: string };
        avgTrainNote: string | null;
        perfRatingInfo: ReturnType<typeof computePlayerCombinedPerformanceRating>;
        effectiveStarRating: number;
        formattedStarRating: string;
        totalGoals: number;
      }
    >();
    for (const player of players) {
      const computedStats = computePlayerMatchTrainingStats(player, sortedEvents);
      const matchNotesList: { score: number; date: string; title: string; note?: string }[] = [];
      const trainNotesList: { score: number; date: string; title: string; note?: string }[] = [];

      for (const ev of sortedEvents) {
        const rating = ev.performanceRatings?.[player.id];
        if (rating && typeof rating.score === 'number' && rating.score > 0) {
          if (ev.type === 'spiel' || ev.type === 'turnier') {
            matchNotesList.push({
              score: rating.score,
              date: ev.date,
              title: ev.opponent || ev.title,
              note: rating.note,
            });
          } else if (ev.type === 'training') {
            trainNotesList.push({
              score: rating.score,
              date: ev.date,
              title: ev.title,
              note: rating.note,
            });
          }
        }
      }

      const avgMatchNote =
        matchNotesList.length > 0
          ? (
              matchNotesList.reduce((s, r) => s + r.score, 0) / matchNotesList.length
            ).toFixed(1)
          : player.lastMatchGrade
          ? player.lastMatchGrade.toFixed(1)
          : null;

      const avgTrainNote =
        trainNotesList.length > 0
          ? (
              trainNotesList.reduce((s, r) => s + r.score, 0) / trainNotesList.length
            ).toFixed(1)
          : player.lastTrainingGrade
          ? player.lastTrainingGrade.toFixed(1)
          : null;

      const perfRatingInfo = computePlayerCombinedPerformanceRating(player, sortedEvents);
      const effectiveStarRating = perfRatingInfo.rating;
      const formattedStarRating = formatStarRatingValue(effectiveStarRating);
      const totalGoals = computePlayerTotalGoals(player, sortedEvents);

      map.set(player.id, {
        computedStats,
        latestMatchPerf: matchNotesList[matchNotesList.length - 1],
        avgMatchNote,
        latestTrainPerf: trainNotesList[trainNotesList.length - 1],
        avgTrainNote,
        perfRatingInfo,
        effectiveStarRating,
        formattedStarRating,
        totalGoals,
      });
    }
    return map;
  }, [players, sortedEvents]);

  const avgAttendance = useMemo(() => {
    let sumDabei = 0;
    let sumGesamt = 0;
    for (const p of activePlayers) {
      const st = playerMetricsMap.get(p.id)?.computedStats;
      if (st) {
        sumDabei += st.trainDabei;
        sumGesamt += st.trainGesamt;
      }
    }
    return sumGesamt > 0 ? Math.round((sumDabei / sumGesamt) * 100) : 0;
  }, [activePlayers, playerMetricsMap]);

  const captainPlayer = useMemo(() => players.find((p) => p.isCaptain), [players]);
  const viceCaptainPlayer = useMemo(() => players.find((p) => p.isViceCaptain), [players]);
  const captainSelectOptions = useMemo(
    () =>
      [...players]
        .filter((p) => !p.isOffline)
        .sort(
          (a, b) =>
            Number(a.number) - Number(b.number) ||
            a.firstName.localeCompare(b.firstName, 'de')
        ),
    [players]
  );

  const getPositionColor = (pos: PlayerPosition) => {
    switch (pos) {
      case 'Torwart':
        return 'text-amber-800 bg-amber-50 border-amber-300';
      case 'Abwehr':
        return 'text-blue-800 bg-blue-50 border-blue-300';
      case 'Mittelfeld':
        return 'text-emerald-800 bg-emerald-50 border-emerald-300';
      case 'Sturm':
        return 'text-rose-800 bg-rose-50 border-rose-300';
    }
  };

  const handleCardPhotoUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    playerId: string
  ) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      setUploadError('Bitte wähle ein Bild unter 15MB.');
      inputEl.value = '';
      return;
    }
    setUploadError(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      const rawDataUrl = event.target?.result as string;
      inputEl.value = '';
      if (!rawDataUrl) return;
      const compressed = await compressPhotoDataUrl(rawDataUrl);
      onUpdatePhoto(playerId, compressed || rawDataUrl);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      {/* Header & Quick Stats */}
      <SectionBannerContainer
        sectionId="kader"
        defaultBorderClass="border border-slate-300"
        className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm"
      >
        <div className="relative z-10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center">
                <Users className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  Spielerkader &amp; Trainerteam · C1-Junioren
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Turngemeinde Hilgen 04 e.V. · {players.length} Spieler · {officials.length} Trainer/Betreuer · Kapitän: {captainPlayer ? captainPlayer.firstName : '—'} (C)
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeSubTab !== 'nominierung' && onManualSave && (
              <button
                type="button"
                onClick={onManualSave}
                className={`flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-black rounded-xl shadow-xs transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                  isManualSavedSuccess
                    ? 'bg-red-700 text-white ring-2 ring-red-300'
                    : 'bg-red-600 hover:bg-red-700 text-white'
                }`}
                title="Kaderdaten speichern"
              >
                {isManualSavedSuccess ? (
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
            )}

            {activeSubTab === 'kader' && (
              <>
                {isAdmin ? (
                  <button
                    onClick={onOpenAddPlayer}
                    className="flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 active:scale-95 rounded-xl shadow-sm transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Spieler aufnehmen</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
                    <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Admin/Trainer-Login für Fotos &amp; Nummern nötig</span>
                  </div>
                )}
              </>
            )}

            <SectionBannerEditButton sectionId="kader" label="Spielerkader · C1-Junioren" />
          </div>
        </div>

        {/* Sub-Category Tab Switcher: Spielerkader | Trainerteam | Nominierung | Taktiktafel */}
        <div className="mt-5 pt-4 border-t border-slate-200">
          <SubPageTabBar<KaderSubTab>
            items={[
              {
                id: 'kader',
                label: `Spielerkader (${players.length})`,
                icon: <Users className="w-3.5 h-3.5" />,
                tone: 'red',
                title: 'Spielerkader & Spielerprofile',
              },
              {
                id: 'trainerteam',
                label: `Trainerteam (${officials.length})`,
                icon: <Shield className="w-3.5 h-3.5" />,
                tone: 'slate',
                title: 'Trainerteam & Mannschaftsverantwortliche',
              },
              ...(isReadOnlyGuest
                ? []
                : [
                    {
                      id: 'nominierung' as const,
                      label: 'Nominierung',
                      icon: <ClipboardList className="w-3.5 h-3.5" />,
                      tone: 'red' as const,
                      title: 'Spiel-Nominierung & Aufgebot',
                    },
                    {
                      id: 'taktik' as const,
                      label: 'Taktiktafel',
                      icon: <Award className="w-3.5 h-3.5" />,
                      tone: 'emerald' as const,
                      title: 'Taktiktafel & Aufstellung planen',
                    },
                  ]),
            ]}
            defaultOrder={DEFAULT_KADER_TAB_ORDER}
            savedOrder={listOrders?.kaderTabOrder}
            activeTab={activeSubTab}
            onSelectTab={handleSelectSubTab}
            canReorder={isAdmin && Boolean(onUpdateListOrders)}
            onUpdateOrder={(nextOrder) => onUpdateListOrders?.({ kaderTabOrder: nextOrder })}
            colorScope="kader"
            savedColors={listOrders?.tabColors}
            onUpdateTabColors={(nextColors) => onUpdateListOrders?.({ tabColors: nextColors })}
          />
        </div>

        {activeSubTab === 'kader' && (
          <>
            {/* Metric summary banner */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 text-xs">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
            <span className="text-slate-500 font-medium">Kadergröße</span>
            <div className="text-xl font-black text-slate-900 mt-0.5 tabular-nums">
              {players.length} <span className="text-xs font-normal text-slate-500">Spieler</span>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
            <span className="text-slate-500 font-medium">Trainingsbeteiligung</span>
            <div className="text-xl font-black text-emerald-600 mt-0.5 tabular-nums">
              {avgAttendance}% <span className="text-xs font-normal text-slate-500">Schnitt</span>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
            <span className="text-slate-500 font-medium block">Kapitäne</span>
            {isAdmin && (onSetCaptain || onSetViceCaptain) ? (
              <div className="mt-1.5 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="w-7 text-center px-1 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 font-black text-[10px] shrink-0">
                    (C)
                  </span>
                  <select
                    value={captainPlayer?.id || ''}
                    onChange={(e) => onSetCaptain?.(e.target.value)}
                    aria-label="Kapitän (C) auswählen"
                    className="flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer"
                  >
                    <option value="">— Auswählen —</option>
                    {captainSelectOptions.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.number} {p.firstName} {p.lastName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-7 text-center px-1 py-0.5 rounded bg-slate-200 text-slate-700 border border-slate-300 font-black text-[10px] shrink-0">
                    (VC)
                  </span>
                  <select
                    value={viceCaptainPlayer?.id || ''}
                    onChange={(e) => onSetViceCaptain?.(e.target.value)}
                    aria-label="Vize-Kapitän (VC) auswählen"
                    className="flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400/20 cursor-pointer"
                  >
                    <option value="">— Auswählen —</option>
                    {captainSelectOptions.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.number} {p.firstName} {p.lastName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="mt-1 space-y-0.5 text-xs sm:text-sm font-black text-slate-900">
                <div className="flex items-center justify-between gap-2 truncate">
                  <span className="truncate">{captainPlayer ? captainPlayer.firstName : '—'}</span>
                  <span className="text-amber-600 text-[11px] shrink-0">(C)</span>
                </div>
                <div className="flex items-center justify-between gap-2 truncate">
                  <span className="truncate">{viceCaptainPlayer ? viceCaptainPlayer.firstName : '—'}</span>
                  <span className="text-slate-600 text-[11px] shrink-0">(VC)</span>
                </div>
              </div>
            )}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
            <span className="text-slate-500 font-medium">Verein</span>
            <div className="text-sm font-black text-red-600 mt-1 truncate">
              TG Hilgen 1904 e.V.
            </div>
          </div>
        </div>

        {/* Rückmeldung Event Selector Bar */}
        {sortedEvents.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-black text-slate-700 uppercase tracking-wider text-[11px]">
                <Calendar className="w-3.5 h-3.5 text-red-600" />
                <span>Rückmeldung anzeigen für:</span>
              </span>
              <select
                value={selectedEvent?.id || ''}
                onChange={(e) => {
                  setSelectedEventId(e.target.value);
                  setHasManualEventSelection(true);
                }}
                className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 cursor-pointer max-w-full"
              >
                {sortedEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.date} · {ev.type === 'training' ? 'Training' : 'Spiel'}: {ev.opponent || ev.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200">
                ✓ {zugesagtCount} Dabei
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-rose-50 text-rose-800 border border-rose-200">
                ✗ {abgesagtOrSickCount} Abgesagt / Krank
              </span>
            </div>
          </div>
        )}

        {/* Position Filter Pills & Search */}
        <div className="mt-4 pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {(['Alle', 'Torwart', 'Abwehr', 'Mittelfeld', 'Sturm'] as const).map((pos) => (
              <button
                key={pos}
                onClick={() => setSelectedPosition(pos)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  selectedPosition === pos
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200'
                }`}
              >
                {pos}
              </button>
            ))}
            <button
              onClick={() => setSelectedPosition('Abgesagt')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                selectedPosition === 'Abgesagt'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-200'
              }`}
              title="Alle abgesagten, kranken oder verletzten Spieler anzeigen"
            >
              <span>✗ Abgesagt / Krank ({abgesagtOrSickCount})</span>
            </button>
            <button
              onClick={() => setSelectedPosition('Offline')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                selectedPosition === 'Offline'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
              }`}
              title="Alle pausierten / offline gesetzten Spieler anzeigen"
            >
              <PowerOff className="w-3.5 h-3.5" />
              <span>Offline ({offlinePlayersCount})</span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Spieler nach Name oder Nr. suchen..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 w-full sm:w-64"
              />
            </div>
          </div>
        </div>
          </>
        )}
        </div>
      </SectionBannerContainer>

      {/* SUB-TAB 2: TRAINERTEAM */}
      {activeSubTab === 'trainerteam' && (
        <VerantwortlicheView
          embedded
          officials={officials}
          userRole={userRole}
          onAddOfficial={onAddOfficial}
          onUpdateOfficial={onUpdateOfficial}
          onDeleteOfficial={onDeleteOfficial}
          onManualSave={onManualSave}
          isManualSavedSuccess={isManualSavedSuccess}
          clubProfile={clubProfile}
          onEditClubProfile={onEditClubProfile}
        />
      )}

      {/* SUB-TAB 3: NOMINIERUNG */}
      {activeSubTab === 'nominierung' &&
        (isReadOnlyGuest ? (
          <div className="bg-white border border-slate-300 rounded-3xl p-8 text-center max-w-lg mx-auto my-8 space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6 text-amber-700" />
            </div>
            <h2 className="text-lg font-black text-slate-900">Nominierung geschützt</h2>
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
          <SpielNominierungView
            players={players}
            events={events}
            nominations={nominations}
            taktikConfig={taktikConfig}
            userRole={userRole}
            currentUsername={currentUsername}
            onSaveNomination={onSaveNomination || (() => {})}
            onUpdateEvent={onUpdateEvent}
            onManualSave={onManualSave}
            isManualSavedSuccess={isManualSavedSuccess}
          />
        ))}

      {/* SUB-TAB 4: TAKTIKTAFEL */}
      {activeSubTab === 'taktik' &&
        (userRole === 'guest' ? (
          <div className="bg-white border border-slate-300 rounded-3xl p-8 text-center max-w-lg mx-auto my-8 space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6 text-amber-700" />
            </div>
            <h2 className="text-lg font-black text-slate-900">Taktiktafel geschützt</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Die Taktiktafel und Aufstellung sind nur für angemeldete Mitglieder sichtbar.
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
          <TaktiktafelView
            embedded
            players={players}
            events={events}
            userRole={userRole}
            savedTaktik={taktikConfig}
            onUpdateTaktik={onUpdateTaktik}
            onSaveAsStart={onSaveTaktikAsStart}
            onManualSave={onManualSave}
            isManualSavedSuccess={isManualSavedSuccess}
          />
        ))}

      {/* SUB-TAB 1: SPIELERKADER */}
      {activeSubTab === 'kader' && (
        <>
          {/* Inline upload error */}
          {uploadError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{uploadError}</span>
              </div>
              <button
                type="button"
                onClick={() => setUploadError(null)}
                className="p-1 text-rose-500 hover:text-rose-800 rounded-lg"
                aria-label="Fehlermeldung schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Player Grid Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {filteredPlayers.map((player) => {
          const posStyle = getPositionColor(player.position);
          const isFit = player.status === 'Fit';

          const metrics = playerMetricsMap.get(player.id)!;
          const {
            computedStats,
            latestMatchPerf,
            avgMatchNote,
            latestTrainPerf,
            avgTrainNote,
            perfRatingInfo,
            effectiveStarRating,
            formattedStarRating,
            totalGoals,
          } = metrics;
          const {
            spieleDabei,
            spieleFehlt,
            spieleGesamt,
            trainDabei,
            trainFehlt,
            trainGesamt,
            trainPct,
            isManual: isManualStats,
          } = computedStats;

          const selectedEventPerf = selectedEvent?.performanceRatings?.[player.id];

          const rsvp = getPlayerRsvp(player);
          const isAbsentOrSick =
            rsvp?.status === 'abgesagt' ||
            player.status === 'Verletzt' ||
            player.status === 'Abwesend';

          return (
            <div
              key={player.id}
              data-design-id={`kader-card-${player.id}`}
              className={`rounded-3xl p-5 flex flex-col justify-between hover:shadow-md transition-all group relative overflow-hidden ${
                player.isOffline
                  ? 'bg-slate-200 border-2 border-slate-400 text-slate-800 shadow-inner'
                  : isAbsentOrSick
                  ? 'bg-white border-2 border-rose-300 hover:border-rose-400'
                  : 'bg-white border border-slate-300 hover:border-red-400'
              }`}
            >
              <div>
                {/* Offline Banner if player is paused */}
                {player.isOffline && (
                  <div className="mb-3 py-1.5 px-3 rounded-2xl bg-amber-200 border border-amber-400 text-amber-950 text-[11px] font-black flex items-center justify-between shadow-2xs">
                    <span className="flex items-center gap-1.5">
                      <PowerOff className="w-3.5 h-3.5 text-amber-800" />
                      <span>Offline (Pausiert)</span>
                    </span>
                    <span className="text-[10px] text-amber-900 font-extrabold uppercase tracking-wider">
                      Im Kader inaktiv
                    </span>
                  </div>
                )}
                {/* Header: Profile Photo + Right Side Rückmeldung & Star Rating */}
                <div className="flex items-start justify-between gap-2.5 min-h-[196px]">
                  {/* Profile Photo Container */}
                  <div className="relative group/photo shrink-0">
                    <div
                      data-design-id={`kader-photo-${player.id}`}
                      className="w-24 h-24 sm:w-32 sm:h-32 rounded-3xl bg-slate-100 border-2 border-slate-300 flex items-center justify-center font-black font-mono text-2xl sm:text-3xl text-red-600 overflow-hidden shadow-sm relative"
                    >
                      {player.photoUrl ? (
                        <img
                          src={player.photoUrl}
                          alt={player.firstName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center">
                          <span className="text-2xl sm:text-3xl font-black">#{player.number}</span>
                          <span className="text-[10px] text-slate-400 font-sans font-bold">TG HILGEN</span>
                        </div>
                      )}
                    </div>

                    {/* Camera Upload Button */}
                    {isAdmin && (
                      <label
                        className="absolute -bottom-2 -right-2 p-2 rounded-full bg-red-600 hover:bg-red-500 text-white cursor-pointer shadow-md transition-all hover:scale-110 active:scale-95 z-10"
                        title="Spielerfoto hochladen / ändern"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Camera className="w-4 h-4" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleCardPhotoUpload(e, player.id)}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>

                  {/* Right Side: Position Badges + Rückmeldung Status + Star Rating with +/- */}
                  <div className="flex flex-col items-end gap-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-end gap-1 w-full min-h-[22px] whitespace-nowrap">
                      <span
                        className={`text-[9.5px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md border shrink-0 ${posStyle}`}
                      >
                        {player.position}
                      </span>
                      {player.isCaptain && (
                        <span
                          className="text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300 shrink-0"
                          title="Kapitän (C)"
                        >
                          C
                        </span>
                      )}
                      {player.isViceCaptain && (
                        <span
                          className="text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-300 shrink-0"
                          title="Vize-Kapitän (VC)"
                        >
                          VC
                        </span>
                      )}
                    </div>

                    {/* Rückmeldung direkt rechts neben dem Spielerprofil */}
                    {selectedEvent && (
                      player.isOffline ? (
                        <div
                          className="w-full min-h-[40px] flex flex-col justify-center rounded-xl px-2 py-1 border text-right bg-slate-100 border-slate-300 text-slate-600"
                          title="Offline-Spieler wird bei Spiel und Training nicht geführt"
                        >
                          <div className="text-[10px] font-black uppercase tracking-wide leading-tight truncate">
                            ⏸ Offline
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`w-full min-h-[40px] flex flex-col justify-center rounded-xl px-2 py-1 border text-right ${
                            rsvp?.status === 'abgesagt'
                              ? 'bg-rose-50 border-rose-300 text-rose-900'
                              : rsvp?.status === 'unsicher'
                              ? 'bg-amber-50 border-amber-300 text-amber-900'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          }`}
                          title={`Rückmeldung für ${selectedEvent.title} (${selectedEvent.date})`}
                        >
                          <div className="text-[10px] font-black uppercase tracking-wide leading-tight truncate">
                            {rsvp?.status === 'abgesagt'
                              ? '✗ Abgesagt'
                              : rsvp?.status === 'unsicher'
                              ? '! Unsicher'
                              : '✓ Dabei'}
                          </div>
                          {rsvp?.status === 'abgesagt' && (
                            <div
                              className="text-[10px] font-bold text-rose-700 leading-tight mt-0.5 truncate"
                              title={`${rsvp.reason || 'Absage'}${rsvp.note ? ` · ${rsvp.note}` : ''}`}
                            >
                              {rsvp.reason || 'Absage'}
                              {rsvp.note ? ` · ${rsvp.note}` : ''}
                            </div>
                          )}
                          {rsvp?.status === 'unsicher' && rsvp.reason && (
                            <div
                              className="text-[10px] font-semibold text-amber-800 leading-tight mt-0.5 truncate"
                              title={rsvp.reason}
                            >
                              {rsvp.reason}
                            </div>
                          )}
                          {rsvp?.status !== 'abgesagt' && rsvp?.status !== 'unsicher' && !isFit && (
                            <div className="text-[10px] font-bold text-rose-700 leading-tight mt-0.5 truncate">
                              ⚠️ {player.status}
                            </div>
                          )}
                        </div>
                      )
                    )}

                    {/* Star Rating Box with Embedded Number + Total Goals Badge directly underneath */}
                    <div className="flex flex-col items-center gap-1 mt-0.5">
                      <div className="flex flex-col items-center bg-slate-50 border border-slate-200 p-2 rounded-2xl shadow-inner">
                        <div
                          className="relative w-9 h-9 flex items-center justify-center"
                          title={
                            perfRatingInfo.averageRating !== null
                              ? `Leistungsnote: ${formattedStarRating}/10 (Ø Spiel & Training: ${formatStarRatingValue(perfRatingInfo.averageRating)}${perfRatingInfo.isManual ? ' · Manuell angepasst' : ''})`
                              : `Performance: ${formattedStarRating}/10 Sterne`
                          }
                        >
                          <svg viewBox="0 0 24 24" className="w-9 h-9 text-amber-400 fill-amber-400">
                            <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
                          </svg>
                          <span
                            className={`absolute inset-0 flex items-center justify-center text-slate-950 font-black font-mono pt-0.5 ${
                              formattedStarRating.includes('.') ? 'text-[10.5px]' : 'text-xs'
                            }`}
                          >
                            {formattedStarRating}
                          </span>
                        </div>

                        {perfRatingInfo.isManual ? (
                          <span className="text-[8.5px] font-black text-amber-700 leading-none mt-0.5 h-[10px]">
                            Man.
                          </span>
                        ) : perfRatingInfo.averageRating !== null ? (
                          <span
                            className="text-[8.5px] font-black text-emerald-700 leading-none mt-0.5 h-[10px]"
                            title="Durchschnitt aus Spiel- und Trainingsnoten"
                          >
                            Ø S/T
                          </span>
                        ) : (
                          <span className="h-[10px] leading-none mt-0.5" aria-hidden="true" />
                        )}

                        {/* Admin +/- buttons (+ optional reset to live average) */}
                        <div className="flex items-center gap-1 mt-1">
                          <button
                            disabled={!isAdmin || effectiveStarRating <= 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdatePlayerRating(player.id, -1);
                            }}
                            className={`w-4 h-4 rounded flex items-center justify-center font-bold text-xs transition-colors ${
                              isAdmin && effectiveStarRating > 1
                                ? 'bg-slate-200 hover:bg-rose-600 hover:text-white text-slate-700'
                                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            }`}
                            title={isAdmin ? 'Note manuell verringern' : 'Nur für Trainer / Admin N.Gökler'}
                          >
                            -
                          </button>
                          {isAdmin && perfRatingInfo.isManual && perfRatingInfo.averageRating !== null && onResetPlayerRatingAuto && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onResetPlayerRatingAuto(player.id);
                              }}
                              className="w-4 h-4 rounded flex items-center justify-center font-black text-[10px] bg-emerald-100 hover:bg-emerald-600 hover:text-white text-emerald-800 transition-colors"
                              title={`Zurück zum Ø Spiel & Training (${formatStarRatingValue(perfRatingInfo.averageRating)})`}
                            >
                              ↻
                            </button>
                          )}
                          <button
                            disabled={!isAdmin || effectiveStarRating >= 10}
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdatePlayerRating(player.id, 1);
                            }}
                            className={`w-4 h-4 rounded flex items-center justify-center font-bold text-xs transition-colors ${
                              isAdmin && effectiveStarRating < 10
                                ? 'bg-slate-200 hover:bg-emerald-600 hover:text-white text-slate-700'
                                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            }`}
                            title={isAdmin ? 'Note manuell erhöhen' : 'Nur für Trainer / Admin N.Gökler'}
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono font-black text-[11px] tabular-nums shadow-2xs"
                        title={`Erzielte Tore insgesamt: ${totalGoals}`}
                      >
                        <span aria-hidden="true" className="text-[11px] leading-none">⚽</span>
                        <span>{totalGoals}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Player Name & Jersey Number */}
                <div className="mt-3">
                  {editingNumberPlayerId === player.id ? (() => {
                    const parsedVal = parseInt(tempJerseyNumber, 10);
                    const duplicatePlayer = !isNaN(parsedVal) && players.find(p => p.id !== player.id && Number(p.number) === parsedVal);
                    const isValidNum = !isNaN(parsedVal) && parsedVal >= 1 && parsedVal <= 99;
                    return (
                      <div
                        className="mb-2 bg-red-50 p-2 rounded-xl border border-red-200"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black text-red-700">Nr.: #</span>
                          <input
                            type="number"
                            min="1"
                            max="99"
                            value={tempJerseyNumber}
                            onChange={(e) => setTempJerseyNumber(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                if (isValidNum && onUpdatePlayerNumber) {
                                  onUpdatePlayerNumber(player.id, parsedVal);
                                  setEditingNumberPlayerId(null);
                                }
                              } else if (e.key === 'Escape') {
                                setEditingNumberPlayerId(null);
                              }
                            }}
                            autoFocus
                            className={`w-16 px-1.5 py-0.5 text-xs font-black border-2 rounded-lg text-center ${
                              duplicatePlayer
                                ? 'border-amber-500 bg-amber-50 text-amber-950 ring-2 ring-amber-300'
                                : 'border-red-500 bg-white text-slate-900'
                            }`}
                          />
                          <button
                            type="button"
                            disabled={!isValidNum}
                            onClick={() => {
                              if (isValidNum && onUpdatePlayerNumber) {
                                onUpdatePlayerNumber(player.id, parsedVal);
                              }
                              setEditingNumberPlayerId(null);
                            }}
                            className={`p-1 rounded-md text-white transition-colors ${
                              !isValidNum
                                ? 'bg-slate-300 cursor-not-allowed opacity-60'
                                : 'bg-red-600 hover:bg-red-500'
                            }`}
                            title={duplicatePlayer ? `Trotzdem auf #${parsedVal} setzen` : 'Trikotnummer speichern'}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNumberPlayerId(null)}
                            className="p-1 rounded-md bg-slate-200 hover:bg-slate-300 text-slate-700 transition-colors"
                            title="Abbrechen"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {duplicatePlayer && (
                          <div className="mt-2 p-2 rounded-xl bg-amber-100 border border-amber-300 text-amber-950 text-[11px] font-bold space-y-1.5 shadow-2xs">
                            <div className="flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                              <span>Trikot #{parsedVal} trägt aktuell {duplicatePlayer.firstName}.</span>
                            </div>
                            {onSwapPlayerNumbers && (
                              <button
                                type="button"
                                onClick={() => {
                                  onSwapPlayerNumbers(player.id, duplicatePlayer.id);
                                  setEditingNumberPlayerId(null);
                                }}
                                className="w-full py-1 px-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-black text-[10px] transition-colors"
                              >
                                ⇄ Nummern tauschen ({player.firstName} #{parsedVal} ↔ {duplicatePlayer.firstName} #{player.number})
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })() : (
                    <div className="min-h-[52px] flex flex-col justify-start">
                      <h3 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-1.5 flex-nowrap min-w-0">
                        {isAdmin && onUpdatePlayerNumber ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingNumberPlayerId(player.id);
                              setTempJerseyNumber(String(player.number));
                            }}
                            className="inline-flex items-center gap-1 text-red-600 bg-red-50 hover:bg-red-100 px-2 py-0.5 rounded-lg border border-red-200 hover:border-red-400 transition-colors cursor-pointer shrink-0"
                            title="Klicken zum Ändern der Rückennummer"
                          >
                            <span>#{player.number}</span>
                            <Edit3 className="w-3 h-3 text-red-500" />
                          </button>
                        ) : (
                          <span className="inline-flex items-center text-red-600 bg-red-50 px-1.5 py-0.2 rounded-lg border border-red-200 shrink-0">
                            #{player.number}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectPlayer(player)}
                          className="hover:text-red-600 transition-colors text-left cursor-pointer truncate min-w-0"
                        >
                          {player.firstName} {player.lastName}
                        </button>
                        {player.nickname && (
                          <span className="text-xs text-slate-400 font-normal shrink-0">
                            "{player.nickname}"
                          </span>
                        )}
                      </h3>
                      <div
                        className="text-xs text-slate-500 font-medium mt-0.5 cursor-pointer truncate"
                        onClick={() => onSelectPlayer(player)}
                        title={`Jahrgang ${player.birthYear} · ${player.position}${player.secondaryPosition ? ` (${player.secondaryPosition})` : ''}`}
                      >
                        Jahrgang {player.birthYear} · {player.position} {player.secondaryPosition ? `(${player.secondaryPosition})` : ''}
                      </div>
                    </div>
                  )}
                </div>

                {/* 2-Spalten-Statistik: NUR Spiele (Gesamt / Dabei / Fehlt) & Training (Gesamt / Dabei / Fehlt / %) */}
                <div
                  onClick={() => onSelectPlayer(player)}
                  className={`mt-3 grid grid-cols-2 gap-2 ${isAdmin ? 'cursor-pointer' : ''}`}
                  title={
                    isAdmin
                      ? 'Klicken um Spiele (Dabei/Fehlt) & Training (Dabei/Fehlt) direkt zu bearbeiten'
                      : 'Automatische Statistik aus Kalender'
                  }
                >
                  {/* Spiele Block */}
                  <div className="bg-blue-50/70 border border-blue-200 hover:border-blue-300 rounded-2xl px-2.5 py-2 transition-colors">
                    <div className="text-[10px] font-black uppercase tracking-wider text-blue-900 text-center border-b border-blue-200/80 pb-1 flex items-center justify-center gap-1">
                      <span>Spiele</span>
                      <span className="text-[8px] font-bold px-1 rounded bg-white/80 text-blue-700 border border-blue-200">
                        {isManualStats ? 'Man.' : 'Auto'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 text-center pt-1.5 font-mono tabular-nums">
                      <div>
                        <span className="text-[9px] font-sans font-bold text-slate-500 block leading-none">
                          Ges.
                        </span>
                        <span className="text-xs font-black text-slate-900 mt-0.5 block">
                          {spieleGesamt}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] font-sans font-bold text-emerald-700 block leading-none">
                          Dabei
                        </span>
                        <span className="text-xs font-black text-emerald-700 mt-0.5 block">
                          {spieleDabei}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] font-sans font-bold text-rose-700 block leading-none">
                          Fehlt
                        </span>
                        <span className="text-xs font-black text-rose-700 mt-0.5 block">
                          {spieleFehlt}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Training Block */}
                  <div className="bg-emerald-50/70 border border-emerald-200 hover:border-emerald-300 rounded-2xl px-2 py-2 transition-colors">
                    <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 text-center border-b border-emerald-200/80 pb-1 flex items-center justify-center gap-1">
                      <span>Training</span>
                      {isAdmin && <Edit3 className="w-2.5 h-2.5 text-emerald-700" />}
                    </div>
                    <div className="grid grid-cols-4 text-center pt-1.5 font-mono tabular-nums">
                      <div>
                        <span className="text-[9px] font-sans font-bold text-slate-500 block leading-none">
                          Ges.
                        </span>
                        <span className="text-xs font-black text-slate-900 mt-0.5 block">
                          {trainGesamt}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] font-sans font-bold text-emerald-700 block leading-none">
                          Dabei
                        </span>
                        <span className="text-xs font-black text-emerald-700 mt-0.5 block">
                          {trainDabei}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] font-sans font-bold text-rose-700 block leading-none">
                          Fehlt
                        </span>
                        <span className="text-xs font-black text-rose-700 mt-0.5 block">
                          {trainFehlt}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] font-sans font-bold text-slate-500 block leading-none">
                          %
                        </span>
                        <span className="text-xs font-black text-emerald-800 mt-0.5 block">
                          {trainPct}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Kompakte Spiel- & Trainings-Leistungsnoten (klein sichtbar im Profil) */}
                <div className="mt-2 px-2.5 py-1.5 rounded-xl bg-amber-50/70 border border-amber-200/90 flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-black text-amber-900 flex items-center gap-1 shrink-0">
                    <Award className="w-3 h-3 text-amber-600" />
                    <span>Noten:</span>
                  </span>
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <span
                      className="px-1.5 py-0.5 rounded bg-white border border-amber-200 font-bold text-slate-800"
                      title={
                        latestMatchPerf
                          ? `Letztes Spiel (${latestMatchPerf.title}): ${latestMatchPerf.score}/10${latestMatchPerf.note ? ` – ${latestMatchPerf.note}` : ''}`
                          : 'Noch keine Spiel-Note aus Kalender'
                      }
                    >
                      Spiel:{' '}
                      <strong className={avgMatchNote ? 'text-blue-700' : 'text-slate-400'}>
                        {avgMatchNote ?? '–'}
                      </strong>
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded bg-white border border-amber-200 font-bold text-slate-800"
                      title={
                        latestTrainPerf
                          ? `Letztes Training (${latestTrainPerf.date}): ${latestTrainPerf.score}/10${latestTrainPerf.note ? ` – ${latestTrainPerf.note}` : ''}`
                          : 'Noch keine Trainings-Note aus Kalender'
                      }
                    >
                      Tr.:{' '}
                      <strong className={avgTrainNote ? 'text-emerald-700' : 'text-slate-400'}>
                        {avgTrainNote ?? '–'}
                      </strong>
                    </span>
                    {selectedEventPerf && typeof selectedEventPerf.score === 'number' && selectedEventPerf.score > 0 && (
                      <span
                        className="px-1.5 py-0.5 rounded bg-amber-500 text-white font-black"
                        title={`Note für ${selectedEvent?.title}: ${selectedEventPerf.score}/10${selectedEventPerf.note ? ` – ${selectedEventPerf.note}` : ''}`}
                      >
                        ★{selectedEventPerf.score}
                      </span>
                    )}
                  </div>
                </div>

                {/* Strong Foot Direct Selector (User Request 6) */}
                <div className="mt-3 p-2 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-600">Starker Fuß:</span>
                  {isAdmin ? (
                    <div className="flex items-center gap-1">
                      {(['Rechts', 'Links', 'Beidfüßig'] as const).map((foot) => {
                        const isSelected = player.strongFoot === foot || (foot === 'Rechts' && (player.strongFoot as any) === 'Rechtsfuß') || (foot === 'Links' && (player.strongFoot as any) === 'Linksfuß');
                        const label = foot === 'Rechts' ? 'Rechtsfuß' : foot === 'Links' ? 'Linksfuß' : 'Beidfüßig';
                        return (
                          <button
                            key={foot}
                            type="button"
                            onClick={() => onUpdatePlayerStrongFoot(player.id, foot)}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all ${
                              isSelected
                                ? 'bg-red-600 text-white shadow-xs'
                                : 'bg-white hover:bg-slate-200 text-slate-700 border border-slate-200'
                            }`}
                            title={`Klick um ${player.firstName} auf ${label} einzustellen`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-white text-slate-700 border border-slate-200">
                      👟 {player.strongFoot === 'Links' || (player.strongFoot as any) === 'Linksfuß' ? 'Linksfuß' : player.strongFoot === 'Beidfüßig' ? 'Beidfüßig' : 'Rechtsfuß'}
                    </span>
                  )}
                </div>

                {/* Telefon & WhatsApp Schnellanbindung (für Gäste ausgeblendet) */}
                {userRole !== 'guest' && player.phone && (
                  <div className="mt-2.5 p-2 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-slate-700">
                      <Phone className="w-3.5 h-3.5 text-slate-500" />
                      <span>{player.phone}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <a
                        href={`https://wa.me/${player.phone.replace(/^0/, '49').replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1 shadow-xs transition-colors"
                        title="WhatsApp schreiben"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>WhatsApp</span>
                      </a>
                      <a
                        href={`tel:${player.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        className="p-1 rounded-lg text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                        title="Anrufen"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Card Footer */}
              <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => onSelectPlayer(player)}
                  className="text-xs font-bold text-red-600 hover:text-red-700 transition-colors flex items-center gap-1"
                >
                  <span>Profil & Details</span>
                  <span>→</span>
                </button>

                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <label
                      className="text-[11px] font-bold text-slate-600 hover:text-red-600 cursor-pointer flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Camera className="w-3.5 h-3.5 text-red-600" />
                      <span>Foto</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleCardPhotoUpload(e, player.id)}
                        className="hidden"
                      />
                    </label>
                  )}

                  {/* Offline / Online Toggle Button (User Request) */}
                  {isAdmin && onTogglePlayerOffline && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePlayerOffline(player.id);
                      }}
                      className={`px-2 py-1 rounded-xl text-[10px] font-black flex items-center gap-1 transition-all shadow-2xs ${
                        player.isOffline
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300'
                      }`}
                      title={
                        player.isOffline
                          ? `${player.firstName} wieder aktivieren (Online / Aktiv setzen)`
                          : `${player.firstName} offline setzen (pausieren, statt komplett zu löschen)`
                      }
                    >
                      {player.isOffline ? (
                        <>
                          <Power className="w-3 h-3 text-white" />
                          <span>Online</span>
                        </>
                      ) : (
                        <>
                          <PowerOff className="w-3 h-3 text-amber-700" />
                          <span>Offline</span>
                        </>
                      )}
                    </button>
                  )}

                  {isAdmin && onDeletePlayer && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeletePlayer(player);
                      }}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      title="Spieler endgültig aus Kader entfernen"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {!isAdmin && (
                    <span className="text-[10px] text-slate-400 font-mono">TG Hilgen 04</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
          </div>
        </>
      )}

      {/* In-app confirmation modal for removing player */}
      {confirmDeletePlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">Spieler entfernen?</h3>
                <p className="text-xs text-slate-500">TG Hilgen 04 C1 Kader</p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
              <div className="font-black text-slate-900 text-sm">
                #{confirmDeletePlayer.number} {confirmDeletePlayer.firstName} {confirmDeletePlayer.lastName || ''}
              </div>
              <div className="text-xs text-slate-500">
                Position: {confirmDeletePlayer.position} {userRole !== 'guest' && confirmDeletePlayer.phone ? `· 📞 ${confirmDeletePlayer.phone}` : ''}
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Möchtest du <strong>{confirmDeletePlayer.firstName}</strong> wirklich endgültig aus dem Kader entfernen?
            </p>

            <div className="space-y-2 pt-1">
              {onTogglePlayerOffline && !confirmDeletePlayer.isOffline && (
                <button
                  type="button"
                  onClick={() => {
                    onTogglePlayerOffline(confirmDeletePlayer.id);
                    setConfirmDeletePlayer(null);
                  }}
                  className="w-full py-2.5 rounded-xl font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 transition-colors text-xs flex items-center justify-center gap-1.5 border border-amber-300"
                >
                  <PowerOff className="w-3.5 h-3.5 text-amber-700" />
                  <span>Stattdessen nur offline setzen (pausieren)</span>
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeletePlayer(null)}
                  className="py-2.5 rounded-xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors text-xs"
                >
                  Abbrechen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onDeletePlayer) {
                      onDeletePlayer(confirmDeletePlayer.id);
                    }
                    setConfirmDeletePlayer(null);
                  }}
                  className="py-2.5 rounded-xl font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors shadow-xs active:scale-95 text-xs flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Endgültig löschen</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
