import { Announcement, TeamEvent } from '../types/football';

export const MATCH_REMINDER_LEAD_HOURS = 4;
export const TRAINING_REMINDER_LEAD_HOURS = 3;

export interface DueEventReminder {
  event: TeamEvent;
  reminderId: string;
  leadHours: number;
  startMs: number;
  triggerAtMs: number;
  announcement: Announcement;
}

export function getEventReminderLeadHours(event: Pick<TeamEvent, 'type'>): number | null {
  if (event.type === 'spiel' || event.type === 'turnier') {
    return MATCH_REMINDER_LEAD_HOURS;
  }
  if (event.type === 'training') {
    return TRAINING_REMINDER_LEAD_HOURS;
  }
  return null;
}

export function isEventCancelledOrFinished(
  event: Pick<TeamEvent, 'isCompleted' | 'notes' | 'isArchived' | 'isCancelled'>
): boolean {
  if (event.isCancelled || event.isCompleted || event.isArchived) return true;
  const notes = (event.notes || '').toLowerCase();
  return (
    notes.includes('abgesagt') ||
    notes.includes('abgesetzt') ||
    notes.includes('spielabbruch') ||
    notes.includes('nichtantritt') ||
    notes.includes('findet nicht statt') ||
    notes.includes('fällt aus')
  );
}

/**
 * Converts a calendar event date ('YYYY-MM-DD') and time ('HH:MM' or 'HH.MM') in Europe/Berlin
 * to UTC epoch milliseconds, independent of server or device timezone.
 */
export function parseBerlinEventDateTimeMs(
  dateStr: string,
  timeStr?: string,
  defaultHour = 18,
  defaultMinute = 30
): number {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!dm) return NaN;
  const tm = /(\d{1,2})[:.](\d{2})/.exec((timeStr || '').trim());
  const year = Number(dm[1]);
  const month = Number(dm[2]);
  const day = Number(dm[3]);
  const hour = tm ? Math.min(23, Math.max(0, Number(tm[1]))) : defaultHour;
  const minute = tm ? Math.min(59, Math.max(0, Number(tm[2]))) : defaultMinute;

  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0);
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Berlin',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const parts = fmt.formatToParts(new Date(utcGuess));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
    const bUtc = Date.UTC(
      get('year'),
      get('month') - 1,
      get('day'),
      get('hour') % 24,
      get('minute'),
      0
    );
    const offsetMs = bUtc - utcGuess;
    return utcGuess - offsetMs;
  } catch {
    return new Date(
      `${dm[1]}-${dm[2]}-${dm[3]}T${String(hour).padStart(2, '0')}:${String(minute).padStart(
        2,
        '0'
      )}:00`
    ).getTime();
  }
}

export function isAutoReminderId(id?: string | null): boolean {
  return Boolean(id && id.startsWith('auto-rem-'));
}

export function isManualReminderId(id?: string | null): boolean {
  return Boolean(id && id.startsWith('manual-rem-'));
}

export function isNominationAnnouncementId(id?: string | null): boolean {
  return Boolean(id && id.startsWith('ann-nom-'));
}

export function isEventReminderId(id?: string | null): boolean {
  return isAutoReminderId(id) || isManualReminderId(id);
}

export function isAutoKasseReminderId(id?: string | null): boolean {
  return Boolean(id && id.startsWith('auto-kasse-3m-'));
}

export function buildEventReminderId(
  event: Pick<TeamEvent, 'id' | 'date' | 'time'>,
  leadHours: number
): string {
  const tm = /(\d{1,2})[:.](\d{2})/.exec((event.time || '').trim());
  const timeSlug = tm ? `${tm[1].padStart(2, '0')}${tm[2]}` : '1830';
  return `auto-rem-${event.id}-${event.date}-${timeSlug}-${leadHours}h`;
}

export function getEventReminderExpiryMs(
  event: Pick<TeamEvent, 'type' | 'date' | 'time' | 'endTime'>
): number {
  const isMatch = event.type === 'spiel' || event.type === 'turnier';
  const defaultTime = isMatch ? '15:30' : '18:30';
  const startMs = parseBerlinEventDateTimeMs(
    event.date,
    event.time || defaultTime,
    isMatch ? 15 : 18,
    30
  );
  if (!Number.isFinite(startMs)) return NaN;

  // Spiel-Erinnerung verschwindet direkt nach Anpfiff / Spielzeit
  if (isMatch) {
    return startMs;
  }

  // Trainings-Erinnerung verschwindet sobald die Trainings-Endzeit erreicht ist
  if (event.type === 'training') {
    const rawEnd = (event.endTime || '').trim();
    if (rawEnd) {
      const endMs = parseBerlinEventDateTimeMs(event.date, rawEnd, 20, 0);
      if (Number.isFinite(endMs) && endMs > startMs) {
        return endMs;
      }
    }
    return startMs + 90 * 60 * 1000;
  }

  return startMs;
}

export function getMatchEndExpiryMs(
  event: Pick<TeamEvent, 'type' | 'date' | 'time' | 'endTime'>
): number {
  const isMatch = event.type === 'spiel' || event.type === 'turnier';
  const defaultTime = isMatch ? '15:30' : '18:30';
  const startMs = parseBerlinEventDateTimeMs(
    event.date,
    event.time || defaultTime,
    isMatch ? 15 : 18,
    30
  );
  if (!Number.isFinite(startMs)) return NaN;

  const rawEnd = (event.endTime || '').trim();
  if (rawEnd) {
    const endMs = parseBerlinEventDateTimeMs(event.date, rawEnd, isMatch ? 17 : 20, 0);
    if (Number.isFinite(endMs) && endMs > startMs) {
      return endMs;
    }
  }
  return startMs + 90 * 60 * 1000;
}

function parseNominationContentEventEndMs(
  content: string | undefined,
  events: TeamEvent[]
): number {
  if (!content) return NaN;
  const dateMatch = /(\d{2})\.(\d{2})\.(\d{4})/.exec(content);
  if (!dateMatch) return NaN;
  const isoDate = `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`;
  const timeMatch = /Ansto(?:ß|ss)\s*:\s*(\d{1,2})[:.](\d{2})/i.exec(content);
  const timeStr = timeMatch
    ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`
    : '15:30';

  const sameDateMatches = events.filter(
    (ev) => ev?.date === isoDate && (ev.type === 'spiel' || ev.type === 'turnier')
  );
  if (sameDateMatches.length === 1) {
    const ev = sameDateMatches[0];
    if (isEventCancelledOrFinished(ev)) return 0;
    return getMatchEndExpiryMs(ev);
  }
  if (sameDateMatches.length > 1) {
    const lowerContent = content.toLowerCase();
    const byName = sameDateMatches.find(
      (ev) =>
        (ev.opponent && lowerContent.includes(ev.opponent.toLowerCase())) ||
        (ev.title && lowerContent.includes(ev.title.toLowerCase()))
    );
    if (byName) {
      if (isEventCancelledOrFinished(byName)) return 0;
      return getMatchEndExpiryMs(byName);
    }
  }

  const startMs = parseBerlinEventDateTimeMs(isoDate, timeStr, 15, 30);
  return Number.isFinite(startMs) ? startMs + 90 * 60 * 1000 : NaN;
}

export function isEventReminderAnnouncementExpired(
  ann: Pick<Announcement, 'id' | 'createdAtMs' | 'targetEventId' | 'content'>,
  events: TeamEvent[],
  nowMs = Date.now()
): boolean {
  if (!ann?.id) return false;

  if (isNominationAnnouncementId(ann.id)) {
    let matchedEv: TeamEvent | undefined;
    if (ann.targetEventId) {
      matchedEv = events.find((ev) => ev?.id === ann.targetEventId);
    }
    if (!matchedEv) {
      const prefixMatches = events
        .filter((ev) => Boolean(ev?.id) && ann.id.startsWith(`ann-nom-${ev.id}-`))
        .sort((a, b) => b.id.length - a.id.length);
      matchedEv = prefixMatches[0];
    }
    if (matchedEv) {
      if (isEventCancelledOrFinished(matchedEv)) return true;
      const endMs = getMatchEndExpiryMs(matchedEv);
      return Number.isFinite(endMs) && nowMs >= endMs;
    }
    const contentEndMs = parseNominationContentEventEndMs(ann.content, events);
    return Number.isFinite(contentEndMs) && nowMs >= contentEndMs;
  }

  if (!isEventReminderId(ann.id)) return false;

  const matchingEvents = events.filter(
    (ev) =>
      Boolean(ev?.id) &&
      (ann.id.startsWith(`auto-rem-${ev.id}-`) || ann.id.startsWith(`manual-rem-${ev.id}-`))
  );
  matchingEvents.sort((a, b) => b.id.length - a.id.length);
  const matchedEv = matchingEvents[0];

  if (matchedEv) {
    if (isEventCancelledOrFinished(matchedEv)) return true;
    const expiryMs = getEventReminderExpiryMs(matchedEv);
    return Number.isFinite(expiryMs) && nowMs >= expiryMs;
  }

  const autoMatch = /^auto-rem-.+-(\d{4}-\d{2}-\d{2})-(\d{4})-(\d+)h$/.exec(ann.id);
  if (autoMatch) {
    const [, dateStr, hhmm, leadStr] = autoMatch;
    const leadHours = Number(leadStr);
    const timeStr = `${hhmm.slice(0, 2)}:${hhmm.slice(2, 4)}`;
    const startMs = parseBerlinEventDateTimeMs(dateStr, timeStr, leadHours === 3 ? 18 : 15, 30);
    if (Number.isFinite(startMs)) {
      const fallbackExpiryMs = leadHours === 3 ? startMs + 90 * 60 * 1000 : startMs;
      return nowMs >= fallbackExpiryMs;
    }
  }

  if (isManualReminderId(ann.id) && typeof ann.createdAtMs === 'number' && ann.createdAtMs > 0) {
    return nowMs - ann.createdAtMs > 8 * 60 * 60 * 1000;
  }

  return false;
}

function formatTimeRemainingGerman(msLeft: number): string {
  const totalMins = Math.max(1, Math.round(msLeft / 60000));
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours <= 0) return `in ${mins} Min.`;
  if (mins === 0) return `in ${hours} Std.`;
  return `in ${hours} Std. ${mins} Min.`;
}

export function buildEventReminderAnnouncement(
  event: TeamEvent,
  leadHours: number,
  nowMs = Date.now(),
  overrideId?: string
): Announcement {
  const isMatch = event.type === 'spiel' || event.type === 'turnier';
  const defaultTime = isMatch ? '15:30' : '18:30';
  const rawTime = (event.time || defaultTime).trim();
  const normalizedTm = /(\d{1,2})[:.](\d{2})/.exec(rawTime);
  const displayTime = normalizedTm
    ? `${normalizedTm[1].padStart(2, '0')}:${normalizedTm[2]}`
    : defaultTime;
  const startMs = parseBerlinEventDateTimeMs(
    event.date,
    displayTime,
    isMatch ? 15 : 18,
    30
  );
  const msLeft = Number.isFinite(startMs) ? Math.max(0, startMs - nowMs) : leadHours * 3600 * 1000;
  const remainingLabel =
    msLeft > 0 && msLeft <= leadHours * 3600 * 1000
      ? formatTimeRemainingGerman(msLeft)
      : `in ${leadHours} Std.`;

  const reminderId = overrideId || buildEventReminderId(event, leadHours);
  const stampDate = new Date(nowMs);
  const datePart = stampDate.toLocaleDateString('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timePart = stampDate.toLocaleTimeString('de-DE', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateLabel = `${datePart} · ${timePart} Uhr`;

  const treffpunktHint = event.meetingTime ? ` Treffpunkt: ${event.meetingTime} Uhr.` : '';
  const locationHint = event.location ? ` Ort: ${event.location}.` : '';

  const title = isMatch
    ? `⚽ Spiel-Erinnerung (${remainingLabel}): ${
        event.opponent ? `vs. ${event.opponent}` : event.title
      }`
    : `🏃 Trainings-Erinnerung (${remainingLabel}): ${displayTime} Uhr`;

  const content = isMatch
    ? `Erinnerung an alle Spieler: Heute um ${displayTime} Uhr beginnt ${event.title}${
        event.opponent && !event.title.toLowerCase().includes(event.opponent.toLowerCase())
          ? ` gegen ${event.opponent}`
          : ''
      }.${treffpunktHint}${locationHint} Bitte pünktlich erscheinen, Trikot/Sachen einpacken und Status im Kalender prüfen!`
    : `Erinnerung an alle Spieler: Heute um ${displayTime} Uhr ist ${event.title}.${treffpunktHint}${locationHint} Bitte Fußballschuhe, Schienbeinschoner und Trinkflasche mitbringen!`;

  return {
    id: reminderId,
    title,
    date: dateLabel,
    author: `Auto-Erinnerung (${leadHours} Std. vorher)`,
    badge: isMatch ? 'Spieltag' : 'Training',
    content,
    isPushNotification: true,
    targetType: 'all',
    targetGroup: 'alle',
    targetLabel: 'Alle Spieler & Eltern',
    createdAtMs: nowMs,
  };
}

export function getDueEventReminders(
  events: TeamEvent[],
  nowMs = Date.now()
): DueEventReminder[] {
  const due: DueEventReminder[] = [];

  for (const ev of events) {
    if (!ev || !ev.id || !ev.date) continue;
    const leadHours = getEventReminderLeadHours(ev);
    if (!leadHours) continue;
    if (isEventCancelledOrFinished(ev)) continue;

    const isMatch = ev.type === 'spiel' || ev.type === 'turnier';
    const startMs = parseBerlinEventDateTimeMs(ev.date, ev.time || (isMatch ? '15:30' : '18:30'));
    if (!Number.isFinite(startMs)) continue;

    const triggerAtMs = startMs - leadHours * 60 * 60 * 1000;
    if (nowMs >= triggerAtMs && nowMs < startMs) {
      const reminderId = buildEventReminderId(ev, leadHours);
      due.push({
        event: ev,
        reminderId,
        leadHours,
        startMs,
        triggerAtMs,
        announcement: buildEventReminderAnnouncement(ev, leadHours, nowMs, reminderId),
      });
    }
  }

  return due.sort((a, b) => a.startMs - b.startMs);
}

export function getNextScheduledReminderPreview(
  events: TeamEvent[],
  nowMs = Date.now()
): {
  event: TeamEvent;
  leadHours: number;
  startMs: number;
  triggerAtMs: number;
  isDueNow: boolean;
} | null {
  const candidates: Array<{
    event: TeamEvent;
    leadHours: number;
    startMs: number;
    triggerAtMs: number;
    isDueNow: boolean;
  }> = [];

  for (const ev of events) {
    if (!ev || !ev.id || !ev.date) continue;
    const leadHours = getEventReminderLeadHours(ev);
    if (!leadHours || isEventCancelledOrFinished(ev)) continue;
    const isMatch = ev.type === 'spiel' || ev.type === 'turnier';
    const startMs = parseBerlinEventDateTimeMs(ev.date, ev.time || (isMatch ? '15:30' : '18:30'));
    if (!Number.isFinite(startMs) || startMs <= nowMs) continue;
    const triggerAtMs = startMs - leadHours * 60 * 60 * 1000;
    candidates.push({
      event: ev,
      leadHours,
      startMs,
      triggerAtMs,
      isDueNow: nowMs >= triggerAtMs && nowMs < startMs,
    });
  }

  candidates.sort((a, b) => a.startMs - b.startMs);
  return candidates[0] || null;
}
