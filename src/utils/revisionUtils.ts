import {
  ActivityLogEntry,
  GalleryImage,
  KassenMonthKey,
  Player,
  SaveRevisionEntry,
  SaveRevisionSnapshot,
  TeamOfficial,
} from '../types/football';

export const PHOTO_PLACEHOLDER_TOKEN = '__KEEP_EXISTING_PHOTO__';

const MONTH_LABELS: Partial<Record<KassenMonthKey, string>> = {
  '2026-09': 'Sep 26',
  '2026-10': 'Okt 26',
  '2026-11': 'Nov 26',
  '2026-12': 'Dez 26',
  '2027-01': 'Jan 27',
  '2027-02': 'Feb 27',
  '2027-03': 'Mär 27',
  '2027-04': 'Apr 27',
  '2027-05': 'Mai 27',
  '2027-06': 'Jun 27',
  '2027-07': 'Jul 27',
  '2027-08': 'Aug 27',
  '2027-09': 'Sep 27',
};

function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function isHeavyInlineImage(url?: string): boolean {
  return Boolean(
    url &&
      typeof url === 'string' &&
      url.startsWith('data:image/') &&
      !url.startsWith('data:image/svg+xml') &&
      url.length > 14000
  );
}

export function buildCompactRevisionSnapshot(raw: SaveRevisionSnapshot): SaveRevisionSnapshot {
  const players = (raw.players || []).map((p) => ({
    ...p,
    photoUrl: isHeavyInlineImage(p.photoUrl) ? PHOTO_PLACEHOLDER_TOKEN : p.photoUrl || '',
  }));

  const officials = (raw.officials || []).map((o) => ({
    ...o,
    photoUrl: isHeavyInlineImage(o.photoUrl) ? PHOTO_PLACEHOLDER_TOKEN : o.photoUrl || '',
  }));

  const galleryItems = (raw.galleryItems || []).map((g) => ({
    ...g,
    imageUrl: isHeavyInlineImage(g.imageUrl) ? PHOTO_PLACEHOLDER_TOKEN : g.imageUrl || '',
  }));

  return stripUndefinedDeep({
    players,
    events: raw.events || [],
    contributions: raw.contributions || [],
    transactions: raw.transactions || [],
    nominations: raw.nominations || [],
    trikotwaesche: raw.trikotwaesche || [],
    leibchenItems: raw.leibchenItems || [],
    announcements: (raw.announcements || []).slice(0, 100),
    officials,
    chatMessages: (raw.chatMessages || []).slice(-120),
    verkaufItems: raw.verkaufItems || [],
    verkaufMessages: (raw.verkaufMessages || []).slice(-120),
    verkaufMeta: raw.verkaufMeta,
    carpoolRides: raw.carpoolRides || [],
    carpoolRequests: raw.carpoolRequests || [],
    polls: raw.polls || [],
    standings: raw.standings || [],
    standingsSyncedAt: raw.standingsSyncedAt,
    taktikConfig: raw.taktikConfig,
    galleryItems,
    clubProfile: raw.clubProfile,
    memberAccounts: raw.memberAccounts || [],
  });
}

export function hydrateRevisionSnapshot(
  snapshot: SaveRevisionSnapshot,
  currentPlayers: Player[],
  currentGallery: GalleryImage[],
  currentOfficials: TeamOfficial[],
  idbPlayerPhotos: Record<string, string> = {},
  idbGalleryPhotos: Record<string, string> = {}
): SaveRevisionSnapshot {
  const currPlayerPhotoById = new Map<string, string>();
  for (const p of currentPlayers) {
    if (p.id && p.photoUrl && p.photoUrl !== PHOTO_PLACEHOLDER_TOKEN) {
      currPlayerPhotoById.set(p.id, p.photoUrl);
    }
  }
  const currOfficialPhotoById = new Map<string, string>();
  for (const o of currentOfficials) {
    if (o.id && o.photoUrl && o.photoUrl !== PHOTO_PLACEHOLDER_TOKEN) {
      currOfficialPhotoById.set(o.id, o.photoUrl);
    }
  }
  const currGalleryPhotoById = new Map<string, string>();
  for (const g of currentGallery) {
    if (g.id && g.imageUrl && g.imageUrl !== PHOTO_PLACEHOLDER_TOKEN) {
      currGalleryPhotoById.set(g.id, g.imageUrl);
    }
  }

  return {
    ...snapshot,
    players: (snapshot.players || []).map((p) => {
      if (p.photoUrl === PHOTO_PLACEHOLDER_TOKEN) {
        return {
          ...p,
          photoUrl: currPlayerPhotoById.get(p.id) || idbPlayerPhotos[p.id] || '',
        };
      }
      return p;
    }),
    officials: (snapshot.officials || []).map((o) => {
      if (o.photoUrl === PHOTO_PLACEHOLDER_TOKEN) {
        return {
          ...o,
          photoUrl: currOfficialPhotoById.get(o.id) || '',
        };
      }
      return o;
    }),
    galleryItems: (snapshot.galleryItems || []).map((g) => {
      if (g.imageUrl === PHOTO_PLACEHOLDER_TOKEN) {
        return {
          ...g,
          imageUrl: currGalleryPhotoById.get(g.id) || idbGalleryPhotos[g.id] || '',
        };
      }
      return g;
    }),
  };
}

function stableStringify(val: unknown): string {
  try {
    return JSON.stringify(val ?? null);
  } catch {
    return '';
  }
}

export function formatRevisionDateTime(ms: number): string {
  try {
    return (
      new Date(ms).toLocaleString('de-DE', {
        timeZone: 'Europe/Berlin',
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }) + ' Uhr'
    );
  } catch {
    return new Date(ms).toISOString();
  }
}

export function computeRevisionDiff(
  prevRevision: SaveRevisionEntry | undefined,
  nextSnapshot: SaveRevisionSnapshot,
  recentLogs: ActivityLogEntry[] = [],
  nowMs = Date.now()
): { summary: string; changes: string[] } {
  const prev = prevRevision?.snapshot;
  const changes: string[] = [];
  const touchedAreas = new Set<string>();

  if (!prev) {
    const playersCount = nextSnapshot.players?.length || 0;
    const eventsCount = nextSnapshot.events?.length || 0;
    const txCount = nextSnapshot.transactions?.length || 0;
    const sponsorsCount = nextSnapshot.clubProfile?.sponsors?.length || 0;

    changes.push(
      `Erst-Sicherung erstellt: ${playersCount} Spieler, ${eventsCount} Termine, ${txCount} Kassen-Buchungen, ${sponsorsCount} Sponsoren.`
    );

    const recentWindow = recentLogs.slice(0, 12);
    for (const entry of recentWindow) {
      if (entry?.action) {
        changes.push(`${entry.area}: ${entry.action} (${entry.actorName})`);
      }
    }

    return {
      summary: `Erst-Sicherung (${playersCount} Spieler · ${eventsCount} Termine)`,
      changes: changes.slice(0, 80),
    };
  }

  // 1. Kader / Spieler diff
  const prevPlayersById = new Map((prev.players || []).map((p) => [p.id, p]));
  const nextPlayersById = new Map((nextSnapshot.players || []).map((p) => [p.id, p]));
  for (const p of nextSnapshot.players || []) {
    const oldP = prevPlayersById.get(p.id);
    if (!oldP) {
      touchedAreas.add('Kader');
      changes.push(`Kader: + Spieler #${p.number} ${p.firstName} ${p.lastName} hinzugefügt`);
      continue;
    }
    const diffs: string[] = [];
    if (oldP.goals !== p.goals) diffs.push(`Tore ${oldP.goals}→${p.goals}`);
    if (oldP.assists !== p.assists) diffs.push(`Vorlagen ${oldP.assists}→${p.assists}`);
    if (oldP.matchesPlayed !== p.matchesPlayed) diffs.push(`Spiele ${oldP.matchesPlayed}→${p.matchesPlayed}`);
    if ((oldP.trainingAttendedCount ?? 0) !== (p.trainingAttendedCount ?? 0)) {
      diffs.push(`Training ${oldP.trainingAttendedCount ?? 0}→${p.trainingAttendedCount ?? 0}`);
    }
    if (oldP.starRating !== p.starRating) diffs.push(`Bewertung ${oldP.starRating}→${p.starRating}`);
    if (oldP.status !== p.status) diffs.push(`Status ${oldP.status}→${p.status}`);
    if (oldP.position !== p.position) diffs.push(`Pos. ${oldP.position}→${p.position}`);
    if (oldP.number !== p.number) diffs.push(`Nr. #${oldP.number}→#${p.number}`);
    if (Boolean(oldP.isOffline) !== Boolean(p.isOffline)) {
      diffs.push(p.isOffline ? 'Deaktiviert' : 'Reaktiviert');
    }
    if (
      diffs.length === 0 &&
      stableStringify({ ...oldP, photoUrl: '' }) !== stableStringify({ ...p, photoUrl: '' })
    ) {
      diffs.push('Profildaten aktualisiert');
    }
    if (diffs.length > 0) {
      touchedAreas.add('Kader');
      changes.push(`Kader (#${p.number} ${p.firstName}): ${diffs.join(', ')}`);
    }
  }
  for (const oldP of prev.players || []) {
    if (!nextPlayersById.has(oldP.id)) {
      touchedAreas.add('Kader');
      changes.push(`Kader: - Spieler #${oldP.number} ${oldP.firstName} ${oldP.lastName} entfernt`);
    }
  }

  // 2. Kalender / Termine diff
  const prevEventsById = new Map((prev.events || []).map((e) => [e.id, e]));
  const nextEventsById = new Map((nextSnapshot.events || []).map((e) => [e.id, e]));
  for (const ev of nextSnapshot.events || []) {
    const oldEv = prevEventsById.get(ev.id);
    if (!oldEv) {
      touchedAreas.add('Kalender');
      changes.push(`Kalender: + Termin "${ev.title}" (${ev.date}) angelegt`);
      continue;
    }
    const diffs: string[] = [];
    if (oldEv.date !== ev.date || oldEv.time !== ev.time) {
      diffs.push(`Datum/Zeit ${oldEv.date} ${oldEv.time}→${ev.date} ${ev.time}`);
    }
    if (oldEv.scoreHome !== ev.scoreHome || oldEv.scoreAway !== ev.scoreAway) {
      diffs.push(`Ergebnis ${oldEv.scoreHome ?? '-'}:${oldEv.scoreAway ?? '-'}→${ev.scoreHome ?? '-'}:${ev.scoreAway ?? '-'}`);
    }
    if (Boolean(oldEv.isCancelled) !== Boolean(ev.isCancelled)) {
      diffs.push(ev.isCancelled ? 'Abgesagt' : 'Wieder aktiv');
    }
    if (Boolean(oldEv.isArchived) !== Boolean(ev.isArchived)) {
      diffs.push(ev.isArchived ? 'Ins Archiv' : 'Aus Archiv');
    }
    if (stableStringify(oldEv.attendees) !== stableStringify(ev.attendees)) {
      diffs.push('Teilnahme / RSVP geändert');
    }
    if (stableStringify(oldEv.performanceRatings) !== stableStringify(ev.performanceRatings)) {
      const cnt = Object.keys(ev.performanceRatings || {}).length;
      diffs.push(`Noten (${cnt} Spieler)`);
    }
    if (stableStringify(oldEv.spielerDesTages) !== stableStringify(ev.spielerDesTages)) {
      diffs.push('Spieler des Tages aktualisiert');
    }
    if (diffs.length === 0 && stableStringify(oldEv) !== stableStringify(ev)) {
      diffs.push('Termindetails / Notizen geändert');
    }
    if (diffs.length > 0) {
      touchedAreas.add('Kalender');
      changes.push(`Kalender ("${ev.title}", ${ev.date}): ${diffs.join(', ')}`);
    }
  }
  for (const oldEv of prev.events || []) {
    if (!nextEventsById.has(oldEv.id)) {
      touchedAreas.add('Kalender');
      changes.push(`Kalender: - Termin "${oldEv.title}" (${oldEv.date}) gelöscht`);
    }
  }

  // 3. Mannschaftskasse (Beiträge & Buchungen)
  const prevContribById = new Map((prev.contributions || []).map((c) => [c.playerId, c]));
  for (const c of nextSnapshot.contributions || []) {
    const oldC = prevContribById.get(c.playerId);
    if (!oldC) {
      touchedAreas.add('Kasse');
      changes.push(`Kasse: + Beitragskonto für ${c.playerName} hinzugefügt`);
      continue;
    }
    const changedMonths: string[] = [];
    const allMonthKeys = new Set([
      ...Object.keys(oldC.monthlyStatus || {}),
      ...Object.keys(c.monthlyStatus || {}),
    ]);
    for (const mk of allMonthKeys) {
      const before = Boolean(oldC.monthlyStatus?.[mk]);
      const after = Boolean(c.monthlyStatus?.[mk]);
      if (before !== after) {
        const mLabel = MONTH_LABELS[mk as KassenMonthKey] || mk;
        changedMonths.push(`${mLabel}: ${after ? 'Bezahlt' : 'Offen'}`);
      }
    }
    if (changedMonths.length > 0) {
      touchedAreas.add('Kasse');
      changes.push(`Kasse (#${c.playerNumber} ${c.playerName}): ${changedMonths.join(', ')}`);
    }
  }

  const prevTxById = new Map((prev.transactions || []).map((t) => [t.id, t]));
  const nextTxById = new Map((nextSnapshot.transactions || []).map((t) => [t.id, t]));
  for (const tx of nextSnapshot.transactions || []) {
    const oldTx = prevTxById.get(tx.id);
    if (!oldTx) {
      touchedAreas.add('Kasse');
      changes.push(
        `Kasse: + Buchung "${tx.title}" (${tx.type === 'einnahme' ? '+' : '-'}${tx.amount} €)`
      );
    } else if (stableStringify(oldTx) !== stableStringify(tx)) {
      touchedAreas.add('Kasse');
      changes.push(`Kasse: Buchung "${tx.title}" geändert (${tx.amount} €)`);
    }
  }
  for (const oldTx of prev.transactions || []) {
    if (!nextTxById.has(oldTx.id)) {
      touchedAreas.add('Kasse');
      changes.push(`Kasse: - Buchung "${oldTx.title}" (${oldTx.amount} €) gelöscht`);
    }
  }

  // 4. Nominierung
  if (stableStringify(prev.nominations) !== stableStringify(nextSnapshot.nominations)) {
    touchedAreas.add('Nominierung');
    changes.push(`Nominierung: Spieltagskader aktualisiert (${nextSnapshot.nominations.length} Listen)`);
  }

  // 5. Wäsche
  if (stableStringify(prev.trikotwaesche) !== stableStringify(nextSnapshot.trikotwaesche)) {
    touchedAreas.add('Wäsche');
    changes.push('Trikotwäsche-Plan geändert');
  }
  if (stableStringify(prev.leibchenItems) !== stableStringify(nextSnapshot.leibchenItems)) {
    touchedAreas.add('Wäsche');
    changes.push('Leibchenwäsche-Plan geändert');
  }

  // 6. Info-Tafel & Umfragen
  if (stableStringify(prev.announcements) !== stableStringify(nextSnapshot.announcements)) {
    touchedAreas.add('Info-Tafel');
    const diff = (nextSnapshot.announcements?.length || 0) - (prev.announcements?.length || 0);
    changes.push(
      diff > 0
        ? `Info-Tafel: +${diff} neue Mitteilung(en)`
        : diff < 0
        ? `Info-Tafel: ${Math.abs(diff)} Mitteilung(en) entfernt`
        : 'Info-Tafel: Mitteilung bearbeitet'
    );
  }
  if (stableStringify(prev.polls) !== stableStringify(nextSnapshot.polls)) {
    touchedAreas.add('Info-Tafel');
    changes.push('Team-Umfragen / Abstimmungen aktualisiert');
  }

  // 7. Taktiktafel
  if (stableStringify(prev.taktikConfig) !== stableStringify(nextSnapshot.taktikConfig)) {
    touchedAreas.add('Taktik');
    changes.push(
      `Taktiktafel aktualisiert (${nextSnapshot.taktikConfig?.formationKey || 'Aufstellung'})`
    );
  }

  // 8. Vereinsprofil, Sponsoren & Design
  const prevSponsors = prev.clubProfile?.sponsors || [];
  const nextSponsors = nextSnapshot.clubProfile?.sponsors || [];
  if (stableStringify(prevSponsors) !== stableStringify(nextSponsors)) {
    touchedAreas.add('Sponsoren');
    changes.push(`Sponsoren-Bereich geändert (${prevSponsors.length} → ${nextSponsors.length} Felder)`);
  }
  if (
    stableStringify(prev.clubProfile?.uiCustomDesign) !==
    stableStringify(nextSnapshot.clubProfile?.uiCustomDesign)
  ) {
    touchedAreas.add('Design');
    changes.push('Design, Farben oder Listen-Reihenfolge angepasst');
  }
  const prevProfileClean = {
    ...(prev.clubProfile || {}),
    sponsors: undefined,
    uiCustomDesign: undefined,
  };
  const nextProfileClean = {
    ...(nextSnapshot.clubProfile || {}),
    sponsors: undefined,
    uiCustomDesign: undefined,
  };
  if (stableStringify(prevProfileClean) !== stableStringify(nextProfileClean)) {
    touchedAreas.add('Verein');
    changes.push('Vereinsdaten / Trainingszeiten aktualisiert');
  }

  // 9. Weitere Bereiche (Chat, Fahrgemeinschaft, Verkauf, Galerie, Trainer, Zugänge)
  if (stableStringify(prev.chatMessages) !== stableStringify(nextSnapshot.chatMessages)) {
    touchedAreas.add('Chat');
    const d = (nextSnapshot.chatMessages?.length || 0) - (prev.chatMessages?.length || 0);
    changes.push(d > 0 ? `Team-Chat: +${d} Nachricht(en)` : 'Team-Chat aktualisiert');
  }
  if (
    stableStringify(prev.carpoolRides) !== stableStringify(nextSnapshot.carpoolRides) ||
    stableStringify(prev.carpoolRequests) !== stableStringify(nextSnapshot.carpoolRequests)
  ) {
    touchedAreas.add('Fahrgemeinschaft');
    changes.push('Fahrgemeinschaften / Anfragen geändert');
  }
  if (
    stableStringify(prev.verkaufItems) !== stableStringify(nextSnapshot.verkaufItems) ||
    stableStringify(prev.verkaufMessages) !== stableStringify(nextSnapshot.verkaufMessages) ||
    stableStringify(prev.verkaufMeta) !== stableStringify(nextSnapshot.verkaufMeta)
  ) {
    touchedAreas.add('Verkauf');
    changes.push('Verkauf / Einkaufsliste aktualisiert');
  }
  if (stableStringify(prev.galleryItems) !== stableStringify(nextSnapshot.galleryItems)) {
    touchedAreas.add('Galerie');
    changes.push(
      `Galerie geändert (${prev.galleryItems?.length || 0} → ${nextSnapshot.galleryItems?.length || 0} Bilder)`
    );
  }
  if (stableStringify(prev.officials) !== stableStringify(nextSnapshot.officials)) {
    touchedAreas.add('Trainer');
    changes.push('Verantwortliche / Trainer-Daten geändert');
  }
  if (stableStringify(prev.memberAccounts) !== stableStringify(nextSnapshot.memberAccounts)) {
    touchedAreas.add('Zugänge');
    changes.push('Mitglieder-Konten / Freigaben aktualisiert');
  }
  if (stableStringify(prev.standings) !== stableStringify(nextSnapshot.standings)) {
    touchedAreas.add('Tabelle');
    changes.push('fussball.de Tabelle aktualisiert');
  }

  // Ergänze detaillierte Protokoll-Einträge seit der letzten Revision (falls noch Details fehlen)
  const prevMs = prevRevision.savedAtMs || 0;
  const relevantLogs = recentLogs.filter((l) => {
    const ts = Date.parse(l.timestamp);
    return Number.isFinite(ts) && ts > prevMs && ts <= nowMs + 5000 && l.area !== 'Login';
  });
  for (const log of relevantLogs.slice(0, 15)) {
    const line = `${log.area}: ${log.action} (${log.actorName})`;
    if (!changes.some((c) => c.includes(log.action))) {
      changes.push(line);
      if (log.area) touchedAreas.add(log.area);
    }
  }

  if (changes.length === 0) {
    return {
      summary: 'Stand ohne neue Datenänderungen gespeichert',
      changes: ['Keine neuen Datenänderungen seit der letzten Revision (aktueller Stand bestätigt).'],
    };
  }

  const areaList = Array.from(touchedAreas).slice(0, 4).join(', ');
  const summary = areaList
    ? `${areaList} (${changes.length} ${changes.length === 1 ? 'Änderung' : 'Änderungen'})`
    : `${changes.length} Änderung(en) gespeichert`;

  return {
    summary: summary.slice(0, 280),
    changes: changes.slice(0, 100),
  };
}

export interface ProtokollRestorePlan {
  targetEntry: ActivityLogEntry;
  targetMs: number;
  method: 'revision_snapshot' | 'log_rollback';
  matchedRevision?: SaveRevisionEntry;
  revertedActions: string[];
  unreversibleNotes: string[];
  restoredSnapshot: SaveRevisionSnapshot;
}

function normalizeNameForMatch(name: string): string {
  return name.trim().toLowerCase();
}

function revertSingleActivityLogOnSnapshot(
  snap: SaveRevisionSnapshot,
  entry: ActivityLogEntry
): { reverted: boolean; description: string } {
  const action = String(entry.action || '').trim();
  const area = String(entry.area || '').trim();

  // 1. Kasse: Monatsbeitrag YYYY-MM (10 €) für <Name> auf Offen/Bezahlt gesetzt
  const kasseMatch = action.match(
    /^Monatsbeitrag\s+(\d{4}-\d{2})\s+\([^)]+\)\s+für\s+(.+?)\s+auf\s+(Offen|Bezahlt)\s+gesetzt$/i
  );
  if (kasseMatch) {
    const [, monthKey, playerLabel, statusWord] = kasseMatch;
    const prevValue = statusWord.toLowerCase() === 'offen';
    const targetLower = normalizeNameForMatch(playerLabel);
    let found = false;
    snap.contributions = (snap.contributions || []).map((rec) => {
      if (
        normalizeNameForMatch(rec.playerName) === targetLower ||
        normalizeNameForMatch(rec.playerId) === targetLower
      ) {
        found = true;
        return {
          ...rec,
          monthlyStatus: {
            ...(rec.monthlyStatus || {}),
            [monthKey]: prevValue,
          },
        };
      }
      return rec;
    });
    if (found) {
      return {
        reverted: true,
        description: `Kasse (${playerLabel}): ${monthKey} zurück auf ${prevValue ? 'Bezahlt' : 'Offen'}`,
      };
    }
  }

  // 2. Kasse: Einnahme / Ausgabe hinzugefügt: "<Title>" (<Amount> €)
  const txAddMatch = action.match(
    /^(Einnahme|Ausgabe)\s+hinzugefügt:\s*"([^"]+)"\s*\(([\d.,]+)\s*€\)/i
  );
  if (txAddMatch) {
    const [, kindWord, txTitle, amountStr] = txAddMatch;
    const txType = kindWord.toLowerCase() === 'einnahme' ? 'einnahme' : 'ausgabe';
    const parsedAmount = Number(amountStr.replace(/\./g, '').replace(',', '.'));
    const idx = (snap.transactions || []).findIndex(
      (tx) =>
        tx.type === txType &&
        tx.title.trim() === txTitle.trim() &&
        (!Number.isFinite(parsedAmount) || Math.abs(tx.amount - parsedAmount) < 0.02)
    );
    if (idx >= 0) {
      snap.transactions = [
        ...snap.transactions.slice(0, idx),
        ...snap.transactions.slice(idx + 1),
      ];
      return {
        reverted: true,
        description: `Kasse: ${kindWord} "${txTitle}" (${amountStr} €) entfernt`,
      };
    }
  }

  // 3. Info-Tafel: Mitteilung hinzugefügt -> remove by title if present
  const annAddMatch = action.match(
    /^(?:Neue Team-Mitteilung|Push-Mitteilung|Mitteilung).*?:\s*"([^"]+)"/i
  );
  if (area === 'Info-Tafel' && annAddMatch) {
    const [, annTitle] = annAddMatch;
    const idx = (snap.announcements || []).findIndex(
      (a) => a.title.trim() === annTitle.trim()
    );
    if (idx >= 0) {
      snap.announcements = [
        ...snap.announcements.slice(0, idx),
        ...snap.announcements.slice(idx + 1),
      ];
      return {
        reverted: true,
        description: `Info-Tafel: Mitteilung "${annTitle}" entfernt`,
      };
    }
  }

  // 4. Kalender: Termin angelegt -> remove matching event if added after target
  const evAddMatch = action.match(/^Neuer Termin angelegt:\s*"([^"]+)"\s*\(([^)]+)\)/i);
  if (area === 'Kalender' && evAddMatch) {
    const [, evTitle] = evAddMatch;
    const idx = (snap.events || []).findIndex((ev) => ev.title.trim() === evTitle.trim());
    if (idx >= 0) {
      snap.events = [...snap.events.slice(0, idx), ...snap.events.slice(idx + 1)];
      return {
        reverted: true,
        description: `Kalender: Termin "${evTitle}" entfernt`,
      };
    }
  }

  // 5. Wäsche: Anmeldung rückgängig machen
  const waescheMatch = action.match(
    /^(Trikotwäsche|Leibchenwäsche)\s*\(([^)]+)\):\s*Familie\s+(.+?)\s+(?:\(#\d+\)\s+)?angemeldet$/i
  );
  if (area === 'Wäsche' && waescheMatch) {
    const [, kind, dateStr, famName] = waescheMatch;
    const famNeedle = famName.trim().toLowerCase();
    if (kind === 'Trikotwäsche') {
      let changed = false;
      snap.trikotwaesche = (snap.trikotwaesche || []).map((item) => {
        if (item.matchDate === dateStr && item.responsibleFamily?.toLowerCase().includes(famNeedle)) {
          changed = true;
          return {
            ...item,
            responsibleFamily: '',
            responsiblePlayerId: '',
            isFamilyConfirmed: false,
            status: 'Offen',
          };
        }
        return item;
      });
      if (changed) {
        return {
          reverted: true,
          description: `Wäsche: Trikotwäsche (${dateStr}) Anmeldung zurückgesetzt`,
        };
      }
    } else {
      let changed = false;
      snap.leibchenItems = (snap.leibchenItems || []).map((item) => {
        if (item.thursdayDate === dateStr && item.responsibleFamily?.toLowerCase().includes(famNeedle)) {
          changed = true;
          return {
            ...item,
            responsibleFamily: '',
            responsiblePlayerId: '',
            isFamilyConfirmed: false,
            status: 'Offen',
          };
        }
        return item;
      });
      if (changed) {
        return {
          reverted: true,
          description: `Wäsche: Leibchenwäsche (${dateStr}) Anmeldung zurückgesetzt`,
        };
      }
    }
  }

  return {
    reverted: false,
    description: `${area}: ${action}`,
  };
}

export function analyzeProtokollRestore(
  currentSnapshot: SaveRevisionSnapshot,
  activityLog: ActivityLogEntry[],
  targetEntry: ActivityLogEntry,
  revisions: SaveRevisionEntry[]
): ProtokollRestorePlan {
  const targetMs = Date.parse(targetEntry.timestamp) || Date.now();

  // Check if there is a saved revision close to or directly capturing the target time
  const sortedRevs = [...(revisions || [])].sort((a, b) => (b.savedAtMs || 0) - (a.savedAtMs || 0));
  const logsAfterTarget = (activityLog || []).filter((l) => {
    const ts = Date.parse(l.timestamp);
    return Number.isFinite(ts) && ts > targetMs && l.id !== targetEntry.id;
  });

  // 1) Look for a revision saved at/shortly after targetMs (before any newer non-login log)
  const nextLogMs = logsAfterTarget.reduce((min, l) => {
    if (l.area === 'Login') return min;
    const ts = Date.parse(l.timestamp);
    return Number.isFinite(ts) && ts < min ? ts : min;
  }, Infinity);

  const exactWindowRev = sortedRevs.find(
    (r) =>
      r.saveType !== 'pre_restore' &&
      r.savedAtMs >= targetMs - 15000 &&
      r.savedAtMs < Math.min(nextLogMs, targetMs + 10 * 60 * 1000)
  );

  // Or a pre-seeded / manual revision within 90s of targetMs
  const closeRev =
    exactWindowRev ||
    sortedRevs.find(
      (r) => r.saveType !== 'pre_restore' && Math.abs(r.savedAtMs - targetMs) <= 90 * 1000
    );

  if (closeRev) {
    return {
      targetEntry,
      targetMs,
      method: 'revision_snapshot',
      matchedRevision: closeRev,
      revertedActions: [
        `Vollständiger Stand aus Revision "${closeRev.summary}" (${formatRevisionDateTime(
          closeRev.savedAtMs
        )})`,
      ],
      unreversibleNotes: [],
      restoredSnapshot: JSON.parse(JSON.stringify(closeRev.snapshot)) as SaveRevisionSnapshot,
    };
  }

  // 2) Deterministic rollback from nearest newer revision (or currentSnapshot) across logsAfterTarget
  const newerRevAfterTarget = [...sortedRevs]
    .reverse()
    .find((r) => r.savedAtMs > targetMs && r.saveType !== 'pre_restore');

  const baseSnap: SaveRevisionSnapshot = JSON.parse(
    JSON.stringify(newerRevAfterTarget ? newerRevAfterTarget.snapshot : currentSnapshot)
  ) as SaveRevisionSnapshot;
  const maxLogMs = newerRevAfterTarget ? newerRevAfterTarget.savedAtMs : Infinity;

  const logsToRevert = [...logsAfterTarget]
    .filter((l) => {
      const ts = Date.parse(l.timestamp);
      return Number.isFinite(ts) && ts > targetMs && ts <= maxLogMs && l.area !== 'Login';
    })
    .sort((a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0));

  const revertedActions: string[] = [];
  const unreversibleNotes: string[] = [];

  for (const logEntry of logsToRevert) {
    const res = revertSingleActivityLogOnSnapshot(baseSnap, logEntry);
    if (res.reverted) {
      revertedActions.push(res.description);
    } else {
      unreversibleNotes.push(res.description);
    }
  }

  // Also strip auto-reminders created strictly after targetMs
  if (Array.isArray(baseSnap.announcements)) {
    baseSnap.announcements = baseSnap.announcements.filter((a) => {
      if (a.id?.startsWith('auto-rem-') && a.createdAtMs && a.createdAtMs > targetMs) {
        return false;
      }
      return true;
    });
  }

  return {
    targetEntry,
    targetMs,
    method: 'log_rollback',
    revertedActions,
    unreversibleNotes,
    restoredSnapshot: baseSnap,
  };
}

