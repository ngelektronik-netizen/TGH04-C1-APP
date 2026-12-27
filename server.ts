import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import { createRequire } from 'module';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof import('web-push');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FUSSBALL_DE_TEAM_ID = '02TJD433IC000000VS5489BSVUALD4UK';
const FUSSBALL_DE_TEAM_URL = `https://www.fussball.de/mannschaft/tg-hilgen-04-tgd-hilgen-04-niederrhein/-/saison/2627/team-id/${FUSSBALL_DE_TEAM_ID}`;
const DEFAULT_TABLE_URL = `https://www.fussball.de/ajax.team.table/-/saison/2627/staffel/031M3RNLRO000004VS5489BTVSRD0UH9-G/team-id/${FUSSBALL_DE_TEAM_ID}`;
const DEFAULT_PREV_GAMES_URL = `https://www.fussball.de/ajax.team.prev.games/-/mode/PAGE/team-id/${FUSSBALL_DE_TEAM_ID}`;
const DEFAULT_NEXT_GAMES_URL = `https://www.fussball.de/ajax.team.next.games/-/mode/PAGE/team-id/${FUSSBALL_DE_TEAM_ID}`;

interface ParsedStanding {
  rank: number;
  name: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goals: string;
  diff: string;
  points: number;
  isUs: boolean;
}

interface ParsedMatch {
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  competition: string;
  homeTeam: string;
  awayTeam: string;
  isHome: boolean;
  opponent: string;
  isPast: boolean;
  isCancelledOrAborted: boolean;
  cancelKind?: 'abgesagt' | 'abbruch' | 'nichtantritt';
  scoreHome?: number;
  scoreAway?: number;
  scoreText?: string;
  gameUrl?: string;
}

const MAC_STANDARD_GLYPH_MAP: Record<number, string> = {
  16: '-',
  19: '0',
  20: '1',
  21: '2',
  22: '3',
  23: '4',
  24: '5',
  25: '6',
  26: '7',
  27: '8',
  28: '9',
};

async function fetchObfuscationCharMap(obfId: string): Promise<Record<number, string>> {
  try {
    const res = await fetch(
      `https://www.fussball.de/export.fontface/-/format/ttf/id/${encodeURIComponent(obfId)}/type/font`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
      }
    );
    if (!res.ok) return {};
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 16) return {};

    const numTables = buf.readUInt16BE(4);
    const tables: Record<string, { offset: number; length: number }> = {};
    for (let i = 0; i < numTables; i++) {
      const off = 12 + i * 16;
      if (off + 16 > buf.length) break;
      const tag = buf.toString('ascii', off, off + 4);
      tables[tag] = {
        offset: buf.readUInt32BE(off + 8),
        length: buf.readUInt32BE(off + 12),
      };
    }
    if (!tables.post || !tables.cmap) return {};

    const postOff = tables.post.offset;
    const postVer = buf.readUInt32BE(postOff);
    if (postVer !== 0x00020000) return {};

    const numGlyphs = buf.readUInt16BE(postOff + 32);
    const nameIndices: number[] = [];
    for (let i = 0; i < numGlyphs; i++) {
      nameIndices.push(buf.readUInt16BE(postOff + 34 + i * 2));
    }

    const cmapOff = tables.cmap.offset;
    const numSubtables = buf.readUInt16BE(cmapOff + 2);
    const charMap: Record<number, string> = {};

    for (let i = 0; i < numSubtables; i++) {
      const subOff = cmapOff + buf.readUInt32BE(cmapOff + 4 + i * 8 + 4);
      if (subOff + 14 > buf.length) continue;
      if (buf.readUInt16BE(subOff) !== 4) continue;

      const segCount = buf.readUInt16BE(subOff + 6) / 2;
      const endOff = subOff + 14;
      const startOff = endOff + segCount * 2 + 2;
      const deltaOff = startOff + segCount * 2;
      const rangeOff = deltaOff + segCount * 2;

      for (let s = 0; s < segCount; s++) {
        const end = buf.readUInt16BE(endOff + s * 2);
        const start = buf.readUInt16BE(startOff + s * 2);
        const delta = buf.readInt16BE(deltaOff + s * 2);
        const ro = buf.readUInt16BE(rangeOff + s * 2);
        if (start === 0xffff) break;
        for (let c = start; c <= end; c++) {
          let gid = 0;
          if (ro === 0) {
            gid = (c + delta) & 0xffff;
          } else {
            const addr = rangeOff + s * 2 + ro + (c - start) * 2;
            if (addr + 2 <= buf.length) {
              const g = buf.readUInt16BE(addr);
              gid = g !== 0 ? (g + delta) & 0xffff : 0;
            }
          }
          const stdIdx = nameIndices[gid];
          if (gid > 0 && stdIdx !== undefined && MAC_STANDARD_GLYPH_MAP[stdIdx] !== undefined) {
            charMap[c] = MAC_STANDARD_GLYPH_MAP[stdIdx];
          }
        }
      }
    }

    return charMap;
  } catch {
    return {};
  }
}

function decodeObfuscatedText(raw: string, charMap: Record<number, string>): string {
  if (!raw || !charMap) return '';
  let out = '';
  const entityRegex = /&#x([0-9a-f]+);|&#(\d+);/gi;
  let match: RegExpExecArray | null;
  while ((match = entityRegex.exec(raw)) !== null) {
    const code = match[1] ? parseInt(match[1], 16) : parseInt(match[2], 10);
    if (charMap[code] !== undefined) {
      out += charMap[code];
    }
  }
  return out;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#8203;|&ZeroWidthSpace;/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&uuml;/g, 'ü')
    .replace(/&Uuml;/g, 'Ü')
    .replace(/&ouml;/g, 'ö')
    .replace(/&Ouml;/g, 'Ö')
    .replace(/&auml;/g, 'ä')
    .replace(/&Auml;/g, 'Ä')
    .replace(/&szlig;/g, 'ß')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]*>/g, ' '));
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} beim Abruf von ${url}`);
  }
  return await res.text();
}

function parseStandingsTable(tableHtml: string): ParsedStanding[] {
  const tbodyMatch = tableHtml.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  if (!tbodyMatch) return [];

  const rows = tbodyMatch[1].match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
  const standings: ParsedStanding[] = [];

  for (const row of rows) {
    const trOpen = row.match(/<tr\b([^>]*)>/i)?.[1] || '';
    const isOwnClass = /\bown\b/i.test(trOpen);

    const cells = row.match(/<td\b[^>]*>[\s\S]*?<\/td>/gi) || [];
    if (cells.length < 10) continue;

    const rankText = stripTags(cells[1]).replace(/[^\d]/g, '');
    const rank = parseInt(rankText, 10);
    if (isNaN(rank)) continue;

    const clubNameMatch = cells[2].match(/<div class="club-name">([\s\S]*?)<\/div>/i);
    const rawName = clubNameMatch ? stripTags(clubNameMatch[1]) : stripTags(cells[2]);
    if (!rawName) continue;

    const isUs = isOwnClass || rawName.toLowerCase().includes('tg hilgen');
    const name = isUs && !rawName.includes('Unser Team') ? `${rawName} (Unser Team)` : rawName;

    const played = parseInt(stripTags(cells[3]), 10) || 0;
    const wins = parseInt(stripTags(cells[4]), 10) || 0;
    const draws = parseInt(stripTags(cells[5]), 10) || 0;
    const losses = parseInt(stripTags(cells[6]), 10) || 0;
    const goals = stripTags(cells[7]).replace(/\s*:\s*/g, ' : ');
    const diffNum = parseInt(stripTags(cells[8]), 10);
    const diff = !isNaN(diffNum) ? (diffNum > 0 ? `+${diffNum}` : String(diffNum)) : stripTags(cells[8]);
    const points = parseInt(stripTags(cells[9]), 10) || 0;

    standings.push({
      rank,
      name,
      played,
      wins,
      draws,
      losses,
      goals,
      diff,
      points,
      isUs,
    });
  }

  return standings;
}

async function parseMatchList(html: string, isPast: boolean): Promise<ParsedMatch[]> {
  const tbodyMatch = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  if (!tbodyMatch) return [];

  const obfMaps: Record<string, Record<number, string>> = {};
  const obfIds = Array.from(
    new Set([...html.matchAll(/data-obfuscation="([a-z0-9]+)"/gi)].map((m) => m[1]))
  );
  if (obfIds.length > 0) {
    await Promise.all(
      obfIds.map(async (id) => {
        obfMaps[id] = await fetchObfuscationCharMap(id);
      })
    );
  }

  const rows = tbodyMatch[1].match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
  const matches: ParsedMatch[] = [];

  let currentDate = '';
  let currentTime = '15:30';
  let currentCompetition = 'C-Junioren Kreisliga B';

  const extractObfuscatedScoreSpan = (
    cellHtml: string,
    cls: 'score-left' | 'score-right'
  ): { obfId: string; rawEntities: string } | null => {
    const m =
      cellHtml.match(
        new RegExp(
          `<span[^>]*data-obfuscation="([a-z0-9]+)"[^>]*class="[^"]*\\b${cls}\\b[^"]*"[^>]*>([\\s\\S]*?)(?:<span\\s+class="icon-|<\\/span>)`,
          'i'
        )
      ) ||
      cellHtml.match(
        new RegExp(
          `<span[^>]*class="[^"]*\\b${cls}\\b[^"]*"[^>]*data-obfuscation="([a-z0-9]+)"[^>]*>([\\s\\S]*?)(?:<span\\s+class="icon-|<\\/span>)`,
          'i'
        )
      );
    if (!m) return null;
    return { obfId: m[1], rawEntities: m[2] };
  };

  for (const row of rows) {
    if (row.includes('row-headline')) {
      const headline = stripTags(row);
      const dateMatch = headline.match(/(\d{2})\.(\d{2})\.(\d{4})/);
      const timeMatch = headline.match(/(\d{2}:\d{2})\s*Uhr/i);
      if (dateMatch) {
        currentDate = `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`;
      }
      if (timeMatch) {
        currentTime = timeMatch[1];
      }
      const parts = headline.split('|');
      if (parts.length > 1) {
        currentCompetition = parts[1].trim();
      }
      continue;
    }

    if (row.includes('row-competition')) {
      const compText = stripTags(row.match(/<td[^>]*class="column-team"[^>]*>([\s\S]*?)<\/td>/i)?.[1] || '');
      if (compText) currentCompetition = compText;
      const dateShortMatch = row.match(/(\d{2})\.(\d{2})\.(\d{2})\s*\|\s*(?:&nbsp;|\s)*(\d{2}:\d{2})/);
      if (dateShortMatch && !currentDate) {
        currentDate = `20${dateShortMatch[3]}-${dateShortMatch[2]}-${dateShortMatch[1]}`;
        currentTime = dateShortMatch[4];
      }
      continue;
    }

    if (row.includes('column-club')) {
      const clubMatches = [...row.matchAll(/<div class="club-name">([\s\S]*?)<\/div>/gi)];
      if (clubMatches.length >= 2 && currentDate) {
        const homeTeam = stripTags(clubMatches[0][1]);
        const awayTeam = stripTags(clubMatches[1][1]);
        const isHome = homeTeam.toLowerCase().includes('hilgen');
        const opponent = isHome ? awayTeam : homeTeam;
        const gameUrlMatch = row.match(/href="(https:\/\/www\.fussball\.de\/spiel\/[^"]+)"/i);
        const infoTextMatch = row.match(/<span class="info-text">([\s\S]*?)<\/span>/i);
        const scoreCellMatch = row.match(/<td[^>]*class="[^"]*column-score[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
        const scoreCellHtml = scoreCellMatch ? scoreCellMatch[1] : row;
        const rawScoreCellText = scoreCellMatch ? stripTags(scoreCellMatch[1]) : '';
        const infoTextRaw =
          (infoTextMatch ? stripTags(infoTextMatch[1]) : '') ||
          (/&#x[0-9a-f]+;/i.test(scoreCellHtml) ? '' : rawScoreCellText);
        const isAbgesetzt = /\babse\.?\b|\babg\.?\b|absetzung|abgesagt|abgesetzt|\bverl\.?\b|verlegt|ausfall/i.test(
          infoTextRaw
        );
        const isNichtantritt = /\bn\.?\s*antr\.?\b|nichtantritt/i.test(infoTextRaw);
        const isAborted = /\babbr\.?\b|abbruch|spielabbruch|abgebrochen/i.test(infoTextRaw);
        const isCancelledOrAborted = isAbgesetzt || isNichtantritt || isAborted;
        const cancelKind: ParsedMatch['cancelKind'] = isAbgesetzt
          ? 'abgesagt'
          : isNichtantritt
          ? 'nichtantritt'
          : isAborted
          ? 'abbruch'
          : undefined;

        let scoreHome: number | undefined;
        let scoreAway: number | undefined;
        let scoreText: string | undefined = infoTextRaw || undefined;

        if (!isCancelledOrAborted) {
          const leftSpan = extractObfuscatedScoreSpan(scoreCellHtml, 'score-left');
          const rightSpan = extractObfuscatedScoreSpan(scoreCellHtml, 'score-right');
          if (leftSpan && rightSpan) {
            const leftStr = decodeObfuscatedText(leftSpan.rawEntities, obfMaps[leftSpan.obfId] || {});
            const rightStr = decodeObfuscatedText(rightSpan.rawEntities, obfMaps[rightSpan.obfId] || {});
            if (/^\d+$/.test(leftStr) && /^\d+$/.test(rightStr)) {
              scoreHome = parseInt(leftStr, 10);
              scoreAway = parseInt(rightStr, 10);
              scoreText = `${scoreHome} : ${scoreAway}`;
            } else if (scoreText && !isPast) {
              scoreText = undefined;
            }
          }
        }

        const effectiveIsPast =
          isPast || (typeof scoreHome === 'number' && typeof scoreAway === 'number');

        matches.push({
          date: currentDate,
          time: currentTime,
          competition: currentCompetition,
          homeTeam,
          awayTeam,
          isHome,
          opponent,
          isPast: effectiveIsPast,
          isCancelledOrAborted,
          cancelKind,
          scoreHome,
          scoreAway,
          scoreText,
          gameUrl: gameUrlMatch ? gameUrlMatch[1] : undefined,
        });
      }
    }
  }

  return matches;
}

interface ServerPresenceMember {
  sessionId: string;
  name: string;
  role: string;
  lastSeenMs: number;
}

interface ServerPushAnnouncement {
  id: string;
  title: string;
  date: string;
  author: string;
  badge: string;
  content: string;
  isPushNotification?: boolean;
  targetType?: 'all' | 'group' | 'person';
  targetGroup?: 'alle' | 'spieler' | 'trainer' | 'eltern' | 'kasse';
  targetPersonName?: string;
  targetPersonId?: string;
  targetLabel?: string;
  targetTab?: string;
  targetInfoSection?: string;
  targetPollId?: string;
  targetEventId?: string;
  actionLabel?: string;
  createdAtMs: number;
  updatedAtMs?: number;
}

interface ServerVisitorNavEntry {
  page: string;
  atMs: number;
}

interface ServerVisitorActionEntry {
  id: string;
  area: string;
  summary: string;
  atMs: number;
  actorName?: string;
}

interface ServerVisitorLogEntry {
  id: string;
  deviceId: string;
  displayName: string;
  role: string;
  accountId?: string;
  accountType?: 'admin' | 'trainer' | 'kasse' | 'spieler' | 'eltern' | 'guest';
  linkedPlayerId?: string;
  deviceSummary: string;
  platform: string;
  browser: string;
  screenRes?: string;
  locationLabel?: string;
  timezone?: string;
  language?: string;
  date: string;
  firstVisitMs: number;
  lastVisitMs: number;
  visitCount: number;
  visitTimes?: number[];
  visitedPages?: ServerVisitorNavEntry[];
  recordedActions?: ServerVisitorActionEntry[];
}

interface ServerMemberAccount {
  id: string;
  username: string;
  displayName: string;
  accountType: 'spieler' | 'eltern' | 'trainer' | 'kasse';
  linkedPlayerId?: string;
  linkedPlayerName?: string;
  passwordHash: string;
  status: 'pending' | 'approved' | 'blocked';
  createdAtMs: number;
  approvedAtMs?: number;
  approvedBy?: string;
  passwordUpdatedAtMs?: number;
  lastLoginMs?: number;
  loginCount?: number;
  notes?: string;
}

interface ServerMemberCredentialSecret {
  accountId: string;
  username: string;
  plainPassword: string;
  updatedAtMs: number;
  changedByMember?: boolean;
}

const DATA_STORE_DIR = (() => {
  const localDir = path.join(process.cwd(), '.tgh04_data');
  try {
    fs.mkdirSync(localDir, { recursive: true });
    fs.accessSync(localDir, fs.constants.W_OK);
    return localDir;
  } catch {
    return os.tmpdir();
  }
})();

function resolveStoreFilePath(filename: string): string {
  const target = path.join(DATA_STORE_DIR, filename);
  if (DATA_STORE_DIR !== os.tmpdir() && !fs.existsSync(target)) {
    const legacy = path.join(os.tmpdir(), filename);
    try {
      if (fs.existsSync(legacy)) {
        fs.copyFileSync(legacy, target);
      }
    } catch {}
  }
  return target;
}

const PRESENCE_TTL_MS = 2 * 60 * 1000; // 2 minutes
const ACCOUNTS_STORE_FILE = resolveStoreFilePath('tgh04_c1_member_accounts_v1.json');
const TEAM_STATE_STORE_FILE = resolveStoreFilePath('tgh04_c1_team_state_v1.json');
const VISITORS_STORE_FILE = resolveStoreFilePath('tgh04_c1_visitors_v1.json');
const KASSE_ALERTS_STORE_FILE = resolveStoreFilePath('tgh04_c1_kasse_alerts_v1.json');
const RSVP_ALERTS_STORE_FILE = resolveStoreFilePath('tgh04_c1_rsvp_alerts_v1.json');
const NOTIFICATIONS_STORE_FILE = resolveStoreFilePath('tgh04_c1_notifications_v1.json');
const REVISIONS_STORE_FILE = resolveStoreFilePath('tgh04_c1_revisions_v1.json');
const VAPID_STORE_FILE = resolveStoreFilePath('tgh04_c1_vapid_v1.json');
const PUSH_SUBS_STORE_FILE = resolveStoreFilePath('tgh04_c1_push_subs_v1.json');
const activePresenceSessions = new Map<string, ServerPresenceMember>();
const livePushAnnouncements: ServerPushAnnouncement[] = [];
const deletedNotificationIds = new Set<string>();
const visitorLogsMap = new Map<string, ServerVisitorLogEntry>();
const sessionToDeviceMap = new Map<string, string>();
const memberAccountsMap = new Map<string, ServerMemberAccount>();
const deletedMemberAccountIds = new Set<string>();
const memberPlainPasswordsMap = new Map<string, ServerMemberCredentialSecret>();

interface ServerPushSubscriptionRecord {
  id: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  role: string;
  username: string;
  accountId?: string;
  accountType?: string;
  linkedPlayerId?: string;
  deviceId?: string;
  platform?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

const pushSubscriptionsMap = new Map<string, ServerPushSubscriptionRecord>();
const dispatchedWebPushKeys = new Set<string>();

function loadOrCreateVapidKeys(): { publicKey: string; privateKey: string; subject: string } {
  const subject = String(process.env.VAPID_SUBJECT || 'mailto:admin@tghilgen04.de').trim() || 'mailto:admin@tghilgen04.de';
  const envPub = String(process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  if (envPub && envPriv) {
    return { publicKey: envPub, privateKey: envPriv, subject };
  }
  try {
    if (fs.existsSync(VAPID_STORE_FILE)) {
      const raw = fs.readFileSync(VAPID_STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as { publicKey?: string; privateKey?: string };
      if (parsed?.publicKey && parsed?.privateKey) {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey, subject };
      }
    }
  } catch {
    // Regenerate below if corrupt
  }
  const generated = webpush.generateVAPIDKeys();
  try {
    fs.writeFileSync(
      VAPID_STORE_FILE,
      JSON.stringify({ publicKey: generated.publicKey, privateKey: generated.privateKey }),
      'utf8'
    );
  } catch {
    // Ignore disk write error
  }
  return { publicKey: generated.publicKey, privateKey: generated.privateKey, subject };
}

const VAPID_KEYS = loadOrCreateVapidKeys();
try {
  webpush.setVapidDetails(VAPID_KEYS.subject, VAPID_KEYS.publicKey, VAPID_KEYS.privateKey);
} catch (err) {
  console.warn('Failed to initialize VAPID details:', err);
}

function loadPersistedPushSubsFromDisk() {
  try {
    if (!fs.existsSync(PUSH_SUBS_STORE_FILE)) return;
    const raw = fs.readFileSync(PUSH_SUBS_STORE_FILE, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw) as { subscriptions?: ServerPushSubscriptionRecord[] };
    if (Array.isArray(parsed.subscriptions)) {
      for (const s of parsed.subscriptions) {
        if (s && s.endpoint && s.keys?.p256dh && s.keys?.auth) {
          pushSubscriptionsMap.set(s.endpoint, s);
        }
      }
    }
  } catch {
    // Ignore corrupt push subs cache
  }
}

function savePersistedPushSubsToDisk() {
  try {
    const list = Array.from(pushSubscriptionsMap.values()).slice(-500);
    fs.writeFileSync(PUSH_SUBS_STORE_FILE, JSON.stringify({ subscriptions: list }), 'utf8');
  } catch {
    // Ignore filesystem errors
  }
}

loadPersistedPushSubsFromDisk();

function isValidPushEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function hashEndpointId(endpoint: string): string {
  return crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 24);
}

function doesPushSubMatchAnnouncement(
  sub: ServerPushSubscriptionRecord,
  ann: ServerPushAnnouncement
): boolean {
  const targetType = ann.targetType || 'all';
  if (targetType === 'all') return true;
  if (targetType === 'group') {
    const grp = ann.targetGroup || 'alle';
    if (grp === 'alle') return true;
    const isAdminSub = sub.role === 'admin' || sub.role === 'admin2' || sub.accountType === 'admin';
    if (grp === 'trainer') {
      return isAdminSub || sub.role === 'trainer' || sub.accountType === 'trainer';
    }
    if (grp === 'kasse') {
      return isAdminSub || sub.role === 'kasse' || sub.role === 'kassenwart' || sub.accountType === 'kasse';
    }
    if (grp === 'eltern') {
      return isAdminSub || sub.accountType === 'eltern' || sub.role === 'mitglied';
    }
    if (grp === 'spieler') {
      return (
        isAdminSub ||
        sub.accountType === 'spieler' ||
        sub.role === 'mitglied' ||
        sub.role === 'trainer'
      );
    }
    return true;
  }
  if (targetType === 'person') {
    if (ann.targetPersonId) {
      const linkedTokens = (sub.linkedPlayerId || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (linkedTokens.includes(ann.targetPersonId) || sub.accountId === ann.targetPersonId) {
        return true;
      }
    }
    if (ann.targetPersonName) {
      const targetLower = ann.targetPersonName.toLowerCase().trim();
      const firstToken = targetLower.split(/\s+/)[0] || '';
      const subUserLower = (sub.username || '').toLowerCase().trim();
      if (
        subUserLower &&
        (subUserLower === targetLower ||
          subUserLower.includes(targetLower) ||
          (firstToken.length >= 2 && subUserLower.includes(firstToken)))
      ) {
        return true;
      }
    }
    return !ann.targetPersonId && !ann.targetPersonName;
  }
  return true;
}

async function dispatchWebPushForAnnouncement(
  ann: ServerPushAnnouncement
): Promise<{ sent: number; failed: number }> {
  if (!ann || !ann.id || ann.isPushNotification === false) {
    return { sent: 0, failed: 0 };
  }
  const dispatchKey = `${ann.id}@${ann.updatedAtMs || 0}`;
  if (dispatchedWebPushKeys.has(dispatchKey)) {
    return { sent: 0, failed: 0 };
  }
  dispatchedWebPushKeys.add(dispatchKey);
  if (dispatchedWebPushKeys.size > 400) {
    const first = dispatchedWebPushKeys.values().next().value;
    if (first) dispatchedWebPushKeys.delete(first);
  }

  const subs = Array.from(pushSubscriptionsMap.values()).filter((sub) =>
    doesPushSubMatchAnnouncement(sub, ann)
  );
  if (subs.length === 0) return { sent: 0, failed: 0 };

  const prefix = ann.targetLabel && ann.targetType !== 'all' ? `[${ann.targetLabel}] ` : '';
  const bodyText = `${prefix}${ann.content || ''}`.trim().slice(0, 240);
  const payload = JSON.stringify({
    title: `TG Hilgen 04 C1 · ${ann.title || 'Neue Mitteilung'}`.slice(0, 120),
    body: bodyText || 'Es gibt eine neue Mitteilung im Team-Portal.',
    icon: '/tgh-app-icon-192.png',
    badge: '/tgh-app-icon-192.png',
    tag: dispatchKey,
    renotify: true,
    requireInteraction:
      ann.badge === 'Wichtig' ||
      ann.badge === 'Spieltag' ||
      Boolean(ann.targetPollId) ||
      ann.targetInfoSection === 'umfrage',
    vibrate: [200, 100, 200],
    timestamp: ann.updatedAtMs || ann.createdAtMs || Date.now(),
    url: '/',
    announcementId: ann.id,
    targetTab: ann.targetTab || 'uebersicht',
    targetInfoSection: ann.targetInfoSection || '',
    targetPollId: ann.targetPollId || '',
  });

  let sent = 0;
  let failed = 0;
  let mutatedSubs = false;

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          payload,
          {
            TTL: 86400,
            urgency: 'high',
          }
        );
        sent++;
      } catch (err: unknown) {
        failed++;
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (
          statusCode === 400 ||
          statusCode === 401 ||
          statusCode === 403 ||
          statusCode === 404 ||
          statusCode === 410
        ) {
          pushSubscriptionsMap.delete(sub.endpoint);
          mutatedSubs = true;
        }
      }
    })
  );

  if (mutatedSubs) {
    savePersistedPushSubsToDisk();
  }
  return { sent, failed };
}

async function dispatchWebPushForAdminLoginRequest(account: ServerMemberAccount): Promise<void> {
  const adminSubs = Array.from(pushSubscriptionsMap.values()).filter(
    (sub) => sub.role === 'admin' || sub.role === 'admin2'
  );
  if (adminSubs.length === 0) return;

  const typeLabel =
    account.accountType === 'eltern'
      ? 'Eltern'
      : account.accountType === 'trainer'
      ? 'Trainer'
      : account.accountType === 'kasse'
      ? 'Kasse'
      : 'Spieler';
  const payload = JSON.stringify({
    title: 'TG Hilgen 04 C1 · Neue Login-Anfrage',
    body: `${account.displayName} (${typeLabel}, @${account.username}) wartet auf Freigabe.`,
    icon: '/tgh-app-icon-192.png',
    badge: '/tgh-app-icon-192.png',
    tag: `login-req-${account.id}`,
    renotify: true,
    requireInteraction: true,
    vibrate: [200, 100, 200],
    timestamp: account.createdAtMs || Date.now(),
    url: '/',
    targetTab: 'uebersicht',
  });

  let mutated = false;
  await Promise.all(
    adminSubs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          payload,
          { TTL: 86400, urgency: 'high' }
        );
      } catch (err: unknown) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (
          statusCode === 400 ||
          statusCode === 401 ||
          statusCode === 403 ||
          statusCode === 404 ||
          statusCode === 410
        ) {
          pushSubscriptionsMap.delete(sub.endpoint);
          mutated = true;
        }
      }
    })
  );
  if (mutated) {
    savePersistedPushSubsToDisk();
  }
}

function loadPersistedVisitorsFromDisk() {
  try {
    if (!fs.existsSync(VISITORS_STORE_FILE)) return;
    const raw = fs.readFileSync(VISITORS_STORE_FILE, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw) as { visitors?: ServerVisitorLogEntry[] };
    const cutoffMs = Date.now() - 14 * 24 * 60 * 60 * 1000;
    if (Array.isArray(parsed.visitors)) {
      for (const v of parsed.visitors) {
        if (
          v &&
          v.id &&
          v.date &&
          v.lastVisitMs >= cutoffMs &&
          v.role !== 'admin' &&
          v.role !== 'admin2' &&
          v.accountType !== 'admin'
        ) {
          visitorLogsMap.set(v.id, v);
        }
      }
    }
  } catch {
    // Ignore corrupt visitors cache
  }
}

let lastVisitorsSaveMs = 0;
function savePersistedVisitorsToDisk(force = false) {
  const now = Date.now();
  if (!force && now - lastVisitorsSaveMs < 3000) return;
  lastVisitorsSaveMs = now;
  try {
    const list = Array.from(visitorLogsMap.values())
      .sort((a, b) => b.lastVisitMs - a.lastVisitMs)
      .slice(0, 400);
    fs.writeFileSync(VISITORS_STORE_FILE, JSON.stringify({ visitors: list }), 'utf8');
  } catch {
    // Ignore filesystem errors
  }
}

loadPersistedVisitorsFromDisk();

interface ServerKasseAlert {
  id: string;
  actionType: 'payment_toggle' | 'tx_add' | 'tx_edit' | 'tx_delete' | 'row_delete' | 'sync_update';
  title: string;
  details: string;
  actorName: string;
  actorRole: 'kasse' | 'kassenwart' | 'admin' | 'admin2' | 'system';
  originSessionId?: string;
  status: 'pending' | 'processed';
  createdAtMs: number;
}

const adminKasseAlerts: ServerKasseAlert[] = [];
const ackedKasseAlertIds = new Set<string>();

function loadPersistedKasseAlertsFromDisk() {
  try {
    if (!fs.existsSync(KASSE_ALERTS_STORE_FILE)) return;
    const raw = fs.readFileSync(KASSE_ALERTS_STORE_FILE, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      alerts?: ServerKasseAlert[];
      ackedIds?: string[];
    };
    if (Array.isArray(parsed.ackedIds)) {
      for (const id of parsed.ackedIds) {
        if (typeof id === 'string' && id) ackedKasseAlertIds.add(id);
      }
    }
    if (Array.isArray(parsed.alerts)) {
      for (const a of parsed.alerts) {
        if (a && a.id && !ackedKasseAlertIds.has(a.id)) {
          adminKasseAlerts.push(a);
        }
      }
    }
  } catch {
    // Ignore corrupt kasse alerts cache
  }
}

function savePersistedKasseAlertsToDisk() {
  try {
    fs.writeFileSync(
      KASSE_ALERTS_STORE_FILE,
      JSON.stringify({
        alerts: adminKasseAlerts.slice(0, 40),
        ackedIds: Array.from(ackedKasseAlertIds).slice(-200),
      }),
      'utf8'
    );
  } catch {
    // Ignore filesystem errors
  }
}

loadPersistedKasseAlertsFromDisk();

interface ServerRsvpAlert {
  id: string;
  eventId: string;
  eventTitle: string;
  eventType: 'spiel' | 'training' | 'turnier' | 'sonstiges';
  eventDate: string;
  eventTime: string;
  playerId: string;
  playerName: string;
  reason?: string;
  note?: string;
  actorName: string;
  actorRole: string;
  originSessionId?: string;
  status: 'pending' | 'processed';
  createdAtMs: number;
}

const adminRsvpAlerts: ServerRsvpAlert[] = [];
const ackedRsvpAlertIds = new Set<string>();

function loadPersistedRsvpAlertsFromDisk() {
  try {
    if (!fs.existsSync(RSVP_ALERTS_STORE_FILE)) return;
    const raw = fs.readFileSync(RSVP_ALERTS_STORE_FILE, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      alerts?: ServerRsvpAlert[];
      ackedIds?: string[];
    };
    if (Array.isArray(parsed.ackedIds)) {
      for (const id of parsed.ackedIds) {
        if (typeof id === 'string' && id) ackedRsvpAlertIds.add(id);
      }
    }
    if (Array.isArray(parsed.alerts)) {
      for (const a of parsed.alerts) {
        if (a && a.id && !ackedRsvpAlertIds.has(a.id)) {
          adminRsvpAlerts.push(a);
        }
      }
    }
  } catch {
    // Ignore corrupt rsvp alerts cache
  }
}

function savePersistedRsvpAlertsToDisk() {
  try {
    fs.writeFileSync(
      RSVP_ALERTS_STORE_FILE,
      JSON.stringify({
        alerts: adminRsvpAlerts.slice(0, 40),
        ackedIds: Array.from(ackedRsvpAlertIds).slice(-200),
      }),
      'utf8'
    );
  } catch {
    // Ignore filesystem errors
  }
}

loadPersistedRsvpAlertsFromDisk();

interface ServerSharedTeamState {
  version: number;
  publishId: string;
  updatedAtMs: number;
  updatedByName: string;
  sections: Record<string, unknown>;
  sectionUpdatedAtMs?: Record<string, number>;
}

const ALLOWED_TEAM_STATE_SECTIONS = new Set([
  'events',
  'players',
  'nominations',
  'trikotwaesche',
  'leibchenItems',
  'announcements',
  'officials',
  'polls',
  'standings',
  'standingsSyncedAt',
  'chatMessages',
  'verkaufItems',
  'verkaufMessages',
  'verkaufMeta',
  'carpoolRides',
  'carpoolRequests',
  'contributions',
  'transactions',
  'taktikConfig',
  'galleryItems',
  'clubProfile',
  'activityLog',
]);

let sharedTeamState: ServerSharedTeamState = {
  version: 0,
  publishId: '',
  updatedAtMs: 0,
  updatedByName: '',
  sections: {},
};

let reminderFallbackEvents: ServerTeamEventLite[] = [];

interface ServerKassenContributionLite {
  playerId: string;
  playerName: string;
  monthlyStatus: Record<string, boolean>;
}

const SERVER_KASSEN_MONTHS: { key: string; label: string }[] = [
  { key: '2026-09', label: 'Sep 26' },
  { key: '2026-10', label: 'Okt 26' },
  { key: '2026-11', label: 'Nov 26' },
  { key: '2026-12', label: 'Dez 26' },
  { key: '2027-01', label: 'Jan 27' },
  { key: '2027-02', label: 'Feb 27' },
  { key: '2027-03', label: 'Mär 27' },
  { key: '2027-04', label: 'Apr 27' },
  { key: '2027-05', label: 'Mai 27' },
  { key: '2027-06', label: 'Jun 27' },
  { key: '2027-07', label: 'Jul 27' },
  { key: '2027-08', label: 'Aug 27' },
  { key: '2027-09', label: 'Sep 27' },
];

let reminderFallbackContributions: ServerKassenContributionLite[] = [];
let reminderFallbackOfflineIds: string[] = [];
let reminderFallbackMonthlyFee = 10;
const sentKasseAutoReminderKeys = new Set<string>();

function loadPersistedTeamStateFromDisk() {
  try {
    if (!fs.existsSync(TEAM_STATE_STORE_FILE)) return;
    const raw = fs.readFileSync(TEAM_STATE_STORE_FILE, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<ServerSharedTeamState>;
    if (parsed && typeof parsed.version === 'number' && parsed.sections && typeof parsed.sections === 'object') {
      const cleanedSections = { ...parsed.sections } as Record<string, unknown>;
      if (Array.isArray(cleanedSections.events)) {
        const rawEvents = cleanedSections.events as Array<Record<string, unknown>>;
        const hasAnyRealAttendees = rawEvents.some((ev) => ev && Array.isArray(ev.attendees));
        if (!hasAnyRealAttendees && rawEvents.length > 0) {
          // Repair state if a previous reminder sync stripped attendees/fields
          reminderFallbackEvents = rawEvents as ServerTeamEventLite[];
          delete cleanedSections.events;
        } else {
          cleanedSections.events = rawEvents.map((ev) => ({
            ...ev,
            attendees: Array.isArray(ev?.attendees) ? ev.attendees : [],
          }));
        }
      }
      sharedTeamState = {
        version: parsed.version,
        publishId: String(parsed.publishId || ''),
        updatedAtMs: Number(parsed.updatedAtMs || 0),
        updatedByName: String(parsed.updatedByName || ''),
        sections: cleanedSections,
        sectionUpdatedAtMs:
          parsed.sectionUpdatedAtMs && typeof parsed.sectionUpdatedAtMs === 'object'
            ? parsed.sectionUpdatedAtMs
            : {},
      };
    }
  } catch {
    // Ignore corrupt team state cache
  }
}

function savePersistedTeamStateToDisk() {
  try {
    fs.writeFileSync(TEAM_STATE_STORE_FILE, JSON.stringify(sharedTeamState), 'utf8');
  } catch {
    // Ignore filesystem errors
  }
}

loadPersistedTeamStateFromDisk();

interface ServerSaveRevisionEntry {
  id: string;
  savedAtMs: number;
  savedByName: string;
  savedByRole: string;
  saveType: 'manual_save' | 'cloud_publish' | 'pre_restore' | 'auto_checkpoint';
  summary: string;
  changes: string[];
  statsPreview?: {
    playersCount: number;
    eventsCount: number;
    transactionsCount: number;
    sponsorsCount: number;
  };
  snapshot: Record<string, unknown>;
}

const serverRevisions: ServerSaveRevisionEntry[] = [];

function loadPersistedRevisionsFromDisk() {
  try {
    if (!fs.existsSync(REVISIONS_STORE_FILE)) return;
    const raw = fs.readFileSync(REVISIONS_STORE_FILE, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw) as { revisions?: ServerSaveRevisionEntry[] };
    if (Array.isArray(parsed.revisions)) {
      for (const r of parsed.revisions) {
        if (r && r.id && typeof r.savedAtMs === 'number' && r.snapshot && typeof r.snapshot === 'object') {
          serverRevisions.push(r);
        }
      }
      serverRevisions.sort((a, b) => (b.savedAtMs || 0) - (a.savedAtMs || 0));
      if (serverRevisions.length > 35) serverRevisions.length = 35;
    }
  } catch {
    // Ignore corrupt revisions cache
  }
}

function savePersistedRevisionsToDisk() {
  try {
    fs.writeFileSync(
      REVISIONS_STORE_FILE,
      JSON.stringify({ revisions: serverRevisions.slice(0, 35) }),
      'utf8'
    );
  } catch {
    // Ignore filesystem errors
  }
}

loadPersistedRevisionsFromDisk();

function loadPersistedNotificationsFromDisk() {
  try {
    if (!fs.existsSync(NOTIFICATIONS_STORE_FILE)) return;
    const raw = fs.readFileSync(NOTIFICATIONS_STORE_FILE, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      notifications?: ServerPushAnnouncement[];
      deletedIds?: string[];
      reminderFallbackEvents?: ServerTeamEventLite[];
      reminderFallbackContributions?: ServerKassenContributionLite[];
      reminderFallbackOfflineIds?: string[];
      reminderFallbackMonthlyFee?: number;
      sentKasseAutoReminderKeys?: string[];
    };
    if (Array.isArray(parsed.deletedIds)) {
      for (const delId of parsed.deletedIds) {
        if (typeof delId === 'string' && delId) deletedNotificationIds.add(delId);
      }
    }
    if (Array.isArray(parsed.notifications)) {
      for (const n of parsed.notifications) {
        if (n && n.id && n.title && n.content && !deletedNotificationIds.has(n.id)) {
          livePushAnnouncements.push(n);
        }
      }
    }
    if (Array.isArray(parsed.reminderFallbackEvents) && reminderFallbackEvents.length === 0) {
      reminderFallbackEvents = parsed.reminderFallbackEvents;
    }
    if (
      Array.isArray(parsed.reminderFallbackContributions) &&
      reminderFallbackContributions.length === 0
    ) {
      reminderFallbackContributions = parsed.reminderFallbackContributions;
    }
    if (
      Array.isArray(parsed.reminderFallbackOfflineIds) &&
      reminderFallbackOfflineIds.length === 0
    ) {
      reminderFallbackOfflineIds = parsed.reminderFallbackOfflineIds.filter(
        (id): id is string => typeof id === 'string' && id.length > 0
      );
    }
    if (
      typeof parsed.reminderFallbackMonthlyFee === 'number' &&
      Number.isFinite(parsed.reminderFallbackMonthlyFee) &&
      parsed.reminderFallbackMonthlyFee > 0 &&
      parsed.reminderFallbackMonthlyFee <= 500
    ) {
      reminderFallbackMonthlyFee = Math.round(parsed.reminderFallbackMonthlyFee * 100) / 100;
    }
    if (Array.isArray(parsed.sentKasseAutoReminderKeys)) {
      for (const k of parsed.sentKasseAutoReminderKeys) {
        if (typeof k === 'string' && k) sentKasseAutoReminderKeys.add(k);
      }
    }
  } catch {
    // Ignore corrupt notifications cache
  }
}

function savePersistedNotificationsToDisk() {
  try {
    fs.writeFileSync(
      NOTIFICATIONS_STORE_FILE,
      JSON.stringify({
        notifications: livePushAnnouncements.slice(0, 60),
        deletedIds: Array.from(deletedNotificationIds).slice(-300),
        reminderFallbackEvents: reminderFallbackEvents.slice(0, 300),
        reminderFallbackContributions: reminderFallbackContributions.slice(0, 120),
        reminderFallbackOfflineIds: reminderFallbackOfflineIds.slice(0, 120),
        reminderFallbackMonthlyFee,
        sentKasseAutoReminderKeys: Array.from(sentKasseAutoReminderKeys).slice(-1000),
      }),
      'utf8'
    );
  } catch {
    // Ignore filesystem errors
  }
}

loadPersistedNotificationsFromDisk();

function loadPersistedAccountsFromDisk() {
  try {
    if (!fs.existsSync(ACCOUNTS_STORE_FILE)) return;
    const raw = fs.readFileSync(ACCOUNTS_STORE_FILE, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      accounts?: ServerMemberAccount[];
      deletedIds?: string[];
      secrets?: ServerMemberCredentialSecret[];
    };
    if (Array.isArray(parsed.accounts)) {
      for (const acc of parsed.accounts) {
        if (acc && acc.id && acc.username && acc.passwordHash) {
          memberAccountsMap.set(acc.id, acc);
        }
      }
    }
    if (Array.isArray(parsed.deletedIds)) {
      for (const delId of parsed.deletedIds) {
        if (typeof delId === 'string' && delId) deletedMemberAccountIds.add(delId);
      }
    }
    if (Array.isArray(parsed.secrets)) {
      for (const sec of parsed.secrets) {
        if (sec && sec.accountId && sec.plainPassword) {
          memberPlainPasswordsMap.set(sec.accountId, sec);
        }
      }
    }
  } catch {
    // Ignore corrupt cache file
  }
}

function savePersistedAccountsToDisk() {
  try {
    const payload = {
      accounts: Array.from(memberAccountsMap.values()),
      deletedIds: Array.from(deletedMemberAccountIds).slice(-300),
      secrets: Array.from(memberPlainPasswordsMap.values()),
    };
    fs.writeFileSync(ACCOUNTS_STORE_FILE, JSON.stringify(payload), 'utf8');
  } catch {
    // Ignore filesystem errors
  }
}

loadPersistedAccountsFromDisk();

interface ServerFirebaseConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

let cachedServerFirebaseConfig: ServerFirebaseConfig | null | undefined;

function loadFirebaseAppletConfigForRelay(): ServerFirebaseConfig | null {
  if (cachedServerFirebaseConfig !== undefined) {
    return cachedServerFirebaseConfig;
  }
  try {
    const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) {
      cachedServerFirebaseConfig = null;
      return null;
    }
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<ServerFirebaseConfig>;
    if (raw.projectId && raw.firestoreDatabaseId && raw.apiKey) {
      cachedServerFirebaseConfig = {
        projectId: String(raw.projectId).trim(),
        firestoreDatabaseId: String(raw.firestoreDatabaseId).trim(),
        apiKey: String(raw.apiKey).trim(),
      };
      return cachedServerFirebaseConfig;
    }
  } catch {
    // Ignore missing/invalid config
  }
  cachedServerFirebaseConfig = null;
  return null;
}

async function pingLoginSignalViaRestOnServer(
  signalId: 'pending_ping' | 'sync_ping' = 'pending_ping'
): Promise<boolean> {
  const cfg = loadFirebaseAppletConfigForRelay();
  if (!cfg) return false;

  const nowMs = Date.now();
  const nonce = `${nowMs}-${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/login_signals/${signalId}`;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:commit?key=${encodeURIComponent(
    cfg.apiKey
  )}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docPath,
              fields: {
                id: { stringValue: signalId },
                nonce: { stringValue: nonce },
                pingAtMs: { integerValue: String(nowMs) },
              },
            },
            updateMask: {
              fieldPaths: ['nonce', 'pingAtMs'],
            },
            updateTransforms: [
              {
                fieldPath: 'updatedAt',
                setToServerValue: 'REQUEST_TIME',
              },
            ],
            currentDocument: { exists: true },
          },
        ],
      }),
    });
    if (res.ok) return true;
    // Fallback if signal document does not exist yet
    const createRes = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docPath,
              fields: {
                id: { stringValue: signalId },
                nonce: { stringValue: nonce },
                pingAtMs: { integerValue: String(nowMs) },
              },
            },
            updateTransforms: [
              {
                fieldPath: 'updatedAt',
                setToServerValue: 'REQUEST_TIME',
              },
            ],
            currentDocument: { exists: false },
          },
        ],
      }),
    });
    return createRes.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function relayMemberRequestToFirestoreFromServer(reqDoc: {
  id: string;
  requestType: 'register' | 'password_change';
  targetAccountId?: string;
  username: string;
  displayName: string;
  accountType: 'spieler' | 'eltern' | 'trainer' | 'kasse';
  linkedPlayerId?: string;
  linkedPlayerName?: string;
  passwordHash: string;
  plainPassword: string;
  createdAtMs: number;
}): Promise<boolean> {
  const cfg = loadFirebaseAppletConfigForRelay();
  if (!cfg) return false;

  const cleanId = reqDoc.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  const username = reqDoc.username.trim().slice(0, 50);
  const displayName = reqDoc.displayName.trim().slice(0, 80);
  const passwordHash = reqDoc.passwordHash.trim().slice(0, 140);
  const plainPassword = reqDoc.plainPassword.trim().slice(0, 80);
  if (
    cleanId.length < 3 ||
    username.length < 3 ||
    !displayName ||
    passwordHash.length < 16 ||
    plainPassword.length < 4
  ) {
    return false;
  }

  const fields: Record<string, unknown> = {
    id: { stringValue: cleanId },
    requestType: { stringValue: reqDoc.requestType },
    username: { stringValue: username },
    displayName: { stringValue: displayName },
    accountType: { stringValue: reqDoc.accountType },
    passwordHash: { stringValue: passwordHash },
    plainPassword: { stringValue: plainPassword },
    status: { stringValue: 'pending' },
    createdAtMs: { integerValue: String(Math.round(Number(reqDoc.createdAtMs || Date.now()))) },
  };
  if (reqDoc.targetAccountId && reqDoc.targetAccountId.trim()) {
    fields.targetAccountId = { stringValue: reqDoc.targetAccountId.trim().slice(0, 80) };
  }
  if (reqDoc.linkedPlayerId && reqDoc.linkedPlayerId.trim()) {
    fields.linkedPlayerId = { stringValue: reqDoc.linkedPlayerId.trim().slice(0, 80) };
  }
  if (reqDoc.linkedPlayerName && reqDoc.linkedPlayerName.trim()) {
    fields.linkedPlayerName = { stringValue: reqDoc.linkedPlayerName.trim().slice(0, 80) };
  }

  const docPath = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/member_requests/${cleanId}`;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:commit?key=${encodeURIComponent(
    cfg.apiKey
  )}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docPath,
              fields,
            },
            updateTransforms: [
              {
                fieldPath: 'createdAt',
                setToServerValue: 'REQUEST_TIME',
              },
            ],
            currentDocument: { exists: false },
          },
        ],
      }),
    });
    if (res.ok || res.status === 409) {
      void pingLoginSignalViaRestOnServer('pending_ping');
      return true;
    }
    const errText = await res.text().catch(() => '');
    console.warn('Server Firestore member_request relay failed:', res.status, errText);
    return false;
  } catch (err) {
    console.warn('Server Firestore member_request relay error:', err);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function mergeServerVisitTimes(a?: number[], b?: number[]): number[] | undefined {
  const combined = [...(a || []), ...(b || [])].filter((t) => Number.isFinite(t) && t > 0);
  if (combined.length === 0) return undefined;
  return Array.from(new Set(combined)).sort((x, y) => x - y).slice(-30);
}

function mergeServerVisitedPages(
  a?: ServerVisitorNavEntry[],
  b?: ServerVisitorNavEntry[]
): ServerVisitorNavEntry[] | undefined {
  const combined = [...(a || []), ...(b || [])].filter((p) => p && p.page && Number.isFinite(p.atMs));
  if (combined.length === 0) return undefined;
  combined.sort((x, y) => x.atMs - y.atMs);
  const out: ServerVisitorNavEntry[] = [];
  for (const item of combined) {
    const prev = out[out.length - 1];
    if (prev && prev.page === item.page && Math.abs(item.atMs - prev.atMs) < 10000) {
      continue;
    }
    out.push(item);
  }
  return out.slice(-40);
}

function mergeServerRecordedActions(
  a?: ServerVisitorActionEntry[],
  b?: ServerVisitorActionEntry[]
): ServerVisitorActionEntry[] | undefined {
  const combined = [...(a || []), ...(b || [])].filter((x) => x && x.id && x.area);
  if (combined.length === 0) return undefined;
  const byId = new Map<string, ServerVisitorActionEntry>();
  for (const item of combined) {
    byId.set(item.id, item);
  }
  return Array.from(byId.values())
    .sort((x, y) => (y.atMs || 0) - (x.atMs || 0))
    .slice(0, 40);
}

const ipGeoCache = new Map<string, { label: string; expiresAt: number }>();

function isPrivateOrLocalIp(ip: string): boolean {
  if (!ip || ip === '127.0.0.1' || ip === '::1') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return true;
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80')) return true;
  return false;
}

function compactRegionName(region: string): string {
  const clean = region.trim();
  if (!clean) return '';
  if (/north rhine-westphalia|nordrhein-westfalen/i.test(clean)) return 'NRW';
  return clean.slice(0, 28);
}

async function resolveClientLocationLabel(
  req: Request,
  timezone: string,
  language: string,
  clientGeoCity?: string
): Promise<string> {
  const cleanClientCity = String(clientGeoCity || '').trim().slice(0, 90);
  if (cleanClientCity && !cleanClientCity.includes('Netz ')) {
    return cleanClientCity;
  }

  // Check reverse-proxy city headers if available
  const headerCity = String(
    req.headers['x-appengine-city'] ||
      req.headers['cf-ipcity'] ||
      req.headers['x-client-geo-city'] ||
      req.headers['x-geo-city'] ||
      ''
  ).trim();
  const headerRegion = compactRegionName(
    String(
      req.headers['x-appengine-region'] ||
        req.headers['cf-region-code'] ||
        req.headers['x-geo-region'] ||
        ''
    )
  );
  const headerCountry = String(
    req.headers['x-appengine-country'] ||
      req.headers['cf-ipcountry'] ||
      req.headers['x-geo-country'] ||
      ''
  )
    .trim()
    .toUpperCase();

  if (headerCity && headerCity.toLowerCase() !== 'unknown' && headerCity !== 'XX') {
    const place = [headerCity, headerRegion && headerRegion.toLowerCase() !== headerCity.toLowerCase() ? headerRegion : '']
      .filter(Boolean)
      .join(', ');
    return (headerCountry ? `${place} (${headerCountry})` : place).slice(0, 110);
  }

  const xffRaw = String(req.headers['x-forwarded-for'] || '');
  const xffIp = xffRaw
    .split(',')
    .map((s) => s.trim().replace(/^::ffff:/, ''))
    .find((ip) => ip && !isPrivateOrLocalIp(ip));
  const sockIp = String(req.socket?.remoteAddress || '').replace(/^::ffff:/, '').trim();
  const publicIp = xffIp || (!isPrivateOrLocalIp(sockIp) ? sockIp : '');

  if (publicIp) {
    const cached = ipGeoCache.get(publicIp);
    if (cached && cached.expiresAt > Date.now()) {
      if (cached.label) return cached.label;
    } else {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 1200) : null;
      try {
        const geoRes = await fetch(
          `https://ipwho.is/${encodeURIComponent(publicIp)}?fields=success,city,region,country_code`,
          { signal: controller?.signal }
        );
        if (geoRes.ok) {
          const geoData = (await geoRes.json()) as {
            success?: boolean;
            city?: string;
            region?: string;
            country_code?: string;
          };
          if (geoData?.success && (geoData.city || geoData.region)) {
            const c = String(geoData.city || '').trim();
            const r = compactRegionName(String(geoData.region || ''));
            const cc = String(geoData.country_code || '').trim().toUpperCase();
            const place = [c, r && r.toLowerCase() !== c.toLowerCase() ? r : ''].filter(Boolean).join(', ');
            const resolved = (cc ? `${place} (${cc})` : place).slice(0, 110);
            ipGeoCache.set(publicIp, { label: resolved, expiresAt: Date.now() + 12 * 60 * 60 * 1000 });
            if (resolved) return resolved;
          }
        }
      } catch {
        // fallback below
      } finally {
        if (timer) clearTimeout(timer);
      }
      ipGeoCache.set(publicIp, { label: '', expiresAt: Date.now() + 5 * 60 * 1000 });
    }
  }

  const cityHint = timezone.includes('/') ? timezone.split('/').slice(-1)[0].replace(/_/g, ' ') : timezone;
  const langUpper = language.includes('-') ? language.split('-').slice(-1)[0].toUpperCase() : language;
  if (sockIp === '127.0.0.1' || sockIp === '::1') {
    return [cityHint, langUpper, 'Lokal'].filter(Boolean).join(' · ').slice(0, 110);
  }
  return [cityHint, langUpper].filter(Boolean).join(' · ').slice(0, 110);
}

function listMemberAccounts(): ServerMemberAccount[] {
  return Array.from(memberAccountsMap.values()).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
}

function isAdminVisitorEntry(entry: { role?: string; accountType?: string }): boolean {
  return entry.role === 'admin' || entry.role === 'admin2' || entry.accountType === 'admin';
}

function pruneAndListVisitors(nowMs: number): ServerVisitorLogEntry[] {
  const cutoffMs = nowMs - 14 * 24 * 60 * 60 * 1000;
  for (const [id, entry] of visitorLogsMap.entries()) {
    if (entry.lastVisitMs < cutoffMs || isAdminVisitorEntry(entry)) {
      visitorLogsMap.delete(id);
    }
  }
  return Array.from(visitorLogsMap.values())
    .sort((a, b) => b.lastVisitMs - a.lastVisitMs)
    .slice(0, 400);
}

function parseServerUserAgentFallback(ua: string): { platform: string; browser: string } {
  const lower = ua.toLowerCase();
  let platform = 'Computer';
  if (/iphone/i.test(ua)) platform = 'iPhone';
  else if (/ipad/i.test(ua)) platform = 'iPad';
  else if (/android/i.test(ua)) platform = 'Android';
  else if (lower.includes('win')) platform = 'Windows PC';
  else if (lower.includes('mac')) platform = 'Mac / macOS';
  else if (lower.includes('linux')) platform = 'Linux PC';

  let browser = 'Browser';
  if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/safari/i.test(ua)) browser = 'Safari';

  return { platform, browser };
}

function pruneAndListPresence(nowMs: number): ServerPresenceMember[] {
  for (const [sid, entry] of activePresenceSessions.entries()) {
    if (nowMs - entry.lastSeenMs > PRESENCE_TTL_MS) {
      activePresenceSessions.delete(sid);
    }
  }
  return Array.from(activePresenceSessions.values())
    .sort((a, b) => b.lastSeenMs - a.lastSeenMs)
    .slice(0, 100);
}

interface ServerTeamEventLite {
  id?: string;
  title?: string;
  type?: string;
  date?: string;
  time?: string;
  endTime?: string;
  meetingTime?: string;
  location?: string;
  opponent?: string;
  notes?: string;
  isCompleted?: boolean;
  isArchived?: boolean;
  isCancelled?: boolean;
}

function parseBerlinEventDateTimeMs(dateStr: string, timeStr?: string, defaultHour = 18, defaultMinute = 30): number {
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
    return utcGuess - (bUtc - utcGuess);
  } catch {
    return utcGuess;
  }
}

function formatServerTimeRemaining(msLeft: number): string {
  const totalMins = Math.max(1, Math.round(msLeft / 60000));
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours <= 0) return `in ${mins} Min.`;
  if (mins === 0) return `in ${hours} Std.`;
  return `in ${hours} Std. ${mins} Min.`;
}

function isServerEventCancelledOrFinished(rawEv: ServerTeamEventLite): boolean {
  if (!rawEv || rawEv.isCancelled || rawEv.isCompleted || rawEv.isArchived) return true;
  const notesLower = String(rawEv.notes || '').toLowerCase();
  return (
    notesLower.includes('abgesagt') ||
    notesLower.includes('abgesetzt') ||
    notesLower.includes('spielabbruch') ||
    notesLower.includes('nichtantritt') ||
    notesLower.includes('findet nicht statt') ||
    notesLower.includes('fällt aus')
  );
}

function getServerEventReminderExpiryMs(rawEv: ServerTeamEventLite): number {
  if (!rawEv?.date) return NaN;
  const isMatch = rawEv.type === 'spiel' || rawEv.type === 'turnier';
  const defaultTime = isMatch ? '15:30' : '18:30';
  const rawTimeStr = String(rawEv.time || defaultTime).trim();
  const tm = /(\d{1,2})[:.](\d{2})/.exec(rawTimeStr);
  const displayTime = tm ? `${tm[1].padStart(2, '0')}:${tm[2]}` : defaultTime;
  const startMs = parseBerlinEventDateTimeMs(rawEv.date, displayTime, isMatch ? 15 : 18, 30);
  if (!Number.isFinite(startMs)) return NaN;

  if (isMatch) {
    return startMs;
  }

  if (rawEv.type === 'training') {
    const rawEndStr = String(rawEv.endTime || '').trim();
    if (rawEndStr) {
      const endMs = parseBerlinEventDateTimeMs(rawEv.date, rawEndStr, 20, 0);
      if (Number.isFinite(endMs) && endMs > startMs) {
        return endMs;
      }
    }
    return startMs + 90 * 60 * 1000;
  }

  return startMs;
}

function getServerMatchEndExpiryMs(rawEv: ServerTeamEventLite): number {
  if (!rawEv?.date) return NaN;
  const isMatch = rawEv.type === 'spiel' || rawEv.type === 'turnier';
  const defaultTime = isMatch ? '15:30' : '18:30';
  const rawTimeStr = String(rawEv.time || defaultTime).trim();
  const tm = /(\d{1,2})[:.](\d{2})/.exec(rawTimeStr);
  const displayTime = tm ? `${tm[1].padStart(2, '0')}:${tm[2]}` : defaultTime;
  const startMs = parseBerlinEventDateTimeMs(rawEv.date, displayTime, isMatch ? 15 : 18, 30);
  if (!Number.isFinite(startMs)) return NaN;

  const rawEndStr = String(rawEv.endTime || '').trim();
  if (rawEndStr) {
    const endMs = parseBerlinEventDateTimeMs(rawEv.date, rawEndStr, isMatch ? 17 : 20, 0);
    if (Number.isFinite(endMs) && endMs > startMs) {
      return endMs;
    }
  }
  return startMs + 90 * 60 * 1000;
}

function parseServerNominationContentEndMs(
  content: string | undefined,
  rawEvents: ServerTeamEventLite[]
): number {
  if (!content) return NaN;
  const dateMatch = /(\d{2})\.(\d{2})\.(\d{4})/.exec(content);
  if (!dateMatch) return NaN;
  const isoDate = `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`;
  const timeMatch = /Ansto(?:ß|ss)\s*:\s*(\d{1,2})[:.](\d{2})/i.exec(content);
  const timeStr = timeMatch
    ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`
    : '15:30';

  const sameDateMatches = rawEvents.filter(
    (ev) => ev?.date === isoDate && (ev.type === 'spiel' || ev.type === 'turnier')
  );
  if (sameDateMatches.length === 1) {
    const ev = sameDateMatches[0];
    if (isServerEventCancelledOrFinished(ev)) return 0;
    return getServerMatchEndExpiryMs(ev);
  }
  if (sameDateMatches.length > 1) {
    const lowerContent = content.toLowerCase();
    const byName = sameDateMatches.find(
      (ev) =>
        (ev.opponent && lowerContent.includes(String(ev.opponent).toLowerCase())) ||
        (ev.title && lowerContent.includes(String(ev.title).toLowerCase()))
    );
    if (byName) {
      if (isServerEventCancelledOrFinished(byName)) return 0;
      return getServerMatchEndExpiryMs(byName);
    }
  }

  const startMs = parseBerlinEventDateTimeMs(isoDate, timeStr, 15, 30);
  return Number.isFinite(startMs) ? startMs + 90 * 60 * 1000 : NaN;
}

function isServerEventReminderExpired(
  ann: ServerPushAnnouncement,
  rawEvents: ServerTeamEventLite[],
  nowMs: number
): boolean {
  if (!ann?.id) return false;
  const isNom = ann.id.startsWith('ann-nom-');
  if (isNom) {
    let matchedEv: ServerTeamEventLite | undefined;
    if (ann.targetEventId) {
      matchedEv = rawEvents.find((ev) => ev?.id === ann.targetEventId);
    }
    if (!matchedEv) {
      matchedEv = rawEvents
        .filter((ev) => Boolean(ev?.id) && ann.id.startsWith(`ann-nom-${ev.id}-`))
        .sort((a, b) => String(b.id || '').length - String(a.id || '').length)[0];
    }
    if (matchedEv) {
      if (isServerEventCancelledOrFinished(matchedEv)) return true;
      const endMs = getServerMatchEndExpiryMs(matchedEv);
      return Number.isFinite(endMs) && nowMs >= endMs;
    }
    const contentEndMs = parseServerNominationContentEndMs(ann.content, rawEvents);
    return Number.isFinite(contentEndMs) && nowMs >= contentEndMs;
  }

  const isAuto = ann.id.startsWith('auto-rem-');
  const isManual = ann.id.startsWith('manual-rem-');
  if (!isAuto && !isManual) return false;

  const matching = rawEvents
    .filter(
      (ev) =>
        Boolean(ev?.id) &&
        (ann.id.startsWith(`auto-rem-${ev.id}-`) || ann.id.startsWith(`manual-rem-${ev.id}-`))
    )
    .sort((a, b) => String(b.id || '').length - String(a.id || '').length);
  const matchedEv = matching[0];

  if (matchedEv) {
    if (isServerEventCancelledOrFinished(matchedEv)) return true;
    const expiryMs = getServerEventReminderExpiryMs(matchedEv);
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

  if (isManual && typeof ann.createdAtMs === 'number' && ann.createdAtMs > 0) {
    return nowMs - ann.createdAtMs > 8 * 60 * 60 * 1000;
  }

  return false;
}

function purgeInactiveServerAutoReminders(
  rawEvents: ServerTeamEventLite[],
  nowMs = Date.now()
): boolean {
  if (livePushAnnouncements.length === 0) return false;
  const safeEvents = Array.isArray(rawEvents) ? rawEvents : [];

  let changed = false;
  for (let i = livePushAnnouncements.length - 1; i >= 0; i--) {
    const ann = livePushAnnouncements[i];
    if (!ann?.id) continue;
    if (
      !ann.id.startsWith('auto-rem-') &&
      !ann.id.startsWith('manual-rem-') &&
      !ann.id.startsWith('ann-nom-')
    ) {
      continue;
    }
    if (isServerEventReminderExpired(ann, safeEvents, nowMs)) {
      deletedNotificationIds.add(ann.id);
      livePushAnnouncements.splice(i, 1);
      changed = true;
    }
  }
  if (changed) {
    savePersistedNotificationsToDisk();
  }
  return changed;
}

function collectDueServerEventReminders(nowMs = Date.now()): {
  added: ServerPushAnnouncement[];
  purged: boolean;
} {
  const sharedEvents = sharedTeamState.sections?.events;
  const rawEvents =
    Array.isArray(sharedEvents) && sharedEvents.length > 0 ? sharedEvents : reminderFallbackEvents;
  if (!Array.isArray(rawEvents)) return { added: [], purged: false };
  const purged = purgeInactiveServerAutoReminders(rawEvents as ServerTeamEventLite[], nowMs);
  const added: ServerPushAnnouncement[] = [];

  for (const rawEv of rawEvents as ServerTeamEventLite[]) {
    if (!rawEv || !rawEv.id || !rawEv.date || isServerEventCancelledOrFinished(rawEv)) continue;

    const isMatch = rawEv.type === 'spiel' || rawEv.type === 'turnier';
    const isTraining = rawEv.type === 'training';
    if (!isMatch && !isTraining) continue;

    const leadHours = isMatch ? 4 : 3;
    const defaultTime = isMatch ? '15:30' : '18:30';
    const rawTimeStr = String(rawEv.time || defaultTime).trim();
    const tm = /(\d{1,2})[:.](\d{2})/.exec(rawTimeStr);
    const displayTime = tm ? `${tm[1].padStart(2, '0')}:${tm[2]}` : defaultTime;
    const startMs = parseBerlinEventDateTimeMs(rawEv.date, displayTime, isMatch ? 15 : 18, 30);
    if (!Number.isFinite(startMs)) continue;

    const triggerAtMs = startMs - leadHours * 60 * 60 * 1000;
    if (nowMs < triggerAtMs || nowMs >= startMs) continue;

    const timeSlug = tm ? `${tm[1].padStart(2, '0')}${tm[2]}` : isMatch ? '1530' : '1830';
    const remId = `auto-rem-${rawEv.id}-${rawEv.date}-${timeSlug}-${leadHours}h`.slice(0, 80);

    if (deletedNotificationIds.has(remId)) continue;
    if (livePushAnnouncements.some((n) => n.id === remId)) continue;

    const remainingLabel = formatServerTimeRemaining(startMs - nowMs);
    const dateLabel = new Date(startMs).toLocaleDateString('de-DE', {
      timeZone: 'Europe/Berlin',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    const treffpunktHint = rawEv.meetingTime ? ` Treffpunkt: ${rawEv.meetingTime} Uhr.` : '';
    const locationHint = rawEv.location ? ` Ort: ${rawEv.location}.` : '';
    const titleStr = String(rawEv.title || (isMatch ? 'Meisterschaftsspiel' : 'Training'));
    const oppStr = rawEv.opponent ? String(rawEv.opponent) : '';

    const entry: ServerPushAnnouncement = {
      id: remId,
      title: isMatch
        ? `⚽ Spiel-Erinnerung (${remainingLabel}): ${oppStr ? `vs. ${oppStr}` : titleStr}`.slice(0, 160)
        : `🏃 Trainings-Erinnerung (${remainingLabel}): ${displayTime} Uhr`.slice(0, 160),
      content: isMatch
        ? `Erinnerung an alle Spieler: Heute um ${displayTime} Uhr beginnt ${titleStr}${
            oppStr && !titleStr.toLowerCase().includes(oppStr.toLowerCase()) ? ` gegen ${oppStr}` : ''
          }.${treffpunktHint}${locationHint} Bitte pünktlich erscheinen, Trikot/Sachen einpacken und Status im Kalender prüfen!`.slice(0, 2000)
        : `Erinnerung an alle Spieler: Heute um ${displayTime} Uhr ist ${titleStr}.${treffpunktHint}${locationHint} Bitte Fußballschuhe, Schienbeinschoner und Trinkflasche mitbringen!`.slice(0, 2000),
      date: dateLabel.slice(0, 40),
      author: `Auto-Erinnerung (${leadHours} Std. vorher)`,
      badge: isMatch ? 'Spieltag' : 'Training',
      isPushNotification: true,
      targetType: 'all',
      targetGroup: 'alle',
      targetLabel: 'Alle Spieler & Eltern',
      createdAtMs: nowMs,
    };

    livePushAnnouncements.unshift(entry);
    if (livePushAnnouncements.length > 60) {
      livePushAnnouncements.length = 60;
    }
    added.push(entry);
  }

  return { added, purged };
}

function getServerBerlinCurrentMonthKey(nowMs = Date.now()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Berlin',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date(nowMs));
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    if (y && m) return `${y}-${m}`;
  } catch {
    // Fallback below
  }
  return new Date(nowMs).toISOString().slice(0, 7);
}

function formatEuroAmountDE(amount: number): string {
  const clean = Math.round(amount * 100) / 100;
  if (Math.abs(clean - Math.round(clean)) < 0.001) {
    return String(Math.round(clean));
  }
  return clean.toLocaleString('de-DE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function collectDueServerKasseReminders(nowMs = Date.now()): {
  added: ServerPushAnnouncement[];
  purged: boolean;
} {
  const rawContribs =
    Array.isArray(sharedTeamState.sections?.contributions) &&
    (sharedTeamState.sections.contributions as ServerKassenContributionLite[]).length > 0
      ? (sharedTeamState.sections.contributions as ServerKassenContributionLite[])
      : reminderFallbackContributions;

  if (!Array.isArray(rawContribs) || rawContribs.length === 0) {
    return { added: [], purged: false };
  }

  const currentMonthKey = getServerBerlinCurrentMonthKey(nowMs);
  const dueMonths = SERVER_KASSEN_MONTHS.filter((m) => m.key <= currentMonthKey);
  if (dueMonths.length < 3) {
    return { added: [], purged: false };
  }
  const lastThree = dueMonths.slice(-3);

  const offlineSet = new Set<string>(reminderFallbackOfflineIds);
  if (
    Array.isArray(sharedTeamState.sections?.players) &&
    (sharedTeamState.sections.players as Array<Record<string, unknown>>).length > 0
  ) {
    offlineSet.clear();
    for (const rawP of sharedTeamState.sections.players as Array<Record<string, unknown>>) {
      if (rawP && typeof rawP.id === 'string' && rawP.isOffline === true) {
        offlineSet.add(rawP.id);
      }
    }
  }

  const clubProf =
    sharedTeamState.sections?.clubProfile &&
    typeof sharedTeamState.sections.clubProfile === 'object'
      ? (sharedTeamState.sections.clubProfile as Record<string, unknown>)
      : null;
  const rawFee = Number(clubProf?.monthlyContributionAmount ?? reminderFallbackMonthlyFee);
  const monthlyFee =
    Number.isFinite(rawFee) && rawFee > 0 && rawFee <= 500
      ? Math.round(rawFee * 100) / 100
      : 10;

  const added: ServerPushAnnouncement[] = [];
  let purged = false;
  const dateLabel = new Date(nowMs).toLocaleDateString('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  for (const row of rawContribs) {
    if (!row || typeof row.playerId !== 'string' || !row.playerId) continue;
    const playerId = row.playerId.trim().slice(0, 80);
    const playerName = String(row.playerName || playerId).trim().slice(0, 80) || playerId;
    const statusMap =
      row.monthlyStatus && typeof row.monthlyStatus === 'object' ? row.monthlyStatus : {};
    const isOffline = offlineSet.has(playerId);
    const isOverdue3Months = !isOffline && lastThree.every((m) => !statusMap[m.key]);

    const prefix = `auto-kasse-3m-${playerId}-`;
    if (!isOverdue3Months) {
      for (let i = livePushAnnouncements.length - 1; i >= 0; i--) {
        if (livePushAnnouncements[i]?.id.startsWith(prefix)) {
          livePushAnnouncements.splice(i, 1);
          purged = true;
        }
      }
      continue;
    }

    const remId = `auto-kasse-3m-${playerId}-${currentMonthKey}`.slice(0, 80);
    if (
      sentKasseAutoReminderKeys.has(remId) ||
      deletedNotificationIds.has(remId) ||
      livePushAnnouncements.some((n) => n.id === remId)
    ) {
      continue;
    }

    sentKasseAutoReminderKeys.add(remId);
    if (sentKasseAutoReminderKeys.size > 1000) {
      const oldest = sentKasseAutoReminderKeys.values().next().value;
      if (oldest) sentKasseAutoReminderKeys.delete(oldest);
    }

    const openMonths = dueMonths.filter((m) => !statusMap[m.key]);
    const openLabels = openMonths.map((m) => m.label).join(', ');
    const totalAmount = Math.round(openMonths.length * monthlyFee * 100) / 100;
    const totalFormatted = formatEuroAmountDE(totalAmount);
    const feeFormatted = formatEuroAmountDE(monthlyFee);

    const entry: ServerPushAnnouncement = {
      id: remId,
      title: `💰 Beitragserinnerung (${openMonths.length} Monate offen): ${playerName}`.slice(0, 160),
      content: `Bitte daran denken, den offenen Mannschaftskassen-Beitrag für ${playerName} auszugleichen. Seit ${openMonths.length} Monaten (${openLabels}) steht ein Beitrag in Höhe von ${totalFormatted} € (${feeFormatted} €/Monat) aus.`.slice(0, 2000),
      date: dateLabel.slice(0, 40),
      author: 'Auto-Erinnerung (Mannschaftskasse)',
      badge: 'Wichtig',
      isPushNotification: true,
      targetType: 'person',
      targetPersonId: playerId,
      targetPersonName: playerName,
      targetLabel: `${playerName} & Familie`.slice(0, 80),
      targetTab: 'kasse',
      actionLabel: 'Zur Mannschaftskasse',
      createdAtMs: nowMs,
    };

    livePushAnnouncements.unshift(entry);
    if (livePushAnnouncements.length > 60) {
      livePushAnnouncements.length = 60;
    }
    added.push(entry);
  }

  return { added, purged };
}

function parseJsonBody(req: Request): Record<string, unknown> {
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  return {};
}

async function createApp() {
  const app = express();
  const PORT = 3000;

  const extraAllowedOrigins = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const isOriginAllowed = (origin: string): boolean => {
    if (!origin) return false;
    try {
      const parsed = new URL(origin);
      const host = parsed.hostname.toLowerCase();
      if (host === 'localhost' || host === '127.0.0.1') return true;
      if (
        host.endsWith('.pages.dev') ||
        host.endsWith('.workers.dev') ||
        host.endsWith('.run.app')
      ) {
        return true;
      }
      if (extraAllowedOrigins.includes(origin.toLowerCase())) return true;
      if (extraAllowedOrigins.includes(host)) return true;
    } catch {
      return false;
    }
    return false;
  };

  app.use((req: Request, res: Response, next) => {
    const origin = String(req.headers.origin || '').trim();
    if (origin && isOriginAllowed(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, Cache-Control'
      );
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, status: 'online', timestamp: Date.now() });
  });

  const smallJsonParser = express.json({ limit: '64kb' });
  const teamStateJsonParser = express.json({ limit: '16mb' });
  app.use('/api/team-state', teamStateJsonParser);
  app.use('/api/revisions', teamStateJsonParser);
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/team-state') || req.path.startsWith('/api/revisions')) return next();
    return smallJsonParser(req, res, next);
  });
  app.use(express.text({ type: 'text/plain', limit: '64kb' }));

  const sseClients = new Set<Response>();
  const broadcastLiveEvent = (
    eventType: 'team_state' | 'accounts' | 'notifications' | 'kasse_alert' | 'rsvp_alert' | 'revisions',
    payload: Record<string, unknown> = {}
  ) => {
    const data = JSON.stringify({ type: eventType, atMs: Date.now(), ...payload });
    const frame = `event: ${eventType}\ndata: ${data}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(frame);
      } catch {
        sseClients.delete(client);
      }
    }
  };

  const runServerEventReminderCheck = () => {
    const nowMs = Date.now();
    const eventResult = collectDueServerEventReminders(nowMs);
    const kasseResult = collectDueServerKasseReminders(nowMs);
    const addedAll = [...eventResult.added, ...kasseResult.added];
    if (addedAll.length > 0 || eventResult.purged || kasseResult.purged) {
      savePersistedNotificationsToDisk();
    }
    for (const item of addedAll) {
      broadcastLiveEvent('notifications', { id: item.id, autoReminder: true });
      void dispatchWebPushForAnnouncement(item);
    }
    if (addedAll.length === 0 && (eventResult.purged || kasseResult.purged)) {
      broadcastLiveEvent('notifications', {
        purgedEventReminder: eventResult.purged,
        purgedKasseReminder: kasseResult.purged,
      });
    }
  };

  runServerEventReminderCheck();
  setInterval(runServerEventReminderCheck, 20000);

  app.get('/api/live-events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }
    res.write(': connected\n\n');
    sseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);
    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  const countPendingMemberAccounts = () => {
    let count = 0;
    for (const acc of memberAccountsMap.values()) {
      if (acc.status === 'pending') count++;
    }
    return count;
  };

  app.get('/api/presence', (req: Request, res: Response) => {
    runServerEventReminderCheck();
    const nowMs = Date.now();
    const members = pruneAndListPresence(nowMs);
    const requesterRole = String(req.query.role || '').trim();
    const isAdminViewer = requesterRole === 'admin' || requesterRole === 'admin2';
    res.json({
      ok: true,
      serverNowMs: nowMs,
      members,
      notifications: livePushAnnouncements.slice(0, 50),
      deletedNotificationIds: Array.from(deletedNotificationIds).slice(-200),
      pendingAccountsCount: countPendingMemberAccounts(),
      teamStateVersion: sharedTeamState.version,
      ...(isAdminViewer ? { kasseAlerts: adminKasseAlerts.slice(0, 30), rsvpAlerts: adminRsvpAlerts.slice(0, 30) } : {}),
    });
  });

  app.post('/api/presence', (req: Request, res: Response) => {
    runServerEventReminderCheck();
    const body = parseJsonBody(req);
    const sessionId = String(body.sessionId || '').trim().slice(0, 80);
    const deviceId = String(body.deviceId || '').trim().slice(0, 80);
    const rawDate = String(body.date || '').trim().slice(0, 20);
    const name = String(body.name || 'Gast / Mitglied').trim().slice(0, 60) || 'Gast / Mitglied';
    const role = String(body.role || 'guest').trim().slice(0, 30) || 'guest';
    const nowMs = Date.now();
    const resolvedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date(nowMs).toLocaleDateString('en-CA', { timeZone: 'Europe/Berlin' });

    if (sessionId) {
      activePresenceSessions.set(sessionId, {
        sessionId,
        name,
        role,
        lastSeenMs: nowMs,
      });
    }

    const isAdminViewer = role === 'admin' || role === 'admin2';
    let hasTodayVisitor = true;

    if (!isAdminViewer) {
      if (deviceId) {
        if (sessionId) sessionToDeviceMap.set(sessionId, deviceId);
        hasTodayVisitor = visitorLogsMap.has(`${deviceId}__${resolvedDate}`);
      } else if (sessionId) {
        const mappedDevice = sessionToDeviceMap.get(sessionId);
        const mappedKey = mappedDevice ? `${mappedDevice}__${resolvedDate}` : '';
        const sessKey = `sess-${sessionId}__${resolvedDate}`;
        const existingNamedEntry =
          name && !name.startsWith('Gast')
            ? Array.from(visitorLogsMap.values()).find(
                (v) =>
                  v.date === resolvedDate &&
                  !isAdminVisitorEntry(v) &&
                  v.displayName.toLowerCase().trim() === name.toLowerCase().trim()
              )
            : undefined;

        if (mappedKey && visitorLogsMap.has(mappedKey)) {
          hasTodayVisitor = true;
        } else if (existingNamedEntry) {
          existingNamedEntry.lastVisitMs = Math.max(existingNamedEntry.lastVisitMs, nowMs);
          hasTodayVisitor = true;
        } else {
          const existingSess = visitorLogsMap.get(sessKey);
          const uaFallback = parseServerUserAgentFallback(String(req.headers['user-agent'] || ''));
          if (existingSess) {
            existingSess.lastVisitMs = nowMs;
            if (name && !name.startsWith('Gast')) {
              existingSess.displayName = name;
            }
            if (role !== 'guest') {
              existingSess.role = role;
            }
          } else {
            visitorLogsMap.set(sessKey, {
              id: sessKey,
              deviceId: `sess-${sessionId}`,
              displayName: name,
              role,
              accountType:
                role === 'trainer'
                  ? 'trainer'
                  : role === 'kasse' || role === 'kassenwart'
                  ? 'kasse'
                  : role === 'mitglied'
                  ? 'spieler'
                  : 'guest',
              deviceSummary: `${uaFallback.platform} · ${uaFallback.browser} · #${sessionId.slice(-5)}`,
              platform: uaFallback.platform,
              browser: uaFallback.browser,
              timezone: 'Europe/Berlin',
              language: 'de-DE',
              date: resolvedDate,
              firstVisitMs: nowMs,
              lastVisitMs: nowMs,
              visitCount: 1,
              visitTimes: [nowMs],
            });
            savePersistedVisitorsToDisk();
          }
          hasTodayVisitor = true;
        }
      }
    }

    const members = pruneAndListPresence(nowMs);
    res.json({
      ok: true,
      serverNowMs: nowMs,
      hasTodayVisitor,
      members,
      notifications: livePushAnnouncements.slice(0, 50),
      deletedNotificationIds: Array.from(deletedNotificationIds).slice(-200),
      pendingAccountsCount: countPendingMemberAccounts(),
      teamStateVersion: sharedTeamState.version,
      ...(isAdminViewer ? { kasseAlerts: adminKasseAlerts.slice(0, 30), rsvpAlerts: adminRsvpAlerts.slice(0, 30) } : {}),
    });
  });

  app.get('/api/team-state', (req: Request, res: Response) => {
    const sinceVersion = Number(req.query.sinceVersion || 0);
    const isGuestViewer = req.query.guest === '1';

    if (sharedTeamState.version === 0) {
      res.json({ ok: true, unchanged: true, version: 0 });
      return;
    }

    if (Number.isFinite(sinceVersion) && sinceVersion > 0 && sinceVersion >= sharedTeamState.version) {
      res.json({
        ok: true,
        unchanged: true,
        version: sharedTeamState.version,
        publishId: sharedTeamState.publishId,
        updatedAtMs: sharedTeamState.updatedAtMs,
        updatedByName: sharedTeamState.updatedByName,
      });
      return;
    }

    let safeSections = sharedTeamState.sections;
    if (isGuestViewer) {
      safeSections = { ...sharedTeamState.sections };
      if (Array.isArray(safeSections.players)) {
        safeSections.players = (safeSections.players as Array<Record<string, unknown>>).map((p) => {
          const { phone: _p, parentContact: _pc, ...rest } = p;
          return rest;
        });
      }
      if (Array.isArray(safeSections.officials)) {
        safeSections.officials = (safeSections.officials as Array<Record<string, unknown>>).map((o) => ({
          ...o,
          phone: '',
          whatsAppNumber: '',
          email: '',
          iban: '',
          paypal: '',
        }));
      }
      delete safeSections.contributions;
      delete safeSections.transactions;
    }

    res.json({
      ok: true,
      unchanged: false,
      version: sharedTeamState.version,
      publishId: sharedTeamState.publishId,
      updatedAtMs: sharedTeamState.updatedAtMs,
      updatedByName: sharedTeamState.updatedByName,
      sectionUpdatedAtMs: sharedTeamState.sectionUpdatedAtMs || {},
      sections: safeSections,
    });
  });

  app.post('/api/team-state/publish', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const actorRole = String(body.actorRole || 'guest').trim();
    if (actorRole === 'guest') {
      res.status(403).json({ ok: false, error: 'Gäste dürfen nicht veröffentlichen.' });
      return;
    }
    const incomingSections =
      body.sections && typeof body.sections === 'object'
        ? (body.sections as Record<string, unknown>)
        : null;
    if (!incomingSections) {
      res.status(400).json({ ok: false, error: 'Ungültige Teamdaten.' });
      return;
    }

    const nowMs = Date.now();
    const nextSections: Record<string, unknown> = { ...sharedTeamState.sections };
    const nextSectionUpdatedAtMs: Record<string, number> = {
      ...(sharedTeamState.sectionUpdatedAtMs || {}),
    };
    for (const [key, value] of Object.entries(incomingSections)) {
      if (ALLOWED_TEAM_STATE_SECTIONS.has(key) && value !== undefined) {
        if (key === 'officials' && Array.isArray(value) && Array.isArray(nextSections.officials)) {
          const existingList = nextSections.officials as Array<Record<string, unknown>>;
          const prevById = new Map(existingList.map((o) => [String(o.id || ''), o]));
          nextSections.officials = (value as Array<Record<string, unknown>>).map((io) => {
            const ioId = String(io.id || '');
            const ex =
              prevById.get(ioId) ||
              (String(io.role || '').toLowerCase().includes('kassenwart')
                ? existingList.find(
                    (p) =>
                      String(p.role || '').toLowerCase().includes('kassenwart') &&
                      String(p.name || '').trim().toLowerCase() ===
                        String(io.name || '').trim().toLowerCase()
                  )
                : undefined);
            if (!ex) return io;
            const prevIban = String(ex.iban || '').trim();
            const incIban = String(io.iban || '').trim();
            const prevIbanUpdated = Number(ex.ibanUpdatedAtMs || 0);
            const incIbanUpdated = Number(io.ibanUpdatedAtMs || 0);
            const incIbanCleared = Number(io.ibanClearedAtMs || 0);

            let resolvedIban: string | undefined;
            let resolvedIbanUpdated: number | undefined;
            let resolvedIbanCleared: number | undefined;

            if (incIban) {
              if (prevIban && prevIbanUpdated > incIbanUpdated && prevIbanUpdated > incIbanCleared) {
                resolvedIban = prevIban;
                resolvedIbanUpdated = prevIbanUpdated;
              } else {
                resolvedIban = incIban;
                resolvedIbanUpdated = incIbanUpdated || prevIbanUpdated || undefined;
              }
            } else if (prevIban) {
              if (incIbanCleared > 0 && incIbanCleared >= prevIbanUpdated) {
                resolvedIban = undefined;
                resolvedIbanCleared = incIbanCleared;
              } else {
                resolvedIban = prevIban;
                resolvedIbanUpdated = prevIbanUpdated || undefined;
              }
            }

            const prevPaypal = String(ex.paypal || '').trim();
            const incPaypal = String(io.paypal || '').trim();
            const prevPaypalUpdated = Number(ex.paypalUpdatedAtMs || 0);
            const incPaypalUpdated = Number(io.paypalUpdatedAtMs || 0);
            const incPaypalCleared = Number(io.paypalClearedAtMs || 0);

            let resolvedPaypal: string | undefined;
            let resolvedPaypalUpdated: number | undefined;
            let resolvedPaypalCleared: number | undefined;

            if (incPaypal) {
              if (
                prevPaypal &&
                prevPaypalUpdated > incPaypalUpdated &&
                prevPaypalUpdated > incPaypalCleared
              ) {
                resolvedPaypal = prevPaypal;
                resolvedPaypalUpdated = prevPaypalUpdated;
              } else {
                resolvedPaypal = incPaypal;
                resolvedPaypalUpdated = incPaypalUpdated || prevPaypalUpdated || undefined;
              }
            } else if (prevPaypal) {
              if (incPaypalCleared > 0 && incPaypalCleared >= prevPaypalUpdated) {
                resolvedPaypal = undefined;
                resolvedPaypalCleared = incPaypalCleared;
              } else {
                resolvedPaypal = prevPaypal;
                resolvedPaypalUpdated = prevPaypalUpdated || undefined;
              }
            }

            const mergedOfficial: Record<string, unknown> = {
              ...io,
              phone: String(io.phone || '').trim() ? io.phone : ex.phone || '',
              whatsAppNumber: String(io.whatsAppNumber || '').trim()
                ? io.whatsAppNumber
                : ex.whatsAppNumber || '',
              email: String(io.email || '').trim() ? io.email : ex.email || '',
              photoUrl: io.photoUrl || ex.photoUrl,
            };
            if (resolvedIban) {
              mergedOfficial.iban = resolvedIban;
              if (resolvedIbanUpdated) mergedOfficial.ibanUpdatedAtMs = resolvedIbanUpdated;
              delete mergedOfficial.ibanClearedAtMs;
            } else {
              delete mergedOfficial.iban;
              if (resolvedIbanCleared) mergedOfficial.ibanClearedAtMs = resolvedIbanCleared;
            }
            if (resolvedPaypal) {
              mergedOfficial.paypal = resolvedPaypal;
              if (resolvedPaypalUpdated) mergedOfficial.paypalUpdatedAtMs = resolvedPaypalUpdated;
              delete mergedOfficial.paypalClearedAtMs;
            } else {
              delete mergedOfficial.paypal;
              if (resolvedPaypalCleared) mergedOfficial.paypalClearedAtMs = resolvedPaypalCleared;
            }
            return mergedOfficial;
          });
        } else {
          nextSections[key] = value;
        }
        nextSectionUpdatedAtMs[key] = nowMs;
      }
    }

    const publishId = String(body.publishId || `srv-${nowMs}-${Math.random().toString(36).slice(2, 7)}`).slice(0, 80);
    const updatedByName = String(body.updatedByName || 'Trainerteam').trim().slice(0, 80) || 'Trainerteam';

    sharedTeamState = {
      version: sharedTeamState.version + 1,
      publishId,
      updatedAtMs: nowMs,
      updatedByName,
      sections: nextSections,
      sectionUpdatedAtMs: nextSectionUpdatedAtMs,
    };
    savePersistedTeamStateToDisk();
    runServerEventReminderCheck();
    if (Array.isArray(incomingSections.announcements)) {
      const recentWindowMs = 10 * 60 * 1000;
      for (const rawAnn of incomingSections.announcements as Partial<ServerPushAnnouncement>[]) {
        if (!rawAnn || typeof rawAnn.id !== 'string' || !rawAnn.title || !rawAnn.content) continue;
        if (rawAnn.isPushNotification === false) continue;
        const createdAt = Number(rawAnn.createdAtMs || 0);
        const updatedAt = Number(rawAnn.updatedAtMs || 0);
        const latestTouchMs = Math.max(createdAt, updatedAt);
        if (latestTouchMs > 0 && nowMs - latestTouchMs < recentWindowMs) {
          const entry: ServerPushAnnouncement = {
            id: String(rawAnn.id).slice(0, 80),
            title: String(rawAnn.title).slice(0, 160),
            content: String(rawAnn.content).slice(0, 2000),
            date: String(rawAnn.date || new Date(nowMs).toLocaleDateString('de-DE')).slice(0, 40),
            author: String(rawAnn.author || updatedByName).slice(0, 80),
            badge: String(rawAnn.badge || 'Info').slice(0, 30),
            isPushNotification: true,
            targetType: rawAnn.targetType || 'all',
            targetGroup: rawAnn.targetGroup,
            targetPersonName: rawAnn.targetPersonName,
            targetPersonId: rawAnn.targetPersonId,
            targetLabel: rawAnn.targetLabel,
            targetTab: rawAnn.targetTab,
            targetInfoSection: rawAnn.targetInfoSection,
            targetPollId: rawAnn.targetPollId,
            targetEventId: rawAnn.targetEventId,
            actionLabel: rawAnn.actionLabel,
            createdAtMs: createdAt || nowMs,
            updatedAtMs: typeof rawAnn.updatedAtMs === 'number' ? rawAnn.updatedAtMs : undefined,
          };
          const dispatchKey = `${entry.id}@${entry.updatedAtMs || 0}`;
          if (!dispatchedWebPushKeys.has(dispatchKey)) {
            void dispatchWebPushForAnnouncement(entry);
          }
        }
      }
    }
    broadcastLiveEvent('team_state', {
      version: sharedTeamState.version,
      publishId: sharedTeamState.publishId,
    });

    res.json({
      ok: true,
      version: sharedTeamState.version,
      publishId: sharedTeamState.publishId,
      updatedAtMs: sharedTeamState.updatedAtMs,
      sectionUpdatedAtMs: sharedTeamState.sectionUpdatedAtMs,
    });
  });

  app.post('/api/presence/leave', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const sessionId = String(body.sessionId || '').trim().slice(0, 80);
    if (sessionId) {
      activePresenceSessions.delete(sessionId);
    }
    res.json({ ok: true });
  });

  app.get('/api/visitors', (_req: Request, res: Response) => {
    const nowMs = Date.now();
    res.json({
      ok: true,
      serverNowMs: nowMs,
      visitors: pruneAndListVisitors(nowMs),
    });
  });

  app.post('/api/visitors/track', async (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const nowMs = Date.now();
    const sessionId = String(body.sessionId || '').trim().slice(0, 80);
    const deviceId = String(body.deviceId || '').trim().slice(0, 80);
    const date = String(body.date || new Date(nowMs).toLocaleDateString('en-CA')).trim().slice(0, 20);
    const displayName = String(body.displayName || 'Gast / Nur Lesen').trim().slice(0, 80) || 'Gast / Nur Lesen';
    const role = String(body.role || 'guest').trim().slice(0, 30) || 'guest';
    const accountId = body.accountId ? String(body.accountId).trim().slice(0, 80) : undefined;
    const rawAccountType = body.accountType ? String(body.accountType).trim() : undefined;
    const accountType = (
      rawAccountType === 'admin' ||
      rawAccountType === 'trainer' ||
      rawAccountType === 'kasse' ||
      rawAccountType === 'spieler' ||
      rawAccountType === 'eltern' ||
      rawAccountType === 'guest'
        ? rawAccountType
        : undefined
    ) as ServerVisitorLogEntry['accountType'];
    const linkedPlayerId = body.linkedPlayerId ? String(body.linkedPlayerId).trim().slice(0, 80) : undefined;

    const uaFallback = parseServerUserAgentFallback(String(req.headers['user-agent'] || ''));
    const platform = String(body.platform || uaFallback.platform).trim().slice(0, 50) || uaFallback.platform;
    const browser = String(body.browser || uaFallback.browser).trim().slice(0, 40) || uaFallback.browser;
    const screenRes = String(body.screenRes || '').trim().slice(0, 25);
    const timezone = String(body.timezone || 'Europe/Berlin').trim().slice(0, 60);
    const language = String(body.language || 'de-DE').trim().slice(0, 20);
    const clientGeoCity = typeof body.clientGeoCity === 'string' ? body.clientGeoCity : '';
    const locationLabel = await resolveClientLocationLabel(req, timezone, language, clientGeoCity);
    const deviceSummary =
      String(body.deviceSummary || `${platform} · ${browser}`).trim().slice(0, 140) ||
      `${platform} · ${browser}`;
    const isNewSessionVisit = Boolean(body.isNewSessionVisit);

    const navEvent =
      body.visitedPage && typeof body.visitedPage === 'string'
        ? [{ page: String(body.visitedPage).trim().slice(0, 60), atMs: nowMs }]
        : undefined;

    const actionBody = body.recordedAction as Partial<ServerVisitorActionEntry> | undefined;
    const actionEvent: ServerVisitorActionEntry[] | undefined =
      actionBody && actionBody.area && actionBody.summary
        ? [
            {
              id: String(actionBody.id || `act-${nowMs}-${Math.random().toString(36).slice(2, 6)}`).slice(0, 80),
              area: String(actionBody.area).slice(0, 40),
              summary: String(actionBody.summary).slice(0, 140),
              atMs: Number(actionBody.atMs) || nowMs,
              actorName: actionBody.actorName ? String(actionBody.actorName).slice(0, 80) : displayName,
            },
          ]
        : undefined;

    const isAdminActor = isAdminVisitorEntry({ role, accountType });

    if (isAdminActor && sessionId && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      visitorLogsMap.delete(`sess-${sessionId}__${date}`);
    }

    if (!isAdminActor && deviceId && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      if (sessionId) {
        sessionToDeviceMap.set(sessionId, deviceId);
      }
      const id = `${deviceId}__${date}`;
      const sessFallbackId = sessionId ? `sess-${sessionId}__${date}` : '';
      const sessFallback = sessFallbackId ? visitorLogsMap.get(sessFallbackId) : undefined;
      if (sessFallbackId && sessFallback) {
        visitorLogsMap.delete(sessFallbackId);
      }

      const existing = visitorLogsMap.get(id);
      if (existing && !isAdminVisitorEntry(existing)) {
        const nextName =
          displayName && !displayName.startsWith('Gast')
            ? displayName
            : existing.displayName || displayName;
        const incomingTimes = isNewSessionVisit ? [nowMs] : existing.visitTimes?.length ? undefined : [nowMs];
        const isExistingResolvedCity =
          Boolean(existing.locationLabel) &&
          !existing.locationLabel!.includes('Netz ') &&
          !existing.locationLabel!.includes(' · ');
        const isIncomingResolvedCity =
          Boolean(locationLabel) &&
          (Boolean(clientGeoCity) || !locationLabel.includes(' · '));
        const nextLocationLabel = isIncomingResolvedCity
          ? locationLabel
          : isExistingResolvedCity
          ? existing.locationLabel
          : locationLabel || existing.locationLabel;
        visitorLogsMap.set(id, {
          ...existing,
          displayName: nextName,
          role: role !== 'guest' ? role : existing.role || role,
          accountId: accountId || existing.accountId,
          accountType: accountType && accountType !== 'guest' ? accountType : existing.accountType || accountType,
          linkedPlayerId: linkedPlayerId || existing.linkedPlayerId,
          deviceSummary,
          platform,
          browser,
          screenRes: screenRes || existing.screenRes,
          locationLabel: nextLocationLabel,
          timezone: timezone || existing.timezone,
          language: language || existing.language,
          firstVisitMs: sessFallback ? Math.min(existing.firstVisitMs, sessFallback.firstVisitMs) : existing.firstVisitMs,
          lastVisitMs: nowMs,
          visitCount: existing.visitCount + (isNewSessionVisit ? 1 : 0),
          visitTimes: mergeServerVisitTimes(existing.visitTimes, mergeServerVisitTimes(incomingTimes, sessFallback?.visitTimes)),
          visitedPages: mergeServerVisitedPages(existing.visitedPages, mergeServerVisitedPages(navEvent, sessFallback?.visitedPages)),
          recordedActions: mergeServerRecordedActions(existing.recordedActions, mergeServerRecordedActions(actionEvent, sessFallback?.recordedActions)),
        });
      } else {
        visitorLogsMap.set(id, {
          id,
          deviceId,
          displayName,
          role,
          accountId,
          accountType,
          linkedPlayerId,
          deviceSummary,
          platform,
          browser,
          screenRes: screenRes || undefined,
          locationLabel: locationLabel || undefined,
          timezone,
          language,
          date,
          firstVisitMs: sessFallback ? Math.min(nowMs, sessFallback.firstVisitMs) : nowMs,
          lastVisitMs: nowMs,
          visitCount: Math.max(1, sessFallback?.visitCount || 1),
          visitTimes: mergeServerVisitTimes([nowMs], sessFallback?.visitTimes) || [nowMs],
          visitedPages: mergeServerVisitedPages(navEvent, sessFallback?.visitedPages),
          recordedActions: mergeServerRecordedActions(actionEvent, sessFallback?.recordedActions),
        });
      }
    }

    if (Array.isArray(body.seedVisitors)) {
      for (const item of body.seedVisitors as ServerVisitorLogEntry[]) {
        if (item && item.id && item.deviceId && item.date && !isAdminVisitorEntry(item)) {
          const prev = visitorLogsMap.get(item.id);
          if (!prev) {
            visitorLogsMap.set(item.id, {
              id: String(item.id).slice(0, 110),
              deviceId: String(item.deviceId).slice(0, 80),
              displayName: String(item.displayName || 'Gast').slice(0, 80),
              role: String(item.role || 'guest').slice(0, 30),
              accountId: item.accountId ? String(item.accountId).slice(0, 80) : undefined,
              accountType: item.accountType,
              linkedPlayerId: item.linkedPlayerId ? String(item.linkedPlayerId).slice(0, 80) : undefined,
              deviceSummary: String(item.deviceSummary || 'Computer').slice(0, 140),
              platform: String(item.platform || 'Computer').slice(0, 50),
              browser: String(item.browser || 'Browser').slice(0, 40),
              screenRes: item.screenRes ? String(item.screenRes).slice(0, 25) : undefined,
              locationLabel: item.locationLabel ? String(item.locationLabel).slice(0, 110) : undefined,
              timezone: item.timezone ? String(item.timezone).slice(0, 60) : undefined,
              language: item.language ? String(item.language).slice(0, 20) : undefined,
              date: String(item.date).slice(0, 20),
              firstVisitMs: Number(item.firstVisitMs) || nowMs,
              lastVisitMs: Number(item.lastVisitMs) || nowMs,
              visitCount: Math.max(1, Number(item.visitCount) || 1),
              visitTimes: mergeServerVisitTimes(item.visitTimes),
              visitedPages: mergeServerVisitedPages(item.visitedPages),
              recordedActions: mergeServerRecordedActions(item.recordedActions),
            });
          } else {
            visitorLogsMap.set(item.id, {
              ...prev,
              visitTimes: mergeServerVisitTimes(prev.visitTimes, item.visitTimes),
              visitedPages: mergeServerVisitedPages(prev.visitedPages, item.visitedPages),
              recordedActions: mergeServerRecordedActions(prev.recordedActions, item.recordedActions),
            });
          }
        }
      }
    }

    savePersistedVisitorsToDisk(true);
    res.json({
      ok: true,
      serverNowMs: nowMs,
      visitors: pruneAndListVisitors(nowMs),
    });
  });

  app.get('/api/accounts', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      serverNowMs: Date.now(),
      accounts: listMemberAccounts(),
      deletedIds: Array.from(deletedMemberAccountIds).slice(-200),
    });
  });

  app.post('/api/accounts/register', async (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const username = String(body.username || '').trim().slice(0, 50);
    const displayName = String(body.displayName || '').trim().slice(0, 80);
    const rawType = String(body.accountType || '').toLowerCase();
    const accountType: ServerMemberAccount['accountType'] =
      rawType === 'eltern' || rawType === 'trainer' || rawType === 'kasse'
        ? rawType
        : 'spieler';
    const passwordHash = String(body.passwordHash || '').trim().slice(0, 140);
    const plainPassword = typeof body.plainPassword === 'string' ? body.plainPassword.trim().slice(0, 80) : '';
    const linkedPlayerId = body.linkedPlayerId ? String(body.linkedPlayerId).trim().slice(0, 80) : undefined;
    const linkedPlayerName = body.linkedPlayerName ? String(body.linkedPlayerName).trim().slice(0, 80) : undefined;
    const rawReqId = typeof body.requestId === 'string' ? body.requestId.trim() : '';

    if (username.length < 3 || !displayName || !passwordHash) {
      res.status(400).json({
        ok: false,
        error: 'Bitte Benutzername (mind. 3 Zeichen), Name und Passwort angeben.',
      });
      return;
    }

    const reserved = ['admin', 'nihat', 'n.gökler', 'n.goekler', 'kasse', 'kassenwart', 'trainer', 'gast', 'mitglied'];
    const lowerUser = username.toLowerCase();
    if (reserved.includes(lowerUser)) {
      res.status(409).json({
        ok: false,
        error: 'Dieser Benutzername ist reserviert. Bitte wähle einen persönlichen Namen.',
      });
      return;
    }

    let existingAcc: ServerMemberAccount | undefined;
    for (const acc of memberAccountsMap.values()) {
      if (acc.username.trim().toLowerCase() === lowerUser) {
        existingAcc = acc;
        break;
      }
    }

    if (existingAcc && existingAcc.status === 'approved') {
      res.status(409).json({
        ok: false,
        error: 'Dieser Benutzername existiert bereits.',
      });
      return;
    }

    const nowMs = Date.now();
    const id =
      existingAcc && existingAcc.status === 'pending'
        ? existingAcc.id
        : `acc-${nowMs}-${Math.random().toString(36).slice(2, 7)}`;
    const created: ServerMemberAccount = {
      id,
      username,
      displayName,
      accountType,
      linkedPlayerId,
      linkedPlayerName,
      passwordHash,
      status: 'pending', // NEVER auto-approved; Admin must click Freigeben
      createdAtMs: nowMs,
      loginCount: existingAcc?.loginCount || 0,
    };

    deletedMemberAccountIds.delete(id);
    memberAccountsMap.set(id, created);
    if (plainPassword.length >= 4) {
      memberPlainPasswordsMap.set(id, {
        accountId: id,
        username,
        plainPassword,
        updatedAtMs: nowMs,
        changedByMember: false,
      });
    }
    savePersistedAccountsToDisk();
    broadcastLiveEvent('accounts', { reason: 'register', pendingCount: countPendingMemberAccounts() });
    void dispatchWebPushForAdminLoginRequest(created);

    const requestId = (rawReqId || `req-${nowMs}-${Math.random().toString(36).slice(2, 7)}`)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 80);
    const cloudForwarded = await relayMemberRequestToFirestoreFromServer({
      id: requestId,
      requestType: 'register',
      targetAccountId: created.id,
      username,
      displayName,
      accountType,
      linkedPlayerId,
      linkedPlayerName,
      passwordHash,
      plainPassword,
      createdAtMs: nowMs,
    });

    res.json({
      ok: true,
      account: created,
      accounts: listMemberAccounts(),
      cloudForwarded,
      requestId,
    });
  });

  app.post('/api/accounts/change-password', async (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const id = String(body.id || '').trim().slice(0, 80);
    const rawUsername = String(body.username || '').trim().slice(0, 50);
    const username = rawUsername.toLowerCase();
    const displayName = String(body.displayName || rawUsername || '').trim().slice(0, 60);
    const rawType = String(body.accountType || '').toLowerCase();
    const accountType: ServerMemberAccount['accountType'] =
      rawType === 'eltern' || rawType === 'trainer' || rawType === 'kasse'
        ? rawType
        : 'spieler';
    const linkedPlayerId = body.linkedPlayerId ? String(body.linkedPlayerId).trim().slice(0, 80) : undefined;
    const linkedPlayerName = body.linkedPlayerName
      ? String(body.linkedPlayerName).trim().slice(0, 80)
      : undefined;
    const passwordHash = String(body.passwordHash || '').trim().slice(0, 140);
    const plainPassword = typeof body.plainPassword === 'string' ? body.plainPassword.trim().slice(0, 80) : '';
    const rawReqId = typeof body.requestId === 'string' ? body.requestId.trim() : '';

    if (!passwordHash || (!id && !username)) {
      res.status(400).json({ ok: false, error: 'Ungültige Anfrage.' });
      return;
    }

    let matched: ServerMemberAccount | undefined = id ? memberAccountsMap.get(id) : undefined;
    if (!matched && username) {
      for (const acc of memberAccountsMap.values()) {
        if (acc.username.trim().toLowerCase() === username) {
          matched = acc;
          break;
        }
      }
    }

    const nowMs = Date.now();
    if (matched) {
      const updated: ServerMemberAccount = {
        ...matched,
        passwordHash,
        passwordUpdatedAtMs: nowMs,
      };
      memberAccountsMap.set(matched.id, updated);
      if (plainPassword.length >= 4) {
        memberPlainPasswordsMap.set(matched.id, {
          accountId: matched.id,
          username: matched.username,
          plainPassword,
          updatedAtMs: nowMs,
          changedByMember: true,
        });
      }
      savePersistedAccountsToDisk();
      broadcastLiveEvent('accounts', { reason: 'password_change' });
    } else if (id && rawUsername) {
      const upserted: ServerMemberAccount = {
        id,
        username: rawUsername,
        displayName: displayName || rawUsername,
        accountType,
        linkedPlayerId,
        linkedPlayerName,
        passwordHash,
        status: 'approved',
        createdAtMs: nowMs,
        approvedAtMs: nowMs,
        passwordUpdatedAtMs: nowMs,
        loginCount: 0,
      };
      deletedMemberAccountIds.delete(id);
      memberAccountsMap.set(id, upserted);
      if (plainPassword.length >= 4) {
        memberPlainPasswordsMap.set(id, {
          accountId: id,
          username: rawUsername,
          plainPassword,
          updatedAtMs: nowMs,
          changedByMember: true,
        });
      }
      savePersistedAccountsToDisk();
      broadcastLiveEvent('accounts', { reason: 'password_change' });
    }

    let cloudForwarded = false;
    if (rawReqId && plainPassword.length >= 4) {
      cloudForwarded = await relayMemberRequestToFirestoreFromServer({
        id: rawReqId,
        requestType: 'password_change',
        targetAccountId: matched?.id || id,
        username: matched?.username || rawUsername,
        displayName: matched?.displayName || displayName || rawUsername,
        accountType: matched?.accountType || accountType,
        passwordHash,
        plainPassword,
        createdAtMs: nowMs,
      });
    }

    res.json({
      ok: true,
      accounts: listMemberAccounts(),
      cloudForwarded,
    });
  });

  app.get('/api/accounts/secrets', (_req: Request, res: Response) => {
    const secretsObj: Record<string, ServerMemberCredentialSecret> = {};
    for (const [k, v] of memberPlainPasswordsMap.entries()) {
      secretsObj[k] = v;
    }
    res.json({ ok: true, secrets: secretsObj });
  });

  app.post('/api/accounts/secrets', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const incoming = Array.isArray(body.secrets) ? (body.secrets as ServerMemberCredentialSecret[]) : [];
    for (const sec of incoming) {
      if (!sec || !sec.accountId || !sec.plainPassword) continue;
      const existing = memberPlainPasswordsMap.get(sec.accountId);
      if (!existing || (sec.updatedAtMs || 0) >= (existing.updatedAtMs || 0)) {
        memberPlainPasswordsMap.set(sec.accountId, {
          accountId: String(sec.accountId).slice(0, 80),
          username: String(sec.username || '').slice(0, 50),
          plainPassword: String(sec.plainPassword).slice(0, 80),
          updatedAtMs: Number(sec.updatedAtMs || Date.now()),
          changedByMember: Boolean(sec.changedByMember),
        });
      }
    }
    savePersistedAccountsToDisk();
    const secretsObj: Record<string, ServerMemberCredentialSecret> = {};
    for (const [k, v] of memberPlainPasswordsMap.entries()) {
      secretsObj[k] = v;
    }
    res.json({ ok: true, secrets: secretsObj });
  });

  app.post('/api/accounts/sync', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const mode = body.mode === 'admin-full' ? 'admin-full' : 'merge';
    const incoming = Array.isArray(body.accounts) ? (body.accounts as ServerMemberAccount[]) : [];
    const deletedIds = Array.isArray(body.deletedIds) ? (body.deletedIds as string[]) : [];

    for (const delId of deletedIds) {
      if (typeof delId === 'string' && delId) {
        deletedMemberAccountIds.add(delId);
        memberAccountsMap.delete(delId);
        memberPlainPasswordsMap.delete(delId);
      }
    }

    if (mode === 'admin-full') {
      const incomingIds = new Set<string>();
      for (const item of incoming) {
        if (!item || !item.id || !item.username || !item.passwordHash) continue;
        const cleanId = String(item.id).slice(0, 80);
        incomingIds.add(cleanId);
        deletedMemberAccountIds.delete(cleanId);
        const existing = memberAccountsMap.get(cleanId);
        memberAccountsMap.set(cleanId, {
          ...item,
          id: cleanId,
          username: String(item.username).slice(0, 50),
          displayName: String(item.displayName || item.username).slice(0, 80),
          accountType:
            item.accountType === 'eltern' ||
            item.accountType === 'trainer' ||
            item.accountType === 'kasse'
              ? item.accountType
              : 'spieler',
          status:
            item.status === 'approved' || item.status === 'blocked' ? item.status : 'pending',
          lastLoginMs: Math.max(Number(item.lastLoginMs || 0), Number(existing?.lastLoginMs || 0)) || undefined,
          loginCount: Math.max(Number(item.loginCount || 0), Number(existing?.loginCount || 0)),
        });
      }
      // Keep recent self-registered pending accounts created on server that admin hasn't processed/deleted yet
      for (const [id] of memberAccountsMap.entries()) {
        if (!incomingIds.has(id) && deletedMemberAccountIds.has(id)) {
          memberAccountsMap.delete(id);
        }
      }
    } else {
      for (const item of incoming) {
        if (!item || !item.id || !item.username || !item.passwordHash) continue;
        const cleanId = String(item.id).slice(0, 80);
        if (deletedMemberAccountIds.has(cleanId)) continue;
        const normalizedIncoming: ServerMemberAccount = {
          ...item,
          id: cleanId,
          username: String(item.username).slice(0, 50),
          displayName: String(item.displayName || item.username).slice(0, 80),
          accountType:
            item.accountType === 'eltern' ||
            item.accountType === 'trainer' ||
            item.accountType === 'kasse'
              ? item.accountType
              : 'spieler',
          status:
            item.status === 'approved' || item.status === 'blocked' ? item.status : 'pending',
        };
        const existing = memberAccountsMap.get(cleanId);
        if (!existing) {
          memberAccountsMap.set(cleanId, normalizedIncoming);
        } else {
          const prevTs = Math.max(
            Number(existing.passwordUpdatedAtMs || 0),
            Number(existing.approvedAtMs || 0),
            Number(existing.createdAtMs || 0)
          );
          const incTs = Math.max(
            Number(normalizedIncoming.passwordUpdatedAtMs || 0),
            Number(normalizedIncoming.approvedAtMs || 0),
            Number(normalizedIncoming.createdAtMs || 0)
          );
          const incStatusResolved = normalizedIncoming.status !== 'pending' && existing.status === 'pending';
          const winner =
            incTs > prevTs || (incTs === prevTs && incStatusResolved)
              ? normalizedIncoming
              : existing;
          const other = winner === normalizedIncoming ? existing : normalizedIncoming;
          memberAccountsMap.set(cleanId, {
            ...other,
            ...winner,
            passwordHash: winner.passwordHash || other.passwordHash,
            passwordUpdatedAtMs:
              Math.max(
                Number(existing.passwordUpdatedAtMs || 0),
                Number(normalizedIncoming.passwordUpdatedAtMs || 0)
              ) || undefined,
            lastLoginMs:
              Math.max(Number(existing.lastLoginMs || 0), Number(normalizedIncoming.lastLoginMs || 0)) ||
              undefined,
            loginCount: Math.max(Number(existing.loginCount || 0), Number(normalizedIncoming.loginCount || 0)),
          });
        }
      }
    }

    savePersistedAccountsToDisk();
    broadcastLiveEvent('accounts', { reason: 'sync', pendingCount: countPendingMemberAccounts() });
    res.json({
      ok: true,
      serverNowMs: Date.now(),
      accounts: listMemberAccounts(),
      deletedIds: Array.from(deletedMemberAccountIds).slice(-200),
    });
  });

  app.post('/api/accounts/login-hit', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const id = String(body.id || '').trim().slice(0, 80);
    const nowMs = Date.now();
    if (id && memberAccountsMap.has(id)) {
      const existing = memberAccountsMap.get(id)!;
      memberAccountsMap.set(id, {
        ...existing,
        lastLoginMs: nowMs,
        loginCount: (existing.loginCount || 0) + 1,
      });
      savePersistedAccountsToDisk();
    }
    res.json({ ok: true, accounts: listMemberAccounts() });
  });

  app.get('/api/notifications', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      serverNowMs: Date.now(),
      notifications: livePushAnnouncements.slice(0, 50),
      deletedNotificationIds: Array.from(deletedNotificationIds).slice(-200),
    });
  });

  app.post('/api/notifications', async (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const id = String(body.id || `ann-${Date.now()}`).trim().slice(0, 80);
    const title = String(body.title || '').trim().slice(0, 160);
    const content = String(body.content || '').trim().slice(0, 2000);
    if (!title || !content) {
      res.status(400).json({ ok: false, error: 'Titel und Nachricht erforderlich.' });
      return;
    }

    const entry: ServerPushAnnouncement = {
      id,
      title,
      content,
      date: String(body.date || new Date().toLocaleDateString('de-DE')).slice(0, 40),
      author: String(body.author || 'Trainerteam').slice(0, 80),
      badge: String(body.badge || 'Wichtig').slice(0, 30),
      isPushNotification: body.isPushNotification !== false,
      targetType: (body.targetType as ServerPushAnnouncement['targetType']) || 'all',
      targetGroup: body.targetGroup as ServerPushAnnouncement['targetGroup'],
      targetPersonName: body.targetPersonName ? String(body.targetPersonName).slice(0, 80) : undefined,
      targetPersonId: body.targetPersonId ? String(body.targetPersonId).slice(0, 80) : undefined,
      targetLabel: body.targetLabel ? String(body.targetLabel).slice(0, 100) : 'Alle im Team',
      targetTab: body.targetTab ? String(body.targetTab).slice(0, 40) : undefined,
      targetInfoSection: body.targetInfoSection ? String(body.targetInfoSection).slice(0, 30) : undefined,
      targetPollId: body.targetPollId ? String(body.targetPollId).slice(0, 80) : undefined,
      targetEventId: body.targetEventId ? String(body.targetEventId).slice(0, 80) : undefined,
      actionLabel: body.actionLabel ? String(body.actionLabel).slice(0, 80) : undefined,
      createdAtMs: Number(body.createdAtMs) || Date.now(),
      updatedAtMs: typeof body.updatedAtMs === 'number' ? body.updatedAtMs : undefined,
    };

    deletedNotificationIds.delete(id);
    const existingIdx = livePushAnnouncements.findIndex((n) => n.id === id);
    if (existingIdx >= 0) {
      livePushAnnouncements[existingIdx] = entry;
    } else {
      livePushAnnouncements.unshift(entry);
    }
    if (livePushAnnouncements.length > 60) {
      livePushAnnouncements.length = 60;
    }
    savePersistedNotificationsToDisk();

    broadcastLiveEvent('notifications', { id: entry.id });
    const webPushStats = await Promise.race([
      dispatchWebPushForAnnouncement(entry),
      new Promise<{ sent: number; failed: number }>((resolve) =>
        setTimeout(() => resolve({ sent: 0, failed: 0 }), 3500)
      ),
    ]);
    res.json({
      ok: true,
      notification: entry,
      webPush: {
        sent: webPushStats.sent,
        failed: webPushStats.failed,
        totalSubscribers: pushSubscriptionsMap.size,
      },
    });
  });

  app.get('/api/push/vapid-public-key', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, publicKey: VAPID_KEYS.publicKey });
  });

  app.get('/api/push/status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const devices = Array.from(pushSubscriptionsMap.values())
      .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0))
      .slice(0, 100)
      .map((sub) => ({
        id: sub.id,
        username: sub.username || 'Mitglied',
        role: sub.role || 'guest',
        platform: sub.platform || 'Mobil',
        updatedAtMs: sub.updatedAtMs || sub.createdAtMs || 0,
      }));
    res.json({
      ok: true,
      totalSubscribers: pushSubscriptionsMap.size,
      devices,
    });
  });

  app.post('/api/push/subscribe', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const sub = body.subscription as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | undefined;
    const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint.trim() : '';
    const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh.trim() : '';
    const auth = typeof sub?.keys?.auth === 'string' ? sub.keys.auth.trim() : '';

    if (!endpoint || !isValidPushEndpoint(endpoint) || !p256dh || !auth) {
      res.status(400).json({ ok: false, error: 'Ungültiges Push-Abo.' });
      return;
    }

    const nowMs = Date.now();
    const deviceId = body.deviceId ? String(body.deviceId).trim().slice(0, 80) : undefined;
    if (deviceId) {
      for (const [ep, rec] of pushSubscriptionsMap.entries()) {
        if (ep !== endpoint && rec.deviceId && rec.deviceId === deviceId) {
          pushSubscriptionsMap.delete(ep);
        }
      }
    }

    const existing = pushSubscriptionsMap.get(endpoint);
    const record: ServerPushSubscriptionRecord = {
      id: existing?.id || hashEndpointId(endpoint),
      endpoint,
      keys: { p256dh, auth },
      role: String(body.role || 'guest').trim().slice(0, 30) || 'guest',
      username: String(body.username || 'Gast').trim().slice(0, 80) || 'Gast',
      accountId: body.accountId ? String(body.accountId).trim().slice(0, 80) : undefined,
      accountType: body.accountType ? String(body.accountType).trim().slice(0, 30) : undefined,
      linkedPlayerId: body.linkedPlayerId ? String(body.linkedPlayerId).trim().slice(0, 80) : undefined,
      deviceId,
      platform: body.platform ? String(body.platform).trim().slice(0, 40) : undefined,
      createdAtMs: existing?.createdAtMs || nowMs,
      updatedAtMs: nowMs,
    };

    pushSubscriptionsMap.set(endpoint, record);
    savePersistedPushSubsToDisk();
    res.json({ ok: true, totalSubscribers: pushSubscriptionsMap.size });
  });

  app.post('/api/push/sync-subscriptions', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const role = String(body.role || '').trim();
    if (role !== 'admin' && role !== 'admin2') {
      res.status(403).json({ ok: false, error: 'Nur Admin darf Push-Registrierungen synchronisieren.' });
      return;
    }
    const incoming = Array.isArray(body.registrations) ? body.registrations : [];
    let merged = 0;
    let mutated = false;
    for (const raw of incoming.slice(0, 200)) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      const endpoint = typeof item.endpoint === 'string' ? item.endpoint.trim() : '';
      const p256dh = typeof item.p256dh === 'string' ? item.p256dh.trim() : '';
      const auth = typeof item.auth === 'string' ? item.auth.trim() : '';
      const vapidKey = typeof item.vapidPublicKey === 'string' ? item.vapidPublicKey.trim() : '';
      if (!endpoint || !isValidPushEndpoint(endpoint) || !p256dh || !auth) continue;
      if (vapidKey && vapidKey !== VAPID_KEYS.publicKey) continue;

      const existing = pushSubscriptionsMap.get(endpoint);
      const updatedAtMs = Number(item.updatedAtMs) || Date.now();
      if (!existing || updatedAtMs > existing.updatedAtMs) {
        const record: ServerPushSubscriptionRecord = {
          id: existing?.id || (typeof item.id === 'string' && item.id ? item.id.slice(0, 64) : hashEndpointId(endpoint)),
          endpoint,
          keys: { p256dh, auth },
          role: String(item.role || existing?.role || 'guest').trim().slice(0, 30) || 'guest',
          username: String(item.username || existing?.username || 'Mitglied').trim().slice(0, 80) || 'Mitglied',
          accountId: typeof item.accountId === 'string' ? item.accountId.slice(0, 80) : existing?.accountId,
          accountType: typeof item.accountType === 'string' ? item.accountType.slice(0, 30) : existing?.accountType,
          linkedPlayerId: typeof item.linkedPlayerId === 'string' ? item.linkedPlayerId.slice(0, 80) : existing?.linkedPlayerId,
          deviceId: typeof item.deviceId === 'string' ? item.deviceId.slice(0, 80) : existing?.deviceId,
          platform: typeof item.platform === 'string' ? item.platform.slice(0, 40) : existing?.platform,
          createdAtMs: existing?.createdAtMs || Number(item.createdAtMs) || updatedAtMs,
          updatedAtMs,
        };
        pushSubscriptionsMap.set(endpoint, record);
        merged++;
        mutated = true;
      }
    }
    if (mutated) {
      savePersistedPushSubsToDisk();
    }
    res.json({ ok: true, merged, totalSubscribers: pushSubscriptionsMap.size });
  });

  app.post('/api/push/unsubscribe', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
    let changed = false;

    if (endpoint && pushSubscriptionsMap.has(endpoint)) {
      pushSubscriptionsMap.delete(endpoint);
      changed = true;
    } else if (deviceId) {
      for (const [ep, rec] of pushSubscriptionsMap.entries()) {
        if (rec.deviceId && rec.deviceId === deviceId) {
          pushSubscriptionsMap.delete(ep);
          changed = true;
        }
      }
    }

    if (changed) {
      savePersistedPushSubsToDisk();
    }
    res.json({ ok: true, totalSubscribers: pushSubscriptionsMap.size });
  });

  app.post('/api/push/test', async (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const sendToAll = Boolean(body.sendToAll);
    const actorRole = String(body.actorRole || 'guest').trim();
    const actorName = String(body.actorName || 'Trainerteam').trim().slice(0, 60) || 'Trainerteam';
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';

    if (sendToAll && actorRole !== 'admin' && actorRole !== 'admin2' && actorRole !== 'trainer') {
      res.status(403).json({ ok: false, error: 'Nur Admin oder Trainer darf Test-Push an alle senden.' });
      return;
    }

    let targets: ServerPushSubscriptionRecord[] = [];
    if (sendToAll) {
      targets = Array.from(pushSubscriptionsMap.values());
    } else if (endpoint && pushSubscriptionsMap.has(endpoint)) {
      const own = pushSubscriptionsMap.get(endpoint);
      if (own) targets = [own];
    }

    if (targets.length === 0) {
      res.json({
        ok: false,
        sent: 0,
        failed: 0,
        totalSubscribers: pushSubscriptionsMap.size,
        error: 'Noch kein aktives Push-Gerät registriert.',
      });
      return;
    }

    const payload = JSON.stringify({
      title: 'TG Hilgen 04 C1 · Push aktiv!',
      body: `Test-Nachricht von ${actorName}. Handy- & Desktop-Push funktioniert jetzt auch bei geschlossener App, im Standby & am PC-Monitor!`,
      icon: '/tgh-app-icon-192.png',
      badge: '/tgh-app-icon-192.png',
      tag: `tgh04-test-${Date.now()}`,
      renotify: true,
      requireInteraction: false,
      vibrate: [200, 100, 200],
      timestamp: Date.now(),
      url: '/',
      targetTab: 'uebersicht',
    });

    let sent = 0;
    let failed = 0;
    let mutatedSubs = false;

    await Promise.all(
      targets.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: sub.keys },
            payload,
            { TTL: 86400, urgency: 'high' }
          );
          sent++;
        } catch (err: unknown) {
          failed++;
          const statusCode =
            typeof err === 'object' && err !== null && 'statusCode' in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          if (
            statusCode === 400 ||
            statusCode === 401 ||
            statusCode === 403 ||
            statusCode === 404 ||
            statusCode === 410
          ) {
            pushSubscriptionsMap.delete(sub.endpoint);
            mutatedSubs = true;
          }
        }
      })
    );

    if (mutatedSubs) {
      savePersistedPushSubsToDisk();
    }

    res.json({
      ok: sent > 0,
      sent,
      failed,
      totalSubscribers: pushSubscriptionsMap.size,
    });
  });

  app.post('/api/notifications/delete', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const id = String(body.id || '').trim().slice(0, 80);
    if (id) {
      deletedNotificationIds.add(id);
      const idx = livePushAnnouncements.findIndex((n) => n.id === id);
      if (idx >= 0) {
        livePushAnnouncements.splice(idx, 1);
      }
      savePersistedNotificationsToDisk();
    }
    res.json({ ok: true });
  });

  // Allow any loaded client (even after server restart without Admin login) to sync event schedule for autonomous reminders
  app.post('/api/reminders/sync-events', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const incomingEvents = Array.isArray(body.events) ? (body.events as ServerTeamEventLite[]) : [];
    const cleanEvents = incomingEvents
      .filter((e) => e && typeof e.id === 'string' && typeof e.date === 'string')
      .slice(0, 300)
      .map((e) => ({
        id: String(e.id).slice(0, 80),
        title: e.title ? String(e.title).slice(0, 140) : undefined,
        type: e.type ? String(e.type).slice(0, 30) : undefined,
        date: String(e.date).slice(0, 20),
        time: e.time ? String(e.time).slice(0, 20) : undefined,
        endTime: e.endTime ? String(e.endTime).slice(0, 20) : undefined,
        meetingTime: e.meetingTime ? String(e.meetingTime).slice(0, 20) : undefined,
        location: e.location ? String(e.location).slice(0, 120) : undefined,
        opponent: e.opponent ? String(e.opponent).slice(0, 120) : undefined,
        notes: e.notes ? String(e.notes).slice(0, 300) : undefined,
        isCompleted: Boolean(e.isCompleted),
        isArchived: Boolean(e.isArchived),
        isCancelled: Boolean(e.isCancelled),
      }));

    if (Array.isArray(body.events)) {
      // Store ONLY in dedicated reminderFallbackEvents; NEVER overwrite full sharedTeamState.sections.events
      reminderFallbackEvents = cleanEvents;
      purgeInactiveServerAutoReminders(cleanEvents, Date.now());
      savePersistedNotificationsToDisk();
    }

    runServerEventReminderCheck();
    res.json({
      ok: true,
      notifications: livePushAnnouncements.filter((n) => n.id.startsWith('auto-rem-')).slice(0, 20),
    });
  });

  // Sync Mannschaftskasse contribution statuses for autonomous 3-month unpaid reminder push notifications
  app.post('/api/reminders/sync-kasse', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const actorRole = String(body.actorRole || 'guest').trim();
    const hasAuthoritativeFlag = body.hasAuthoritativeData === true;
    const rawContribs = Array.isArray(body.contributions)
      ? (body.contributions as ServerKassenContributionLite[])
      : [];

    const cleanContribs: ServerKassenContributionLite[] = rawContribs
      .filter((c) => c && typeof c.playerId === 'string' && c.playerId)
      .slice(0, 120)
      .map((c) => {
        const cleanStatus: Record<string, boolean> = {};
        if (c.monthlyStatus && typeof c.monthlyStatus === 'object') {
          for (const [k, v] of Object.entries(c.monthlyStatus)) {
            if (/^\d{4}-\d{2}$/.test(k)) {
              cleanStatus[k] = Boolean(v);
            }
          }
        }
        return {
          playerId: String(c.playerId).trim().slice(0, 80),
          playerName: String(c.playerName || c.playerId).trim().slice(0, 80),
          monthlyStatus: cleanStatus,
        };
      });

    const hasAnyPaid = cleanContribs.some((c) =>
      Object.values(c.monthlyStatus).some((paid) => paid === true)
    );
    const isAuthorityRole =
      actorRole === 'admin' ||
      actorRole === 'admin2' ||
      actorRole === 'kasse' ||
      actorRole === 'kassenwart';

    if (cleanContribs.length > 0 && (isAuthorityRole || hasAuthoritativeFlag || hasAnyPaid)) {
      reminderFallbackContributions = cleanContribs;
      if (Array.isArray(body.offlinePlayerIds)) {
        reminderFallbackOfflineIds = (body.offlinePlayerIds as unknown[])
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .slice(0, 120);
      }
      const incomingFee = Number(body.monthlyContributionAmount);
      if (Number.isFinite(incomingFee) && incomingFee > 0 && incomingFee <= 500) {
        reminderFallbackMonthlyFee = Math.round(incomingFee * 100) / 100;
      }
      savePersistedNotificationsToDisk();
    }

    runServerEventReminderCheck();
    res.json({
      ok: true,
      notifications: livePushAnnouncements
        .filter((n) => n.id.startsWith('auto-kasse-3m-'))
        .slice(0, 30),
    });
  });

  // Admin-only Kasse change alert queue (never returned to non-admin roles)
  app.get('/api/admin/kasse-alerts', (req: Request, res: Response) => {
    const role = String(req.query.role || '').trim();
    if (role !== 'admin' && role !== 'admin2') {
      res.json({ ok: true, alerts: [] });
      return;
    }
    res.json({
      ok: true,
      serverNowMs: Date.now(),
      alerts: adminKasseAlerts.slice(0, 30),
    });
  });

  app.post('/api/admin/kasse-alerts', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const id = String(body.id || `ka_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 80);
    const rawAction = String(body.actionType || 'sync_update');
    const actionType: ServerKasseAlert['actionType'] =
      rawAction === 'payment_toggle' ||
      rawAction === 'tx_add' ||
      rawAction === 'tx_edit' ||
      rawAction === 'tx_delete' ||
      rawAction === 'row_delete'
        ? rawAction
        : 'sync_update';
    const rawRole = String(body.actorRole || 'system');
    const actorRole: ServerKasseAlert['actorRole'] =
      rawRole === 'kasse' ||
      rawRole === 'kassenwart' ||
      rawRole === 'admin' ||
      rawRole === 'admin2'
        ? rawRole
        : 'system';

    const title = String(body.title || 'Kasse geändert').trim().slice(0, 140) || 'Kasse geändert';
    const details =
      String(body.details || 'Änderung in der Mannschaftskasse').trim().slice(0, 300) ||
      'Änderung in der Mannschaftskasse';
    const actorName = String(body.actorName || 'Kassenwart').trim().slice(0, 80) || 'Kassenwart';
    const originSessionId = body.originSessionId ? String(body.originSessionId).trim().slice(0, 80) : undefined;

    if (!ackedKasseAlertIds.has(id) && !adminKasseAlerts.some((a) => a.id === id)) {
      const entry: ServerKasseAlert = {
        id,
        actionType,
        title,
        details,
        actorName,
        actorRole,
        originSessionId,
        status: 'pending',
        createdAtMs: Number(body.createdAtMs) || Date.now(),
      };
      adminKasseAlerts.unshift(entry);
      if (adminKasseAlerts.length > 40) {
        adminKasseAlerts.length = 40;
      }
      savePersistedKasseAlertsToDisk();
      broadcastLiveEvent('kasse_alert', { id: entry.id });
    }

    res.json({ ok: true, id });
  });

  app.post('/api/admin/kasse-alerts/ack', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const id = body.id ? String(body.id).trim().slice(0, 80) : '';
    const ackAll = Boolean(body.all);
    if (ackAll) {
      for (const a of adminKasseAlerts) {
        ackedKasseAlertIds.add(a.id);
      }
      adminKasseAlerts.length = 0;
      savePersistedKasseAlertsToDisk();
    } else if (id) {
      ackedKasseAlertIds.add(id);
      const idx = adminKasseAlerts.findIndex((a) => a.id === id);
      if (idx >= 0) {
        adminKasseAlerts.splice(idx, 1);
      }
      savePersistedKasseAlertsToDisk();
    }
    res.json({ ok: true });
  });

  // Admin-only RSVP Absage alert queue (never returned to non-admin roles)
  app.get('/api/admin/rsvp-alerts', (req: Request, res: Response) => {
    const role = String(req.query.role || '').trim();
    if (role !== 'admin' && role !== 'admin2') {
      res.json({ ok: true, alerts: [] });
      return;
    }
    res.json({
      ok: true,
      serverNowMs: Date.now(),
      alerts: adminRsvpAlerts.slice(0, 30),
    });
  });

  app.post('/api/admin/rsvp-alerts', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const id = String(body.id || `ra_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 80);
    const rawType = String(body.eventType || 'training');
    const eventType: ServerRsvpAlert['eventType'] =
      rawType === 'spiel' || rawType === 'turnier' || rawType === 'sonstiges' ? rawType : 'training';
    const eventId = String(body.eventId || 'event').trim().slice(0, 80) || 'event';
    const eventTitle = String(body.eventTitle || 'Termin').trim().slice(0, 140) || 'Termin';
    const eventDate = String(body.eventDate || new Date().toLocaleDateString('en-CA')).trim().slice(0, 20);
    const eventTime = String(body.eventTime || '').trim().slice(0, 20);
    const playerId = String(body.playerId || 'player').trim().slice(0, 80) || 'player';
    const playerName = String(body.playerName || 'Spieler').trim().slice(0, 80) || 'Spieler';
    const reason = body.reason ? String(body.reason).trim().slice(0, 160) : undefined;
    const note = body.note ? String(body.note).trim().slice(0, 240) : undefined;
    const actorName = String(body.actorName || playerName).trim().slice(0, 80) || playerName;
    const actorRole = String(body.actorRole || 'mitglied').trim().slice(0, 30) || 'mitglied';
    const originSessionId = body.originSessionId ? String(body.originSessionId).trim().slice(0, 80) : undefined;

    if (!ackedRsvpAlertIds.has(id) && !adminRsvpAlerts.some((a) => a.id === id)) {
      const entry: ServerRsvpAlert = {
        id,
        eventId,
        eventTitle,
        eventType,
        eventDate,
        eventTime,
        playerId,
        playerName,
        reason,
        note,
        actorName,
        actorRole,
        originSessionId,
        status: 'pending',
        createdAtMs: Number(body.createdAtMs) || Date.now(),
      };
      adminRsvpAlerts.unshift(entry);
      if (adminRsvpAlerts.length > 40) {
        adminRsvpAlerts.length = 40;
      }
      savePersistedRsvpAlertsToDisk();
      broadcastLiveEvent('rsvp_alert', { id: entry.id });
    }

    res.json({ ok: true, id });
  });

  app.post('/api/admin/rsvp-alerts/ack', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const id = body.id ? String(body.id).trim().slice(0, 80) : '';
    const ackAll = Boolean(body.all);
    if (ackAll) {
      for (const a of adminRsvpAlerts) {
        ackedRsvpAlertIds.add(a.id);
      }
      adminRsvpAlerts.length = 0;
      savePersistedRsvpAlertsToDisk();
    } else if (id) {
      ackedRsvpAlertIds.add(id);
      const idx = adminRsvpAlerts.findIndex((a) => a.id === id);
      if (idx >= 0) {
        adminRsvpAlerts.splice(idx, 1);
      }
      savePersistedRsvpAlertsToDisk();
    }
    res.json({ ok: true });
  });

  // Admin-only Save Revisions (list, create on Speichern/Publish, delete)
  app.get('/api/revisions', (req: Request, res: Response) => {
    const role = String(req.query.role || '').trim();
    if (role !== 'admin' && role !== 'admin2') {
      res.json({ ok: true, revisions: [] });
      return;
    }
    res.json({
      ok: true,
      serverNowMs: Date.now(),
      revisions: serverRevisions.slice(0, 35),
    });
  });

  app.post('/api/revisions/create', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const actorRole = String(body.actorRole || 'guest').trim();
    if (actorRole === 'guest') {
      res.status(403).json({ ok: false, error: 'Gäste dürfen keine Revisionen anlegen.' });
      return;
    }
    const rawRev = body.revision as Partial<ServerSaveRevisionEntry> | undefined;
    if (!rawRev || typeof rawRev.id !== 'string' || !rawRev.snapshot || typeof rawRev.snapshot !== 'object') {
      res.status(400).json({ ok: false, error: 'Ungültige Revisionsdaten.' });
      return;
    }
    const cleanId = String(rawRev.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    const saveType: ServerSaveRevisionEntry['saveType'] =
      rawRev.saveType === 'cloud_publish' ||
      rawRev.saveType === 'pre_restore' ||
      rawRev.saveType === 'auto_checkpoint'
        ? rawRev.saveType
        : 'manual_save';

    const entry: ServerSaveRevisionEntry = {
      id: cleanId,
      savedAtMs: Number(rawRev.savedAtMs) || Date.now(),
      savedByName: String(rawRev.savedByName || 'Unbekannt').trim().slice(0, 80) || 'Unbekannt',
      savedByRole: String(rawRev.savedByRole || actorRole).trim().slice(0, 30) || actorRole,
      saveType,
      summary: String(rawRev.summary || 'Änderungen gespeichert').trim().slice(0, 300),
      changes: Array.isArray(rawRev.changes)
        ? rawRev.changes.map((c) => String(c).slice(0, 280)).slice(0, 120)
        : [],
      statsPreview:
        rawRev.statsPreview && typeof rawRev.statsPreview === 'object'
          ? {
              playersCount: Number(rawRev.statsPreview.playersCount || 0),
              eventsCount: Number(rawRev.statsPreview.eventsCount || 0),
              transactionsCount: Number(rawRev.statsPreview.transactionsCount || 0),
              sponsorsCount: Number(rawRev.statsPreview.sponsorsCount || 0),
            }
          : undefined,
      snapshot: rawRev.snapshot as Record<string, unknown>,
    };

    const existingIdx = serverRevisions.findIndex((r) => r.id === cleanId);
    if (existingIdx >= 0) {
      serverRevisions[existingIdx] = entry;
    } else {
      serverRevisions.unshift(entry);
    }
    serverRevisions.sort((a, b) => (b.savedAtMs || 0) - (a.savedAtMs || 0));
    if (serverRevisions.length > 35) {
      serverRevisions.length = 35;
    }
    savePersistedRevisionsToDisk();
    broadcastLiveEvent('revisions', { id: entry.id });
    res.json({ ok: true, revisions: serverRevisions.slice(0, 35) });
  });

  app.post('/api/revisions/delete', (req: Request, res: Response) => {
    const body = parseJsonBody(req);
    const actorRole = String(body.actorRole || '').trim();
    if (actorRole !== 'admin' && actorRole !== 'admin2') {
      res.status(403).json({ ok: false, error: 'Nur Admin darf Revisionen löschen.' });
      return;
    }
    const id = String(body.id || '').trim().slice(0, 80);
    if (id) {
      const idx = serverRevisions.findIndex((r) => r.id === id);
      if (idx >= 0) {
        serverRevisions.splice(idx, 1);
        savePersistedRevisionsToDisk();
        broadcastLiveEvent('revisions', { deletedId: id });
      }
    }
    res.json({ ok: true, revisions: serverRevisions.slice(0, 35) });
  });

  let fussballDeCache: {
    ok: true;
    standings: ParsedStanding[];
    matches: ParsedMatch[];
    syncedAt: string;
    sourceUrl: string;
    cachedAtMs: number;
  } | null = null;
  let fussballDeInFlight: Promise<{
    ok: true;
    standings: ParsedStanding[];
    matches: ParsedMatch[];
    syncedAt: string;
    sourceUrl: string;
  }> | null = null;
  const FUSSBALL_DE_CACHE_TTL_MS = 2 * 60 * 1000;

  app.get('/api/fussballde-sync', async (req: Request, res: Response) => {
    try {
      const nowMs = Date.now();
      const forceRefresh = req.query.force === '1' || req.query.force === 'true';
      if (!forceRefresh && fussballDeCache && nowMs - fussballDeCache.cachedAtMs < FUSSBALL_DE_CACHE_TTL_MS) {
        res.json({
          ok: true,
          standings: fussballDeCache.standings,
          matches: fussballDeCache.matches,
          syncedAt: fussballDeCache.syncedAt,
          sourceUrl: fussballDeCache.sourceUrl,
          cached: true,
        });
        return;
      }

      if (!fussballDeInFlight) {
        fussballDeInFlight = (async () => {
          const mainHtml = await fetchText(FUSSBALL_DE_TEAM_URL);

          const tableUrl =
            mainHtml.match(/https:\/\/www\.fussball\.de\/ajax\.team\.table\/[^"'\s]+/)?.[0] ||
            DEFAULT_TABLE_URL;
          const prevUrl =
            mainHtml.match(/https:\/\/www\.fussball\.de\/ajax\.team\.prev\.games\/[^"'\s]+/)?.[0] ||
            DEFAULT_PREV_GAMES_URL;
          const nextUrl =
            mainHtml.match(/https:\/\/www\.fussball\.de\/ajax\.team\.next\.games\/[^"'\s]+/)?.[0] ||
            DEFAULT_NEXT_GAMES_URL;

          const [tableHtml, prevHtml, nextHtml] = await Promise.all([
            fetchText(tableUrl),
            fetchText(prevUrl).catch(() => ''),
            fetchText(nextUrl).catch(() => ''),
          ]);

          const standings = parseStandingsTable(tableHtml);
          const [prevMatches, nextMatches] = await Promise.all([
            prevHtml ? parseMatchList(prevHtml, true) : Promise.resolve([]),
            nextHtml ? parseMatchList(nextHtml, false) : Promise.resolve([]),
          ]);

          const matchByKey = new Map<string, ParsedMatch>();
          for (const m of [...prevMatches, ...nextMatches]) {
            const key = `${m.date}|${m.homeTeam.toLowerCase()}|${m.awayTeam.toLowerCase()}`;
            const prev = matchByKey.get(key);
            if (!prev) {
              matchByKey.set(key, m);
            } else {
              const prevHasScore = typeof prev.scoreHome === 'number' && typeof prev.scoreAway === 'number';
              const currHasScore = typeof m.scoreHome === 'number' && typeof m.scoreAway === 'number';
              if ((!prevHasScore && currHasScore) || (!prev.isPast && m.isPast)) {
                matchByKey.set(key, m);
              }
            }
          }
          const matches = Array.from(matchByKey.values()).sort((a, b) => a.date.localeCompare(b.date));

          if (standings.length === 0) {
            throw new Error('Tabellendaten von fussball.de konnten nicht gelesen werden.');
          }

          const payload = {
            ok: true as const,
            standings,
            matches,
            syncedAt: new Date().toISOString(),
            sourceUrl: FUSSBALL_DE_TEAM_URL,
          };
          fussballDeCache = {
            ...payload,
            cachedAtMs: Date.now(),
          };
          return payload;
        })().finally(() => {
          fussballDeInFlight = null;
        });
      }

      const freshPayload = await fussballDeInFlight;
      res.json(freshPayload);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (fussballDeCache) {
        res.json({
          ok: true,
          standings: fussballDeCache.standings,
          matches: fussballDeCache.matches,
          syncedAt: fussballDeCache.syncedAt,
          sourceUrl: fussballDeCache.sourceUrl,
          cached: true,
          stale: true,
        });
        return;
      }
      console.warn('fussball.de sync warning:', message);
      res.status(502).json({
        ok: false,
        error: `fussball.de Abruf vorübergehend nicht möglich: ${message}`,
      });
    }
  });

  const legacySwCleanupScript = `
self.addEventListener('install', function () {
  self.skipWaiting();
});
self.addEventListener('activate', function (event) {
  event.waitUntil(
    (async function () {
      try {
        if (typeof caches !== 'undefined') {
          const keys = await caches.keys();
          await Promise.all(keys.map(function (k) { return caches.delete(k); }));
        }
      } catch (_) {}
      try {
        await self.registration.unregister();
      } catch (_) {}
      try {
        const list = await self.clients.matchAll({ type: 'window' });
        list.forEach(function (client) {
          if (client && 'navigate' in client && client.url) {
            client.navigate(client.url).catch(function () {});
          }
        });
      } catch (_) {}
    })()
  );
});
`.trim();

  app.get(['/dev-sw.js', '/sw.js'], (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.send(legacySwCleanupScript);
  });

  app.use((req: Request, res: Response, next) => {
    if (req.method === 'GET' && req.path === '/manifest.webmanifest') {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    }
    if (
      req.method === 'GET' &&
      (req.path === '/' ||
        req.path.endsWith('.html') ||
        req.path === '/sw.js' ||
        req.path === '/push-sw.js' ||
        req.path === '/dev-sw.js' ||
        req.path === '/manifest.webmanifest')
    ) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

createApp();
