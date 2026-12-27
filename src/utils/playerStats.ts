import { Player, TeamEvent } from '../types/football';

export interface ComputedPlayerStats {
  spieleDabei: number;
  spieleFehlt: number;
  spieleGesamt: number;
  trainDabei: number;
  trainFehlt: number;
  trainGesamt: number;
  trainPct: number;
  calMatchDabei: number;
  calMatchFehlt: number;
  calTrainDabei: number;
  calTrainFehlt: number;
  isManual: boolean;
}

export const LEGACY_MANUAL_BASELINE_CUTOFF_DATE = '2026-11-21';

export function isCalendarEventCancelled(ev: TeamEvent): boolean {
  if (ev.isCancelled) return true;
  if (ev.type === 'training' && ev.isArchived) {
    const notesLower = (ev.notes || '').toLowerCase();
    if (notesLower.includes('training abgesagt') || notesLower.includes('findet nicht statt')) {
      return true;
    }
  }
  return false;
}

export function isCalendarEventFinalized(ev: TeamEvent): boolean {
  if (isCalendarEventCancelled(ev)) {
    return false;
  }
  const hasRatings = Boolean(
    ev.performanceRatings &&
      Object.values(ev.performanceRatings).some(
        (r) =>
          r &&
          ((typeof r.score === 'number' && r.score > 0) ||
            (typeof r.goals === 'number' && r.goals > 0) ||
            (typeof r.yellowCards === 'number' && r.yellowCards > 0) ||
            (typeof r.redCards === 'number' && r.redCards > 0))
      )
  );
  const hasNumericScore =
    typeof ev.scoreHome === 'number' && typeof ev.scoreAway === 'number';
  return (
    Boolean(ev.isArchived) ||
    Boolean(ev.isCompleted) ||
    hasRatings ||
    hasNumericScore
  );
}

export function getFinalizedCalendarEventIds(events: TeamEvent[]): string[] {
  return events.filter(isCalendarEventFinalized).map((ev) => ev.id);
}

export function computeCalendarAttendanceCounts(player: Player, events: TeamEvent[]) {
  let calMatchDabei = 0;
  let calMatchFehlt = 0;
  let calTrainDabei = 0;
  let calTrainFehlt = 0;
  let deltaMatchDabei = 0;
  let deltaMatchFehlt = 0;
  let deltaTrainDabei = 0;
  let deltaTrainFehlt = 0;

  // Offline / pausierte Spieler werden bei Spiel und Training nicht geführt
  if (player.isOffline) {
    return {
      calMatchDabei,
      calMatchFehlt,
      calTrainDabei,
      calTrainFehlt,
      deltaMatchDabei,
      deltaMatchFehlt,
      deltaTrainDabei,
      deltaTrainFehlt,
    };
  }

  const firstLower = player.firstName.toLowerCase().trim();
  const fullLower = `${player.firstName} ${player.lastName}`.toLowerCase().trim();
  const baselineIdSet = Array.isArray(player.statsBaselineEventIds)
    ? new Set(player.statsBaselineEventIds)
    : null;

  for (const ev of events) {
    if (!isCalendarEventFinalized(ev)) {
      continue;
    }

    const isInBaseline = baselineIdSet
      ? baselineIdSet.has(ev.id)
      : ev.date <= LEGACY_MANUAL_BASELINE_CUTOFF_DATE;

    const ratingEntry = ev.performanceRatings?.[player.id];
    const hasPlayerRating = Boolean(
      ratingEntry &&
        ((typeof ratingEntry.score === 'number' && ratingEntry.score > 0) ||
          (typeof ratingEntry.goals === 'number' && ratingEntry.goals > 0) ||
          (typeof ratingEntry.yellowCards === 'number' && ratingEntry.yellowCards > 0) ||
          (typeof ratingEntry.redCards === 'number' && ratingEntry.redCards > 0))
    );

    const att = ev.attendees?.find(
      (a) =>
        a.playerId === player.id ||
        a.playerName.toLowerCase().trim() === firstLower ||
        a.playerName.toLowerCase().trim() === fullLower
    );

    const status = att?.status;

    if (hasPlayerRating) {
      if (ev.type === 'spiel' || ev.type === 'turnier') {
        calMatchDabei++;
        if (!isInBaseline) deltaMatchDabei++;
      } else if (ev.type === 'training') {
        calTrainDabei++;
        if (!isInBaseline) deltaTrainDabei++;
      }
      continue;
    }

    if (status === 'abgesagt') {
      if (ev.type === 'spiel' || ev.type === 'turnier') {
        calMatchFehlt++;
        if (!isInBaseline) deltaMatchFehlt++;
      } else if (ev.type === 'training') {
        calTrainFehlt++;
        if (!isInBaseline) deltaTrainFehlt++;
      }
      continue;
    }

    if (status === 'unsicher') {
      const eventHasAnyRatings = Boolean(
        ev.performanceRatings &&
          Object.values(ev.performanceRatings).some(
            (r) =>
              r &&
              ((typeof r.score === 'number' && r.score > 0) ||
                (typeof r.goals === 'number' && r.goals > 0) ||
                (typeof r.yellowCards === 'number' && r.yellowCards > 0) ||
                (typeof r.redCards === 'number' && r.redCards > 0))
          )
      );
      if (eventHasAnyRatings) {
        if (ev.type === 'spiel' || ev.type === 'turnier') {
          calMatchFehlt++;
          if (!isInBaseline) deltaMatchFehlt++;
        } else if (ev.type === 'training') {
          calTrainFehlt++;
          if (!isInBaseline) deltaTrainFehlt++;
        }
      } else {
        if (ev.type === 'spiel' || ev.type === 'turnier') {
          calMatchDabei++;
          if (!isInBaseline) deltaMatchDabei++;
        } else if (ev.type === 'training') {
          calTrainDabei++;
          if (!isInBaseline) deltaTrainDabei++;
        }
      }
      continue;
    }

    if (ev.type === 'spiel' || ev.type === 'turnier') {
      calMatchDabei++;
      if (!isInBaseline) deltaMatchDabei++;
    } else if (ev.type === 'training') {
      calTrainDabei++;
      if (!isInBaseline) deltaTrainDabei++;
    }
  }

  return {
    calMatchDabei,
    calMatchFehlt,
    calTrainDabei,
    calTrainFehlt,
    deltaMatchDabei,
    deltaMatchFehlt,
    deltaTrainDabei,
    deltaTrainFehlt,
  };
}

export function computePlayerMatchTrainingStats(
  player: Player,
  events: TeamEvent[]
): ComputedPlayerStats {
  const {
    calMatchDabei,
    calMatchFehlt,
    calTrainDabei,
    calTrainFehlt,
    deltaMatchDabei,
    deltaMatchFehlt,
    deltaTrainDabei,
    deltaTrainFehlt,
  } = computeCalendarAttendanceCounts(player, events);

  const isManual = player.statsMode === 'manual';

  if (isManual) {
    const baseSpieleDabei = Math.max(0, Number(player.matchesPlayed) || 0);
    const baseSpieleFehlt =
      player.matchesMissedCount !== undefined
        ? Math.max(0, Number(player.matchesMissedCount) || 0)
        : Math.max(0, (Number(player.matchesTotalCount) || baseSpieleDabei) - baseSpieleDabei);
    let spieleDabei = baseSpieleDabei + deltaMatchDabei;
    let spieleFehlt = baseSpieleFehlt + deltaMatchFehlt;
    let spieleGesamt = spieleDabei + spieleFehlt;
    const calMatchTotal = calMatchDabei + calMatchFehlt;
    if (calMatchTotal > 0 && spieleGesamt > 0 && spieleGesamt < calMatchTotal) {
      spieleDabei = calMatchDabei;
      spieleFehlt = calMatchFehlt;
      spieleGesamt = calMatchTotal;
    }

    const baseTrainDabei = Math.max(0, Number(player.trainingAttendedCount) || 0);
    const baseTrainFehlt =
      player.trainingMissedCount !== undefined
        ? Math.max(0, Number(player.trainingMissedCount) || 0)
        : Math.max(0, (Number(player.trainingTotalCount) || baseTrainDabei) - baseTrainDabei);
    let trainDabei = baseTrainDabei + deltaTrainDabei;
    let trainFehlt = baseTrainFehlt + deltaTrainFehlt;
    let trainGesamt = trainDabei + trainFehlt;
    const calTrainTotal = calTrainDabei + calTrainFehlt;
    if (calTrainTotal > 0 && trainGesamt > 0 && trainGesamt < calTrainTotal) {
      trainDabei = calTrainDabei;
      trainFehlt = calTrainFehlt;
      trainGesamt = calTrainTotal;
    }
    const trainPct =
      trainGesamt > 0
        ? Math.round((trainDabei / trainGesamt) * 100)
        : 0;

    return {
      spieleDabei,
      spieleFehlt,
      spieleGesamt,
      trainDabei,
      trainFehlt,
      trainGesamt,
      trainPct,
      calMatchDabei,
      calMatchFehlt,
      calTrainDabei,
      calTrainFehlt,
      isManual: true,
    };
  }

  // Automatic mode (default): pull live from calendar events if calendar has data,
  // or fall back to any legacy stored values when calendar has no records yet.
  const hasCalMatches = calMatchDabei > 0 || calMatchFehlt > 0;
  const hasCalTrainings = calTrainDabei > 0 || calTrainFehlt > 0;

  const spieleDabei = hasCalMatches ? calMatchDabei : Math.max(0, Number(player.matchesPlayed) || 0);
  const spieleFehlt = hasCalMatches
    ? calMatchFehlt
    : player.matchesMissedCount !== undefined
    ? Math.max(0, Number(player.matchesMissedCount) || 0)
    : Math.max(0, (Number(player.matchesTotalCount) || spieleDabei) - spieleDabei);
  const spieleGesamt = spieleDabei + spieleFehlt;

  const trainDabei = hasCalTrainings
    ? calTrainDabei
    : Math.max(0, Number(player.trainingAttendedCount) || 0);
  const trainFehlt = hasCalTrainings
    ? calTrainFehlt
    : player.trainingMissedCount !== undefined
    ? Math.max(0, Number(player.trainingMissedCount) || 0)
    : Math.max(0, (Number(player.trainingTotalCount) || trainDabei) - trainDabei);
  const trainGesamt = trainDabei + trainFehlt;
  const trainPct =
    trainGesamt > 0
      ? Math.round((trainDabei / trainGesamt) * 100)
      : 0;

  return {
    spieleDabei,
    spieleFehlt,
    spieleGesamt,
    trainDabei,
    trainFehlt,
    trainGesamt,
    trainPct,
    calMatchDabei,
    calMatchFehlt,
    calTrainDabei,
    calTrainFehlt,
    isManual: false,
  };
}

export interface ComputedPlayerPerformanceRating {
  rating: number;
  averageRating: number | null;
  matchAverage: number | null;
  trainingAverage: number | null;
  ratedCount: number;
  isManual: boolean;
}

export function formatStarRatingValue(val: number): string {
  const rounded = Math.round(val * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function computePlayerCombinedPerformanceRating(
  player: Player,
  events: TeamEvent[]
): ComputedPlayerPerformanceRating {
  const matchScores: number[] = [];
  const trainingScores: number[] = [];

  for (const ev of events) {
    const r = ev.performanceRatings?.[player.id];
    if (r && typeof r.score === 'number' && r.score > 0) {
      if (ev.type === 'spiel' || ev.type === 'turnier') {
        matchScores.push(r.score);
      } else if (ev.type === 'training') {
        trainingScores.push(r.score);
      }
    }
  }

  const matchAverage =
    matchScores.length > 0
      ? Math.round((matchScores.reduce((a, b) => a + b, 0) / matchScores.length) * 10) / 10
      : typeof player.lastMatchGrade === 'number' && player.lastMatchGrade > 0
      ? Math.round(player.lastMatchGrade * 10) / 10
      : null;

  const trainingAverage =
    trainingScores.length > 0
      ? Math.round((trainingScores.reduce((a, b) => a + b, 0) / trainingScores.length) * 10) / 10
      : typeof player.lastTrainingGrade === 'number' && player.lastTrainingGrade > 0
      ? Math.round(player.lastTrainingGrade * 10) / 10
      : null;

  const allScores = [...matchScores, ...trainingScores];
  let averageRating: number | null = null;
  if (allScores.length > 0) {
    averageRating =
      Math.round((allScores.reduce((a, b) => a + b, 0) / allScores.length) * 10) / 10;
  } else if (matchAverage !== null && trainingAverage !== null) {
    averageRating = Math.round(((matchAverage + trainingAverage) / 2) * 10) / 10;
  } else if (matchAverage !== null) {
    averageRating = matchAverage;
  } else if (trainingAverage !== null) {
    averageRating = trainingAverage;
  }

  const isManual = player.starRatingMode === 'manual' && averageRating === null;
  const baseStored = Math.max(1, Math.min(10, Number(player.starRating) || 8));
  const rating =
    averageRating !== null
      ? Math.max(1, Math.min(10, averageRating))
      : baseStored;

  return {
    rating: Math.round(rating * 10) / 10,
    averageRating,
    matchAverage,
    trainingAverage,
    ratedCount: allScores.length,
    isManual,
  };
}

export function computePlayerTotalGoals(player: Player, events: TeamEvent[]): number {
  let calendarGoals = 0;
  for (const ev of events) {
    if (ev.type !== 'spiel' && ev.type !== 'turnier') continue;
    const g = ev.performanceRatings?.[player.id]?.goals;
    if (typeof g === 'number' && Number.isFinite(g) && g > 0) {
      calendarGoals += Math.floor(g);
    }
  }
  if (calendarGoals > 0) return calendarGoals;
  return Math.max(0, Math.floor(Number(player.goals) || 0));
}

export function computePlayerTotalYellowCards(player: Player, events: TeamEvent[]): number {
  let calendarYellow = 0;
  for (const ev of events) {
    if (ev.type !== 'spiel' && ev.type !== 'turnier') continue;
    const yc = ev.performanceRatings?.[player.id]?.yellowCards;
    if (typeof yc === 'number' && Number.isFinite(yc) && yc > 0) {
      calendarYellow += Math.floor(yc);
    }
  }
  if (calendarYellow > 0) return calendarYellow;
  return Math.max(0, Math.floor(Number(player.yellowCards) || 0));
}

export function computePlayerTotalRedCards(player: Player, events: TeamEvent[]): number {
  let calendarRed = 0;
  for (const ev of events) {
    if (ev.type !== 'spiel' && ev.type !== 'turnier') continue;
    const rc = ev.performanceRatings?.[player.id]?.redCards;
    if (typeof rc === 'number' && Number.isFinite(rc) && rc > 0) {
      calendarRed += Math.floor(rc);
    }
  }
  if (calendarRed > 0) return calendarRed;
  return Math.max(0, Math.floor(Number(player.redCards) || 0));
}

export interface DetailedPlayerKalenderStats {
  goals: number;
  trainGesamt: number;
  trainDabei: number;
  trainFehlt: number;
  trainPct: number;
  spieleGesamt: number;
  spieleDabei: number;
  spieleFehlt: number;
  spielePct: number;
  trainScoreAvg: number | null;
  trainScoreTotal: number;
  trainRatedCount: number;
  matchScoreAvg: number | null;
  matchScoreTotal: number;
  matchRatedCount: number;
  yellowCards: number;
  redCards: number;
}

export function computePlayerDetailedKalenderStats(
  player: Player,
  events: TeamEvent[]
): DetailedPlayerKalenderStats {
  const attendance = computePlayerMatchTrainingStats(player, events);
  const spielePct =
    attendance.spieleGesamt > 0
      ? Math.round((attendance.spieleDabei / attendance.spieleGesamt) * 100)
      : 0;

  const matchScores: number[] = [];
  const trainingScores: number[] = [];

  for (const ev of events) {
    const r = ev.performanceRatings?.[player.id];
    if (r && typeof r.score === 'number' && r.score > 0) {
      if (ev.type === 'spiel' || ev.type === 'turnier') {
        matchScores.push(r.score);
      } else if (ev.type === 'training') {
        trainingScores.push(r.score);
      }
    }
  }

  const trainScoreTotal = Math.round(trainingScores.reduce((a, b) => a + b, 0) * 10) / 10;
  const matchScoreTotal = Math.round(matchScores.reduce((a, b) => a + b, 0) * 10) / 10;

  const trainScoreAvg =
    trainingScores.length > 0
      ? Math.round((trainScoreTotal / trainingScores.length) * 10) / 10
      : typeof player.lastTrainingGrade === 'number' && player.lastTrainingGrade > 0
      ? Math.round(player.lastTrainingGrade * 10) / 10
      : null;

  const matchScoreAvg =
    matchScores.length > 0
      ? Math.round((matchScoreTotal / matchScores.length) * 10) / 10
      : typeof player.lastMatchGrade === 'number' && player.lastMatchGrade > 0
      ? Math.round(player.lastMatchGrade * 10) / 10
      : null;

  return {
    goals: computePlayerTotalGoals(player, events),
    trainGesamt: attendance.trainGesamt,
    trainDabei: attendance.trainDabei,
    trainFehlt: attendance.trainFehlt,
    trainPct: attendance.trainPct,
    spieleGesamt: attendance.spieleGesamt,
    spieleDabei: attendance.spieleDabei,
    spieleFehlt: attendance.spieleFehlt,
    spielePct,
    trainScoreAvg,
    trainScoreTotal,
    trainRatedCount: trainingScores.length,
    matchScoreAvg,
    matchScoreTotal,
    matchRatedCount: matchScores.length,
    yellowCards: computePlayerTotalYellowCards(player, events),
    redCards: computePlayerTotalRedCards(player, events),
  };
}

export function formatAnnouncementDateTime(dateStr?: string, createdAtMs?: number): string {
  const raw = (dateStr || '').trim();
  const hasTime = /\b\d{1,2}:\d{2}\b/.test(raw);
  if (raw && hasTime) {
    return raw.toLowerCase().includes('uhr') ? raw : `${raw} Uhr`;
  }

  if (typeof createdAtMs === 'number' && Number.isFinite(createdAtMs) && createdAtMs > 0) {
    const dt = new Date(createdAtMs);
    if (!isNaN(dt.getTime())) {
      const datePart =
        raw ||
        dt.toLocaleDateString('de-DE', {
          timeZone: 'Europe/Berlin',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });
      const timePart = dt.toLocaleTimeString('de-DE', {
        timeZone: 'Europe/Berlin',
        hour: '2-digit',
        minute: '2-digit',
      });
      return `${datePart} · ${timePart} Uhr`;
    }
  }

  if (raw) {
    return `${raw} · 18:00 Uhr`;
  }

  const now = new Date();
  const datePart = now.toLocaleDateString('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timePart = now.toLocaleTimeString('de-DE', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart} Uhr`;
}


