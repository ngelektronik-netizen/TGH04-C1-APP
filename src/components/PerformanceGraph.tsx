import React, { useState, useMemo, useEffect } from 'react';
import { Player, TeamEvent, RSVPStatus } from '../types/football';
import {
  computePlayerMatchTrainingStats,
  computePlayerCombinedPerformanceRating,
  formatStarRatingValue,
  isCalendarEventCancelled,
} from '../utils/playerStats';
import {
  TrendingUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Users,
  Calendar,
} from 'lucide-react';

interface PerformanceGraphProps {
  players: Player[];
  events?: TeamEvent[];
  lockedFilter?: 'all' | 'spiele' | 'training';
  compact?: boolean;
  canEditRatings?: boolean;
  onQuickUpdatePlayerRating?: (eventId: string, playerId: string, score: number) => void;
}

interface CalendarSessionPoint {
  eventId: string;
  index: number;
  dateIso: string;
  dateShort: string;
  type: TeamEvent['type'];
  label: string;
  shortTag: string;
  score: number | null;
  goals: number;
  matchScoreText?: string;
  status: RSVPStatus;
  trainerNote: string;
}

function formatShortGermanDate(dateStr: string): string {
  if (!dateStr || !dateStr.includes('-')) return dateStr;
  const [, month, day] = dateStr.split('-');
  if (!day || !month) return dateStr;
  return `${day}.${month}`;
}

function formatCompactEventLabel(ev: TeamEvent): string {
  if (ev.opponent && ev.opponent.trim()) {
    return ev.opponent.trim();
  }
  return ev.title
    .replace(/^Meisterschaft:\s*/i, '')
    .replace(/^Dienstagstraining:\s*/i, 'Di-Training: ')
    .replace(/^Donnerstagstraining:\s*/i, 'Do-Training: ')
    .replace(/^Freitagstraining:\s*/i, 'Fr-Training: ')
    .trim();
}

function buildCalendarPointsForPlayer(
  player: Player,
  filteredEvents: TeamEvent[]
): CalendarSessionPoint[] {
  const firstLower = player.firstName.toLowerCase().trim();
  const fullLower = `${player.firstName} ${player.lastName || ''}`.toLowerCase().trim();

  return filteredEvents.map((ev, idx) => {
    const att = ev.attendees?.find(
      (a) =>
        a.playerId === player.id ||
        a.playerName.toLowerCase().trim() === firstLower ||
        a.playerName.toLowerCase().trim() === fullLower
    );

    const status: RSVPStatus =
      att?.status === 'abgesagt'
        ? 'abgesagt'
        : att?.status === 'unsicher'
        ? 'unsicher'
        : 'zugesagt';

    const rating = ev.performanceRatings?.[player.id];
    const parsedScore = rating ? Number(rating.score) : NaN;
    const score = Number.isFinite(parsedScore) && parsedScore > 0 ? parsedScore : null;
    const parsedGoals = rating ? Number(rating.goals) : 0;
    const goals = Number.isFinite(parsedGoals) && parsedGoals > 0 ? Math.floor(parsedGoals) : 0;
    const isMatch = ev.type === 'spiel' || ev.type === 'turnier';
    const matchScoreText =
      isMatch && typeof ev.scoreHome === 'number' && typeof ev.scoreAway === 'number'
        ? `${ev.scoreHome}:${ev.scoreAway}`
        : undefined;

    let trainerNote = '';
    if (rating?.note && rating.note.trim()) {
      trainerNote = rating.note.trim();
    } else if (status === 'abgesagt') {
      trainerNote = att?.reason ? `Abgesagt: ${att.reason}` : 'Abgesagt / Fehlt';
    } else if (status === 'unsicher') {
      trainerNote = att?.reason ? `Unsicher: ${att.reason}` : 'Rückmeldung unsicher';
    } else if (score !== null) {
      trainerNote =
        score >= 9
          ? 'Herausragende Leistung'
          : score >= 7.5
          ? 'Starker Einsatz'
          : score >= 6
          ? 'Solide Leistung'
          : 'Ausbaufähig';
    } else if (goals > 0) {
      trainerNote = `${goals} ${goals === 1 ? 'Tor' : 'Tore'} erzielt (noch ohne Note 1–10)`;
    } else {
      trainerNote = 'Noch keine Note im Kalender';
    }

    const shortTag = `${formatShortGermanDate(ev.date)} ${isMatch ? '⚽' : '🏃'}`;

    return {
      eventId: ev.id,
      index: idx + 1,
      dateIso: ev.date,
      dateShort: formatShortGermanDate(ev.date),
      type: ev.type,
      label: formatCompactEventLabel(ev),
      shortTag,
      score,
      goals,
      matchScoreText,
      status,
      trainerNote,
    };
  });
}

const CompactPlayerZickZackCard: React.FC<{
  player: Player;
  events: TeamEvent[];
  filteredCalendarEvents: TeamEvent[];
  activeFilter?: 'all' | 'spiele' | 'training';
  compact?: boolean;
  isActive?: boolean;
  canEditRatings?: boolean;
  onQuickUpdatePlayerRating?: (eventId: string, playerId: string, score: number) => void;
}> = ({
  player,
  events,
  filteredCalendarEvents,
  activeFilter = 'all',
  compact = false,
  isActive = true,
  canEditRatings = false,
  onQuickUpdatePlayerRating,
}) => {
  const [hoveredPoint, setHoveredPoint] = useState<CalendarSessionPoint | null>(null);
  const [selectedEventIdForEdit, setSelectedEventIdForEdit] = useState<string | null>(null);

  useEffect(() => {
    setHoveredPoint(null);
    setSelectedEventIdForEdit(null);
  }, [player.id, activeFilter]);

  const sessionData = useMemo(
    () => buildCalendarPointsForPlayer(player, filteredCalendarEvents),
    [player, filteredCalendarEvents]
  );

  const computedStats = useMemo(
    () => computePlayerMatchTrainingStats(player, events),
    [player, events]
  );

  const ratedPoints = useMemo(
    () => sessionData.filter((d) => d.score !== null),
    [sessionData]
  );

  const totalGoalsInFilter = useMemo(
    () => sessionData.reduce((acc, p) => acc + p.goals, 0),
    [sessionData]
  );

  const selectedPointForEdit = useMemo(
    () => sessionData.find((d) => d.eventId === selectedEventIdForEdit) || null,
    [sessionData, selectedEventIdForEdit]
  );

  const activeInspectPoint = hoveredPoint || selectedPointForEdit;

  const avgNote = useMemo(() => {
    if (ratedPoints.length === 0) return null;
    const sum = ratedPoints.reduce((acc, p) => acc + (p.score || 0), 0);
    return (sum / ratedPoints.length).toFixed(1);
  }, [ratedPoints]);

  // SVG dimensions scales cleanly and stays slim without stretching tall on wide viewports
  const pointCount = Math.max(sessionData.length, 2);
  const svgWidth = Math.max(compact ? 720 : 640, pointCount * (compact ? 52 : 58) + 48);
  const svgHeight = compact ? 78 : 112;
  const padLeft = 28;
  const padRight = 20;
  const padTop = compact ? 12 : 16;
  const padBottom = compact ? 18 : 22;

  const chartWidth = svgWidth - padLeft - padRight;
  const chartHeight = svgHeight - padTop - padBottom;

  const minY = 1;
  const maxY = 10;

  const getX = (idx: number, total: number) => {
    if (total <= 1) return padLeft + chartWidth / 2;
    return padLeft + (idx / (total - 1)) * chartWidth;
  };

  const getY = (val: number) => {
    const clamped = Math.max(minY, Math.min(maxY, val));
    const pct = (clamped - minY) / (maxY - minY);
    return padTop + (1 - pct) * chartHeight;
  };

  // Connect all chronologically ordered RATED points into the zigzag polyline
  const ratedCoordinates = sessionData
    .map((d, idx) =>
      d.score !== null ? { x: getX(idx, sessionData.length), y: getY(d.score), data: d } : null
    )
    .filter((pt): pt is { x: number; y: number; data: CalendarSessionPoint } => pt !== null);

  const playerLinePoints = ratedCoordinates.map((pt) => `${pt.x},${pt.y}`).join(' ');

  const areaPoints =
    ratedCoordinates.length >= 2
      ? `${ratedCoordinates[0].x},${padTop + chartHeight} ${playerLinePoints} ${
          ratedCoordinates[ratedCoordinates.length - 1].x
        },${padTop + chartHeight}`
      : '';

  const gradId = `grad-${player.id}-${activeFilter}`;

  const isSpieleMode = activeFilter === 'spiele';
  const statTotal = isSpieleMode ? computedStats.spieleGesamt : computedStats.trainGesamt;
  const statDabei = isSpieleMode ? computedStats.spieleDabei : computedStats.trainDabei;
  const statFehlt = isSpieleMode ? computedStats.spieleFehlt : computedStats.trainFehlt;

  return (
    <div
      className={`bg-white border ${
        compact ? 'p-2.5 sm:p-3 gap-2.5 sm:gap-3.5 rounded-2xl' : 'p-3.5 sm:p-4 gap-3.5 sm:gap-5 rounded-2xl'
      } transition-all shadow-xs flex flex-col sm:flex-row items-center ${
        isActive ? 'border-red-300 ring-1 ring-red-500/10' : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      {/* Left Column: Avatar, Name & Real Kalender Attendance Stats */}
      <div className={`${compact ? 'w-full sm:w-44' : 'w-44'} shrink-0 flex flex-row sm:flex-col items-center justify-between sm:justify-center gap-2.5 sm:gap-1 text-left sm:text-center`}>
        <div className="flex flex-row sm:flex-col items-center gap-2 sm:gap-1 min-w-0">
          <div
            className={`${
              compact ? 'w-11 h-11 sm:w-12 sm:h-12 text-base' : 'w-14 h-14 sm:w-16 sm:h-16 text-lg'
            } rounded-xl bg-slate-100 border border-slate-300 flex items-center justify-center font-black font-mono text-red-600 overflow-hidden shadow-xs shrink-0 relative`}
          >
            {player.photoUrl ? (
              <img
                src={player.photoUrl}
                alt={player.firstName}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center">
                <span>#{player.number}</span>
              </div>
            )}
          </div>

          <div className="min-w-0">
            <div className="text-xs font-black text-slate-900 truncate max-w-[140px] sm:max-w-full">
              #{player.number} {player.firstName} {player.lastName ? `${player.lastName.charAt(0)}.` : ''}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center justify-start sm:justify-center gap-1">
              <span
                className="inline-block px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] font-black text-amber-900 font-mono"
                title="Gesamt-Ø Spiel & Training"
              >
                ⭐ {formatStarRatingValue(computePlayerCombinedPerformanceRating(player, events).rating)}/10
              </span>
              {avgNote && (
                <span className="inline-block px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-700 font-mono">
                  Filter Ø {avgNote}
                </span>
              )}
              {(isSpieleMode || totalGoalsInFilter > 0) && totalGoalsInFilter > 0 && (
                <span className="inline-block px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-black text-emerald-800 font-mono">
                  ⚽ {totalGoalsInFilter}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className={`${compact ? 'w-36 sm:w-full' : 'w-full'} shrink-0 grid grid-cols-3 gap-1 text-center`}>
          <div className="bg-slate-50 border border-slate-200 rounded-lg py-0.5 px-0.5">
            <div className="text-[8px] font-bold text-slate-500 uppercase tracking-tight truncate">
              {isSpieleMode ? 'Spiele' : 'Train.'}
            </div>
            <div className="text-[11px] font-black text-slate-900 font-mono tabular-nums">
              {statTotal}
            </div>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-lg py-0.5 px-0.5">
            <div className="text-[8px] font-bold text-emerald-700 uppercase tracking-tight truncate">
              Dabei
            </div>
            <div className="text-[11px] font-black text-emerald-800 font-mono tabular-nums">
              {statDabei}
            </div>
          </div>

          <div className="bg-rose-50 border border-rose-200 rounded-lg py-0.5 px-0.5">
            <div className="text-[8px] font-bold text-rose-700 uppercase tracking-tight truncate">
              Fehlt
            </div>
            <div className="text-[11px] font-black text-rose-800 font-mono tabular-nums">
              {statFehlt}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Slim Kalender Zick-Zack SVG Chart */}
      <div className={`flex-1 w-full bg-slate-900 rounded-xl ${compact ? 'px-2.5 py-2' : 'p-2.5 sm:p-3'} text-white shadow-inner overflow-hidden relative`}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-1.5 border-b border-slate-800 pb-1.5 px-1">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-1 bg-red-500 rounded-full" />
            <span className="font-bold text-slate-200">
              {isSpieleMode ? 'Spiele Zick-Zack' : 'Kalender Zick-Zack'} ({ratedPoints.length}/{sessionData.length} bewertet{isSpieleMode && totalGoalsInFilter > 0 ? ` · ⚽ ${totalGoalsInFilter}` : ''})
            </span>
          </div>
          {activeInspectPoint ? (
            <div className="text-amber-300 font-mono font-bold truncate max-w-[380px]">
              {activeInspectPoint.dateShort} · {activeInspectPoint.label}
              {activeInspectPoint.matchScoreText ? ` (${activeInspectPoint.matchScoreText})` : ''} |{' '}
              {activeInspectPoint.status === 'abgesagt'
                ? '✗ Fehlt'
                : activeInspectPoint.status === 'unsicher'
                ? '! Unsicher'
                : '✓ Dabei'}
              {activeInspectPoint.goals > 0 ? ` | ⚽ ${activeInspectPoint.goals}` : ''}
              {activeInspectPoint.score !== null
                ? ` | ⭐ ${activeInspectPoint.score.toFixed(1)}`
                : ` | ${activeInspectPoint.trainerNote}`}
            </div>
          ) : (
            <div className="text-slate-400 font-mono text-[10px]">
              {ratedPoints.length === 0
                ? canEditRatings && onQuickUpdatePlayerRating
                  ? 'Punkt antippen → Note (1–10) direkt hier vergeben'
                  : 'Noten (1–10) im Kalender vergeben → Grafik füllt sich automatisch'
                : canEditRatings && onQuickUpdatePlayerRating
                ? 'Punkt antippen für Details oder Note (1–10) bearbeiten'
                : 'Tippe auf Punkte für Details & Notizen'}
            </div>
          )}
        </div>

        {sessionData.length === 0 ? (
          <div className="py-4 text-center text-xs text-slate-400">
            {isSpieleMode
              ? 'Keine Spiele / Turniere mit Bewertungen gefunden.'
              : 'Keine Kalender-Termine ab VfL Witzhelden gefunden.'}
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className={`w-full ${compact ? 'h-[74px] sm:h-[82px]' : 'h-[104px] sm:h-[116px]'} min-w-[420px] select-none`}
            >
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#ef4444" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Horizontal guide lines (2, 5, 8, 10) */}
              {[2, 5, 8, 10].map((score) => {
                const y = getY(score);
                return (
                  <g key={score}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={svgWidth - padRight}
                      y2={y}
                      stroke="#334155"
                      strokeDasharray="2 3"
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 6}
                      y={y + 3}
                      fill="#64748b"
                      fontSize="9"
                      textAnchor="end"
                      fontFamily="monospace"
                    >
                      {score}
                    </text>
                  </g>
                );
              })}

              {/* Area gradient under zigzag */}
              {areaPoints && <polygon points={areaPoints} fill={`url(#${gradId})`} />}

              {/* Single-point reference line when exactly 1 rated point exists */}
              {ratedCoordinates.length === 1 && (
                <line
                  x1={padLeft}
                  y1={ratedCoordinates[0].y}
                  x2={svgWidth - padRight}
                  y2={ratedCoordinates[0].y}
                  stroke="#ef4444"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  strokeOpacity="0.65"
                />
              )}

              {/* Player Zigzag Polyline connecting scored Kalender sessions */}
              {ratedCoordinates.length >= 2 && (
                <polyline
                  points={playerLinePoints}
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}

              {/* Session Dots across all Kalender events */}
              {sessionData.map((d, i) => {
                const cx = getX(i, sessionData.length);
                const hasScore = d.score !== null;
                const hasGoalsOnly = !hasScore && d.goals > 0;
                const cy = hasScore ? getY(d.score as number) : getY(5);
                const isHovered = hoveredPoint?.eventId === d.eventId;
                const isSelectedEdit = selectedEventIdForEdit === d.eventId;
                const isActiveDot = isHovered || isSelectedEdit;

                const dotColor = !hasScore
                  ? hasGoalsOnly
                    ? '#10b981'
                    : d.status === 'abgesagt'
                    ? '#e11d48'
                    : '#475569'
                  : (d.score as number) >= 8
                  ? '#10b981'
                  : (d.score as number) >= 5
                  ? '#f59e0b'
                  : '#ef4444';

                return (
                  <g
                    key={d.eventId}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredPoint(d)}
                    onMouseLeave={() => setHoveredPoint((prev) => (prev?.eventId === d.eventId ? null : prev))}
                    onClick={() => {
                      setHoveredPoint(d);
                      setSelectedEventIdForEdit((prev) => (prev === d.eventId ? null : d.eventId));
                    }}
                  >
                    {isActiveDot && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r="9"
                        fill={hasScore ? '#ef4444' : hasGoalsOnly ? '#10b981' : '#94a3b8'}
                        fillOpacity="0.35"
                      />
                    )}

                    <circle
                      cx={cx}
                      cy={cy}
                      r={isActiveDot ? 5 : hasScore ? 4.2 : hasGoalsOnly ? 3.8 : 3}
                      fill={hasScore || hasGoalsOnly ? dotColor : '#0f172a'}
                      stroke={hasScore || hasGoalsOnly ? '#ffffff' : dotColor}
                      strokeWidth="1.5"
                      strokeDasharray={hasScore || hasGoalsOnly ? undefined : '2 2'}
                    />

                    <text
                      x={cx}
                      y={cy - 7}
                      fill={hasScore ? '#ffffff' : hasGoalsOnly ? '#6ee7b7' : '#64748b'}
                      fontSize="9"
                      fontWeight="bold"
                      textAnchor="middle"
                      fontFamily="monospace"
                    >
                      {hasScore
                        ? `${(d.score as number).toFixed(1)}${d.goals > 0 ? ` ⚽${d.goals}` : ''}`
                        : hasGoalsOnly
                        ? `⚽${d.goals}`
                        : d.status === 'abgesagt'
                        ? '✗'
                        : '–'}
                    </text>

                    <text
                      x={cx}
                      y={padTop + chartHeight + 13}
                      fill={isActiveDot ? '#f87171' : '#94a3b8'}
                      fontSize="8.5"
                      fontWeight={isActiveDot ? 'bold' : 'normal'}
                      textAnchor="middle"
                    >
                      {d.shortTag}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        {/* Quick 1-10 Rating Editor when Admin/Trainer taps a session point */}
        {canEditRatings && onQuickUpdatePlayerRating && selectedPointForEdit && (
          <div className="mt-2 pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="text-slate-200 font-bold truncate">
              Note für <span className="text-white">{player.firstName}</span> ·{' '}
              <span className="text-amber-300">
                {selectedPointForEdit.dateShort} {selectedPointForEdit.label}
              </span>
              {selectedPointForEdit.matchScoreText ? ` (${selectedPointForEdit.matchScoreText})` : ''}:
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                const isSel = selectedPointForEdit.score === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      onQuickUpdatePlayerRating(
                        selectedPointForEdit.eventId,
                        player.id,
                        isSel ? 0 : val
                      )
                    }
                    className={`w-6 h-6 rounded-md font-mono font-black text-[11px] transition-all ${
                      isSel
                        ? val >= 8
                          ? 'bg-emerald-500 text-white ring-2 ring-emerald-300'
                          : val >= 5
                          ? 'bg-amber-500 text-white ring-2 ring-amber-300'
                          : 'bg-rose-500 text-white ring-2 ring-rose-300'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                    }`}
                  >
                    {val}
                  </button>
                );
              })}
              {selectedPointForEdit.score !== null && (
                <button
                  type="button"
                  onClick={() => onQuickUpdatePlayerRating(selectedPointForEdit.eventId, player.id, 0)}
                  className="ml-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-rose-700 text-slate-300 hover:text-white text-[10px] font-bold"
                  title="Note entfernen"
                >
                  Löschen
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export interface InlineMiniZickZackProps {
  player?: Player | null;
  allPlayers?: Player[];
  onSelectPlayerId?: (playerId: string) => void;
  events: TeamEvent[];
  mode: 'spiele' | 'training';
  instanceKey?: string;
}

export const InlineMiniZickZack: React.FC<InlineMiniZickZackProps> = ({
  player,
  allPlayers = [],
  onSelectPlayerId,
  events = [],
  mode,
  instanceKey = 'card',
}) => {
  const [hoveredPoint, setHoveredPoint] = useState<CalendarSessionPoint | null>(null);

  const witzheldenStartDate = useMemo(() => {
    const found = events.find(
      (e) =>
        e.id === 'ev-fussball-6' ||
        (e.opponent || '').toLowerCase().includes('witzhelden') ||
        (e.title || '').toLowerCase().includes('witzhelden')
    );
    return found?.date || '2026-11-14';
  }, [events]);

  const filteredCalendarEvents = useMemo(() => {
    const todayIso = new Date().toLocaleDateString('en-CA');
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + 14);
    const cutoffStr = cutoff.toISOString().split('T')[0];

    return [...events]
      .filter((e) => {
        if (isCalendarEventCancelled(e)) return false;
        if (mode === 'spiele' && e.type !== 'spiel' && e.type !== 'turnier') return false;
        if (mode === 'training' && e.type !== 'training') return false;

        const ratingValues = Object.values(e.performanceRatings || {});
        const hasRatings = ratingValues.some(
          (r) =>
            r &&
            (Number(r.score) > 0 ||
              Number(r.goals) > 0 ||
              (typeof r.note === 'string' && r.note.trim().length > 0))
        );
        const hasNumericScore =
          typeof e.scoreHome === 'number' && typeof e.scoreAway === 'number';

        if (mode === 'spiele') {
          return (
            hasRatings ||
            hasNumericScore ||
            Boolean(e.isCompleted) ||
            (e.date >= todayIso && e.date <= cutoffStr)
          );
        }

        if (!hasRatings && e.date < witzheldenStartDate) return false;
        return Boolean(e.isCompleted) || hasRatings || e.date <= cutoffStr;
      })
      .sort((a, b) => {
        const dc = a.date.localeCompare(b.date);
        if (dc !== 0) return dc;
        return (a.time || '').localeCompare(b.time || '');
      });
  }, [events, witzheldenStartDate, mode]);

  const sessionData = useMemo(
    () => (player ? buildCalendarPointsForPlayer(player, filteredCalendarEvents) : []),
    [player, filteredCalendarEvents]
  );

  const computedStats = useMemo(
    () => (player ? computePlayerMatchTrainingStats(player, events) : null),
    [player, events]
  );

  useEffect(() => {
    setHoveredPoint(null);
  }, [player?.id, mode]);

  if (!player) return null;

  const ratedPoints = sessionData.filter((d) => d.score !== null);
  const avgNote =
    ratedPoints.length > 0
      ? (ratedPoints.reduce((acc, p) => acc + (p.score || 0), 0) / ratedPoints.length).toFixed(1)
      : null;

  const pointCount = Math.max(sessionData.length, 2);
  const svgWidth = Math.max(290, pointCount * 44 + 28);
  const svgHeight = 58;
  const padLeft = 18;
  const padRight = 12;
  const padTop = 10;
  const padBottom = 14;
  const chartWidth = svgWidth - padLeft - padRight;
  const chartHeight = svgHeight - padTop - padBottom;

  const getX = (idx: number, total: number) => {
    if (total <= 1) return padLeft + chartWidth / 2;
    return padLeft + (idx / (total - 1)) * chartWidth;
  };

  const getY = (val: number) => {
    const clamped = Math.max(1, Math.min(10, val));
    const pct = (clamped - 1) / 9;
    return padTop + (1 - pct) * chartHeight;
  };

  const ratedCoordinates = sessionData
    .map((d, idx) =>
      d.score !== null ? { x: getX(idx, sessionData.length), y: getY(d.score), data: d } : null
    )
    .filter((pt): pt is { x: number; y: number; data: CalendarSessionPoint } => pt !== null);

  const playerLinePoints = ratedCoordinates.map((pt) => `${pt.x},${pt.y}`).join(' ');
  const areaPoints =
    ratedCoordinates.length >= 2
      ? `${ratedCoordinates[0].x},${padTop + chartHeight} ${playerLinePoints} ${
          ratedCoordinates[ratedCoordinates.length - 1].x
        },${padTop + chartHeight}`
      : '';

  const gradId = `mini-grad-${instanceKey}-${player.id}-${mode}`;
  const isSpiele = mode === 'spiele';
  const statDabei = isSpiele ? computedStats?.spieleDabei ?? 0 : computedStats?.trainDabei ?? 0;
  const statFehlt = isSpiele ? computedStats?.spieleFehlt ?? 0 : computedStats?.trainFehlt ?? 0;

  const currentIdx = allPlayers.findIndex((p) => p.id === player.id);
  const canCycle = Boolean(onSelectPlayerId && allPlayers.length > 1 && currentIdx >= 0);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="bg-slate-50/90 border border-slate-200 rounded-xl p-2 space-y-1.5 cursor-default"
    >
      {/* Compact Header: Player Photo + Name + Mini Stats + Arrows */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-white border border-slate-300 flex items-center justify-center font-black font-mono text-[11px] text-red-600 overflow-hidden shrink-0 shadow-2xs">
            {player.photoUrl ? (
              <img src={player.photoUrl} alt={player.firstName} className="w-full h-full object-cover" />
            ) : (
              <span>#{player.number}</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-black text-slate-900 truncate">
                #{player.number} {player.firstName}
              </span>
              <span
                className="px-1.5 py-0.2 rounded bg-amber-100 border border-amber-200 text-[9px] font-black text-amber-900 font-mono shrink-0"
                title="Gesamt-Ø Spiel & Training"
              >
                ⭐ {formatStarRatingValue(computePlayerCombinedPerformanceRating(player, events).rating)}
              </span>
              {avgNote && (
                <span className="px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 text-[9px] font-black text-slate-700 font-mono shrink-0">
                  Ø {avgNote}
                </span>
              )}
            </div>
            <div className="text-[9.5px] font-bold text-slate-500 flex items-center gap-2">
              <span className="text-emerald-700">{statDabei}✓</span>
              <span className="text-rose-700">{statFehlt}✗</span>
              <span className="text-slate-400">
                · {isSpiele ? 'Spiele' : 'Training'} ({ratedPoints.length}/{sessionData.length})
              </span>
            </div>
          </div>
        </div>

        {canCycle && onSelectPlayerId && (
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const prev = allPlayers[(currentIdx - 1 + allPlayers.length) % allPlayers.length];
                if (prev) onSelectPlayerId(prev.id);
              }}
              className="p-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600"
              title="Vorheriger Spieler"
            >
              <ChevronLeft className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = allPlayers[(currentIdx + 1) % allPlayers.length];
                if (next) onSelectPlayerId(next.id);
              }}
              className="p-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600"
              title="Nächster Spieler"
            >
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* Slim Dark Zick-Zack SVG */}
      <div className="bg-slate-900 rounded-lg px-2 py-1.5 text-white overflow-hidden">
        <div className="flex items-center justify-between gap-2 text-[9px] mb-1 border-b border-slate-800 pb-1">
          <div className="flex items-center gap-1 shrink-0">
            <span className="w-2 h-0.5 bg-red-500 rounded-full" />
            <span className="font-bold text-slate-300">Zick-Zack</span>
          </div>
          {hoveredPoint ? (
            <span className="text-amber-300 font-mono font-bold truncate">
              {hoveredPoint.dateShort} · {hoveredPoint.label}{' '}
              {hoveredPoint.score !== null ? `⭐ ${hoveredPoint.score.toFixed(1)}` : hoveredPoint.status === 'abgesagt' ? '✗' : '✓'}
            </span>
          ) : (
            <span className="text-slate-400 font-mono truncate">
              {ratedPoints.length === 0 ? 'Noch keine Note' : 'Punkt antippen'}
            </span>
          )}
        </div>

        {sessionData.length === 0 ? (
          <div className="py-2 text-center text-[10px] text-slate-400">
            {isSpiele ? 'Keine Spiele gefunden.' : 'Keine Termine ab VfL Witzhelden.'}
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-[54px] min-w-[260px] select-none"
            >
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#ef4444" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {[2, 5, 8, 10].map((score) => {
                const y = getY(score);
                return (
                  <g key={score}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={svgWidth - padRight}
                      y2={y}
                      stroke="#334155"
                      strokeDasharray="2 3"
                      strokeWidth="0.8"
                    />
                    <text
                      x={padLeft - 4}
                      y={y + 2.5}
                      fill="#64748b"
                      fontSize="7.5"
                      textAnchor="end"
                      fontFamily="monospace"
                    >
                      {score}
                    </text>
                  </g>
                );
              })}

              {areaPoints && <polygon points={areaPoints} fill={`url(#${gradId})`} />}

              {ratedCoordinates.length === 1 && (
                <line
                  x1={padLeft}
                  y1={ratedCoordinates[0].y}
                  x2={svgWidth - padRight}
                  y2={ratedCoordinates[0].y}
                  stroke="#ef4444"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                  strokeOpacity="0.6"
                />
              )}

              {ratedCoordinates.length >= 2 && (
                <polyline
                  points={playerLinePoints}
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}

              {sessionData.map((d, i) => {
                const cx = getX(i, sessionData.length);
                const hasScore = d.score !== null;
                const hasGoalsOnly = !hasScore && d.goals > 0;
                const cy = hasScore ? getY(d.score as number) : getY(5);
                const isHovered = hoveredPoint?.eventId === d.eventId;

                const dotColor = !hasScore
                  ? hasGoalsOnly
                    ? '#10b981'
                    : d.status === 'abgesagt'
                    ? '#e11d48'
                    : '#475569'
                  : (d.score as number) >= 8
                  ? '#10b981'
                  : (d.score as number) >= 5
                  ? '#f59e0b'
                  : '#ef4444';

                return (
                  <g
                    key={d.eventId}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredPoint(d)}
                    onClick={() => setHoveredPoint(d)}
                  >
                    {isHovered && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r="7"
                        fill={hasScore ? '#ef4444' : hasGoalsOnly ? '#10b981' : '#94a3b8'}
                        fillOpacity="0.35"
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? 4 : hasScore ? 3.2 : hasGoalsOnly ? 3 : 2.5}
                      fill={hasScore || hasGoalsOnly ? dotColor : '#0f172a'}
                      stroke={hasScore || hasGoalsOnly ? '#ffffff' : dotColor}
                      strokeWidth="1.2"
                      strokeDasharray={hasScore || hasGoalsOnly ? undefined : '2 2'}
                    />
                    <text
                      x={cx}
                      y={cy - 5}
                      fill={hasScore ? '#ffffff' : hasGoalsOnly ? '#6ee7b7' : '#64748b'}
                      fontSize="7.5"
                      fontWeight="bold"
                      textAnchor="middle"
                      fontFamily="monospace"
                    >
                      {hasScore ? (d.score as number).toFixed(1) : hasGoalsOnly ? `⚽${d.goals}` : d.status === 'abgesagt' ? '✗' : '–'}
                    </text>
                    <text
                      x={cx}
                      y={padTop + chartHeight + 10}
                      fill={isHovered ? '#f87171' : '#94a3b8'}
                      fontSize="7"
                      fontWeight={isHovered ? 'bold' : 'normal'}
                      textAnchor="middle"
                    >
                      {d.dateShort}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
};

export const PerformanceGraph: React.FC<PerformanceGraphProps> = ({
  players,
  events = [],
  lockedFilter,
  compact = false,
  canEditRatings = false,
  onQuickUpdatePlayerRating,
}) => {
  const activePlayers = useMemo(
    () =>
      players
        .filter((p) => !p.isOffline)
        .sort(
          (a, b) =>
            (Number(a.number) || 999) - (Number(b.number) || 999) ||
            a.firstName.localeCompare(b.firstName, 'de')
        ),
    [players]
  );

  const displayPlayers = activePlayers.length > 0 ? activePlayers : players;

  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(
    displayPlayers[0]?.id || 'p1'
  );
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [eventFilter, setEventFilter] = useState<'all' | 'spiele' | 'training'>('all');

  const activeFilter = lockedFilter || eventFilter;

  useEffect(() => {
    if (
      displayPlayers.length > 0 &&
      !displayPlayers.some((p) => p.id === selectedPlayerId)
    ) {
      setSelectedPlayerId(displayPlayers[0].id);
    }
  }, [displayPlayers, selectedPlayerId]);

  const witzheldenStart = useMemo(() => {
    const found = events.find(
      (e) =>
        e.id === 'ev-fussball-6' ||
        (e.opponent || '').toLowerCase().includes('witzhelden') ||
        (e.title || '').toLowerCase().includes('witzhelden')
    );
    return {
      date: found?.date || '2026-11-14',
      label: found?.opponent || 'VfL Witzhelden',
    };
  }, [events]);

  const spieleEvents = useMemo(() => {
    const todayIso = new Date().toLocaleDateString('en-CA');
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + 14);
    const cutoffStr = cutoff.toISOString().split('T')[0];

    return [...events]
      .filter((e) => {
        if (isCalendarEventCancelled(e)) return false;
        if (e.type !== 'spiel' && e.type !== 'turnier') return false;
        const ratingValues = Object.values(e.performanceRatings || {});
        const hasRatings = ratingValues.some(
          (r) =>
            r &&
            (Number(r.score) > 0 ||
              Number(r.goals) > 0 ||
              (typeof r.note === 'string' && r.note.trim().length > 0))
        );
        const hasNumericScore =
          typeof e.scoreHome === 'number' && typeof e.scoreAway === 'number';
        return (
          hasRatings ||
          hasNumericScore ||
          Boolean(e.isCompleted) ||
          (e.date >= todayIso && e.date <= cutoffStr)
        );
      })
      .sort((a, b) => {
        const dc = a.date.localeCompare(b.date);
        if (dc !== 0) return dc;
        return (a.time || '').localeCompare(b.time || '');
      });
  }, [events]);

  // Real Kalender events (for Spiele: played/rated/upcoming matches; for Training/Alle: starting from Witzhelden + any rated events)
  const calendarEventsFromWitzhelden = useMemo(() => {
    if (activeFilter === 'spiele') {
      return spieleEvents;
    }

    const todayIso = new Date().toLocaleDateString('en-CA');
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + 14);
    const cutoffStr = cutoff.toISOString().split('T')[0];

    return [...events]
      .filter((e) => {
        if (isCalendarEventCancelled(e)) return false;

        if (activeFilter === 'training' && e.type !== 'training') {
          return false;
        }
        if (activeFilter === 'all' && e.type !== 'spiel' && e.type !== 'turnier' && e.type !== 'training') {
          return false;
        }

        const ratingValues = Object.values(e.performanceRatings || {});
        const hasRatings = ratingValues.some(
          (r) =>
            r &&
            (Number(r.score) > 0 ||
              Number(r.goals) > 0 ||
              (typeof r.note === 'string' && r.note.trim().length > 0))
        );
        const hasNumericScore =
          typeof e.scoreHome === 'number' && typeof e.scoreAway === 'number';

        if (!hasRatings && e.date < witzheldenStart.date) {
          return false;
        }
        if (e.type === 'spiel' || e.type === 'turnier') {
          return (
            hasRatings ||
            hasNumericScore ||
            Boolean(e.isCompleted) ||
            (e.date >= todayIso && e.date <= cutoffStr)
          );
        }
        return Boolean(e.isCompleted) || hasRatings || e.date <= cutoffStr;
      })
      .sort((a, b) => {
        const dc = a.date.localeCompare(b.date);
        if (dc !== 0) return dc;
        return (a.time || '').localeCompare(b.time || '');
      });
  }, [events, spieleEvents, witzheldenStart.date, activeFilter]);

  const spielePlayerSummaries = useMemo(() => {
    return displayPlayers
      .map((pl) => {
        let scoreSum = 0;
        let scoreCount = 0;
        let goalsSum = 0;
        for (const ev of spieleEvents) {
          const r = ev.performanceRatings?.[pl.id];
          if (!r) continue;
          const sc = Number(r.score);
          if (Number.isFinite(sc) && sc > 0) {
            scoreSum += sc;
            scoreCount += 1;
          }
          const g = Number(r.goals);
          if (Number.isFinite(g) && g > 0) {
            goalsSum += Math.floor(g);
          }
        }
        return {
          player: pl,
          scoreCount,
          avgScore: scoreCount > 0 ? (scoreSum / scoreCount).toFixed(1) : null,
          goalsSum,
        };
      })
      .filter((s) => s.scoreCount > 0 || s.goalsSum > 0)
      .sort((a, b) => b.scoreCount - a.scoreCount || b.goalsSum - a.goalsSum);
  }, [displayPlayers, spieleEvents]);

  const handleSelectFilter = (nextFilter: 'all' | 'spiele' | 'training') => {
    setEventFilter(nextFilter);
    if (nextFilter === 'spiele' && spielePlayerSummaries.length > 0) {
      const currentHasData = spielePlayerSummaries.some(
        (s) => s.player.id === selectedPlayerId
      );
      if (!currentHasData) {
        setSelectedPlayerId(spielePlayerSummaries[0].player.id);
      }
    }
  };

  const currentPlayer = useMemo(() => {
    return displayPlayers.find((p) => p.id === selectedPlayerId) || displayPlayers[0] || null;
  }, [displayPlayers, selectedPlayerId]);

  const currentIndex = displayPlayers.findIndex((p) => p.id === selectedPlayerId);

  const handlePrev = () => {
    if (displayPlayers.length === 0) return;
    const prevIdx = (currentIndex - 1 + displayPlayers.length) % displayPlayers.length;
    setSelectedPlayerId(displayPlayers[prevIdx].id);
  };

  const handleNext = () => {
    if (displayPlayers.length === 0) return;
    const nextIdx = (currentIndex + 1) % displayPlayers.length;
    setSelectedPlayerId(displayPlayers[nextIdx].id);
  };

  const headerTitle =
    lockedFilter === 'spiele'
      ? 'Zick-Zack-Grafik · Spiele'
      : lockedFilter === 'training'
      ? 'Zick-Zack-Grafik · Training'
      : 'Zick-Zack-Leistungskurve';

  return (
    <div
      className={`bg-white border border-slate-200 rounded-2xl ${
        compact ? 'p-2.5 sm:p-3 space-y-2' : 'p-4 sm:p-5 space-y-4 border-slate-300'
      } shadow-sm`}
    >
      {/* Top Header & Controls */}
      <div
        className={`flex flex-col lg:flex-row lg:items-center justify-between gap-2 border-b border-slate-200 ${
          compact ? 'pb-2' : 'pb-3'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`${
              compact ? 'w-8 h-8 rounded-xl' : 'w-10 h-10 rounded-2xl'
            } bg-red-50 border border-red-200 flex items-center justify-center text-red-600 shrink-0`}
          >
            <TrendingUp className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                className={`${
                  compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
                } font-black text-slate-900 tracking-tight`}
              >
                {headerTitle}
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                <span>
                  {activeFilter === 'spiele'
                    ? 'Alle Saison-Spiele & Turniere'
                    : `Ab ${witzheldenStart.label} (${formatShortGermanDate(witzheldenStart.date)})`}
                </span>
              </span>
            </div>
            {!compact && (
              <p className="text-xs text-slate-500 mt-0.5">
                {activeFilter === 'spiele'
                  ? 'Direkt aus den Kalender-Spielbewertungen (1–10) der gesamten Saison · Nur aktive Spieler'
                  : `Direkt aus den Kalender-Bewertungen (1–10) ab dem Spiel gegen ${witzheldenStart.label} · Nur aktive Spieler`}
              </p>
            )}
          </div>
        </div>

        {/* Filters + View toggle + Player switcher */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Event type filter (hidden when locked to Spiele or Training in Kalender) */}
          {!lockedFilter && (
            <div className="flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => handleSelectFilter('all')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  eventFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Alle ({calendarEventsFromWitzhelden.length})
              </button>
              <button
                type="button"
                onClick={() => handleSelectFilter('spiele')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  eventFilter === 'spiele'
                    ? 'bg-white text-red-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Spiele ({spieleEvents.length})
              </button>
              <button
                type="button"
                onClick={() => handleSelectFilter('training')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  eventFilter === 'training'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Training
              </button>
            </div>
          )}

          {/* Single vs All toggle */}
          <div className="flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('single')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'single'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Einzeln
            </button>
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Alle ({displayPlayers.length})</span>
            </button>
          </div>

          {/* Player dropdown with prev/next (only in single mode) */}
          {viewMode === 'single' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrev}
                className="p-1.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 active:scale-95"
                title="Vorheriger Spieler"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="relative">
                <select
                  value={selectedPlayerId}
                  onChange={(e) => setSelectedPlayerId(e.target.value)}
                  className="appearance-none bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-xl pl-3 pr-7 py-1.5 text-xs font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500 cursor-pointer shadow-2xs"
                >
                  {displayPlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.number} {p.firstName} {p.lastName || ''}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="p-1.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 active:scale-95"
                title="Nächster Spieler"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Spiele Rated/Goals Quick Switcher Strip */}
      {!compact && activeFilter === 'spiele' && spielePlayerSummaries.length > 0 && (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-black text-slate-700 mr-1">Spiele-Daten:</span>
          {spielePlayerSummaries.map((item) => {
            const isSel = viewMode === 'single' && item.player.id === currentPlayer?.id;
            return (
              <button
                key={item.player.id}
                type="button"
                onClick={() => {
                  setViewMode('single');
                  setSelectedPlayerId(item.player.id);
                }}
                className={`px-2 py-0.5 rounded-lg font-bold border transition-colors ${
                  isSel
                    ? 'bg-red-600 text-white border-red-600 shadow-2xs'
                    : 'bg-white hover:bg-red-50 text-slate-800 border-slate-200'
                }`}
              >
                #{item.player.number} {item.player.firstName}
                {item.avgScore ? ` · ⭐ ${item.avgScore}` : ''}
                {item.goalsSum > 0 ? ` · ⚽ ${item.goalsSum}` : ''}
              </button>
            );
          })}
        </div>
      )}

      {/* Render Single Player or All Active Players */}
      {viewMode === 'single' ? (
        currentPlayer ? (
          <CompactPlayerZickZackCard
            player={currentPlayer}
            events={events}
            filteredCalendarEvents={calendarEventsFromWitzhelden}
            activeFilter={activeFilter}
            compact={compact}
            isActive={true}
            canEditRatings={canEditRatings}
            onQuickUpdatePlayerRating={onQuickUpdatePlayerRating}
          />
        ) : (
          <div className="p-8 text-center text-slate-400 text-xs">
            Kein aktiver Spieler ausgewählt.
          </div>
        )
      ) : (
        <div className="space-y-3">
          {displayPlayers.map((player) => (
            <CompactPlayerZickZackCard
              key={player.id}
              player={player}
              events={events}
              filteredCalendarEvents={calendarEventsFromWitzhelden}
              activeFilter={activeFilter}
              compact={compact}
              isActive={player.id === selectedPlayerId}
              canEditRatings={canEditRatings}
              onQuickUpdatePlayerRating={onQuickUpdatePlayerRating}
            />
          ))}
        </div>
      )}
    </div>
  );
};
