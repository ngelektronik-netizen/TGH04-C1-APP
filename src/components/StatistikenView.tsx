import React, { useMemo, useState } from 'react';
import {
  Player,
  StatistikenSubTab,
  TeamEvent,
  UiCustomListOrders,
  UserRole,
} from '../types/football';
import {
  BarChart3,
  Check,
  Save,
  Search,
  SlidersHorizontal,
  Star,
  TrendingUp,
  X,
} from 'lucide-react';
import { PerformanceGraph } from './PerformanceGraph';
import { SectionBannerContainer, SectionBannerEditButton } from './SectionBannerCustomizer';
import { SubPageTabBar, resolveSubPageTabOrder } from './SubPageTabBar';
import {
  computePlayerCombinedPerformanceRating,
  computePlayerDetailedKalenderStats,
  computePlayerMatchTrainingStats,
  computePlayerTotalGoals,
  formatStarRatingValue,
  isCalendarEventCancelled,
  isCalendarEventFinalized,
} from '../utils/playerStats';
import { isAuthenticPlayerPhoto } from '../utils/photoStorage';

export const DEFAULT_STATISTIKEN_TAB_ORDER: StatistikenSubTab[] = [
  'training_spiel',
  'kader_statistik',
  'performance_grafik',
];

interface StatistikenViewProps {
  events: TeamEvent[];
  players: Player[];
  userRole: UserRole;
  onManualSave?: () => void;
  isManualSavedSuccess?: boolean;
  onQuickUpdatePlayerRating?: (eventId: string, playerId: string, score: number) => void;
  listOrders?: UiCustomListOrders;
  onUpdateListOrders?: (patch: Partial<UiCustomListOrders>) => void;
}

function formatDateGermanShort(dateStr: string): string {
  const dt = new Date(`${dateStr}T12:00:00`);
  if (isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('de-DE', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatEventColHeader(dateStr: string): string {
  const dt = new Date(`${dateStr}T12:00:00`);
  if (isNaN(dt.getTime())) return dateStr;
  const wd = dt.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');
  const dm = dt.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
  return `${wd} ${dm}`;
}

export const StatistikenView: React.FC<StatistikenViewProps> = ({
  events,
  players,
  userRole,
  onManualSave,
  isManualSavedSuccess,
  onQuickUpdatePlayerRating,
  listOrders,
  onUpdateListOrders,
}) => {
  const isAdmin = userRole === 'admin' || userRole === 'trainer' || userRole === 'admin2';
  const isGuest = userRole === 'guest' || userRole === 'mitglied';
  const canReorderTabs = isAdmin && Boolean(onUpdateListOrders);

  const orderedTabs = useMemo<StatistikenSubTab[]>(
    () => resolveSubPageTabOrder(listOrders?.statistikenTabOrder, DEFAULT_STATISTIKEN_TAB_ORDER),
    [listOrders?.statistikenTabOrder]
  );

  const [activeSubTab, setActiveSubTab] = useState<StatistikenSubTab>(() => orderedTabs[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [matrixEventFilter, setMatrixEventFilter] = useState<'alle' | 'training' | 'spiele'>(
    'alle'
  );
  const [kaderStatFilter, setKaderStatFilter] = useState<
    | 'alle'
    | 'tore'
    | 'training_anzahl'
    | 'spiele_anzahl'
    | 'leistung_training'
    | 'leistung_spiel'
    | 'gelbe_karten'
    | 'rote_karten'
  >('alle');
  const [kaderStatSort, setKaderStatSort] = useState<'number' | 'value'>('number');
  const [selectedStatAbsence, setSelectedStatAbsence] = useState<{
    playerName: string;
    playerNumber: number;
    dateLabel: string;
    eventTypeLabel: string;
    reason: string;
    note?: string;
    isUnexcused: boolean;
  } | null>(null);

  const activeStatsPlayers = useMemo(
    () =>
      [...players]
        .filter((p) => !p.isOffline)
        .sort(
          (a, b) =>
            (Number(a.number) || 999) - (Number(b.number) || 999) ||
            a.firstName.localeCompare(b.firstName, 'de')
        ),
    [players]
  );

  const chronologicalTrainings = useMemo(
    () =>
      events
        .filter((ev) => ev.type === 'training' && !isCalendarEventCancelled(ev))
        .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '')),
    [events]
  );

  const chronologicalMatches = useMemo(
    () =>
      events
        .filter(
          (ev) =>
            (ev.type === 'spiel' || ev.type === 'turnier') && !isCalendarEventCancelled(ev)
        )
        .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '')),
    [events]
  );

  const chronologicalMatrixEvents = useMemo(() => {
    if (matrixEventFilter === 'training') return chronologicalTrainings;
    if (matrixEventFilter === 'spiele') return chronologicalMatches;
    return events
      .filter(
        (ev) =>
          (ev.type === 'training' || ev.type === 'spiel' || ev.type === 'turnier') &&
          !isCalendarEventCancelled(ev)
      )
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
  }, [events, matrixEventFilter, chronologicalTrainings, chronologicalMatches]);

  return (
    <div className="space-y-6">
      {/* Main Statistiken Header & Compact Reorderable Sub-Pages */}
      <SectionBannerContainer
        sectionId="trainer"
        defaultBorderClass="border border-slate-200"
        className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm"
      >
        <div className="relative z-10">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-5 h-5 text-red-600" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Statistiken · Training, Spiel &amp; Kader
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Leistungsauswertung, Trainings- &amp; Spielbeteiligung der TG Hilgen 04 C1-Junioren
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isGuest && onManualSave && (
                <button
                  type="button"
                  onClick={onManualSave}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-black rounded-xl shadow-xs transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                    isManualSavedSuccess
                      ? 'bg-red-700 text-white ring-2 ring-red-300'
                      : 'bg-red-600 hover:bg-red-700 text-white'
                  }`}
                  title="Statistikänderungen speichern"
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

              <SectionBannerEditButton
                sectionId="trainer"
                label="Statistiken · Training, Spiel & Kader"
              />
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200">
            <SubPageTabBar<StatistikenSubTab>
              items={[
                {
                  id: 'training_spiel',
                  label: `Training/Spiel Statistik (${chronologicalTrainings.length}/${chronologicalMatches.length})`,
                  icon: <BarChart3 className="w-3.5 h-3.5" />,
                  tone: 'sky',
                  title: 'Anwesenheit, Quote & Punkte je Termin',
                },
                {
                  id: 'kader_statistik',
                  label: `Kader Statistik (${activeStatsPlayers.length})`,
                  icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
                  tone: 'red',
                  title: 'Tore, Training/Spiel, Punkte & Karten je Spieler',
                },
                {
                  id: 'performance_grafik',
                  label: 'Performance-Grafik',
                  icon: <TrendingUp className="w-3.5 h-3.5" />,
                  tone: 'indigo',
                  title: 'Formkurve & Bewertungsverlauf im Vergleich',
                },
              ]}
              defaultOrder={DEFAULT_STATISTIKEN_TAB_ORDER}
              savedOrder={listOrders?.statistikenTabOrder}
              activeTab={activeSubTab}
              onSelectTab={setActiveSubTab}
              canReorder={canReorderTabs}
              onUpdateOrder={(nextOrder) => onUpdateListOrders?.({ statistikenTabOrder: nextOrder })}
              colorScope="statistiken"
              savedColors={listOrders?.tabColors}
              onUpdateTabColors={(nextColors) => onUpdateListOrders?.({ tabColors: nextColors })}
              rightSlot={
                activeSubTab !== 'performance_grafik' ? (
                  <div className="relative w-full sm:w-60">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Spieler (Name / #Nr)..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
                    />
                  </div>
                ) : undefined
              }
            />
          </div>
        </div>
      </SectionBannerContainer>

      {/* SUB-PAGE 1: TRAINING / SPIEL STATISTIK */}
      {activeSubTab === 'training_spiel' && (() => {
        const q = searchQuery.trim().toLowerCase();
        const filteredStatsPlayers = activeStatsPlayers.filter((pl) => {
          if (!q) return true;
          const hay =
            `${pl.number} #${pl.number} ${pl.firstName} ${pl.lastName} ${pl.nickname || ''}`.toLowerCase();
          return hay.includes(q);
        });
        const totalTrainPctSum = filteredStatsPlayers.reduce(
          (sum, pl) => sum + computePlayerMatchTrainingStats(pl, events).trainPct,
          0
        );
        const totalMatchPctSum = filteredStatsPlayers.reduce((sum, pl) => {
          const st = computePlayerMatchTrainingStats(pl, events);
          const pct =
            st.spieleGesamt > 0 ? Math.round((st.spieleDabei / st.spieleGesamt) * 100) : 0;
          return sum + pct;
        }, 0);
        const avgTrainQuote =
          filteredStatsPlayers.length > 0
            ? Math.round(totalTrainPctSum / filteredStatsPlayers.length)
            : 0;
        const avgMatchQuote =
          filteredStatsPlayers.length > 0
            ? Math.round(totalMatchPctSum / filteredStatsPlayers.length)
            : 0;

        return (
          <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-sky-600 shrink-0" />
                  <span>Training/Spiel Statistik · Einzelauswertung</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sortiert nach Trikotnummer · Links Gesamtwerte für Training &amp; Spiel · Rechts alle Termine mit{' '}
                  <strong className="text-emerald-700">Dabei (✓ / ✗)</strong> &amp;{' '}
                  <strong className="text-amber-700">Punkt (1–10)</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="inline-flex rounded-xl border border-slate-300 bg-white p-0.5">
                  {(
                    [
                      { id: 'alle', label: `Alle (${chronologicalTrainings.length + chronologicalMatches.length})` },
                      { id: 'training', label: `Training (${chronologicalTrainings.length})` },
                      { id: 'spiele', label: `Spiele (${chronologicalMatches.length})` },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMatrixEventFilter(opt.id)}
                      className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors whitespace-nowrap ${
                        matrixEventFilter === opt.id
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <span className="text-xs font-bold text-slate-600 px-2 whitespace-nowrap tabular-nums">
                  Ø Training {avgTrainQuote}% · Ø Spiel {avgMatchQuote}%
                </span>
              </div>
            </div>

            {selectedStatAbsence && (
              <div className="mx-4 sm:mx-5 mt-3 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-black uppercase tracking-wide ${
                        selectedStatAbsence.isUnexcused
                          ? 'bg-rose-700 text-white'
                          : 'bg-rose-600 text-white'
                      }`}
                    >
                      {selectedStatAbsence.reason}
                    </span>
                    <span className="font-black text-slate-900">
                      #{selectedStatAbsence.playerNumber} {selectedStatAbsence.playerName}
                    </span>
                    <span className="text-[11px] font-mono text-slate-600">
                      · {selectedStatAbsence.eventTypeLabel} am {selectedStatAbsence.dateLabel}
                    </span>
                  </div>
                  {selectedStatAbsence.note && (
                    <p className="text-xs text-rose-900 font-medium">
                      Notiz: {selectedStatAbsence.note}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStatAbsence(null)}
                  className="p-1 rounded-lg text-rose-500 hover:text-rose-800 hover:bg-rose-100 shrink-0"
                  title="Schließen"
                  aria-label="Abwesenheitsgrund schließen"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {filteredStatsPlayers.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Keine Spieler für &bdquo;{searchQuery}&ldquo; gefunden.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-max min-w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100/90 border-b border-slate-200 text-slate-700">
                      <th
                        rowSpan={2}
                        className="sticky left-0 z-20 bg-slate-100 px-3 py-2.5 text-left font-black text-slate-800 border-r border-slate-200 min-w-[205px] sm:min-w-[240px]"
                      >
                        Spieler (#Nr · Name · ⭐ · ⚽)
                      </th>
                      <th
                        colSpan={4}
                        className="px-2.5 py-1.5 text-center font-black text-emerald-900 bg-emerald-50/70 border-r-2 border-slate-300 border-b border-slate-200 whitespace-nowrap"
                      >
                        🏃 Training
                      </th>
                      <th
                        colSpan={4}
                        className="px-2.5 py-1.5 text-center font-black text-red-900 bg-red-50/70 border-r-2 border-slate-300 border-b border-slate-200 whitespace-nowrap"
                      >
                        🏆 Spiele
                      </th>

                      {chronologicalMatrixEvents.map((ev) => {
                        const isMatch = ev.type === 'spiel' || ev.type === 'turnier';
                        const isFinalized = isCalendarEventFinalized(ev);
                        return (
                          <th
                            key={ev.id}
                            colSpan={2}
                            title={`${isMatch ? 'Spiel' : 'Training'}: ${ev.title}${ev.opponent ? ` (${ev.opponent})` : ''} · ${formatDateGermanShort(ev.date)} (${ev.time} Uhr)`}
                            className={`px-2 py-1.5 text-center font-black border-r border-slate-300 whitespace-nowrap ${
                              isMatch
                                ? 'bg-red-50/60 text-red-900'
                                : isFinalized
                                ? 'bg-slate-50 text-slate-900'
                                : 'bg-emerald-50/50 text-emerald-900'
                            }`}
                          >
                            <div className="flex items-center justify-center gap-1 text-[11px] font-mono">
                              <span>{isMatch ? '🏆' : '🏃'}</span>
                              <span>{formatEventColHeader(ev.date)}</span>
                            </div>
                          </th>
                        );
                      })}
                    </tr>

                    <tr className="bg-slate-50 border-b-2 border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <th className="px-2 py-1 text-center border-r border-slate-200 whitespace-nowrap">
                        Ges.
                      </th>
                      <th className="px-2 py-1 text-center text-emerald-800 bg-emerald-50/50 border-r border-slate-200 whitespace-nowrap">
                        Dabei
                      </th>
                      <th className="px-2 py-1 text-center text-rose-800 bg-rose-50/50 border-r border-slate-200 whitespace-nowrap">
                        Fehlt
                      </th>
                      <th className="px-2 py-1 text-center text-sky-900 bg-sky-50/60 border-r-2 border-slate-300 whitespace-nowrap">
                        %
                      </th>

                      <th className="px-2 py-1 text-center border-r border-slate-200 whitespace-nowrap">
                        Ges.
                      </th>
                      <th className="px-2 py-1 text-center text-emerald-800 bg-emerald-50/50 border-r border-slate-200 whitespace-nowrap">
                        Dabei
                      </th>
                      <th className="px-2 py-1 text-center text-rose-800 bg-rose-50/50 border-r border-slate-200 whitespace-nowrap">
                        Fehlt
                      </th>
                      <th className="px-2 py-1 text-center text-sky-900 bg-sky-50/60 border-r-2 border-slate-300 whitespace-nowrap">
                        %
                      </th>

                      {chronologicalMatrixEvents.map((ev) => (
                        <React.Fragment key={`${ev.id}-sub`}>
                          <th className="px-2 py-1 text-center border-r border-slate-200 whitespace-nowrap">
                            Dabei
                          </th>
                          <th className="px-2 py-1 text-center border-r border-slate-300 whitespace-nowrap">
                            Punkt
                          </th>
                        </React.Fragment>
                      ))}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {filteredStatsPlayers.map((pl, rowIdx) => {
                      const st = computePlayerMatchTrainingStats(pl, events);
                      const starPerf = computePlayerCombinedPerformanceRating(pl, events);
                      const starFormatted = formatStarRatingValue(starPerf.rating);
                      const totalGoals = computePlayerTotalGoals(pl, events);
                      const trainPctBadgeClass =
                        st.trainPct >= 75
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : st.trainPct >= 50
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : 'bg-rose-100 text-rose-800 border-rose-300';
                      const spielePct =
                        st.spieleGesamt > 0
                          ? Math.round((st.spieleDabei / st.spieleGesamt) * 100)
                          : 0;
                      const spielePctBadgeClass =
                        spielePct >= 75
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : spielePct >= 50
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : 'bg-rose-100 text-rose-800 border-rose-300';
                      const rowBg = rowIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40';
                      const firstLower = pl.firstName.toLowerCase().trim();
                      const fullLower = `${pl.firstName} ${pl.lastName}`.toLowerCase().trim();

                      return (
                        <tr key={pl.id} className={`${rowBg} hover:bg-sky-50/40 transition-colors`}>
                          <td
                            className={`sticky left-0 z-10 ${
                              rowIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50'
                            } px-3 py-2 border-r border-slate-200`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-8 h-8 aspect-square rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-slate-100 flex items-center justify-center font-mono font-bold text-[10px] text-red-600">
                                {isAuthenticPlayerPhoto(pl.photoUrl) ? (
                                  <img
                                    src={pl.photoUrl}
                                    alt={pl.firstName}
                                    className="w-full h-full object-cover object-top block"
                                  />
                                ) : (
                                  <span>#{pl.number}</span>
                                )}
                              </div>
                              <span className="font-mono font-black text-xs text-red-600 w-7 shrink-0 tabular-nums">
                                #{pl.number}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="font-black text-slate-900 truncate">
                                    {pl.firstName} {pl.lastName}
                                  </span>
                                  {pl.isCaptain && (
                                    <span className="px-1 py-0.2 rounded bg-amber-400 text-slate-950 font-black text-[9px] shrink-0">
                                      C
                                    </span>
                                  )}
                                  {pl.isViceCaptain && (
                                    <span className="px-1 py-0.2 rounded bg-slate-700 text-white font-black text-[9px] shrink-0">
                                      VC
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-mono font-black text-[10px] shrink-0 tabular-nums"
                                title="Kombinierte Leistungsbewertung (Spiel & Training)"
                              >
                                <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-400" />
                                {starFormatted}
                              </span>
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono font-black text-[10px] shrink-0 tabular-nums"
                                title={`Erzielte Tore insgesamt: ${totalGoals}`}
                              >
                                <span aria-hidden="true" className="text-[10px] leading-none">
                                  ⚽
                                </span>
                                <span>{totalGoals}</span>
                              </span>
                            </div>
                          </td>

                          {/* Training Summary */}
                          <td className="px-2 py-2 text-center font-mono font-black text-slate-900 border-r border-slate-200 tabular-nums">
                            {st.trainGesamt}
                          </td>
                          <td className="px-2 py-2 text-center font-mono font-black text-emerald-700 bg-emerald-50/40 border-r border-slate-200 tabular-nums">
                            {st.trainDabei}
                          </td>
                          <td className="px-2 py-2 text-center font-mono font-black text-rose-700 bg-rose-50/40 border-r border-slate-200 tabular-nums">
                            {st.trainFehlt}
                          </td>
                          <td className="px-2 py-2 text-center border-r-2 border-slate-300 bg-sky-50/40">
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded-md border font-mono font-black text-[11px] tabular-nums ${trainPctBadgeClass}`}
                            >
                              {st.trainPct}%
                            </span>
                          </td>

                          {/* Spiele Summary */}
                          <td className="px-2 py-2 text-center font-mono font-black text-slate-900 border-r border-slate-200 tabular-nums">
                            {st.spieleGesamt}
                          </td>
                          <td className="px-2 py-2 text-center font-mono font-black text-emerald-700 bg-emerald-50/40 border-r border-slate-200 tabular-nums">
                            {st.spieleDabei}
                          </td>
                          <td className="px-2 py-2 text-center font-mono font-black text-rose-700 bg-rose-50/40 border-r border-slate-200 tabular-nums">
                            {st.spieleFehlt}
                          </td>
                          <td className="px-2 py-2 text-center border-r-2 border-slate-300 bg-sky-50/40">
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded-md border font-mono font-black text-[11px] tabular-nums ${spielePctBadgeClass}`}
                            >
                              {spielePct}%
                            </span>
                          </td>

                          {/* Per-Event Matrix Cells */}
                          {chronologicalMatrixEvents.map((ev) => {
                            const att = (ev.attendees || []).find(
                              (a) =>
                                a.playerId === pl.id ||
                                a.playerName.toLowerCase().trim() === firstLower ||
                                a.playerName.toLowerCase().trim() === fullLower
                            );
                            const isFinalized = isCalendarEventFinalized(ev);
                            const isMatch = ev.type === 'spiel' || ev.type === 'turnier';
                            const scoreVal = ev.performanceRatings?.[pl.id]?.score;
                            const hasPositiveScore =
                              typeof scoreVal === 'number' && scoreVal > 0;

                            let dabeiCell: React.ReactNode = (
                              <span className="text-slate-300 font-bold" title="Noch offen">
                                –
                              </span>
                            );
                            if (hasPositiveScore) {
                              dabeiCell = (
                                <span
                                  className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black"
                                  title="Dabei (Benotet)"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </span>
                              );
                            } else if (att?.status === 'abgesagt') {
                              const isUnexcused = att.reason === 'Unentschuldigt';
                              const reasonHeading = isUnexcused
                                ? 'Unentschuldigt'
                                : att.reason?.trim() || 'Abgesagt (ohne Angabe)';
                              dabeiCell = (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedStatAbsence({
                                      playerName: `${pl.firstName} ${pl.lastName}`.trim(),
                                      playerNumber: pl.number,
                                      dateLabel: formatDateGermanShort(ev.date),
                                      eventTypeLabel: isMatch ? 'Spiel' : 'Training',
                                      reason: reasonHeading,
                                      note: att.note?.trim() || undefined,
                                      isUnexcused,
                                    });
                                  }}
                                  className={`inline-flex items-center justify-center w-5 h-5 rounded-full font-black cursor-pointer hover:scale-115 active:scale-95 transition-transform focus:outline-none focus:ring-2 focus:ring-rose-400 ${
                                    isUnexcused
                                      ? 'bg-rose-700 text-white text-[10px]'
                                      : 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                                  }`}
                                  title={`${reasonHeading}${att.note ? ` – ${att.note}` : ''} (Klicken für Details)`}
                                  aria-label={`Absagegrund anzeigen: ${reasonHeading}`}
                                >
                                  {isUnexcused ? 'U' : <X className="w-3.5 h-3.5" />}
                                </button>
                              );
                            } else if (att?.status === 'unsicher') {
                              dabeiCell = (
                                <span
                                  className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-100 text-amber-800 font-black text-[11px]"
                                  title="Unsicher"
                                >
                                  ?
                                </span>
                              );
                            } else if (att?.status === 'zugesagt' || isFinalized) {
                              dabeiCell = (
                                <span
                                  className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black"
                                  title="Dabei (Ja)"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </span>
                              );
                            }

                            const pointBadgeClass =
                              typeof scoreVal === 'number' && scoreVal > 0
                                ? scoreVal >= 8
                                  ? 'bg-emerald-600 text-white'
                                  : scoreVal >= 5
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-rose-600 text-white'
                                : '';

                            return (
                              <React.Fragment key={`${pl.id}-${ev.id}`}>
                                <td className="px-2 py-2 text-center border-r border-slate-100">
                                  {dabeiCell}
                                </td>
                                <td className="px-2 py-2 text-center border-r border-slate-300 font-mono tabular-nums">
                                  {typeof scoreVal === 'number' && scoreVal > 0 ? (
                                    <span
                                      className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1 rounded-md font-black text-[11px] ${pointBadgeClass}`}
                                    >
                                      {scoreVal}
                                    </span>
                                  ) : (
                                    <span className="text-slate-300">–</span>
                                  )}
                                </td>
                              </React.Fragment>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* SUB-PAGE 2: KADER-STATISTIK */}
      {activeSubTab === 'kader_statistik' && (() => {
        const q = searchQuery.trim().toLowerCase();
        const rows = activeStatsPlayers
          .filter((pl) => {
            if (!q) return true;
            const hay =
              `${pl.number} #${pl.number} ${pl.firstName} ${pl.lastName} ${pl.nickname || ''} ${pl.position}`.toLowerCase();
            return hay.includes(q);
          })
          .map((pl) => ({
            player: pl,
            stats: computePlayerDetailedKalenderStats(pl, events),
          }));

        const getSortMetric = (item: (typeof rows)[number]): number => {
          switch (kaderStatFilter) {
            case 'tore':
              return item.stats.goals;
            case 'training_anzahl':
              return item.stats.trainDabei * 1000 + item.stats.trainPct;
            case 'spiele_anzahl':
              return item.stats.spieleDabei * 1000 + item.stats.spielePct;
            case 'leistung_training':
              return (item.stats.trainScoreAvg ?? 0) * 100 + item.stats.trainScoreTotal;
            case 'leistung_spiel':
              return (item.stats.matchScoreAvg ?? 0) * 100 + item.stats.matchScoreTotal;
            case 'gelbe_karten':
              return item.stats.yellowCards;
            case 'rote_karten':
              return item.stats.redCards;
            default:
              return (
                item.stats.goals * 100 +
                item.stats.trainDabei * 10 +
                item.stats.spieleDabei * 10 +
                (item.stats.matchScoreAvg ?? 0) +
                (item.stats.trainScoreAvg ?? 0)
              );
          }
        };

        const sortedRows = [...rows].sort((a, b) => {
          if (kaderStatSort === 'value') {
            const diff = getSortMetric(b) - getSortMetric(a);
            if (diff !== 0) return diff;
          }
          return (
            (Number(a.player.number) || 999) - (Number(b.player.number) || 999) ||
            a.player.firstName.localeCompare(b.player.firstName, 'de')
          );
        });

        const showAll = kaderStatFilter === 'alle';
        const showTore = showAll || kaderStatFilter === 'tore';
        const showTraining = showAll || kaderStatFilter === 'training_anzahl';
        const showSpiele = showAll || kaderStatFilter === 'spiele_anzahl';
        const showTrainPerf = showAll || kaderStatFilter === 'leistung_training';
        const showMatchPerf = showAll || kaderStatFilter === 'leistung_spiel';
        const showGelb = showAll || kaderStatFilter === 'gelbe_karten';
        const showRot = showAll || kaderStatFilter === 'rote_karten';

        const sumGoals = sortedRows.reduce((s, r) => s + r.stats.goals, 0);
        const sumYellow = sortedRows.reduce((s, r) => s + r.stats.yellowCards, 0);
        const sumRed = sortedRows.reduce((s, r) => s + r.stats.redCards, 0);
        const avgTrainPct =
          sortedRows.length > 0
            ? Math.round(sortedRows.reduce((s, r) => s + r.stats.trainPct, 0) / sortedRows.length)
            : 0;
        const avgSpielePct =
          sortedRows.length > 0
            ? Math.round(sortedRows.reduce((s, r) => s + r.stats.spielePct, 0) / sortedRows.length)
            : 0;
        const ratedTrainAvgs = sortedRows
          .map((r) => r.stats.trainScoreAvg)
          .filter((v): v is number => v !== null);
        const ratedMatchAvgs = sortedRows
          .map((r) => r.stats.matchScoreAvg)
          .filter((v): v is number => v !== null);
        const teamTrainAvg =
          ratedTrainAvgs.length > 0
            ? Math.round((ratedTrainAvgs.reduce((a, b) => a + b, 0) / ratedTrainAvgs.length) * 10) /
              10
            : null;
        const teamMatchAvg =
          ratedMatchAvgs.length > 0
            ? Math.round((ratedMatchAvgs.reduce((a, b) => a + b, 0) / ratedMatchAvgs.length) * 10) /
              10
            : null;

        const filterLabels: Record<typeof kaderStatFilter, string> = {
          alle: 'Alle Statistiken (Gesamtübersicht)',
          tore: '⚽ Tore',
          training_anzahl: '🏃 Training · Anzahl (Gesamt, Dabei, Fehlt, %)',
          spiele_anzahl: '🏆 Spiele · Anzahl (Gesamt, Dabei, Fehlt, %)',
          leistung_training: '⭐ Leistungspunkte · Training',
          leistung_spiel: '⭐ Leistungspunkte · Spiel',
          gelbe_karten: '🟨 Gelbe Karten',
          rote_karten: '🟥 Rote Karten',
        };

        return (
          <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                  <SlidersHorizontal className="w-5 h-5 text-red-600 shrink-0" />
                  <span>Kader Statistik · Alle Spieler im Überblick</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Alle aktiven Spieler untereinander · Kategorie über das Auswahlfeld gezielt filtern &amp; vergleichen.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
                  <label
                    htmlFor="statistiken-kader-filter"
                    className="text-[11px] font-black uppercase tracking-wider text-slate-600 whitespace-nowrap"
                  >
                    Statistik:
                  </label>
                  <select
                    id="statistiken-kader-filter"
                    value={kaderStatFilter}
                    onChange={(e) => setKaderStatFilter(e.target.value as typeof kaderStatFilter)}
                    className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-black text-slate-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-red-500"
                  >
                    {Object.entries(filterLabels).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
                  <label
                    htmlFor="statistiken-kader-sort"
                    className="text-[11px] font-black uppercase tracking-wider text-slate-600 whitespace-nowrap"
                  >
                    Sortierung:
                  </label>
                  <select
                    id="statistiken-kader-sort"
                    value={kaderStatSort}
                    onChange={(e) => setKaderStatSort(e.target.value as 'number' | 'value')}
                    className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-red-500"
                  >
                    <option value="number">Trikotnummer (#)</option>
                    <option value="value">Höchster Wert zuerst</option>
                  </select>
                </div>
              </div>
            </div>

            {sortedRows.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Keine Spieler für &bdquo;{searchQuery}&ldquo; gefunden.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-700">
                      <th
                        rowSpan={2}
                        className="sticky left-0 z-20 bg-slate-100 px-3.5 py-2.5 text-left font-black text-slate-900 border-r-2 border-slate-300 min-w-[205px]"
                      >
                        Spieler ({sortedRows.length})
                      </th>

                      {showTore && (
                        <th
                          rowSpan={2}
                          className="px-3 py-2.5 text-center font-black text-emerald-900 bg-emerald-50/70 border-r border-slate-300 whitespace-nowrap"
                        >
                          ⚽ Tore
                        </th>
                      )}

                      {showTraining && (
                        <th
                          colSpan={4}
                          className="px-3 py-1.5 text-center font-black text-emerald-900 bg-emerald-50/60 border-r-2 border-slate-300 border-b border-slate-200 whitespace-nowrap"
                        >
                          🏃 Training · Anzahl
                        </th>
                      )}

                      {showSpiele && (
                        <th
                          colSpan={4}
                          className="px-3 py-1.5 text-center font-black text-red-900 bg-red-50/60 border-r-2 border-slate-300 border-b border-slate-200 whitespace-nowrap"
                        >
                          🏆 Spiele · Anzahl
                        </th>
                      )}

                      {showTrainPerf && (
                        <th
                          colSpan={3}
                          className="px-3 py-1.5 text-center font-black text-indigo-900 bg-indigo-50/60 border-r-2 border-slate-300 border-b border-slate-200 whitespace-nowrap"
                        >
                          ⭐ Leistungspunkte · Training
                        </th>
                      )}

                      {showMatchPerf && (
                        <th
                          colSpan={3}
                          className="px-3 py-1.5 text-center font-black text-amber-900 bg-amber-50/70 border-r-2 border-slate-300 border-b border-slate-200 whitespace-nowrap"
                        >
                          ⭐ Leistungspunkte · Spiel
                        </th>
                      )}

                      {showGelb && (
                        <th
                          rowSpan={2}
                          className="px-3 py-2.5 text-center font-black text-amber-900 bg-yellow-50/80 border-r border-slate-300 whitespace-nowrap"
                        >
                          🟨 Gelbe Karte
                        </th>
                      )}

                      {showRot && (
                        <th
                          rowSpan={2}
                          className="px-3 py-2.5 text-center font-black text-rose-900 bg-rose-50/80 whitespace-nowrap"
                        >
                          🟥 Rote Karte
                        </th>
                      )}
                    </tr>

                    <tr className="bg-slate-50 border-b-2 border-slate-300 text-[10px] font-black uppercase tracking-wider text-slate-600">
                      {showTraining && (
                        <>
                          <th className="px-2.5 py-1.5 text-center border-r border-slate-200 whitespace-nowrap">
                            Gesamt
                          </th>
                          <th className="px-2.5 py-1.5 text-center text-emerald-800 bg-emerald-50/50 border-r border-slate-200 whitespace-nowrap">
                            Dabei
                          </th>
                          <th className="px-2.5 py-1.5 text-center text-rose-700 bg-rose-50/50 border-r border-slate-200 whitespace-nowrap">
                            Fehlt
                          </th>
                          <th className="px-2.5 py-1.5 text-center text-sky-900 bg-sky-50/60 border-r-2 border-slate-300 whitespace-nowrap">
                            %
                          </th>
                        </>
                      )}

                      {showSpiele && (
                        <>
                          <th className="px-2.5 py-1.5 text-center border-r border-slate-200 whitespace-nowrap">
                            Gesamt
                          </th>
                          <th className="px-2.5 py-1.5 text-center text-emerald-800 bg-emerald-50/50 border-r border-slate-200 whitespace-nowrap">
                            Dabei
                          </th>
                          <th className="px-2.5 py-1.5 text-center text-rose-700 bg-rose-50/50 border-r border-slate-200 whitespace-nowrap">
                            Fehlt
                          </th>
                          <th className="px-2.5 py-1.5 text-center text-sky-900 bg-sky-50/60 border-r-2 border-slate-300 whitespace-nowrap">
                            %
                          </th>
                        </>
                      )}

                      {showTrainPerf && (
                        <>
                          <th className="px-2.5 py-1.5 text-center text-indigo-900 border-r border-slate-200 whitespace-nowrap">
                            Ø Punkte
                          </th>
                          <th className="px-2.5 py-1.5 text-center text-slate-700 border-r border-slate-200 whitespace-nowrap">
                            Summe
                          </th>
                          <th className="px-2.5 py-1.5 text-center text-slate-500 border-r-2 border-slate-300 whitespace-nowrap">
                            Einheiten
                          </th>
                        </>
                      )}

                      {showMatchPerf && (
                        <>
                          <th className="px-2.5 py-1.5 text-center text-amber-900 border-r border-slate-200 whitespace-nowrap">
                            Ø Punkte
                          </th>
                          <th className="px-2.5 py-1.5 text-center text-slate-700 border-r border-slate-200 whitespace-nowrap">
                            Summe
                          </th>
                          <th className="px-2.5 py-1.5 text-center text-slate-500 border-r-2 border-slate-300 whitespace-nowrap">
                            Spiele
                          </th>
                        </>
                      )}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {sortedRows.map(({ player: pl, stats }, idx) => {
                      const hasPhoto = isAuthenticPlayerPhoto(pl.photoUrl);
                      const trainPctBadge =
                        stats.trainPct >= 80
                          ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                          : stats.trainPct >= 60
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : 'bg-rose-100 text-rose-900 border-rose-300';
                      const spielePctBadge =
                        stats.spielePct >= 80
                          ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                          : stats.spielePct >= 60
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : 'bg-rose-100 text-rose-900 border-rose-300';

                      const renderScoreBadge = (avg: number | null) => {
                        if (avg === null) {
                          return <span className="text-slate-300 font-mono">–</span>;
                        }
                        const cls =
                          avg >= 8
                            ? 'bg-emerald-600 text-white'
                            : avg >= 6
                            ? 'bg-amber-500 text-white'
                            : 'bg-rose-600 text-white';
                        return (
                          <span
                            className={`inline-flex items-center justify-center min-w-[40px] px-2 py-0.5 rounded-lg font-mono font-black text-[11px] tabular-nums shadow-2xs ${cls}`}
                          >
                            {formatStarRatingValue(avg)}
                          </span>
                        );
                      };

                      return (
                        <tr
                          key={pl.id}
                          className={`${
                            idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'
                          } hover:bg-red-50/30 transition-colors`}
                        >
                          <td className="sticky left-0 z-10 bg-inherit px-3.5 py-2.5 border-r-2 border-slate-200">
                            <div className="flex items-center gap-2.5">
                              <span className="w-7 text-center font-mono font-black text-red-600 tabular-nums shrink-0">
                                #{pl.number}
                              </span>
                              {hasPhoto ? (
                                <img
                                  src={pl.photoUrl}
                                  alt={pl.firstName}
                                  className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 font-black text-[10px] flex items-center justify-center shrink-0">
                                  {pl.firstName.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-black text-slate-900 truncate">
                                  {pl.firstName} {pl.lastName}
                                </div>
                                <div className="text-[10px] text-slate-500 font-medium truncate">
                                  {pl.position}
                                </div>
                              </div>
                            </div>
                          </td>

                          {showTore && (
                            <td className="px-3 py-2.5 text-center border-r border-slate-200 font-mono tabular-nums">
                              {stats.goals > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-900 border border-emerald-300 font-black">
                                  <span>⚽</span>
                                  <span>{stats.goals}</span>
                                </span>
                              ) : (
                                <span className="text-slate-300 font-bold">0</span>
                              )}
                            </td>
                          )}

                          {showTraining && (
                            <>
                              <td className="px-2.5 py-2.5 text-center font-mono font-bold text-slate-700 border-r border-slate-100 tabular-nums">
                                {stats.trainGesamt}
                              </td>
                              <td className="px-2.5 py-2.5 text-center font-mono font-black text-emerald-700 bg-emerald-50/30 border-r border-slate-100 tabular-nums">
                                {stats.trainDabei}
                              </td>
                              <td className="px-2.5 py-2.5 text-center font-mono font-black text-rose-700 bg-rose-50/30 border-r border-slate-100 tabular-nums">
                                {stats.trainFehlt}
                              </td>
                              <td className="px-2.5 py-2.5 text-center border-r-2 border-slate-200 bg-sky-50/25">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-lg font-mono font-black text-[11px] border tabular-nums ${trainPctBadge}`}
                                >
                                  {stats.trainPct}%
                                </span>
                              </td>
                            </>
                          )}

                          {showSpiele && (
                            <>
                              <td className="px-2.5 py-2.5 text-center font-mono font-bold text-slate-700 border-r border-slate-100 tabular-nums">
                                {stats.spieleGesamt}
                              </td>
                              <td className="px-2.5 py-2.5 text-center font-mono font-black text-emerald-700 bg-emerald-50/30 border-r border-slate-100 tabular-nums">
                                {stats.spieleDabei}
                              </td>
                              <td className="px-2.5 py-2.5 text-center font-mono font-black text-rose-700 bg-rose-50/30 border-r border-slate-100 tabular-nums">
                                {stats.spieleFehlt}
                              </td>
                              <td className="px-2.5 py-2.5 text-center border-r-2 border-slate-200 bg-sky-50/25">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-lg font-mono font-black text-[11px] border tabular-nums ${spielePctBadge}`}
                                >
                                  {stats.spielePct}%
                                </span>
                              </td>
                            </>
                          )}

                          {showTrainPerf && (
                            <>
                              <td className="px-2.5 py-2.5 text-center border-r border-slate-100">
                                {renderScoreBadge(stats.trainScoreAvg)}
                              </td>
                              <td className="px-2.5 py-2.5 text-center font-mono font-bold text-indigo-900 border-r border-slate-100 tabular-nums">
                                {stats.trainScoreTotal > 0 ? stats.trainScoreTotal : '–'}
                              </td>
                              <td className="px-2.5 py-2.5 text-center font-mono text-slate-500 border-r-2 border-slate-200 tabular-nums">
                                {stats.trainRatedCount > 0 ? `${stats.trainRatedCount}×` : '–'}
                              </td>
                            </>
                          )}

                          {showMatchPerf && (
                            <>
                              <td className="px-2.5 py-2.5 text-center border-r border-slate-100">
                                {renderScoreBadge(stats.matchScoreAvg)}
                              </td>
                              <td className="px-2.5 py-2.5 text-center font-mono font-bold text-amber-900 border-r border-slate-100 tabular-nums">
                                {stats.matchScoreTotal > 0 ? stats.matchScoreTotal : '–'}
                              </td>
                              <td className="px-2.5 py-2.5 text-center font-mono text-slate-500 border-r-2 border-slate-200 tabular-nums">
                                {stats.matchRatedCount > 0 ? `${stats.matchRatedCount}×` : '–'}
                              </td>
                            </>
                          )}

                          {showGelb && (
                            <td className="px-3 py-2.5 text-center border-r border-slate-200 font-mono tabular-nums">
                              {stats.yellowCards > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-yellow-100 text-amber-950 border border-yellow-400 font-black">
                                  <span>🟨</span>
                                  <span>{stats.yellowCards}</span>
                                </span>
                              ) : (
                                <span className="text-slate-300 font-bold">0</span>
                              )}
                            </td>
                          )}

                          {showRot && (
                            <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                              {stats.redCards > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-100 text-rose-900 border border-rose-400 font-black">
                                  <span>🟥</span>
                                  <span>{stats.redCards}</span>
                                </span>
                              ) : (
                                <span className="text-slate-300 font-bold">0</span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>

                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-800">
                      <td className="sticky left-0 z-10 bg-slate-100 px-3.5 py-2.5 border-r-2 border-slate-300">
                        Team-Gesamt / Ø ({sortedRows.length} Spieler)
                      </td>

                      {showTore && (
                        <td className="px-3 py-2.5 text-center font-mono text-emerald-900 border-r border-slate-300 tabular-nums">
                          ⚽ {sumGoals}
                        </td>
                      )}

                      {showTraining && (
                        <>
                          <td className="px-2.5 py-2.5 text-center font-mono text-slate-500 border-r border-slate-200">
                            –
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono text-emerald-800 border-r border-slate-200 tabular-nums">
                            {sortedRows.reduce((s, r) => s + r.stats.trainDabei, 0)}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono text-rose-700 border-r border-slate-200 tabular-nums">
                            {sortedRows.reduce((s, r) => s + r.stats.trainFehlt, 0)}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono text-sky-900 border-r-2 border-slate-300 tabular-nums">
                            Ø {avgTrainPct}%
                          </td>
                        </>
                      )}

                      {showSpiele && (
                        <>
                          <td className="px-2.5 py-2.5 text-center font-mono text-slate-500 border-r border-slate-200">
                            –
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono text-emerald-800 border-r border-slate-200 tabular-nums">
                            {sortedRows.reduce((s, r) => s + r.stats.spieleDabei, 0)}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono text-rose-700 border-r border-slate-200 tabular-nums">
                            {sortedRows.reduce((s, r) => s + r.stats.spieleFehlt, 0)}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono text-sky-900 border-r-2 border-slate-300 tabular-nums">
                            Ø {avgSpielePct}%
                          </td>
                        </>
                      )}

                      {showTrainPerf && (
                        <>
                          <td className="px-2.5 py-2.5 text-center font-mono text-indigo-900 border-r border-slate-200 tabular-nums">
                            {teamTrainAvg !== null ? `Ø ${formatStarRatingValue(teamTrainAvg)}` : '–'}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono text-slate-700 border-r border-slate-200 tabular-nums">
                            {Math.round(
                              sortedRows.reduce((s, r) => s + r.stats.trainScoreTotal, 0) * 10
                            ) / 10}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono text-slate-500 border-r-2 border-slate-300">
                            –
                          </td>
                        </>
                      )}

                      {showMatchPerf && (
                        <>
                          <td className="px-2.5 py-2.5 text-center font-mono text-amber-900 border-r border-slate-200 tabular-nums">
                            {teamMatchAvg !== null ? `Ø ${formatStarRatingValue(teamMatchAvg)}` : '–'}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono text-slate-700 border-r border-slate-200 tabular-nums">
                            {Math.round(
                              sortedRows.reduce((s, r) => s + r.stats.matchScoreTotal, 0) * 10
                            ) / 10}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono text-slate-500 border-r-2 border-slate-300">
                            –
                          </td>
                        </>
                      )}

                      {showGelb && (
                        <td className="px-3 py-2.5 text-center font-mono text-amber-900 border-r border-slate-300 tabular-nums">
                          🟨 {sumYellow}
                        </td>
                      )}

                      {showRot && (
                        <td className="px-3 py-2.5 text-center font-mono text-rose-900 tabular-nums">
                          🟥 {sumRed}
                        </td>
                      )}
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* SUB-PAGE 3: PERFORMANCE-GRAFIK */}
      {activeSubTab === 'performance_grafik' && (
        <PerformanceGraph
          players={players}
          events={events}
          canEditRatings={isAdmin}
          onQuickUpdatePlayerRating={onQuickUpdatePlayerRating}
        />
      )}
    </div>
  );
};
