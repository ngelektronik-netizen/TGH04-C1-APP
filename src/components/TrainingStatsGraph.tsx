import React, { useState, useMemo } from 'react';
import { Player, TeamEvent, PlayerPosition } from '../types/football';
import {
  computePlayerCombinedPerformanceRating,
  computePlayerMatchTrainingStats,
  formatStarRatingValue,
} from '../utils/playerStats';
import {
  TrendingUp,
  Award,
  Activity,
  CheckCircle2,
  XCircle,
  Trophy,
  Filter,
  BarChart3,
  Calendar,
  Users,
  ChevronDown,
  Sparkles,
} from 'lucide-react';

interface TrainingStatsGraphProps {
  players: Player[];
  events: TeamEvent[];
}

type SortOption = 'trainings' | 'matches' | 'percent' | 'missed';

export const TrainingStatsGraph: React.FC<TrainingStatsGraphProps> = ({ players, events }) => {
  const [sortBy, setSortBy] = useState<SortOption>('trainings');
  const [positionFilter, setPositionFilter] = useState<PlayerPosition | 'Alle'>('Alle');
  const [searchQuery, setSearchQuery] = useState('');

  const activePlayers = useMemo(() => players.filter((p) => !p.isOffline), [players]);

  // Compute live stats for every active player including archived & rated trainings/matches
  const playerStats = useMemo(() => {
    return activePlayers.map((player) => {
      const st = computePlayerMatchTrainingStats(player, events);
      return {
        player,
        trainingsAttended: st.trainDabei,
        trainingsMissed: st.trainFehlt,
        trainingsTotal: st.trainGesamt,
        matchesPlayed: st.spieleDabei,
        matchesTotal: st.spieleGesamt,
        attendancePercent: Math.min(100, Math.max(0, st.trainPct)),
      };
    });
  }, [activePlayers, events]);

  // Filter and Sort
  const filteredAndSortedStats = useMemo(() => {
    return playerStats
      .filter((stat) => {
        const matchesPos = positionFilter === 'Alle' || stat.player.position === positionFilter;
        const fullName = `${stat.player.firstName} ${stat.player.lastName}`.toLowerCase();
        const matchesSearch =
          fullName.includes(searchQuery.toLowerCase()) ||
          stat.player.number.toString().includes(searchQuery);
        return matchesPos && matchesSearch;
      })
      .sort((a, b) => {
        if (sortBy === 'trainings') return b.trainingsAttended - a.trainingsAttended;
        if (sortBy === 'matches') return b.matchesPlayed - a.matchesPlayed;
        if (sortBy === 'percent') return b.attendancePercent - a.attendancePercent;
        if (sortBy === 'missed') return b.trainingsMissed - a.trainingsMissed;
        return 0;
      });
  }, [playerStats, positionFilter, searchQuery, sortBy]);

  // Overall Team summary metrics
  const totalTrainingsCount = playerStats.reduce(
    (maxVal, st) => Math.max(maxVal, st.trainingsTotal),
    0
  );
  const sumTrainDabei = playerStats.reduce((acc, s) => acc + s.trainingsAttended, 0);
  const sumTrainGesamt = playerStats.reduce((acc, s) => acc + s.trainingsTotal, 0);
  const avgAttendancePercent =
    sumTrainGesamt > 0 ? Math.round((sumTrainDabei / sumTrainGesamt) * 100) : 0;

  const topAttendees = [...playerStats]
    .sort((a, b) => b.attendancePercent - a.attendancePercent)
    .slice(0, 3);

  const topMatchPlayers = [...playerStats]
    .sort((a, b) => b.matchesPlayed - a.matchesPlayed)
    .slice(0, 3);

  return (
    <div className="bg-white border border-slate-300 rounded-3xl p-5 sm:p-7 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center shadow-sm shrink-0">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                Trainings- & Spielbeteiligungs-Analyse
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                Statistik-Grafik
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Grafischer Vergleich: Wie oft beim Training dabei, wie oft gefehlt und Einsätze bei Pflichtspielen
            </p>
          </div>
        </div>

        {/* Quick Search */}
        <div className="w-full md:w-56">
          <input
            type="text"
            placeholder="Spieler filtern..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium"
          />
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* KPI 1 */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1">
          <div className="flex items-center justify-between text-emerald-800 text-xs font-bold">
            <span>Ø Trainingsquote</span>
            <Activity className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-950">
            {avgAttendancePercent}%
          </div>
          <span className="text-[11px] text-emerald-700 block">
            Aktiver Kader ({activePlayers.length} Spieler)
          </span>
        </div>

        {/* KPI 2 */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-1">
          <div className="flex items-center justify-between text-sky-800 text-xs font-bold">
            <span>Trainingseinheiten</span>
            <Calendar className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-sky-950">
            {totalTrainingsCount}
          </div>
          <span className="text-[11px] text-sky-700 block">
            Einheiten in der Saison erfasst
          </span>
        </div>

        {/* KPI 3 */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1">
          <div className="flex items-center justify-between text-amber-800 text-xs font-bold">
            <span>Trainingsfleißigste</span>
            <Trophy className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-sm sm:text-base font-black text-amber-950 truncate">
            {topAttendees.map((s) => s.player.firstName).join(', ')}
          </div>
          <span className="text-[11px] font-mono font-bold text-amber-700 block">
            {topAttendees[0]?.attendancePercent}% Quote ({topAttendees[0]?.trainingsAttended}x dabei)
          </span>
        </div>

        {/* KPI 4 */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-1">
          <div className="flex items-center justify-between text-rose-800 text-xs font-bold">
            <span>Top-Spieleinsätze</span>
            <Award className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-sm sm:text-base font-black text-rose-950 truncate">
            {topMatchPlayers.map((s) => s.player.firstName).join(', ')}
          </div>
          <span className="text-[11px] font-mono font-bold text-rose-700 block">
            {topMatchPlayers[0]?.matchesPlayed} Meisterschaftsspiele
          </span>
        </div>
      </div>

      {/* Filter and Sorting Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
        {/* Sort Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <span className="text-slate-500 mr-1 text-[11px] uppercase tracking-wider font-semibold">
            Sortieren:
          </span>
          <button
            type="button"
            onClick={() => setSortBy('trainings')}
            className={`px-3 py-1.5 rounded-xl transition-all ${
              sortBy === 'trainings'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            🏃 Meiste Trainings ({sortBy === 'trainings' ? 'Aktiv' : ''})
          </button>
          <button
            type="button"
            onClick={() => setSortBy('percent')}
            className={`px-3 py-1.5 rounded-xl transition-all ${
              sortBy === 'percent'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            📈 Beste Quote (%)
          </button>
          <button
            type="button"
            onClick={() => setSortBy('matches')}
            className={`px-3 py-1.5 rounded-xl transition-all ${
              sortBy === 'matches'
                ? 'bg-red-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            ⚽ Meiste Spiele
          </button>
          <button
            type="button"
            onClick={() => setSortBy('missed')}
            className={`px-3 py-1.5 rounded-xl transition-all ${
              sortBy === 'missed'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            ❌ Gefehlt
          </button>
        </div>

        {/* Position Filter */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold">
          {(['Alle', 'Torwart', 'Abwehr', 'Mittelfeld', 'Sturm'] as const).map((pos) => (
            <button
              key={pos}
              type="button"
              onClick={() => setPositionFilter(pos)}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                positionFilter === pos
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {pos}
            </button>
          ))}
        </div>
      </div>

      {/* Visual Chart Bars for Every Player */}
      <div className="space-y-3 pt-2">
        {filteredAndSortedStats.map((stat, idx) => {
          const { player, trainingsAttended, trainingsMissed, trainingsTotal, matchesPlayed, attendancePercent } = stat;
          const attendedRatio = trainingsTotal > 0 ? (trainingsAttended / trainingsTotal) * 100 : 0;
          const missedRatio = trainingsTotal > 0 ? (trainingsMissed / trainingsTotal) * 100 : 0;

          return (
            <div
              key={player.id}
              className="p-3.5 sm:p-4 rounded-2xl bg-slate-50/80 hover:bg-slate-100/90 border border-slate-200 transition-all space-y-2.5"
            >
              {/* Player Header Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 text-xs font-mono font-bold text-slate-400 text-center shrink-0">
                    #{idx + 1}
                  </span>

                  {/* Jersey & Name */}
                  <span className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-900 font-mono font-black text-xs shadow-2xs shrink-0">
                    #{player.number}
                  </span>

                  <strong className="text-sm font-black text-slate-900 truncate">
                    {player.firstName} {player.lastName || ''}
                  </strong>

                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold text-slate-600 bg-white border border-slate-200 shrink-0 hidden xs:inline">
                    {player.secondaryPosition || player.position}
                  </span>

                  <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200 shrink-0">
                    ⭐ {formatStarRatingValue(computePlayerCombinedPerformanceRating(player, events).rating)}/10
                  </span>
                </div>

                {/* Metric Badges */}
                <div className="flex items-center gap-2 text-xs font-bold shrink-0 self-end sm:self-auto">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-900 border border-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{trainingsAttended}x Dabei</span>
                  </span>

                  {trainingsMissed > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-100 text-rose-900 border border-rose-300">
                      <XCircle className="w-3.5 h-3.5 text-rose-600" />
                      <span>{trainingsMissed}x Gefehlt</span>
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-blue-100 text-blue-900 border border-blue-300">
                    <Trophy className="w-3.5 h-3.5 text-blue-600" />
                    <span>{matchesPlayed} Spiele</span>
                  </span>

                  <span
                    className={`px-2.5 py-1 rounded-xl font-mono font-black text-xs ${
                      attendancePercent >= 85
                        ? 'bg-emerald-600 text-white'
                        : attendancePercent >= 70
                        ? 'bg-amber-500 text-white'
                        : 'bg-rose-600 text-white'
                    }`}
                  >
                    {attendancePercent}%
                  </span>
                </div>
              </div>

              {/* Graphic Progress Bar */}
              <div className="space-y-1">
                <div className="w-full bg-slate-200 rounded-full h-3.5 flex overflow-hidden p-0.5 shadow-inner">
                  {/* Attended (Green) */}
                  <div
                    style={{ width: `${attendedRatio}%` }}
                    className="bg-gradient-to-r from-emerald-500 to-emerald-600 h-full rounded-l-full transition-all duration-500 relative group/bar"
                    title={`${trainingsAttended} von ${trainingsTotal} Trainings anwesend (${attendancePercent}%)`}
                  />

                  {/* Missed (Red) */}
                  {missedRatio > 0 && (
                    <div
                      style={{ width: `${missedRatio}%` }}
                      className="bg-gradient-to-r from-rose-500 to-rose-600 h-full rounded-r-full transition-all duration-500"
                      title={`${trainingsMissed} Trainings gefehlt`}
                    />
                  )}
                </div>

                {/* Bar Labels below */}
                <div className="flex justify-between items-center text-[10px] text-slate-500 font-mono px-0.5">
                  <span className="text-emerald-700 font-bold">
                    ✓ {trainingsAttended} Trainings absolviert
                  </span>
                  <span className="text-slate-400">
                    Gesamt: {trainingsTotal} Einheiten
                  </span>
                  {trainingsMissed > 0 ? (
                    <span className="text-rose-700 font-bold">
                      ✗ {trainingsMissed}x gefehlt
                    </span>
                  ) : (
                    <span className="text-emerald-700 font-bold">
                      ★ 0 Fehlzeiten
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
