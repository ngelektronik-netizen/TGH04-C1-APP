/**
 * Pure Web API (DataView + fetch) fussball.de table & schedule parser for
 * Cloudflare Workers (zero Node.js dependencies).
 */

const FUSSBALL_DE_TEAM_ID = '02TJD433IC000000VS5489BSVUALD4UK';
export const FUSSBALL_DE_TEAM_URL = `https://www.fussball.de/mannschaft/tg-hilgen-04-tgd-hilgen-04-niederrhein/-/saison/2627/team-id/${FUSSBALL_DE_TEAM_ID}`;
const DEFAULT_TABLE_URL = `https://www.fussball.de/ajax.team.table/-/saison/2627/staffel/031M3RNLRO000004VS5489BTVSRD0UH9-G/team-id/${FUSSBALL_DE_TEAM_ID}`;
const DEFAULT_PREV_GAMES_URL = `https://www.fussball.de/ajax.team.prev.games/-/mode/PAGE/team-id/${FUSSBALL_DE_TEAM_ID}`;
const DEFAULT_NEXT_GAMES_URL = `https://www.fussball.de/ajax.team.next.games/-/mode/PAGE/team-id/${FUSSBALL_DE_TEAM_ID}`;

export interface WorkerParsedStanding {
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

export interface WorkerParsedMatch {
  date: string;
  time: string;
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

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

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
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 16) return {};
    const view = new DataView(buf);

    const numTables = view.getUint16(4, false);
    const tables: Record<string, { offset: number; length: number }> = {};
    for (let i = 0; i < numTables; i++) {
      const off = 12 + i * 16;
      if (off + 16 > buf.byteLength) break;
      const tag = readAscii(view, off, 4);
      tables[tag] = {
        offset: view.getUint32(off + 8, false),
        length: view.getUint32(off + 12, false),
      };
    }
    if (!tables.post || !tables.cmap) return {};

    const postOff = tables.post.offset;
    if (view.getUint32(postOff, false) !== 0x00020000) return {};

    const numGlyphs = view.getUint16(postOff + 32, false);
    const nameIndices: number[] = [];
    for (let i = 0; i < numGlyphs; i++) {
      nameIndices.push(view.getUint16(postOff + 34 + i * 2, false));
    }

    const cmapOff = tables.cmap.offset;
    const numSubtables = view.getUint16(cmapOff + 2, false);
    const charMap: Record<number, string> = {};

    for (let i = 0; i < numSubtables; i++) {
      const subOff = cmapOff + view.getUint32(cmapOff + 4 + i * 8 + 4, false);
      if (subOff + 14 > buf.byteLength) continue;
      if (view.getUint16(subOff, false) !== 4) continue;

      const segCount = view.getUint16(subOff + 6, false) / 2;
      const endOff = subOff + 14;
      const startOff = endOff + segCount * 2 + 2;
      const deltaOff = startOff + segCount * 2;
      const rangeOff = deltaOff + segCount * 2;

      for (let s = 0; s < segCount; s++) {
        const end = view.getUint16(endOff + s * 2, false);
        const start = view.getUint16(startOff + s * 2, false);
        const delta = view.getInt16(deltaOff + s * 2, false);
        const ro = view.getUint16(rangeOff + s * 2, false);
        if (start === 0xffff) break;
        for (let c = start; c <= end; c++) {
          let gid = 0;
          if (ro === 0) {
            gid = (c + delta) & 0xffff;
          } else {
            const addr = rangeOff + s * 2 + ro + (c - start) * 2;
            if (addr + 2 <= buf.byteLength) {
              const g = view.getUint16(addr, false);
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
    if (charMap[code] !== undefined) out += charMap[code];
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
  if (!res.ok) throw new Error(`HTTP ${res.status} beim Abruf von ${url}`);
  return await res.text();
}

function parseStandingsTable(tableHtml: string): WorkerParsedStanding[] {
  const tbodyMatch = tableHtml.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  if (!tbodyMatch) return [];
  const rows = tbodyMatch[1].match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
  const standings: WorkerParsedStanding[] = [];

  for (const row of rows) {
    const trOpen = row.match(/<tr\b([^>]*)>/i)?.[1] || '';
    const isOwnClass = /\bown\b/i.test(trOpen);
    const cells = row.match(/<td\b[^>]*>[\s\S]*?<\/td>/gi) || [];
    if (cells.length < 10) continue;

    const rank = parseInt(stripTags(cells[1]).replace(/[^\d]/g, ''), 10);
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

    standings.push({ rank, name, played, wins, draws, losses, goals, diff, points, isUs });
  }
  return standings;
}

async function parseMatchList(html: string, isPast: boolean): Promise<WorkerParsedMatch[]> {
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
  const matches: WorkerParsedMatch[] = [];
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
    return m ? { obfId: m[1], rawEntities: m[2] } : null;
  };

  for (const row of rows) {
    if (row.includes('row-headline')) {
      const headline = stripTags(row);
      const dateMatch = headline.match(/(\d{2})\.(\d{2})\.(\d{4})/);
      const timeMatch = headline.match(/(\d{2}:\d{2})\s*Uhr/i);
      if (dateMatch) currentDate = `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`;
      if (timeMatch) currentTime = timeMatch[1];
      const parts = headline.split('|');
      if (parts.length > 1) currentCompetition = parts[1].trim();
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
        const isAbgesetzt = /\babse\.?\b|\babg\.?\b|absetzung|abgesagt|abgesetzt|\bverl\.?\b|verlegt|ausfall/i.test(infoTextRaw);
        const isNichtantritt = /\bn\.?\s*antr\.?\b|nichtantritt/i.test(infoTextRaw);
        const isAborted = /\babbr\.?\b|abbruch|spielabbruch|abgebrochen/i.test(infoTextRaw);
        const isCancelledOrAborted = isAbgesetzt || isNichtantritt || isAborted;
        const cancelKind: WorkerParsedMatch['cancelKind'] = isAbgesetzt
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

        matches.push({
          date: currentDate,
          time: currentTime,
          competition: currentCompetition,
          homeTeam,
          awayTeam,
          isHome,
          opponent,
          isPast: isPast || (typeof scoreHome === 'number' && typeof scoreAway === 'number'),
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

export async function fetchFussballDePayload(): Promise<{
  ok: true;
  standings: WorkerParsedStanding[];
  matches: WorkerParsedMatch[];
  syncedAt: string;
  sourceUrl: string;
}> {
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

  const matchByKey = new Map<string, WorkerParsedMatch>();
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

  return {
    ok: true,
    standings,
    matches,
    syncedAt: new Date().toISOString(),
    sourceUrl: FUSSBALL_DE_TEAM_URL,
  };
}
