import { MemberAccount, MemberAccountType, Player, TeamEvent, UserRole } from '../types/football';

export const TRAINING_ABSAGE_REASONS = [
  'Krank / Erkältet',
  'Verletzt',
  'Lernen',
  'Schule / Lernen',
  'Familie / Privat',
  'Urlaub',
  'Unentschuldigt',
  'Anderer Grund',
] as const;

export const MATCH_ABSAGE_REASONS = [
  'Nicht nominiert',
  ...TRAINING_ABSAGE_REASONS,
] as const;

export function getAbsageReasonsForEvent(
  event?: Pick<TeamEvent, 'type'> | null
): readonly string[] {
  if (event && (event.type === 'spiel' || event.type === 'turnier')) {
    return MATCH_ABSAGE_REASONS;
  }
  return TRAINING_ABSAGE_REASONS;
}

export interface TrainingCutoffInfo {
  isLocked: boolean;
  cutoffHours: number;
  startMs: number;
  cutoffMs: number;
  hoursLeft: number;
}

export function getTrainingCutoffInfo(
  event: Pick<TeamEvent, 'type' | 'date' | 'time'>,
  cutoffHours = 2,
  nowMs = Date.now()
): TrainingCutoffInfo {
  const safeHours = Math.max(0, Number.isFinite(Number(cutoffHours)) ? Number(cutoffHours) : 2);
  if (event.type !== 'training' || !event.date) {
    return {
      isLocked: false,
      cutoffHours: safeHours,
      startMs: 0,
      cutoffMs: 0,
      hoursLeft: Infinity,
    };
  }
  const rawTime = (event.time || '18:30').trim();
  const timeMatch = rawTime.match(/(\d{1,2}):(\d{2})/);
  const hh = timeMatch ? timeMatch[1].padStart(2, '0') : '18';
  const mm = timeMatch ? timeMatch[2] : '30';
  const startMs = new Date(`${event.date}T${hh}:${mm}:00`).getTime();
  if (!Number.isFinite(startMs)) {
    return {
      isLocked: false,
      cutoffHours: safeHours,
      startMs: 0,
      cutoffMs: 0,
      hoursLeft: Infinity,
    };
  }
  const cutoffMs = startMs - safeHours * 60 * 60 * 1000;
  const isLocked = safeHours > 0 ? nowMs >= cutoffMs : nowMs >= startMs;
  return {
    isLocked,
    cutoffHours: safeHours,
    startMs,
    cutoffMs,
    hoursLeft: (startMs - nowMs) / (60 * 60 * 1000),
  };
}

export interface MemberSessionLike {
  accountId?: string;
  accountType?: MemberAccountType;
  linkedPlayerId?: string;
}

/**
 * Returns `null` when unrestricted (Admin, Trainer, Kasse),
 * or an explicit array of permitted player IDs for `userRole === 'mitglied'` (Spieler / Eltern).
 */
export function resolveAllowedPlayerIdsForMember(
  userRole: UserRole | string,
  currentUsername: string,
  accountSession: MemberSessionLike | undefined,
  memberAccounts: MemberAccount[],
  players: Player[]
): string[] | null {
  if (userRole !== 'mitglied') return null;

  const activePlayers = players.filter((p) => !p.isOffline);
  const allowedSet = new Set<string>();

  const matchedAccount = memberAccounts.find(
    (a) =>
      (accountSession?.accountId && a.id === accountSession.accountId) ||
      (currentUsername && a.displayName.trim().toLowerCase() === currentUsername.trim().toLowerCase())
  );

  const rawLinkedId = accountSession?.linkedPlayerId || matchedAccount?.linkedPlayerId;
  if (rawLinkedId) {
    for (const part of rawLinkedId.split(',')) {
      const id = part.trim();
      if (id && activePlayers.some((p) => p.id === id)) {
        allowedSet.add(id);
      }
    }
  }

  // Fallback name match ONLY if linkedPlayerId was not set cleanly
  if (allowedSet.size === 0) {
    const candidates = [matchedAccount?.linkedPlayerName, currentUsername]
      .filter((v): v is string => Boolean(v && v.trim()))
      .map((v) =>
        v
          .replace(/^(eltern|mama|papa|vater|mutter)\s*[:(\-]?\s*/i, '')
          .replace(/\)\s*$/g, '')
          .trim()
          .toLowerCase()
      );

    for (const cand of candidates) {
      if (!cand) continue;
      const byName = activePlayers.find(
        (p) =>
          p.firstName.toLowerCase() === cand ||
          `${p.firstName} ${p.lastName}`.trim().toLowerCase() === cand
      );
      if (byName) {
        allowedSet.add(byName.id);
        break;
      }
    }
  }

  return Array.from(allowedSet);
}

/**
 * Orders training/sonstiges events so the current training stays at index 0
 * until 05:00 AM local time on the day of the next scheduled training.
 * Below index 0: previous trainings (newest first), then later trainings (soonest first).
 */
export function sortTrainingEventsWithMorningSwitch(
  trainingEvents: TeamEvent[],
  nowMs = Date.now()
): { sortedEvents: TeamEvent[]; currentTrainingId: string | null } {
  if (trainingEvents.length === 0) {
    return { sortedEvents: [], currentTrainingId: null };
  }

  const chronological = [...trainingEvents].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    return (a.time || '').localeCompare(b.time || '');
  });

  let pinnedIndex = -1;
  for (let i = 0; i < chronological.length; i++) {
    const ev = chronological[i];
    const switchMs = new Date(`${ev.date}T05:00:00`).getTime();
    if (Number.isFinite(switchMs) && nowMs >= switchMs) {
      pinnedIndex = i;
    }
  }

  // If no training has reached its 05:00 morning switch yet, pin the earliest upcoming training
  if (pinnedIndex < 0) {
    pinnedIndex = 0;
  }

  const pinned = chronological[pinnedIndex];
  const earlierDesc = chronological.slice(0, pinnedIndex).reverse();
  const laterAsc = chronological.slice(pinnedIndex + 1);

  return {
    sortedEvents: [pinned, ...earlierDesc, ...laterAsc],
    currentTrainingId: pinned.id,
  };
}
