/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback, useMemo, startTransition } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL } from './firebase';
import {
  publishAllTeamStateToCloud,
  subscribeToTeamCloud,
  fetchAllTeamStateFromServer,
  switchGoogleAccount,
  checkIsFirebaseAdmin,
  getUserEffectiveEmail,
  publishPresenceHeartbeat,
  compressPhotoDataUrl,
  submitMemberRequestToCloud,
  fetchPendingMemberRequestsFromServer,
  subscribeToPendingMemberRequests,
  deleteMemberRequestFromCloud,
  fetchMemberAccountsSectionFromServer,
  publishMemberAccountsSectionToCloud,
  publishMemberCredentialsToCloud,
  publishChatSectionToCloud,
  submitChatMessageToInboxCloud,
  fetchPendingChatInboxFromServer,
  subscribeToPendingChatInbox,
  deleteChatInboxFromCloud,
  submitKasseAlertToCloud,
  fetchPendingKasseAlertsFromServer,
  subscribeToPendingKasseAlerts,
  deleteKasseAlertFromCloud,
  submitRsvpAlertToCloud,
  fetchPendingRsvpAlertsFromServer,
  subscribeToPendingRsvpAlerts,
  deleteRsvpAlertFromCloud,
  submitPresencePingToCloud,
  fetchPendingPresencePingsFromServer,
  subscribeToPendingPresencePings,
  deletePresencePingFromCloud,
  submitVisitorPingToCloud,
  fetchPendingVisitorPingsFromServer,
  subscribeToPendingVisitorPings,
  deleteVisitorPingFromCloud,
  publishVisitorsSectionToCloud,
  saveRevisionToCloud,
  fetchRevisionsFromCloud,
  deleteRevisionFromCloud,
  savePushRegistrationToCloud,
  fetchPushRegistrationsFromCloud,
  consumeGoogleRedirectResult,
  pingLoginSignalInCloud,
  fetchLoginSignalFromCloud,
  subscribeToLoginSignal,
  submitTeamSyncInboxToCloud,
  fetchPendingTeamSyncInboxFromServer,
  subscribeToPendingTeamSyncInbox,
  deleteTeamSyncInboxFromCloud,
  PresenceMember,
  CloudSyncMeta,
  CloudSectionCallbacks,
} from './services/teamSyncService';
import {
  DEFAULT_ROLE_PASSWORDS,
  ManagedCredentialRole,
  computeRolePasswordHashes,
  hashMemberPassword,
  verifyMemberCredentials,
} from './utils/roleAuth';
import { getPlayerAvatarUrl } from './utils/playerAvatars';
import {
  saveSnapshotToIndexedDB,
  loadSnapshotFromIndexedDB,
  savePlayerPhotosToIndexedDB,
  loadPlayerPhotosFromIndexedDB,
  extractCustomPhotoMap,
  saveGalleryPhotosToIndexedDB,
  loadGalleryPhotosFromIndexedDB,
  extractGalleryPhotoMap,
  saveAuthSessionToIndexedDB,
  loadAuthSessionFromIndexedDB,
  saveRevisionsToIndexedDB,
  loadRevisionsFromIndexedDB,
  PersistedAuthSession,
} from './utils/localSnapshotDb';
import {
  computeCalendarAttendanceCounts,
  computePlayerMatchTrainingStats,
  getFinalizedCalendarEventIds,
  computePlayerCombinedPerformanceRating,
  formatStarRatingValue,
  formatAnnouncementDateTime,
  isCalendarEventFinalized,
} from './utils/playerStats';
import {
  apiFetch,
  apiUrl,
  isApiRelayMarkedUnavailable,
  isJsonApiResponse,
  probeApiBackend,
} from './utils/apiBase';
import { getTrainingCutoffInfo, resolveAllowedPlayerIdsForMember } from './utils/rsvpRules';
import {
  buildEventReminderAnnouncement,
  getDueEventReminders,
  getEventReminderLeadHours,
  isAutoKasseReminderId,
  isAutoReminderId,
  isEventCancelledOrFinished,
  isEventReminderAnnouncementExpired,
} from './utils/eventReminder';
import {
  buildCompactRevisionSnapshot,
  hydrateRevisionSnapshot,
  computeRevisionDiff,
  formatRevisionDateTime,
  analyzeProtokollRestore,
  ProtokollRestorePlan,
} from './utils/revisionUtils';
import {
  DEFAULT_MONTHLY_CONTRIBUTION,
  buildMonthlyFeeDescription,
  formatFeeLabel,
  normalizeContributionAmount,
  resolveMonthlyContributionAmount,
} from './utils/kasseFee';
import { Header, NavTab, GlobalSearchItem } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { DashboardOverview } from './components/DashboardOverview';
import { KalenderView } from './components/KalenderView';
import { KaderView, KaderSubTab } from './components/KaderView';
import { MannschaftskasseView } from './components/MannschaftskasseView';
import { TrikotwaescheView } from './components/TrikotwaescheView';
import { VerkaufView, sanitizeVerkaufMaterialLabel } from './components/VerkaufView';
import { StatistikenView } from './components/StatistikenView';
import { TaktiktafelView, DEFAULT_TAKTIK_CONFIG } from './components/TaktiktafelView';
import { FahrgemeinschaftenView } from './components/FahrgemeinschaftenView';
import { BilderGalerieView } from './components/BilderGalerieView';
import { TerminModal } from './components/TerminModal';
import { PlayerModal } from './components/PlayerModal';
import { ClubDetailsModal } from './components/ClubDetailsModal';
import { LoginModal } from './components/LoginModal';
import { MitgliedEinladenModal } from './components/MitgliedEinladenModal';
import { TeamNotifyModal, NotifyChannel } from './components/TeamNotifyModal';
import { PushActivationBanner } from './components/PushActivationBanner';
import { DesignStudio } from './components/DesignStudio';
import { TGHilgenLogo } from './components/TGHilgenLogo';
import {
  SectionBannerContainer,
  SectionBannerEditButton,
  SectionBannerProvider,
} from './components/SectionBannerCustomizer';
import {
  INITIAL_PLAYERS,
  INITIAL_EVENTS,
  INITIAL_OFFICIALS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_TRIKOTWAESCHE,
  INITIAL_LEIBCHENWAESCHE,
  INITIAL_NOMINATIONS,
  INITIAL_CHAT_MESSAGES,
  INITIAL_KASSEN_CONTRIBUTIONS,
  INITIAL_KASSEN_TRANSACTIONS,
  INITIAL_CARPOOLS,
  INITIAL_CARPOOL_REQUESTS,
  INITIAL_POLLS,
  OFFICIAL_LEAGUE_STANDINGS,
  INITIAL_CLUB_PROFILE,
} from './data/initialData';
import {
  getClientDeviceInfo,
  shouldCountNewSessionVisit,
  getLocalIsoDate,
  mergeVisitorLogs,
  getCachedClientGeoCity,
  readCachedClientGeoCitySync,
} from './utils/visitorDevice';
import {
  PushDeviceSummary,
  PushSupportState,
  WebPushSubscriptionBackup,
  ensureExistingWebPushSynced,
  fetchPushStatus,
  getCurrentPushSubscription,
  getWebPushBrowserSupport,
  sendTestWebPush,
  subscribeDeviceToWebPush,
} from './utils/webPushClient';
import {
  Player,
  TeamEvent,
  TeamOfficial,
  RSVPStatus,
  UserRole,
  TrikotwaescheItem,
  LeibchenwaescheItem,
  MatchNomination,
  Announcement,
  ChatMessage,
  CarpoolRide,
  CarpoolRequest,
  PlayerContributionRecord,
  KassenTransaction,
  TeamPoll,
  EventPerformanceRating,
  LeagueStanding,
  ActivityLogEntry,
  RolePasswords,
  RolePasswordHashes,
  TaktikBoardConfig,
  GalleryImage,
  GalleryCategory,
  ClubProfile,
  HeroBannerStyleConfig,
  SectionBannerId,
  SponsorItem,
  UiCustomDesignConfig,
  UiCustomListOrders,
  VerkaufMaterialItem,
  VerkaufListMeta,
  VisitorLogEntry,
  VisitorActionEntry,
  MemberAccount,
  MemberAccountType,
  MemberCredentialSecret,
  MemberRequestDoc,
  ChatInboxDoc,
  KasseAlertDoc,
  KasseAlertActionType,
  RsvpAlertDoc,
  PresencePingDoc,
  VisitorPingDoc,
  TeamSyncSectionKey,
  TeamSyncInboxDoc,
  SaveRevisionEntry,
  SaveRevisionSnapshot,
  SaveRevisionType,
} from './types/football';
import {
  UserCheck,
  Shield,
  CheckCircle,
  ExternalLink,
  Lock,
  Bell,
  X,
  RotateCcw,
  Car,
  Radio,
  Loader2,
  RefreshCw,
  AlertTriangle,
  Wallet,
  CalendarX,
  Vote,
  ChevronRight,
  KeyRound,
} from 'lucide-react';

const CRITICAL_AUTH_STORAGE_KEYS = new Set([
  'tghilgen04_role_v4',
  'tghilgen04_username_v4',
  'tghilgen04_account_session_v1',
  'tghilgen04_auth_session_v1',
  'tghilgen04_my_pending_requests_v1',
  'tghilgen04_confirmed_login_popup_seen_v1',
]);

function safeSetItem(key: string, value: string): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
      return true;
    }
  } catch (e) {
    if (CRITICAL_AUTH_STORAGE_KEYS.has(key) && typeof window !== 'undefined' && window.localStorage) {
      const evictOrder = [
        'tghilgen04_gallery_v4',
        'tghilgen04_player_photos_v4',
        'tghilgen04_visitor_logs_v1',
        'tghilgen04_activity_log_v4',
        'tghilgen04_chat_v4',
        'tghilgen04_standings_v4',
        'tghilgen04_events_v4',
      ];
      for (const evictKey of evictOrder) {
        try {
          window.localStorage.removeItem(evictKey);
          window.localStorage.setItem(key, value);
          return true;
        } catch {
          // continue freeing space until auth key persists
        }
      }
    }
    console.warn(`localStorage save warning for ${key}:`, e);
  }
  return false;
}

const AUTH_COOKIE_NAME = 'tghilgen04_auth_cookie_v1';
const AUTH_CACHE_NAME = 'tghilgen04-auth-v1';
const AUTH_CACHE_KEY = '/__tghilgen04_auth_session_v1__';

function sanitizeVerkaufItemsList(items: VerkaufMaterialItem[]): VerkaufMaterialItem[] {
  if (!Array.isArray(items)) return [];
  return items.map((item) => {
    const cleanMat = sanitizeVerkaufMaterialLabel(item.material);
    return cleanMat === item.material ? item : { ...item, material: cleanMat };
  });
}

async function writeAuthToCacheStorage(record: PersistedAuthSession): Promise<void> {
  try {
    if (typeof window === 'undefined' || !('caches' in window) || !window.caches) return;
    const cache = await window.caches.open(AUTH_CACHE_NAME);
    await cache.put(
      AUTH_CACHE_KEY,
      new Response(JSON.stringify(record), {
        headers: { 'Content-Type': 'application/json' },
      })
    );
  } catch {
    // ignored in restricted contexts
  }
}

async function readAuthFromCacheStorage(): Promise<PersistedAuthSession | null> {
  try {
    if (typeof window === 'undefined' || !('caches' in window) || !window.caches) return null;
    const cache = await window.caches.open(AUTH_CACHE_NAME);
    const res = await cache.match(AUTH_CACHE_KEY);
    if (!res) return null;
    const parsed = (await res.json()) as PersistedAuthSession;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeAuthCookie(record: PersistedAuthSession): void {
  try {
    if (typeof document === 'undefined') return;
    const payload = encodeURIComponent(
      JSON.stringify({
        r: record.userRole,
        u: record.currentUsername,
        s: record.accountSession || {},
        m: Boolean(record.manualLogout),
        t: record.savedAtMs || Date.now(),
      })
    );
    const maxAge = 60 * 60 * 24 * 365; // 1 year on same device until explicit Abmelden
    const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
    document.cookie = `${AUTH_COOKIE_NAME}=${payload}; max-age=${maxAge}; path=/; SameSite=Lax`;
    if (isHttps) {
      document.cookie = `${AUTH_COOKIE_NAME}=${payload}; max-age=${maxAge}; path=/; SameSite=None; Secure`;
      document.cookie = `${AUTH_COOKIE_NAME}=${payload}; max-age=${maxAge}; path=/; SameSite=None; Secure; Partitioned`;
    }
  } catch {
    // ignored
  }
}

function readAuthCookie(): PersistedAuthSession | null {
  try {
    if (typeof document === 'undefined' || !document.cookie) return null;
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(`${AUTH_COOKIE_NAME}=`)) {
        const raw = decodeURIComponent(trimmed.slice(AUTH_COOKIE_NAME.length + 1));
        const parsed = JSON.parse(raw) as {
          r?: UserRole;
          u?: string;
          s?: PersistedAuthSession['accountSession'];
          m?: boolean;
          t?: number;
        };
        if (parsed && parsed.r) {
          return {
            userRole: parsed.r,
            currentUsername: parsed.u || 'Mitglied',
            accountSession: parsed.s || {},
            manualLogout: Boolean(parsed.m),
            savedAtMs: parsed.t || Date.now(),
          };
        }
      }
    }
  } catch {
    // ignored
  }
  return null;
}

interface StoredPendingLoginRequest {
  id: string;
  username: string;
  displayName: string;
  accountType: MemberAccountType;
  requestedAtMs: number;
}

function persistAuthSessionToStorage(
  role: UserRole,
  username: string,
  session: {
    accountId?: string;
    accountType?: MemberAccountType;
    linkedPlayerId?: string;
  },
  manualLogout = false
) {
  safeSetItem('tghilgen04_role_v4', role);
  safeSetItem('tghilgen04_username_v4', username);
  safeSetItem('tghilgen04_account_session_v1', JSON.stringify(session || {}));
  const record: PersistedAuthSession = {
    userRole: role,
    currentUsername: username,
    accountSession: session || {},
    manualLogout,
    savedAtMs: Date.now(),
  };
  safeSetItem('tghilgen04_auth_session_v1', JSON.stringify(record));
  writeAuthCookie(record);
  saveAuthSessionToIndexedDB(record).catch(() => {});
  void writeAuthToCacheStorage(record);
}

function readInitialAuthFromLocalStorage(): {
  role: UserRole;
  username: string;
  session: {
    accountId?: string;
    accountType?: MemberAccountType;
    linkedPlayerId?: string;
  };
} {
  if (typeof window === 'undefined') {
    return { role: 'guest', username: 'Gast (Nur Lesen)', session: {} };
  }

  try {
    const unifiedRaw = window.localStorage?.getItem('tghilgen04_auth_session_v1');
    if (unifiedRaw) {
      const parsed = JSON.parse(unifiedRaw) as PersistedAuthSession;
      if (parsed && parsed.userRole && parsed.userRole !== 'guest' && !parsed.manualLogout) {
        return {
          role: parsed.userRole as UserRole,
          username: parsed.currentUsername || 'Mitglied',
          session: parsed.accountSession || {},
        };
      }
      if (parsed && parsed.manualLogout) {
        return { role: 'guest', username: 'Gast (Nur Lesen)', session: {} };
      }
    }
  } catch {
    // Fallback to cookie / legacy v4 keys
  }

  const cookieSession = readAuthCookie();
  if (cookieSession) {
    if (cookieSession.manualLogout) {
      return { role: 'guest', username: 'Gast (Nur Lesen)', session: {} };
    }
    if (cookieSession.userRole && cookieSession.userRole !== 'guest') {
      return {
        role: cookieSession.userRole as UserRole,
        username: cookieSession.currentUsername || 'Mitglied',
        session: cookieSession.accountSession || {},
      };
    }
  }

  try {
    const savedRole = window.localStorage?.getItem('tghilgen04_role_v4') as UserRole | null;
    const savedName = window.localStorage?.getItem('tghilgen04_username_v4');
    let savedSession: {
      accountId?: string;
      accountType?: MemberAccountType;
      linkedPlayerId?: string;
    } = {};
    try {
      const rawSess = window.localStorage?.getItem('tghilgen04_account_session_v1');
      if (rawSess) savedSession = JSON.parse(rawSess) || {};
    } catch {
      savedSession = {};
    }

    if (savedRole && savedRole !== 'guest') {
      return {
        role: savedRole,
        username: savedName && savedName !== 'Gast / Mitglied' ? savedName : 'Mitglied',
        session: savedSession,
      };
    }
  } catch {
    // ignored
  }

  return { role: 'guest', username: 'Gast (Nur Lesen)', session: {} };
}

function persistPlayersToLocalStorage(playersList: Player[]): boolean {
  const photosMap = extractCustomPhotoMap(playersList);
  safeSetItem('tghilgen04_player_photos_v4', JSON.stringify(photosMap));
  const fullOk = safeSetItem('tghilgen04_players_v4', JSON.stringify(playersList));
  if (fullOk) return true;

  // Fallback if localStorage quota is tight: save players metadata without heavy inline base64 photos
  const compactPlayers = playersList.map((p) => {
    if (p.photoUrl && p.photoUrl.startsWith('data:image/') && !p.photoUrl.startsWith('data:image/svg+xml')) {
      const { photoUrl: _omit, ...rest } = p;
      return rest;
    }
    return p;
  });
  return safeSetItem('tghilgen04_players_v4', JSON.stringify(compactPlayers));
}

function persistGalleryToLocalStorage(items: GalleryImage[]): boolean {
  const fullOk = safeSetItem('tghilgen04_gallery_v4', JSON.stringify(items));
  if (fullOk) return true;
  // Fallback if localStorage quota is tight: save gallery metadata; full photos live in IndexedDB
  const compact = items.map((item) => ({ ...item, imageUrl: '' }));
  return safeSetItem('tghilgen04_gallery_v4', JSON.stringify(compact));
}

function safeJsonParse<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed !== null && parsed !== undefined ? parsed : fallback;
  } catch (e) {
    console.warn(`Error parsing localStorage key ${key}:`, e);
    return fallback;
  }
}

function sortPlayersByJersey(list: Player[]): Player[] {
  return [...list].sort(
    (a, b) =>
      (Number(a.number) || 999) - (Number(b.number) || 999) ||
      a.firstName.localeCompare(b.firstName, 'de')
  );
}

// Robust loader for Players from 05.11.2026 v4 baseline
function loadAndRestorePlayers(): Player[] {
  let result: Player[] = sortPlayersByJersey(INITIAL_PLAYERS);
  if (typeof window === 'undefined' || !window.localStorage) return result;

  try {
    const candidateKeys = [
      'tghilgen04_players_v4',
      'tghilgen04_players_v3',
      'tghilgen04_players_v2',
      'tghilgen04_players',
    ];

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.includes('player') && !k.includes('v5') && !k.includes('v6') && !candidateKeys.includes(k)) {
          candidateKeys.push(k);
        }
      }
    } catch (e) {}

    const isStockOrUnsplash = (url?: string): boolean => {
      if (!url || typeof url !== 'string') return true;
      if (url.includes('unsplash.com') || url.includes('images.unsplash')) return true;
      return false;
    };

    const photoMapByName: Record<string, string> = {};
    const photoMapByNumber: Record<number, string> = {};
    const photoMapById: Record<string, string> = {};

    // First check dedicated player photos map in localStorage
    try {
      const dedicatedPhotosRaw = localStorage.getItem('tghilgen04_player_photos_v4');
      if (dedicatedPhotosRaw) {
        const parsedPhotos = JSON.parse(dedicatedPhotosRaw);
        if (parsedPhotos && typeof parsedPhotos === 'object') {
          Object.entries(parsedPhotos).forEach(([pid, url]) => {
            if (typeof url === 'string' && url && !isStockOrUnsplash(url)) {
              photoMapById[pid] = url;
            }
          });
        }
      }
    } catch (e) {}

    for (const key of candidateKeys) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item && typeof item === 'object') {
              const nameLower = String(item.firstName || '').toLowerCase().trim();
              const photo = item.photoUrl;
              if (photo && !isStockOrUnsplash(photo)) {
                if (nameLower && !photoMapByName[nameLower]) photoMapByName[nameLower] = photo;
                if (item.number && !photoMapByNumber[Number(item.number)]) photoMapByNumber[Number(item.number)] = photo;
                if (item.id && !photoMapById[String(item.id)]) photoMapById[String(item.id)] = photo;
              }
            }
          }
        }
      } catch (e) {}
    }

    // Load from 05.11.2026 v4
    let baseList = INITIAL_PLAYERS;
    try {
      const v4Raw = localStorage.getItem('tghilgen04_players_v4');
      if (v4Raw) {
        const parsed = JSON.parse(v4Raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          baseList = parsed;
        }
      }
    } catch (e) {}

    // Check blacklist of deleted players
    let deletedPlayerSet = new Set<string>();
    try {
      const delRaw = localStorage.getItem('tghilgen04_deleted_player_ids');
      if (delRaw) {
        const parsed = JSON.parse(delRaw);
        if (Array.isArray(parsed)) {
          deletedPlayerSet = new Set(parsed.map((x) => String(x).toLowerCase().trim()));
        }
      }
    } catch (e) {}

    // Separate and repair any linked IDs/numbers for Hasan, Julian, Levi, Layth
    const repairedBaseList: Player[] = [];
    const seenNames = new Set<string>();
    const seenIds = new Set<string>();

    for (const p of baseList) {
      if (!p || !p.firstName) continue;
      const nameLower = String(p.firstName || '').toLowerCase().trim();

      // If user deleted this player, skip!
      if (deletedPlayerSet.has(nameLower) || (p.id && deletedPlayerSet.has(String(p.id).toLowerCase()))) {
        continue;
      }
      if (seenNames.has(nameLower)) continue;

      let fixedId = p.id;
      let fixedNumber = Number(p.number);

      // Force distinct IDs and default jersey numbers if missing, while preserving custom numbers
      if (nameLower === 'hasan') {
        fixedId = 'p17';
        if (!fixedNumber || isNaN(fixedNumber)) fixedNumber = 17;
      } else if (nameLower === 'levi') {
        fixedId = 'p21';
        if (!fixedNumber || isNaN(fixedNumber)) fixedNumber = 21;
      } else if (nameLower === 'julian') {
        fixedId = 'p19';
        if (!fixedNumber || isNaN(fixedNumber)) fixedNumber = 19;
      } else if (nameLower === 'layth') {
        fixedId = 'p22';
        if (!fixedNumber || isNaN(fixedNumber)) fixedNumber = 22;
      }

      if (seenIds.has(fixedId)) {
        fixedId = `p-${nameLower}-${Date.now()}`;
      }

      seenIds.add(fixedId);
      seenNames.add(nameLower);

      repairedBaseList.push({
        ...p,
        id: fixedId,
        number: fixedNumber,
      });
    }

    // Add any missing INITIAL_PLAYERS that are not in deletedPlayerSet
    for (const ip of INITIAL_PLAYERS) {
      const nameLower = ip.firstName.toLowerCase().trim();
      if (!seenNames.has(nameLower) && !deletedPlayerSet.has(nameLower) && !deletedPlayerSet.has(ip.id.toLowerCase())) {
        repairedBaseList.push(ip);
        seenNames.add(nameLower);
        seenIds.add(ip.id);
      }
    }

    const combinedList = repairedBaseList;

    result = combinedList.map((p) => {
      if (!p || typeof p !== 'object') return p;
      const nameLower = String(p.firstName || '').toLowerCase().trim();
      const initialMatch = INITIAL_PLAYERS.find((ip) => ip.firstName.toLowerCase() === nameLower);

      // Only allow authentic user-uploaded photos (never stock or Unsplash photos)
      const userPhoto = !isStockOrUnsplash(p.photoUrl) ? p.photoUrl : undefined;
      const cachedByName = !isStockOrUnsplash(photoMapByName[nameLower]) ? photoMapByName[nameLower] : undefined;
      const cachedByNum = p.number && !isStockOrUnsplash(photoMapByNumber[Number(p.number)]) ? photoMapByNumber[Number(p.number)] : undefined;
      const cachedById = p.id && !isStockOrUnsplash(photoMapById[String(p.id)]) ? photoMapById[String(p.id)] : undefined;
      const defaultPhoto = !isStockOrUnsplash(initialMatch?.photoUrl) ? initialMatch?.photoUrl : undefined;

      const restoredPhoto =
        userPhoto ||
        cachedByName ||
        cachedById ||
        cachedByNum ||
        defaultPhoto ||
        getPlayerAvatarUrl(p.firstName, Number(p.number) || 1, p.position);

      return {
        ...p,
        phone: p.phone || initialMatch?.phone,
        photoUrl: restoredPhoto,
      };
    }).filter(Boolean);
  } catch (err) {
    console.error('Error recovering players:', err);
    return sortPlayersByJersey(INITIAL_PLAYERS);
  }

  return sortPlayersByJersey(result.length > 0 ? result : INITIAL_PLAYERS);
}

// Robust loader & multi-version recovery for Kassen contributions (preserves all marked months)
function loadAndRestoreContributions(): PlayerContributionRecord[] {
  let result: PlayerContributionRecord[] = [...INITIAL_KASSEN_CONTRIBUTIONS];
  if (typeof window === 'undefined' || !window.localStorage) return result;

  try {
    const defaultStatus: Record<string, boolean> = {
      '2026-09': false,
      '2026-10': false,
      '2026-11': false,
      '2026-12': false,
      '2027-01': false,
      '2027-02': false,
      '2027-03': false,
      '2027-04': false,
      '2027-05': false,
      '2027-06': false,
      '2027-07': false,
      '2027-08': false,
      '2027-09': false,
    };

    // Load deleted players blacklist
    const deletedIds: string[] = safeJsonParse<string[]>('tghilgen04_deleted_player_ids', []).map((x) =>
      String(x).toLowerCase().trim()
    );

    // Get active squad (from saved players or initial players, excluding deleted)
    let activeSquad: { id: string; firstName: string; number: number }[] = [];
    const savedPlayersRaw = localStorage.getItem('tghilgen04_players_v4');
    if (savedPlayersRaw) {
      try {
        const parsedSquad = JSON.parse(savedPlayersRaw);
        if (Array.isArray(parsedSquad) && parsedSquad.length > 0) {
          activeSquad = parsedSquad
            .filter((p: any) => {
              if (!p) return false;
              const pId = String(p.id || '').toLowerCase().trim();
              const pName = String(p.firstName || '').toLowerCase().trim();
              return !deletedIds.includes(pId) && !deletedIds.includes(pName);
            })
            .map((p: any) => ({
              id: p.id,
              firstName: p.firstName,
              number: p.number,
            }));
        }
      } catch (e) {}
    }

    if (activeSquad.length === 0) {
      activeSquad = INITIAL_PLAYERS.filter((p) => {
        const pId = String(p.id || '').toLowerCase().trim();
        const pName = String(p.firstName || '').toLowerCase().trim();
        return !deletedIds.includes(pId) && !deletedIds.includes(pName);
      }).map((p) => ({
        id: p.id,
        firstName: p.firstName,
        number: p.number,
      }));
    }

    // If user has saved contributions in v4, prioritize them directly for active squad
    const v4Raw = localStorage.getItem('tghilgen04_contributions_v4');
    if (v4Raw) {
      try {
        const parsed = JSON.parse(v4Raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return activeSquad.map((p) => {
            const found = parsed.find(
              (item: any) =>
                item.playerId === p.id ||
                String(item.playerName || '').toLowerCase().trim() === p.firstName.toLowerCase().trim()
            );
            return {
              playerId: p.id,
              playerName: p.firstName,
              playerNumber: p.number,
              monthlyStatus: found?.monthlyStatus ? { ...defaultStatus, ...found.monthlyStatus } : { ...defaultStatus },
            };
          });
        }
      } catch (e) {}
    }

    const candidateKeys = [
      'tghilgen04_contributions_v3',
      'tghilgen04_contributions_v2',
      'tghilgen04_contributions',
    ];

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.includes('contribution') || k.includes('beitrag')) && !k.includes('v5') && !k.includes('v6') && !candidateKeys.includes(k)) {
          candidateKeys.push(k);
        }
      }
    } catch (e) {}

    // Record of paid months by player name (lowercase) & by player id
    const paidMonthsByName: Record<string, Record<string, boolean>> = {};
    const paidMonthsById: Record<string, Record<string, boolean>> = {};

    for (const key of candidateKeys) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item && typeof item === 'object' && item.monthlyStatus) {
              if (item.playerName) {
                const nameLower = String(item.playerName).toLowerCase().trim();
                if (!paidMonthsByName[nameLower]) paidMonthsByName[nameLower] = {};
                Object.entries(item.monthlyStatus).forEach(([mKey, isPaid]) => {
                  if (isPaid) paidMonthsByName[nameLower][mKey] = true;
                });
              }
              if (item.playerId) {
                const idStr = String(item.playerId);
                if (!paidMonthsById[idStr]) paidMonthsById[idStr] = {};
                Object.entries(item.monthlyStatus).forEach(([mKey, isPaid]) => {
                  if (isPaid) paidMonthsById[idStr][mKey] = true;
                });
              }
            }
          }
        }
      } catch (e) {}
    }

    result = activeSquad.map((p) => {
      const nameLower = String(p.firstName || '').toLowerCase().trim();
      const existingByName = paidMonthsByName[nameLower] || {};
      const existingById = p && p.id ? paidMonthsById[String(p.id)] || {} : {};

      const mergedStatus = { ...defaultStatus, ...existingById, ...existingByName };

      return {
        playerId: p.id,
        playerName: p.firstName,
        playerNumber: p.number,
        monthlyStatus: mergedStatus,
      };
    });
  } catch (err) {
    console.error('Error recovering contributions:', err);
    return INITIAL_KASSEN_CONTRIBUTIONS;
  }

  return result;
}

// Robust loader & multi-version recovery for Kassen transactions (restores start balance & custom entries)
function loadAndRestoreTransactions(): KassenTransaction[] {
  let result: KassenTransaction[] = [...INITIAL_KASSEN_TRANSACTIONS];
  if (typeof window === 'undefined' || !window.localStorage) return result;

  try {
    // If user has saved transactions in v4, prioritize them directly
    // (automatically upgrade untouched legacy 4-tx seed where tx-1 was 350€ or 1302.48€ -> 1272.48€ for 1.153,48€ balance)
    const v4Raw = localStorage.getItem('tghilgen04_transactions_v4');
    if (v4Raw) {
      try {
        const parsed = JSON.parse(v4Raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const isUntouchedLegacySeed =
            parsed.length === 4 &&
            parsed.some((t: any) => t?.id === 'tx-1' && (Number(t?.amount) === 350 || Number(t?.amount) === 1302.48)) &&
            parsed.some((t: any) => t?.id === 'tx-2' && Number(t?.amount) === 65) &&
            parsed.some((t: any) => t?.id === 'tx-3' && Number(t?.amount) === 24) &&
            parsed.some((t: any) => t?.id === 'tx-5' && Number(t?.amount) === 30);
          if (isUntouchedLegacySeed) {
            return parsed.map((t: any) =>
              t?.id === 'tx-1' ? { ...t, amount: 1272.48 } : t
            );
          }
          return parsed;
        }
      } catch (e) {}
    }

    const candidateKeys = [
      'tghilgen04_transactions_v3',
      'tghilgen04_transactions_v2',
      'tghilgen04_transactions',
    ];

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.includes('transaction') || k.includes('kasse') || k.includes('buchung')) && !k.includes('v5') && !k.includes('v6') && !candidateKeys.includes(k)) {
          candidateKeys.push(k);
        }
      }
    } catch (e) {}

    const seenSignatures = new Set<string>();
    const allTx: KassenTransaction[] = [];

    // Include INITIAL_KASSEN_TRANSACTIONS
    for (const t of INITIAL_KASSEN_TRANSACTIONS) {
      if (t && t.title) {
        allTx.push(t);
        seenSignatures.add(`${t.title}-${t.amount}-${t.date}`);
      }
    }

    for (const key of candidateKeys) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item && item.title && item.amount !== undefined) {
              const sig = `${item.title}-${item.amount}-${item.date}`;
              if (!seenSignatures.has(sig)) {
                seenSignatures.add(sig);
                allTx.push(item);
              }
            }
          }
        }
      } catch (e) {}
    }

    allTx.sort((a, b) => new Date(b.date || '').getTime() - new Date(a.date || '').getTime());
    result = allTx;
  } catch (err) {
    console.error('Error recovering transactions:', err);
    return INITIAL_KASSEN_TRANSACTIONS;
  }

  return result.length > 0 ? result : INITIAL_KASSEN_TRANSACTIONS;
}

const TAB_PAGE_LABELS: Record<NavTab, string> = {
  uebersicht: 'Übersicht',
  kalender: 'Kalender',
  nominierung: 'Nominierung',
  kader: 'Kader',
  kasse: 'Mannschaftskasse',
  trikotwaesche: 'Trikotwäsche',
  fahrgemeinschaft: 'Fahrgemeinschaften',
  galerie: 'Bildergalerie',
  verkauf: 'Verkauf',
  verantwortliche: 'Statistiken',
  taktik: 'Taktiktafel',
};

function normalizeMemberAccountType(val?: unknown): MemberAccountType {
  return val === 'eltern' || val === 'trainer' || val === 'kasse' ? val : 'spieler';
}

function formatMemberAccountTypeLabel(t?: MemberAccountType): string {
  if (t === 'eltern') return 'Eltern';
  if (t === 'trainer') return 'Trainer';
  if (t === 'kasse') return 'Kasse';
  return 'Spieler';
}

interface AccountSessionMeta {
  accountId?: string;
  accountType?: MemberAccountType;
  linkedPlayerId?: string;
}

function normalizeTeamEventsList(
  list: unknown,
  fallbackEvents?: TeamEvent[]
): TeamEvent[] {
  const source = Array.isArray(list) ? list : [];
  const fallbackMap = new Map<string, TeamEvent>();
  for (const fb of INITIAL_EVENTS) {
    if (fb && fb.id) fallbackMap.set(fb.id, fb);
  }
  if (Array.isArray(fallbackEvents)) {
    for (const fb of fallbackEvents) {
      if (fb && fb.id) fallbackMap.set(fb.id, fb);
    }
  }

  return source
    .filter((item): item is TeamEvent => Boolean(item && typeof item === 'object' && (item as TeamEvent).id))
    .map((ev) => {
      const fb = fallbackMap.get(ev.id);
      const hasValidAttendees = Array.isArray(ev.attendees);
      const cleanedNotes =
        typeof ev.notes === 'string' && /abse\.?/i.test(ev.notes) && /abgesetzt\/abgebrochen/i.test(ev.notes)
          ? ev.notes.replace(/Spiel abgesetzt\/abgebrochen/gi, 'Spiel abgesetzt / abgesagt')
          : ev.notes;
      if (!hasValidAttendees && fb) {
        return {
          ...fb,
          ...ev,
          notes: cleanedNotes ?? fb.notes,
          isArchived: ev.isArchived ?? fb.isArchived,
          attendees: Array.isArray(fb.attendees) ? fb.attendees : [],
          carpools: Array.isArray(ev.carpools) ? ev.carpools : fb.carpools,
          performanceRatings: ev.performanceRatings || fb.performanceRatings,
          spielerDesTages: ev.spielerDesTages || fb.spielerDesTages,
          address: ev.address || fb.address,
          location: ev.location || fb.location,
          isHome: ev.isHome ?? fb.isHome,
          competition: ev.competition || fb.competition,
          jerseyColor: ev.jerseyColor || fb.jerseyColor,
          endTime: ev.endTime || fb.endTime,
        };
      }
      return {
        ...ev,
        notes: cleanedNotes,
        isArchived: ev.isArchived ?? fb?.isArchived,
        attendees: hasValidAttendees ? ev.attendees : [],
      };
    });
}

function ensureUpcomingTrainingsCount(baseEvents: TeamEvent[], targetCount = 6): TeamEvent[] {
  const today = new Date();
  const todayIso = today.toLocaleDateString('en-CA');
  const isActiveUpcomingTraining = (ev: TeamEvent) => {
    if (ev.type !== 'training' || ev.isArchived || ev.isCancelled || ev.date < todayIso) {
      return false;
    }
    const notesLower = (ev.notes || '').toLowerCase();
    return (
      !notesLower.includes('training abgesagt') &&
      !notesLower.includes('findet nicht statt')
    );
  };

  let activeUpcomingCount = baseEvents.filter(isActiveUpcomingTraining).length;
  if (activeUpcomingCount >= targetCount) {
    return baseEvents;
  }

  const existingTrainingDates = new Set(
    baseEvents.filter((e) => e.type === 'training').map((e) => e.date)
  );
  const existingIds = new Set(baseEvents.map((e) => e.id));
  const nextEvents = [...baseEvents];

  for (let offset = 0; offset < 90 && activeUpcomingCount < targetCount; offset += 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const dayOfWeek = d.getDay(); // 2=Di, 4=Do, 5=Fr
    if (dayOfWeek !== 2 && dayOfWeek !== 4 && dayOfWeek !== 5) continue;
    const dateStr = d.toLocaleDateString('en-CA');
    if (existingTrainingDates.has(dateStr)) continue;
    const autoId = `ev-train-auto-${dateStr}`;
    if (existingIds.has(autoId)) continue;

    const dayTitle =
      dayOfWeek === 2
        ? 'Dienstagstraining: Technik, Passspiel & Spielform'
        : dayOfWeek === 4
        ? 'Donnerstagstraining: Taktik, Standards & Abschluss'
        : 'Freitagstraining: Abschlussspiel & Standards';
    const dayNote =
      dayOfWeek === 5
        ? 'Wöchentliches Freitagstraining 18:30 – 20:00 Uhr.'
        : dayOfWeek === 4
        ? 'Donnerstagstraining 18:30 – 20:00 Uhr (ggf. Leibchenwäsche).'
        : 'Dienstagstraining 18:30 – 20:00 Uhr.';

    nextEvents.push({
      id: autoId,
      title: dayTitle,
      type: 'training',
      date: dateStr,
      time: '18:30',
      endTime: '20:00',
      meetingTime: '18:15',
      location: 'Kuno-Hendrichs-Sportanlage (Kunstrasen)',
      address: 'Sportplatzweg 6a, 51399 Burscheid-Hilgen',
      jerseyColor: 'Trainingsshirt Rot',
      notes: dayNote,
      attendees: [],
    });
    existingTrainingDates.add(dateStr);
    existingIds.add(autoId);
    activeUpcomingCount += 1;
  }

  return nextEvents;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function useStableCallback<T extends (...args: any[]) => any>(fn: T): T {
  const fnRef = useRef<T>(fn);
  fnRef.current = fn;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useCallback((...args: Parameters<T>): ReturnType<T> => fnRef.current(...args), []) as T;
}

const MemoHeader = React.memo(Header);
const MemoBottomNav = React.memo(BottomNav);
const MemoDesignStudio = React.memo(DesignStudio);
const MemoDashboardOverview = React.memo(DashboardOverview);
const MemoKalenderView = React.memo(KalenderView);
const MemoKaderView = React.memo(KaderView);
const MemoMannschaftskasseView = React.memo(MannschaftskasseView);
const MemoTrikotwaescheView = React.memo(TrikotwaescheView);
const MemoFahrgemeinschaftenView = React.memo(FahrgemeinschaftenView);
const MemoBilderGalerieView = React.memo(BilderGalerieView);
const MemoVerkaufView = React.memo(VerkaufView);
const MemoStatistikenView = React.memo(StatistikenView);
const MemoTaktiktafelView = React.memo(TaktiktafelView);

const KeepAliveTab = React.memo<{
  isActive: boolean;
  visited: boolean;
  render: () => React.ReactNode;
}>(
  ({ isActive, visited, render }) => {
    if (!visited) return null;
    return <div className={isActive ? 'block' : 'hidden'}>{render()}</div>;
  },
  (prev, next) =>
    prev.isActive === next.isActive &&
    prev.visited === next.visited &&
    !next.isActive
);

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('uebersicht');
  const [visualTab, setVisualTab] = useState<NavTab>('uebersicht');
  const activeTabRef = useRef<NavTab>(activeTab);
  activeTabRef.current = activeTab;
  const [kaderSubTab, setKaderSubTab] = useState<KaderSubTab>('kader');
  const [visitedTabs, setVisitedTabs] = useState<Set<NavTab>>(
    () => new Set<NavTab>(['uebersicht'])
  );
  const [requestedKalenderEvent, setRequestedKalenderEvent] = useState<{
    eventId: string;
    nonce: number;
  } | null>(null);
  const kalenderEventJumpNonceRef = useRef(0);

  // Authentication State (Persisted across reloads until user explicitly logs out)
  const initialAuth = useMemo(() => readInitialAuthFromLocalStorage(), []);
  const [userRole, setUserRole] = useState<UserRole>(initialAuth.role);
  const [currentUsername, setCurrentUsername] = useState<string>(initialAuth.username);
  const [accountSession, setAccountSession] = useState<AccountSessionMeta>(initialAuth.session);
  const accountSessionRef = useRef<AccountSessionMeta>(accountSession);
  accountSessionRef.current = accountSession;

  const effectiveAccountType: MemberAccountType | undefined = useMemo(() => {
    if (accountSession.accountType) return accountSession.accountType;
    if (userRole === 'mitglied') return 'spieler';
    if (userRole === 'trainer') return 'trainer';
    if (userRole === 'kasse' || userRole === 'kassenwart') return 'kasse';
    return undefined;
  }, [userRole, accountSession.accountType]);

  const [memberAccounts, setMemberAccounts] = useState<MemberAccount[]>(() =>
    safeJsonParse<MemberAccount[]>('tghilgen04_member_accounts_v1', [])
  );
  const [memberCredentials, setMemberCredentials] = useState<Record<string, MemberCredentialSecret>>(() =>
    safeJsonParse<Record<string, MemberCredentialSecret>>('tghilgen04_admin_member_creds_v1', {})
  );
  const memberCredentialsRef = useRef<Record<string, MemberCredentialSecret>>(memberCredentials);
  memberCredentialsRef.current = memberCredentials;

  const deletedMemberAccountIdsRef = useRef<Set<string>>(
    new Set(safeJsonParse<string[]>('tghilgen04_deleted_member_account_ids_v1', []))
  );
  const processedRequestIdsRef = useRef<Set<string>>(new Set());
  const alertedPendingRequestIdsRef = useRef<Set<string>>(new Set());
  const seenPendingAlertIdsRef = useRef<Set<string>>(new Set());
  const cloudRequestIdsByAccountRef = useRef<Map<string, Set<string>>>(new Map());

  const rememberCloudRequestForAccount = useCallback((accountId: string, reqId: string) => {
    if (!accountId || !reqId) return;
    let set = cloudRequestIdsByAccountRef.current.get(accountId);
    if (!set) {
      set = new Set<string>();
      cloudRequestIdsByAccountRef.current.set(accountId, set);
    }
    set.add(reqId);
  }, []);

  const cleanupCloudRequestsForAccount = useCallback((accountId: string) => {
    if (!accountId) return;
    void deleteMemberRequestFromCloud(accountId);
    const tracked = cloudRequestIdsByAccountRef.current.get(accountId);
    if (tracked) {
      tracked.forEach((reqId) => {
        if (reqId && reqId !== accountId) {
          void deleteMemberRequestFromCloud(reqId);
        }
      });
      cloudRequestIdsByAccountRef.current.delete(accountId);
    }
  }, []);

  const lastLocalNominationSaveAtRef = useRef<number>(0);
  const lastLocalEventsSaveAtRef = useRef<number>(0);

  const broadcastAccountsSync = useCallback((reason: string) => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('tghilgen04_accounts_sync');
        ch.postMessage({ reason, atMs: Date.now() });
        ch.close();
      }
    } catch {
      // Ignore environments without BroadcastChannel
    }
  }, []);

  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loginModalInitialTab, setLoginModalInitialTab] = useState<
    'login' | 'register' | 'requests' | 'accounts' | 'log' | 'revisions' | 'password'
  >('login');
  const [loginModalPrefillUsername, setLoginModalPrefillUsername] = useState<string | null>(null);
  const [dismissedAdminReqIds, setDismissedAdminReqIds] = useState<string[]>([]);
  const [loginConfirmedPopup, setLoginConfirmedPopup] = useState<MemberAccount | null>(null);
  const [adminKasseAlerts, setAdminKasseAlerts] = useState<KasseAlertDoc[]>([]);
  const [dismissedKasseAlertIds, setDismissedKasseAlertIds] = useState<string[]>(() =>
    safeJsonParse<string[]>('tghilgen04_dismissed_kasse_alerts_v1', [])
  );
  const [adminRsvpAlerts, setAdminRsvpAlerts] = useState<RsvpAlertDoc[]>([]);
  const [dismissedRsvpAlertIds, setDismissedRsvpAlertIds] = useState<string[]>(() =>
    safeJsonParse<string[]>('tghilgen04_dismissed_rsvp_alerts_v1', [])
  );

  const openLoginModal = useCallback(
    (
      tab: 'login' | 'register' | 'requests' | 'accounts' | 'log' | 'revisions' | 'password' = 'login',
      prefill?: string
    ) => {
      setLoginModalPrefillUsername(prefill || null);
      setLoginModalInitialTab(tab);
      setIsLoginModalOpen(true);
    },
    []
  );

  // Persistent Squad state from 05.11.2026 baseline
  const [players, setPlayers] = useState<Player[]>(loadAndRestorePlayers);

  // Persistent Events & Calendar state from 05.11.2026 baseline (always keeps at least 6 upcoming Di/Do/Fr trainings)
  const [events, setEvents] = useState<TeamEvent[]>(() => {
    const rawEvents = safeJsonParse<TeamEvent[]>('tghilgen04_events_v4', INITIAL_EVENTS);
    const baseEvents = normalizeTeamEventsList(rawEvents, INITIAL_EVENTS);
    return ensureUpcomingTrainingsCount(baseEvents, 6);
  });

  // Persistent Trikotwäsche state
  const [trikotwaesche, setTrikotwaesche] = useState<TrikotwaescheItem[]>(() =>
    safeJsonParse('tghilgen04_trikotwaesche_v4', INITIAL_TRIKOTWAESCHE)
  );

  // Persistent Leibchenwäsche state (Donnerstags)
  const [leibchenItems, setLeibchenItems] = useState<LeibchenwaescheItem[]>(() =>
    safeJsonParse('tghilgen04_leibchen_v4', INITIAL_LEIBCHENWAESCHE)
  );

  // Persistent Match Nominations
  const [nominations, setNominations] = useState<MatchNomination[]>(() =>
    safeJsonParse('tghilgen04_nominations_v4', INITIAL_NOMINATIONS)
  );

  // Persistent Info-Tafel Announcements
  const [announcements, setAnnouncements] = useState<Announcement[]>(() => {
    const nowMs = Date.now();
    return safeJsonParse<Announcement[]>('tghilgen04_announcements_v4', INITIAL_ANNOUNCEMENTS).filter(
      (a) =>
        a &&
        !isAutoKasseReminderId(a.id) &&
        !isEventReminderAnnouncementExpired(a, events, nowMs)
    );
  });

  // Active in-app Push Notification popup + non-dropping queue
  const [activePushNotification, setActivePushNotification] = useState<Announcement | null>(null);
  const activePushNotificationRef = useRef<Announcement | null>(null);
  activePushNotificationRef.current = activePushNotification;
  const pushNotificationQueueRef = useRef<Announcement[]>([]);
  const [requestedInfoSection, setRequestedInfoSection] = useState<{
    section: 'aushange' | 'umfrage' | 'besucher' | 'mitglieder';
    pollId?: string;
    nonce: number;
  } | null>(null);
  const handleOpenPushNotificationRef = useRef<((ann: Announcement) => void) | null>(null);
  const syncCloudPushRegistrationsRef = useRef<(() => Promise<void>) | null>(null);

  // Persistent Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    safeJsonParse('tghilgen04_chat_v4', INITIAL_CHAT_MESSAGES)
  );
  const [chatSenderName, setChatSenderName] = useState<string>(() =>
    typeof window !== 'undefined' ? localStorage.getItem('tghilgen04_chat_display_name_v1') || '' : ''
  );

  // Persistent Verkauf (Einkaufsliste & Verkaufs-Chat) state
  const [verkaufItems, setVerkaufItems] = useState<VerkaufMaterialItem[]>(() =>
    sanitizeVerkaufItemsList(safeJsonParse<VerkaufMaterialItem[]>('tghilgen04_verkauf_items_v4', []))
  );
  const [verkaufMessages, setVerkaufMessages] = useState<ChatMessage[]>(() =>
    safeJsonParse<ChatMessage[]>('tghilgen04_verkauf_messages_v4', [])
  );
  const [verkaufMeta, setVerkaufMeta] = useState<VerkaufListMeta>(() => {
    const saved = safeJsonParse<VerkaufListMeta | null>('tghilgen04_verkauf_meta_v4', null);
    if (saved && typeof saved === 'object') {
      return {
        matchEventId: saved.matchEventId || '',
        opponent: saved.opponent || '',
        date: saved.date || '',
      };
    }
    const todayIso = new Date().toLocaleDateString('en-CA');
    const matches = events
      .filter((e) => e.type === 'spiel' || e.type === 'turnier')
      .sort((a, b) => a.date.localeCompare(b.date));
    const nextMatch = matches.find((e) => e.date >= todayIso) || matches[0];
    return {
      matchEventId: nextMatch?.id || '',
      opponent: nextMatch?.opponent || nextMatch?.title || '',
      date: nextMatch?.date || '',
    };
  });

  // Persistent Kasse contributions state from 05.11.2026 baseline
  const [contributions, setContributions] = useState<PlayerContributionRecord[]>(loadAndRestoreContributions);

  // Persistent Kasse transactions state from 05.11.2026 baseline
  const [transactions, setTransactions] = useState<KassenTransaction[]>(loadAndRestoreTransactions);

  // Persistent Carpool Rides & Requests state
  const [carpoolRides, setCarpoolRides] = useState<CarpoolRide[]>(() =>
    safeJsonParse('tghilgen04_carpools_v4', INITIAL_CARPOOLS)
  );

  const [carpoolRequests, setCarpoolRequests] = useState<CarpoolRequest[]>(() =>
    safeJsonParse('tghilgen04_carpool_requests_v4', INITIAL_CARPOOL_REQUESTS)
  );

  // Persistent Team Polls state on Digitale Info-Tafel (User Request)
  const [polls, setPolls] = useState<TeamPoll[]>(() =>
    safeJsonParse('tghilgen04_polls_v4', INITIAL_POLLS)
  );

  // Persistent Team Officials (Trainer, Co-Trainer, Kassenwart, IBAN/PayPal/Telefon)
  const [officials, setOfficials] = useState<TeamOfficial[]>(() =>
    safeJsonParse('tghilgen04_officials_v4', INITIAL_OFFICIALS)
  );

  // Persistent Official League Standings (live-synced from fussball.de & Firestore)
  const [standings, setStandings] = useState<LeagueStanding[]>(() =>
    safeJsonParse('tghilgen04_standings_v4', OFFICIAL_LEAGUE_STANDINGS)
  );
  const [standingsSyncedAt, setStandingsSyncedAt] = useState<string | null>(() =>
    typeof window !== 'undefined' ? localStorage.getItem('tghilgen04_standings_synced_at_v4') : null
  );
  const [isSyncingFussballDe, setIsSyncingFussballDe] = useState(false);
  const isSyncingFussballDeRef = useRef(false);

  // Persistent Admin Audit / Activity Log (Login & Änderungshistorie)
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>(() =>
    safeJsonParse('tghilgen04_activity_log_v4', [])
  );

  // Managed Login Passwords (editable by Admin) & SHA-256 Hashes (verified by LoginModal)
  const [rolePasswords, setRolePasswords] = useState<RolePasswords>(() =>
    safeJsonParse('tghilgen04_role_passwords_v4', DEFAULT_ROLE_PASSWORDS)
  );
  const [rolePasswordHashes, setRolePasswordHashes] = useState<RolePasswordHashes | null>(() =>
    safeJsonParse<RolePasswordHashes | null>('tghilgen04_role_password_hashes_v4', null)
  );

  useEffect(() => {
    if (rolePasswordHashes) return;
    let active = true;
    computeRolePasswordHashes(rolePasswords)
      .then((hashes) => {
        if (!active) return;
        setRolePasswordHashes(hashes);
        safeSetItem('tghilgen04_role_password_hashes_v4', JSON.stringify(hashes));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [rolePasswords, rolePasswordHashes]);

  // Persistent Taktiktafel Starting Lineup (persisted locally + synced via cloud)
  const [taktikConfig, setTaktikConfig] = useState<TaktikBoardConfig>(() =>
    safeJsonParse('tghilgen04_taktik_v4', DEFAULT_TAKTIK_CONFIG)
  );

  // Persistent Team Bilder-Galerie (persisted locally + IndexedDB + chunked cloud sync)
  const [galleryItems, setGalleryItems] = useState<GalleryImage[]>(() =>
    safeJsonParse<GalleryImage[]>('tghilgen04_gallery_v4', [])
  );

  const sanitizeClubProfileDesign = (profile: ClubProfile): ClubProfile => {
    const styles = profile?.uiCustomDesign?.elementStyles;
    if (!styles || typeof styles !== 'object') return profile;
    const LEGACY_KADER_PREFIX =
      'kader::path:div:nth-of-type(1) > div:nth-of-type(2) > div:nth-of-type(2) > div:nth-of-type(1) > ';
    let changed = false;
    const nextStyles: typeof styles = {};
    for (const [key, val] of Object.entries(styles)) {
      const isLegacyEmilShift =
        key.startsWith(LEGACY_KADER_PREFIX) &&
        Boolean(val) &&
        typeof val === 'object' &&
        (val as { offsetY?: number }).offsetY === -24 &&
        Object.keys(val).every((k) => k === 'offsetY');
      if (isLegacyEmilShift) {
        changed = true;
        continue;
      }
      nextStyles[key] = val;
    }
    if (!changed) return profile;
    return {
      ...profile,
      uiCustomDesign: {
        ...profile.uiCustomDesign,
        elementStyles: nextStyles,
      },
    };
  };

  // Persistent Editable Club Profile (persisted locally + IndexedDB + Firestore team_sections/club_profile)
  const [clubProfile, setClubProfile] = useState<ClubProfile>(() =>
    sanitizeClubProfileDesign(safeJsonParse<ClubProfile>('tghilgen04_club_profile_v4', INITIAL_CLUB_PROFILE))
  );

  // Persistent Visitor Logs (per-device daily & weekly visits; excludes Admin)
  const [visitorLogs, setVisitorLogs] = useState<VisitorLogEntry[]>(() =>
    safeJsonParse<VisitorLogEntry[]>('tghilgen04_visitor_logs_v1', []).filter(
      (v) => v && v.role !== 'admin' && v.role !== 'admin2' && v.accountType !== 'admin'
    )
  );

  // Modals state
  const [isTerminModalOpen, setIsTerminModalOpen] = useState(false);
  const [isPlayerModalOpen, setIsPlayerModalOpen] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [isAddPlayerMode, setIsAddPlayerMode] = useState(false);
  const [isClubModalOpen, setIsClubModalOpen] = useState(false);
  const [isClubModalEditMode, setIsClubModalEditMode] = useState(false);
  const [isMitgliedEinladenOpen, setIsMitgliedEinladenOpen] = useState(false);
  const [isNotifyModalOpen, setIsNotifyModalOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null);
  const [isDesignStudioOpen, setIsDesignStudioOpen] = useState(false);
  const [designDraftPreview, setDesignDraftPreview] = useState<UiCustomDesignConfig | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (userRole !== 'admin' && userRole !== 'admin2' && userRole !== 'trainer') {
      setIsDesignStudioOpen(false);
      setDesignDraftPreview(null);
    }
  }, [userRole]);

  // Purge yesterday's broken v5/v6 keys on load so 05.11.2026 state remains clean
  useEffect(() => {
    try {
      localStorage.removeItem('tghilgen04_players_v6');
      localStorage.removeItem('tghilgen04_players_v5');
      localStorage.removeItem('tghilgen04_events_v6');
      localStorage.removeItem('tghilgen04_events_v5');
      localStorage.removeItem('tghilgen04_contributions_v6');
      localStorage.removeItem('tghilgen04_contributions_v5');
      localStorage.removeItem('tghilgen04_transactions_v6');
      localStorage.removeItem('tghilgen04_transactions_v5');
      localStorage.removeItem('tghilgen04_carpools_v6');
      localStorage.removeItem('tghilgen04_carpools_v5');
      localStorage.removeItem('tghilgen04_carpool_requests_v6');
      localStorage.removeItem('tghilgen04_carpool_requests_v5');
      localStorage.removeItem('tghilgen04_role_v5');
      localStorage.removeItem('tghilgen04_username_v5');

      // Purge any broken Unsplash stock URLs and ensure generated player avatars exist
      setPlayers((currentPlayers) => {
        let changed = false;
        const cleaned = currentPlayers.map((p) => {
          const hasBrokenUnsplash =
            p.photoUrl &&
            (p.photoUrl.includes('unsplash.com') ||
              p.photoUrl.includes('images.unsplash'));
          if (hasBrokenUnsplash || !p.photoUrl) {
            changed = true;
            return {
              ...p,
              photoUrl: getPlayerAvatarUrl(p.firstName, Number(p.number) || 1, p.position),
            };
          }
          return p;
        });
        return changed ? cleaned : currentPlayers;
      });
    } catch (e) {}

    // Clean transient ?invite / ?guest / ?role params from address bar so future reloads don't touch session
    try {
      if (typeof window !== 'undefined' && window.location.search) {
        const url = new URL(window.location.href);
        if (url.searchParams.has('invite') || url.searchParams.has('guest') || url.searchParams.has('role')) {
          url.searchParams.delete('invite');
          url.searchParams.delete('guest');
          url.searchParams.delete('role');
          window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        }
      }
    } catch {
      // ignored
    }

    // Hydrate from IndexedDB (recovers photos/work/auth even if localStorage quota was exceeded) & compress oversized raw images
    let cancelled = false;
    (async () => {
      try {
        const [idbSnap, idbPhotos, idbGalleryPhotos, idbAuth, cacheAuth] = await Promise.all([
          loadSnapshotFromIndexedDB(),
          loadPlayerPhotosFromIndexedDB(),
          loadGalleryPhotosFromIndexedDB(),
          loadAuthSessionFromIndexedDB(),
          readAuthFromCacheStorage(),
        ]);
        if (cancelled) return;

        // Pick newest persisted auth record across IndexedDB and CacheStorage; restore if member/role hasn't explicitly logged out
        const authCandidates = [idbAuth, cacheAuth].filter(
          (a): a is PersistedAuthSession => Boolean(a && typeof a === 'object')
        );
        authCandidates.sort((a, b) => Number(b.savedAtMs || 0) - Number(a.savedAtMs || 0));
        const bestAsyncAuth = authCandidates[0] || null;

        if (
          bestAsyncAuth &&
          !bestAsyncAuth.manualLogout &&
          bestAsyncAuth.userRole &&
          bestAsyncAuth.userRole !== 'guest' &&
          latestStateRef.current.userRole === 'guest'
        ) {
          const restoredRole = bestAsyncAuth.userRole as UserRole;
          const restoredName = bestAsyncAuth.currentUsername || 'Mitglied';
          const restoredSession: AccountSessionMeta = bestAsyncAuth.accountSession || {};
          const isDeletedMember =
            restoredRole === 'mitglied' &&
            restoredSession.accountId &&
            deletedMemberAccountIdsRef.current.has(restoredSession.accountId);
          if (!isDeletedMember) {
            latestStateRef.current.userRole = restoredRole;
            latestStateRef.current.currentUsername = restoredName;
            accountSessionRef.current = restoredSession;
            setUserRole(restoredRole);
            setCurrentUsername(restoredName);
            setAccountSession(restoredSession);
            persistAuthSessionToStorage(restoredRole, restoredName, restoredSession, false);
          }
        }

        const localUpdatedAt = Number(localStorage.getItem('tghilgen04_local_updated_at_v4') || '0');
        const hasNewerIdbSnap = Boolean(idbSnap && idbSnap.savedAtMs > localUpdatedAt);

        if (hasNewerIdbSnap && idbSnap) {
          if (Array.isArray(idbSnap.events) && !cloudEventsAppliedRef.current) {
            const hydratedEvents = normalizeTeamEventsList(idbSnap.events, latestStateRef.current.events);
            latestStateRef.current.events = hydratedEvents;
            setEvents(hydratedEvents);
          }
          if (Array.isArray(idbSnap.contributions)) {
            cloudKasseAppliedRef.current = true;
            setContributions(idbSnap.contributions);
          }
          if (Array.isArray(idbSnap.transactions)) setTransactions(idbSnap.transactions);
          if (Array.isArray(idbSnap.nominations)) setNominations(idbSnap.nominations);
          if (Array.isArray(idbSnap.trikotwaesche)) setTrikotwaesche(idbSnap.trikotwaesche);
          if (Array.isArray(idbSnap.leibchenItems)) setLeibchenItems(idbSnap.leibchenItems);
          if (Array.isArray(idbSnap.announcements)) {
            setAnnouncements(idbSnap.announcements.filter((a) => a && !isAutoKasseReminderId(a.id)));
          }
          if (Array.isArray(idbSnap.officials) && !cloudOfficialsAppliedRef.current) {
            const mergedOff = mergeOfficialsPreservingPayments(
              latestStateRef.current.officials,
              idbSnap.officials
            );
            latestStateRef.current.officials = mergedOff;
            setOfficials(mergedOff);
          }
          if (Array.isArray(idbSnap.chatMessages)) setChatMessages(idbSnap.chatMessages);
          if (Array.isArray(idbSnap.verkaufItems)) {
            setVerkaufItems(sanitizeVerkaufItemsList(idbSnap.verkaufItems));
          }
          if (Array.isArray(idbSnap.verkaufMessages)) setVerkaufMessages(idbSnap.verkaufMessages);
          if (idbSnap.verkaufMeta && typeof idbSnap.verkaufMeta === 'object') {
            setVerkaufMeta(idbSnap.verkaufMeta);
          }
          if (Array.isArray(idbSnap.carpoolRides)) setCarpoolRides(idbSnap.carpoolRides);
          if (Array.isArray(idbSnap.carpoolRequests)) setCarpoolRequests(idbSnap.carpoolRequests);
          if (Array.isArray(idbSnap.polls)) setPolls(idbSnap.polls);
          if (Array.isArray(idbSnap.standings) && idbSnap.standings.length > 0) {
            setStandings(idbSnap.standings);
          }
          if (idbSnap.standingsSyncedAt) {
            setStandingsSyncedAt(idbSnap.standingsSyncedAt);
          }
          if (Array.isArray(idbSnap.activityLog)) {
            setActivityLog(idbSnap.activityLog);
          }
          if (idbSnap.rolePasswords) {
            setRolePasswords(idbSnap.rolePasswords);
          }
          if (idbSnap.rolePasswordHashes) {
            setRolePasswordHashes(idbSnap.rolePasswordHashes);
          }
          if (idbSnap.taktikConfig && Array.isArray(idbSnap.taktikConfig.positions)) {
            setTaktikConfig(idbSnap.taktikConfig);
          }
          if (idbSnap.clubProfile && idbSnap.clubProfile.clubName) {
            setClubProfile(sanitizeClubProfileDesign(idbSnap.clubProfile));
          }
          if (Array.isArray(idbSnap.visitorLogs)) {
            setVisitorLogs((prev) => mergeVisitorLogs(prev, idbSnap.visitorLogs!));
          }
          if (Array.isArray(idbSnap.memberAccounts)) {
            const cleaned = idbSnap.memberAccounts.filter(
              (acc) => acc && acc.id && !deletedMemberAccountIdsRef.current.has(acc.id)
            );
            setMemberAccounts(cleaned);
          }
          if (Array.isArray(idbSnap.galleryItems)) {
            setGalleryItems(
              idbSnap.galleryItems.map((g) => ({
                ...g,
                imageUrl: idbGalleryPhotos[g.id] || g.imageUrl || '',
              }))
            );
          }
          if (
            Array.isArray(idbSnap.players) &&
            idbSnap.players.length > 0 &&
            !cloudPlayersAppliedRef.current
          ) {
            const hydratedPlayers = sortPlayersByJersey(
              idbSnap.players.map((p) => ({
                ...p,
                photoUrl:
                  (idbPhotos[p.id] && !idbPhotos[p.id].startsWith('data:image/svg+xml')
                    ? idbPhotos[p.id]
                    : p.photoUrl) || getPlayerAvatarUrl(p.firstName, Number(p.number) || 1, p.position),
              }))
            );
            latestStateRef.current.players = hydratedPlayers;
            setPlayers(hydratedPlayers);
          }
        } else {
          if (Object.keys(idbPhotos).length > 0) {
            setPlayers((prev) => {
              let anyRestored = false;
              const next = prev.map((p) => {
                const isGenericSvg = !p.photoUrl || p.photoUrl.startsWith('data:image/svg+xml');
                const savedCustom = idbPhotos[p.id];
                if (isGenericSvg && savedCustom && !savedCustom.startsWith('data:image/svg+xml')) {
                  anyRestored = true;
                  return { ...p, photoUrl: savedCustom };
                }
                return p;
              });
              return anyRestored ? next : prev;
            });
          }
          if (Object.keys(idbGalleryPhotos).length > 0) {
            setGalleryItems((prev) => {
              let changed = false;
              const next = prev.map((g) => {
                if (!g.imageUrl && idbGalleryPhotos[g.id]) {
                  changed = true;
                  return { ...g, imageUrl: idbGalleryPhotos[g.id] };
                }
                return g;
              });
              return changed ? next : prev;
            });
          }
        }

        // Compress any oversized raw uploaded data URLs currently held in players state
        const currentList = latestStateRef.current.players;
        const needsCompression = currentList.some(
          (p) =>
            p.photoUrl &&
            p.photoUrl.startsWith('data:image/') &&
            !p.photoUrl.startsWith('data:image/svg+xml') &&
            p.photoUrl.length > 38000
        );
        if (needsCompression) {
          const compacted = await Promise.all(
            currentList.map(async (p) => {
              if (
                p.photoUrl &&
                p.photoUrl.startsWith('data:image/') &&
                !p.photoUrl.startsWith('data:image/svg+xml') &&
                p.photoUrl.length > 38000
              ) {
                const compressed = await compressPhotoDataUrl(p.photoUrl);
                return compressed ? { ...p, photoUrl: compressed } : p;
              }
              return p;
            })
          );
          if (!cancelled) {
            setPlayers(compacted);
            persistPlayersToLocalStorage(compacted);
            savePlayerPhotosToIndexedDB(extractCustomPhotoMap(compacted)).catch(() => {});
          }
        }
      } catch (err) {
        console.warn('IndexedDB hydration warning:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Save non-guest active role/username safely without overwriting storage with 'guest' on mount race
  useEffect(() => {
    if (userRole !== 'guest') {
      safeSetItem('tghilgen04_role_v4', userRole);
      safeSetItem('tghilgen04_username_v4', currentUsername);
      persistAuthSessionToStorage(userRole, currentUsername, accountSession, false);
    }
  }, [userRole, currentUsername, accountSession]);

  useEffect(() => {
    persistPlayersToLocalStorage(players);
    savePlayerPhotosToIndexedDB(extractCustomPhotoMap(players)).catch(() => {});
  }, [players]);

  useEffect(() => {
    safeSetItem('tghilgen04_events_v4', JSON.stringify(events));
  }, [events]);

  useEffect(() => {
    safeSetItem('tghilgen04_trikotwaesche_v4', JSON.stringify(trikotwaesche));
  }, [trikotwaesche]);

  useEffect(() => {
    safeSetItem('tghilgen04_leibchen_v4', JSON.stringify(leibchenItems));
  }, [leibchenItems]);

  useEffect(() => {
    safeSetItem('tghilgen04_nominations_v4', JSON.stringify(nominations));
  }, [nominations]);

  useEffect(() => {
    safeSetItem('tghilgen04_announcements_v4', JSON.stringify(announcements));
  }, [announcements]);

  useEffect(() => {
    safeSetItem('tghilgen04_chat_v4', JSON.stringify(chatMessages));
  }, [chatMessages]);

  useEffect(() => {
    safeSetItem('tghilgen04_chat_display_name_v1', chatSenderName);
  }, [chatSenderName]);

  useEffect(() => {
    safeSetItem('tghilgen04_verkauf_items_v4', JSON.stringify(verkaufItems));
  }, [verkaufItems]);

  useEffect(() => {
    safeSetItem('tghilgen04_verkauf_messages_v4', JSON.stringify(verkaufMessages));
  }, [verkaufMessages]);

  useEffect(() => {
    safeSetItem('tghilgen04_verkauf_meta_v4', JSON.stringify(verkaufMeta));
  }, [verkaufMeta]);

  useEffect(() => {
    safeSetItem('tghilgen04_contributions_v4', JSON.stringify(contributions));
  }, [contributions]);

  useEffect(() => {
    safeSetItem('tghilgen04_transactions_v4', JSON.stringify(transactions));
  }, [transactions]);

  useEffect(() => {
    safeSetItem('tghilgen04_carpools_v4', JSON.stringify(carpoolRides));
  }, [carpoolRides]);

  useEffect(() => {
    safeSetItem('tghilgen04_carpool_requests_v4', JSON.stringify(carpoolRequests));
  }, [carpoolRequests]);

  useEffect(() => {
    safeSetItem('tghilgen04_polls_v4', JSON.stringify(polls));
  }, [polls]);

  useEffect(() => {
    safeSetItem('tghilgen04_officials_v4', JSON.stringify(officials));
  }, [officials]);

  useEffect(() => {
    safeSetItem('tghilgen04_standings_v4', JSON.stringify(standings));
  }, [standings]);

  useEffect(() => {
    safeSetItem('tghilgen04_activity_log_v4', JSON.stringify(activityLog));
  }, [activityLog]);

  useEffect(() => {
    safeSetItem('tghilgen04_role_passwords_v4', JSON.stringify(rolePasswords));
  }, [rolePasswords]);

  useEffect(() => {
    if (rolePasswordHashes) {
      safeSetItem('tghilgen04_role_password_hashes_v4', JSON.stringify(rolePasswordHashes));
    }
  }, [rolePasswordHashes]);

  useEffect(() => {
    safeSetItem('tghilgen04_taktik_v4', JSON.stringify(taktikConfig));
  }, [taktikConfig]);

  useEffect(() => {
    persistGalleryToLocalStorage(galleryItems);
    saveGalleryPhotosToIndexedDB(extractGalleryPhotoMap(galleryItems)).catch(() => {});
  }, [galleryItems]);

  useEffect(() => {
    safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(clubProfile));
  }, [clubProfile]);

  useEffect(() => {
    safeSetItem('tghilgen04_visitor_logs_v1', JSON.stringify(visitorLogs));
  }, [visitorLogs]);

  useEffect(() => {
    safeSetItem('tghilgen04_member_accounts_v1', JSON.stringify(memberAccounts));
  }, [memberAccounts]);

  useEffect(() => {
    safeSetItem('tghilgen04_admin_member_creds_v1', JSON.stringify(memberCredentials));
  }, [memberCredentials]);

  useEffect(() => {
    safeSetItem('tghilgen04_account_session_v1', JSON.stringify(accountSession));
  }, [accountSession]);

  // Keep contributions clean against explicit deleted player blacklist (without wiping synced rows mid-load)
  useEffect(() => {
    const deletedIds = safeJsonParse<string[]>('tghilgen04_deleted_player_ids', []).map((x) =>
      String(x).toLowerCase().trim()
    );
    if (deletedIds.length === 0) return;

    setContributions((prev) => {
      const filtered = prev.filter((c) => {
        const idLower = String(c.playerId || '').toLowerCase().trim();
        const nameLower = String(c.playerName || '').toLowerCase().trim();
        return !deletedIds.includes(idLower) && !deletedIds.includes(nameLower);
      });
      if (filtered.length !== prev.length) {
        safeSetItem('tghilgen04_contributions_v4', JSON.stringify(filtered));
        return filtered;
      }
      return prev;
    });
  }, [players]);

  const [isManualSaving, setIsManualSaving] = useState(false);
  const [isManualSavedSuccess, setIsManualSavedSuccess] = useState(false);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState<boolean>(false);
  const [googleAuthEmail, setGoogleAuthEmail] = useState<string | null>(null);
  const [isPublishingToCloud, setIsPublishingToCloud] = useState<boolean>(false);
  const [isCloudPublishedSuccess, setIsCloudPublishedSuccess] = useState<boolean>(false);
  const [isRefreshingFromCloud, setIsRefreshingFromCloud] = useState<boolean>(false);
  const [lastCloudSyncMeta, setLastCloudSyncMeta] = useState<CloudSyncMeta | null>(null);
  const [cloudPublishWarning, setCloudPublishWarning] = useState<{ email: string | null } | null>(null);
  const [dismissedCloudConnectBanner, setDismissedCloudConnectBanner] = useState<boolean>(false);
  const [isConnectingFirebaseAdmin, setIsConnectingFirebaseAdmin] = useState<boolean>(false);
  const [remotePendingLoginSignalAtMs, setRemotePendingLoginSignalAtMs] = useState<number | null>(null);
  const [remotePendingSyncSignalAtMs, setRemotePendingSyncSignalAtMs] = useState<number | null>(null);
  const lastSeenLoginSignalAtRef = useRef<number>(Date.now() - 10 * 60_000);
  const lastSeenSyncSignalAtRef = useRef<number>(Date.now() - 10 * 60_000);
  const [saveRevisions, setSaveRevisions] = useState<SaveRevisionEntry[]>([]);
  const saveRevisionsRef = useRef<SaveRevisionEntry[]>([]);
  saveRevisionsRef.current = saveRevisions;
  const [isLoadingRevisions, setIsLoadingRevisions] = useState<boolean>(false);
  const [isRestoringRevision, setIsRestoringRevision] = useState<boolean>(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const localPublishIdsRef = useRef<Set<string>>(new Set());
  const toastedPublishIdsRef = useRef<Set<string>>(new Set());
  const initialSyncSettledRef = useRef<boolean>(false);
  const serverTeamStateVersionRef = useRef<number>(0);
  const cloudEventsAppliedRef = useRef<boolean>(false);
  const cloudPlayersAppliedRef = useRef<boolean>(false);
  const cloudKasseAppliedRef = useRef<boolean>(false);
  const cloudOfficialsAppliedRef = useRef<boolean>(false);
  const sessionStartedAtMsRef = useRef<number>(Date.now());
  const latestCloudEventsUpdatedAtMsRef = useRef<number>(
    typeof window !== 'undefined'
      ? Number(localStorage.getItem('tghilgen04_cloud_events_ts_v1') || '0')
      : 0
  );
  const latestCloudPlayersUpdatedAtMsRef = useRef<number>(
    typeof window !== 'undefined'
      ? Number(localStorage.getItem('tghilgen04_cloud_players_ts_v1') || '0')
      : 0
  );
  const cloudPhotosMapRef = useRef<Record<string, string>>({});
  const cloudGalleryPhotosMapRef = useRef<Record<string, string>>({});
  const cloudContactsMapRef = useRef<Record<string, { phone?: string; parentContact?: string }>>({});
  const latestFussballDeMatchesRef = useRef<FussballDeParsedMatch[]>([]);
  const autoCloudSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoRelaySyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoInboxSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAutoSyncRef = useRef<boolean>(false);
  const pendingAutoRelayKeysRef = useRef<Set<string> | null>(new Set());
  const pendingAutoCloudKeysRef = useRef<Set<string> | null>(new Set());
  const pendingAutoInboxKeysRef = useRef<Set<TeamSyncSectionKey>>(new Set());
  const lastLocalSectionSaveAtRef = useRef<Record<string, number>>({});
  const processedTeamSyncInboxIdsRef = useRef<Set<string>>(new Set());
  const lastCloudPullMsRef = useRef<number>(0);
  const lastCloudAccountsPollMsRef = useRef<number>(0);
  const geoRefreshDoneRef = useRef<boolean>(false);
  const seenPushIdsRef = useRef<Set<string>>(
    new Set(safeJsonParse<string[]>('tghilgen04_seen_push_ids_v1', []))
  );
  const deletedAnnouncementIdsRef = useRef<Set<string>>(
    new Set(safeJsonParse<string[]>('tghilgen04_deleted_announcement_ids_v1', []))
  );
  const processedChatInboxIdsRef = useRef<Set<string>>(new Set());
  const recentlySentChatIdsRef = useRef<Map<string, number>>(new Map());
  const recentlyDeletedChatIdsRef = useRef<Map<string, number>>(new Map());
  const ackedKasseAlertIdsRef = useRef<Set<string>>(
    new Set(safeJsonParse<string[]>('tghilgen04_dismissed_kasse_alerts_v1', []))
  );
  const notifiedKasseBrowserIdsRef = useRef<Set<string>>(new Set());
  const ackedRsvpAlertIdsRef = useRef<Set<string>>(
    new Set(safeJsonParse<string[]>('tghilgen04_dismissed_rsvp_alerts_v1', []))
  );
  const notifiedRsvpBrowserIdsRef = useRef<Set<string>>(new Set());
  const lastSyncedEventsSigRef = useRef<string>('');
  const lastSyncedKasseRemSigRef = useRef<string>('');
  const lastKnownKasseSigRef = useRef<string>('');
  const allowedPlayerIdsRef = useRef<string[] | null>(null);
  const lastExplicitKasseAlertAtRef = useRef<number>(0);
  const didInitCalibAndTrainingsRef = useRef<boolean>(false);
  const lastAppliedCloudEventsPubIdRef = useRef<string>('');
  const lastAppliedCloudPlayersPubIdRef = useRef<string>('');
  const lastCloudPresencePingMsRef = useRef<number>(0);
  const lastCloudVisitorPingMsRef = useRef<number>(0);
  const lastCloudVisitorPingKeyRef = useRef<string>('');
  const processedPresencePingIdsRef = useRef<Set<string>>(new Set());
  const processedVisitorPingIdsRef = useRef<Set<string>>(new Set());

  const PENDING_SECTIONS_KEY = 'tghilgen04_pending_sections_v1';
  const ALL_SYNCABLE_CLOUD_SECTIONS = useRef<readonly string[]>([
    'events',
    'players_public',
    'nominations',
    'trikotwaesche',
    'leibchen',
    'announcements',
    'officials',
    'polls',
    'carpools',
    'verkauf',
    'kasse',
    'taktik',
    'gallery',
    'club_profile',
  ]);

  const getPendingSectionsMap = useCallback((): Record<string, number> => {
    try {
      const raw = localStorage.getItem(PENDING_SECTIONS_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
    } catch {
      return {};
    }
  }, []);

  const markPendingSections = useCallback(
    (sectionKeys: readonly string[], tsMs = Date.now()) => {
      if (!sectionKeys || sectionKeys.length === 0) return;
      const map = { ...getPendingSectionsMap() };
      for (const sec of sectionKeys) {
        if (sec) map[sec] = Math.max(Number(map[sec] || 0), tsMs);
      }
      safeSetItem(PENDING_SECTIONS_KEY, JSON.stringify(map));
    },
    [getPendingSectionsMap]
  );

  const clearPendingSections = useCallback(
    (sectionKeys?: readonly string[]) => {
      try {
        if (!sectionKeys) {
          localStorage.removeItem(PENDING_SECTIONS_KEY);
          localStorage.removeItem('tghilgen04_pending_local_sync_v1');
          return;
        }
        const map = { ...getPendingSectionsMap() };
        for (const sec of sectionKeys) {
          delete map[sec];
        }
        if (Object.keys(map).length === 0) {
          localStorage.removeItem(PENDING_SECTIONS_KEY);
          localStorage.removeItem('tghilgen04_pending_local_sync_v1');
        } else {
          safeSetItem(PENDING_SECTIONS_KEY, JSON.stringify(map));
        }
      } catch {}
    },
    [getPendingSectionsMap]
  );

  const isSectionLocallyDirty = useCallback(
    (sectionKey: string, incomingUpdatedAtMs?: number, forceAccept = false): boolean => {
      if (forceAccept) return false;
      const nowMs = Date.now();
      const memTs = Number(lastLocalSectionSaveAtRef.current[sectionKey] || 0);
      if (memTs > 0 && nowMs - memTs < 8000) {
        if (!incomingUpdatedAtMs || incomingUpdatedAtMs <= memTs) {
          return true;
        }
      }
      if (latestStateRef.current.userRole === 'guest') return false;
      const pendingMap = getPendingSectionsMap();
      const pendingTs = Number(pendingMap[sectionKey] || 0);
      if (pendingTs > 0) {
        if (incomingUpdatedAtMs && incomingUpdatedAtMs > pendingTs) {
          clearPendingSections([sectionKey]);
          return false;
        }
        return true;
      }
      return false;
    },
    [getPendingSectionsMap, clearPendingSections]
  );

  const areMemberAccountsEqual = useCallback(
    (a: MemberAccount[], b: MemberAccount[]): boolean => {
      if (a === b) return true;
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        const x = a[i];
        const y = b[i];
        if (
          x.id !== y.id ||
          x.username !== y.username ||
          x.displayName !== y.displayName ||
          x.accountType !== y.accountType ||
          x.linkedPlayerId !== y.linkedPlayerId ||
          x.status !== y.status ||
          x.passwordHash !== y.passwordHash ||
          (x.passwordUpdatedAtMs || 0) !== (y.passwordUpdatedAtMs || 0) ||
          (x.approvedAtMs || 0) !== (y.approvedAtMs || 0) ||
          (x.loginCount || 0) !== (y.loginCount || 0)
        ) {
          return false;
        }
      }
      return true;
    },
    []
  );

  const arePlayersEqual = useCallback((a: Player[], b: Player[]): boolean => {
    if (a === b) return true;
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      const y = b[i];
      if (
        x.id !== y.id ||
        x.number !== y.number ||
        x.firstName !== y.firstName ||
        (x.lastName || '') !== (y.lastName || '') ||
        x.position !== y.position ||
        x.status !== y.status ||
        Boolean(x.isOffline) !== Boolean(y.isOffline) ||
        Boolean(x.isCaptain) !== Boolean(y.isCaptain) ||
        Boolean(x.isViceCaptain) !== Boolean(y.isViceCaptain) ||
        x.starRating !== y.starRating ||
        x.goals !== y.goals ||
        x.assists !== y.assists ||
        x.matchesPlayed !== y.matchesPlayed ||
        x.trainingAttendedCount !== y.trainingAttendedCount ||
        x.trainingMissedCount !== y.trainingMissedCount ||
        (x.photoUrl || '') !== (y.photoUrl || '')
      ) {
        return false;
      }
    }
    return true;
  }, []);

  const mergeIncomingChatMessages = useCallback(
    (incoming: ChatMessage[], currentLocal: ChatMessage[]): ChatMessage[] => {
      const now = Date.now();
      for (const [k, ts] of recentlySentChatIdsRef.current.entries()) {
        if (now - ts > 15000) recentlySentChatIdsRef.current.delete(k);
      }
      for (const [k, ts] of recentlyDeletedChatIdsRef.current.entries()) {
        if (now - ts > 15000) recentlyDeletedChatIdsRef.current.delete(k);
      }

      const filteredIncoming = incoming.filter((m) => {
        if (!m || !m.id) return false;
        const delTs = recentlyDeletedChatIdsRef.current.get(m.id);
        return !delTs || now - delTs > 15000;
      });
      const incomingIds = new Set(filteredIncoming.map((m) => m.id));
      const optimisticExtras = currentLocal.filter((m) => {
        if (!m || !m.id || incomingIds.has(m.id)) return false;
        const sentTs = recentlySentChatIdsRef.current.get(m.id);
        return Boolean(sentTs && now - sentTs <= 15000);
      });
      return optimisticExtras.length > 0
        ? [...filteredIncoming, ...optimisticExtras]
        : filteredIncoming;
    },
    []
  );

  const doesPushMatchCurrentUser = useCallback(
    (ann: Announcement, role: UserRole, username: string): boolean => {
      if (!ann.targetType || ann.targetType === 'all') return true;
      if (isAutoKasseReminderId(ann.id) && (role === 'admin' || role === 'admin2')) {
        return false;
      }
      if (role === 'admin' || role === 'admin2') return true;
      if (ann.targetType === 'group') {
        if (!ann.targetGroup || ann.targetGroup === 'alle') return true;
        if (ann.targetGroup === 'trainer') return role === 'trainer';
        if (ann.targetGroup === 'kasse') return role === 'kasse' || role === 'kassenwart';
        if (ann.targetGroup === 'spieler' || ann.targetGroup === 'eltern') {
          return role === 'mitglied' || role === 'trainer';
        }
        return true;
      }
      if (ann.targetType === 'person') {
        if (ann.targetPersonId) {
          const idCandidates = new Set<string>();
          if (Array.isArray(allowedPlayerIdsRef.current)) {
            for (const pid of allowedPlayerIdsRef.current) {
              if (pid) idCandidates.add(pid);
            }
          }
          const sess = accountSessionRef.current;
          if (sess?.accountId) idCandidates.add(sess.accountId);
          if (sess?.linkedPlayerId) {
            for (const token of sess.linkedPlayerId.split(',')) {
              const trimmed = token.trim();
              if (trimmed) idCandidates.add(trimmed);
            }
          }
          const userLowerForAcc = (username || '').toLowerCase().trim();
          const matchedAccount = (latestStateRef.current.memberAccounts || []).find(
            (acc) =>
              acc &&
              acc.status === 'approved' &&
              ((sess?.accountId && acc.id === sess.accountId) ||
                (userLowerForAcc && acc.username.toLowerCase().trim() === userLowerForAcc))
          );
          if (matchedAccount?.id) idCandidates.add(matchedAccount.id);
          if (matchedAccount?.linkedPlayerId) {
            for (const token of matchedAccount.linkedPlayerId.split(',')) {
              const trimmed = token.trim();
              if (trimmed) idCandidates.add(trimmed);
            }
          }
          if (idCandidates.has(ann.targetPersonId)) {
            return true;
          }
        }
        const target = (ann.targetPersonName || '').toLowerCase().trim();
        const userLower = (username || '').toLowerCase().trim();
        if (!target && !ann.targetPersonId) return true;
        if (target) {
          const targetFirst = target.split(/\s+/)[0];
          const userFirst = userLower.split(/[\s(]+/)[0];
          if (userLower.includes(target) || (targetFirst && userLower.includes(targetFirst))) {
            return true;
          }
          if (userFirst && userFirst !== 'gast' && userFirst !== 'mitglied' && target.includes(userFirst)) {
            return true;
          }
        }
        return false;
      }
      return true;
    },
    []
  );

  const getPushSeenKey = (ann: Announcement): string =>
    ann.updatedAtMs ? `${ann.id}@${ann.updatedAtMs}` : ann.id;

  const dismissActivePushNotification = useCallback(() => {
    const next = pushNotificationQueueRef.current.shift() || null;
    activePushNotificationRef.current = next;
    setActivePushNotification(next);
  }, []);

  const playAdminAlertChimeAndNotification = useCallback((title: string, body: string) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const notes = [880, 1174.66];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.14);
          gain.gain.setValueAtTime(0.08, now + idx * 0.14);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.12);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.14);
          osc.stop(now + idx * 0.14 + 0.13);
        });
        setTimeout(() => {
          void ctx.close().catch(() => {});
        }, 600);
      }
    } catch {
      // Ignore audio blocked errors
    }
    try {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        if ('serviceWorker' in navigator) {
          void navigator.serviceWorker.ready
            .then((reg) =>
              reg.showNotification(`TG Hilgen 04 C1 · ${title}`, {
                body,
                tag: `admin-login-alert-${Math.floor(Date.now() / 5000)}`,
              })
            )
            .catch(() => {
              new Notification(`TG Hilgen 04 C1 · ${title}`, { body });
            });
        } else {
          new Notification(`TG Hilgen 04 C1 · ${title}`, { body });
        }
      }
    } catch {
      // Ignore browser notification errors
    }
  }, []);

  const triggerIncomingPushAlert = useCallback(
    (ann: Announcement) => {
      if (!ann || !ann.id) return;
      const seenKey = getPushSeenKey(ann);
      if (seenPushIdsRef.current.has(seenKey)) return;
      if (!ann.updatedAtMs && seenPushIdsRef.current.has(ann.id)) return;
      seenPushIdsRef.current.add(seenKey);
      const recentSeen = Array.from(seenPushIdsRef.current).slice(-160);
      seenPushIdsRef.current = new Set(recentSeen);
      safeSetItem('tghilgen04_seen_push_ids_v1', JSON.stringify(recentSeen));

      if (
        activePushNotificationRef.current &&
        activePushNotificationRef.current.id !== ann.id
      ) {
        const existingIdx = pushNotificationQueueRef.current.findIndex((q) => q.id === ann.id);
        if (existingIdx >= 0) {
          pushNotificationQueueRef.current[existingIdx] = ann;
        } else {
          pushNotificationQueueRef.current.push(ann);
        }
      } else {
        activePushNotificationRef.current = ann;
        setActivePushNotification(ann);
      }

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        const notifTitle = `TG Hilgen 04 C1 · ${ann.title}`;
        const notifBody = `${
          ann.targetLabel && ann.targetType !== 'all' ? `[An: ${ann.targetLabel}] ` : ''
        }${ann.content}`.slice(0, 240);
        const osTag = `${ann.id}@${ann.updatedAtMs || 0}`;
        const isHighPriority =
          ann.badge === 'Wichtig' ||
          ann.badge === 'Spieltag' ||
          Boolean(ann.targetPollId) ||
          ann.targetInfoSection === 'umfrage';
        const notifData = {
          url: '/',
          announcementId: ann.id,
          targetTab: ann.targetTab || 'uebersicht',
          targetInfoSection: ann.targetInfoSection || '',
          targetPollId: ann.targetPollId || '',
        };

        const showFallbackBrowserNotification = () => {
          try {
            const browserNotif = new Notification(notifTitle, {
              body: notifBody,
              icon: '/tgh-app-icon-192.png',
              badge: '/tgh-app-icon-192.png',
              tag: osTag,
              requireInteraction: isHighPriority,
              data: notifData,
            });
            browserNotif.onclick = () => {
              try {
                window.focus();
                handleOpenPushNotificationRef.current?.(ann);
                browserNotif.close();
              } catch {
                // Ignore focus errors
              }
            };
          } catch {
            // Ignore environments blocking Notification constructor
          }
        };

        try {
          if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
            void navigator.serviceWorker.ready
              .then((reg) => {
                if (!reg || typeof reg.showNotification !== 'function') {
                  showFallbackBrowserNotification();
                  return;
                }
                const swOptions: NotificationOptions & {
                  renotify?: boolean;
                  vibrate?: number[];
                } = {
                  body: notifBody,
                  icon: '/tgh-app-icon-192.png',
                  badge: '/tgh-app-icon-192.png',
                  tag: osTag,
                  renotify: true,
                  requireInteraction: isHighPriority,
                  vibrate: [200, 100, 200],
                  data: notifData,
                };
                return reg.showNotification(notifTitle, swOptions);
              })
              .catch(() => {
                showFallbackBrowserNotification();
              });
          } else {
            showFallbackBrowserNotification();
          }
        } catch {
          showFallbackBrowserNotification();
        }
      }
    },
    []
  );

  const latestStateRef = useRef({
    players,
    events,
    contributions,
    transactions,
    nominations,
    trikotwaesche,
    leibchenItems,
    announcements,
    officials,
    chatMessages,
    verkaufItems,
    verkaufMessages,
    verkaufMeta,
    carpoolRides,
    carpoolRequests,
    polls,
    standings,
    standingsSyncedAt,
    activityLog,
    rolePasswords,
    rolePasswordHashes,
    taktikConfig,
    galleryItems,
    clubProfile,
    visitorLogs,
    memberAccounts,
    memberCredentials,
    currentUsername,
    userRole,
  });

  latestStateRef.current = {
    players,
    events,
    contributions,
    transactions,
    nominations,
    trikotwaesche,
    leibchenItems,
    announcements,
    officials,
    chatMessages,
    verkaufItems,
    verkaufMessages,
    verkaufMeta,
    carpoolRides,
    carpoolRequests,
    polls,
    standings,
    standingsSyncedAt,
    activityLog,
    rolePasswords,
    rolePasswordHashes,
    taktikConfig,
    galleryItems,
    clubProfile,
    visitorLogs,
    memberAccounts,
    memberCredentials,
    currentUsername,
    userRole,
  };

  useEffect(() => {
    return () => {
      if (autoCloudSyncTimerRef.current) {
        clearTimeout(autoCloudSyncTimerRef.current);
      }
      if (autoRelaySyncTimerRef.current) {
        clearTimeout(autoRelaySyncTimerRef.current);
      }
    };
  }, []);

  const flushSnapshotToLocalStorage = useCallback(
    (
      snap: typeof latestStateRef.current,
      markLocalChange = true,
      changedSections?: readonly string[]
    ): boolean => {
      const nowMs = Date.now();
      const playersOk = persistPlayersToLocalStorage(snap.players);
      const eventsOk = safeSetItem('tghilgen04_events_v4', JSON.stringify(snap.events));
      const contribOk = safeSetItem('tghilgen04_contributions_v4', JSON.stringify(snap.contributions));
      const txOk = safeSetItem('tghilgen04_transactions_v4', JSON.stringify(snap.transactions));
      const nomOk = safeSetItem('tghilgen04_nominations_v4', JSON.stringify(snap.nominations));
      const trikotOk = safeSetItem('tghilgen04_trikotwaesche_v4', JSON.stringify(snap.trikotwaesche));
      const leibchenOk = safeSetItem('tghilgen04_leibchen_v4', JSON.stringify(snap.leibchenItems));
      const annOk = safeSetItem('tghilgen04_announcements_v4', JSON.stringify(snap.announcements));
      const offOk = safeSetItem('tghilgen04_officials_v4', JSON.stringify(snap.officials));
      const chatOk = safeSetItem('tghilgen04_chat_v4', JSON.stringify(snap.chatMessages));
      safeSetItem('tghilgen04_verkauf_items_v4', JSON.stringify(snap.verkaufItems || []));
      safeSetItem('tghilgen04_verkauf_messages_v4', JSON.stringify(snap.verkaufMessages || []));
      if (snap.verkaufMeta) {
        safeSetItem('tghilgen04_verkauf_meta_v4', JSON.stringify(snap.verkaufMeta));
      }
      const carpOk = safeSetItem('tghilgen04_carpools_v4', JSON.stringify(snap.carpoolRides));
      const reqOk = safeSetItem('tghilgen04_carpool_requests_v4', JSON.stringify(snap.carpoolRequests));
      const pollsOk = safeSetItem('tghilgen04_polls_v4', JSON.stringify(snap.polls));
      const standingsOk = safeSetItem('tghilgen04_standings_v4', JSON.stringify(snap.standings));
      const logOk = safeSetItem('tghilgen04_activity_log_v4', JSON.stringify(snap.activityLog || []));
      if (snap.rolePasswords) {
        safeSetItem('tghilgen04_role_passwords_v4', JSON.stringify(snap.rolePasswords));
      }
      if (snap.rolePasswordHashes) {
        safeSetItem('tghilgen04_role_password_hashes_v4', JSON.stringify(snap.rolePasswordHashes));
      }
      if (snap.taktikConfig) {
        safeSetItem('tghilgen04_taktik_v4', JSON.stringify(snap.taktikConfig));
      }
      if (snap.galleryItems) {
        persistGalleryToLocalStorage(snap.galleryItems);
      }
      if (snap.clubProfile) {
        safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(snap.clubProfile));
      }
      if (snap.visitorLogs) {
        safeSetItem('tghilgen04_visitor_logs_v1', JSON.stringify(snap.visitorLogs));
      }
      if (snap.memberAccounts) {
        safeSetItem('tghilgen04_member_accounts_v1', JSON.stringify(snap.memberAccounts));
      }
      if (snap.standingsSyncedAt) {
        safeSetItem('tghilgen04_standings_synced_at_v4', snap.standingsSyncedAt);
      }
      if (markLocalChange && snap.userRole !== 'guest') {
        safeSetItem('tghilgen04_local_updated_at_v4', String(nowMs));
        if (changedSections === undefined) {
          safeSetItem('tghilgen04_pending_local_sync_v1', '1');
          markPendingSections(ALL_SYNCABLE_CLOUD_SECTIONS.current, nowMs);
        } else if (changedSections.length > 0) {
          safeSetItem('tghilgen04_pending_local_sync_v1', '1');
          markPendingSections(changedSections, nowMs);
        }
      }
      saveSnapshotToIndexedDB({
        savedAtMs: nowMs,
        players: snap.players,
        events: snap.events,
        contributions: snap.contributions,
        transactions: snap.transactions,
        nominations: snap.nominations,
        trikotwaesche: snap.trikotwaesche,
        leibchenItems: snap.leibchenItems,
        announcements: snap.announcements,
        officials: snap.officials,
        chatMessages: snap.chatMessages,
        verkaufItems: snap.verkaufItems,
        verkaufMessages: snap.verkaufMessages,
        verkaufMeta: snap.verkaufMeta,
        carpoolRides: snap.carpoolRides,
        carpoolRequests: snap.carpoolRequests,
        polls: snap.polls,
        standings: snap.standings,
        standingsSyncedAt: snap.standingsSyncedAt || undefined,
        activityLog: snap.activityLog,
        rolePasswords: snap.rolePasswords,
        rolePasswordHashes: snap.rolePasswordHashes || undefined,
        taktikConfig: snap.taktikConfig,
        galleryItems: snap.galleryItems,
        clubProfile: snap.clubProfile,
        visitorLogs: snap.visitorLogs,
        memberAccounts: snap.memberAccounts,
      }).catch(() => {});
      return (
        playersOk &&
        eventsOk &&
        contribOk &&
        txOk &&
        nomOk &&
        trikotOk &&
        leibchenOk &&
        annOk &&
        offOk &&
        chatOk &&
        carpOk &&
        reqOk &&
        pollsOk &&
        standingsOk &&
        logOk
      );
    },
    [markPendingSections]
  );

  const mergeOfficialsPreservingPayments = useCallback(
    (prevList: TeamOfficial[], incomingList: TeamOfficial[]): TeamOfficial[] => {
      if (!Array.isArray(incomingList) || incomingList.length === 0) {
        return Array.isArray(prevList) ? prevList : [];
      }
      const prevById = new Map((prevList || []).map((o) => [o.id, o]));
      return incomingList.map((io) => {
        const ex =
          prevById.get(io.id) ||
          (io.role?.toLowerCase().includes('kassenwart')
            ? (prevList || []).find(
                (p) =>
                  p.role?.toLowerCase().includes('kassenwart') &&
                  p.name?.trim().toLowerCase() === io.name?.trim().toLowerCase()
              )
            : undefined);

        const prevIban = ex?.iban?.trim() || '';
        const incIban = io.iban?.trim() || '';
        const prevIbanUpdated = Number(ex?.ibanUpdatedAtMs || 0);
        const incIbanUpdated = Number(io.ibanUpdatedAtMs || 0);
        const incIbanCleared = Number(io.ibanClearedAtMs || 0);
        const prevIbanCleared = Number(ex?.ibanClearedAtMs || 0);

        let resolvedIban: string | undefined;
        let resolvedIbanUpdatedAtMs: number | undefined;
        let resolvedIbanClearedAtMs: number | undefined;

        if (incIban) {
          if (prevIban && prevIbanUpdated > incIbanUpdated && prevIbanUpdated > incIbanCleared) {
            resolvedIban = prevIban;
            resolvedIbanUpdatedAtMs = prevIbanUpdated;
          } else {
            resolvedIban = incIban;
            resolvedIbanUpdatedAtMs = incIbanUpdated || prevIbanUpdated || undefined;
          }
        } else if (prevIban) {
          if (incIbanCleared > 0 && incIbanCleared >= prevIbanUpdated) {
            resolvedIban = undefined;
            resolvedIbanClearedAtMs = incIbanCleared;
          } else {
            resolvedIban = prevIban;
            resolvedIbanUpdatedAtMs = prevIbanUpdated || undefined;
          }
        } else {
          resolvedIbanClearedAtMs =
            Math.max(incIbanCleared, prevIbanCleared) > 0
              ? Math.max(incIbanCleared, prevIbanCleared)
              : undefined;
        }

        const prevPaypal = ex?.paypal?.trim() || '';
        const incPaypal = io.paypal?.trim() || '';
        const prevPaypalUpdated = Number(ex?.paypalUpdatedAtMs || 0);
        const incPaypalUpdated = Number(io.paypalUpdatedAtMs || 0);
        const incPaypalCleared = Number(io.paypalClearedAtMs || 0);
        const prevPaypalCleared = Number(ex?.paypalClearedAtMs || 0);

        let resolvedPaypal: string | undefined;
        let resolvedPaypalUpdatedAtMs: number | undefined;
        let resolvedPaypalClearedAtMs: number | undefined;

        if (incPaypal) {
          if (
            prevPaypal &&
            prevPaypalUpdated > incPaypalUpdated &&
            prevPaypalUpdated > incPaypalCleared
          ) {
            resolvedPaypal = prevPaypal;
            resolvedPaypalUpdatedAtMs = prevPaypalUpdated;
          } else {
            resolvedPaypal = incPaypal;
            resolvedPaypalUpdatedAtMs = incPaypalUpdated || prevPaypalUpdated || undefined;
          }
        } else if (prevPaypal) {
          if (incPaypalCleared > 0 && incPaypalCleared >= prevPaypalUpdated) {
            resolvedPaypal = undefined;
            resolvedPaypalClearedAtMs = incPaypalCleared;
          } else {
            resolvedPaypal = prevPaypal;
            resolvedPaypalUpdatedAtMs = prevPaypalUpdated || undefined;
          }
        } else {
          resolvedPaypalClearedAtMs =
            Math.max(incPaypalCleared, prevPaypalCleared) > 0
              ? Math.max(incPaypalCleared, prevPaypalCleared)
              : undefined;
        }

        return {
          ...io,
          phone: io.phone?.trim() ? io.phone : ex?.phone || '',
          whatsAppNumber: io.whatsAppNumber?.trim()
            ? io.whatsAppNumber
            : ex?.whatsAppNumber || '',
          email: io.email?.trim() ? io.email : ex?.email || '',
          photoUrl: io.photoUrl || ex?.photoUrl,
          iban: resolvedIban,
          ...(resolvedIbanUpdatedAtMs ? { ibanUpdatedAtMs: resolvedIbanUpdatedAtMs } : {}),
          ...(resolvedIbanClearedAtMs ? { ibanClearedAtMs: resolvedIbanClearedAtMs } : {}),
          paypal: resolvedPaypal,
          ...(resolvedPaypalUpdatedAtMs ? { paypalUpdatedAtMs: resolvedPaypalUpdatedAtMs } : {}),
          ...(resolvedPaypalClearedAtMs ? { paypalClearedAtMs: resolvedPaypalClearedAtMs } : {}),
        };
      });
    },
    []
  );

  const calibrateDominikoAttendanceSnapshot = useCallback(
    (
      baseEvents: TeamEvent[],
      basePlayers: Player[],
      forceWriteFlag = false
    ): { changed: boolean; events: TeamEvent[]; players: Player[] } => {
      const domIdx = basePlayers.findIndex(
        (p) => p.id === 'p15' || p.firstName.toLowerCase().trim() === 'dominiko'
      );
      if (domIdx === -1) return { changed: false, events: baseEvents, players: basePlayers };
      const domPlayer = basePlayers[domIdx];
      if (domPlayer.isOffline) return { changed: false, events: baseEvents, players: basePlayers };

      let alreadyCalibrated = false;
      try {
        alreadyCalibrated =
          typeof window !== 'undefined' &&
          localStorage.getItem('tghilgen04_dominiko_16_20_calibrated_v2') === 'done';
      } catch {
        alreadyCalibrated = false;
      }

      const domComputed = computePlayerMatchTrainingStats(domPlayer, baseEvents);
      const finalizedTrainings = baseEvents
        .filter((ev) => ev.type === 'training' && isCalendarEventFinalized(ev))
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            (a.time || '').localeCompare(b.time || '') ||
            a.id.localeCompare(b.id)
        );

      // Branch 1: Fewer than 20 finalized trainings exist in the calendar (e.g. 11 on baseline)
      // Anchor Dominiko at 16 Dabei / 4 Fehlt / 20 Gesamt via manual baseline so future trainings add +1 cleanly.
      if (finalizedTrainings.length < 20) {
        if (
          domComputed.trainGesamt > 20 ||
          (domComputed.trainGesamt === 20 &&
            domComputed.trainDabei === 16 &&
            domComputed.trainFehlt === 4)
        ) {
          if (!alreadyCalibrated) {
            safeSetItem('tghilgen04_dominiko_16_20_calibrated_v2', 'done');
          }
          return { changed: false, events: baseEvents, players: basePlayers };
        }

        const calMatchTotal = domComputed.calMatchDabei + domComputed.calMatchFehlt;
        const currentMatchTotal = Number(domPlayer.matchesTotalCount) || 0;
        const keepExistingManualMatch =
          domPlayer.statsMode === 'manual' && currentMatchTotal > calMatchTotal;

        const updatedDom: Player = {
          ...domPlayer,
          statsMode: 'manual',
          statsBaselineEventIds: getFinalizedCalendarEventIds(baseEvents),
          matchesPlayed: keepExistingManualMatch
            ? Number(domPlayer.matchesPlayed) || 0
            : domComputed.calMatchDabei,
          matchesMissedCount: keepExistingManualMatch
            ? Number(domPlayer.matchesMissedCount) || 0
            : domComputed.calMatchFehlt,
          matchesTotalCount: keepExistingManualMatch ? currentMatchTotal : calMatchTotal,
          trainingAttendedCount: 16,
          trainingMissedCount: 4,
          trainingTotalCount: 20,
          trainingAttendancePercent: 80,
        };
        safeSetItem('tghilgen04_dominiko_16_20_calibrated_v2', 'done');
        const nextPlayers = basePlayers.map((p, idx) => (idx === domIdx ? updatedDom : p));
        return { changed: true, events: baseEvents, players: nextPlayers };
      }

      // Branch 2: 20 or more finalized trainings exist in the calendar
      if (
        domComputed.trainGesamt > 20 ||
        (alreadyCalibrated &&
          domComputed.trainGesamt === 20 &&
          domComputed.trainDabei === 16 &&
          domComputed.trainFehlt === 4)
      ) {
        if (!alreadyCalibrated) {
          safeSetItem('tghilgen04_dominiko_16_20_calibrated_v2', 'done');
        }
        return { changed: false, events: baseEvents, players: basePlayers };
      }

      const firstLower = domPlayer.firstName.toLowerCase().trim();
      const fullLower = `${domPlayer.firstName} ${domPlayer.lastName}`.toLowerCase().trim();
      const windowSize = 20;
      const windowTrainings = finalizedTrainings.slice(0, windowSize);
      const targetDabei = 16;
      const targetFehlt = 4;

      const currentFehltIds: string[] = [];
      const currentDabeiUnratedIds: string[] = [];
      const currentDabeiRatedIds: string[] = [];

      for (const tr of windowTrainings) {
        const rating = tr.performanceRatings?.[domPlayer.id];
        const hasPositiveRating = Boolean(
          rating &&
            ((typeof rating.score === 'number' && rating.score > 0) ||
              (typeof rating.goals === 'number' && rating.goals > 0))
        );
        const att = (tr.attendees || []).find(
          (a) =>
            a.playerId === domPlayer.id ||
            a.playerName.toLowerCase().trim() === firstLower ||
            a.playerName.toLowerCase().trim() === fullLower
        );
        const eventHasAnyRatings = Boolean(
          tr.performanceRatings &&
            Object.values(tr.performanceRatings).some(
              (r) =>
                r &&
                ((typeof r.score === 'number' && r.score > 0) ||
                  (typeof r.goals === 'number' && r.goals > 0))
            )
        );
        const isCurrentlyFehlt =
          !hasPositiveRating &&
          (att?.status === 'abgesagt' || (att?.status === 'unsicher' && eventHasAnyRatings));

        if (isCurrentlyFehlt) {
          currentFehltIds.push(tr.id);
        } else if (hasPositiveRating) {
          currentDabeiRatedIds.push(tr.id);
        } else {
          currentDabeiUnratedIds.push(tr.id);
        }
      }

      const desiredFehltIds = new Set<string>();
      for (const id of currentFehltIds) {
        if (desiredFehltIds.size >= targetFehlt) break;
        desiredFehltIds.add(id);
      }
      for (const id of currentDabeiUnratedIds) {
        if (desiredFehltIds.size >= targetFehlt) break;
        desiredFehltIds.add(id);
      }
      for (const id of currentDabeiRatedIds) {
        if (desiredFehltIds.size >= targetFehlt) break;
        desiredFehltIds.add(id);
      }

      const windowIds = new Set(windowTrainings.map((t) => t.id));
      let eventsChanged = false;

      let nextEvents = baseEvents.map((ev) => {
        if (!windowIds.has(ev.id)) return ev;
        const shouldBeFehlt = desiredFehltIds.has(ev.id);
        const list = Array.isArray(ev.attendees) ? [...ev.attendees] : [];
        const attIdx = list.findIndex(
          (a) =>
            a.playerId === domPlayer.id ||
            a.playerName.toLowerCase().trim() === firstLower ||
            a.playerName.toLowerCase().trim() === fullLower
        );
        const existingAtt = attIdx >= 0 ? list[attIdx] : undefined;

        if (shouldBeFehlt) {
          const hasRating = Boolean(
            ev.performanceRatings?.[domPlayer.id] &&
              ((typeof ev.performanceRatings[domPlayer.id].score === 'number' &&
                (ev.performanceRatings[domPlayer.id].score || 0) > 0) ||
                (typeof ev.performanceRatings[domPlayer.id].goals === 'number' &&
                  (ev.performanceRatings[domPlayer.id].goals || 0) > 0))
          );
          if (existingAtt?.status === 'abgesagt' && !hasRating) {
            return ev;
          }
          eventsChanged = true;
          const nextAtt = {
            playerId: domPlayer.id,
            playerName: domPlayer.firstName,
            status: 'abgesagt' as RSVPStatus,
            reason: existingAtt?.reason || 'Abgemeldet',
            ...(existingAtt?.note ? { note: existingAtt.note } : {}),
          };
          if (attIdx >= 0) list[attIdx] = nextAtt;
          else list.push(nextAtt);

          let nextRatings = ev.performanceRatings;
          if (hasRating && ev.performanceRatings) {
            nextRatings = { ...ev.performanceRatings };
            delete nextRatings[domPlayer.id];
          }
          return {
            ...ev,
            attendees: list,
            ...(nextRatings !== ev.performanceRatings ? { performanceRatings: nextRatings } : {}),
          };
        } else {
          const hasRating = Boolean(
            ev.performanceRatings?.[domPlayer.id] &&
              ((typeof ev.performanceRatings[domPlayer.id].score === 'number' &&
                (ev.performanceRatings[domPlayer.id].score || 0) > 0) ||
                (typeof ev.performanceRatings[domPlayer.id].goals === 'number' &&
                  (ev.performanceRatings[domPlayer.id].goals || 0) > 0))
          );
          if (hasRating || existingAtt?.status === 'zugesagt') {
            return ev;
          }
          eventsChanged = true;
          const nextAtt = {
            playerId: domPlayer.id,
            playerName: domPlayer.firstName,
            status: 'zugesagt' as RSVPStatus,
            ...(existingAtt?.note ? { note: existingAtt.note } : {}),
          };
          if (attIdx >= 0) list[attIdx] = nextAtt;
          else list.push(nextAtt);
          return {
            ...ev,
            attendees: list,
          };
        }
      });

      if (!eventsChanged) {
        nextEvents = baseEvents;
      }

      const finalCounts = computeCalendarAttendanceCounts(
        { ...domPlayer, statsMode: 'auto', statsBaselineEventIds: undefined },
        nextEvents
      );
      const matchTotal = finalCounts.calMatchDabei + finalCounts.calMatchFehlt;
      const trainTotal = finalCounts.calTrainDabei + finalCounts.calTrainFehlt;
      const trainPct = trainTotal > 0 ? Math.round((finalCounts.calTrainDabei / trainTotal) * 100) : 0;

      const updatedDom: Player = {
        ...domPlayer,
        statsMode: 'auto',
        statsBaselineEventIds: undefined,
        matchesPlayed: finalCounts.calMatchDabei,
        matchesMissedCount: finalCounts.calMatchFehlt,
        matchesTotalCount: matchTotal,
        trainingAttendedCount: finalCounts.calTrainDabei,
        trainingMissedCount: finalCounts.calTrainFehlt,
        trainingTotalCount: trainTotal,
        trainingAttendancePercent: trainPct,
      };

      const playerChanged =
        domPlayer.statsMode !== 'auto' ||
        domPlayer.statsBaselineEventIds !== undefined ||
        domPlayer.trainingAttendedCount !== updatedDom.trainingAttendedCount ||
        domPlayer.trainingMissedCount !== updatedDom.trainingMissedCount ||
        domPlayer.trainingTotalCount !== updatedDom.trainingTotalCount;

      if (forceWriteFlag || nextEvents !== baseEvents || playerChanged) {
        safeSetItem('tghilgen04_dominiko_16_20_calibrated_v2', 'done');
      }

      if (nextEvents === baseEvents && !playerChanged) {
        return { changed: false, events: baseEvents, players: basePlayers };
      }

      const nextPlayers = basePlayers.map((p, idx) => (idx === domIdx ? updatedDom : p));
      return { changed: true, events: nextEvents, players: nextPlayers };
    },
    []
  );

  const mapStateKeysToCloudSections = useCallback((stateKeys: string[]): string[] => {
    const out = new Set<string>();
    for (const k of stateKeys) {
      switch (k) {
        case 'events':
          out.add('events');
          break;
        case 'players':
          out.add('players_public');
          out.add('contacts');
          break;
        case 'nominations':
          out.add('nominations');
          break;
        case 'trikotwaesche':
          out.add('trikotwaesche');
          break;
        case 'leibchenItems':
          out.add('leibchen');
          break;
        case 'announcements':
          out.add('announcements');
          break;
        case 'officials':
          out.add('officials');
          break;
        case 'polls':
          out.add('polls');
          break;
        case 'standings':
        case 'standingsSyncedAt':
          out.add('standings');
          break;
        case 'verkaufItems':
        case 'verkaufMessages':
        case 'verkaufMeta':
          out.add('verkauf');
          break;
        case 'carpoolRides':
        case 'carpoolRequests':
          out.add('carpools');
          break;
        case 'contributions':
        case 'transactions':
          out.add('kasse');
          break;
        case 'taktikConfig':
          out.add('taktik');
          break;
        case 'galleryItems':
          out.add('gallery');
          break;
        case 'clubProfile':
          out.add('club_profile');
          break;
        case 'activityLog':
          out.add('activity_log');
          break;
        case 'rolePasswords':
          out.add('credentials');
          break;
        case 'rolePasswordHashes':
          out.add('auth_config');
          break;
        case 'visitorLogs':
          out.add('visitors');
          break;
        case 'memberAccounts':
          out.add('member_accounts');
          break;
        case 'memberCredentials':
          out.add('member_credentials');
          break;
      }
    }
    return Array.from(out);
  }, []);

  const publishTeamStateToExpressRelay = useCallback(
    async (
      snap: typeof latestStateRef.current,
      options: { keepalive?: boolean; sectionKeys?: string[] } = {}
    ): Promise<boolean> => {
      if (!snap || snap.userRole === 'guest') return false;
      const publishId = `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      localPublishIdsRef.current.add(publishId);
      const controller = !options.keepalive && typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 3800) : null;

      const allSections: Record<string, unknown> = {
        events: snap.events,
        players: snap.players,
        nominations: snap.nominations,
        trikotwaesche: snap.trikotwaesche,
        leibchenItems: snap.leibchenItems,
        announcements: snap.announcements,
        officials: snap.officials,
        polls: snap.polls,
        standings: snap.standings,
        standingsSyncedAt: snap.standingsSyncedAt,
        chatMessages: snap.chatMessages,
        verkaufItems: snap.verkaufItems,
        verkaufMessages: snap.verkaufMessages,
        verkaufMeta: snap.verkaufMeta,
        carpoolRides: snap.carpoolRides,
        carpoolRequests: snap.carpoolRequests,
        contributions: snap.contributions,
        transactions: snap.transactions,
        taktikConfig: snap.taktikConfig,
        galleryItems: snap.galleryItems,
        clubProfile: snap.clubProfile,
        activityLog: snap.activityLog,
      };
      const scopedSections: Record<string, unknown> = {};
      if (Array.isArray(options.sectionKeys) && options.sectionKeys.length > 0) {
        for (const k of options.sectionKeys) {
          if (k in allSections && allSections[k] !== undefined) {
            scopedSections[k] = allSections[k];
          }
        }
        if (Object.keys(scopedSections).length === 0) return false;
      } else {
        Object.assign(scopedSections, allSections);
      }

      try {
        const res = await apiFetch('/api/team-state/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          keepalive: Boolean(options.keepalive),
          signal: controller?.signal,
          body: JSON.stringify({
            publishId,
            updatedByName: snap.currentUsername || 'Trainerteam',
            actorRole: snap.userRole,
            sections: scopedSections,
          }),
        });
        if (!res.ok) return false;
        const data = await res.json();
        if (typeof data?.version === 'number') {
          serverTeamStateVersionRef.current = Math.max(
            serverTeamStateVersionRef.current,
            data.version
          );
        }
        return Boolean(data?.ok);
      } catch {
        return false;
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
    []
  );

  const syncSnapshotToCloudSilently = useCallback(
    async (
      snap: typeof latestStateRef.current,
      options: { onlySections?: string[]; forceAll?: boolean } = {}
    ): Promise<boolean> => {
      if (!auth.currentUser || !auth.currentUser.emailVerified) return false;
      const deletedPlayerIds = safeJsonParse<string[]>('tghilgen04_deleted_player_ids', []);
      const isAppAdmin = snap.userRole === 'admin' || snap.userRole === 'admin2';
      const result = await publishAllTeamStateToCloud(
        {
          players: snap.players,
          deletedPlayerIds,
          events: snap.events,
          nominations: snap.nominations,
          trikotwaesche: snap.trikotwaesche,
          leibchenItems: snap.leibchenItems,
          announcements: snap.announcements,
          officials: snap.officials,
          polls: snap.polls,
          standings: snap.standings,
          chatMessages: snap.chatMessages,
          verkaufItems: snap.verkaufItems,
          verkaufMessages: snap.verkaufMessages,
          verkaufMeta: snap.verkaufMeta,
          carpoolRides: snap.carpoolRides,
          carpoolRequests: snap.carpoolRequests,
          contributions: snap.contributions,
          transactions: snap.transactions,
          activityLog: snap.activityLog,
          rolePasswords: isAppAdmin ? snap.rolePasswords : undefined,
          rolePasswordHashes: isAppAdmin ? snap.rolePasswordHashes || undefined : undefined,
          taktikConfig: snap.taktikConfig,
          galleryItems: snap.galleryItems,
          clubProfile: snap.clubProfile,
          visitorLogs: snap.visitorLogs,
          memberAccounts: isAppAdmin ? snap.memberAccounts : undefined,
          memberCredentials: isAppAdmin ? Object.values(snap.memberCredentials || {}) : undefined,
          isAppAdmin,
          publisherName: snap.currentUsername,
        },
        localPublishIdsRef,
        {
          onlyChanged: !options.forceAll,
          toleratePartialErrors: true,
          onlySections: options.onlySections,
        }
      );
      const nowMs = Date.now();
      safeSetItem('tghilgen04_cloud_synced_at_v4', String(nowMs));
      if (result.succeededSections && result.succeededSections.length > 0) {
        clearPendingSections(result.succeededSections);
      }
      const remainingPending = Object.keys(getPendingSectionsMap());
      if (remainingPending.length === 0 && (!isAppAdmin || result.mode === 'full')) {
        try {
          localStorage.removeItem('tghilgen04_pending_local_sync_v1');
        } catch {}
      }
      setLastCloudSyncMeta({
        publishId: result.publishId,
        updatedByName: result.publisherName,
        updatedAtMs: nowMs,
      });
      return result.mode === 'full' && result.failedSections.length === 0;
    },
    [clearPendingSections, getPendingSectionsMap]
  );

  const mapStateKeysToInboxSections = useCallback((stateKeys: string[]): TeamSyncSectionKey[] => {
    const out = new Set<TeamSyncSectionKey>();
    for (const k of stateKeys) {
      switch (k) {
        case 'contributions':
        case 'transactions':
          out.add('kasse');
          break;
        case 'events':
          out.add('events');
          break;
        case 'players':
          out.add('players_public');
          break;
        case 'nominations':
          out.add('nominations');
          break;
        case 'trikotwaesche':
          out.add('trikotwaesche');
          break;
        case 'leibchenItems':
          out.add('leibchen');
          break;
        case 'announcements':
          out.add('announcements');
          break;
        case 'officials':
          out.add('officials_public');
          break;
        case 'polls':
          out.add('polls');
          break;
        case 'carpoolRides':
        case 'carpoolRequests':
          out.add('carpools');
          break;
        case 'verkaufItems':
        case 'verkaufMessages':
        case 'verkaufMeta':
          out.add('verkauf');
          break;
        case 'taktikConfig':
          out.add('taktik');
          break;
        case 'clubProfile':
          out.add('club_profile');
          break;
      }
    }
    return Array.from(out);
  }, []);

  const flushSyncInboxSections = useCallback(
    async (snap: typeof latestStateRef.current, sections: TeamSyncSectionKey[]): Promise<boolean> => {
      if (!snap || snap.userRole === 'guest') return false;
      if (auth.currentUser && auth.currentUser.emailVerified) return false;
      if (!sections || sections.length === 0) return false;

      const buildPayloadForSection = (sectionKey: TeamSyncSectionKey): unknown => {
        switch (sectionKey) {
          case 'kasse':
            return {
              contributions: snap.contributions,
              transactions: snap.transactions,
              monthlyContributionAmount: resolveMonthlyContributionAmount(snap.clubProfile),
            };
          case 'events':
            return snap.events;
          case 'players_public':
            return snap.players;
          case 'nominations':
            return snap.nominations;
          case 'trikotwaesche':
            return snap.trikotwaesche;
          case 'leibchen':
            return snap.leibchenItems;
          case 'announcements':
            return snap.announcements;
          case 'officials_public':
            return snap.officials;
          case 'polls':
            return snap.polls;
          case 'carpools':
            return {
              rides: snap.carpoolRides,
              requests: snap.carpoolRequests,
            };
          case 'verkauf':
            return {
              items: snap.verkaufItems,
              messages: snap.verkaufMessages,
              meta: snap.verkaufMeta,
            };
          case 'taktik':
            return snap.taktikConfig;
          case 'club_profile':
            return snap.clubProfile;
        }
      };

      const baseTs = Date.now();
      const results = await Promise.all(
        sections.map((sectionKey, idx) =>
          submitTeamSyncInboxToCloud({
            sectionKey,
            actorName: snap.currentUsername || 'Mitglied',
            actorRole: snap.userRole,
            payload: buildPayloadForSection(sectionKey),
            clientTsMs: baseTs + idx,
            originSessionId: presenceSessionIdRef.current,
          }).catch(() => false)
        )
      );
      return results.some(Boolean);
    },
    []
  );

  const scheduleAutoCloudSync = useCallback(
    (
      overrides: Partial<typeof latestStateRef.current> = {},
      options: { background?: boolean; immediate?: boolean } = {}
    ) => {
      const merged = { ...latestStateRef.current, ...overrides };
      latestStateRef.current = merged;
      const overrideKeys = Object.keys(overrides);
      const mappedCloudSections = mapStateKeysToCloudSections(overrideKeys);
      const nowSaveMs = Date.now();
      if (!options.background) {
        if (overrideKeys.includes('events')) {
          lastLocalEventsSaveAtRef.current = nowSaveMs;
          safeSetItem('tghilgen04_local_events_updated_at_v1', String(nowSaveMs));
        }
        for (const k of overrideKeys) {
          lastLocalSectionSaveAtRef.current[k] = nowSaveMs;
        }
        for (const sec of mappedCloudSections) {
          lastLocalSectionSaveAtRef.current[sec] = nowSaveMs;
        }
      }
      const shouldMarkLocal = !options.background && merged.userRole !== 'guest';
      flushSnapshotToLocalStorage(
        merged,
        shouldMarkLocal,
        overrideKeys.length > 0 ? mappedCloudSections : undefined
      );

      if (overrideKeys.length === 0) {
        pendingAutoRelayKeysRef.current = null;
        pendingAutoCloudKeysRef.current = null;
      } else {
        if (pendingAutoRelayKeysRef.current !== null) {
          overrideKeys.forEach((k) => pendingAutoRelayKeysRef.current?.add(k));
        }
        if (pendingAutoCloudKeysRef.current !== null) {
          mapStateKeysToCloudSections(overrideKeys).forEach((sec) =>
            pendingAutoCloudKeysRef.current?.add(sec)
          );
        }
        if (shouldMarkLocal && (!auth.currentUser || !auth.currentUser.emailVerified)) {
          mapStateKeysToInboxSections(overrideKeys).forEach((sec) =>
            pendingAutoInboxKeysRef.current.add(sec)
          );
        }
      }

      if (autoRelaySyncTimerRef.current) {
        clearTimeout(autoRelaySyncTimerRef.current);
      }
      if (autoCloudSyncTimerRef.current) {
        clearTimeout(autoCloudSyncTimerRef.current);
      }
      if (autoInboxSyncTimerRef.current) {
        clearTimeout(autoInboxSyncTimerRef.current);
      }

      if (options.background && merged.userRole === 'guest') {
        return;
      }

      pendingAutoSyncRef.current = true;
      const relayDelay = options.immediate ? 0 : 80;
      const cloudDelay = options.immediate ? 0 : 180;
      const inboxDelay = options.immediate ? 0 : 140;

      autoRelaySyncTimerRef.current = setTimeout(() => {
        autoRelaySyncTimerRef.current = null;
        pendingAutoSyncRef.current = false;
        const relayKeys =
          pendingAutoRelayKeysRef.current === null
            ? undefined
            : Array.from(pendingAutoRelayKeysRef.current);
        pendingAutoRelayKeysRef.current = new Set();
        void publishTeamStateToExpressRelay(latestStateRef.current, { sectionKeys: relayKeys });
      }, relayDelay);

      autoCloudSyncTimerRef.current = setTimeout(() => {
        autoCloudSyncTimerRef.current = null;
        const cloudSections =
          pendingAutoCloudKeysRef.current === null
            ? undefined
            : Array.from(pendingAutoCloudKeysRef.current);
        pendingAutoCloudKeysRef.current = new Set();
        syncSnapshotToCloudSilently(latestStateRef.current, { onlySections: cloudSections }).catch((err) => {
          console.warn('Auto cloud sync warning:', err);
        });
      }, cloudDelay);

      if (shouldMarkLocal && (!auth.currentUser || !auth.currentUser.emailVerified)) {
        autoInboxSyncTimerRef.current = setTimeout(() => {
          autoInboxSyncTimerRef.current = null;
          const inboxSections = Array.from(pendingAutoInboxKeysRef.current);
          pendingAutoInboxKeysRef.current.clear();
          if (inboxSections.length > 0) {
            void flushSyncInboxSections(latestStateRef.current, inboxSections);
          }
        }, inboxDelay);
      }
    },
    [
      flushSnapshotToLocalStorage,
      mapStateKeysToCloudSections,
      mapStateKeysToInboxSections,
      flushSyncInboxSections,
      publishTeamStateToExpressRelay,
      syncSnapshotToCloudSilently,
    ]
  );

  useEffect(() => {
    const flushOnLeave = () => {
      if (pendingAutoSyncRef.current && latestStateRef.current.userRole !== 'guest') {
        pendingAutoSyncRef.current = false;
        const relayKeys =
          pendingAutoRelayKeysRef.current === null
            ? undefined
            : Array.from(pendingAutoRelayKeysRef.current);
        pendingAutoRelayKeysRef.current = new Set();
        void publishTeamStateToExpressRelay(latestStateRef.current, {
          keepalive: true,
          sectionKeys: relayKeys,
        });
        if (!auth.currentUser || !auth.currentUser.emailVerified) {
          const inboxSections = Array.from(pendingAutoInboxKeysRef.current);
          pendingAutoInboxKeysRef.current.clear();
          if (inboxSections.length > 0) {
            void flushSyncInboxSections(latestStateRef.current, inboxSections);
          }
        }
      }
    };
    const onVisibilityHidden = () => {
      if (document.visibilityState === 'hidden') {
        flushOnLeave();
      }
    };
    window.addEventListener('pagehide', flushOnLeave);
    document.addEventListener('visibilitychange', onVisibilityHidden);
    return () => {
      window.removeEventListener('pagehide', flushOnLeave);
      document.removeEventListener('visibilitychange', onVisibilityHidden);
    };
  }, [publishTeamStateToExpressRelay, flushSyncInboxSections]);

  const appendActivityLog = useCallback(
    (
      area: ActivityLogEntry['area'],
      action: string,
      actorOverride?: { name: string; role: UserRole }
    ): ActivityLogEntry[] => {
      const entry: ActivityLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        actorName: actorOverride?.name || latestStateRef.current.currentUsername || 'Unbekannt',
        actorRole: actorOverride?.role || latestStateRef.current.userRole || 'guest',
        area,
        action,
      };
      const prevLog = Array.isArray(latestStateRef.current.activityLog)
        ? latestStateRef.current.activityLog
        : [];
      const nextLog = [entry, ...prevLog].slice(0, 250);
      latestStateRef.current.activityLog = nextLog;
      setActivityLog(nextLog);
      return nextLog;
    },
    []
  );

  const [liveChatUsers, setLiveChatUsers] = useState<PresenceMember[]>([]);
  const [serverPresenceUsers, setServerPresenceUsers] = useState<PresenceMember[]>([]);
  const serverPresenceRef = useRef<PresenceMember[]>([]);
  const presenceSessionIdRef = useRef<string>(
    `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const lastTrackedVisitorDateRef = useRef<string>('');
  const trackDeviceVisitRef = useRef<
    | ((
        forceSessionCheck?: boolean,
        overrides?: {
          visitedPage?: string;
          recordedAction?: VisitorActionEntry;
          username?: string;
          role?: UserRole;
          accountId?: string;
          accountType?: VisitorLogEntry['accountType'];
          linkedPlayerId?: string;
        }
      ) => Promise<void>)
    | null
  >(null);

  const computeKasseDataSig = useCallback(
    (contribs: PlayerContributionRecord[], txs: KassenTransaction[]): string => {
      const contribSig = contribs
        .map((c) => {
          const paidMonths = Object.entries(c.monthlyStatus || {})
            .filter(([, paid]) => Boolean(paid))
            .map(([m]) => m)
            .sort()
            .join(',');
          return `${c.playerId}:${paidMonths}`;
        })
        .sort()
        .join('|');
      const txSig = txs
        .map((t) => `${t.id}:${t.type}:${t.amount}:${t.title}:${t.date}`)
        .sort()
        .join('|');
      return `${contribSig}###${txSig}`;
    },
    []
  );

  const mergeIncomingKasseAlerts = useCallback((incoming: KasseAlertDoc[]) => {
    if (!Array.isArray(incoming) || incoming.length === 0) return;
    const valid = incoming.filter((a) => {
      if (!a || !a.id) return false;
      if (ackedKasseAlertIdsRef.current.has(a.id)) return false;
      const isOwnAdminClick =
        (a.actorRole === 'admin' || a.actorRole === 'admin2') &&
        Boolean(a.originSessionId) &&
        a.originSessionId === presenceSessionIdRef.current;
      return !isOwnAdminClick;
    });
    if (valid.length === 0) return;

    lastExplicitKasseAlertAtRef.current = Date.now();
    setAdminKasseAlerts((prev) => {
      const byId = new Map<string, KasseAlertDoc>();
      for (const item of prev) {
        if (item && item.id && !ackedKasseAlertIdsRef.current.has(item.id)) {
          byId.set(item.id, item);
        }
      }
      let changed = false;
      for (const item of valid) {
        if (!byId.has(item.id)) {
          byId.set(item.id, item);
          changed = true;
        }
      }
      if (!changed) return prev;
      return Array.from(byId.values())
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
        .slice(0, 30);
    });
  }, []);

  const fetchAdminKasseAlertsFromServer = useCallback(async () => {
    const role = latestStateRef.current.userRole;
    if (role !== 'admin' && role !== 'admin2') return;
    try {
      const res = await apiFetch(`/api/admin/kasse-alerts?role=${encodeURIComponent(role)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok && Array.isArray(data.alerts)) {
        mergeIncomingKasseAlerts(data.alerts as KasseAlertDoc[]);
      }
    } catch {
      // Ignore transient error
    }
  }, [mergeIncomingKasseAlerts]);

  const notifyAdminKasseChange = useCallback(
    (actionType: KasseAlertActionType, title: string, details: string) => {
      const nowMs = Date.now();
      const rawRole = latestStateRef.current.userRole;
      const actorRole: KasseAlertDoc['actorRole'] =
        rawRole === 'admin' ||
        rawRole === 'admin2' ||
        rawRole === 'kasse' ||
        rawRole === 'kassenwart'
          ? rawRole
          : 'system';
      const actorName = latestStateRef.current.currentUsername || 'Kassenwart';
      const alert: KasseAlertDoc = {
        id: `ka_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
        actionType,
        title: title.slice(0, 140),
        details: details.slice(0, 300),
        actorName: actorName.slice(0, 80),
        actorRole,
        originSessionId: presenceSessionIdRef.current,
        status: 'pending',
        createdAtMs: nowMs,
      };
      lastExplicitKasseAlertAtRef.current = nowMs;
      if (actorRole !== 'admin' && actorRole !== 'admin2') {
        mergeIncomingKasseAlerts([alert]);
      }
      apiFetch('/api/admin/kasse-alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(alert),
      }).catch(() => {});
      void submitKasseAlertToCloud(alert);
    },
    [mergeIncomingKasseAlerts]
  );

  const handleAckKasseAlert = useCallback(
    (alertId?: string, ackAll = false) => {
      if (ackAll) {
        setAdminKasseAlerts((prev) => {
          for (const a of prev) {
            ackedKasseAlertIdsRef.current.add(a.id);
            if (isFirebaseAdmin) {
              void deleteKasseAlertFromCloud(a.id);
            }
          }
          const saved = Array.from(ackedKasseAlertIdsRef.current).slice(-200);
          ackedKasseAlertIdsRef.current = new Set(saved);
          setDismissedKasseAlertIds(saved);
          safeSetItem('tghilgen04_dismissed_kasse_alerts_v1', JSON.stringify(saved));
          return [];
        });
        apiFetch('/api/admin/kasse-alerts/ack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ all: true }),
        }).catch(() => {});
        return;
      }

      if (!alertId) return;
      ackedKasseAlertIdsRef.current.add(alertId);
      const saved = Array.from(ackedKasseAlertIdsRef.current).slice(-200);
      ackedKasseAlertIdsRef.current = new Set(saved);
      setDismissedKasseAlertIds(saved);
      safeSetItem('tghilgen04_dismissed_kasse_alerts_v1', JSON.stringify(saved));
      setAdminKasseAlerts((prev) => prev.filter((a) => a.id !== alertId));
      apiFetch('/api/admin/kasse-alerts/ack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: alertId }),
      }).catch(() => {});
      if (isFirebaseAdmin) {
        void deleteKasseAlertFromCloud(alertId);
      }
    },
    [isFirebaseAdmin]
  );

  const visibleAdminKasseAlerts = useMemo(() => {
    if (userRole !== 'admin' && userRole !== 'admin2') return [];
    const dismissedSet = new Set(dismissedKasseAlertIds);
    return adminKasseAlerts
      .filter((a) => !dismissedSet.has(a.id))
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }, [userRole, adminKasseAlerts, dismissedKasseAlertIds]);

  const activeAdminKasseAlert = visibleAdminKasseAlerts[0] || null;

  useEffect(() => {
    if (userRole !== 'admin' && userRole !== 'admin2') return;
    for (const alert of visibleAdminKasseAlerts) {
      if (notifiedKasseBrowserIdsRef.current.has(alert.id)) continue;
      notifiedKasseBrowserIdsRef.current.add(alert.id);
      showToast(`💰 ${alert.title}: ${alert.details}`);
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(`TG Hilgen 04 C1 · ${alert.title}`, {
            body: `${alert.details} (von ${alert.actorName})`,
            tag: alert.id,
          });
        } catch {
          // Ignore environments blocking Notification constructor
        }
      }
      break;
    }
  }, [visibleAdminKasseAlerts, userRole]);

  useEffect(() => {
    if (userRole === 'admin' || userRole === 'admin2') {
      void fetchAdminKasseAlertsFromServer();
    }
  }, [userRole, fetchAdminKasseAlertsFromServer]);

  useEffect(() => {
    lastKnownKasseSigRef.current = computeKasseDataSig(contributions, transactions);
  }, [contributions, transactions, computeKasseDataSig]);

  const mergeIncomingRsvpAlerts = useCallback((incoming: RsvpAlertDoc[]) => {
    if (!Array.isArray(incoming) || incoming.length === 0) return;
    const valid = incoming.filter((a) => {
      if (!a || !a.id) return false;
      if (ackedRsvpAlertIdsRef.current.has(a.id)) return false;
      const isOwnAdminClick =
        (a.actorRole === 'admin' || a.actorRole === 'admin2') &&
        Boolean(a.originSessionId) &&
        a.originSessionId === presenceSessionIdRef.current;
      return !isOwnAdminClick;
    });
    if (valid.length === 0) return;

    setAdminRsvpAlerts((prev) => {
      const byId = new Map<string, RsvpAlertDoc>();
      for (const item of prev) {
        if (item && item.id && !ackedRsvpAlertIdsRef.current.has(item.id)) {
          byId.set(item.id, item);
        }
      }
      let changed = false;
      for (const item of valid) {
        if (!byId.has(item.id)) {
          byId.set(item.id, item);
          changed = true;
        }
      }
      if (!changed) return prev;
      return Array.from(byId.values())
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
        .slice(0, 30);
    });
  }, []);

  const fetchAdminRsvpAlertsFromServer = useCallback(async () => {
    const role = latestStateRef.current.userRole;
    if (role !== 'admin' && role !== 'admin2') return;
    try {
      const res = await apiFetch(`/api/admin/rsvp-alerts?role=${encodeURIComponent(role)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok && Array.isArray(data.alerts)) {
        mergeIncomingRsvpAlerts(data.alerts as RsvpAlertDoc[]);
      }
    } catch {
      // Ignore transient error
    }
  }, [mergeIncomingRsvpAlerts]);

  const notifyAdminRsvpAbsage = useCallback(
    (
      ev: TeamEvent | undefined,
      playerId: string,
      playerName: string,
      reason?: string,
      note?: string
    ) => {
      const nowMs = Date.now();
      const rawRole = latestStateRef.current.userRole || 'mitglied';
      const actorName = latestStateRef.current.currentUsername || playerName || 'Spieler';
      const alert: RsvpAlertDoc = {
        id: `ra_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
        eventId: ev?.id || 'event',
        eventTitle: (ev?.title || 'Termin').slice(0, 140),
        eventType: ev?.type || 'training',
        eventDate: ev?.date || new Date().toLocaleDateString('en-CA'),
        eventTime: ev?.time || '',
        playerId: (playerId || 'player').slice(0, 80),
        playerName: (playerName || 'Spieler').slice(0, 80),
        reason: reason?.trim() ? reason.trim().slice(0, 160) : undefined,
        note: note?.trim() ? note.trim().slice(0, 240) : undefined,
        actorName: actorName.slice(0, 80),
        actorRole: String(rawRole).slice(0, 30),
        originSessionId: presenceSessionIdRef.current,
        status: 'pending',
        createdAtMs: nowMs,
      };
      if (rawRole !== 'admin' && rawRole !== 'admin2') {
        mergeIncomingRsvpAlerts([alert]);
      }
      apiFetch('/api/admin/rsvp-alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(alert),
      }).catch(() => {});
      void submitRsvpAlertToCloud(alert);
    },
    [mergeIncomingRsvpAlerts]
  );

  const handleAckRsvpAlert = useCallback(
    (alertId?: string, ackAll = false) => {
      if (ackAll) {
        setAdminRsvpAlerts((prev) => {
          for (const a of prev) {
            ackedRsvpAlertIdsRef.current.add(a.id);
            if (isFirebaseAdmin) {
              void deleteRsvpAlertFromCloud(a.id);
            }
          }
          const saved = Array.from(ackedRsvpAlertIdsRef.current).slice(-200);
          ackedRsvpAlertIdsRef.current = new Set(saved);
          setDismissedRsvpAlertIds(saved);
          safeSetItem('tghilgen04_dismissed_rsvp_alerts_v1', JSON.stringify(saved));
          return [];
        });
        apiFetch('/api/admin/rsvp-alerts/ack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ all: true }),
        }).catch(() => {});
        return;
      }

      if (!alertId) return;
      ackedRsvpAlertIdsRef.current.add(alertId);
      const saved = Array.from(ackedRsvpAlertIdsRef.current).slice(-200);
      ackedRsvpAlertIdsRef.current = new Set(saved);
      setDismissedRsvpAlertIds(saved);
      safeSetItem('tghilgen04_dismissed_rsvp_alerts_v1', JSON.stringify(saved));
      setAdminRsvpAlerts((prev) => prev.filter((a) => a.id !== alertId));
      apiFetch('/api/admin/rsvp-alerts/ack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: alertId }),
      }).catch(() => {});
      if (isFirebaseAdmin) {
        void deleteRsvpAlertFromCloud(alertId);
      }
    },
    [isFirebaseAdmin]
  );

  const visibleAdminRsvpAlerts = useMemo(() => {
    if (userRole !== 'admin' && userRole !== 'admin2') return [];
    const dismissedSet = new Set(dismissedRsvpAlertIds);
    return adminRsvpAlerts
      .filter((a) => !dismissedSet.has(a.id))
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }, [userRole, adminRsvpAlerts, dismissedRsvpAlertIds]);

  const activeAdminRsvpAlert = visibleAdminRsvpAlerts[0] || null;

  useEffect(() => {
    if (userRole !== 'admin' && userRole !== 'admin2') return;
    for (const alert of visibleAdminRsvpAlerts) {
      if (notifiedRsvpBrowserIdsRef.current.has(alert.id)) continue;
      notifiedRsvpBrowserIdsRef.current.add(alert.id);
      const kindLabel =
        alert.eventType === 'spiel' || alert.eventType === 'turnier'
          ? 'Spiel-Absage'
          : 'Trainings-Absage';
      const detailParts = [
        `${alert.playerName} fehlt bei "${alert.eventTitle}"`,
        alert.reason ? `Grund: ${alert.reason}` : '',
        alert.note ? `Notiz: ${alert.note}` : '',
      ].filter(Boolean);
      showToast(`❌ ${kindLabel}: ${detailParts.join(' · ')}`);
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(`TG Hilgen 04 C1 · ${kindLabel}`, {
            body: `${detailParts.join(' · ')}`,
            tag: alert.id,
          });
        } catch {
          // Ignore environments blocking Notification constructor
        }
      }
      break;
    }
  }, [visibleAdminRsvpAlerts, userRole]);

  useEffect(() => {
    if (userRole === 'admin' || userRole === 'admin2') {
      void fetchAdminRsvpAlertsFromServer();
    }
  }, [userRole, fetchAdminRsvpAlertsFromServer]);

  // Combined active online page viewers (self always visible + server & Firestore live sessions within 2.5 minutes)
  const activeOnlineViewers = useMemo<PresenceMember[]>(() => {
    const now = Date.now();
    const cutoff = now - 2.5 * 60 * 1000;
    const bySession = new Map<string, PresenceMember>();

    for (const member of [...serverPresenceUsers, ...liveChatUsers]) {
      if (!member || !member.sessionId || member.sessionId === presenceSessionIdRef.current) {
        continue;
      }
      const lastSeenMs = Number(member.lastSeenMs) || 0;
      if (lastSeenMs < cutoff) continue;
      const existing = bySession.get(member.sessionId);
      if (!existing || lastSeenMs > existing.lastSeenMs) {
        bySession.set(member.sessionId, {
          ...member,
          lastSeenMs,
        });
      }
    }

    const remote = Array.from(bySession.values()).sort(
      (a, b) => b.lastSeenMs - a.lastSeenMs
    );
    const selfEntry: PresenceMember = {
      sessionId: presenceSessionIdRef.current,
      name: currentUsername,
      role: userRole,
      lastSeenMs: now,
    };
    return [selfEntry, ...remote];
  }, [serverPresenceUsers, liveChatUsers, currentUsername, userRole]);

  // Publish live presence heartbeat for ALL users (Admin, Kassenwart, Trainer, Gast) via Express + optional Firestore mirror
  useEffect(() => {
    let active = true;

    const sendPresencePing = async () => {
      if (!active) return;
      let normalizedMembers: PresenceMember[] = serverPresenceRef.current;

      try {
        const devInfo = getClientDeviceInfo();
        const todayStr = getLocalIsoDate();
        const res = await apiFetch('/api/presence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: presenceSessionIdRef.current,
            deviceId: devInfo.deviceId,
            date: todayStr,
            name: currentUsername,
            role: userRole,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const curRole = latestStateRef.current.userRole;
          if (
            active &&
            curRole !== 'admin' &&
            curRole !== 'admin2' &&
            (data?.hasTodayVisitor === false || lastTrackedVisitorDateRef.current !== todayStr)
          ) {
            void trackDeviceVisitRef.current?.(lastTrackedVisitorDateRef.current !== todayStr, {
              visitedPage: TAB_PAGE_LABELS[activeTabRef.current] || 'Übersicht',
            });
          }
          if (active && data?.ok && Array.isArray(data.members)) {
            const serverNow = Number(data.serverNowMs) || Date.now();
            const offset = Date.now() - serverNow;
            normalizedMembers = data.members.map((m: PresenceMember) => ({
              sessionId: String(m.sessionId),
              name: String(m.name || 'Mitglied'),
              role: String(m.role || 'guest'),
              lastSeenMs: (Number(m.lastSeenMs) || serverNow) + offset,
            }));
            serverPresenceRef.current = normalizedMembers;
            setServerPresenceUsers(normalizedMembers);
          }

          if (active && Array.isArray(data?.deletedNotificationIds)) {
            let deletedAdded = false;
            for (const delId of data.deletedNotificationIds as string[]) {
              if (delId && !deletedAnnouncementIdsRef.current.has(delId)) {
                deletedAnnouncementIdsRef.current.add(delId);
                deletedAdded = true;
              }
            }
            if (deletedAdded) {
              safeSetItem(
                'tghilgen04_deleted_announcement_ids_v1',
                JSON.stringify(Array.from(deletedAnnouncementIdsRef.current).slice(-200))
              );
              setAnnouncements((prev) => {
                const filtered = prev.filter((a) => !deletedAnnouncementIdsRef.current.has(a.id));
                if (filtered.length !== prev.length) {
                  latestStateRef.current.announcements = filtered;
                  safeSetItem('tghilgen04_announcements_v4', JSON.stringify(filtered));
                }
                return filtered;
              });
            }
          }

          if (active && Array.isArray(data?.notifications)) {
            const nowFilterMs = Date.now();
            const currentEvents = latestStateRef.current.events || [];
            const incomingNotifs = (data.notifications as Announcement[]).filter(
              (n) =>
                n &&
                n.id &&
                !deletedAnnouncementIdsRef.current.has(n.id) &&
                !isEventReminderAnnouncementExpired(n, currentEvents, nowFilterMs)
            );
            if (incomingNotifs.length > 0) {
              const publicIncomingNotifs = incomingNotifs.filter((n) => !isAutoKasseReminderId(n.id));
              if (publicIncomingNotifs.length > 0) {
                setAnnouncements((prev) => {
                  const existingIds = new Set(prev.map((a) => a.id));
                  const incomingMap = new Map(publicIncomingNotifs.map((n) => [n.id, n]));
                  let anyChanged = false;
                  const updatedPrev = prev.map((a) => {
                    const inc = incomingMap.get(a.id);
                    if (
                      inc &&
                      (inc.title !== a.title ||
                        inc.content !== a.content ||
                        inc.badge !== a.badge ||
                        inc.targetLabel !== a.targetLabel ||
                        inc.targetType !== a.targetType ||
                        inc.targetGroup !== a.targetGroup ||
                        inc.targetPersonName !== a.targetPersonName ||
                        inc.targetPersonId !== a.targetPersonId ||
                        inc.targetTab !== a.targetTab ||
                        inc.targetInfoSection !== a.targetInfoSection ||
                        inc.targetPollId !== a.targetPollId ||
                        inc.actionLabel !== a.actionLabel)
                    ) {
                      anyChanged = true;
                      return { ...a, ...inc };
                    }
                    return a;
                  });
                  const freshToAdd = publicIncomingNotifs.filter((n) => !existingIds.has(n.id));
                  if (freshToAdd.length === 0 && !anyChanged) return prev;
                  const merged = [...freshToAdd, ...updatedPrev];
                  latestStateRef.current.announcements = merged;
                  safeSetItem('tghilgen04_announcements_v4', JSON.stringify(merged));
                  return merged;
                });
              }

              const nowMs = Date.now();
              for (const notif of incomingNotifs) {
                const effectiveMs = notif.updatedAtMs || notif.createdAtMs || 0;
                const ageMs = effectiveMs ? nowMs - effectiveMs : 0;
                const maxPopupAgeMs = isAutoReminderId(notif.id)
                  ? 5 * 60 * 60 * 1000
                  : isAutoKasseReminderId(notif.id)
                  ? 24 * 60 * 60 * 1000
                  : 10 * 60 * 1000;
                const seenKey = getPushSeenKey(notif);
                const alreadySeen =
                  seenPushIdsRef.current.has(seenKey) ||
                  (!notif.updatedAtMs && seenPushIdsRef.current.has(notif.id));
                if (
                  notif.isPushNotification &&
                  ageMs < maxPopupAgeMs &&
                  !alreadySeen &&
                  doesPushMatchCurrentUser(
                    notif,
                    latestStateRef.current.userRole,
                    latestStateRef.current.currentUsername
                  )
                ) {
                  triggerIncomingPushAlert(notif);
                }
              }
            }
          }
          if (
            active &&
            Array.isArray(data?.kasseAlerts) &&
            (latestStateRef.current.userRole === 'admin' ||
              latestStateRef.current.userRole === 'admin2')
          ) {
            mergeIncomingKasseAlerts(data.kasseAlerts as KasseAlertDoc[]);
          }
          if (
            active &&
            Array.isArray(data?.rsvpAlerts) &&
            (latestStateRef.current.userRole === 'admin' ||
              latestStateRef.current.userRole === 'admin2')
          ) {
            mergeIncomingRsvpAlerts(data.rsvpAlerts as RsvpAlertDoc[]);
          }
        }
      } catch {
        // Ignore transient network errors; next heartbeat retries automatically
      }

      if (active) {
        if (auth.currentUser && auth.currentUser.emailVerified) {
          publishPresenceHeartbeat(
            presenceSessionIdRef.current,
            currentUsername,
            userRole,
            normalizedMembers
          ).catch(() => {});
        } else {
          const nowPingMs = Date.now();
          if (nowPingMs - lastCloudPresencePingMsRef.current >= 20000) {
            lastCloudPresencePingMsRef.current = nowPingMs;
            submitPresencePingToCloud({
              id: `pp_${presenceSessionIdRef.current.slice(-16)}_${nowPingMs}`,
              sessionId: presenceSessionIdRef.current,
              name: currentUsername,
              role: userRole,
              lastSeenMs: nowPingMs,
            }).catch(() => {});
          }
        }
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void sendPresencePing();
      }
    };

    void sendPresencePing();
    const interval = setInterval(() => {
      void sendPresencePing();
    }, 10000);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [currentUsername, userRole, googleAuthEmail, mergeIncomingKasseAlerts]);

  // Automatic Player Reminder Scheduler: 4 hours before Matches/Tournaments, 3 hours before Training (runs autonomously without Admin approval)
  const postedAutoReminderIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const syncEventsToServerForReminders = () => {
      const evList = latestStateRef.current.events || [];
      const compact = evList
        .filter((e) => e && e.id && e.date)
        .slice(0, 200)
        .map((e) => ({
          id: e.id,
          title: e.title,
          type: e.type,
          date: e.date,
          time: e.time,
          endTime: e.endTime,
          meetingTime: e.meetingTime,
          location: e.location,
          opponent: e.opponent,
          notes: e.notes,
          isCompleted: e.isCompleted,
          isArchived: e.isArchived,
          isCancelled: e.isCancelled,
        }));
      const sig =
        compact.length === 0
          ? '__EMPTY__'
          : compact
              .map(
                (e) =>
                  `${e.id}|${e.type}|${e.date}|${e.time || ''}|${e.endTime || ''}|${e.meetingTime || ''}|${e.location || ''}|${e.opponent || ''}|${e.notes || ''}|${e.isCompleted ? 1 : 0}|${e.isArchived ? 1 : 0}|${e.isCancelled ? 1 : 0}`
              )
              .join('||');
      if (sig !== lastSyncedEventsSigRef.current) {
        lastSyncedEventsSigRef.current = sig;
        apiFetch('/api/reminders/sync-events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            events: compact,
            actorRole: latestStateRef.current.userRole,
          }),
        }).catch(() => {});
      }
    };

    const evaluateDueReminders = () => {
      syncEventsToServerForReminders();
      const nowMs = Date.now();
      const currentEvents = latestStateRef.current.events || [];

      // 1) Auto-remove expired Training reminders (after training endTime) & Spiel reminders (after match kickoff time) from Info-Tafel
      const currentAnnouncements = latestStateRef.current.announcements || [];
      const expiredAnnIds: string[] = [];
      const activeAnnouncements = currentAnnouncements.filter((ann) => {
        if (isEventReminderAnnouncementExpired(ann, currentEvents, nowMs)) {
          expiredAnnIds.push(ann.id);
          return false;
        }
        return true;
      });

      let workingAnnouncements = currentAnnouncements;
      let announcementsMutated = false;

      if (expiredAnnIds.length > 0) {
        workingAnnouncements = activeAnnouncements;
        announcementsMutated = true;
        for (const expId of expiredAnnIds) {
          deletedAnnouncementIdsRef.current.add(expId);
          apiFetch('/api/notifications/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: expId }),
          }).catch(() => {});
        }
        safeSetItem(
          'tghilgen04_deleted_announcement_ids_v1',
          JSON.stringify(Array.from(deletedAnnouncementIdsRef.current).slice(-200))
        );
        const expiredSet = new Set(expiredAnnIds);
        if (pushNotificationQueueRef.current.length > 0) {
          pushNotificationQueueRef.current = pushNotificationQueueRef.current.filter(
            (q) => !expiredSet.has(q.id)
          );
        }
        if (activePushNotificationRef.current && expiredSet.has(activePushNotificationRef.current.id)) {
          dismissActivePushNotification();
        }
      }

      // 2) Add newly due reminders (4h before match, 3h before training)
      const dueList = getDueEventReminders(currentEvents, nowMs);
      const addedAnnouncements: Announcement[] = [];
      const existingIds = new Set(workingAnnouncements.map((a) => a.id));

      for (const item of dueList) {
        if (deletedAnnouncementIdsRef.current.has(item.reminderId)) continue;

        if (!existingIds.has(item.reminderId)) {
          addedAnnouncements.push(item.announcement);
          existingIds.add(item.reminderId);
        }

        if (!seenPushIdsRef.current.has(item.reminderId)) {
          triggerIncomingPushAlert(item.announcement);
        }

        if (!postedAutoReminderIdsRef.current.has(item.reminderId)) {
          postedAutoReminderIdsRef.current.add(item.reminderId);
          apiFetch('/api/notifications', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.announcement),
          }).catch(() => {});
        }
      }

      if (addedAnnouncements.length > 0 || announcementsMutated) {
        const nextAnnouncements =
          addedAnnouncements.length > 0
            ? [...addedAnnouncements, ...workingAnnouncements]
            : workingAnnouncements;
        latestStateRef.current.announcements = nextAnnouncements;
        setAnnouncements(nextAnnouncements);
        safeSetItem('tghilgen04_announcements_v4', JSON.stringify(nextAnnouncements));

        const role = latestStateRef.current.userRole;
        if (role === 'admin' || role === 'admin2' || role === 'trainer') {
          scheduleAutoCloudSync({ announcements: nextAnnouncements }, { immediate: true });
        }
      }
    };

    evaluateDueReminders();
    const timer = setInterval(evaluateDueReminders, 20000);
    const onFocusOrVis = () => {
      if (document.visibilityState === 'visible') {
        evaluateDueReminders();
      }
    };
    window.addEventListener('focus', onFocusOrVis);
    document.addEventListener('visibilitychange', onFocusOrVis);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocusOrVis);
      document.removeEventListener('visibilitychange', onFocusOrVis);
    };
  }, [events, triggerIncomingPushAlert]);

  // Automatic 3-Month Unpaid Kasse Reminder Sync (sends private targeted push notifications to player & parents)
  useEffect(() => {
    const syncKasseToServerForReminders = () => {
      const currentContribs = latestStateRef.current.contributions || [];
      if (currentContribs.length === 0) return;

      const role = latestStateRef.current.userRole;
      const hasPaidMonth = currentContribs.some(
        (c) => c && Object.values(c.monthlyStatus || {}).some(Boolean)
      );
      const isKasseAuthorityRole =
        role === 'admin' || role === 'admin2' || role === 'kasse' || role === 'kassenwart';
      const hasAuthoritativeData =
        isKasseAuthorityRole || cloudKasseAppliedRef.current || hasPaidMonth;
      if (!hasAuthoritativeData) return;

      const offlinePlayerIds = (latestStateRef.current.players || [])
        .filter((p) => p && p.isOffline)
        .map((p) => p.id)
        .sort();
      const monthlyFee = resolveMonthlyContributionAmount(latestStateRef.current.clubProfile);
      const compactContribs = currentContribs.slice(0, 120).map((c) => ({
        playerId: c.playerId,
        playerName: c.playerName,
        monthlyStatus: c.monthlyStatus || {},
      }));
      const sig = JSON.stringify({
        c: compactContribs,
        o: offlinePlayerIds,
        f: monthlyFee,
        r: role,
      });
      if (sig === lastSyncedKasseRemSigRef.current) return;
      lastSyncedKasseRemSigRef.current = sig;

      apiFetch('/api/reminders/sync-kasse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contributions: compactContribs,
          offlinePlayerIds,
          monthlyContributionAmount: monthlyFee,
          actorRole: role,
          hasAuthoritativeData,
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((payload) => {
          const incoming = Array.isArray(payload?.notifications)
            ? (payload.notifications as Announcement[])
            : [];
          const nowMs = Date.now();
          for (const notif of incoming) {
            if (!notif || !notif.id || !isAutoKasseReminderId(notif.id)) continue;
            if (deletedAnnouncementIdsRef.current.has(notif.id)) continue;
            const effectiveMs = notif.updatedAtMs || notif.createdAtMs || 0;
            const ageMs = effectiveMs ? nowMs - effectiveMs : 0;
            const seenKey = getPushSeenKey(notif);
            const alreadySeen =
              seenPushIdsRef.current.has(seenKey) ||
              (!notif.updatedAtMs && seenPushIdsRef.current.has(notif.id));
            if (
              notif.isPushNotification &&
              ageMs < 24 * 60 * 60 * 1000 &&
              !alreadySeen &&
              doesPushMatchCurrentUser(
                notif,
                latestStateRef.current.userRole,
                latestStateRef.current.currentUsername
              )
            ) {
              triggerIncomingPushAlert(notif);
            }
          }
        })
        .catch(() => {});
    };

    syncKasseToServerForReminders();
    const timer = setInterval(syncKasseToServerForReminders, 60000);
    return () => clearInterval(timer);
  }, [contributions, players, clubProfile.monthlyContributionAmount, userRole, doesPushMatchCurrentUser, triggerIncomingPushAlert]);

  // Remove own presence session immediately when tab/browser closes
  useEffect(() => {
    const handleLeave = () => {
      try {
        const payload = JSON.stringify({ sessionId: presenceSessionIdRef.current });
        if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
          navigator.sendBeacon(apiUrl('/api/presence/leave'), payload);
        } else {
          apiFetch('/api/presence/leave', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            keepalive: true,
          }).catch(() => {});
        }
      } catch {}
    };

    window.addEventListener('pagehide', handleLeave);
    window.addEventListener('beforeunload', handleLeave);
    return () => {
      window.removeEventListener('pagehide', handleLeave);
      window.removeEventListener('beforeunload', handleLeave);
    };
  }, []);

  const mergeMemberAccountsList = useCallback(
    (existing: MemberAccount[], incoming: MemberAccount[]): MemberAccount[] => {
      const map = new Map<string, MemberAccount>();
      for (const item of [...existing, ...incoming]) {
        if (!item || !item.id || deletedMemberAccountIdsRef.current.has(item.id)) continue;
        const prev = map.get(item.id);
        if (!prev) {
          map.set(item.id, item);
          continue;
        }
        const prevUpdated = Math.max(
          prev.passwordUpdatedAtMs || 0,
          prev.approvedAtMs || 0,
          prev.createdAtMs || 0
        );
        const incUpdated = Math.max(
          item.passwordUpdatedAtMs || 0,
          item.approvedAtMs || 0,
          item.createdAtMs || 0
        );
        const incStatusResolved = item.status !== 'pending' && prev.status === 'pending';
        const winner =
          incUpdated > prevUpdated || (incUpdated === prevUpdated && incStatusResolved)
            ? item
            : prev;
        const other = winner === item ? prev : item;
        map.set(item.id, {
          ...other,
          ...winner,
          passwordHash: winner.passwordHash || other.passwordHash,
          passwordUpdatedAtMs:
            Math.max(Number(prev.passwordUpdatedAtMs || 0), Number(item.passwordUpdatedAtMs || 0)) ||
            undefined,
          lastLoginMs:
            Math.max(Number(prev.lastLoginMs || 0), Number(item.lastLoginMs || 0)) || undefined,
          loginCount: Math.max(Number(prev.loginCount || 0), Number(item.loginCount || 0)),
        });
      }
      return Array.from(map.values()).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    },
    []
  );

  const mergeMemberCredentialsMap = useCallback(
    (
      existing: Record<string, MemberCredentialSecret>,
      incoming: MemberCredentialSecret[] | Record<string, MemberCredentialSecret>
    ): Record<string, MemberCredentialSecret> => {
      const items = Array.isArray(incoming) ? incoming : Object.values(incoming || {});
      const next: Record<string, MemberCredentialSecret> = { ...existing };
      let changed = false;
      for (const sec of items) {
        if (!sec || !sec.accountId || !sec.plainPassword) continue;
        if (deletedMemberAccountIdsRef.current.has(sec.accountId)) continue;
        const prev = next[sec.accountId];
        if (!prev || Number(sec.updatedAtMs || 0) >= Number(prev.updatedAtMs || 0)) {
          if (
            !prev ||
            prev.plainPassword !== sec.plainPassword ||
            prev.updatedAtMs !== sec.updatedAtMs ||
            prev.changedByMember !== sec.changedByMember
          ) {
            next[sec.accountId] = sec;
            changed = true;
          }
        }
      }
      return changed ? next : existing;
    },
    []
  );

  const syncMemberSecretsToServer = useCallback(async (secretsList: MemberCredentialSecret[]) => {
    if (!secretsList || secretsList.length === 0) return;
    try {
      const res = await apiFetch('/api/accounts/secrets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secrets: secretsList }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && data?.secrets) {
          setMemberCredentials((prev) => {
            const merged = mergeMemberCredentialsMap(
              prev,
              data.secrets as Record<string, MemberCredentialSecret>
            );
            memberCredentialsRef.current = merged;
            latestStateRef.current.memberCredentials = merged;
            return merged;
          });
        }
      }
    } catch {
      // Ignore transient error
    }
  }, [mergeMemberCredentialsMap]);

  const syncMemberAccountsToServer = useCallback(
    async (
      accountsToSync: MemberAccount[],
      mode: 'admin-full' | 'merge' = 'merge',
      deletedIds: string[] = []
    ) => {
      try {
        const res = await apiFetch('/api/accounts/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode,
            accounts: accountsToSync,
            deletedIds: deletedIds.length > 0 ? deletedIds : Array.from(deletedMemberAccountIdsRef.current),
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.deletedIds)) {
            let changed = false;
            for (const delId of data.deletedIds as string[]) {
              if (delId && !deletedMemberAccountIdsRef.current.has(delId)) {
                deletedMemberAccountIdsRef.current.add(delId);
                changed = true;
              }
            }
            if (changed) {
              safeSetItem(
                'tghilgen04_deleted_member_account_ids_v1',
                JSON.stringify(Array.from(deletedMemberAccountIdsRef.current).slice(-200))
              );
            }
          }
          if (data?.ok && Array.isArray(data.accounts)) {
            setMemberAccounts((prev) => {
              const merged = mergeMemberAccountsList(prev, data.accounts as MemberAccount[]);
              latestStateRef.current.memberAccounts = merged;
              return merged;
            });
          }
        }
      } catch {
        // Ignore transient network errors
      }
    },
    [mergeMemberAccountsList]
  );

  const processIncomingMemberRequests = useCallback(
    (requests: MemberRequestDoc[]) => {
      if (!requests || requests.length === 0) return;
      const role = latestStateRef.current.userRole;
      if (role !== 'admin' && role !== 'admin2') return;

      let nextAccounts = [...latestStateRef.current.memberAccounts];
      let nextCreds = { ...memberCredentialsRef.current };
      let accountsChanged = false;
      let credsChanged = false;
      let anyNewRegistration = false;
      let anyPasswordChange = false;
      const toDeleteFromCloud: string[] = [];
      const toDeleteAfterPublish: string[] = [];

      for (const req of requests) {
        if (!req || !req.id) continue;

        if (req.requestType === 'register') {
          const resolvedAccountId = req.targetAccountId || req.id;
          if (
            deletedMemberAccountIdsRef.current.has(resolvedAccountId) ||
            deletedMemberAccountIdsRef.current.has(req.id)
          ) {
            toDeleteFromCloud.push(req.id);
            continue;
          }
          const cleanUserLower = (req.username || '').trim().toLowerCase();
          const existing = nextAccounts.find(
            (a) =>
              a.id === resolvedAccountId ||
              a.id === req.id ||
              a.username.trim().toLowerCase() === cleanUserLower
          );
          if (existing) {
            rememberCloudRequestForAccount(existing.id, req.id);
            const reqCreatedMs = Number(req.createdAtMs || 0);
            const existingResolvedMs = Math.max(
              Number(existing.approvedAtMs || 0),
              Number(existing.createdAtMs || 0)
            );
            const isNewerReRequest =
              existing.status !== 'pending' && reqCreatedMs > existingResolvedMs;

            if (isNewerReRequest) {
              deletedMemberAccountIdsRef.current.delete(existing.id);
              const refreshedAcc: MemberAccount = {
                ...existing,
                displayName: req.displayName || existing.displayName,
                accountType: normalizeMemberAccountType(req.accountType),
                linkedPlayerId: req.linkedPlayerId || existing.linkedPlayerId,
                linkedPlayerName: req.linkedPlayerName || existing.linkedPlayerName,
                passwordHash: req.passwordHash || existing.passwordHash,
                passwordUpdatedAtMs: reqCreatedMs || Date.now(),
                status: 'pending',
                createdAtMs: reqCreatedMs || Date.now(),
              };
              nextAccounts = nextAccounts.map((a) => (a.id === existing.id ? refreshedAcc : a));
              accountsChanged = true;
              toDeleteAfterPublish.push(req.id);
              if (!alertedPendingRequestIdsRef.current.has(req.id)) {
                alertedPendingRequestIdsRef.current.add(req.id);
                anyNewRegistration = true;
              }
            } else if (existing.status !== 'pending') {
              // Request already approved/blocked -> safe to clean up from Firestore
              toDeleteFromCloud.push(req.id);
            } else {
              if (reqCreatedMs > Number(existing.createdAtMs || 0)) {
                const updatedPending: MemberAccount = {
                  ...existing,
                  displayName: req.displayName || existing.displayName,
                  accountType: normalizeMemberAccountType(req.accountType),
                  linkedPlayerId: req.linkedPlayerId || existing.linkedPlayerId,
                  linkedPlayerName: req.linkedPlayerName || existing.linkedPlayerName,
                  passwordHash: req.passwordHash || existing.passwordHash,
                  passwordUpdatedAtMs: reqCreatedMs,
                  createdAtMs: reqCreatedMs,
                };
                nextAccounts = nextAccounts.map((a) =>
                  a.id === existing.id ? updatedPending : a
                );
                accountsChanged = true;
              }
              if (!alertedPendingRequestIdsRef.current.has(req.id)) {
                alertedPendingRequestIdsRef.current.add(req.id);
                anyNewRegistration = true;
              }
            }
            if (req.plainPassword) {
              const prevSec = nextCreds[existing.id];
              const reqMs = Number(req.createdAtMs || Date.now());
              if (!prevSec || reqMs >= (prevSec.updatedAtMs || 0)) {
                nextCreds[existing.id] = {
                  accountId: existing.id,
                  username: existing.username,
                  plainPassword: req.plainPassword,
                  updatedAtMs: reqMs,
                  changedByMember: false,
                };
                credsChanged = true;
              }
            }
            processedRequestIdsRef.current.add(req.id);
          } else {
            const newAcc: MemberAccount = {
              id: resolvedAccountId,
              username: req.username,
              displayName: req.displayName,
              accountType: normalizeMemberAccountType(req.accountType),
              linkedPlayerId: req.linkedPlayerId,
              linkedPlayerName: req.linkedPlayerName,
              passwordHash: req.passwordHash,
              status: 'pending',
              createdAtMs: req.createdAtMs || Date.now(),
              loginCount: 0,
            };
            rememberCloudRequestForAccount(newAcc.id, req.id);
            nextAccounts = mergeMemberAccountsList(nextAccounts, [newAcc]);
            accountsChanged = true;
            if (!alertedPendingRequestIdsRef.current.has(req.id)) {
              alertedPendingRequestIdsRef.current.add(req.id);
              anyNewRegistration = true;
            }
            processedRequestIdsRef.current.add(req.id);
            if (req.plainPassword) {
              nextCreds[newAcc.id] = {
                accountId: newAcc.id,
                username: newAcc.username,
                plainPassword: req.plainPassword,
                updatedAtMs: req.createdAtMs || Date.now(),
                changedByMember: false,
              };
              credsChanged = true;
            }
          }
        } else if (req.requestType === 'password_change') {
          if (processedRequestIdsRef.current.has(req.id)) {
            toDeleteFromCloud.push(req.id);
            continue;
          }
          const cleanUserLower = (req.username || '').trim().toLowerCase();
          const targetIdx = nextAccounts.findIndex(
            (a) =>
              (req.targetAccountId && a.id === req.targetAccountId) ||
              a.username.trim().toLowerCase() === cleanUserLower
          );
          if (targetIdx >= 0) {
            processedRequestIdsRef.current.add(req.id);
            toDeleteFromCloud.push(req.id);
            const target = nextAccounts[targetIdx];
            const reqMs = Number(req.createdAtMs || Date.now());
            if (reqMs >= Number(target.passwordUpdatedAtMs || 0)) {
              nextAccounts[targetIdx] = {
                ...target,
                passwordHash: req.passwordHash,
                passwordUpdatedAtMs: reqMs,
              };
              accountsChanged = true;
              anyPasswordChange = true;
              if (req.plainPassword) {
                nextCreds[target.id] = {
                  accountId: target.id,
                  username: target.username,
                  plainPassword: req.plainPassword,
                  updatedAtMs: reqMs,
                  changedByMember: true,
                };
                credsChanged = true;
              }
              apiFetch('/api/accounts/change-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  id: target.id,
                  username: target.username,
                  passwordHash: req.passwordHash,
                  plainPassword: req.plainPassword,
                }),
              }).catch(() => {});
            }
          }
        }
      }

      if (accountsChanged) {
        latestStateRef.current.memberAccounts = nextAccounts;
        safeSetItem('tghilgen04_member_accounts_v1', JSON.stringify(nextAccounts));
        setMemberAccounts(nextAccounts);
        void syncMemberAccountsToServer(nextAccounts, 'merge');
      }
      if (credsChanged) {
        memberCredentialsRef.current = nextCreds;
        latestStateRef.current.memberCredentials = nextCreds;
        safeSetItem('tghilgen04_admin_member_creds_v1', JSON.stringify(nextCreds));
        setMemberCredentials(nextCreds);
        void syncMemberSecretsToServer(Object.values(nextCreds));
      }
      if (accountsChanged || credsChanged) {
        scheduleAutoCloudSync({
          ...(accountsChanged ? { memberAccounts: nextAccounts } : {}),
          ...(credsChanged ? { memberCredentials: nextCreds } : {}),
        });
        if (auth.currentUser?.emailVerified) {
          if (accountsChanged) {
            void publishMemberAccountsSectionToCloud(
              nextAccounts,
              latestStateRef.current.currentUsername,
              localPublishIdsRef
            ).then((pubRes) => {
              if (pubRes.ok) {
                for (const reqId of toDeleteAfterPublish) {
                  void deleteMemberRequestFromCloud(reqId);
                }
              }
            });
          }
          if (credsChanged) {
            void publishMemberCredentialsToCloud(Object.values(nextCreds));
          }
        }
      }
      for (const reqId of toDeleteFromCloud) {
        void deleteMemberRequestFromCloud(reqId);
      }
      if (anyNewRegistration) {
        setRemotePendingLoginSignalAtMs(null);
        playAdminAlertChimeAndNotification(
          'Neue Login-Anfrage',
          'Ein Mitglied hat gerade „Login anfordern“ gesendet.'
        );
        showToast('🔔 Neue Login-Anfrage eingegangen! Bitte direkt freigeben oder prüfen.');
      } else if (anyPasswordChange) {
        showToast('🔑 Ein Mitglied hat sein Passwort aktualisiert.');
      }
    },
    [
      mergeMemberAccountsList,
      playAdminAlertChimeAndNotification,
      scheduleAutoCloudSync,
      syncMemberAccountsToServer,
      syncMemberSecretsToServer,
    ]
  );

  const processIncomingChatInbox = useCallback(
    (inboxDocs: ChatInboxDoc[]) => {
      if (!inboxDocs || inboxDocs.length === 0) return;
      const role = latestStateRef.current.userRole;
      if (role !== 'admin' && role !== 'admin2') return;

      const sorted = [...inboxDocs].sort(
        (a, b) => Number(a.createdAtMs || 0) - Number(b.createdAtMs || 0)
      );
      const currentMsgs = [...latestStateRef.current.chatMessages];
      const existingIds = new Set(currentMsgs.map((m) => m.id));
      const addedMsgs: ChatMessage[] = [];
      const toDeleteIds: string[] = [];

      for (const doc of sorted) {
        if (!doc || !doc.id) continue;
        toDeleteIds.push(doc.id);
        if (
          processedChatInboxIdsRef.current.has(doc.id) ||
          recentlyDeletedChatIdsRef.current.has(doc.id) ||
          existingIds.has(doc.id)
        ) {
          continue;
        }
        processedChatInboxIdsRef.current.add(doc.id);
        existingIds.add(doc.id);
        addedMsgs.push({
          id: doc.id,
          authorName: doc.authorName,
          authorRole: doc.authorRole,
          content: doc.content,
          category: doc.category || 'Allgemein',
          timestamp: doc.timestamp,
        });
      }

      if (addedMsgs.length > 0) {
        const nextMessages = [...currentMsgs, ...addedMsgs];
        latestStateRef.current.chatMessages = nextMessages;
        setChatMessages(nextMessages);
        safeSetItem('tghilgen04_chat_v4', JSON.stringify(nextMessages));
        void publishTeamStateToExpressRelay(
          {
            ...latestStateRef.current,
            chatMessages: nextMessages,
          },
          { sectionKeys: ['chatMessages'] }
        );
        if (auth.currentUser?.emailVerified) {
          void publishChatSectionToCloud(
            nextMessages,
            latestStateRef.current.currentUsername,
            localPublishIdsRef
          );
        }
      }

      for (const msgId of toDeleteIds) {
        void deleteChatInboxFromCloud(msgId);
      }
    },
    [publishTeamStateToExpressRelay]
  );

  const processIncomingPresencePings = useCallback((pings: PresencePingDoc[]) => {
    if (!pings || pings.length === 0) return;
    const role = latestStateRef.current.userRole;
    if (role !== 'admin' && role !== 'admin2') return;

    const nowMs = Date.now();
    const cutoff = nowMs - 2.5 * 60 * 1000;
    const bySession = new Map<string, PresenceMember>();
    for (const m of serverPresenceRef.current) {
      if (m && m.sessionId && Number(m.lastSeenMs) >= cutoff) {
        bySession.set(m.sessionId, m);
      }
    }

    const toDeleteIds: string[] = [];
    let anyUpdated = false;
    for (const ping of pings) {
      if (!ping || !ping.id) continue;
      toDeleteIds.push(ping.id);
      if (processedPresencePingIdsRef.current.has(ping.id)) continue;
      processedPresencePingIdsRef.current.add(ping.id);
      if (!ping.sessionId || Number(ping.lastSeenMs) < cutoff) continue;

      const prev = bySession.get(ping.sessionId);
      if (!prev || Number(ping.lastSeenMs) > Number(prev.lastSeenMs)) {
        bySession.set(ping.sessionId, {
          sessionId: ping.sessionId,
          name: ping.name || 'Mitglied',
          role: ping.role || 'guest',
          lastSeenMs: Math.min(nowMs, Number(ping.lastSeenMs) || nowMs),
        });
        anyUpdated = true;
      }
    }

    if (anyUpdated) {
      const merged = Array.from(bySession.values()).sort(
        (a, b) => b.lastSeenMs - a.lastSeenMs
      );
      serverPresenceRef.current = merged;
      setServerPresenceUsers(merged);
      setLiveChatUsers(merged);
      if (auth.currentUser?.emailVerified) {
        publishPresenceHeartbeat(
          presenceSessionIdRef.current,
          latestStateRef.current.currentUsername,
          latestStateRef.current.userRole,
          merged
        ).catch(() => {});
      }
    }

    for (const pid of toDeleteIds) {
      void deletePresencePingFromCloud(pid);
    }
  }, []);

  const processIncomingVisitorPings = useCallback((pings: VisitorPingDoc[]) => {
    if (!pings || pings.length === 0) return;
    const role = latestStateRef.current.userRole;
    if (role !== 'admin' && role !== 'admin2') return;

    const incomingLogs: VisitorLogEntry[] = [];
    const toDeleteIds: string[] = [];

    for (const ping of pings) {
      if (!ping || !ping.id) continue;
      toDeleteIds.push(ping.id);
      if (processedVisitorPingIdsRef.current.has(ping.id)) continue;
      processedVisitorPingIdsRef.current.add(ping.id);
      if (!ping.deviceId || !ping.date) continue;
      if (ping.role === 'admin' || ping.role === 'admin2' || ping.accountType === 'admin') {
        continue;
      }
      const atMs = Number(ping.lastVisitMs) || Date.now();
      incomingLogs.push({
        id: `${ping.deviceId}__${ping.date}`,
        deviceId: ping.deviceId,
        displayName: ping.displayName || 'Gast (Nur Lesen)',
        role: (ping.role as UserRole) || 'guest',
        accountId: ping.accountId,
        accountType: ping.accountType as VisitorLogEntry['accountType'],
        linkedPlayerId: ping.linkedPlayerId,
        deviceSummary: ping.deviceSummary || 'Mobilgerät',
        platform: ping.platform || 'Web',
        browser: ping.browser || 'Browser',
        screenRes: ping.screenRes,
        locationLabel: ping.locationLabel,
        timezone: ping.timezone,
        language: ping.language,
        date: ping.date,
        firstVisitMs: atMs,
        lastVisitMs: atMs,
        visitCount: 1,
        visitTimes: ping.isNewSessionVisit === false ? [] : [atMs],
        visitedPages: ping.visitedPage ? [{ page: ping.visitedPage, atMs }] : undefined,
      });
    }

    if (incomingLogs.length > 0) {
      const merged = mergeVisitorLogs(latestStateRef.current.visitorLogs, incomingLogs);
      latestStateRef.current.visitorLogs = merged;
      setVisitorLogs(merged);
      safeSetItem('tghilgen04_visitor_logs_v1', JSON.stringify(merged));
      if (auth.currentUser?.emailVerified) {
        void publishVisitorsSectionToCloud(
          merged,
          latestStateRef.current.currentUsername,
          localPublishIdsRef
        );
      }
    }

    for (const vid of toDeleteIds) {
      void deleteVisitorPingFromCloud(vid);
    }
  }, []);

  const processIncomingTeamSyncInbox = useCallback(
    (docs: TeamSyncInboxDoc[]) => {
      if (!docs || docs.length === 0) return;
      const role = latestStateRef.current.userRole;
      if (role !== 'admin' && role !== 'admin2') return;

      const sorted = [...docs].sort(
        (a, b) => Number(a.clientTsMs || a.createdAtMs || 0) - Number(b.clientTsMs || b.createdAtMs || 0)
      );

      const changedRelayKeys = new Set<string>();
      const changedCloudSections = new Set<string>();
      const toDeleteIds: string[] = [];
      let kasseUpdatedLabel: { actorName: string } | null = null;
      const nowMs = Date.now();

      for (const entry of sorted) {
        if (!entry || !entry.id) continue;
        toDeleteIds.push(entry.id);
        if (processedTeamSyncInboxIdsRef.current.has(entry.id)) continue;
        processedTeamSyncInboxIdsRef.current.add(entry.id);
        if (entry.originSessionId && entry.originSessionId === presenceSessionIdRef.current) {
          continue;
        }
        if (!entry.payloadJson) continue;
        let parsed: unknown;
        try {
          parsed = JSON.parse(entry.payloadJson);
        } catch {
          continue;
        }

        switch (entry.sectionKey) {
          case 'kasse': {
            if (!parsed || typeof parsed !== 'object') break;
            const kObj = parsed as {
              contributions?: PlayerContributionRecord[];
              transactions?: KassenTransaction[];
              monthlyContributionAmount?: number;
            };
            const prevSig = lastKnownKasseSigRef.current;
            if (Array.isArray(kObj.contributions)) {
              cloudKasseAppliedRef.current = true;
              latestStateRef.current.contributions = kObj.contributions;
              setContributions(kObj.contributions);
              safeSetItem('tghilgen04_contributions_v4', JSON.stringify(kObj.contributions));
              changedRelayKeys.add('contributions');
              lastLocalSectionSaveAtRef.current.contributions = nowMs;
            }
            if (Array.isArray(kObj.transactions)) {
              cloudKasseAppliedRef.current = true;
              latestStateRef.current.transactions = kObj.transactions;
              setTransactions(kObj.transactions);
              safeSetItem('tghilgen04_transactions_v4', JSON.stringify(kObj.transactions));
              changedRelayKeys.add('transactions');
              lastLocalSectionSaveAtRef.current.transactions = nowMs;
            }
            if (
              typeof kObj.monthlyContributionAmount === 'number' &&
              isFinite(kObj.monthlyContributionAmount) &&
              kObj.monthlyContributionAmount > 0
            ) {
              const cleanAmount = normalizeContributionAmount(kObj.monthlyContributionAmount);
              const curProf = latestStateRef.current.clubProfile;
              if (curProf.monthlyContributionAmount !== cleanAmount) {
                const nextProf: ClubProfile = {
                  ...curProf,
                  monthlyContributionAmount: cleanAmount,
                  monthlyFee: buildMonthlyFeeDescription(cleanAmount, curProf.monthlyFee),
                };
                latestStateRef.current.clubProfile = nextProf;
                setClubProfile(nextProf);
                safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(nextProf));
                changedRelayKeys.add('clubProfile');
                changedCloudSections.add('club_profile');
                lastLocalSectionSaveAtRef.current.clubProfile = nowMs;
                lastLocalSectionSaveAtRef.current.club_profile = nowMs;
              }
            }
            const nextSig = computeKasseDataSig(
              latestStateRef.current.contributions,
              latestStateRef.current.transactions
            );
            lastKnownKasseSigRef.current = nextSig;
            lastLocalSectionSaveAtRef.current.kasse = nowMs;
            changedCloudSections.add('kasse');
            if (prevSig !== nextSig) {
              kasseUpdatedLabel = { actorName: entry.actorName || 'Kassenwart' };
            }
            break;
          }
          case 'trikotwaesche': {
            if (!Array.isArray(parsed)) break;
            const list = parsed as TrikotwaescheItem[];
            latestStateRef.current.trikotwaesche = list;
            setTrikotwaesche(list);
            safeSetItem('tghilgen04_trikotwaesche_v4', JSON.stringify(list));
            lastLocalSectionSaveAtRef.current.trikotwaesche = nowMs;
            changedRelayKeys.add('trikotwaesche');
            changedCloudSections.add('trikotwaesche');
            break;
          }
          case 'leibchen': {
            if (!Array.isArray(parsed)) break;
            const list = parsed as LeibchenwaescheItem[];
            latestStateRef.current.leibchenItems = list;
            setLeibchenItems(list);
            safeSetItem('tghilgen04_leibchen_v4', JSON.stringify(list));
            lastLocalSectionSaveAtRef.current.leibchenItems = nowMs;
            lastLocalSectionSaveAtRef.current.leibchen = nowMs;
            changedRelayKeys.add('leibchenItems');
            changedCloudSections.add('leibchen');
            break;
          }
          case 'nominations': {
            if (!Array.isArray(parsed)) break;
            const list = parsed as MatchNomination[];
            latestStateRef.current.nominations = list;
            setNominations(list);
            safeSetItem('tghilgen04_nominations_v4', JSON.stringify(list));
            lastLocalNominationSaveAtRef.current = nowMs;
            lastLocalSectionSaveAtRef.current.nominations = nowMs;
            changedRelayKeys.add('nominations');
            changedCloudSections.add('nominations');
            break;
          }
          case 'polls': {
            if (!Array.isArray(parsed)) break;
            const list = parsed as TeamPoll[];
            latestStateRef.current.polls = list;
            setPolls(list);
            safeSetItem('tghilgen04_polls_v4', JSON.stringify(list));
            lastLocalSectionSaveAtRef.current.polls = nowMs;
            changedRelayKeys.add('polls');
            changedCloudSections.add('polls');
            break;
          }
          case 'announcements': {
            if (!Array.isArray(parsed)) break;
            const list = (parsed as Announcement[]).filter(
              (a) =>
                a &&
                a.id &&
                !deletedAnnouncementIdsRef.current.has(a.id) &&
                !isAutoKasseReminderId(a.id)
            );
            latestStateRef.current.announcements = list;
            setAnnouncements(list);
            safeSetItem('tghilgen04_announcements_v4', JSON.stringify(list));
            lastLocalSectionSaveAtRef.current.announcements = nowMs;
            changedRelayKeys.add('announcements');
            changedCloudSections.add('announcements');
            break;
          }
          case 'verkauf': {
            if (!parsed || typeof parsed !== 'object') break;
            const vObj = parsed as {
              items?: VerkaufMaterialItem[];
              messages?: ChatMessage[];
              meta?: VerkaufListMeta;
            };
            if (Array.isArray(vObj.items)) {
              const clean = sanitizeVerkaufItemsList(vObj.items);
              latestStateRef.current.verkaufItems = clean;
              setVerkaufItems(clean);
              safeSetItem('tghilgen04_verkauf_items_v4', JSON.stringify(clean));
              lastLocalSectionSaveAtRef.current.verkaufItems = nowMs;
              changedRelayKeys.add('verkaufItems');
            }
            if (Array.isArray(vObj.messages)) {
              latestStateRef.current.verkaufMessages = vObj.messages;
              setVerkaufMessages(vObj.messages);
              safeSetItem('tghilgen04_verkauf_messages_v4', JSON.stringify(vObj.messages));
              lastLocalSectionSaveAtRef.current.verkaufMessages = nowMs;
              changedRelayKeys.add('verkaufMessages');
            }
            if (vObj.meta && typeof vObj.meta === 'object') {
              latestStateRef.current.verkaufMeta = vObj.meta;
              setVerkaufMeta(vObj.meta);
              safeSetItem('tghilgen04_verkauf_meta_v4', JSON.stringify(vObj.meta));
              lastLocalSectionSaveAtRef.current.verkaufMeta = nowMs;
              changedRelayKeys.add('verkaufMeta');
            }
            lastLocalSectionSaveAtRef.current.verkauf = nowMs;
            changedCloudSections.add('verkauf');
            break;
          }
          case 'carpools': {
            if (!parsed || typeof parsed !== 'object') break;
            const cObj = parsed as { rides?: CarpoolRide[]; requests?: CarpoolRequest[] };
            if (Array.isArray(cObj.rides)) {
              latestStateRef.current.carpoolRides = cObj.rides;
              setCarpoolRides(cObj.rides);
              safeSetItem('tghilgen04_carpools_v4', JSON.stringify(cObj.rides));
              lastLocalSectionSaveAtRef.current.carpoolRides = nowMs;
              changedRelayKeys.add('carpoolRides');
            }
            if (Array.isArray(cObj.requests)) {
              latestStateRef.current.carpoolRequests = cObj.requests;
              setCarpoolRequests(cObj.requests);
              safeSetItem('tghilgen04_carpool_requests_v4', JSON.stringify(cObj.requests));
              lastLocalSectionSaveAtRef.current.carpoolRequests = nowMs;
              changedRelayKeys.add('carpoolRequests');
            }
            lastLocalSectionSaveAtRef.current.carpools = nowMs;
            changedCloudSections.add('carpools');
            break;
          }
          case 'events': {
            if (!Array.isArray(parsed)) break;
            const normalized = ensureUpcomingTrainingsCount(
              normalizeTeamEventsList(parsed as TeamEvent[], latestStateRef.current.events),
              6
            );
            const cal = calibrateDominikoAttendanceSnapshot(
              normalized,
              latestStateRef.current.players
            );
            latestStateRef.current.events = cal.events;
            setEvents(cal.events);
            safeSetItem('tghilgen04_events_v4', JSON.stringify(cal.events));
            lastLocalEventsSaveAtRef.current = nowMs;
            lastLocalSectionSaveAtRef.current.events = nowMs;
            changedRelayKeys.add('events');
            changedCloudSections.add('events');
            if (cal.changed) {
              latestStateRef.current.players = cal.players;
              setPlayers(cal.players);
              persistPlayersToLocalStorage(cal.players);
              lastLocalSectionSaveAtRef.current.players = nowMs;
              lastLocalSectionSaveAtRef.current.players_public = nowMs;
              changedRelayKeys.add('players');
              changedCloudSections.add('players_public');
            }
            break;
          }
          case 'players_public': {
            if (!Array.isArray(parsed)) break;
            const prevMap = new Map(latestStateRef.current.players.map((p) => [p.id, p]));
            const nextList = sortPlayersByJersey(
              (parsed as Player[]).map((ip) => {
                const ex = prevMap.get(ip.id);
                return {
                  ...ip,
                  phone: ex?.phone || ip.phone,
                  parentContact: ex?.parentContact || ip.parentContact,
                  photoUrl:
                    ex?.photoUrl ||
                    ip.photoUrl ||
                    getPlayerAvatarUrl(ip.firstName, Number(ip.number) || 1, ip.position),
                };
              })
            );
            if (!arePlayersEqual(latestStateRef.current.players, nextList)) {
              latestStateRef.current.players = nextList;
              setPlayers(nextList);
              persistPlayersToLocalStorage(nextList);
              lastLocalSectionSaveAtRef.current.players = nowMs;
              lastLocalSectionSaveAtRef.current.players_public = nowMs;
              changedRelayKeys.add('players');
              changedCloudSections.add('players_public');
            }
            break;
          }
          case 'officials_public': {
            if (!Array.isArray(parsed)) break;
            const nextOfficials = mergeOfficialsPreservingPayments(
              latestStateRef.current.officials,
              parsed as TeamOfficial[]
            );
            latestStateRef.current.officials = nextOfficials;
            setOfficials(nextOfficials);
            safeSetItem('tghilgen04_officials_v4', JSON.stringify(nextOfficials));
            lastLocalSectionSaveAtRef.current.officials = nowMs;
            changedRelayKeys.add('officials');
            changedCloudSections.add('officials');
            break;
          }
          case 'taktik': {
            if (!parsed || typeof parsed !== 'object') break;
            const cfg = parsed as TaktikBoardConfig;
            if (!Array.isArray(cfg.positions)) break;
            latestStateRef.current.taktikConfig = cfg;
            setTaktikConfig(cfg);
            safeSetItem('tghilgen04_taktik_v4', JSON.stringify(cfg));
            lastLocalSectionSaveAtRef.current.taktikConfig = nowMs;
            lastLocalSectionSaveAtRef.current.taktik = nowMs;
            changedRelayKeys.add('taktikConfig');
            changedCloudSections.add('taktik');
            break;
          }
          case 'club_profile': {
            if (!parsed || typeof parsed !== 'object') break;
            const cur = latestStateRef.current.clubProfile;
            const inc = parsed as ClubProfile;
            const mergedHero = inc.heroBannerStyle
              ? {
                  ...(cur.heroBannerStyle || {}),
                  ...inc.heroBannerStyle,
                  backgroundImage:
                    inc.heroBannerStyle.backgroundImage || cur.heroBannerStyle?.backgroundImage,
                }
              : cur.heroBannerStyle;
            const mergedSectionBanners = inc.sectionBannerStyles
              ? Object.fromEntries(
                  Array.from(
                    new Set([
                      ...Object.keys(cur.sectionBannerStyles || {}),
                      ...Object.keys(inc.sectionBannerStyles || {}),
                    ])
                  ).map((k) => {
                    const secKey = k as SectionBannerId;
                    const curSec = cur.sectionBannerStyles?.[secKey];
                    const incSec = inc.sectionBannerStyles?.[secKey];
                    if (!incSec) return [k, curSec];
                    return [
                      k,
                      {
                        ...(curSec || {}),
                        ...incSec,
                        backgroundImage: incSec.backgroundImage || curSec?.backgroundImage,
                      },
                    ];
                  })
                )
              : cur.sectionBannerStyles;
            const mergedProfile = sanitizeClubProfileDesign({
              ...cur,
              ...inc,
              phone: cur.phone,
              email: cur.email,
              logoUrl: inc.logoUrl || cur.logoUrl,
              heroBannerStyle: mergedHero,
              sectionBannerStyles: mergedSectionBanners,
            });
            latestStateRef.current.clubProfile = mergedProfile;
            setClubProfile(mergedProfile);
            safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(mergedProfile));
            lastLocalSectionSaveAtRef.current.clubProfile = nowMs;
            lastLocalSectionSaveAtRef.current.club_profile = nowMs;
            changedRelayKeys.add('clubProfile');
            changedCloudSections.add('club_profile');
            break;
          }
        }
      }

      if (changedRelayKeys.size > 0) {
        setRemotePendingSyncSignalAtMs(null);
        void publishTeamStateToExpressRelay(latestStateRef.current, {
          sectionKeys: Array.from(changedRelayKeys),
        });
        if (auth.currentUser?.emailVerified && changedCloudSections.size > 0) {
          void syncSnapshotToCloudSilently(latestStateRef.current, {
            onlySections: Array.from(changedCloudSections),
          });
        }
        if (kasseUpdatedLabel) {
          showToast(
            `💶 Kassen-Update von ${kasseUpdatedLabel.actorName} live übernommen & synchronisiert! ✓`
          );
        }
      }

      for (const syncId of toDeleteIds) {
        void deleteTeamSyncInboxFromCloud(syncId);
      }
    },
    [
      arePlayersEqual,
      computeKasseDataSig,
      publishTeamStateToExpressRelay,
      syncSnapshotToCloudSilently,
    ]
  );

  const fetchMemberAccountsFromServer = useCallback(
    async (
      forceCloud = false
    ): Promise<{ pendingCount: number; totalCount: number; cloudChecked: boolean; signalDetected?: boolean }> => {
      let cloudChecked = false;
      let signalDetected = false;
      try {
        if (!isApiRelayMarkedUnavailable()) {
          const res = await apiFetch('/api/accounts');
          if (res.ok && isJsonApiResponse(res)) {
            const data = await res.json();
            if (Array.isArray(data?.deletedIds)) {
            let changed = false;
            for (const delId of data.deletedIds as string[]) {
              if (delId && !deletedMemberAccountIdsRef.current.has(delId)) {
                deletedMemberAccountIdsRef.current.add(delId);
                changed = true;
              }
            }
            if (changed) {
              safeSetItem(
                'tghilgen04_deleted_member_account_ids_v1',
                JSON.stringify(Array.from(deletedMemberAccountIdsRef.current).slice(-200))
              );
            }
          }
          if (data?.ok && Array.isArray(data.accounts)) {
            const cleanedPrev = latestStateRef.current.memberAccounts.filter(
              (a) => !deletedMemberAccountIdsRef.current.has(a.id)
            );
            const merged = mergeMemberAccountsList(cleanedPrev, data.accounts as MemberAccount[]);
              if (!areMemberAccountsEqual(latestStateRef.current.memberAccounts, merged)) {
                latestStateRef.current.memberAccounts = merged;
                setMemberAccounts(merged);
              }
            }
          }
        }
      } catch {
        // Ignore transient Express error
      }

      // Direct Firestore poll of team_sections/member_accounts so Guests & Members reliably receive "Login Bestätigung"
      // across Shared URL <-> Dev URL & mobile browsers even if onSnapshot pauses
      const nowMs = Date.now();
      const myPending = safeJsonParse<StoredPendingLoginRequest[]>(
        'tghilgen04_my_pending_requests_v1',
        []
      );
      const pollCooldown =
        myPending.length > 0 ||
        isLoginModalOpen ||
        latestStateRef.current.userRole === 'admin' ||
        latestStateRef.current.userRole === 'admin2'
          ? 1500
          : 8000;

      if (forceCloud || nowMs - lastCloudAccountsPollMsRef.current >= pollCooldown) {
        lastCloudAccountsPollMsRef.current = nowMs;
        try {
          const cloudRes = await fetchMemberAccountsSectionFromServer();
          if (cloudRes && Array.isArray(cloudRes.accounts)) {
            const cleanedPrev = latestStateRef.current.memberAccounts.filter(
              (a) => !deletedMemberAccountIdsRef.current.has(a.id)
            );
            const merged = mergeMemberAccountsList(cleanedPrev, cloudRes.accounts);
            if (!areMemberAccountsEqual(latestStateRef.current.memberAccounts, merged)) {
              latestStateRef.current.memberAccounts = merged;
              safeSetItem('tghilgen04_member_accounts_v1', JSON.stringify(merged));
              setMemberAccounts(merged);
              void syncMemberAccountsToServer(cloudRes.accounts, 'merge');
            }
          }
        } catch {
          // Ignore transient Firestore error
        }
      }

      const role = latestStateRef.current.userRole;
      if (role === 'admin' || role === 'admin2') {
        try {
          const secRes = await apiFetch('/api/accounts/secrets');
          if (secRes.ok) {
            const secData = await secRes.json();
            if (secData?.ok && secData?.secrets) {
              setMemberCredentials((prev) => {
                const merged = mergeMemberCredentialsMap(
                  prev,
                  secData.secrets as Record<string, MemberCredentialSecret>
                );
                memberCredentialsRef.current = merged;
                latestStateRef.current.memberCredentials = merged;
                return merged;
              });
            }
          }
        } catch {
          // Ignore transient Express secrets error
        }

        let verifiedAdmin = isFirebaseAdmin;
        if (!verifiedAdmin && auth.currentUser?.emailVerified) {
          try {
            verifiedAdmin = await checkIsFirebaseAdmin(auth.currentUser);
            if (verifiedAdmin) {
              setIsFirebaseAdmin(true);
            }
          } catch {
            // Ignore transient auth check error
          }
        }

        if (verifiedAdmin) {
          cloudChecked = true;
          try {
            const [reqsRes, chatRes] = await Promise.allSettled([
              fetchPendingMemberRequestsFromServer(),
              fetchPendingChatInboxFromServer(),
            ]);
            if (reqsRes.status === 'fulfilled' && reqsRes.value.length > 0) {
              processIncomingMemberRequests(reqsRes.value);
            }
            if (chatRes.status === 'fulfilled' && chatRes.value.length > 0) {
              processIncomingChatInbox(chatRes.value);
            }
          } catch {
            // Ignore transient Firestore error
          }
        } else {
          try {
            const sig = await fetchLoginSignalFromCloud();
            if (sig && sig.pingAtMs > sessionStartedAtMsRef.current - 5 * 60 * 1000) {
              signalDetected = true;
              setRemotePendingLoginSignalAtMs(sig.pingAtMs);
              setDismissedCloudConnectBanner(false);
            }
          } catch {
            // Ignore transient signal check
          }
        }
      }

      const finalAccounts = latestStateRef.current.memberAccounts || [];
      return {
        pendingCount: finalAccounts.filter((a) => a.status === 'pending').length,
        totalCount: finalAccounts.length,
        cloudChecked,
        signalDetected,
      };
    },
    [
      isFirebaseAdmin,
      isLoginModalOpen,
      mergeMemberAccountsList,
      mergeMemberCredentialsMap,
      processIncomingMemberRequests,
      processIncomingChatInbox,
      syncMemberAccountsToServer,
    ]
  );

  // Revoke session automatically ONLY if admin explicitly blocks or deletes an approved personal account
  useEffect(() => {
    if (userRole === 'guest' || !accountSession.accountId) return;
    if (deletedMemberAccountIdsRef.current.has(accountSession.accountId)) {
      setUserRole('guest');
      setCurrentUsername('Gast (Nur Lesen)');
      setAccountSession({});
      persistAuthSessionToStorage('guest', 'Gast (Nur Lesen)', {}, true);
      return;
    }
    if (memberAccounts.length === 0) return;
    const matched = memberAccounts.find((a) => a.id === accountSession.accountId);
    if (matched && matched.status === 'blocked') {
      setUserRole('guest');
      setCurrentUsername('Gast (Nur Lesen)');
      setAccountSession({});
      persistAuthSessionToStorage('guest', 'Gast (Nur Lesen)', {}, true);
    }
  }, [userRole, accountSession.accountId, memberAccounts]);

  // Track daily & weekly page visitors, devices, location, visited pages, and recorded entries
  const trackDeviceVisit = useCallback(
    async (
      forceSessionCheck = true,
      overrides?: {
        visitedPage?: string;
        recordedAction?: VisitorActionEntry;
        username?: string;
        role?: UserRole;
        accountId?: string;
        accountType?: VisitorLogEntry['accountType'];
        linkedPlayerId?: string;
      }
    ) => {
      const dev = getClientDeviceInfo();
      const todayIso = getLocalIsoDate();
      const nowMs = Date.now();
      const isNewSessionVisit = forceSessionCheck ? shouldCountNewSessionVisit() : false;
      const entryId = `${dev.deviceId}__${todayIso}`;

      const resolvedRole = overrides?.role ?? latestStateRef.current.userRole;
      const resolvedName = overrides?.username ?? latestStateRef.current.currentUsername;
      const resolvedSession = accountSessionRef.current;
      const resolvedAccountId =
        overrides && 'accountId' in overrides
          ? overrides.accountId
          : resolvedRole === 'mitglied'
          ? resolvedSession.accountId
          : undefined;
      const resolvedAccountType: VisitorLogEntry['accountType'] =
        overrides?.accountType ||
        (resolvedRole === 'admin' || resolvedRole === 'admin2'
          ? 'admin'
          : resolvedRole === 'trainer'
          ? 'trainer'
          : resolvedRole === 'kasse' || resolvedRole === 'kassenwart'
          ? 'kasse'
          : resolvedRole === 'mitglied'
          ? resolvedSession.accountType || 'spieler'
          : 'guest');

      // Do NOT track Admin activities in Besucher logs
      if (resolvedRole === 'admin' || resolvedRole === 'admin2' || resolvedAccountType === 'admin') {
        return;
      }

      lastTrackedVisitorDateRef.current = todayIso;

      const resolvedLinkedPlayerId =
        overrides && 'linkedPlayerId' in overrides
          ? overrides.linkedPlayerId
          : resolvedSession.linkedPlayerId;

      const visitedPage = overrides?.visitedPage;
      const recordedAction = overrides?.recordedAction;
      const cachedGeoCity = readCachedClientGeoCitySync();
      const isQuietPageVisit = !forceSessionCheck && !recordedAction && Boolean(visitedPage);
      const shouldCommitVisitorUi = !isQuietPageVisit || activeTabRef.current === 'uebersicht';

      const applyLocalVisitorEntry = (prev: VisitorLogEntry[]): VisitorLogEntry[] => {
        const existing = prev.find((v) => v.id === entryId);
        const nextVisitTimes = Array.from(
          new Set([
            ...(existing?.visitTimes || []),
            ...(isNewSessionVisit || !existing?.visitTimes?.length ? [nowMs] : []),
          ])
        )
          .sort((a, b) => a - b)
          .slice(-30);
        const nextVisitedPages = visitedPage
          ? [...(existing?.visitedPages || []), { page: visitedPage, atMs: nowMs }].slice(-40)
          : existing?.visitedPages;
        const nextRecordedActions = recordedAction
          ? [recordedAction, ...(existing?.recordedActions || [])].slice(0, 40)
          : existing?.recordedActions;

        const localEntry: VisitorLogEntry = existing
          ? {
              ...existing,
              displayName:
                resolvedName && !resolvedName.startsWith('Gast')
                  ? resolvedName
                  : existing.displayName || resolvedName,
              role: resolvedRole !== 'guest' ? resolvedRole : existing.role || resolvedRole,
              accountId: resolvedAccountId || existing.accountId,
              accountType:
                resolvedAccountType !== 'guest'
                  ? resolvedAccountType
                  : existing.accountType || resolvedAccountType,
              linkedPlayerId: resolvedLinkedPlayerId || existing.linkedPlayerId,
              deviceSummary: dev.deviceSummary,
              platform: dev.platform,
              browser: dev.browser,
              screenRes: dev.screenRes || existing.screenRes,
              locationLabel: cachedGeoCity || existing.locationLabel,
              timezone: dev.timezone,
              language: dev.language,
              lastVisitMs: nowMs,
              visitCount: existing.visitCount + (isNewSessionVisit ? 1 : 0),
              visitTimes: nextVisitTimes,
              visitedPages: nextVisitedPages,
              recordedActions: nextRecordedActions,
            }
          : {
              id: entryId,
              deviceId: dev.deviceId,
              displayName: resolvedName,
              role: resolvedRole,
              accountId: resolvedAccountId,
              accountType: resolvedAccountType,
              linkedPlayerId: resolvedLinkedPlayerId,
              deviceSummary: dev.deviceSummary,
              platform: dev.platform,
              browser: dev.browser,
              screenRes: dev.screenRes || undefined,
              locationLabel: cachedGeoCity || undefined,
              timezone: dev.timezone,
              language: dev.language,
              date: todayIso,
              firstVisitMs: nowMs,
              lastVisitMs: nowMs,
              visitCount: 1,
              visitTimes: [nowMs],
              visitedPages: nextVisitedPages,
              recordedActions: nextRecordedActions,
            };
        const merged = mergeVisitorLogs(prev, [localEntry]);
        latestStateRef.current.visitorLogs = merged;
        return merged;
      };

      // Optimistic local registration without triggering full-App re-renders during background tab switches
      if (shouldCommitVisitorUi) {
        setVisitorLogs((prev) => applyLocalVisitorEntry(prev));
      } else {
        applyLocalVisitorEntry(latestStateRef.current.visitorLogs);
      }

      try {
        const res = await apiFetch('/api/visitors/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: presenceSessionIdRef.current,
            deviceId: dev.deviceId,
            displayName: resolvedName,
            role: resolvedRole,
            accountId: resolvedAccountId,
            accountType: resolvedAccountType,
            linkedPlayerId: resolvedLinkedPlayerId,
            deviceSummary: dev.deviceSummary,
            platform: dev.platform,
            browser: dev.browser,
            screenRes: dev.screenRes,
            timezone: dev.timezone,
            language: dev.language,
            clientGeoCity: cachedGeoCity,
            date: todayIso,
            isNewSessionVisit,
            visitedPage,
            recordedAction,
            seedVisitors:
              isNewSessionVisit || (!visitedPage && !recordedAction)
                ? latestStateRef.current.visitorLogs
                    .filter((v) => v && v.role !== 'admin' && v.role !== 'admin2' && v.accountType !== 'admin')
                    .slice(0, 120)
                : undefined,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.ok && Array.isArray(data.visitors)) {
            if (!isQuietPageVisit || activeTabRef.current === 'uebersicht') {
              setVisitorLogs((prev) => {
                const merged = mergeVisitorLogs(prev, data.visitors as VisitorLogEntry[]);
                latestStateRef.current.visitorLogs = merged;
                return merged;
              });
            } else {
              const merged = mergeVisitorLogs(
                latestStateRef.current.visitorLogs,
                data.visitors as VisitorLogEntry[]
              );
              latestStateRef.current.visitorLogs = merged;
            }
          }
        }
      } catch {
        // Ignore transient network errors; local record stays intact
      }

      if (!auth.currentUser || !auth.currentUser.emailVerified) {
        const pingKey = `${entryId}|${resolvedRole}|${resolvedName}|${visitedPage || ''}|${recordedAction?.id || ''}`;
        const minCooldown = recordedAction ? 1000 : isNewSessionVisit ? 1500 : 20000;
        if (
          pingKey !== lastCloudVisitorPingKeyRef.current ||
          nowMs - lastCloudVisitorPingMsRef.current >= minCooldown
        ) {
          lastCloudVisitorPingKeyRef.current = pingKey;
          lastCloudVisitorPingMsRef.current = nowMs;
          submitVisitorPingToCloud({
            id: `vp_${dev.deviceId.slice(-12)}_${nowMs}`,
            deviceId: dev.deviceId,
            date: todayIso,
            displayName: resolvedName,
            role: resolvedRole,
            accountId: resolvedAccountId,
            accountType: resolvedAccountType,
            linkedPlayerId: resolvedLinkedPlayerId,
            deviceSummary: dev.deviceSummary,
            platform: dev.platform,
            browser: dev.browser,
            screenRes: dev.screenRes || undefined,
            locationLabel: cachedGeoCity || undefined,
            timezone: dev.timezone,
            language: dev.language,
            lastVisitMs: nowMs,
            visitedPage,
            isNewSessionVisit,
          }).catch(() => {});
        }
      }

      if (!cachedGeoCity && !geoRefreshDoneRef.current) {
        geoRefreshDoneRef.current = true;
        void getCachedClientGeoCity().then((city) => {
          if (city) {
            void trackDeviceVisit(false);
          }
        });
      }
    },
    []
  );
  trackDeviceVisitRef.current = trackDeviceVisit;

  const recordVisitorActivity = useCallback(
    (area: string, summary: string) => {
      const action: VisitorActionEntry = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        area,
        summary,
        atMs: Date.now(),
        actorName: latestStateRef.current.currentUsername,
      };
      void trackDeviceVisit(false, { recordedAction: action });
    },
    [trackDeviceVisit]
  );

  const pendingNavVisitTimerRef = useRef<number | null>(null);

  const schedulePageVisitTrack = useCallback(
    (visitedPage: string) => {
      if (pendingNavVisitTimerRef.current !== null) {
        window.clearTimeout(pendingNavVisitTimerRef.current);
      }
      pendingNavVisitTimerRef.current = window.setTimeout(() => {
        pendingNavVisitTimerRef.current = null;
        void trackDeviceVisit(false, { visitedPage });
      }, 280);
    },
    [trackDeviceVisit]
  );

  useEffect(() => {
    return () => {
      if (pendingNavVisitTimerRef.current !== null) {
        window.clearTimeout(pendingNavVisitTimerRef.current);
      }
    };
  }, []);

  const handleSelectTab = useCallback(
    (tab: NavTab) => {
      if (
        latestStateRef.current.userRole === 'guest' &&
        (tab === 'kasse' ||
          tab === 'taktik' ||
          tab === 'verantwortliche' ||
          tab === 'nominierung')
      ) {
        openLoginModal('login');
        showToast(
          '🔒 Kasse, Taktiktafel, Nominierung und Statistiken sind nur nach Anmeldung sichtbar.'
        );
        return;
      }
      const normalizedInput: NavTab =
        (tab as string) === 'chat' ? 'uebersicht' : tab;
      const nextMainTab: NavTab =
        normalizedInput === 'nominierung' ? 'kader' : normalizedInput;
      setVisualTab(nextMainTab);
      startTransition(() => {
        if (normalizedInput === 'nominierung') {
          setKaderSubTab('nominierung');
        }
        setActiveTab(nextMainTab);
        setVisitedTabs((prev) => {
          if (prev.has(nextMainTab)) return prev;
          const next = new Set(prev);
          next.add(nextMainTab);
          return next;
        });
      });
      schedulePageVisitTrack(TAB_PAGE_LABELS[tab] || tab);
    },
    [schedulePageVisitTrack, openLoginModal]
  );

  const handleOpenKalenderEvent = useCallback(
    (eventId: string) => {
      kalenderEventJumpNonceRef.current += 1;
      setRequestedKalenderEvent({
        eventId,
        nonce: kalenderEventJumpNonceRef.current,
      });
      handleSelectTab('kalender');
    },
    [handleSelectTab]
  );

  // Sync visualTab when activeTab updates externally & sync deferred visitorLogs on returning to Übersicht
  useEffect(() => {
    setVisualTab((prev) => (prev === activeTab ? prev : activeTab));
    if (activeTab === 'uebersicht') {
      setVisitorLogs((prev) =>
        latestStateRef.current.visitorLogs === prev ? prev : latestStateRef.current.visitorLogs
      );
    }
  }, [activeTab]);

  // Track visited tabs lazily for instant KeepAlive switching; purge protected tabs on guest logout
  useEffect(() => {
    setVisitedTabs((prev) => {
      const next = new Set(prev);
      let changed = false;
      if (userRole === 'guest') {
        if (next.delete('kasse')) changed = true;
        if (next.delete('taktik')) changed = true;
        if (next.delete('verantwortliche')) changed = true;
      }
      const normalized = activeTab === 'nominierung' ? 'kader' : activeTab;
      if (
        !(
          userRole === 'guest' &&
          (normalized === 'kasse' ||
            normalized === 'taktik' ||
            normalized === 'verantwortliche')
        ) &&
        !next.has(normalized)
      ) {
        next.add(normalized);
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [activeTab, userRole]);

  // Ensure restricted tabs redirect cleanly if user logs out to guest
  useEffect(() => {
    if (
      userRole === 'guest' &&
      (activeTab === 'kasse' || activeTab === 'taktik' || activeTab === 'verantwortliche')
    ) {
      setVisualTab('uebersicht');
      setActiveTab('uebersicht');
    }
    if (
      userRole === 'guest' &&
      (kaderSubTab === 'nominierung' || kaderSubTab === 'taktik')
    ) {
      setKaderSubTab('kader');
    }
  }, [userRole, activeTab, kaderSubTab]);

  const handleRefreshVisitors = useCallback(async () => {
    try {
      const res = await apiFetch('/api/visitors');
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && Array.isArray(data.visitors)) {
          setVisitorLogs((prev) => {
            const merged = mergeVisitorLogs(prev, data.visitors as VisitorLogEntry[]);
            latestStateRef.current.visitorLogs = merged;
            return merged;
          });
        }
      }
    } catch {
      // Ignore transient error
    }
  }, []);

  const pendingMemberAccounts = useMemo(
    () =>
      memberAccounts
        .filter((a) => a.status === 'pending')
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)),
    [memberAccounts]
  );

  const pendingAccountsCount = pendingMemberAccounts.length;

  const adminMiniLoginRequest = useMemo(() => {
    if (userRole !== 'admin' && userRole !== 'admin2') return null;
    const dismissedSet = new Set(dismissedAdminReqIds);
    return pendingMemberAccounts.find((a) => !dismissedSet.has(a.id)) || null;
  }, [userRole, pendingMemberAccounts, dismissedAdminReqIds]);

  useEffect(() => {
    const pendingSet = new Set(pendingMemberAccounts.map((a) => a.id));
    setDismissedAdminReqIds((prev) => {
      const next = prev.filter((id) => pendingSet.has(id));
      return next.length === prev.length ? prev : next;
    });

    const isAppAdminRole = userRole === 'admin' || userRole === 'admin2';
    if (!isAppAdminRole) {
      seenPendingAlertIdsRef.current.clear();
      return;
    }

    const unseen = pendingMemberAccounts.filter((a) => !seenPendingAlertIdsRef.current.has(a.id));
    if (unseen.length > 0) {
      for (const a of pendingMemberAccounts) {
        seenPendingAlertIdsRef.current.add(a.id);
      }
      showToast(
        `🔔 ${pendingAccountsCount} offene Login-Anfrage${
          pendingAccountsCount > 1 ? 'n' : ''
        } zur Freigabe!`
      );
    }
  }, [pendingMemberAccounts, pendingAccountsCount, userRole]);

  // Detect when Admin approves this device's requested account -> show mini "Login Bestätigung" popup
  useEffect(() => {
    if (userRole !== 'guest' || memberAccounts.length === 0) return;
    const myPending = safeJsonParse<StoredPendingLoginRequest[]>(
      'tghilgen04_my_pending_requests_v1',
      []
    );
    if (myPending.length === 0) return;
    const seenIds = new Set(
      safeJsonParse<string[]>('tghilgen04_confirmed_login_popup_seen_v1', [])
    );

    const remaining: StoredPendingLoginRequest[] = [];
    let matchedApproved: MemberAccount | null = null;

    for (const req of myPending) {
      const reqUserLower = (req.username || '').trim().toLowerCase();
      const found = memberAccounts.find(
        (a) => a.id === req.id || a.username.trim().toLowerCase() === reqUserLower
      );
      if (found && found.status === 'approved') {
        if (!seenIds.has(found.id) && !matchedApproved) {
          matchedApproved = found;
          seenIds.add(found.id);
        }
      } else if (!found || found.status === 'pending') {
        remaining.push(req);
      }
    }

    if (matchedApproved) {
      safeSetItem('tghilgen04_my_pending_requests_v1', JSON.stringify(remaining));
      safeSetItem(
        'tghilgen04_confirmed_login_popup_seen_v1',
        JSON.stringify(Array.from(seenIds).slice(-50))
      );
      setLoginConfirmedPopup(matchedApproved);
    }
  }, [memberAccounts, userRole]);

  const fetchTeamStateFromExpressRelay = useCallback(async (initial = false) => {
    if (isApiRelayMarkedUnavailable()) return;
    try {
      const since = initial ? 0 : serverTeamStateVersionRef.current;
      const isGuestFlag = latestStateRef.current.userRole === 'guest' ? '1' : '0';
      const res = await apiFetch(`/api/team-state?sinceVersion=${since}&guest=${isGuestFlag}`);
      if (!res.ok || !isJsonApiResponse(res)) return;
      const data = await res.json();
      if (!data?.ok || data.unchanged || !data.sections) return;
      if (typeof data.version === 'number') {
        serverTeamStateVersionRef.current = Math.max(
          serverTeamStateVersionRef.current,
          data.version
        );
      }
      const pubId = String(data.publishId || '');
      if (pubId && localPublishIdsRef.current.has(pubId)) return;

      if (
        initial &&
        !initialSyncSettledRef.current &&
        latestStateRef.current.userRole !== 'guest' &&
        localStorage.getItem('tghilgen04_pending_local_sync_v1') === '1'
      ) {
        const localUpdatedAt = Number(localStorage.getItem('tghilgen04_local_updated_at_v4') || '0');
        if (localUpdatedAt > 0 && Number(data.updatedAtMs || 0) <= localUpdatedAt) {
          return;
        }
      }

      const sec = data.sections as Record<string, unknown>;
      const secTs = (data.sectionUpdatedAtMs || {}) as Record<string, number>;
      const relayEventsTs = Number(secTs.events || 0);
      const relayPlayersTs = Number(secTs.players || 0);
      const nowRelayMs = Date.now();
      const canApplyRelaySection = (relayKey: string, cloudSecKey: string) =>
        nowRelayMs - (lastLocalSectionSaveAtRef.current[relayKey] || 0) > 8000 &&
        !isSectionLocallyDirty(cloudSecKey, Number(secTs[relayKey] || 0));

      const eventsBlockedByCloud =
        latestCloudEventsUpdatedAtMsRef.current > 0 &&
        relayEventsTs <= latestCloudEventsUpdatedAtMsRef.current;

      if (
        Array.isArray(sec.events) &&
        !isSectionLocallyDirty('events', relayEventsTs) &&
        !eventsBlockedByCloud &&
        (!cloudEventsAppliedRef.current || relayEventsTs > latestCloudEventsUpdatedAtMsRef.current)
      ) {
        const incomingEvents = normalizeTeamEventsList(sec.events, latestStateRef.current.events);
        const mergedEvents =
          latestFussballDeMatchesRef.current.length > 0
            ? mergeFussballDeMatches(incomingEvents, latestFussballDeMatchesRef.current)
            : incomingEvents;
        const cal = calibrateDominikoAttendanceSnapshot(mergedEvents, latestStateRef.current.players);
        latestStateRef.current.events = cal.events;
        setEvents(cal.events);
        if (cal.changed) {
          latestStateRef.current.players = cal.players;
          setPlayers(cal.players);
          persistPlayersToLocalStorage(cal.players);
        }
      }

      const playersBlockedByCloud =
        latestCloudPlayersUpdatedAtMsRef.current > 0 &&
        relayPlayersTs <= latestCloudPlayersUpdatedAtMsRef.current;

      if (
        Array.isArray(sec.players) &&
        !isSectionLocallyDirty('players_public', relayPlayersTs) &&
        !playersBlockedByCloud &&
        (!cloudPlayersAppliedRef.current || relayPlayersTs > latestCloudPlayersUpdatedAtMsRef.current)
      ) {
        const prevMap = new Map(latestStateRef.current.players.map((p) => [p.id, p]));
        const nextPlayers = sortPlayersByJersey(
          (sec.players as Player[]).map((ip) => {
            const ex = prevMap.get(ip.id);
            return {
              ...ip,
              phone: ip.phone || ex?.phone,
              parentContact: ip.parentContact || ex?.parentContact,
              photoUrl: ip.photoUrl || ex?.photoUrl || getPlayerAvatarUrl(ip.firstName, Number(ip.number) || 1, ip.position),
            };
          })
        );
        const cal = calibrateDominikoAttendanceSnapshot(latestStateRef.current.events, nextPlayers);
        const finalPlayers = cal.changed ? cal.players : nextPlayers;
        if (!arePlayersEqual(latestStateRef.current.players, finalPlayers)) {
          latestStateRef.current.players = finalPlayers;
          setPlayers(finalPlayers);
          persistPlayersToLocalStorage(finalPlayers);
        }
        if (cal.changed && cal.events !== latestStateRef.current.events) {
          latestStateRef.current.events = cal.events;
          setEvents(cal.events);
        }
      }
      if (
        Array.isArray(sec.nominations) &&
        nowRelayMs - Math.max(lastLocalNominationSaveAtRef.current, lastLocalSectionSaveAtRef.current.nominations || 0) > 8000 &&
        !isSectionLocallyDirty('nominations', Number(secTs.nominations || 0))
      ) {
        latestStateRef.current.nominations = sec.nominations as MatchNomination[];
        setNominations(sec.nominations as MatchNomination[]);
      }
      if (Array.isArray(sec.trikotwaesche) && canApplyRelaySection('trikotwaesche', 'trikotwaesche')) {
        latestStateRef.current.trikotwaesche = sec.trikotwaesche as TrikotwaescheItem[];
        setTrikotwaesche(sec.trikotwaesche as TrikotwaescheItem[]);
      }
      if (Array.isArray(sec.leibchenItems) && canApplyRelaySection('leibchenItems', 'leibchen')) {
        latestStateRef.current.leibchenItems = sec.leibchenItems as LeibchenwaescheItem[];
        setLeibchenItems(sec.leibchenItems as LeibchenwaescheItem[]);
      }
      if (Array.isArray(sec.announcements) && canApplyRelaySection('announcements', 'announcements')) {
        const currentEvents = Array.isArray(sec.events)
          ? (sec.events as TeamEvent[])
          : latestStateRef.current.events || [];
        const visibleAnns = (sec.announcements as Announcement[]).filter(
          (a) =>
            a &&
            a.id &&
            !deletedAnnouncementIdsRef.current.has(a.id) &&
            !isEventReminderAnnouncementExpired(a, currentEvents, nowRelayMs)
        );
        const publicAnns = visibleAnns.filter((a) => !isAutoKasseReminderId(a.id));
        latestStateRef.current.announcements = publicAnns;
        setAnnouncements(publicAnns);
        for (const ann of visibleAnns) {
          const effectiveMs = ann.updatedAtMs || ann.createdAtMs || 0;
          const ageMs = effectiveMs ? nowRelayMs - effectiveMs : Infinity;
          const maxPopupAgeMs = isAutoReminderId(ann.id)
            ? 5 * 60 * 60 * 1000
            : isAutoKasseReminderId(ann.id)
            ? 24 * 60 * 60 * 1000
            : 10 * 60 * 1000;
          const seenKey = getPushSeenKey(ann);
          const alreadySeen =
            seenPushIdsRef.current.has(seenKey) ||
            (!ann.updatedAtMs && seenPushIdsRef.current.has(ann.id));
          if (
            ann.isPushNotification &&
            ageMs < maxPopupAgeMs &&
            !alreadySeen &&
            doesPushMatchCurrentUser(
              ann,
              latestStateRef.current.userRole,
              latestStateRef.current.currentUsername
            )
          ) {
            triggerIncomingPushAlert(ann);
          }
        }
      }
      if (Array.isArray(sec.officials) && isGuestFlag !== '1' && canApplyRelaySection('officials', 'officials')) {
        const safeMergedOfficials = mergeOfficialsPreservingPayments(
          latestStateRef.current.officials,
          sec.officials as TeamOfficial[]
        );
        latestStateRef.current.officials = safeMergedOfficials;
        setOfficials(safeMergedOfficials);
        safeSetItem('tghilgen04_officials_v4', JSON.stringify(safeMergedOfficials));
      }
      if (Array.isArray(sec.polls) && canApplyRelaySection('polls', 'polls')) {
        latestStateRef.current.polls = sec.polls as TeamPoll[];
        setPolls(sec.polls as TeamPoll[]);
      }
      if (Array.isArray(sec.standings) && sec.standings.length > 0) {
        latestStateRef.current.standings = sec.standings as LeagueStanding[];
        setStandings(sec.standings as LeagueStanding[]);
      }
      if (typeof sec.standingsSyncedAt === 'string') {
        latestStateRef.current.standingsSyncedAt = sec.standingsSyncedAt;
        setStandingsSyncedAt(sec.standingsSyncedAt);
      }
      if (Array.isArray(sec.chatMessages)) {
        const mergedChat = mergeIncomingChatMessages(
          sec.chatMessages as ChatMessage[],
          latestStateRef.current.chatMessages
        );
        latestStateRef.current.chatMessages = mergedChat;
        setChatMessages(mergedChat);
      }
      if (Array.isArray(sec.verkaufItems) && canApplyRelaySection('verkaufItems', 'verkauf')) {
        const cleanVerkauf = sanitizeVerkaufItemsList(sec.verkaufItems as VerkaufMaterialItem[]);
        latestStateRef.current.verkaufItems = cleanVerkauf;
        setVerkaufItems(cleanVerkauf);
      }
      if (Array.isArray(sec.verkaufMessages) && canApplyRelaySection('verkaufMessages', 'verkauf')) {
        latestStateRef.current.verkaufMessages = sec.verkaufMessages as ChatMessage[];
        setVerkaufMessages(sec.verkaufMessages as ChatMessage[]);
      }
      if (sec.verkaufMeta && typeof sec.verkaufMeta === 'object' && canApplyRelaySection('verkaufMeta', 'verkauf')) {
        latestStateRef.current.verkaufMeta = sec.verkaufMeta as VerkaufListMeta;
        setVerkaufMeta(sec.verkaufMeta as VerkaufListMeta);
      }
      if (Array.isArray(sec.carpoolRides) && canApplyRelaySection('carpoolRides', 'carpools')) {
        latestStateRef.current.carpoolRides = sec.carpoolRides as CarpoolRide[];
        setCarpoolRides(sec.carpoolRides as CarpoolRide[]);
      }
      if (Array.isArray(sec.carpoolRequests) && canApplyRelaySection('carpoolRequests', 'carpools')) {
        latestStateRef.current.carpoolRequests = sec.carpoolRequests as CarpoolRequest[];
        setCarpoolRequests(sec.carpoolRequests as CarpoolRequest[]);
      }
      const kasseRelayGuardOk =
        canApplyRelaySection('contributions', 'kasse') &&
        canApplyRelaySection('transactions', 'kasse');
      const kasseChangedRemotely =
        kasseRelayGuardOk &&
        (Array.isArray(sec.contributions) || Array.isArray(sec.transactions)) &&
        initialSyncSettledRef.current &&
        !initial;
      const prevKasseSig = lastKnownKasseSigRef.current;

      if (kasseRelayGuardOk) {
        if (Array.isArray(sec.contributions)) {
          cloudKasseAppliedRef.current = true;
          latestStateRef.current.contributions = sec.contributions as PlayerContributionRecord[];
          setContributions(sec.contributions as PlayerContributionRecord[]);
        }
        if (Array.isArray(sec.transactions)) {
          latestStateRef.current.transactions = sec.transactions as KassenTransaction[];
          setTransactions(sec.transactions as KassenTransaction[]);
        }
      }

      if (
        kasseChangedRemotely &&
        (latestStateRef.current.userRole === 'admin' ||
          latestStateRef.current.userRole === 'admin2')
      ) {
        const nextKasseSig = computeKasseDataSig(
          latestStateRef.current.contributions,
          latestStateRef.current.transactions
        );
        if (
          prevKasseSig &&
          nextKasseSig !== prevKasseSig &&
          Date.now() - lastExplicitKasseAlertAtRef.current > 4000
        ) {
          mergeIncomingKasseAlerts([
            {
              id: `ka_sync_${pubId || Date.now()}`,
              actionType: 'sync_update',
              title: 'Kasse geändert',
              details: `Kassenstand oder Beiträge wurden aktualisiert.`,
              actorName: String(data.updatedByName || 'Kassenwart'),
              actorRole: 'system',
              status: 'pending',
              createdAtMs: Date.now(),
            },
          ]);
        }
        lastKnownKasseSigRef.current = nextKasseSig;
      }
      if (sec.taktikConfig && typeof sec.taktikConfig === 'object' && canApplyRelaySection('taktikConfig', 'taktik')) {
        latestStateRef.current.taktikConfig = sec.taktikConfig as TaktikBoardConfig;
        setTaktikConfig(sec.taktikConfig as TaktikBoardConfig);
      }
      if (Array.isArray(sec.galleryItems)) {
        latestStateRef.current.galleryItems = sec.galleryItems as GalleryImage[];
        setGalleryItems(sec.galleryItems as GalleryImage[]);
      }
      if (sec.clubProfile && typeof sec.clubProfile === 'object' && canApplyRelaySection('clubProfile', 'club_profile')) {
        const incomingProf = sanitizeClubProfileDesign(sec.clubProfile as ClubProfile);
        latestStateRef.current.clubProfile = incomingProf;
        setClubProfile(incomingProf);
      }
      if (Array.isArray(sec.activityLog)) {
        latestStateRef.current.activityLog = sec.activityLog as ActivityLogEntry[];
        setActivityLog(sec.activityLog as ActivityLogEntry[]);
      }

      safeSetItem('tghilgen04_cloud_synced_at_v4', String(Date.now()));
      if (pubId) {
        toastedPublishIdsRef.current.add(pubId);
      }
    } catch {
      // Ignore transient relay error
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenPushNotification = useCallback(
    (ann: Announcement) => {
      dismissActivePushNotification();
      const isPollTarget =
        ann.targetInfoSection === 'umfrage' ||
        Boolean(ann.targetPollId) ||
        ann.id.startsWith('poll-push-');
      if (isPollTarget) {
        setActiveTab('uebersicht');
        setRequestedInfoSection({
          section: 'umfrage',
          pollId: ann.targetPollId,
          nonce: Date.now(),
        });
        void fetchTeamStateFromExpressRelay(false);
        return;
      }
      if (ann.targetTab) {
        handleSelectTab(ann.targetTab);
      }
    },
    [fetchTeamStateFromExpressRelay, handleSelectTab]
  );
  handleOpenPushNotificationRef.current = handleOpenPushNotification;

  useEffect(() => {
    void trackDeviceVisit(true, { visitedPage: TAB_PAGE_LABELS.uebersicht });
    void fetchMemberAccountsFromServer();
    void fetchTeamStateFromExpressRelay(true);
    if (latestStateRef.current.memberAccounts.length > 0) {
      void syncMemberAccountsToServer(latestStateRef.current.memberAccounts, 'merge');
    }
    const interval = setInterval(() => {
      void handleRefreshVisitors();
      void fetchMemberAccountsFromServer();
      void fetchTeamStateFromExpressRelay(false);
    }, 2500);
    const handleFocusSync = () => {
      if (document.visibilityState === 'visible') {
        const curDate = getLocalIsoDate();
        if (
          lastTrackedVisitorDateRef.current !== curDate &&
          latestStateRef.current.userRole !== 'admin' &&
          latestStateRef.current.userRole !== 'admin2'
        ) {
          void trackDeviceVisit(true, {
            visitedPage: TAB_PAGE_LABELS[activeTabRef.current] || 'Übersicht',
          });
        }
        void fetchMemberAccountsFromServer();
        void fetchTeamStateFromExpressRelay(false);
      }
    };
    window.addEventListener('focus', handleFocusSync);
    document.addEventListener('visibilitychange', handleFocusSync);

    let accountsChannel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        accountsChannel = new BroadcastChannel('tghilgen04_accounts_sync');
        accountsChannel.onmessage = () => {
          void fetchMemberAccountsFromServer();
        };
      }
    } catch {
      accountsChannel = null;
    }

    const handleStorageAccountsSync = (e: StorageEvent) => {
      if (e.key === 'tghilgen04_member_accounts_v1' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as MemberAccount[];
          if (Array.isArray(parsed)) {
            setMemberAccounts((prev) => {
              const cleanedPrev = prev.filter((a) => !deletedMemberAccountIdsRef.current.has(a.id));
              const merged = mergeMemberAccountsList(cleanedPrev, parsed);
              latestStateRef.current.memberAccounts = merged;
              return merged;
            });
          }
        } catch {
          // Ignore malformed storage payload
        }
        void fetchMemberAccountsFromServer();
      } else if (e.key === 'tghilgen04_admin_member_creds_v1' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as Record<string, MemberCredentialSecret>;
          if (parsed && typeof parsed === 'object') {
            setMemberCredentials((prev) => {
              const merged = mergeMemberCredentialsMap(prev, parsed);
              memberCredentialsRef.current = merged;
              latestStateRef.current.memberCredentials = merged;
              return merged;
            });
          }
        } catch {
          // Ignore malformed storage payload
        }
      }
    };
    window.addEventListener('storage', handleStorageAccountsSync);

    let liveEventSource: EventSource | null = null;
    let liveEventSourceCancelled = false;
    try {
      if (typeof EventSource !== 'undefined') {
        void probeApiBackend().then((available) => {
          if (!available || liveEventSourceCancelled) return;
          try {
            liveEventSource = new EventSource(apiUrl('/api/live-events'));
            liveEventSource.addEventListener('team_state', () => {
              void fetchTeamStateFromExpressRelay(false);
            });
            liveEventSource.addEventListener('accounts', () => {
              void fetchMemberAccountsFromServer(true);
            });
            liveEventSource.addEventListener('notifications', () => {
              void apiFetch('/api/notifications')
                .then((r) => (r.ok && isJsonApiResponse(r) ? r.json() : null))
            .then((payload) => {
              if (Array.isArray(payload?.deletedNotificationIds)) {
                let deletedAdded = false;
                for (const delId of payload.deletedNotificationIds as string[]) {
                  if (delId && !deletedAnnouncementIdsRef.current.has(delId)) {
                    deletedAnnouncementIdsRef.current.add(delId);
                    deletedAdded = true;
                  }
                }
                if (deletedAdded) {
                  safeSetItem(
                    'tghilgen04_deleted_announcement_ids_v1',
                    JSON.stringify(Array.from(deletedAnnouncementIdsRef.current).slice(-200))
                  );
                  setAnnouncements((prev) => {
                    const filtered = prev.filter((a) => !deletedAnnouncementIdsRef.current.has(a.id));
                    if (filtered.length !== prev.length) {
                      latestStateRef.current.announcements = filtered;
                      safeSetItem('tghilgen04_announcements_v4', JSON.stringify(filtered));
                    }
                    return filtered;
                  });
                }
              }
              const nowMs = Date.now();
              const currentEvents = latestStateRef.current.events || [];
              const incoming = Array.isArray(payload?.notifications)
                ? (payload.notifications as Announcement[]).filter(
                    (n) =>
                      n &&
                      n.id &&
                      !deletedAnnouncementIdsRef.current.has(n.id) &&
                      !isEventReminderAnnouncementExpired(n, currentEvents, nowMs)
                  )
                : [];
              if (incoming.length > 0) {
                const publicIncoming = incoming.filter((n) => !isAutoKasseReminderId(n.id));
                if (publicIncoming.length > 0) {
                  setAnnouncements((prev) => {
                    const existingIds = new Set(prev.map((a) => a.id));
                    const fresh = publicIncoming.filter((n) => !existingIds.has(n.id));
                    if (fresh.length === 0) return prev;
                    const merged = [...fresh, ...prev];
                    latestStateRef.current.announcements = merged;
                    safeSetItem('tghilgen04_announcements_v4', JSON.stringify(merged));
                    return merged;
                  });
                }
                const nowMs = Date.now();
                for (const notif of incoming) {
                  const effectiveMs = notif.updatedAtMs || notif.createdAtMs || 0;
                  const ageMs = effectiveMs ? nowMs - effectiveMs : 0;
                  const maxPopupAgeMs = isAutoReminderId(notif.id)
                    ? 5 * 60 * 60 * 1000
                    : isAutoKasseReminderId(notif.id)
                    ? 24 * 60 * 60 * 1000
                    : 10 * 60 * 1000;
                  const seenKey = getPushSeenKey(notif);
                  const alreadySeen =
                    seenPushIdsRef.current.has(seenKey) ||
                    (!notif.updatedAtMs && seenPushIdsRef.current.has(notif.id));
                  if (
                    notif.isPushNotification &&
                    ageMs < maxPopupAgeMs &&
                    !alreadySeen &&
                    doesPushMatchCurrentUser(
                      notif,
                      latestStateRef.current.userRole,
                      latestStateRef.current.currentUsername
                    )
                  ) {
                    triggerIncomingPushAlert(notif);
                  }
                }
              }
            })
            .catch(() => {});
          void fetchTeamStateFromExpressRelay(false);
        });
        liveEventSource.addEventListener('kasse_alert', () => {
          void fetchAdminKasseAlertsFromServer();
        });
        liveEventSource.addEventListener('rsvp_alert', () => {
          void fetchAdminRsvpAlertsFromServer();
        });
        liveEventSource.addEventListener('revisions', () => {
          void fetchRevisionsRef.current?.(false);
        });
          } catch {
            liveEventSource = null;
          }
        });
      }
    } catch {
      liveEventSource = null;
    }

    return () => {
      liveEventSourceCancelled = true;
      clearInterval(interval);
      window.removeEventListener('focus', handleFocusSync);
      document.removeEventListener('visibilitychange', handleFocusSync);
      window.removeEventListener('storage', handleStorageAccountsSync);
      if (accountsChannel) {
        try {
          accountsChannel.close();
        } catch {}
      }
      if (liveEventSource) {
        try {
          liveEventSource.close();
        } catch {}
      }
    };
  }, [
    trackDeviceVisit,
    handleRefreshVisitors,
    fetchMemberAccountsFromServer,
    fetchTeamStateFromExpressRelay,
    syncMemberAccountsToServer,
    mergeMemberAccountsList,
    mergeMemberCredentialsMap,
    fetchAdminKasseAlertsFromServer,
    fetchAdminRsvpAlertsFromServer,
  ]);


  useEffect(() => {
    if (isLoginModalOpen || userRole === 'admin' || userRole === 'admin2') {
      void fetchMemberAccountsFromServer(true);
    }
  }, [isLoginModalOpen, userRole, fetchMemberAccountsFromServer]);

  useEffect(() => {
    if (userRole !== 'admin' && userRole !== 'admin2') {
      setRemotePendingLoginSignalAtMs(null);
      setRemotePendingSyncSignalAtMs(null);
      return;
    }

    const unsubSignal = subscribeToLoginSignal((sig) => {
      if (!sig || !sig.pingAtMs) return;
      if (sig.pingAtMs > lastSeenLoginSignalAtRef.current) {
        lastSeenLoginSignalAtRef.current = sig.pingAtMs;
        if (isFirebaseAdmin) {
          void fetchPendingMemberRequestsFromServer().then((reqs) => {
            if (reqs.length > 0) processIncomingMemberRequests(reqs);
          });
        } else {
          setRemotePendingLoginSignalAtMs(sig.pingAtMs);
          setDismissedCloudConnectBanner(false);
          playAdminAlertChimeAndNotification(
            '🚨 Neue Login-Anfrage vom Handy',
            'Bitte Google-Admin verbinden, um die Anfrage anzuzeigen & freizugeben.'
          );
          showToast('🚨 Neue Login-Anfrage vom Handy! Bitte Google-Admin verbinden.');
        }
      }
    }, 'pending_ping');

    const unsubSyncSignal = subscribeToLoginSignal((sig) => {
      if (!sig || !sig.pingAtMs) return;
      if (sig.pingAtMs > lastSeenSyncSignalAtRef.current) {
        lastSeenSyncSignalAtRef.current = sig.pingAtMs;
        if (isFirebaseAdmin) {
          void fetchPendingTeamSyncInboxFromServer().then((items) => {
            if (items.length > 0) processIncomingTeamSyncInbox(items);
          });
        } else {
          setRemotePendingSyncSignalAtMs(sig.pingAtMs);
          setDismissedCloudConnectBanner(false);
          showToast('🔄 Neue Team-/Kassen-Änderung vom anderem Gerät! Bitte Google-Admin verbinden.');
        }
      }
    }, 'sync_ping');

    if (!isFirebaseAdmin) {
      void fetchLoginSignalFromCloud('pending_ping').then((sig) => {
        if (sig && sig.pingAtMs > lastSeenLoginSignalAtRef.current) {
          lastSeenLoginSignalAtRef.current = sig.pingAtMs;
          setRemotePendingLoginSignalAtMs(sig.pingAtMs);
          setDismissedCloudConnectBanner(false);
        }
      });
      return () => {
        unsubSignal();
        unsubSyncSignal();
      };
    }

    setRemotePendingLoginSignalAtMs(null);
    setRemotePendingSyncSignalAtMs(null);
    void fetchPendingMemberRequestsFromServer().then((reqs) => {
      if (reqs.length > 0) processIncomingMemberRequests(reqs);
    });
    void fetchPendingChatInboxFromServer().then((msgs) => {
      if (msgs.length > 0) processIncomingChatInbox(msgs);
    });
    void fetchPendingKasseAlertsFromServer().then((alerts) => {
      if (alerts.length > 0) mergeIncomingKasseAlerts(alerts);
    });
    void fetchPendingRsvpAlertsFromServer().then((alerts) => {
      if (alerts.length > 0) mergeIncomingRsvpAlerts(alerts);
    });
    void fetchPendingPresencePingsFromServer().then((pings) => {
      if (pings.length > 0) processIncomingPresencePings(pings);
    });
    void fetchPendingVisitorPingsFromServer().then((pings) => {
      if (pings.length > 0) processIncomingVisitorPings(pings);
    });
    void fetchPendingTeamSyncInboxFromServer().then((items) => {
      if (items.length > 0) processIncomingTeamSyncInbox(items);
    });
    const unsubReqs = subscribeToPendingMemberRequests((requests) => {
      processIncomingMemberRequests(requests);
    });
    const unsubChatInbox = subscribeToPendingChatInbox((inboxMsgs) => {
      processIncomingChatInbox(inboxMsgs);
    });
    const unsubKasseAlerts = subscribeToPendingKasseAlerts((alerts) => {
      mergeIncomingKasseAlerts(alerts);
    });
    const unsubRsvpAlerts = subscribeToPendingRsvpAlerts((alerts) => {
      mergeIncomingRsvpAlerts(alerts);
    });
    const unsubPresencePings = subscribeToPendingPresencePings((pings) => {
      processIncomingPresencePings(pings);
    });
    const unsubVisitorPings = subscribeToPendingVisitorPings((pings) => {
      processIncomingVisitorPings(pings);
    });
    const unsubTeamSyncInbox = subscribeToPendingTeamSyncInbox((items) => {
      processIncomingTeamSyncInbox(items);
    });
    const adminPollTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void fetchPendingMemberRequestsFromServer().then((reqs) => {
        if (reqs.length > 0) processIncomingMemberRequests(reqs);
      });
      void fetchPendingChatInboxFromServer().then((msgs) => {
        if (msgs.length > 0) processIncomingChatInbox(msgs);
      });
      void fetchPendingTeamSyncInboxFromServer().then((items) => {
        if (items.length > 0) processIncomingTeamSyncInbox(items);
      });
    }, 4000);
    return () => {
      unsubSignal();
      unsubSyncSignal();
      unsubReqs();
      unsubChatInbox();
      unsubKasseAlerts();
      unsubRsvpAlerts();
      unsubPresencePings();
      unsubVisitorPings();
      unsubTeamSyncInbox();
      window.clearInterval(adminPollTimer);
    };
  }, [
    isFirebaseAdmin,
    userRole,
    playAdminAlertChimeAndNotification,
    processIncomingMemberRequests,
    processIncomingChatInbox,
    mergeIncomingKasseAlerts,
    mergeIncomingRsvpAlerts,
    processIncomingPresencePings,
    processIncomingVisitorPings,
    processIncomingTeamSyncInbox,
  ]);

  // Track Firebase Google Auth session for publishing & admin private contacts
  useEffect(() => {
    const timer = setTimeout(() => {
      initialSyncSettledRef.current = true;
    }, 2000);
    void consumeGoogleRedirectResult().then(async (redirectUser) => {
      if (!redirectUser) return;
      const effectiveEmail = getUserEffectiveEmail(redirectUser) || redirectUser.email || null;
      setGoogleAuthEmail(effectiveEmail);
      const adminFlag = await checkIsFirebaseAdmin(redirectUser);
      setIsFirebaseAdmin(adminFlag);
      if (adminFlag) {
        setCloudPublishWarning(null);
        setRemotePendingLoginSignalAtMs(null);
        showToast('✓ Google-Admin verbunden!');
      }
    });
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const effectiveEmail = getUserEffectiveEmail(user) || user.email || null;
        setGoogleAuthEmail(effectiveEmail);
        if (user.emailVerified) {
          publishPresenceHeartbeat(
            presenceSessionIdRef.current,
            latestStateRef.current.currentUsername,
            latestStateRef.current.userRole,
            serverPresenceRef.current
          ).catch(() => {});
        }
        try {
          const adminFlag = await checkIsFirebaseAdmin(user);
          setIsFirebaseAdmin(adminFlag);
          if (adminFlag) {
            setCloudPublishWarning(null);
            setRemotePendingLoginSignalAtMs(null);
            try {
              if (localStorage.getItem('tghilgen04_pending_local_sync_v1') === '1') {
                void syncSnapshotToCloudSilently(latestStateRef.current, { forceAll: true });
              }
            } catch {}
          }
        } catch {
          setIsFirebaseAdmin(false);
        }
      } else {
        setGoogleAuthEmail(null);
        setIsFirebaseAdmin(false);
      }
    });
    return () => {
      clearTimeout(timer);
      unsubAuth();
    };
  }, [syncSnapshotToCloudSilently]);

  const buildCloudCallbacks = useCallback(
    (
      skipOwnPublish: boolean,
      guardUnsyncedLocal = false,
      forceAccept = false
    ): CloudSectionCallbacks => {
      const shouldSkip = (publishId: string) =>
        skipOwnPublish && Boolean(publishId) && localPublishIdsRef.current.has(publishId);

      const notifyRemoteUpdate = (publishId: string, _updatedByName: string) => {
        if (!publishId || shouldSkip(publishId)) return;
        safeSetItem('tghilgen04_cloud_synced_at_v4', String(Date.now()));
        toastedPublishIdsRef.current.add(publishId);
      };

      return {
        onSyncMeta: (meta) => {
          setLastCloudSyncMeta((prev) =>
            !prev || meta.updatedAtMs >= prev.updatedAtMs ? meta : prev
          );
        },
        onPlayersPublic: (incomingPlayers, deletedIds, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (
            !forceAccept &&
            (isSectionLocallyDirty('players_public', updatedAtMs, forceAccept) ||
              Date.now() - Math.max(lastLocalEventsSaveAtRef.current, lastLocalSectionSaveAtRef.current.players_public || 0) < 8000)
          ) {
            return;
          }
          const viewerRole = latestStateRef.current.userRole;
          const isViewerOnly = viewerRole === 'guest' || viewerRole === 'mitglied';
          const isNewPublish =
            Boolean(publishId) && publishId !== lastAppliedCloudPlayersPubIdRef.current;
          if (
            !forceAccept &&
            updatedAtMs &&
            updatedAtMs > 0 &&
            latestCloudPlayersUpdatedAtMsRef.current > updatedAtMs &&
            !(isViewerOnly && isNewPublish)
          ) {
            return;
          }
          cloudPlayersAppliedRef.current = true;
          if (publishId) {
            lastAppliedCloudPlayersPubIdRef.current = publishId;
          }
          if (updatedAtMs && updatedAtMs > 0) {
            latestCloudPlayersUpdatedAtMsRef.current =
              forceAccept || (isViewerOnly && isNewPublish)
                ? updatedAtMs
                : Math.max(latestCloudPlayersUpdatedAtMsRef.current, updatedAtMs);
            safeSetItem(
              'tghilgen04_cloud_players_ts_v1',
              String(latestCloudPlayersUpdatedAtMsRef.current)
            );
          }
          try {
            safeSetItem('tghilgen04_deleted_player_ids', JSON.stringify(deletedIds));
          } catch {}
          setPlayers((prev) => {
            const prevMap = new Map(prev.map((p) => [p.id, p]));
            const nextList = sortPlayersByJersey(
              incomingPlayers.map((ip) => {
                const existing = prevMap.get(ip.id);
                const cloudPhoto = cloudPhotosMapRef.current[ip.id];
                const cloudContact = cloudContactsMapRef.current[ip.id];
                return {
                  ...ip,
                  photoUrl:
                    cloudPhoto ||
                    existing?.photoUrl ||
                    getPlayerAvatarUrl(ip.firstName, Number(ip.number) || 1, ip.position),
                  phone: cloudContact?.phone || existing?.phone,
                  parentContact: cloudContact?.parentContact || existing?.parentContact,
                };
              })
            );
            const cal = calibrateDominikoAttendanceSnapshot(
              latestStateRef.current.events,
              nextList
            );
            const finalPlayers = cal.changed ? cal.players : nextList;
            if (arePlayersEqual(prev, finalPlayers)) {
              return prev;
            }
            latestStateRef.current.players = finalPlayers;
            persistPlayersToLocalStorage(finalPlayers);
            if (cal.changed && cal.events !== latestStateRef.current.events) {
              latestStateRef.current.events = cal.events;
              setEvents(cal.events);
              safeSetItem('tghilgen04_events_v4', JSON.stringify(cal.events));
            }
            return finalPlayers;
          });
          notifyRemoteUpdate(publishId, updatedByName);
        },
        onPlayerPhotos: (photosById, publishId) => {
          cloudPhotosMapRef.current = { ...cloudPhotosMapRef.current, ...photosById };
          if (shouldSkip(publishId)) return;
          setPlayers((prev) =>
            prev.map((p) =>
              photosById[p.id] ? { ...p, photoUrl: photosById[p.id] } : p
            )
          );
        },
        onPrivateContacts: (contacts, publishId) => {
          const nextMap: Record<string, { phone?: string; parentContact?: string }> = {};
          for (const c of contacts) {
            nextMap[c.playerId] = { phone: c.phone, parentContact: c.parentContact };
          }
          cloudContactsMapRef.current = nextMap;
          if (shouldSkip(publishId)) return;
          setPlayers((prev) =>
            prev.map((p) => {
              const c = nextMap[p.id];
              if (!c) return p;
              return {
                ...p,
                phone: c.phone || p.phone,
                parentContact: c.parentContact || p.parentContact,
              };
            })
          );
        },
        onEvents: (incomingEvents, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (isSectionLocallyDirty('events', updatedAtMs, forceAccept)) return;
          if (!forceAccept && guardUnsyncedLocal && latestStateRef.current.userRole !== 'guest') {
            try {
              const localEventsTs = Number(
                localStorage.getItem('tghilgen04_local_events_updated_at_v1') || '0'
              );
              if (localEventsTs > 0 && Number(updatedAtMs || 0) <= localEventsTs && localStorage.getItem('tghilgen04_pending_local_sync_v1') === '1') {
                return;
              }
            } catch {}
          }
          const viewerRole = latestStateRef.current.userRole;
          const isViewerOnly = viewerRole === 'guest' || viewerRole === 'mitglied';
          const isNewPublish =
            Boolean(publishId) && publishId !== lastAppliedCloudEventsPubIdRef.current;
          if (
            !forceAccept &&
            updatedAtMs &&
            updatedAtMs > 0 &&
            latestCloudEventsUpdatedAtMsRef.current > updatedAtMs &&
            !(isViewerOnly && isNewPublish)
          ) {
            return;
          }

          cloudEventsAppliedRef.current = true;
          if (publishId) {
            lastAppliedCloudEventsPubIdRef.current = publishId;
          }
          if (updatedAtMs && updatedAtMs > 0) {
            latestCloudEventsUpdatedAtMsRef.current =
              forceAccept || (isViewerOnly && isNewPublish)
                ? updatedAtMs
                : Math.max(latestCloudEventsUpdatedAtMsRef.current, updatedAtMs);
            safeSetItem(
              'tghilgen04_cloud_events_ts_v1',
              String(latestCloudEventsUpdatedAtMsRef.current)
            );
          }

          const normalizedIncoming = ensureUpcomingTrainingsCount(
            normalizeTeamEventsList(incomingEvents, latestStateRef.current.events),
            6
          );
          const merged =
            latestFussballDeMatchesRef.current.length > 0
              ? mergeFussballDeMatches(normalizedIncoming, latestFussballDeMatchesRef.current)
              : normalizedIncoming;
          const calibrated = calibrateDominikoAttendanceSnapshot(merged, latestStateRef.current.players);
          latestStateRef.current.events = calibrated.events;
          setEvents(calibrated.events);
          safeSetItem('tghilgen04_events_v4', JSON.stringify(calibrated.events));
          if (calibrated.changed) {
            latestStateRef.current.players = calibrated.players;
            setPlayers(calibrated.players);
            persistPlayersToLocalStorage(calibrated.players);
          }
          notifyRemoteUpdate(publishId, updatedByName);
        },
        onNominations: (incomingNominations, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (
            !forceAccept &&
            (isSectionLocallyDirty('nominations', updatedAtMs, forceAccept) ||
              Date.now() - Math.max(lastLocalNominationSaveAtRef.current, lastLocalSectionSaveAtRef.current.nominations || 0) < 8000)
          ) {
            return;
          }
          latestStateRef.current.nominations = incomingNominations;
          setNominations(incomingNominations);
          safeSetItem('tghilgen04_nominations_v4', JSON.stringify(incomingNominations));
          notifyRemoteUpdate(publishId, updatedByName);
        },
        onTrikotwaesche: (incomingItems, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (isSectionLocallyDirty('trikotwaesche', updatedAtMs, forceAccept)) return;
          latestStateRef.current.trikotwaesche = incomingItems;
          setTrikotwaesche(incomingItems);
          safeSetItem('tghilgen04_trikotwaesche_v4', JSON.stringify(incomingItems));
          notifyRemoteUpdate(publishId, updatedByName);
        },
        onLeibchen: (incomingItems, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (isSectionLocallyDirty('leibchen', updatedAtMs, forceAccept)) return;
          latestStateRef.current.leibchenItems = incomingItems;
          setLeibchenItems(incomingItems);
          safeSetItem('tghilgen04_leibchen_v4', JSON.stringify(incomingItems));
          notifyRemoteUpdate(publishId, updatedByName);
        },
        onAnnouncements: (incomingItems, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (isSectionLocallyDirty('announcements', updatedAtMs, forceAccept)) return;
          const nowMs = Date.now();
          const currentEvents = latestStateRef.current.events || [];
          const visibleItems = incomingItems.filter(
            (a) =>
              a &&
              a.id &&
              !deletedAnnouncementIdsRef.current.has(a.id) &&
              !isEventReminderAnnouncementExpired(a, currentEvents, nowMs)
          );
          const publicVisibleItems = visibleItems.filter((a) => !isAutoKasseReminderId(a.id));
          latestStateRef.current.announcements = publicVisibleItems;
          setAnnouncements(publicVisibleItems);
          safeSetItem('tghilgen04_announcements_v4', JSON.stringify(publicVisibleItems));
          for (const ann of visibleItems) {
            const effectiveMs = ann.updatedAtMs || ann.createdAtMs || 0;
            const ageMs = effectiveMs ? nowMs - effectiveMs : Infinity;
            const maxPopupAgeMs = isAutoReminderId(ann.id)
              ? 5 * 60 * 60 * 1000
              : isAutoKasseReminderId(ann.id)
              ? 24 * 60 * 60 * 1000
              : 10 * 60 * 1000;
            const seenKey = getPushSeenKey(ann);
            const alreadySeen =
              seenPushIdsRef.current.has(seenKey) ||
              (!ann.updatedAtMs && seenPushIdsRef.current.has(ann.id));
            if (
              ann.isPushNotification &&
              ageMs < maxPopupAgeMs &&
              !alreadySeen &&
              doesPushMatchCurrentUser(
                ann,
                latestStateRef.current.userRole,
                latestStateRef.current.currentUsername
              )
            ) {
              triggerIncomingPushAlert(ann);
            }
          }
          notifyRemoteUpdate(publishId, updatedByName);
        },
        onOfficials: (incomingItems, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (isSectionLocallyDirty('officials', updatedAtMs, forceAccept)) return;
          cloudOfficialsAppliedRef.current = true;
          const nextOfficials = mergeOfficialsPreservingPayments(
            latestStateRef.current.officials,
            incomingItems
          );
          latestStateRef.current.officials = nextOfficials;
          setOfficials(nextOfficials);
          safeSetItem('tghilgen04_officials_v4', JSON.stringify(nextOfficials));
          notifyRemoteUpdate(publishId, updatedByName);
        },
        onPolls: (incomingPolls, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (isSectionLocallyDirty('polls', updatedAtMs, forceAccept)) return;
          latestStateRef.current.polls = incomingPolls;
          setPolls(incomingPolls);
          safeSetItem('tghilgen04_polls_v4', JSON.stringify(incomingPolls));
          notifyRemoteUpdate(publishId, updatedByName);
        },
        onChat: (incomingMessages, publishId, updatedByName) => {
          if (shouldSkip(publishId)) return;
          const merged = mergeIncomingChatMessages(
            incomingMessages,
            latestStateRef.current.chatMessages
          );
          latestStateRef.current.chatMessages = merged;
          setChatMessages(merged);
          notifyRemoteUpdate(publishId, updatedByName);
        },
        onVerkauf: (incomingItems, incomingMessages, incomingMeta, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (isSectionLocallyDirty('verkauf', updatedAtMs, forceAccept)) return;
          const cleanVerkauf = sanitizeVerkaufItemsList(incomingItems);
          latestStateRef.current.verkaufItems = cleanVerkauf;
          latestStateRef.current.verkaufMessages = incomingMessages;
          setVerkaufItems(cleanVerkauf);
          setVerkaufMessages(incomingMessages);
          safeSetItem('tghilgen04_verkauf_items_v4', JSON.stringify(cleanVerkauf));
          safeSetItem('tghilgen04_verkauf_messages_v4', JSON.stringify(incomingMessages));
          if (incomingMeta && typeof incomingMeta === 'object') {
            latestStateRef.current.verkaufMeta = incomingMeta;
            setVerkaufMeta(incomingMeta);
            safeSetItem('tghilgen04_verkauf_meta_v4', JSON.stringify(incomingMeta));
          }
          notifyRemoteUpdate(publishId, updatedByName);
        },
        onCarpools: (incomingRides, incomingRequests, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (isSectionLocallyDirty('carpools', updatedAtMs, forceAccept)) return;
          latestStateRef.current.carpoolRides = incomingRides;
          latestStateRef.current.carpoolRequests = incomingRequests;
          setCarpoolRides(incomingRides);
          setCarpoolRequests(incomingRequests);
          safeSetItem('tghilgen04_carpools_v4', JSON.stringify(incomingRides));
          safeSetItem('tghilgen04_carpool_requests_v4', JSON.stringify(incomingRequests));
          notifyRemoteUpdate(publishId, updatedByName);
        },
        onKasse: (incomingContribs, incomingTx, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (isSectionLocallyDirty('kasse', updatedAtMs, forceAccept)) return;
          cloudKasseAppliedRef.current = true;
          const prevSig = lastKnownKasseSigRef.current;
          const nextSig = computeKasseDataSig(incomingContribs, incomingTx);
          latestStateRef.current.contributions = incomingContribs;
          latestStateRef.current.transactions = incomingTx;
          setContributions(incomingContribs);
          setTransactions(incomingTx);
          safeSetItem('tghilgen04_contributions_v4', JSON.stringify(incomingContribs));
          safeSetItem('tghilgen04_transactions_v4', JSON.stringify(incomingTx));
          lastKnownKasseSigRef.current = nextSig;
          if (
            initialSyncSettledRef.current &&
            prevSig &&
            nextSig !== prevSig &&
            (latestStateRef.current.userRole === 'admin' ||
              latestStateRef.current.userRole === 'admin2') &&
            Date.now() - lastExplicitKasseAlertAtRef.current > 4000
          ) {
            mergeIncomingKasseAlerts([
              {
                id: `ka_cloud_${publishId || Date.now()}`,
                actionType: 'sync_update',
                title: 'Kasse geändert',
                details: 'Kassenstand oder Beiträge wurden geändert.',
                actorName: updatedByName || 'Kassenwart',
                actorRole: 'system',
                status: 'pending',
                createdAtMs: Date.now(),
              },
            ]);
          }
          notifyRemoteUpdate(publishId, updatedByName);
        },
        onStandings: (incomingStandings, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (incomingStandings.length > 0) {
            setStandings(incomingStandings);
            const iso = new Date(updatedAtMs || Date.now()).toISOString();
            setStandingsSyncedAt(iso);
            safeSetItem('tghilgen04_standings_synced_at_v4', iso);
          }
          notifyRemoteUpdate(publishId, updatedByName);
        },
        onPresence: (members) => {
          setLiveChatUsers(members);
        },
        onActivityLog: (incomingLog, publishId) => {
          if (shouldSkip(publishId)) return;
          if (Array.isArray(incomingLog)) {
            latestStateRef.current.activityLog = incomingLog;
            setActivityLog(incomingLog);
          }
        },
        onAuthHashes: (incomingHashes, publishId) => {
          if (shouldSkip(publishId)) return;
          latestStateRef.current.rolePasswordHashes = incomingHashes;
          setRolePasswordHashes(incomingHashes);
          safeSetItem('tghilgen04_role_password_hashes_v4', JSON.stringify(incomingHashes));
        },
        onPrivateCredentials: (incomingPasswords, publishId) => {
          if (shouldSkip(publishId)) return;
          latestStateRef.current.rolePasswords = incomingPasswords;
          setRolePasswords(incomingPasswords);
          safeSetItem('tghilgen04_role_passwords_v4', JSON.stringify(incomingPasswords));
        },
        onTaktik: (incomingConfig, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (isSectionLocallyDirty('taktik', updatedAtMs, forceAccept)) return;
          if (incomingConfig && Array.isArray(incomingConfig.positions)) {
            latestStateRef.current.taktikConfig = incomingConfig;
            setTaktikConfig(incomingConfig);
            safeSetItem('tghilgen04_taktik_v4', JSON.stringify(incomingConfig));
            notifyRemoteUpdate(publishId, updatedByName);
          }
        },
        onGallery: (incomingItems, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (isSectionLocallyDirty('gallery', updatedAtMs, forceAccept)) return;
          if (Array.isArray(incomingItems)) {
            setGalleryItems((prev) => {
              const prevMap = new Map(prev.map((item) => [item.id, item]));
              const merged = incomingItems.map((item) => ({
                ...item,
                imageUrl:
                  cloudGalleryPhotosMapRef.current[item.id] ||
                  prevMap.get(item.id)?.imageUrl ||
                  item.imageUrl ||
                  '',
              }));
              latestStateRef.current.galleryItems = merged;
              return merged;
            });
            notifyRemoteUpdate(publishId, updatedByName);
          }
        },
        onGalleryPhotos: (photosById, publishId) => {
          cloudGalleryPhotosMapRef.current = { ...cloudGalleryPhotosMapRef.current, ...photosById };
          if (shouldSkip(publishId)) return;
          setGalleryItems((prev) => {
            const next = prev.map((item) =>
              photosById[item.id] ? { ...item, imageUrl: photosById[item.id] } : item
            );
            latestStateRef.current.galleryItems = next;
            return next;
          });
        },
        onClubProfile: (incomingProfile, publishId, updatedByName, updatedAtMs) => {
          if (shouldSkip(publishId)) return;
          if (isSectionLocallyDirty('club_profile', updatedAtMs, forceAccept)) return;
          if (incomingProfile && incomingProfile.clubName) {
            const cleanedProfile = sanitizeClubProfileDesign(incomingProfile);
            latestStateRef.current.clubProfile = cleanedProfile;
            setClubProfile(cleanedProfile);
            safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(cleanedProfile));
            notifyRemoteUpdate(publishId, updatedByName);
          }
        },
        onVisitors: (incomingVisitors) => {
          if (Array.isArray(incomingVisitors) && incomingVisitors.length > 0) {
            setVisitorLogs((prev) => {
              const merged = mergeVisitorLogs(prev, incomingVisitors);
              latestStateRef.current.visitorLogs = merged;
              return merged;
            });
          }
        },
        onMemberAccounts: (incomingAccounts, publishId) => {
          if (skipOwnPublish && Boolean(publishId) && localPublishIdsRef.current.has(publishId)) {
            return;
          }
          if (Array.isArray(incomingAccounts)) {
            setMemberAccounts((prev) => {
              const cleanedPrev = prev.filter((a) => !deletedMemberAccountIdsRef.current.has(a.id));
              const merged = mergeMemberAccountsList(cleanedPrev, incomingAccounts);
              latestStateRef.current.memberAccounts = merged;
              return merged;
            });
            void syncMemberAccountsToServer(incomingAccounts, 'merge');
          }
        },
        onMemberCredentials: (incomingCredentials, publishId) => {
          if (shouldSkip(publishId)) return;
          if (Array.isArray(incomingCredentials)) {
            setMemberCredentials((prev) => {
              const merged = mergeMemberCredentialsMap(prev, incomingCredentials);
              memberCredentialsRef.current = merged;
              latestStateRef.current.memberCredentials = merged;
              return merged;
            });
            void syncMemberSecretsToServer(incomingCredentials);
          }
        },
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    if (userRole !== 'guest') {
      void fetchTeamStateFromExpressRelay(true);
      void fetchAllTeamStateFromServer(
        isFirebaseAdmin,
        buildCloudCallbacks(false, false)
      ).catch(() => {});
    }
  }, [userRole, isFirebaseAdmin, fetchTeamStateFromExpressRelay, buildCloudCallbacks]);

  // Subscribe to real-time Firestore updates, fetch initial server snapshot, and periodically refresh on focus/visibility (Mobile Safari/Chrome safety)
  useEffect(() => {
    const callbacks = buildCloudCallbacks(true, true);
    const unsubscribe = subscribeToTeamCloud(isFirebaseAdmin, callbacks);

    lastCloudPullMsRef.current = Date.now();
    fetchAllTeamStateFromServer(isFirebaseAdmin, buildCloudCallbacks(false, true)).catch((err) => {
      console.warn('Initial cloud server sync warning:', err);
    });

    const pullCloudSilently = () => {
      const nowMs = Date.now();
      if (nowMs - lastCloudPullMsRef.current < 7000) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      lastCloudPullMsRef.current = nowMs;
      fetchAllTeamStateFromServer(isFirebaseAdmin, buildCloudCallbacks(true, false)).catch(() => {});
    };

    const interval = setInterval(pullCloudSilently, 9000);
    const handleVisibilityOrFocusCloud = () => {
      if (document.visibilityState === 'visible') {
        pullCloudSilently();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocusCloud);
    document.addEventListener('visibilitychange', handleVisibilityOrFocusCloud);

    return () => {
      unsubscribe();
      clearInterval(interval);
      window.removeEventListener('focus', handleVisibilityOrFocusCloud);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocusCloud);
    };
  }, [isFirebaseAdmin, buildCloudCallbacks]);

  // One-time startup check for Dominiko (16/4/20) & minimum 6 upcoming trainings (no [events, players] loop!)
  useEffect(() => {
    if (didInitCalibAndTrainingsRef.current) return;
    didInitCalibAndTrainingsRef.current = true;

    const ensuredEvents = ensureUpcomingTrainingsCount(latestStateRef.current.events, 6);
    const eventsGrew = ensuredEvents !== latestStateRef.current.events;
    const res = calibrateDominikoAttendanceSnapshot(ensuredEvents, latestStateRef.current.players);
    if (!eventsGrew && !res.changed) return;

    latestStateRef.current.events = res.events;
    latestStateRef.current.players = res.players;
    setEvents(res.events);
    if (res.changed) {
      setPlayers(res.players);
    }

    const canSync =
      latestStateRef.current.userRole === 'admin' ||
      latestStateRef.current.userRole === 'admin2' ||
      latestStateRef.current.userRole === 'trainer';
    if (canSync) {
      scheduleAutoCloudSync({ events: res.events, players: res.players });
    } else {
      flushSnapshotToLocalStorage(latestStateRef.current, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Force reload directly from Firestore server so every device gets identical latest published state
  const handleRefreshFromCloud = async () => {
    if (isRefreshingFromCloud) return;
    setIsRefreshingFromCloud(true);
    try {
      clearPendingSections();
      const res = await fetchAllTeamStateFromServer(
        isFirebaseAdmin,
        buildCloudCallbacks(false, false, true)
      );
      if (res.fetchedCount > 0) {
        safeSetItem('tghilgen04_cloud_synced_at_v4', String(Date.now()));
        showToast(
          `🔄 Aktueller Live-Stand direkt vom Server geladen${
            res.latestUpdatedByName ? ` (Stand: ${res.latestUpdatedByName})` : ''
          }! ✓`
        );
      } else {
        showToast('ℹ️ Noch keine Cloud-Veröffentlichung vorhanden. Admin kann jetzt "Live für alle" klicken.');
      }
    } catch (error) {
      console.error('Refresh from cloud error:', error);
      showToast('⚠️ Konnte Live-Stand nicht vom Server laden. Bitte Internetverbindung prüfen.');
    } finally {
      setIsRefreshingFromCloud(false);
    }
  };

  // Manual Save button (Floppy disk 💾 Speichern) handler across all pages — saves permanently & awaits full live sync everywhere
  const handleManualSaveAll = async () => {
    if (isManualSaving) return;
    setIsManualSaving(true);
    try {
      try {
        window.dispatchEvent(new CustomEvent('tgh04-flush-pending-drafts'));
      } catch {}

      if (autoRelaySyncTimerRef.current) {
        clearTimeout(autoRelaySyncTimerRef.current);
        autoRelaySyncTimerRef.current = null;
      }
      if (autoCloudSyncTimerRef.current) {
        clearTimeout(autoCloudSyncTimerRef.current);
        autoCloudSyncTimerRef.current = null;
      }
      if (autoInboxSyncTimerRef.current) {
        clearTimeout(autoInboxSyncTimerRef.current);
        autoInboxSyncTimerRef.current = null;
      }
      pendingAutoSyncRef.current = false;

      // Compress only genuinely oversized raw uploaded photos (>48KB) in parallel
      let anyPhotoCompacted = false;
      const compactedPlayers = await Promise.all(
        latestStateRef.current.players.map(async (p) => {
          if (
            p.photoUrl &&
            p.photoUrl.startsWith('data:image/') &&
            !p.photoUrl.startsWith('data:image/svg+xml') &&
            p.photoUrl.length > 48000
          ) {
            const compressed = await compressPhotoDataUrl(p.photoUrl);
            if (compressed && compressed !== p.photoUrl) {
              anyPhotoCompacted = true;
              return { ...p, photoUrl: compressed };
            }
          }
          return p;
        })
      );

      if (anyPhotoCompacted) {
        setPlayers(compactedPlayers);
      }

      const snap = {
        ...latestStateRef.current,
        players: compactedPlayers,
      };
      latestStateRef.current = snap;

      const nowSaveMs = Date.now();
      for (const sec of ALL_SYNCABLE_CLOUD_SECTIONS.current) {
        lastLocalSectionSaveAtRef.current[sec] = nowSaveMs;
      }
      lastLocalEventsSaveAtRef.current = nowSaveMs;
      safeSetItem('tghilgen04_local_events_updated_at_v1', String(nowSaveMs));

      const isAppAdmin = snap.userRole === 'admin' || snap.userRole === 'admin2';
      const canEditKasseOrAdmin = isAppAdmin || snap.userRole === 'kasse' || snap.userRole === 'kassenwart';
      const canEditTrainerOrAdmin = isAppAdmin || snap.userRole === 'trainer';

      const existingPendingKeys = Object.keys(getPendingSectionsMap());
      const sessionTouchedCloudSecs = mapStateKeysToCloudSections(
        Object.entries(lastLocalSectionSaveAtRef.current)
          .filter(([, ts]) => ts >= sessionStartedAtMsRef.current)
          .map(([k]) => k)
      );
      const roleProtectedSections = Array.from(
        new Set([...existingPendingKeys, ...sessionTouchedCloudSecs])
      );

      const localOk = flushSnapshotToLocalStorage(snap, snap.userRole !== 'guest', roleProtectedSections);
      const idbOk = await saveSnapshotToIndexedDB({
        savedAtMs: nowSaveMs,
        players: snap.players,
        events: snap.events,
        contributions: snap.contributions,
        transactions: snap.transactions,
        nominations: snap.nominations,
        trikotwaesche: snap.trikotwaesche,
        leibchenItems: snap.leibchenItems,
        announcements: snap.announcements,
        officials: snap.officials,
        chatMessages: snap.chatMessages,
        verkaufItems: snap.verkaufItems,
        verkaufMessages: snap.verkaufMessages,
        verkaufMeta: snap.verkaufMeta,
        carpoolRides: snap.carpoolRides,
        carpoolRequests: snap.carpoolRequests,
        polls: snap.polls,
        standings: snap.standings,
        standingsSyncedAt: snap.standingsSyncedAt || undefined,
        activityLog: snap.activityLog,
        rolePasswords: snap.rolePasswords,
        rolePasswordHashes: snap.rolePasswordHashes || undefined,
        taktikConfig: snap.taktikConfig,
        galleryItems: snap.galleryItems,
        clubProfile: snap.clubProfile,
        visitorLogs: snap.visitorLogs,
        memberAccounts: snap.memberAccounts,
      });

      const hasCloudAuth = Boolean(auth.currentUser && auth.currentUser.emailVerified);
      if (isAppAdmin && !hasCloudAuth) {
        setDismissedCloudConnectBanner(false);
      }

      const officialsTouchedLocally =
        roleProtectedSections.includes('officials') ||
        Boolean(lastLocalSectionSaveAtRef.current.officials);
      const shouldIncludeOfficialsInRelay =
        cloudOfficialsAppliedRef.current || officialsTouchedLocally;
      const relaySectionKeys = shouldIncludeOfficialsInRelay
        ? undefined
        : [
            'events',
            'players',
            'nominations',
            'trikotwaesche',
            'leibchenItems',
            'announcements',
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
          ];

      const inboxSectionsForManualSave: TeamSyncSectionKey[] = [];
      if (!hasCloudAuth && snap.userRole !== 'guest') {
        const pendingInbox = Array.from(pendingAutoInboxKeysRef.current);
        pendingAutoInboxKeysRef.current.clear();
        const roleInboxSet = new Set<TeamSyncSectionKey>([
          ...pendingInbox,
          'trikotwaesche',
          'leibchen',
          'polls',
          'carpools',
          'verkauf',
          ...(canEditKasseOrAdmin
            ? ([
                'kasse',
                ...(officialsTouchedLocally ? ['officials_public'] : []),
              ] as TeamSyncSectionKey[])
            : []),
          ...(canEditTrainerOrAdmin
            ? (['events', 'players_public', 'nominations', 'taktik', 'announcements', 'club_profile'] as TeamSyncSectionKey[])
            : []),
        ]);
        inboxSectionsForManualSave.push(...Array.from(roleInboxSet));
      }

      const [relayOk, cloudOk, inboxOk] = await Promise.all([
        Promise.race([
          publishTeamStateToExpressRelay(snap, { sectionKeys: relaySectionKeys }),
          new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3800)),
        ]),
        hasCloudAuth
          ? Promise.race([
              syncSnapshotToCloudSilently(snap, {
                forceAll: true,
                ...(shouldIncludeOfficialsInRelay
                  ? {}
                  : {
                      onlySections: [
                        'events',
                        'polls',
                        'chat',
                        'carpools',
                        'verkauf',
                        'visitors',
                        'players_public',
                        'nominations',
                        'trikotwaesche',
                        'leibchen',
                        'announcements',
                        'kasse',
                        'standings',
                        'taktik',
                        'gallery',
                        'club_profile',
                        'contacts',
                        'activity_log',
                        'credentials',
                        'auth_config',
                        'member_accounts',
                        'member_credentials',
                      ],
                    }),
              }).catch((err) => {
                console.warn('Manual save cloud sync warning:', err);
                return false;
              }),
              new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 15000)),
            ])
          : Promise.resolve(false),
        !hasCloudAuth && inboxSectionsForManualSave.length > 0
          ? Promise.race([
              flushSyncInboxSections(snap, inboxSectionsForManualSave).catch(() => false),
              new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 10000)),
            ])
          : Promise.resolve(false),
      ]);

      if (localOk || idbOk || relayOk || cloudOk || inboxOk) {
        void createAndPersistRevision(snap, 'manual_save').catch(() => {});
      }

      if (cloudOk || ((relayOk || inboxOk) && (!isAppAdmin || !hasCloudAuth))) {
        setIsManualSavedSuccess(true);
        if (cloudOk) {
          showToast('💾 Gespeichert & sofort weltweit für alle live übertragen! ✓');
        } else if (isAppAdmin && !hasCloudAuth) {
          showToast('💾 Lokal & Live-Relay gespeichert! Für Handy-Cloud bitte noch „Google-Admin verbinden“.');
        } else if (inboxOk || relayOk) {
          showToast('💾 Alle Änderungen gespeichert & zur Synchronisierung übertragen! ✓');
        } else {
          showToast('💾 Alle Änderungen gespeichert & sofort für alle live aktiv! ✓');
        }
        setTimeout(() => {
          setIsManualSavedSuccess(false);
        }, 2500);
      } else if (localOk || idbOk) {
        setIsManualSavedSuccess(true);
        showToast('💾 Lokal gespeichert (Cloud-Sync ausstehend – bleibt geschützt)! ✓');
        setTimeout(() => {
          setIsManualSavedSuccess(false);
        }, 2500);
      } else {
        showToast('⚠️ Speicherlimit im Browser erreicht – bitte "Für alle live veröffentlichen" klicken.');
      }
    } catch (e) {
      console.error(e);
      showToast('⚠️ Fehler beim Speichern der Daten.');
    } finally {
      setIsManualSaving(false);
    }
  };

  // Instant Cloud Publish button: saves current page state & publishes all latest changes to Express Relay & Firestore immediately
  const handlePublishToCloud = async () => {
    if (isPublishingToCloud) return;
    setIsPublishingToCloud(true);
    setCloudPublishWarning(null);
    try {
      try {
        window.dispatchEvent(new CustomEvent('tgh04-flush-pending-drafts'));
      } catch {}

      if (autoRelaySyncTimerRef.current) {
        clearTimeout(autoRelaySyncTimerRef.current);
        autoRelaySyncTimerRef.current = null;
      }
      if (autoCloudSyncTimerRef.current) {
        clearTimeout(autoCloudSyncTimerRef.current);
        autoCloudSyncTimerRef.current = null;
      }
      pendingAutoSyncRef.current = false;

      const snap = { ...latestStateRef.current };
      const existingPendingForPublish = Object.keys(getPendingSectionsMap());
      const sessionTouchedForPublish = mapStateKeysToCloudSections(
        Object.entries(lastLocalSectionSaveAtRef.current)
          .filter(([, ts]) => ts >= sessionStartedAtMsRef.current)
          .map(([k]) => k)
      );
      const publishProtectedSections = Array.from(
        new Set([...existingPendingForPublish, ...sessionTouchedForPublish])
      );
      const officialsReadyForPublish =
        cloudOfficialsAppliedRef.current ||
        publishProtectedSections.includes('officials') ||
        Boolean(lastLocalSectionSaveAtRef.current.officials);

      flushSnapshotToLocalStorage(snap, snap.userRole !== 'guest', publishProtectedSections);
      void publishTeamStateToExpressRelay(
        snap,
        officialsReadyForPublish
          ? undefined
          : {
              sectionKeys: [
                'events',
                'players',
                'nominations',
                'trikotwaesche',
                'leibchenItems',
                'announcements',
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
              ],
            }
      );

      const isAppAdmin = snap.userRole === 'admin' || snap.userRole === 'admin2';
      const resolvedHashes =
        snap.rolePasswordHashes ||
        (isAppAdmin ? await computeRolePasswordHashes(snap.rolePasswords) : undefined);

      const deletedPlayerIds = safeJsonParse<string[]>('tghilgen04_deleted_player_ids', []);
      const publishPromise = publishAllTeamStateToCloud(
        {
          players: snap.players,
          deletedPlayerIds,
          events: snap.events,
          nominations: snap.nominations,
          trikotwaesche: snap.trikotwaesche,
          leibchenItems: snap.leibchenItems,
          announcements: snap.announcements,
          officials: snap.officials,
          polls: snap.polls,
          standings: snap.standings,
          chatMessages: snap.chatMessages,
          verkaufItems: snap.verkaufItems,
          verkaufMessages: snap.verkaufMessages,
          verkaufMeta: snap.verkaufMeta,
          carpoolRides: snap.carpoolRides,
          carpoolRequests: snap.carpoolRequests,
          contributions: snap.contributions,
          transactions: snap.transactions,
          activityLog: snap.activityLog,
          rolePasswords: isAppAdmin ? snap.rolePasswords : undefined,
          rolePasswordHashes: isAppAdmin ? resolvedHashes : undefined,
          taktikConfig: snap.taktikConfig,
          galleryItems: snap.galleryItems,
          clubProfile: snap.clubProfile,
          visitorLogs: snap.visitorLogs,
          memberAccounts: isAppAdmin ? snap.memberAccounts : undefined,
          memberCredentials: isAppAdmin ? Object.values(snap.memberCredentials || {}) : undefined,
          isAppAdmin,
          publisherName: snap.currentUsername,
        },
        localPublishIdsRef,
        {
          toleratePartialErrors: true,
          ...(officialsReadyForPublish
            ? {}
            : {
                onlySections: [
                  'events',
                  'polls',
                  'chat',
                  'carpools',
                  'verkauf',
                  'visitors',
                  'players_public',
                  'nominations',
                  'trikotwaesche',
                  'leibchen',
                  'announcements',
                  'kasse',
                  'standings',
                  'taktik',
                  'gallery',
                  'club_profile',
                  'contacts',
                  'activity_log',
                  'credentials',
                  'auth_config',
                  'member_accounts',
                  'member_credentials',
                ],
              }),
        }
      );

      let timeoutTimer: ReturnType<typeof setTimeout> | null = null;
      const result = await Promise.race([
        publishPromise,
        new Promise<never>((_resolve, reject) => {
          timeoutTimer = setTimeout(
            () => reject(new Error('publish-timeout: Zeitüberschreitung beim Live-Senden.')),
            24000
          );
        }),
      ]).finally(() => {
        if (timeoutTimer) clearTimeout(timeoutTimer);
      });

      safeSetItem('tghilgen04_cloud_synced_at_v4', String(Date.now()));
      if (result.succeededSections && result.succeededSections.length > 0) {
        clearPendingSections(result.succeededSections);
      }
      if (Object.keys(getPendingSectionsMap()).length === 0 && result.mode === 'full') {
        try {
          localStorage.removeItem('tghilgen04_pending_local_sync_v1');
        } catch {}
      }
      setLastCloudSyncMeta({
        publishId: result.publishId,
        updatedByName: result.publisherName,
        updatedAtMs: Date.now(),
      });

      void createAndPersistRevision(snap, 'cloud_publish').catch(() => {});

      if (result.mode === 'full') {
        setIsCloudPublishedSuccess(true);
        setCloudPublishWarning(null);
        showToast('🌐 Alle Änderungen (Kader, Kasse, Trainer, Termine, Wäsche, Nominierung) gespeichert & live für alle! ✓');
        setTimeout(() => {
          setIsCloudPublishedSuccess(false);
        }, 3500);
      } else {
        setIsCloudPublishedSuccess(false);
        setCloudPublishWarning({ email: result.publisherEmail });
        showToast(
          `⚠️ Nur Termine/Chat/Fahrten gesendet! Angemeldet als ${
            result.publisherEmail || 'Unbekannt'
          } — für Kader/Kasse/Trainer bitte Admin-Google-Konto (${BOOTSTRAPPED_ADMIN_EMAIL}) wählen.`
        );
      }
    } catch (error) {
      console.error('Publish to cloud error:', error);
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
        showToast('ℹ️ Google-Anmeldung abgebrochen. Bitte erneut klicken, um für alle live zu veröffentlichen.');
      } else if (msg.includes('popup-blocked')) {
        showToast('⚠️ Google-Popup wurde vom Browser blockiert. Bitte Popups erlauben und erneut klicken.');
      } else if (msg.includes('popup-timeout') || msg.includes('publish-timeout')) {
        showToast('⚠️ Zeitüberschreitung beim Senden. Bitte Internetverbindung prüfen und erneut klicken.');
      } else if (msg.includes('Quota exceeded')) {
        showToast('⚠️ Datenbank-Tageslimit erreicht. Bitte morgen erneut versuchen.');
      } else {
        showToast('⚠️ Live-Veröffentlichung fehlgeschlagen. Bitte Google-Login & Internetverbindung prüfen.');
      }
    } finally {
      setIsPublishingToCloud(false);
    }
  };

  const mergeSaveRevisions = useCallback(
    (lists: SaveRevisionEntry[][]): SaveRevisionEntry[] => {
      const byId = new Map<string, SaveRevisionEntry>();
      for (const list of lists) {
        if (!Array.isArray(list)) continue;
        for (const item of list) {
          if (!item || !item.id || !item.snapshot) continue;
          const prev = byId.get(item.id);
          if (!prev || Number(item.savedAtMs || 0) >= Number(prev.savedAtMs || 0)) {
            byId.set(item.id, item);
          }
        }
      }
      return Array.from(byId.values())
        .sort((a, b) => Number(b.savedAtMs || 0) - Number(a.savedAtMs || 0))
        .slice(0, 35);
    },
    []
  );

  const buildRevisionSnapshotFromState = useCallback(
    (snap: typeof latestStateRef.current): SaveRevisionSnapshot => ({
      players: snap.players,
      events: snap.events,
      contributions: snap.contributions,
      transactions: snap.transactions,
      nominations: snap.nominations,
      trikotwaesche: snap.trikotwaesche,
      leibchenItems: snap.leibchenItems,
      announcements: snap.announcements,
      officials: snap.officials,
      chatMessages: snap.chatMessages,
      verkaufItems: snap.verkaufItems,
      verkaufMessages: snap.verkaufMessages,
      verkaufMeta: snap.verkaufMeta,
      carpoolRides: snap.carpoolRides,
      carpoolRequests: snap.carpoolRequests,
      polls: snap.polls,
      standings: snap.standings,
      standingsSyncedAt: snap.standingsSyncedAt || undefined,
      taktikConfig: snap.taktikConfig,
      galleryItems: snap.galleryItems,
      clubProfile: snap.clubProfile,
      memberAccounts: snap.memberAccounts,
    }),
    []
  );

  const fetchRevisionsRef = useRef<((forceCloud?: boolean) => Promise<void>) | null>(null);

  const refreshSaveRevisions = useCallback(
    async (forceCloud = false) => {
      const role = latestStateRef.current.userRole;
      if (role !== 'admin' && role !== 'admin2') return;
      setIsLoadingRevisions(true);
      try {
        const [idbList, serverList, cloudList] = await Promise.all([
          loadRevisionsFromIndexedDB().catch(() => [] as SaveRevisionEntry[]),
          apiFetch(`/api/revisions?role=${encodeURIComponent(role)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((data) =>
              data?.ok && Array.isArray(data.revisions)
                ? (data.revisions as SaveRevisionEntry[])
                : ([] as SaveRevisionEntry[])
            )
            .catch(() => [] as SaveRevisionEntry[]),
          isFirebaseAdmin || (forceCloud && auth.currentUser?.emailVerified)
            ? fetchRevisionsFromCloud(35).catch(() => [] as SaveRevisionEntry[])
            : Promise.resolve([] as SaveRevisionEntry[]),
        ]);

        const merged = mergeSaveRevisions([
          saveRevisionsRef.current,
          idbList,
          serverList,
          cloudList,
        ]);
        saveRevisionsRef.current = merged;
        setSaveRevisions(merged);
        void saveRevisionsToIndexedDB(merged).catch(() => {});
      } finally {
        setIsLoadingRevisions(false);
      }
    },
    [isFirebaseAdmin, mergeSaveRevisions]
  );

  fetchRevisionsRef.current = refreshSaveRevisions;

  useEffect(() => {
    if (userRole === 'admin' || userRole === 'admin2') {
      void refreshSaveRevisions(isFirebaseAdmin);
    }
  }, [userRole, isFirebaseAdmin, refreshSaveRevisions]);

  const createAndPersistRevision = useCallback(
    async (
      snap: typeof latestStateRef.current,
      saveType: SaveRevisionType,
      customSummary?: string,
      customChanges?: string[]
    ): Promise<SaveRevisionEntry | null> => {
      const nowMs = Date.now();
      const compactSnap = buildCompactRevisionSnapshot(buildRevisionSnapshotFromState(snap));
      const latestPrevious = saveRevisionsRef.current.find((r) => r.saveType !== 'pre_restore') || saveRevisionsRef.current[0];
      const diff = computeRevisionDiff(latestPrevious, compactSnap, snap.activityLog || [], nowMs);

      const revision: SaveRevisionEntry = {
        id: `rev_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        savedAtMs: nowMs,
        savedByName: snap.currentUsername || 'Admin',
        savedByRole: snap.userRole || 'admin',
        saveType,
        summary: (customSummary || diff.summary).slice(0, 280),
        changes: (customChanges && customChanges.length > 0 ? customChanges : diff.changes).slice(0, 100),
        statsPreview: {
          playersCount: compactSnap.players?.length || 0,
          eventsCount: compactSnap.events?.length || 0,
          transactionsCount: compactSnap.transactions?.length || 0,
          sponsorsCount: compactSnap.clubProfile?.sponsors?.length || 0,
        },
        snapshot: compactSnap,
      };

      const nextList = mergeSaveRevisions([[revision], saveRevisionsRef.current]);
      saveRevisionsRef.current = nextList;
      setSaveRevisions(nextList);
      void saveRevisionsToIndexedDB(nextList).catch(() => {});

      const [serverOk, cloudOk] = await Promise.all([
        apiFetch('/api/revisions/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ revision, actorRole: snap.userRole }),
        })
          .then((r) => r.ok)
          .catch(() => false),
        auth.currentUser?.emailVerified
          ? saveRevisionToCloud(revision).catch(() => false)
          : Promise.resolve(false),
      ]);

      if (!serverOk && !cloudOk) {
        // Still persisted locally in IndexedDB
        void saveRevisionsToIndexedDB(nextList);
      }

      return revision;
    },
    [buildRevisionSnapshotFromState, mergeSaveRevisions]
  );

  const applyRestoredSnapshot = useCallback(
    async (
      rawSnapshot: SaveRevisionSnapshot,
      targetLabel: string,
      options: {
        preRestoreSummary?: string;
        targetLogMs?: number;
        logActionText?: string;
      } = {}
    ): Promise<boolean> => {
      const role = latestStateRef.current.userRole;
      if (role !== 'admin' && role !== 'admin2') return false;
      setIsRestoringRevision(true);
      try {
        // 1. Save automatic safety backup of current state before restoring
        await createAndPersistRevision(
          latestStateRef.current,
          'pre_restore',
          options.preRestoreSummary || `Sicherung vor Rücksetzung auf "${targetLabel}"`,
          [`Automatische Sicherung vor Wiederherstellung: ${targetLabel}`]
        ).catch(() => null);

        // 2. Hydrate any placeholder photos using IndexedDB + current in-memory photos
        const [idbPhotos, idbGallery] = await Promise.all([
          loadPlayerPhotosFromIndexedDB().catch(() => ({} as Record<string, string>)),
          loadGalleryPhotosFromIndexedDB().catch(() => ({} as Record<string, string>)),
        ]);

        const curr = latestStateRef.current;
        const hydrated = hydrateRevisionSnapshot(
          rawSnapshot,
          curr.players,
          curr.galleryItems,
          curr.officials,
          idbPhotos,
          idbGallery
        );

        const nextPlayers = sortPlayersByJersey(hydrated.players || curr.players);
        const nextEvents = ensureUpcomingTrainingsCount(
          normalizeTeamEventsList(hydrated.events || curr.events, curr.events),
          6
        );
        const nextContributions = Array.isArray(hydrated.contributions)
          ? hydrated.contributions
          : curr.contributions;
        const nextTransactions = Array.isArray(hydrated.transactions)
          ? hydrated.transactions
          : curr.transactions;
        const nextNominations = Array.isArray(hydrated.nominations)
          ? hydrated.nominations
          : curr.nominations;
        const nextTrikotwaesche = Array.isArray(hydrated.trikotwaesche)
          ? hydrated.trikotwaesche
          : curr.trikotwaesche;
        const nextLeibchen = Array.isArray(hydrated.leibchenItems)
          ? hydrated.leibchenItems
          : curr.leibchenItems;
        const nextAnnouncements = Array.isArray(hydrated.announcements)
          ? hydrated.announcements
          : curr.announcements;
        const nextOfficials = Array.isArray(hydrated.officials) ? hydrated.officials : curr.officials;
        const nextChat = Array.isArray(hydrated.chatMessages) ? hydrated.chatMessages : curr.chatMessages;
        const nextVerkaufItems = Array.isArray(hydrated.verkaufItems)
          ? sanitizeVerkaufItemsList(hydrated.verkaufItems)
          : curr.verkaufItems;
        const nextVerkaufMessages = Array.isArray(hydrated.verkaufMessages)
          ? hydrated.verkaufMessages
          : curr.verkaufMessages;
        const nextVerkaufMeta = hydrated.verkaufMeta || curr.verkaufMeta;
        const nextCarpoolRides = Array.isArray(hydrated.carpoolRides)
          ? hydrated.carpoolRides
          : curr.carpoolRides;
        const nextCarpoolRequests = Array.isArray(hydrated.carpoolRequests)
          ? hydrated.carpoolRequests
          : curr.carpoolRequests;
        const nextPolls = Array.isArray(hydrated.polls) ? hydrated.polls : curr.polls;
        const nextStandings =
          Array.isArray(hydrated.standings) && hydrated.standings.length > 0
            ? hydrated.standings
            : curr.standings;
        const nextStandingsSyncedAt = hydrated.standingsSyncedAt ?? curr.standingsSyncedAt;
        const nextTaktik = hydrated.taktikConfig || curr.taktikConfig;
        const nextGallery = Array.isArray(hydrated.galleryItems)
          ? hydrated.galleryItems
          : curr.galleryItems;
        const nextClubProfile = hydrated.clubProfile
          ? sanitizeClubProfileDesign(hydrated.clubProfile)
          : curr.clubProfile;
        const nextMemberAccounts = Array.isArray(hydrated.memberAccounts)
          ? hydrated.memberAccounts
          : curr.memberAccounts;

        // Keep Protokoll consistent: optionally trim entries strictly after targetLogMs, then prepend restore audit entry
        let baseLog = Array.isArray(curr.activityLog) ? curr.activityLog : [];
        if (options.targetLogMs && Number.isFinite(options.targetLogMs)) {
          baseLog = baseLog.filter((l) => {
            const ts = Date.parse(l.timestamp);
            return !Number.isFinite(ts) || ts <= options.targetLogMs!;
          });
        }
        const restoreLogEntry: ActivityLogEntry = {
          id: `log-${Date.now()}-restore`,
          timestamp: new Date().toISOString(),
          actorName: curr.currentUsername || 'Admin',
          actorRole: curr.userRole,
          area: 'System',
          action: options.logActionText || `Stand wiederhergestellt: ${targetLabel}`,
        };
        const nextActivityLog = [restoreLogEntry, ...baseLog].slice(0, 250);

        const nextSnap: typeof latestStateRef.current = {
          ...curr,
          players: nextPlayers,
          events: nextEvents,
          contributions: nextContributions,
          transactions: nextTransactions,
          nominations: nextNominations,
          trikotwaesche: nextTrikotwaesche,
          leibchenItems: nextLeibchen,
          announcements: nextAnnouncements,
          officials: nextOfficials,
          chatMessages: nextChat,
          verkaufItems: nextVerkaufItems,
          verkaufMessages: nextVerkaufMessages,
          verkaufMeta: nextVerkaufMeta,
          carpoolRides: nextCarpoolRides,
          carpoolRequests: nextCarpoolRequests,
          polls: nextPolls,
          standings: nextStandings,
          standingsSyncedAt: nextStandingsSyncedAt,
          taktikConfig: nextTaktik,
          galleryItems: nextGallery,
          clubProfile: nextClubProfile,
          memberAccounts: nextMemberAccounts,
          activityLog: nextActivityLog,
        };

        lastKnownKasseSigRef.current = computeKasseDataSig(nextContributions, nextTransactions);
        lastLocalEventsSaveAtRef.current = Date.now();
        safeSetItem('tghilgen04_local_events_updated_at_v1', String(Date.now()));
        latestStateRef.current = nextSnap;

        setPlayers(nextPlayers);
        setEvents(nextEvents);
        setContributions(nextContributions);
        setTransactions(nextTransactions);
        setNominations(nextNominations);
        setTrikotwaesche(nextTrikotwaesche);
        setLeibchenItems(nextLeibchen);
        setAnnouncements(nextAnnouncements);
        setOfficials(nextOfficials);
        setChatMessages(nextChat);
        setVerkaufItems(nextVerkaufItems);
        setVerkaufMessages(nextVerkaufMessages);
        setVerkaufMeta(nextVerkaufMeta);
        setCarpoolRides(nextCarpoolRides);
        setCarpoolRequests(nextCarpoolRequests);
        setPolls(nextPolls);
        setStandings(nextStandings);
        setStandingsSyncedAt(nextStandingsSyncedAt);
        setTaktikConfig(nextTaktik);
        setGalleryItems(nextGallery);
        setClubProfile(nextClubProfile);
        setMemberAccounts(nextMemberAccounts);
        setActivityLog(nextActivityLog);

        flushSnapshotToLocalStorage(nextSnap, true);
        await Promise.all([
          publishTeamStateToExpressRelay(nextSnap).catch(() => false),
          auth.currentUser?.emailVerified
            ? syncSnapshotToCloudSilently(nextSnap, { forceAll: true }).catch(() => false)
            : Promise.resolve(false),
        ]);

        return true;
      } catch (err) {
        console.error('Restore snapshot error:', err);
        showToast('⚠️ Fehler beim Wiederherstellen des gewählten Standes.');
        return false;
      } finally {
        setIsRestoringRevision(false);
      }
    },
    [
      createAndPersistRevision,
      flushSnapshotToLocalStorage,
      publishTeamStateToExpressRelay,
      syncSnapshotToCloudSilently,
    ]
  );

  const handleRestoreRevision = useCallback(
    async (revision: SaveRevisionEntry) => {
      if (!revision?.snapshot) return;
      const dtLabel = formatRevisionDateTime(revision.savedAtMs);
      const ok = await applyRestoredSnapshot(
        revision.snapshot,
        `${dtLabel} · ${revision.summary}`,
        {
          logActionText: `Revision wiederhergestellt (${dtLabel}): ${revision.summary}`,
        }
      );
      if (ok) {
        showToast(`↩️ Stand vom ${dtLabel} wiederhergestellt! ✓`);
      }
    },
    [applyRestoredSnapshot]
  );

  const handleDeleteRevision = useCallback(async (revisionId: string) => {
    const role = latestStateRef.current.userRole;
    if (role !== 'admin' && role !== 'admin2') return;
    const filtered = saveRevisionsRef.current.filter((r) => r.id !== revisionId);
    saveRevisionsRef.current = filtered;
    setSaveRevisions(filtered);
    void saveRevisionsToIndexedDB(filtered).catch(() => {});
    await Promise.all([
      apiFetch('/api/revisions/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: revisionId, actorRole: role }),
      }).catch(() => null),
      auth.currentUser?.emailVerified
        ? deleteRevisionFromCloud(revisionId).catch(() => false)
        : Promise.resolve(false),
    ]);
    showToast('🗑️ Revision aus Historie entfernt.');
  }, []);

  const handleAnalyzeProtokollRestore = useCallback(
    (entry: ActivityLogEntry): ProtokollRestorePlan | null => {
      if (!entry) return null;
      const currentSnap = buildCompactRevisionSnapshot(
        buildRevisionSnapshotFromState(latestStateRef.current)
      );
      return analyzeProtokollRestore(
        currentSnap,
        latestStateRef.current.activityLog || [],
        entry,
        saveRevisionsRef.current
      );
    },
    [buildRevisionSnapshotFromState]
  );

  const handleRestoreFromProtokoll = useCallback(
    async (entry: ActivityLogEntry) => {
      const plan = handleAnalyzeProtokollRestore(entry);
      if (!plan) return;
      const dtLabel = formatRevisionDateTime(plan.targetMs);
      const ok = await applyRestoredSnapshot(
        plan.restoredSnapshot,
        `Protokoll ${dtLabel} (${entry.area}: ${entry.action})`,
        {
          targetLogMs: plan.targetMs,
          preRestoreSummary: `Sicherung vor Protokoll-Rücksetzung auf ${dtLabel}`,
          logActionText: `Protokoll-Stand wiederhergestellt (${dtLabel}): "${entry.action}"`,
        }
      );
      if (ok) {
        showToast(`↩️ Protokoll-Stand vom ${dtLabel} wiederhergestellt! ✓`);
      }
    },
    [applyRestoredSnapshot, handleAnalyzeProtokollRestore]
  );

  // One-time repair guard: restores accidental 04.12.2026 17:56 Fynn Kasse clicks back to Do. 03.12.2026 21:02 Uhr
  useEffect(() => {
    const REPAIR_KEY = 'tghilgen04_restored_2026_12_03_2102_v1';
    try {
      if (typeof window !== 'undefined' && window.localStorage.getItem(REPAIR_KEY) === 'done') {
        return;
      }
    } catch {
      return;
    }

    const curr = latestStateRef.current;
    const fynnRec = (curr.contributions || []).find((c) => c.playerId === 'p3');
    const hasAccidentalDec04FynnFalse = Boolean(
      fynnRec &&
        (['2026-09', '2026-10', '2026-11', '2026-12'] as const).some(
          (mk) => fynnRec.monthlyStatus?.[mk] === false
        )
    );
    const hasDec04AccidentalLogs = (curr.activityLog || []).some((l) => {
      const ts = Date.parse(l.timestamp);
      return (
        Number.isFinite(ts) &&
        ts >= Date.parse('2026-12-04T16:50:00.000Z') &&
        ts <= Date.parse('2026-12-04T17:15:00.000Z')
      );
    });
    const hasDec04AutoReminder = (curr.announcements || []).some(
      (a) => a.id === 'auto-rem-ev-train-auto-2026-12-04-2026-12-04-1830-3h'
    );

    if (hasDec04AccidentalLogs || (hasAccidentalDec04FynnFalse && (hasDec04AutoReminder || cloudPlayersAppliedRef.current || Date.now() - sessionStartedAtMsRef.current > 2000))) {
      const nextContribs = (curr.contributions || []).map((rec) =>
        rec.playerId === 'p3'
          ? {
              ...rec,
              monthlyStatus: {
                ...(rec.monthlyStatus || {}),
                '2026-09': true,
                '2026-10': true,
                '2026-11': true,
                '2026-12': true,
              },
            }
          : rec
      );
      const nextLogs = (curr.activityLog || []).filter((l) => {
        const ts = Date.parse(l.timestamp);
        if (!Number.isFinite(ts)) return true;
        return !(
          ts >= Date.parse('2026-12-04T16:50:00.000Z') &&
          ts <= Date.parse('2026-12-04T17:15:00.000Z')
        );
      });
      const nextAnns = (curr.announcements || []).filter(
        (a) => a.id !== 'auto-rem-ev-train-auto-2026-12-04-2026-12-04-1830-3h'
      );

      lastKnownKasseSigRef.current = computeKasseDataSig(nextContribs, curr.transactions);
      latestStateRef.current.contributions = nextContribs;
      latestStateRef.current.activityLog = nextLogs;
      latestStateRef.current.announcements = nextAnns;
      setContributions(nextContribs);
      setActivityLog(nextLogs);
      setAnnouncements(nextAnns);
      safeSetItem(REPAIR_KEY, 'done');
      flushSnapshotToLocalStorage(latestStateRef.current, curr.userRole !== 'guest');

      if (curr.userRole === 'admin' || curr.userRole === 'admin2') {
        void publishTeamStateToExpressRelay(latestStateRef.current).catch(() => false);
        if (auth.currentUser?.emailVerified) {
          void syncSnapshotToCloudSilently(latestStateRef.current, {
            onlySections: ['kasse', 'announcements', 'activityLog'],
          }).catch(() => false);
        }
      }
      return;
    }

    // Only finalize without action after initial server/cloud sync window confirms state is already clean
    if (
      !hasAccidentalDec04FynnFalse &&
      !hasDec04AccidentalLogs &&
      !hasDec04AutoReminder &&
      (cloudEventsAppliedRef.current || Date.now() - sessionStartedAtMsRef.current > 12000)
    ) {
      safeSetItem(REPAIR_KEY, 'done');
    }
  }, [
    contributions,
    activityLog,
    announcements,
    flushSnapshotToLocalStorage,
    publishTeamStateToExpressRelay,
    syncSnapshotToCloudSilently,
  ]);

  const handleConnectFirebaseAdminOnly = async () => {
    if (isConnectingFirebaseAdmin) return;
    setIsConnectingFirebaseAdmin(true);
    try {
      const user = await switchGoogleAccount();
      const effectiveEmail = getUserEffectiveEmail(user) || user.email || null;
      setGoogleAuthEmail(effectiveEmail);
      const adminFlag = await checkIsFirebaseAdmin(user);
      setIsFirebaseAdmin(adminFlag);
      if (adminFlag) {
        setCloudPublishWarning(null);
        setDismissedCloudConnectBanner(false);
        setRemotePendingLoginSignalAtMs(null);
        setRemotePendingSyncSignalAtMs(null);
        const [cloudReqs, cloudAccs, cloudSyncItems] = await Promise.all([
          fetchPendingMemberRequestsFromServer(),
          fetchMemberAccountsSectionFromServer(),
          fetchPendingTeamSyncInboxFromServer(),
        ]);
        if (cloudAccs && Array.isArray(cloudAccs.accounts)) {
          const merged = mergeMemberAccountsList(latestStateRef.current.memberAccounts, cloudAccs.accounts);
          latestStateRef.current.memberAccounts = merged;
          setMemberAccounts(merged);
          safeSetItem('tghilgen04_member_accounts_v1', JSON.stringify(merged));
          void syncMemberAccountsToServer(merged, 'admin-full');
        }
        if (cloudReqs.length > 0) {
          processIncomingMemberRequests(cloudReqs);
        } else if (latestStateRef.current.memberAccounts.length > 0) {
          void publishMemberAccountsSectionToCloud(
            latestStateRef.current.memberAccounts,
            latestStateRef.current.currentUsername,
            localPublishIdsRef
          );
        }
        if (cloudSyncItems.length > 0) {
          processIncomingTeamSyncInbox(cloudSyncItems);
        }
        if (Object.keys(memberCredentialsRef.current || {}).length > 0) {
          void publishMemberCredentialsToCloud(Object.values(memberCredentialsRef.current));
        }
        try {
          if (localStorage.getItem('tghilgen04_pending_local_sync_v1') === '1') {
            await syncSnapshotToCloudSilently(latestStateRef.current, { forceAll: true });
          }
        } catch {}
        showToast('✓ Google-Admin verbunden! Alle Änderungen & Login-Anfragen sind jetzt weltweit live.');
      } else {
        setCloudPublishWarning({ email: effectiveEmail });
        showToast(
          `⚠️ Das gewählte Google-Konto (${effectiveEmail || 'Unbekannt'}) hat keine Admin-Rechte. Bitte ${BOOTSTRAPPED_ADMIN_EMAIL} auswählen.`
        );
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const lower = msg.toLowerCase();
      if (msg.includes('auth-redirect-started')) {
        return;
      }
      if (lower.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'diese Domain';
        showToast(
          `⚠️ Domain „${host}“ ist in Firebase noch nicht freigegeben! Firebase Console → Authentication → Settings → Autorisierte Domains hinzufügen.`
        );
      } else if (lower.includes('popup-blocked') || lower.includes('operation-not-supported')) {
        showToast('⚠️ Popup vom Browser blockiert. Bitte Popups erlauben oder App direkt im Browser-Tab öffnen.');
      } else if (lower.includes('network-request-failed')) {
        showToast('⚠️ Netzwerkfehler bei der Google-Anmeldung. Bitte Internetverbindung prüfen.');
      } else if (lower.includes('operation-not-allowed')) {
        showToast('⚠️ Google-Anmeldung ist in Firebase Authentication nicht aktiviert.');
      } else if (lower.includes('popup-timeout')) {
        showToast('⚠️ Google-Anmeldung hat zu lange gedauert. Bitte erneut versuchen.');
      } else if (!lower.includes('popup-closed-by-user') && !lower.includes('cancelled-popup-request')) {
        showToast(`⚠️ Google-Anmeldung fehlgeschlagen (${msg.slice(0, 80)}).`);
      }
    } finally {
      setIsConnectingFirebaseAdmin(false);
    }
  };

  const handleSwitchGoogleAndPublish = async () => {
    try {
      const user = await switchGoogleAccount();
      const effectiveEmail = getUserEffectiveEmail(user) || user.email || null;
      setGoogleAuthEmail(effectiveEmail);
      const adminFlag = await checkIsFirebaseAdmin(user);
      setIsFirebaseAdmin(adminFlag);
      if (adminFlag) {
        setCloudPublishWarning(null);
        setRemotePendingLoginSignalAtMs(null);
        await handlePublishToCloud();
      } else {
        setCloudPublishWarning({ email: effectiveEmail });
        showToast(
          `⚠️ Das gewählte Google-Konto (${effectiveEmail || 'Unbekannt'}) hat keine Admin-Rechte. Bitte ${BOOTSTRAPPED_ADMIN_EMAIL} auswählen.`
        );
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const lower = msg.toLowerCase();
      if (msg.includes('auth-redirect-started')) {
        return;
      }
      if (lower.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'diese Domain';
        showToast(
          `⚠️ Domain „${host}“ ist in Firebase noch nicht freigegeben! Firebase Console → Authentication → Settings → Autorisierte Domains hinzufügen.`
        );
      } else if (lower.includes('popup-blocked') || lower.includes('operation-not-supported')) {
        showToast('⚠️ Popup vom Browser blockiert. Bitte Popups erlauben oder App direkt im Browser-Tab öffnen.');
      } else if (lower.includes('network-request-failed')) {
        showToast('⚠️ Netzwerkfehler bei der Google-Anmeldung. Bitte Internetverbindung prüfen.');
      } else if (!lower.includes('popup-closed-by-user') && !lower.includes('cancelled-popup-request')) {
        showToast(`⚠️ Google-Kontowechsel fehlgeschlagen (${msg.slice(0, 80)}).`);
      }
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 3500);
  };

  // Auth handler
  const handleLogin = (
    user: string,
    role: UserRole,
    meta?: {
      accountId?: string;
      accountType?: MemberAccountType;
      linkedPlayerId?: string;
    }
  ) => {
    const prevUser = latestStateRef.current.currentUsername;
    latestStateRef.current.currentUsername = user;
    latestStateRef.current.userRole = role;
    setCurrentUsername(user);
    setUserRole(role);

    const nextSession: AccountSessionMeta =
      role === 'mitglied' || meta?.accountId
        ? {
            accountId: meta?.accountId,
            accountType:
              meta?.accountType ||
              (role === 'trainer' ? 'trainer' : role === 'kasse' || role === 'kassenwart' ? 'kasse' : 'spieler'),
            linkedPlayerId: meta?.linkedPlayerId,
          }
        : {};
    accountSessionRef.current = nextSession;
    setAccountSession(nextSession);

    // Persist immediately in both localStorage & IndexedDB (only manual Abmelden sets manualLogout = true)
    persistAuthSessionToStorage(role, user, nextSession, role === 'guest');
    if (role !== 'guest') {
      setLoginConfirmedPopup(null);
      setLoginModalPrefillUsername(null);
      setIsPushBannerMinimized(false);
    }
    if (role === 'admin' || role === 'admin2') {
      setDismissedAdminReqIds([]);
      void fetchMemberAccountsFromServer(true);
    }
    try {
      if (typeof window !== 'undefined' && window.location.search) {
        const url = new URL(window.location.href);
        if (url.searchParams.has('invite') || url.searchParams.has('guest') || url.searchParams.has('role')) {
          url.searchParams.delete('invite');
          url.searchParams.delete('guest');
          url.searchParams.delete('role');
          window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        }
      }
    } catch {
      // ignored
    }

    if (meta?.accountId) {
      const nowMs = Date.now();
      setMemberAccounts((prev) => {
        const next = prev.map((a) =>
          a.id === meta.accountId
            ? { ...a, lastLoginMs: nowMs, loginCount: (a.loginCount || 0) + 1 }
            : a
        );
        latestStateRef.current.memberAccounts = next;
        return next;
      });
      apiFetch('/api/accounts/login-hit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: meta.accountId }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.ok && Array.isArray(data.accounts)) {
            setMemberAccounts((prev) => {
              const merged = mergeMemberAccountsList(prev, data.accounts as MemberAccount[]);
              latestStateRef.current.memberAccounts = merged;
              return merged;
            });
          }
        })
        .catch(() => {});
    }

    const derivedType: VisitorLogEntry['accountType'] =
      role === 'admin' || role === 'admin2'
        ? 'admin'
        : role === 'trainer'
        ? 'trainer'
        : role === 'kasse' || role === 'kassenwart'
        ? 'kasse'
        : role === 'mitglied'
        ? meta?.accountType || 'spieler'
        : 'guest';

    const roleName =
      role === 'admin'
        ? 'Admin (Vollzugriff)'
        : role === 'kasse' || role === 'kassenwart'
        ? 'Kassenwart (Alle Mitglieder-Rechte + Kasse & Beiträge)'
        : role === 'trainer'
        ? 'Trainer (Kader, Wäsche, Termine & Info)'
        : role === 'mitglied'
        ? derivedType === 'eltern'
          ? 'Eltern (Freigegebener Zugang)'
          : 'Spieler (Freigegebener Zugang)'
        : 'Gast (Nur Lesezugriff)';

    const nextLog = appendActivityLog(
      'Login',
      role === 'guest'
        ? `Abgemeldet (${prevUser} → Gast · Nur Lesezugriff)`
        : `Erfolgreich angemeldet als ${user} (${roleName})`,
      { name: role === 'guest' ? prevUser || user : user, role }
    );
    scheduleAutoCloudSync({ currentUsername: user, userRole: role, activityLog: nextLog });
    if (role !== 'admin' && role !== 'admin2') {
      void trackDeviceVisit(role !== 'guest', {
        username: user,
        role,
        accountId: nextSession.accountId,
        accountType: derivedType,
        linkedPlayerId: nextSession.linkedPlayerId,
        visitedPage: TAB_PAGE_LABELS[activeTab] || 'Übersicht',
      });
    }
    showToast(
      role === 'guest'
        ? 'Abgemeldet · Modus: Gast (Nur Lesezugriff)'
        : `Erfolgreich angemeldet als ${user} (${roleName})`
    );
  };

  // Player & Parent Registration (Requires Admin approval via "Freigeben")
  const handleRegisterMemberAccount = async (payload: {
    username: string;
    displayName: string;
    accountType: MemberAccountType;
    linkedPlayerId?: string;
    linkedPlayerName?: string;
    password: string;
  }): Promise<{ ok: boolean; error?: string; warning?: string }> => {
    const cleanUser = payload.username.trim();
    const cleanDisplay = payload.displayName.trim();
    const cleanPass = payload.password.trim();
    if (cleanUser.length < 3 || !cleanDisplay || cleanPass.length < 4) {
      return {
        ok: false,
        error: 'Bitte Benutzername (mind. 3 Zeichen), Name und Passwort (mind. 4 Zeichen) angeben.',
      };
    }

    const reserved = [
      'admin',
      'nihat',
      'n.gökler',
      'n.goekler',
      'kasse',
      'kassenwart',
      'trainer',
      'gast',
      'mitglied',
    ];
    if (reserved.includes(cleanUser.toLowerCase())) {
      return { ok: false, error: 'Dieser Benutzername ist reserviert.' };
    }

    try {
      await Promise.race([
        fetchMemberAccountsFromServer(false),
        new Promise<void>((r) => setTimeout(r, 900)),
      ]);
    } catch {
      // Ignore quick pre-check timeout
    }

    const existingSameUser = latestStateRef.current.memberAccounts.find(
      (a) => a.username.trim().toLowerCase() === cleanUser.toLowerCase()
    );
    if (existingSameUser && existingSameUser.status === 'approved') {
      return { ok: false, error: 'Dieser Benutzername existiert bereits.' };
    }

    const passwordHash = await hashMemberPassword(cleanUser, cleanPass);
    const accType = normalizeMemberAccountType(payload.accountType);
    const clientRequestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    let createdAccount: MemberAccount | null = null;
    let savedOnExpress = false;
    let serverForwardedToCloud = false;

    const expressController = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const expressTimer = expressController ? setTimeout(() => expressController.abort(), 4500) : null;
    try {
      const res = await apiFetch('/api/accounts/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        ...(expressController ? { signal: expressController.signal } : {}),
        body: JSON.stringify({
          username: cleanUser,
          displayName: cleanDisplay,
          accountType: accType,
          linkedPlayerId: payload.linkedPlayerId,
          linkedPlayerName: payload.linkedPlayerName,
          passwordHash,
          plainPassword: cleanPass,
          requestId: clientRequestId,
        }),
      });
      if (!isJsonApiResponse(res)) {
        throw new Error('api-relay-unavailable');
      }
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.account) {
        return { ok: false, error: data?.error || 'Registrierung fehlgeschlagen.' };
      }
      createdAccount = data.account as MemberAccount;
      savedOnExpress = true;
      serverForwardedToCloud = Boolean(data.cloudForwarded);
    } catch {
      const nowMs = Date.now();
      createdAccount = {
        id:
          existingSameUser && existingSameUser.status === 'pending'
            ? existingSameUser.id
            : `acc-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
        username: cleanUser,
        displayName: cleanDisplay,
        accountType: accType,
        linkedPlayerId: payload.linkedPlayerId,
        linkedPlayerName: payload.linkedPlayerName,
        passwordHash,
        status: 'pending',
        createdAtMs: nowMs,
        loginCount: existingSameUser?.loginCount || 0,
      };
    } finally {
      if (expressTimer) clearTimeout(expressTimer);
    }

    deletedMemberAccountIdsRef.current.delete(createdAccount.id);

    const nextAccounts = mergeMemberAccountsList(latestStateRef.current.memberAccounts, [
      createdAccount,
    ]);
    latestStateRef.current.memberAccounts = nextAccounts;
    safeSetItem('tghilgen04_member_accounts_v1', JSON.stringify(nextAccounts));
    setMemberAccounts(nextAccounts);

    const newSecret: MemberCredentialSecret = {
      accountId: createdAccount.id,
      username: cleanUser,
      plainPassword: cleanPass,
      updatedAtMs: createdAccount.createdAtMs || Date.now(),
      changedByMember: false,
    };
    const nextCreds = mergeMemberCredentialsMap(memberCredentialsRef.current, [newSecret]);
    memberCredentialsRef.current = nextCreds;
    latestStateRef.current.memberCredentials = nextCreds;
    safeSetItem('tghilgen04_admin_member_creds_v1', JSON.stringify(nextCreds));
    setMemberCredentials(nextCreds);
    broadcastAccountsSync('register');

    // Track this pending request locally so requester receives mini "Login Bestätigung" popup when approved
    try {
      const prevPending = safeJsonParse<StoredPendingLoginRequest[]>(
        'tghilgen04_my_pending_requests_v1',
        []
      );
      const nextPending: StoredPendingLoginRequest[] = [
        {
          id: createdAccount.id,
          username: cleanUser,
          displayName: cleanDisplay,
          accountType: accType,
          requestedAtMs: createdAccount.createdAtMs || Date.now(),
        },
        ...prevPending.filter((r) => r.id !== createdAccount!.id),
      ].slice(0, 10);
      safeSetItem('tghilgen04_my_pending_requests_v1', JSON.stringify(nextPending));
    } catch {
      // ignored
    }

    // Submit directly to Firestore /member_requests only if Express server didn't already confirm Cloud relay
    const buildRequestDocPayload = (overrideId?: string): MemberRequestDoc => ({
      id: overrideId || `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      requestType: 'register',
      targetAccountId: createdAccount!.id,
      username: cleanUser,
      displayName: cleanDisplay,
      accountType: accType,
      linkedPlayerId: payload.linkedPlayerId,
      linkedPlayerName: payload.linkedPlayerName,
      passwordHash,
      plainPassword: cleanPass,
      status: 'pending',
      createdAtMs: createdAccount!.createdAtMs || Date.now(),
    });
    let cloudSubmitted = serverForwardedToCloud;
    if (!cloudSubmitted) {
      cloudSubmitted = await submitMemberRequestToCloud(buildRequestDocPayload(clientRequestId));
    }
    if (!cloudSubmitted) {
      await new Promise((r) => setTimeout(r, 350));
      cloudSubmitted = await submitMemberRequestToCloud(buildRequestDocPayload());
    }
    if (!serverForwardedToCloud) {
      void pingLoginSignalInCloud();
    }

    const nextLog = appendActivityLog(
      'Login',
      `Neue Zugangsanfrage gestellt: ${cleanDisplay} (${formatMemberAccountTypeLabel(accType)})`
    );
    scheduleAutoCloudSync({
      memberAccounts: nextAccounts,
      memberCredentials: nextCreds,
      activityLog: nextLog,
    });
    if (!cloudSubmitted && !savedOnExpress) {
      return {
        ok: false,
        error: 'Anfrage konnte weder an den Server noch in die Cloud gesendet werden. Bitte Internet prüfen.',
      };
    }
    if (!cloudSubmitted) {
      showToast('⚠️ Anfrage am Server gespeichert, Cloud-Versand an Admin verzögert.');
      return {
        ok: true,
        warning:
          'Hinweis: Die Cloud-Übermittlung war vorübergehend nicht erreichbar. Falls der Admin deine Anfrage nicht sofort sieht, bitte kurz Bescheid geben.',
      };
    }
    showToast('✓ Login-Anfrage an Admin gesendet! Nach Freigabe erscheint hier die Login Bestätigung.');
    return { ok: true };
  };

  const applySelfServiceMemberPasswordUpdate = async (
    target: MemberAccount,
    cleanNew: string
  ): Promise<void> => {
    const nowMs = Date.now();
    const newHash = await hashMemberPassword(target.username, cleanNew);
    const nextAccounts = latestStateRef.current.memberAccounts.map((a) =>
      a.id === target.id ? { ...a, passwordHash: newHash, passwordUpdatedAtMs: nowMs } : a
    );
    latestStateRef.current.memberAccounts = nextAccounts;
    safeSetItem('tghilgen04_member_accounts_v1', JSON.stringify(nextAccounts));
    setMemberAccounts(nextAccounts);

    const updatedSecret: MemberCredentialSecret = {
      accountId: target.id,
      username: target.username,
      plainPassword: cleanNew,
      updatedAtMs: nowMs,
      changedByMember: true,
    };
    const nextCreds = mergeMemberCredentialsMap(memberCredentialsRef.current, [updatedSecret]);
    memberCredentialsRef.current = nextCreds;
    latestStateRef.current.memberCredentials = nextCreds;
    safeSetItem('tghilgen04_admin_member_creds_v1', JSON.stringify(nextCreds));
    setMemberCredentials(nextCreds);
    broadcastAccountsSync('password_change');

    const pwRequestId = `pw-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
    let pwServerCloudOk = false;
    try {
      const pwRes = await apiFetch('/api/accounts/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: target.id,
          username: target.username,
          displayName: target.displayName,
          accountType: target.accountType,
          linkedPlayerId: target.linkedPlayerId,
          linkedPlayerName: target.linkedPlayerName,
          passwordHash: newHash,
          plainPassword: cleanNew,
          requestId: pwRequestId,
        }),
      });
      if (pwRes.ok) {
        const pwData = await pwRes.json().catch(() => null);
        pwServerCloudOk = Boolean(pwData?.cloudForwarded);
      }
    } catch {
      // Ignore transient Express error; Cloud & local persistence updated
    }

    void syncMemberAccountsToServer(nextAccounts, 'merge');
    void syncMemberSecretsToServer([updatedSecret]);

    if (!pwServerCloudOk) {
      const pwRequest: MemberRequestDoc = {
        id: pwRequestId,
        requestType: 'password_change',
        targetAccountId: target.id,
        username: target.username,
        displayName: target.displayName,
        accountType: target.accountType,
        passwordHash: newHash,
        plainPassword: cleanNew,
        status: 'pending',
        createdAtMs: nowMs,
      };
      let pwCloudOk = await submitMemberRequestToCloud(pwRequest);
      if (!pwCloudOk) {
        await new Promise((r) => setTimeout(r, 350));
        pwCloudOk = await submitMemberRequestToCloud({
          ...pwRequest,
          id: `pw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        });
      }
      void pingLoginSignalInCloud();
    }

    const nextLog = appendActivityLog(
      'Login',
      `Passwort selbst geändert: ${target.displayName} (${target.username})`
    );
    scheduleAutoCloudSync({
      memberAccounts: nextAccounts,
      memberCredentials: nextCreds,
      activityLog: nextLog,
    });
    showToast('🔑 Dein neues Passwort wurde gespeichert!');
  };

  // Logged-in personal member/trainer/kasse changes their own password (visible to Admin under Freigaben)
  const handleChangeOwnMemberPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const sess = accountSessionRef.current;
    if (latestStateRef.current.userRole === 'guest' || !sess.accountId) {
      return { ok: false, error: 'Kein aktiver Mitglieder-Login gefunden.' };
    }
    let target = latestStateRef.current.memberAccounts.find((a) => a.id === sess.accountId);
    if (!target) {
      try {
        await fetchMemberAccountsFromServer(true);
        target = latestStateRef.current.memberAccounts.find((a) => a.id === sess.accountId);
      } catch {
        // Ignore refresh error
      }
    }
    if (!target) {
      return { ok: false, error: 'Konto nicht gefunden.' };
    }
    const cleanCurrent = currentPassword.trim();
    const cleanNew = newPassword.trim();
    if (cleanNew.length < 4) {
      return { ok: false, error: 'Das neue Passwort muss mindestens 4 Zeichen lang sein.' };
    }
    const verified = await verifyMemberCredentials(
      target.username,
      cleanCurrent,
      latestStateRef.current.memberAccounts
    );
    if (!verified.ok || !verified.account) {
      return { ok: false, error: 'Aktuelles Passwort ist nicht korrekt.' };
    }

    await applySelfServiceMemberPasswordUpdate(verified.account, cleanNew);
    return { ok: true };
  };

  // Personal member changes their own password even before signing in by verifying username + current password
  const handleChangeMemberPasswordByCredentials = async (
    username: string,
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanUser = username.trim();
    const cleanCurrent = currentPassword.trim();
    const cleanNew = newPassword.trim();
    if (!cleanUser || !cleanCurrent) {
      return { ok: false, error: 'Bitte Benutzername und aktuelles Passwort eingeben.' };
    }
    if (cleanNew.length < 4) {
      return { ok: false, error: 'Das neue Passwort muss mindestens 4 Zeichen lang sein.' };
    }

    const reserved = ['admin', 'nihat', 'n.gökler', 'n.goekler', 'kasse', 'kassenwart', 'trainer', 'gast'];
    if (reserved.includes(cleanUser.toLowerCase())) {
      return {
        ok: false,
        error: 'Team-Rollen (Admin, Trainer, Kasse) werden über die Admin-Verwaltung geändert.',
      };
    }

    try {
      await Promise.race([
        fetchMemberAccountsFromServer(true),
        new Promise<void>((r) => setTimeout(r, 1800)),
      ]);
    } catch {
      // Ignore quick refresh error
    }

    const verified = await verifyMemberCredentials(
      cleanUser,
      cleanCurrent,
      latestStateRef.current.memberAccounts
    );
    if (!verified.ok) {
      if (verified.status === 'blocked') {
        return { ok: false, error: 'Dieses Konto ist aktuell gesperrt.' };
      }
      if (verified.status === 'pending') {
        return {
          ok: false,
          error: 'Dieses Konto wartet noch auf Freigabe durch den Admin.',
        };
      }
      return { ok: false, error: 'Benutzername oder aktuelles Passwort stimmt nicht.' };
    }
    if (!verified.account) {
      return { ok: false, error: 'Konto konnte nicht geladen werden.' };
    }

    await applySelfServiceMemberPasswordUpdate(verified.account, cleanNew);
    return { ok: true };
  };

  // Admin directly creates an immediately approved Spieler/Eltern account
  const handleAdminCreateMemberAccount = async (payload: {
    username: string;
    displayName: string;
    accountType: MemberAccountType;
    linkedPlayerId?: string;
    linkedPlayerName?: string;
    password: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (userRole !== 'admin' && userRole !== 'admin2') {
      return { ok: false, error: 'Nur Admin darf Zugänge direkt anlegen.' };
    }
    const cleanUser = payload.username.trim();
    const cleanDisplay = payload.displayName.trim();
    const cleanPass = payload.password.trim();
    if (cleanUser.length < 3 || !cleanDisplay || cleanPass.length < 4) {
      return {
        ok: false,
        error: 'Bitte Benutzername (mind. 3 Zeichen), Name und Passwort (mind. 4 Zeichen) angeben.',
      };
    }
    if (
      latestStateRef.current.memberAccounts.some(
        (a) => a.username.trim().toLowerCase() === cleanUser.toLowerCase()
      )
    ) {
      return { ok: false, error: 'Dieser Benutzername existiert bereits.' };
    }

    const passwordHash = await hashMemberPassword(cleanUser, cleanPass);
    const accType = normalizeMemberAccountType(payload.accountType);
    const nowMs = Date.now();
    const created: MemberAccount = {
      id: `acc-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
      username: cleanUser,
      displayName: cleanDisplay,
      accountType: accType,
      linkedPlayerId: payload.linkedPlayerId,
      linkedPlayerName: payload.linkedPlayerName,
      passwordHash,
      status: 'approved',
      createdAtMs: nowMs,
      approvedAtMs: nowMs,
      approvedBy: currentUsername,
      loginCount: 0,
    };
    const nextAccounts = [created, ...latestStateRef.current.memberAccounts];
    latestStateRef.current.memberAccounts = nextAccounts;
    setMemberAccounts(nextAccounts);

    const newSecret: MemberCredentialSecret = {
      accountId: created.id,
      username: cleanUser,
      plainPassword: cleanPass,
      updatedAtMs: nowMs,
      changedByMember: false,
    };
    const nextCreds = mergeMemberCredentialsMap(memberCredentialsRef.current, [newSecret]);
    memberCredentialsRef.current = nextCreds;
    latestStateRef.current.memberCredentials = nextCreds;
    setMemberCredentials(nextCreds);

    void syncMemberAccountsToServer(nextAccounts, 'admin-full');
    void syncMemberSecretsToServer([newSecret]);
    if (auth.currentUser?.emailVerified) {
      void publishMemberAccountsSectionToCloud(nextAccounts, currentUsername, localPublishIdsRef);
      void publishMemberCredentialsToCloud(Object.values(nextCreds));
    }
    const nextLog = appendActivityLog(
      'Login',
      `Mitglieder-Login angelegt & freigegeben: ${cleanDisplay} (${cleanUser})`
    );
    scheduleAutoCloudSync({
      memberAccounts: nextAccounts,
      memberCredentials: nextCreds,
      activityLog: nextLog,
    });
    showToast(`✓ Login für ${cleanDisplay} erstellt & freigegeben!`);
    return { ok: true };
  };

  const handleApproveMemberAccount = async (accountId: string) => {
    if (userRole !== 'admin' && userRole !== 'admin2') {
      showToast('Nur Admin darf Zugänge freigeben.');
      return;
    }
    const nowMs = Date.now();
    const target = latestStateRef.current.memberAccounts.find((a) => a.id === accountId);
    const nextAccounts = latestStateRef.current.memberAccounts.map((a) =>
      a.id === accountId
        ? { ...a, status: 'approved' as const, approvedAtMs: nowMs, approvedBy: currentUsername }
        : a
    );
    latestStateRef.current.memberAccounts = nextAccounts;
    safeSetItem('tghilgen04_member_accounts_v1', JSON.stringify(nextAccounts));
    setMemberAccounts(nextAccounts);
    void syncMemberAccountsToServer(nextAccounts, 'admin-full');
    cleanupCloudRequestsForAccount(accountId);
    broadcastAccountsSync('approve');
    const nextLog = appendActivityLog(
      'Login',
      `Zugang freigegeben: ${target?.displayName || accountId} (${target?.username || ''})`
    );
    const updatedSnap = {
      ...latestStateRef.current,
      memberAccounts: nextAccounts,
      memberCredentials: memberCredentialsRef.current,
      activityLog: nextLog,
    };
    latestStateRef.current = updatedSnap;
    scheduleAutoCloudSync({
      memberAccounts: nextAccounts,
      memberCredentials: memberCredentialsRef.current,
      activityLog: nextLog,
    });

    const serverSyncPromise = syncMemberAccountsToServer(nextAccounts, 'admin-full');
    if (auth.currentUser?.emailVerified) {
      const [cloudRes] = await Promise.all([
        publishMemberAccountsSectionToCloud(
          nextAccounts,
          currentUsername,
          localPublishIdsRef
        ),
        serverSyncPromise,
      ]);
      if (Object.keys(memberCredentialsRef.current || {}).length > 0) {
        void publishMemberCredentialsToCloud(Object.values(memberCredentialsRef.current));
      }
      if (cloudRes.ok) {
        showToast(`✓ "${target?.displayName || 'Mitglied'}" freigegeben & Login Bestätigung live gesendet!`);
      } else {
        showToast(`✓ Lokal freigegeben – Cloud-Sync fehlgeschlagen (${cloudRes.error || 'Prüfen'}). Bitte erneut versuchen.`);
      }
    } else {
      await serverSyncPromise;
      showToast(
        `✓ "${target?.displayName || 'Mitglied'}" freigegeben! Für Bestätigung über geteilte URLs bitte oben "Google-Admin verbinden" nutzen.`
      );
    }
  };

  const handleBlockMemberAccount = (accountId: string) => {
    if (userRole !== 'admin' && userRole !== 'admin2') {
      showToast('Nur Admin darf Zugänge sperren.');
      return;
    }
    const target = latestStateRef.current.memberAccounts.find((a) => a.id === accountId);
    const nextAccounts = latestStateRef.current.memberAccounts.map((a) =>
      a.id === accountId ? { ...a, status: 'blocked' as const } : a
    );
    latestStateRef.current.memberAccounts = nextAccounts;
    safeSetItem('tghilgen04_member_accounts_v1', JSON.stringify(nextAccounts));
    setMemberAccounts(nextAccounts);
    void syncMemberAccountsToServer(nextAccounts, 'admin-full');
    cleanupCloudRequestsForAccount(accountId);
    if (auth.currentUser?.emailVerified) {
      void publishMemberAccountsSectionToCloud(nextAccounts, currentUsername, localPublishIdsRef);
    }
    broadcastAccountsSync('block');
    const nextLog = appendActivityLog(
      'Login',
      `Zugang gesperrt: ${target?.displayName || accountId}`
    );
    scheduleAutoCloudSync({
      memberAccounts: nextAccounts,
      memberCredentials: memberCredentialsRef.current,
      activityLog: nextLog,
    });
    showToast(`🚫 Zugang für "${target?.displayName || 'Mitglied'}" gesperrt.`);
  };

  const handleResetMemberPassword = async (accountId: string, newPassword: string) => {
    if (userRole !== 'admin' && userRole !== 'admin2') {
      showToast('Nur Admin darf Passwörter zurücksetzen.');
      return;
    }
    const cleanPass = newPassword.trim();
    if (cleanPass.length < 4) {
      showToast('Passwort muss mindestens 4 Zeichen lang sein.');
      return;
    }
    const target = latestStateRef.current.memberAccounts.find((a) => a.id === accountId);
    if (!target) {
      showToast('Konto nicht gefunden.');
      return;
    }
    const nowMs = Date.now();
    const newHash = await hashMemberPassword(target.username, cleanPass);
    const nextAccounts = latestStateRef.current.memberAccounts.map((a) =>
      a.id === accountId ? { ...a, passwordHash: newHash, passwordUpdatedAtMs: nowMs } : a
    );
    latestStateRef.current.memberAccounts = nextAccounts;
    setMemberAccounts(nextAccounts);

    const updatedSecret: MemberCredentialSecret = {
      accountId: target.id,
      username: target.username,
      plainPassword: cleanPass,
      updatedAtMs: nowMs,
      changedByMember: false,
    };
    const nextCreds = mergeMemberCredentialsMap(memberCredentialsRef.current, [updatedSecret]);
    memberCredentialsRef.current = nextCreds;
    latestStateRef.current.memberCredentials = nextCreds;
    setMemberCredentials(nextCreds);

    void syncMemberAccountsToServer(nextAccounts, 'admin-full');
    void syncMemberSecretsToServer([updatedSecret]);
    if (auth.currentUser?.emailVerified) {
      void publishMemberAccountsSectionToCloud(nextAccounts, currentUsername, localPublishIdsRef);
      void publishMemberCredentialsToCloud(Object.values(nextCreds));
    }
    const nextLog = appendActivityLog(
      'Login',
      `Passwort zurückgesetzt für ${target?.displayName || accountId}`
    );
    scheduleAutoCloudSync({
      memberAccounts: nextAccounts,
      memberCredentials: nextCreds,
      activityLog: nextLog,
    });
    showToast(`🔑 Neues Passwort für "${target?.displayName || 'Mitglied'}" gespeichert!`);
  };

  const handleDeleteMemberAccount = (accountId: string) => {
    if (userRole !== 'admin' && userRole !== 'admin2') {
      showToast('Nur Admin darf Zugänge löschen.');
      return;
    }
    const target = latestStateRef.current.memberAccounts.find((a) => a.id === accountId);
    deletedMemberAccountIdsRef.current.add(accountId);
    safeSetItem(
      'tghilgen04_deleted_member_account_ids_v1',
      JSON.stringify(Array.from(deletedMemberAccountIdsRef.current).slice(-200))
    );
    const nextAccounts = latestStateRef.current.memberAccounts.filter((a) => a.id !== accountId);
    latestStateRef.current.memberAccounts = nextAccounts;
    setMemberAccounts(nextAccounts);

    const nextCreds = { ...memberCredentialsRef.current };
    delete nextCreds[accountId];
    memberCredentialsRef.current = nextCreds;
    latestStateRef.current.memberCredentials = nextCreds;
    setMemberCredentials(nextCreds);

    void syncMemberAccountsToServer(nextAccounts, 'admin-full', [accountId]);
    cleanupCloudRequestsForAccount(accountId);
    if (auth.currentUser?.emailVerified) {
      void publishMemberAccountsSectionToCloud(nextAccounts, currentUsername, localPublishIdsRef);
      void publishMemberCredentialsToCloud(Object.values(nextCreds));
    }
    broadcastAccountsSync('delete');
    const nextLog = appendActivityLog(
      'Login',
      `Zugang gelöscht: ${target?.displayName || accountId}`
    );
    scheduleAutoCloudSync({
      memberAccounts: nextAccounts,
      memberCredentials: nextCreds,
      activityLog: nextLog,
    });
    showToast('Mitglieder-Login gelöscht.');
  };

  const handleClearActivityLog = () => {
    if (userRole !== 'admin') {
      showToast('Nur Admin darf das Protokoll leeren.');
      return;
    }
    latestStateRef.current.activityLog = [];
    setActivityLog([]);
    scheduleAutoCloudSync({ activityLog: [] });
    showToast('Änderungsprotokoll geleert.');
  };

  const handleUpdateRolePassword = async (
    role: ManagedCredentialRole,
    newPassword: string
  ) => {
    if (userRole !== 'admin') {
      showToast('Nur Admin darf Passwörter ändern.');
      return;
    }
    const cleanPassword = newPassword.trim();
    if (cleanPassword.length < 3) {
      showToast('Passwort muss mindestens 3 Zeichen lang sein.');
      return;
    }
    const nextPasswords: RolePasswords = {
      ...latestStateRef.current.rolePasswords,
      [role]: cleanPassword,
    };
    const nextHashes = await computeRolePasswordHashes(nextPasswords);
    latestStateRef.current.rolePasswords = nextPasswords;
    latestStateRef.current.rolePasswordHashes = nextHashes;
    setRolePasswords(nextPasswords);
    setRolePasswordHashes(nextHashes);

    const roleLabel =
      role === 'admin' ? 'Admin' : role === 'kasse' ? 'Kassenwart' : 'Trainer';
    const nextLog = appendActivityLog('Login', `Passwort für ${roleLabel} geändert`);
    scheduleAutoCloudSync({
      rolePasswords: nextPasswords,
      rolePasswordHashes: nextHashes,
      activityLog: nextLog,
    });
    showToast(`🔑 Passwort für ${roleLabel} aktualisiert & gespeichert!`);
  };

  const buildSyncedNominationsFromTaktik = (config: TaktikBoardConfig): MatchNomination[] | null => {
    const validIds = new Set(latestStateRef.current.players.map((p) => p.id));
    const startIds: string[] = [];
    const seenStart = new Set<string>();
    for (const pos of config.positions || []) {
      const pid = pos.assignedPlayerId;
      if (pid && validIds.has(pid) && !seenStart.has(pid)) {
        seenStart.add(pid);
        startIds.push(pid);
        if (startIds.length >= 11) break;
      }
    }
    const subIds: string[] = [];
    const seenSub = new Set<string>();
    for (const pid of config.substitutePlayerIds || []) {
      if (pid && validIds.has(pid) && !seenStart.has(pid) && !seenSub.has(pid)) {
        seenSub.add(pid);
        subIds.push(pid);
        if (subIds.length >= 5) break;
      }
    }

    // Only auto-sync when at least one player is planned on the Taktiktafel
    if (startIds.length === 0 && subIds.length === 0) {
      return null;
    }

    const matchEvents = latestStateRef.current.events
      .filter((e) => e.type === 'spiel' || e.type === 'turnier')
      .sort((a, b) => {
        const d = a.date.localeCompare(b.date);
        if (d !== 0) return d;
        return (a.time || '').localeCompare(b.time || '');
      });
    if (matchEvents.length === 0) return null;

    const todayStr = new Date().toLocaleDateString('en-CA');
    const targetMatch =
      matchEvents.find((e) => !e.isCompleted && e.date >= todayStr) ||
      matchEvents.find((e) => !e.isCompleted) ||
      matchEvents[0];
    if (!targetMatch) return null;

    const baseNominations = latestStateRef.current.nominations;
    const existingIdx = baseNominations.findIndex((n) => n.eventId === targetMatch.id);
    const existing = existingIdx >= 0 ? baseNominations[existingIdx] : null;
    const syncedNom: MatchNomination = {
      eventId: targetMatch.id,
      matchTitle: existing?.matchTitle || targetMatch.title,
      matchDate: existing?.matchDate || targetMatch.date,
      opponent: existing?.opponent || targetMatch.opponent || targetMatch.title,
      startingElevenIds: startIds,
      substituteIds: subIds,
      status: existing?.status || 'Entwurf',
      notes: existing?.notes || 'Offizieller Spieltagskader TG Hilgen 04 C1.',
      ...(existing?.publishedAt ? { publishedAt: existing.publishedAt } : {}),
    };

    if (existingIdx >= 0) {
      const copy = [...baseNominations];
      copy[existingIdx] = syncedNom;
      return copy;
    }
    return [syncedNom, ...baseNominations];
  };

  const handleUpdateTaktik = (config: TaktikBoardConfig) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') return;
    const prevTaktik = latestStateRef.current.taktikConfig;
    const enriched: TaktikBoardConfig = {
      ...config,
      ...(config.standardPositions && config.standardFormationKey
        ? {
            standardFormationKey: config.standardFormationKey,
            standardPositions: config.standardPositions,
          }
        : prevTaktik?.standardPositions && prevTaktik?.standardFormationKey
        ? {
            standardFormationKey: prevTaktik.standardFormationKey,
            standardPositions: prevTaktik.standardPositions,
          }
        : {}),
      updatedBy: currentUsername,
      updatedAt: new Date().toISOString(),
    };
    latestStateRef.current.taktikConfig = enriched;
    setTaktikConfig(enriched);

    const syncedNominations = buildSyncedNominationsFromTaktik(enriched);
    if (syncedNominations) {
      latestStateRef.current.nominations = syncedNominations;
      setNominations(syncedNominations);
      safeSetItem('tghilgen04_nominations_v4', JSON.stringify(syncedNominations));
      scheduleAutoCloudSync({ taktikConfig: enriched, nominations: syncedNominations });
    } else {
      scheduleAutoCloudSync({ taktikConfig: enriched });
    }
  };

  const handleSaveTaktikAsStart = (config: TaktikBoardConfig) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann die Standard-Taktik speichern.');
      return;
    }
    const enriched: TaktikBoardConfig = {
      ...config,
      standardFormationKey: config.standardFormationKey || config.formationKey,
      standardPositions: config.standardPositions || config.positions,
      updatedBy: currentUsername,
      updatedAt: new Date().toISOString(),
    };
    latestStateRef.current.taktikConfig = enriched;
    setTaktikConfig(enriched);
    const syncedNominations = buildSyncedNominationsFromTaktik(enriched);
    if (syncedNominations) {
      latestStateRef.current.nominations = syncedNominations;
      setNominations(syncedNominations);
      safeSetItem('tghilgen04_nominations_v4', JSON.stringify(syncedNominations));
    }
    const nextLog = appendActivityLog(
      'Taktik',
      `Taktiktafel (${enriched.formationKey}) als neuer Standard gespeichert`
    );
    scheduleAutoCloudSync({
      taktikConfig: enriched,
      ...(syncedNominations ? { nominations: syncedNominations } : {}),
      activityLog: nextLog,
    });
    showToast(`📋 Taktiktafel (${enriched.formationKey}) als neuer Standard gespeichert! ✓`);
  };

  // Bilder-Galerie Handlers (Hochladen, Ändern, Löschen)
  const handleUploadGalleryImages = (
    items: Array<{
      title: string;
      category: GalleryCategory;
      date: string;
      description?: string;
      imageUrl: string;
    }>
  ) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin darf Bilder hochladen.');
      return;
    }
    const now = Date.now();
    const newRecords: GalleryImage[] = items.map((item, idx) => ({
      id: `gal-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      title: item.title,
      category: item.category,
      date: item.date,
      description: item.description,
      imageUrl: item.imageUrl,
      uploadedBy: currentUsername || 'Trainerteam',
      uploadedAtMs: now + idx,
    }));
    const nextGallery = [...newRecords, ...(latestStateRef.current.galleryItems || [])].slice(0, 60);
    latestStateRef.current.galleryItems = nextGallery;
    setGalleryItems(nextGallery);
    const nextLog = appendActivityLog(
      'Galerie',
      newRecords.length === 1
        ? `Bild hochgeladen: "${newRecords[0].title}"`
        : `${newRecords.length} Bilder in Galerie hochgeladen`
    );
    scheduleAutoCloudSync({ galleryItems: nextGallery, activityLog: nextLog });
    showToast(
      newRecords.length === 1
        ? `📸 Bild "${newRecords[0].title}" hochgeladen! ✓`
        : `📸 ${newRecords.length} Bilder in der Galerie gespeichert! ✓`
    );
  };

  const handleReplaceGalleryImageFile = (id: string, newImageUrl: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin darf Bilder ändern.');
      return;
    }
    const base = latestStateRef.current.galleryItems || [];
    const target = base.find((g) => g.id === id);
    const nextGallery = base.map((g) =>
      g.id === id
        ? {
            ...g,
            imageUrl: newImageUrl,
            uploadedBy: currentUsername || g.uploadedBy,
            uploadedAtMs: Date.now(),
          }
        : g
    );
    latestStateRef.current.galleryItems = nextGallery;
    setGalleryItems(nextGallery);
    const nextLog = appendActivityLog(
      'Galerie',
      `Bilddatei ersetzt: "${target?.title || id}"`
    );
    scheduleAutoCloudSync({ galleryItems: nextGallery, activityLog: nextLog });
    showToast(`📸 Foto für "${target?.title || 'Eintrag'}" neu hochgeladen & gespeichert! ✓`);
  };

  const handleUpdateGalleryImage = (
    id: string,
    updates: {
      title: string;
      category: GalleryCategory;
      date: string;
      description?: string;
      imageUrl?: string;
    }
  ) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin darf Bilder ändern.');
      return;
    }
    const base = latestStateRef.current.galleryItems || [];
    const nextGallery = base.map((g) =>
      g.id === id
        ? {
            ...g,
            title: updates.title,
            category: updates.category,
            date: updates.date,
            description: updates.description,
            imageUrl: updates.imageUrl || g.imageUrl,
          }
        : g
    );
    latestStateRef.current.galleryItems = nextGallery;
    setGalleryItems(nextGallery);
    const nextLog = appendActivityLog('Galerie', `Bild bearbeitet: "${updates.title}"`);
    scheduleAutoCloudSync({ galleryItems: nextGallery, activityLog: nextLog });
    showToast(`✏️ Bild "${updates.title}" erfolgreich geändert! ✓`);
  };

  const handleDeleteGalleryImage = (id: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin darf Bilder löschen.');
      return;
    }
    const base = latestStateRef.current.galleryItems || [];
    const target = base.find((g) => g.id === id);
    const nextGallery = base.filter((g) => g.id !== id);
    latestStateRef.current.galleryItems = nextGallery;
    setGalleryItems(nextGallery);
    delete cloudGalleryPhotosMapRef.current[id];
    const nextLog = appendActivityLog('Galerie', `Bild gelöscht: "${target?.title || id}"`);
    scheduleAutoCloudSync({ galleryItems: nextGallery, activityLog: nextLog });
    showToast(`🗑️ Bild "${target?.title || 'Eintrag'}" gelöscht.`);
  };

  // Kasse handlers
  const handleTogglePayment = (playerId: string, monthKey: string) => {
    if (userRole !== 'kasse' && userRole !== 'kassenwart' && userRole !== 'admin') {
      showToast('Kasse ist für Trainer und Gäste schreibgeschützt. Nur Benutzer "Kasse" oder "Admin" darf buchen.');
      return;
    }

    const baseContributions = latestStateRef.current.contributions;
    const targetRec = baseContributions.find((rec) => rec.playerId === playerId);
    const isCurrentlyPaid = !!targetRec?.monthlyStatus?.[monthKey];

    const nextContributions = baseContributions.map((rec) => {
      if (rec.playerId !== playerId) return rec;
      return {
        ...rec,
        monthlyStatus: {
          ...rec.monthlyStatus,
          [monthKey]: !isCurrentlyPaid,
        },
      };
    });
    latestStateRef.current.contributions = nextContributions;
    setContributions(nextContributions);
    const feeLabel = formatFeeLabel(
      resolveMonthlyContributionAmount(latestStateRef.current.clubProfile)
    );
    const playerLabel = targetRec?.playerName || playerId;
    const nextStatusLabel = !isCurrentlyPaid ? 'Bezahlt' : 'Offen';
    const nextLog = appendActivityLog(
      'Kasse',
      `Monatsbeitrag ${monthKey} (${feeLabel}) für ${playerLabel} auf ${nextStatusLabel} gesetzt`
    );
    notifyAdminKasseChange(
      'payment_toggle',
      'Kassenbeitrag geändert',
      `${playerLabel} · ${monthKey} → ${nextStatusLabel} (${feeLabel})`
    );
    scheduleAutoCloudSync({ contributions: nextContributions, activityLog: nextLog }, { immediate: true });
    showToast(`Beitragsstatus (${feeLabel}) aktualisiert · Kassenstand wurde automatisch angepasst! ✓`);
  };

  const handleUpdateMonthlyContributionAmount = (newAmount: number) => {
    if (userRole !== 'admin' && userRole !== 'kasse' && userRole !== 'kassenwart') {
      showToast('Nur Kasse oder Admin darf die Höhe des Monatsbeitrags anpassen.');
      return;
    }
    const cleanAmount = normalizeContributionAmount(newAmount);
    const currentProfile = latestStateRef.current.clubProfile;
    const nextProfile: ClubProfile = {
      ...currentProfile,
      monthlyContributionAmount: cleanAmount,
      monthlyFee: buildMonthlyFeeDescription(cleanAmount, currentProfile.monthlyFee),
    };
    latestStateRef.current.clubProfile = nextProfile;
    setClubProfile(nextProfile);
    safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(nextProfile));
    const feeLabel = formatFeeLabel(cleanAmount);
    const nextLog = appendActivityLog('Kasse', `Monatsbeitrag auf ${feeLabel} angepasst`);
    notifyAdminKasseChange(
      'payment_toggle',
      'Monatsbeitrag angepasst',
      `Neuer Monatsbeitrag: ${feeLabel}`
    );
    scheduleAutoCloudSync(
      {
        clubProfile: nextProfile,
        contributions: latestStateRef.current.contributions,
        activityLog: nextLog,
      },
      { immediate: true }
    );
    void publishTeamStateToExpressRelay(
      { ...latestStateRef.current, clubProfile: nextProfile, activityLog: nextLog },
      { sectionKeys: ['clubProfile', 'contributions', 'activityLog'] }
    );
    showToast(`Monatsbeitrag auf ${feeLabel} angepasst · Kassenstand & Listen aktualisiert! ✓`);
  };

  const handleAddTransaction = (newTx: Omit<KassenTransaction, 'id'>) => {
    if (userRole !== 'kasse' && userRole !== 'kassenwart' && userRole !== 'admin') {
      showToast('Nur Benutzer "Kasse" oder "Admin" darf Kassenbuchungen erfassen.');
      return;
    }
    const tx: KassenTransaction = {
      ...newTx,
      id: `tx-${Date.now()}`,
    };
    const nextTransactions = [tx, ...latestStateRef.current.transactions];
    latestStateRef.current.transactions = nextTransactions;
    setTransactions(nextTransactions);
    const typeLabel = tx.type === 'einnahme' ? 'Einnahme' : 'Ausgabe';
    const amountLabel = `${tx.amount.toFixed(2).replace('.', ',')} €`;
    const nextLog = appendActivityLog(
      'Kasse',
      `${typeLabel} hinzugefügt: "${tx.title}" (${amountLabel})`
    );
    notifyAdminKasseChange(
      'tx_add',
      `Neue ${typeLabel} in Kasse`,
      `"${tx.title}" (${amountLabel})`
    );
    scheduleAutoCloudSync({ transactions: nextTransactions, activityLog: nextLog }, { immediate: true });
    showToast(`Buchung "${tx.title}" erfolgreich verbucht!`);
  };

  const handleEditTransaction = (updatedTx: KassenTransaction) => {
    if (userRole !== 'admin' && userRole !== 'kasse' && userRole !== 'kassenwart') {
      showToast('Nur Kasse oder Admin darf bestehende Einnahmen und Ausgaben ändern.');
      return;
    }
    const nextTransactions = latestStateRef.current.transactions.map((t) =>
      t.id === updatedTx.id ? updatedTx : t
    );
    latestStateRef.current.transactions = nextTransactions;
    setTransactions(nextTransactions);
    const amountLabel = `${updatedTx.amount.toFixed(2).replace('.', ',')} €`;
    const nextLog = appendActivityLog(
      'Kasse',
      `Kassenbuchung korrigiert: "${updatedTx.title}" (${amountLabel})`
    );
    notifyAdminKasseChange(
      'tx_edit',
      'Kassenbuchung geändert',
      `"${updatedTx.title}" (${amountLabel})`
    );
    scheduleAutoCloudSync({ transactions: nextTransactions, activityLog: nextLog }, { immediate: true });
    showToast(`Buchung "${updatedTx.title}" erfolgreich geändert.`);
  };

  const handleDeleteTransaction = (id: string) => {
    if (userRole !== 'admin' && userRole !== 'kasse' && userRole !== 'kassenwart') {
      showToast('Nur Kasse oder Admin darf bestehende Kassenbuchungen löschen.');
      return;
    }
    const targetTx = latestStateRef.current.transactions.find((t) => t.id === id);
    const nextTransactions = latestStateRef.current.transactions.filter((t) => t.id !== id);
    latestStateRef.current.transactions = nextTransactions;
    setTransactions(nextTransactions);
    const nextLog = appendActivityLog(
      'Kasse',
      `Kassenbuchung gelöscht: "${targetTx?.title || id}"`
    );
    notifyAdminKasseChange(
      'tx_delete',
      'Kassenbuchung gelöscht',
      `"${targetTx?.title || id}" entfernt`
    );
    scheduleAutoCloudSync({ transactions: nextTransactions, activityLog: nextLog }, { immediate: true });
    showToast('Kassenbuchung gelöscht.');
  };

  // Officials (Trainer, Co-Trainer, Kassenwart, IBAN/PayPal/Telefon) handlers
  const handleAddOfficial = (newOfficialData: Omit<TeamOfficial, 'id'>) => {
    const canAddAll = userRole === 'admin' || userRole === 'trainer' || userRole === 'admin2';
    const isKasseAddingKasse =
      (userRole === 'kasse' || userRole === 'kassenwart') &&
      newOfficialData.role.toLowerCase().includes('kasse');
    if (!canAddAll && !isKasseAddingKasse) {
      showToast('Keine Berechtigung zum Hinzufügen dieser Rolle.');
      return;
    }
    const nowTs = Date.now();
    const cleanIban = newOfficialData.iban?.trim() || undefined;
    const cleanPaypal = newOfficialData.paypal?.trim() || undefined;
    const created: TeamOfficial = {
      ...newOfficialData,
      iban: cleanIban,
      paypal: cleanPaypal,
      ...(cleanIban ? { ibanUpdatedAtMs: nowTs } : {}),
      ...(cleanPaypal ? { paypalUpdatedAtMs: nowTs } : {}),
      id: `off-${nowTs}`,
    };
    const nextOfficials = [...latestStateRef.current.officials, created];
    latestStateRef.current.officials = nextOfficials;
    setOfficials(nextOfficials);
    safeSetItem('tghilgen04_officials_v4', JSON.stringify(nextOfficials));
    const nextLog = appendActivityLog(
      'Verantwortliche',
      `${created.name} (${created.role}) hinzugefügt`
    );
    scheduleAutoCloudSync({ officials: nextOfficials, activityLog: nextLog }, { immediate: true });
    showToast(`${created.name} (${created.role}) hinzugefügt! ✓`);
  };

  const handleUpdateOfficial = (updatedOfficial: TeamOfficial) => {
    const canEditAll = userRole === 'admin' || userRole === 'trainer' || userRole === 'admin2';
    const existingOfficial = latestStateRef.current.officials.find((o) => o.id === updatedOfficial.id);
    const isKasseEditingKasse =
      (userRole === 'kasse' || userRole === 'kassenwart') &&
      (existingOfficial?.role.toLowerCase().includes('kasse') ||
        updatedOfficial.role.toLowerCase().includes('kasse'));
    if (!canEditAll && !isKasseEditingKasse) {
      showToast('Keine Berechtigung zum Bearbeiten dieser Rolle.');
      return;
    }
    const nowTs = Date.now();
    const prevIban = existingOfficial?.iban?.trim() || '';
    const nextIban = updatedOfficial.iban?.trim() || '';
    const prevPaypal = existingOfficial?.paypal?.trim() || '';
    const nextPaypal = updatedOfficial.paypal?.trim() || '';

    const normalizedOfficial: TeamOfficial = {
      ...updatedOfficial,
      iban: nextIban || undefined,
      paypal: nextPaypal || undefined,
      ibanUpdatedAtMs: nextIban
        ? nextIban !== prevIban
          ? nowTs
          : existingOfficial?.ibanUpdatedAtMs || nowTs
        : existingOfficial?.ibanUpdatedAtMs,
      ibanClearedAtMs: !nextIban && prevIban ? nowTs : nextIban ? undefined : existingOfficial?.ibanClearedAtMs,
      paypalUpdatedAtMs: nextPaypal
        ? nextPaypal !== prevPaypal
          ? nowTs
          : existingOfficial?.paypalUpdatedAtMs || nowTs
        : existingOfficial?.paypalUpdatedAtMs,
      paypalClearedAtMs:
        !nextPaypal && prevPaypal
          ? nowTs
          : nextPaypal
          ? undefined
          : existingOfficial?.paypalClearedAtMs,
    };

    const nextOfficials = latestStateRef.current.officials.map((o) =>
      o.id === normalizedOfficial.id ? normalizedOfficial : o
    );
    latestStateRef.current.officials = nextOfficials;
    setOfficials(nextOfficials);
    safeSetItem('tghilgen04_officials_v4', JSON.stringify(nextOfficials));
    const nextLog = appendActivityLog(
      'Verantwortliche',
      `Daten für ${normalizedOfficial.name} (${normalizedOfficial.role}) geändert`
    );
    scheduleAutoCloudSync({ officials: nextOfficials, activityLog: nextLog }, { immediate: true });
    showToast(`Daten für ${normalizedOfficial.name} aktualisiert! ✓`);
  };

  const handleDeleteOfficial = (officialId: string) => {
    const target = latestStateRef.current.officials.find((o) => o.id === officialId);
    if (!target) return;
    const canDeleteAll = userRole === 'admin' || userRole === 'trainer' || userRole === 'admin2';
    const isKasseDeletingKasse =
      (userRole === 'kasse' || userRole === 'kassenwart') &&
      target.role.toLowerCase().includes('kasse');
    if (!canDeleteAll && !isKasseDeletingKasse) {
      showToast('Keine Berechtigung zum Entfernen dieser Person.');
      return;
    }
    const nextOfficials = latestStateRef.current.officials.filter((o) => o.id !== officialId);
    latestStateRef.current.officials = nextOfficials;
    setOfficials(nextOfficials);
    const nextLog = appendActivityLog(
      'Verantwortliche',
      `${target.name} (${target.role}) entfernt`
    );
    scheduleAutoCloudSync({ officials: nextOfficials, activityLog: nextLog }, { immediate: true });
    showToast(`${target.name} (${target.role}) entfernt.`);
  };

  const handleRegisterInvitedPlayer = (newPlayerData: Omit<Player, 'id'>) => {
    const newId = `p-${Date.now()}`;
    const newPlayer: Player = {
      ...newPlayerData,
      id: newId,
    };
    const nextPlayers = sortPlayersByJersey([...players, newPlayer]);
    setPlayers(nextPlayers);

    // Create Kassen contribution record for this player
    const newContrib: PlayerContributionRecord = {
      playerId: newId,
      playerName: newPlayer.firstName,
      playerNumber: newPlayer.number,
      monthlyStatus: {
        '2026-09': true,
        '2026-10': true,
        '2026-11': false,
        '2026-12': false,
        '2027-01': false,
        '2027-02': false,
        '2027-03': false,
        '2027-04': false,
        '2027-05': false,
        '2027-06': false,
        '2027-07': false,
        '2027-08': false,
        '2027-09': false,
      },
    };
    const nextContributions = [...contributions, newContrib];
    setContributions(nextContributions);
    scheduleAutoCloudSync({ players: nextPlayers, contributions: nextContributions });
    showToast(`Spieler ${newPlayer.firstName} aufgenommen & in Mannschaftskasse erfasst!`);
  };

  // Star Rating update (Admin & Trainer) — manual adjustment or reset back to live Match+Training average
  const handleUpdatePlayerRating = (playerId: string, delta: number) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Sterne & Bewertungen anpassen.');
      return;
    }

    const baseEvents = latestStateRef.current.events;
    const nextPlayers = latestStateRef.current.players.map((p) => {
      if (p.id !== playerId) return p;
      const perfInfo = computePlayerCombinedPerformanceRating(p, baseEvents);
      const baseVal = perfInfo.rating;
      const newRating = Math.max(1, Math.min(10, Math.round((baseVal + delta) * 10) / 10));
      return {
        ...p,
        starRating: newRating,
        starRatingMode: 'manual' as const,
        trainingPerformanceScore: Math.min(100, Math.max(50, Math.round(newRating * 10))),
        matchPerformanceScore: Math.min(100, Math.max(50, Math.round(newRating * 10))),
      };
    });
    latestStateRef.current.players = nextPlayers;
    setPlayers(nextPlayers);
    const player = nextPlayers.find((p) => p.id === playerId);
    const formattedVal = player ? formatStarRatingValue(player.starRating) : '-';
    const nextLog = appendActivityLog(
      'Kader',
      `Bewertung für ${player?.firstName || 'Spieler'} manuell auf ${formattedVal}/10 angepasst`
    );
    scheduleAutoCloudSync({ players: nextPlayers, activityLog: nextLog });

    showToast(`⭐ Bewertung für ${player?.firstName || 'Spieler'} auf ${formattedVal}/10 angepasst!`);
  };

  const handleResetPlayerRatingAuto = (playerId: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Bewertungen anpassen.');
      return;
    }
    const baseEvents = latestStateRef.current.events;
    const nextPlayers = latestStateRef.current.players.map((p) => {
      if (p.id !== playerId) return p;
      const perfInfo = computePlayerCombinedPerformanceRating(
        { ...p, starRatingMode: 'auto' },
        baseEvents
      );
      const nextRating = perfInfo.averageRating ?? perfInfo.rating;
      return {
        ...p,
        starRating: nextRating,
        starRatingMode: 'auto' as const,
      };
    });
    latestStateRef.current.players = nextPlayers;
    setPlayers(nextPlayers);
    const player = nextPlayers.find((p) => p.id === playerId);
    const formattedVal = player ? formatStarRatingValue(player.starRating) : '-';
    const nextLog = appendActivityLog(
      'Kader',
      `Bewertung für ${player?.firstName || 'Spieler'} auf Ø Spiel & Training (${formattedVal}/10) gesetzt`
    );
    scheduleAutoCloudSync({ players: nextPlayers, activityLog: nextLog });
    showToast(`⚡ Bewertung für ${player?.firstName || 'Spieler'} wieder auf Ø Spiel & Training (${formattedVal}/10) gestellt!`);
  };

  // Player photo upload handler (with safety compression + IndexedDB backup)
  const handleUpdatePlayerPhoto = async (playerId: string, photoUrl: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Eingeladene Mitglieder haben Lesezugriff. Nur Trainer oder Admin darf Fotos ändern.');
      return;
    }
    const finalPhotoUrl =
      photoUrl && photoUrl.startsWith('data:image/') && !photoUrl.startsWith('data:image/svg+xml') && photoUrl.length > 38000
        ? (await compressPhotoDataUrl(photoUrl)) || photoUrl
        : photoUrl;
    const nextPlayers = latestStateRef.current.players.map((p) =>
      p.id === playerId ? { ...p, photoUrl: finalPhotoUrl } : p
    );
    const targetPlayer = nextPlayers.find((p) => p.id === playerId);
    latestStateRef.current.players = nextPlayers;
    setPlayers(nextPlayers);
    savePlayerPhotosToIndexedDB(extractCustomPhotoMap(nextPlayers)).catch(() => {});
    const nextLog = appendActivityLog(
      'Kader',
      `Spielerfoto für ${targetPlayer?.firstName || playerId} aktualisiert`
    );
    scheduleAutoCloudSync({ players: nextPlayers, activityLog: nextLog });
    showToast('Spielerfoto erfolgreich aktualisiert & gespeichert! ✓');
  };

  const handleUpdatePlayerStrongFoot = (
    playerId: string,
    strongFoot: 'Rechts' | 'Links' | 'Beidfüßig'
  ) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Eingeladene Mitglieder haben Lesezugriff. Nur Trainer oder Admin darf Spielerdaten anpassen.');
      return;
    }
    const nextPlayers = players.map((p) => (p.id === playerId ? { ...p, strongFoot } : p));
    setPlayers(nextPlayers);
    scheduleAutoCloudSync({ players: nextPlayers });
    const p = nextPlayers.find((pl) => pl.id === playerId);
    const footLabel = strongFoot === 'Rechts' ? 'Rechtsfuß' : strongFoot === 'Links' ? 'Linksfuß' : 'Beidfüßig';
    showToast(`${p?.firstName || 'Spieler'}: Starker Fuß auf ${footLabel} gesetzt.`);
  };

  const handleUpdatePlayer = (updatedPlayer: Player) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Eingeladene Mitglieder haben Lesezugriff. Nur Trainer oder Admin darf Spieler bearbeiten.');
      return;
    }
    const latestExisting = latestStateRef.current.players.find((p) => p.id === updatedPlayer.id);
    const hasCustomLatest =
      latestExisting?.photoUrl &&
      !latestExisting.photoUrl.startsWith('data:image/svg+xml') &&
      !latestExisting.photoUrl.includes('unsplash.com');
    const incomingIsGenericSvg =
      !updatedPlayer.photoUrl || updatedPlayer.photoUrl.startsWith('data:image/svg+xml');
    const nextPhoto =
      incomingIsGenericSvg && hasCustomLatest
        ? latestExisting!.photoUrl
        : incomingIsGenericSvg
        ? getPlayerAvatarUrl(updatedPlayer.firstName, Number(updatedPlayer.number) || 1, updatedPlayer.position)
        : updatedPlayer.photoUrl;
    const normalizedPlayer: Player = { ...updatedPlayer, photoUrl: nextPhoto };

    lastLocalEventsSaveAtRef.current = Date.now();
    const nextPlayers = sortPlayersByJersey(
      latestStateRef.current.players.map((p) =>
        p.id === normalizedPlayer.id ? normalizedPlayer : p
      )
    );
    latestStateRef.current.players = nextPlayers;
    setPlayers(nextPlayers);
    savePlayerPhotosToIndexedDB(extractCustomPhotoMap(nextPlayers)).catch(() => {});
    setSelectedPlayer((prev) => (prev?.id === normalizedPlayer.id ? normalizedPlayer : prev));

    // Propagate Kader edits to Kasse, Events, Trikotwäsche & Leibchenwäsche
    const nextContributions = contributions.map((c) =>
      c.playerId === normalizedPlayer.id
        ? { ...c, playerNumber: normalizedPlayer.number, playerName: normalizedPlayer.firstName }
        : c
    );
    setContributions(nextContributions);

    const nextEvents = events.map((ev) => ({
      ...ev,
      attendees: (ev.attendees || []).map((att) =>
        att.playerId === normalizedPlayer.id
          ? { ...att, playerName: normalizedPlayer.firstName }
          : att
      ),
    }));
    latestStateRef.current.events = nextEvents;
    setEvents(nextEvents);

    const nextTrikot = trikotwaesche.map((tw) =>
      tw.responsiblePlayerId === normalizedPlayer.id && tw.responsibleFamily.startsWith('Familie ')
        ? { ...tw, responsibleFamily: `Familie ${normalizedPlayer.firstName} (#${normalizedPlayer.number})` }
        : tw
    );
    setTrikotwaesche(nextTrikot);

    const nextLeibchen = leibchenItems.map((lw) =>
      lw.responsiblePlayerId === normalizedPlayer.id && lw.responsibleFamily.startsWith('Familie ')
        ? { ...lw, responsibleFamily: `Familie ${normalizedPlayer.firstName} (#${normalizedPlayer.number})` }
        : lw
    );
    setLeibchenItems(nextLeibchen);

    const nextLog = appendActivityLog(
      'Kader',
      `Spielerdaten für ${normalizedPlayer.firstName} (#${normalizedPlayer.number}) bearbeitet`
    );
    scheduleAutoCloudSync({
      players: nextPlayers,
      contributions: nextContributions,
      events: nextEvents,
      trikotwaesche: nextTrikot,
      leibchenItems: nextLeibchen,
      activityLog: nextLog,
    });
    showToast(`Spieler ${normalizedPlayer.firstName} (#${normalizedPlayer.number}) erfolgreich aktualisiert & überall übernommen.`);
  };

  // Offline / Online Player toggle handler (User Request)
  const handleTogglePlayerOffline = (playerId: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Spieler offline / online setzen.');
      return;
    }
    const target = players.find((p) => p.id === playerId);
    const willBeOffline = !target?.isOffline;
    const nextPlayers = players.map((p) =>
      p.id === playerId ? { ...p, isOffline: !p.isOffline } : p
    );
    setPlayers(nextPlayers);
    scheduleAutoCloudSync({ players: nextPlayers });
    showToast(
      willBeOffline
        ? `💤 ${target?.firstName || 'Spieler'} wurde offline gesetzt (pausiert).`
        : `🟢 ${target?.firstName || 'Spieler'} ist wieder online & aktiv im Kader! ✓`
    );
  };

  // Jersey / Trikot number update handler
  const handleUpdatePlayerNumber = (playerId: string, newNumber: number) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Trikotnummern ändern.');
      return;
    }
    const pl = players.find((p) => p.id === playerId);
    const nextPlayers = sortPlayersByJersey(
      players.map((p) => {
        if (p.id !== playerId) return p;
        const shouldUpdateSvg = !p.photoUrl || p.photoUrl.startsWith('data:image/svg+xml');
        return {
          ...p,
          number: newNumber,
          photoUrl: shouldUpdateSvg ? getPlayerAvatarUrl(p.firstName, newNumber, p.position) : p.photoUrl,
        };
      })
    );
    setPlayers(nextPlayers);

    const nextContributions = contributions.map((c) =>
      c.playerId === playerId ? { ...c, playerNumber: newNumber } : c
    );
    setContributions(nextContributions);

    const nextTrikot = trikotwaesche.map((tw) =>
      tw.responsiblePlayerId === playerId && pl && tw.responsibleFamily.startsWith('Familie ')
        ? { ...tw, responsibleFamily: `Familie ${pl.firstName} (#${newNumber})` }
        : tw
    );
    setTrikotwaesche(nextTrikot);

    const nextLeibchen = leibchenItems.map((lw) =>
      lw.responsiblePlayerId === playerId && pl && lw.responsibleFamily.startsWith('Familie ')
        ? { ...lw, responsibleFamily: `Familie ${pl.firstName} (#${newNumber})` }
        : lw
    );
    setLeibchenItems(nextLeibchen);

    scheduleAutoCloudSync({
      players: nextPlayers,
      contributions: nextContributions,
      trikotwaesche: nextTrikot,
      leibchenItems: nextLeibchen,
    });
    showToast(`Trikotnummer für ${pl?.firstName || 'Spieler'} auf #${newNumber} geändert! ✓`);
  };

  // Swap jersey numbers between two players cleanly
  const handleSwapPlayerNumbers = (playerIdA: string, playerIdB: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Trikotnummern tauschen.');
      return;
    }
    const playerA = players.find((p) => p.id === playerIdA);
    const playerB = players.find((p) => p.id === playerIdB);
    if (!playerA || !playerB) return;
    const numA = playerA.number;
    const numB = playerB.number;

    const nextPlayers = sortPlayersByJersey(
      players.map((p) => {
        if (p.id === playerIdA) {
          const shouldUpdateSvg = !p.photoUrl || p.photoUrl.startsWith('data:image/svg+xml');
          return {
            ...p,
            number: numB,
            photoUrl: shouldUpdateSvg ? getPlayerAvatarUrl(p.firstName, numB, p.position) : p.photoUrl,
          };
        }
        if (p.id === playerIdB) {
          const shouldUpdateSvg = !p.photoUrl || p.photoUrl.startsWith('data:image/svg+xml');
          return {
            ...p,
            number: numA,
            photoUrl: shouldUpdateSvg ? getPlayerAvatarUrl(p.firstName, numA, p.position) : p.photoUrl,
          };
        }
        return p;
      })
    );
    setPlayers(nextPlayers);

    const nextContributions = contributions.map((c) => {
      if (c.playerId === playerIdA) return { ...c, playerNumber: numB };
      if (c.playerId === playerIdB) return { ...c, playerNumber: numA };
      return c;
    });
    setContributions(nextContributions);

    const nextTrikot = trikotwaesche.map((tw) => {
      if (tw.responsiblePlayerId === playerIdA && tw.responsibleFamily.startsWith('Familie ')) {
        return { ...tw, responsibleFamily: `Familie ${playerA.firstName} (#${numB})` };
      }
      if (tw.responsiblePlayerId === playerIdB && tw.responsibleFamily.startsWith('Familie ')) {
        return { ...tw, responsibleFamily: `Familie ${playerB.firstName} (#${numA})` };
      }
      return tw;
    });
    setTrikotwaesche(nextTrikot);

    const nextLeibchen = leibchenItems.map((lw) => {
      if (lw.responsiblePlayerId === playerIdA && lw.responsibleFamily.startsWith('Familie ')) {
        return { ...lw, responsibleFamily: `Familie ${playerA.firstName} (#${numB})` };
      }
      if (lw.responsiblePlayerId === playerIdB && lw.responsibleFamily.startsWith('Familie ')) {
        return { ...lw, responsibleFamily: `Familie ${playerB.firstName} (#${numA})` };
      }
      return lw;
    });
    setLeibchenItems(nextLeibchen);

    scheduleAutoCloudSync({
      players: nextPlayers,
      contributions: nextContributions,
      trikotwaesche: nextTrikot,
      leibchenItems: nextLeibchen,
    });
    showToast(`Trikotnummern getauscht: ${playerA.firstName} (#${numB}) ⇄ ${playerB.firstName} (#${numA}) ✓`);
  };

  // Manual Kapitän (C) & Vize-Kapitän (VC) selectors
  const handleSetCaptain = (playerId: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin darf den Kapitän auswählen.');
      return;
    }
    const target = playerId ? players.find((p) => p.id === playerId) : undefined;
    const nextPlayers = players.map((p) => {
      if (!playerId) {
        return p.isCaptain ? { ...p, isCaptain: false } : p;
      }
      if (p.id === playerId) {
        return { ...p, isCaptain: true, isViceCaptain: false };
      }
      return p.isCaptain ? { ...p, isCaptain: false } : p;
    });
    latestStateRef.current.players = nextPlayers;
    setPlayers(nextPlayers);
    const nextLog = appendActivityLog(
      'Kader',
      target ? `${target.firstName} (#${target.number}) als Kapitän (C) festgelegt` : 'Kapitän (C) zurückgesetzt'
    );
    scheduleAutoCloudSync({ players: nextPlayers, activityLog: nextLog });
    void publishTeamStateToExpressRelay(
      {
        ...latestStateRef.current,
        players: nextPlayers,
        activityLog: nextLog,
      },
      { sectionKeys: ['players', 'activityLog'] }
    );
    showToast(
      target ? `Kapitän (C): ${target.firstName} (#${target.number}) gespeichert! ✓` : 'Kapitän (C) entfernt.'
    );
  };

  const handleSetViceCaptain = (playerId: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin darf den Vize-Kapitän auswählen.');
      return;
    }
    const target = playerId ? players.find((p) => p.id === playerId) : undefined;
    const nextPlayers = players.map((p) => {
      if (!playerId) {
        return p.isViceCaptain ? { ...p, isViceCaptain: false } : p;
      }
      if (p.id === playerId) {
        return { ...p, isViceCaptain: true, isCaptain: false };
      }
      return p.isViceCaptain ? { ...p, isViceCaptain: false } : p;
    });
    latestStateRef.current.players = nextPlayers;
    setPlayers(nextPlayers);
    const nextLog = appendActivityLog(
      'Kader',
      target ? `${target.firstName} (#${target.number}) als Vize-Kapitän (VC) festgelegt` : 'Vize-Kapitän (VC) zurückgesetzt'
    );
    scheduleAutoCloudSync({ players: nextPlayers, activityLog: nextLog });
    void publishTeamStateToExpressRelay(
      {
        ...latestStateRef.current,
        players: nextPlayers,
        activityLog: nextLog,
      },
      { sectionKeys: ['players', 'activityLog'] }
    );
    showToast(
      target ? `Vize-Kapitän (VC): ${target.firstName} (#${target.number}) gespeichert! ✓` : 'Vize-Kapitän (VC) entfernt.'
    );
  };

  // Player Stats update handlers (Werte selbst eingeben & auf 0 zurücksetzen)
  const handleUpdatePlayersStats = (updatedPlayers: Player[]) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin darf Statistiken speichern.');
      return;
    }
    setPlayers(updatedPlayers);
    scheduleAutoCloudSync({ players: updatedPlayers });
    showToast('Trainings- und Einsatzdaten für alle Spieler erfolgreich gespeichert! ✓');
  };

  const handleResetAllStats = () => {
    lastLocalEventsSaveAtRef.current = Date.now();
    const nextPlayers = players.map((p) => ({
      ...p,
      trainingAttendedCount: 0,
      trainingMissedCount: 0,
      trainingTotalCount: 0,
      trainingAttendancePercent: 0,
      matchesPlayed: 0,
      matchesMissedCount: 0,
      matchesTotalCount: 0,
      statsMode: 'auto' as const,
      statsBaselineEventIds: undefined,
      goals: 0,
      assists: 0,
    }));
    latestStateRef.current.players = nextPlayers;
    setPlayers(nextPlayers);

    // Also reset training events attendance to clean 'offen'
    const nextEvents = events.map((ev) => {
      if (ev.type === 'training') {
        return {
          ...ev,
          attendees: (ev.attendees || []).map((a) => ({ ...a, status: 'offen' as RSVPStatus })),
        };
      }
      return ev;
    });
    latestStateRef.current.events = nextEvents;
    setEvents(nextEvents);
    scheduleAutoCloudSync({ players: nextPlayers, events: nextEvents });
    showToast('Alle Trainings- und Einsatzdaten erfolgreich auf 0 zurückgesetzt! Du kannst nun eigene Werte eintragen.');
  };

  // Event update handlers (Hinweis Trainerteam & Treffpunkt)
  const handleUpdateEvent = (eventId: string, updates: Partial<TeamEvent>) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin darf Termine bearbeiten.');
      return;
    }
    lastLocalEventsSaveAtRef.current = Date.now();
    const baseEvents = latestStateRef.current.events;
    const basePlayers = latestStateRef.current.players;
    const targetEv = baseEvents.find((ev) => ev.id === eventId);
    const nextEvents = baseEvents.map((ev) => (ev.id === eventId ? { ...ev, ...updates } : ev));
    latestStateRef.current.events = nextEvents;
    setEvents(nextEvents);

    const nextPlayers = basePlayers.map((p) => {
      if (p.statsMode === 'manual') return p;
      const counts = computeCalendarAttendanceCounts(p, nextEvents);
      const matchTotal = counts.calMatchDabei + counts.calMatchFehlt;
      const trainTotal = counts.calTrainDabei + counts.calTrainFehlt;
      const trainPct = trainTotal > 0 ? Math.round((counts.calTrainDabei / trainTotal) * 100) : 0;
      return {
        ...p,
        matchesPlayed: counts.calMatchDabei,
        matchesMissedCount: counts.calMatchFehlt,
        matchesTotalCount: matchTotal,
        trainingAttendedCount: counts.calTrainDabei,
        trainingMissedCount: counts.calTrainFehlt,
        trainingTotalCount: trainTotal,
        trainingAttendancePercent: trainPct,
      };
    });
    latestStateRef.current.players = nextPlayers;
    setPlayers(nextPlayers);

    const hasScheduleChange =
      Boolean(targetEv) &&
      ((updates.date !== undefined && updates.date !== targetEv?.date) ||
        (updates.time !== undefined && updates.time !== targetEv?.time) ||
        (updates.meetingTime !== undefined && updates.meetingTime !== targetEv?.meetingTime) ||
        (updates.location !== undefined && updates.location !== targetEv?.location) ||
        (updates.opponent !== undefined && updates.opponent !== targetEv?.opponent));

    let nextAnnouncementsForSync: Announcement[] | undefined;
    if (hasScheduleChange && targetEv) {
      const mergedEv: TeamEvent = { ...targetEv, ...updates };
      const nowMs = Date.now();
      const dateStr = new Date(`${mergedEv.date}T12:00:00`).toLocaleDateString('de-DE', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
      });
      const isMatch = mergedEv.type === 'spiel' || mergedEv.type === 'turnier';
      const updAnn: Announcement = {
        id: `ann-evupd-${mergedEv.id}-${nowMs}`,
        title: `${isMatch ? 'Spielplan geändert' : 'Trainingszeit/-ort geändert'}: ${mergedEv.opponent || mergedEv.title}`,
        content: `📅 ${dateStr}${mergedEv.time ? ` · ${mergedEv.time} Uhr` : ''}${mergedEv.meetingTime ? `\n⏱️ Treffpunkt: ${mergedEv.meetingTime}` : ''}${mergedEv.location ? `\n📍 ${mergedEv.location}` : ''}`,
        date: formatAnnouncementDateTime(undefined, nowMs),
        createdAtMs: nowMs,
        author: latestStateRef.current.currentUsername || 'Trainerteam',
        badge: isMatch ? 'Spieltag' : 'Training',
        isPushNotification: true,
        targetType: 'all',
        targetGroup: 'alle',
        targetLabel: 'Alle Spieler & Eltern',
        targetTab: 'kalender',
      };
      const nextAnns = [updAnn, ...latestStateRef.current.announcements];
      latestStateRef.current.announcements = nextAnns;
      setAnnouncements(nextAnns);
      safeSetItem('tghilgen04_announcements_v4', JSON.stringify(nextAnns));
      nextAnnouncementsForSync = nextAnns;

      apiFetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updAnn),
      }).catch(() => {});
      triggerIncomingPushAlert(updAnn);
    }

    const nextLog = appendActivityLog(
      'Kalender',
      `Termin "${targetEv?.title || eventId}" bearbeitet`
    );
    scheduleAutoCloudSync({
      events: nextEvents,
      players: nextPlayers,
      activityLog: nextLog,
      ...(nextAnnouncementsForSync ? { announcements: nextAnnouncementsForSync } : {}),
    });
    showToast(
      hasScheduleChange
        ? 'Termin geändert & Push-Benachrichtigung an alle gesendet! 🔔✓'
        : 'Termin & Trainerhinweis erfolgreich gespeichert! ✓'
    );
  };

  const handleUpdateEventNotes = (eventId: string, notes: string) => {
    handleUpdateEvent(eventId, { notes });
  };

  // Helper: Clear match nomination list (Startelf & Ersatzbank -> back to Pool) after saving match ratings
  const clearNominationForMatch = (
    baseNoms: MatchNomination[],
    targetEv?: TeamEvent
  ): { nextNominations: MatchNomination[]; didClear: boolean } => {
    if (!targetEv || (targetEv.type !== 'spiel' && targetEv.type !== 'turnier')) {
      return { nextNominations: baseNoms, didClear: false };
    }
    const existingIdx = baseNoms.findIndex((n) => n.eventId === targetEv.id);
    const existing = existingIdx >= 0 ? baseNoms[existingIdx] : undefined;
    const clearedEntry: MatchNomination = {
      eventId: targetEv.id,
      matchTitle: existing?.matchTitle || targetEv.title,
      matchDate: existing?.matchDate || targetEv.date,
      opponent: existing?.opponent || targetEv.opponent || '',
      startingElevenIds: [],
      substituteIds: [],
      status: 'Entwurf',
      notes: existing?.notes || '',
    };
    const nextNominations =
      existingIdx >= 0
        ? baseNoms.map((n, idx) => (idx === existingIdx ? clearedEntry : n))
        : [clearedEntry, ...baseNoms];
    return { nextNominations, didClear: true };
  };

  // Save per-event performance ratings (Spiel- & Trainingsnoten) & sync summary onto players
  const handleSaveEventPerformanceRatings = (
    eventId: string,
    ratings: Record<string, EventPerformanceRating>
  ) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Leistungsnoten vergeben.');
      return;
    }

    lastLocalEventsSaveAtRef.current = Date.now();
    const baseEvents = latestStateRef.current.events;
    const basePlayers = latestStateRef.current.players;
    const targetEv = baseEvents.find((ev) => ev.id === eventId);
    const hasAnyRatings = Object.values(ratings).some(
      (r) =>
        r &&
        ((typeof r.score === 'number' && r.score > 0) ||
          (typeof r.goals === 'number' && r.goals > 0) ||
          (typeof r.yellowCards === 'number' && r.yellowCards > 0) ||
          (typeof r.redCards === 'number' && r.redCards > 0))
    );

    const updatedEvents = ensureUpcomingTrainingsCount(
      baseEvents.map((ev) =>
        ev.id === eventId
          ? {
              ...ev,
              performanceRatings: ratings,
              ...(hasAnyRatings ? { isCompleted: true, isArchived: true } : {}),
            }
          : ev
      ),
      6
    );
    latestStateRef.current.events = updatedEvents;
    setEvents(updatedEvents);

    // Sync latest/average grade summary, goals, cards & finalized attendance onto each player
    const nextPlayers = basePlayers.map((p) => {
      let updated: Player = { ...p };
      if (p.statsMode !== 'manual') {
        const counts = computeCalendarAttendanceCounts(p, updatedEvents);
        const matchTotal = counts.calMatchDabei + counts.calMatchFehlt;
        const trainTotal = counts.calTrainDabei + counts.calTrainFehlt;
        const trainPct = trainTotal > 0 ? Math.round((counts.calTrainDabei / trainTotal) * 100) : 0;
        updated = {
          ...updated,
          matchesPlayed: counts.calMatchDabei,
          matchesMissedCount: counts.calMatchFehlt,
          matchesTotalCount: matchTotal,
          trainingAttendedCount: counts.calTrainDabei,
          trainingMissedCount: counts.calTrainFehlt,
          trainingTotalCount: trainTotal,
          trainingAttendancePercent: trainPct,
        };
      }

      const matchScores: number[] = [];
      const trainingScores: number[] = [];
      let matchGoals = 0;
      let matchYellowCards = 0;
      let matchRedCards = 0;
      for (const ev of updatedEvents) {
        const r = ev.performanceRatings?.[p.id];
        if (r && typeof r.score === 'number' && r.score > 0) {
          if (ev.type === 'training') trainingScores.push(r.score);
          else if (ev.type === 'spiel' || ev.type === 'turnier') matchScores.push(r.score);
        }
        if ((ev.type === 'spiel' || ev.type === 'turnier') && r) {
          if (typeof r.goals === 'number' && r.goals > 0) {
            matchGoals += Math.max(0, Math.floor(r.goals));
          }
          if (typeof r.yellowCards === 'number' && r.yellowCards > 0) {
            matchYellowCards += Math.max(0, Math.floor(r.yellowCards));
          }
          if (typeof r.redCards === 'number' && r.redCards > 0) {
            matchRedCards += Math.max(0, Math.floor(r.redCards));
          }
        }
      }
      updated.goals = matchGoals;
      updated.yellowCards = matchYellowCards;
      updated.redCards = matchRedCards;
      if (matchScores.length > 0) {
        const avgMatch =
          Math.round((matchScores.reduce((a, b) => a + b, 0) / matchScores.length) * 10) / 10;
        updated.lastMatchGrade = avgMatch;
        updated.matchPerformanceScore = Math.round(avgMatch * 10);
      } else {
        delete updated.lastMatchGrade;
      }
      if (trainingScores.length > 0) {
        const avgTrain =
          Math.round((trainingScores.reduce((a, b) => a + b, 0) / trainingScores.length) * 10) / 10;
        updated.lastTrainingGrade = avgTrain;
        updated.trainingPerformanceScore = Math.round(avgTrain * 10);
      } else {
        delete updated.lastTrainingGrade;
      }
      const allScores = [...matchScores, ...trainingScores];
      if (allScores.length > 0) {
        updated.starRating = Math.max(
          1,
          Math.min(10, Math.round((allScores.reduce((a, b) => a + b, 0) / allScores.length) * 10) / 10)
        );
        updated.starRatingMode = 'auto';
      }
      return updated;
    });
    latestStateRef.current.players = nextPlayers;
    setPlayers(nextPlayers);

    let nextNominationsForSync: MatchNomination[] | undefined;
    let clearedNomination = false;
    if (hasAnyRatings && targetEv && (targetEv.type === 'spiel' || targetEv.type === 'turnier')) {
      const res = clearNominationForMatch(latestStateRef.current.nominations || nominations, targetEv);
      if (res.didClear) {
        clearedNomination = true;
        lastLocalNominationSaveAtRef.current = Date.now();
        latestStateRef.current.nominations = res.nextNominations;
        setNominations(res.nextNominations);
        safeSetItem('tghilgen04_nominations_v4', JSON.stringify(res.nextNominations));
        nextNominationsForSync = res.nextNominations;
      }
    }

    const nextLog = appendActivityLog(
      'Kalender',
      `Leistungsnoten für "${targetEv?.title || eventId}" gespeichert (${Object.keys(ratings).length} Spieler)${hasAnyRatings ? ' & ins Archiv verschoben' : ''}${clearedNomination ? ' & Nominierungsliste geleert' : ''}`
    );
    scheduleAutoCloudSync(
      {
        events: updatedEvents,
        players: nextPlayers,
        activityLog: nextLog,
        ...(nextNominationsForSync ? { nominations: nextNominationsForSync } : {}),
      },
      { immediate: true }
    );

    const count = Object.keys(ratings).length;
    showToast(
      hasAnyRatings
        ? `Leistungsnoten für ${count} Spieler gespeichert & automatisch ins Archiv verschoben${clearedNomination ? ' & Nominierung geleert' : ''}! ✓`
        : `Leistungsnoten für ${count} Spieler gespeichert & im Kader aktualisiert! ✓`
    );
  };

  // Trikotwäsche handlers
  const handleAddTrikotwaesche = (item: Omit<TrikotwaescheItem, 'id'>) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann neue Wäscheeinteilungen erstellen.');
      return;
    }
    const newItem: TrikotwaescheItem = {
      ...item,
      id: `tw-${Date.now()}`,
    };
    const nextTrikot = [newItem, ...latestStateRef.current.trikotwaesche];
    latestStateRef.current.trikotwaesche = nextTrikot;
    setTrikotwaesche(nextTrikot);
    const nextLog = appendActivityLog(
      'Wäsche',
      `Trikotwäsche angelegt: ${newItem.responsibleFamily} (${newItem.matchDate})`
    );
    scheduleAutoCloudSync({ trikotwaesche: nextTrikot, activityLog: nextLog });
    showToast('Trikotwäsche-Einteilung erfolgreich gespeichert.');
  };

  const handleUpdateTrikotwaesche = (updatedItem: TrikotwaescheItem) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Wäscheeinteilungen bearbeiten.');
      return;
    }
    const nextTrikot = latestStateRef.current.trikotwaesche.map((item) =>
      item.id === updatedItem.id ? updatedItem : item
    );
    latestStateRef.current.trikotwaesche = nextTrikot;
    setTrikotwaesche(nextTrikot);
    const nextLog = appendActivityLog(
      'Wäsche',
      `Trikotwäsche bearbeitet: ${updatedItem.responsibleFamily}`
    );
    scheduleAutoCloudSync({ trikotwaesche: nextTrikot, activityLog: nextLog });
    showToast('Trikotwäsche-Einteilung aktualisiert.');
  };

  const handleUpdateTrikotwaescheStatus = (id: string, status: 'Erledigt' | 'Geplant' | 'Offen') => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Status der Trikotwäsche ändern.');
      return;
    }
    const target = latestStateRef.current.trikotwaesche.find((item) => item.id === id);
    const nextTrikot = latestStateRef.current.trikotwaesche.map((item) =>
      item.id === id ? { ...item, status } : item
    );
    latestStateRef.current.trikotwaesche = nextTrikot;
    setTrikotwaesche(nextTrikot);
    const nextLog = appendActivityLog(
      'Wäsche',
      `Trikotwäsche-Status (${target?.responsibleFamily || id}) auf "${status}" geändert`
    );
    scheduleAutoCloudSync({ trikotwaesche: nextTrikot, activityLog: nextLog });
    showToast(`Status der Trikotwäsche geändert auf: ${status}`);
  };

  const handleDeleteTrikotwaesche = (id: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Wäscheeinteilungen löschen.');
      return;
    }
    const target = latestStateRef.current.trikotwaesche.find((item) => item.id === id);
    const nextTrikot = latestStateRef.current.trikotwaesche.filter((item) => item.id !== id);
    latestStateRef.current.trikotwaesche = nextTrikot;
    setTrikotwaesche(nextTrikot);
    const nextLog = appendActivityLog(
      'Wäsche',
      `Trikotwäsche gelöscht (${target?.responsibleFamily || id})`
    );
    scheduleAutoCloudSync({ trikotwaesche: nextTrikot, activityLog: nextLog });
    showToast('Wäscheeinteilung gelöscht.');
  };

  // Leibchenwäsche handlers (Donnerstags alle 3 Wochen)
  const handleAddLeibchenwaesche = (item: Omit<LeibchenwaescheItem, 'id'>) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann neue Leibchenwäscheeinteilungen erstellen.');
      return;
    }
    const newItem: LeibchenwaescheItem = {
      ...item,
      id: `lw-${Date.now()}`,
    };
    const nextLeibchen = [newItem, ...latestStateRef.current.leibchenItems];
    latestStateRef.current.leibchenItems = nextLeibchen;
    setLeibchenItems(nextLeibchen);
    const nextLog = appendActivityLog(
      'Wäsche',
      `Leibchenwäsche angelegt: ${newItem.responsibleFamily} (${newItem.thursdayDate})`
    );
    scheduleAutoCloudSync({ leibchenItems: nextLeibchen, activityLog: nextLog });
    showToast('Leibchenwäsche für Donnerstag erfolgreich angelegt!');
  };

  const handleUpdateLeibchenwaesche = (updatedItem: LeibchenwaescheItem) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Leibchenwäscheeinteilungen bearbeiten.');
      return;
    }
    const nextLeibchen = latestStateRef.current.leibchenItems.map((item) =>
      item.id === updatedItem.id ? updatedItem : item
    );
    latestStateRef.current.leibchenItems = nextLeibchen;
    setLeibchenItems(nextLeibchen);
    const nextLog = appendActivityLog(
      'Wäsche',
      `Leibchenwäsche bearbeitet: ${updatedItem.responsibleFamily}`
    );
    scheduleAutoCloudSync({ leibchenItems: nextLeibchen, activityLog: nextLog });
    showToast('Leibchenwäsche-Einteilung aktualisiert.');
  };

  const handleUpdateLeibchenStatus = (id: string, status: 'Erledigt' | 'Geplant' | 'Offen') => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Status der Leibchenwäsche ändern.');
      return;
    }
    const target = latestStateRef.current.leibchenItems.find((item) => item.id === id);
    const nextLeibchen = latestStateRef.current.leibchenItems.map((item) =>
      item.id === id ? { ...item, status } : item
    );
    latestStateRef.current.leibchenItems = nextLeibchen;
    setLeibchenItems(nextLeibchen);
    const nextLog = appendActivityLog(
      'Wäsche',
      `Leibchenwäsche-Status (${target?.responsibleFamily || id}) auf "${status}" geändert`
    );
    scheduleAutoCloudSync({ leibchenItems: nextLeibchen, activityLog: nextLog });
    showToast(`Status der Leibchenwäsche geändert auf: ${status}`);
  };

  const handleDeleteLeibchenwaesche = (id: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Leibchenwäscheeinteilungen löschen.');
      return;
    }
    const target = latestStateRef.current.leibchenItems.find((item) => item.id === id);
    const nextLeibchen = latestStateRef.current.leibchenItems.filter((item) => item.id !== id);
    latestStateRef.current.leibchenItems = nextLeibchen;
    setLeibchenItems(nextLeibchen);
    const nextLog = appendActivityLog(
      'Wäsche',
      `Leibchenwäsche gelöscht (${target?.responsibleFamily || id})`
    );
    scheduleAutoCloudSync({ leibchenItems: nextLeibchen, activityLog: nextLog });
    showToast('Leibchenwäscheeinteilung gelöscht.');
  };

  const requireWriteAccess = (actionDesc: string): boolean => {
    if (latestStateRef.current.userRole === 'guest') {
      showToast(
        `🔒 Nur Lesezugriff als Gast. Bitte für "${actionDesc}" mit eigenem Login anmelden.`
      );
      setIsLoginModalOpen(true);
      return false;
    }
    return true;
  };

  const handleFamilyVolunteerTrikot = (payload: {
    matchDate: string;
    opponent: string;
    playerId: string;
    customFamilyName?: string;
    isConfirmed: boolean;
    existingItemId?: string;
  }) => {
    if (!requireWriteAccess('Trikotwäsche')) return;
    const selectedPlayer = payload.playerId
      ? latestStateRef.current.players.find((p) => p.id === payload.playerId)
      : undefined;
    const trimmedCustom = (payload.customFamilyName || '').trim();
    const familyLabel = selectedPlayer
      ? `Familie ${selectedPlayer.firstName} (#${selectedPlayer.number})`
      : trimmedCustom || 'Noch offen';
    const hasAssignee = Boolean(selectedPlayer || trimmedCustom);
    const isConfirmedFinal = payload.isConfirmed && hasAssignee;

    const currentList = latestStateRef.current.trikotwaesche;
    const targetIdx = payload.existingItemId
      ? currentList.findIndex((item) => item.id === payload.existingItemId)
      : currentList.findIndex((item) => item.matchDate === payload.matchDate);

    let nextTrikot: TrikotwaescheItem[];
    if (targetIdx >= 0) {
      const existing = currentList[targetIdx];
      const updated: TrikotwaescheItem = {
        ...existing,
        responsiblePlayerId: selectedPlayer ? selectedPlayer.id : '',
        responsibleFamily: hasAssignee ? familyLabel : 'Noch offen',
        isFamilyConfirmed: isConfirmedFinal,
        status:
          existing.status === 'Erledigt'
            ? 'Erledigt'
            : isConfirmedFinal
            ? 'Geplant'
            : 'Offen',
      };
      nextTrikot = currentList.map((it, idx) => (idx === targetIdx ? updated : it));
    } else {
      const newItem: TrikotwaescheItem = {
        id: `tw-auto-${payload.matchDate}-${Date.now()}`,
        matchDate: payload.matchDate,
        opponent: payload.opponent || 'Spieltag',
        responsiblePlayerId: selectedPlayer ? selectedPlayer.id : '',
        responsibleFamily: hasAssignee ? familyLabel : 'Noch offen',
        status: isConfirmedFinal ? 'Geplant' : 'Offen',
        isFamilyConfirmed: isConfirmedFinal,
      };
      nextTrikot = [newItem, ...currentList];
    }

    latestStateRef.current.trikotwaesche = nextTrikot;
    setTrikotwaesche(nextTrikot);
    const nextLog = appendActivityLog(
      'Wäsche',
      isConfirmedFinal && hasAssignee
        ? `Trikotwäsche (${payload.matchDate}): ${familyLabel} eingetragen`
        : `Trikotwäsche (${payload.matchDate}): Einteilung aktualisiert`
    );
    scheduleAutoCloudSync({ trikotwaesche: nextTrikot, activityLog: nextLog });
    recordVisitorActivity(
      'Wäsche',
      isConfirmedFinal && hasAssignee
        ? `Trikotwäsche (${payload.matchDate}): ${selectedPlayer?.firstName || trimmedCustom}`
        : `Trikotwäsche (${payload.matchDate}) aktualisiert`
    );
    showToast(
      isConfirmedFinal && hasAssignee
        ? `👕 Trikotwäsche für ${selectedPlayer?.firstName || trimmedCustom} eingetragen!`
        : 'Trikotwäsche aktualisiert.'
    );
  };

  const handleFamilyVolunteerLeibchen = (payload: {
    thursdayDate: string;
    playerId: string;
    customFamilyName?: string;
    isConfirmed: boolean;
    existingItemId?: string;
  }) => {
    if (!requireWriteAccess('Leibchenwäsche')) return;
    const selectedPlayer = payload.playerId
      ? latestStateRef.current.players.find((p) => p.id === payload.playerId)
      : undefined;
    const trimmedCustom = (payload.customFamilyName || '').trim();
    const familyLabel = selectedPlayer
      ? `Familie ${selectedPlayer.firstName} (#${selectedPlayer.number})`
      : trimmedCustom || 'Noch offen';
    const hasAssignee = Boolean(selectedPlayer || trimmedCustom);
    const isConfirmedFinal = payload.isConfirmed && hasAssignee;

    const currentList = latestStateRef.current.leibchenItems;
    const targetIdx = payload.existingItemId
      ? currentList.findIndex((item) => item.id === payload.existingItemId)
      : currentList.findIndex((item) => item.thursdayDate === payload.thursdayDate);

    let nextLeibchen: LeibchenwaescheItem[];
    if (targetIdx >= 0) {
      const existing = currentList[targetIdx];
      const updated: LeibchenwaescheItem = {
        ...existing,
        responsiblePlayerId: selectedPlayer ? selectedPlayer.id : '',
        responsibleFamily: hasAssignee ? familyLabel : 'Noch offen',
        isFamilyConfirmed: isConfirmedFinal,
        status:
          existing.status === 'Erledigt'
            ? 'Erledigt'
            : isConfirmedFinal
            ? 'Geplant'
            : 'Offen',
      };
      nextLeibchen = currentList.map((it, idx) => (idx === targetIdx ? updated : it));
    } else {
      const newItem: LeibchenwaescheItem = {
        id: `lw-auto-${payload.thursdayDate}-${Date.now()}`,
        thursdayDate: payload.thursdayDate,
        responsiblePlayerId: selectedPlayer ? selectedPlayer.id : '',
        responsibleFamily: hasAssignee ? familyLabel : 'Noch offen',
        status: isConfirmedFinal ? 'Geplant' : 'Offen',
        isFamilyConfirmed: isConfirmedFinal,
      };
      nextLeibchen = [newItem, ...currentList];
    }

    latestStateRef.current.leibchenItems = nextLeibchen;
    setLeibchenItems(nextLeibchen);
    const nextLog = appendActivityLog(
      'Wäsche',
      isConfirmedFinal && hasAssignee
        ? `Leibchenwäsche (${payload.thursdayDate}): ${familyLabel} eingetragen`
        : `Leibchenwäsche (${payload.thursdayDate}): Einteilung aktualisiert`
    );
    scheduleAutoCloudSync({ leibchenItems: nextLeibchen, activityLog: nextLog });
    recordVisitorActivity(
      'Wäsche',
      isConfirmedFinal && hasAssignee
        ? `Leibchenwäsche (${payload.thursdayDate}): ${selectedPlayer?.firstName || trimmedCustom}`
        : `Leibchenwäsche (${payload.thursdayDate}) aktualisiert`
    );
    showToast(
      isConfirmedFinal && hasAssignee
        ? `🦺 Leibchenwäsche für ${selectedPlayer?.firstName || trimmedCustom} eingetragen!`
        : 'Leibchenwäsche aktualisiert.'
    );
  };

  // Match Nomination handler
  const handleSaveNomination = (nomination: MatchNomination) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Nominierungen veröffentlichen.');
      return;
    }
    lastLocalNominationSaveAtRef.current = Date.now();
    const baseNominations = latestStateRef.current.nominations;
    const existingIdx = baseNominations.findIndex((n) => n.eventId === nomination.eventId);
    let nextNominations: MatchNomination[];
    if (existingIdx >= 0) {
      nextNominations = [...baseNominations];
      nextNominations[existingIdx] = nomination;
    } else {
      nextNominations = [nomination, ...baseNominations];
    }
    latestStateRef.current.nominations = nextNominations;
    setNominations(nextNominations);
    safeSetItem('tghilgen04_nominations_v4', JSON.stringify(nextNominations));
    const targetEv = latestStateRef.current.events.find((e) => e.id === nomination.eventId);
    const basePlayers = latestStateRef.current.players;
    const hasKader =
      nomination.startingElevenIds.length > 0 || nomination.substituteIds.length > 0;

    let nextAnnouncements = latestStateRef.current.announcements;
    let nominationPushAnn: Announcement | null = null;

    if (hasKader) {
      const nowMs = Date.now();
      const rawTitle = targetEv?.title || 'TG Hilgen 04';
      const lowerTitle = rawTitle.toLowerCase();
      const headerTypeLabel =
        targetEv?.type === 'turnier'
          ? lowerTitle.includes('kreispokal')
            ? 'Kreispokal'
            : 'Turnierspiel'
          : lowerTitle.includes('testspiel') || lowerTitle.includes('freundschaft')
          ? 'Testspiel'
          : 'Meisterschaftsspiel';
      const cleanedTitle = rawTitle
        .replace(/^(meisterschaft|kreispokal|testspiel|freundschaftsspiel)\s*:\s*/i, '')
        .trim();
      const matchupLine =
        cleanedTitle ||
        (targetEv?.opponent
          ? targetEv.isHome
            ? `TG Hilgen 04 vs. ${targetEv.opponent}`
            : `${targetEv.opponent} vs. TG Hilgen 04`
          : 'TG Hilgen 04');

      let formattedDateDe = targetEv?.date || '';
      if (targetEv?.date) {
        const parsedDate = new Date(`${targetEv.date}T12:00:00`);
        if (!isNaN(parsedDate.getTime())) {
          formattedDateDe = parsedDate.toLocaleDateString('de-DE', {
            weekday: 'long',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
          });
        }
      }

      const rawTime = (targetEv?.time || '').trim();
      const timeText = rawTime
        ? rawTime.toLowerCase().includes('uhr')
          ? rawTime
          : `${rawTime} Uhr`
        : '';
      const timeMatch = /(\d{1,2})[:.](\d{2})/.exec(rawTime);
      let treffpunktText = '';
      if (timeMatch) {
        const hh = Math.min(23, Math.max(0, Number(timeMatch[1])));
        const mm = Math.min(59, Math.max(0, Number(timeMatch[2])));
        const totalMins = (hh * 60 + mm - 60 + 24 * 60) % (24 * 60);
        const th = String(Math.floor(totalMins / 60)).padStart(2, '0');
        const tm = String(totalMins % 60).padStart(2, '0');
        treffpunktText = `${th}:${tm} Uhr`;
      } else if (targetEv?.meetingTime) {
        treffpunktText = targetEv.meetingTime.trim();
      } else {
        treffpunktText = '60 Min. vor Anpfiff';
      }

      const isHomeMatch =
        typeof targetEv?.isHome === 'boolean'
          ? targetEv.isHome
          : lowerTitle.includes('auswärtsspiel')
          ? false
          : lowerTitle.includes('heimspiel') ||
            (targetEv?.location || '').toLowerCase().includes('hilgen')
          ? true
          : undefined;
      const homeAwayPlain =
        isHomeMatch === true
          ? 'Heimspiel'
          : isHomeMatch === false
          ? 'Auswärtsspiel'
          : '';
      const homeAwayBadge =
        isHomeMatch === true
          ? '🏠 Heimspiel'
          : isHomeMatch === false
          ? '🚌 Auswärtsspiel'
          : '';
      const locationText = (targetEv?.location || '').trim();

      const orderedIds = [...nomination.startingElevenIds, ...nomination.substituteIds];
      const kaderNames = orderedIds
        .map((pid) => basePlayers.find((p) => p.id === pid)?.firstName)
        .filter((name): name is string => Boolean(name && name.trim()));

      const headerLine = homeAwayBadge
        ? `${headerTypeLabel} · ${homeAwayBadge}`
        : headerTypeLabel;
      const contentLines: string[] = [headerLine, matchupLine, ''];
      if (formattedDateDe) contentLines.push(`📅 Datum: ${formattedDateDe}`);
      if (treffpunktText) contentLines.push(`⏱️ Treffpunkt: ${treffpunktText}`);
      if (timeText) contentLines.push(`🕒 Anstoß: ${timeText}`);
      if (locationText) contentLines.push(`📍 Ort: ${locationText}`);
      contentLines.push('', 'Kader', ...kaderNames, '', 'Bitte pünktlich vor Ort sein.');

      const builtAnn: Announcement = {
        id: `ann-nom-${nomination.eventId}-${nowMs}`,
        title: `${headerTypeLabel}${homeAwayPlain ? ` (${homeAwayPlain})` : ''}: ${matchupLine}`,
        content: contentLines.join('\n'),
        date: formatAnnouncementDateTime(undefined, nowMs),
        createdAtMs: nowMs,
        author: latestStateRef.current.currentUsername || 'Trainerteam',
        badge: 'Spieltag',
        isPushNotification: true,
        targetType: 'all',
        targetGroup: 'alle',
        targetLabel: 'Alle Spieler & Mitglieder',
        targetEventId: nomination.eventId,
      };
      nominationPushAnn = builtAnn;

      const replacedNomIds: string[] = [];
      const filteredPrevAnns = nextAnnouncements.filter((a) => {
        if (
          a.id.startsWith('ann-nom-') &&
          (a.targetEventId === nomination.eventId ||
            a.id.startsWith(`ann-nom-${nomination.eventId}-`))
        ) {
          replacedNomIds.push(a.id);
          deletedAnnouncementIdsRef.current.add(a.id);
          return false;
        }
        return true;
      });
      if (replacedNomIds.length > 0) {
        safeSetItem(
          'tghilgen04_deleted_announcement_ids_v1',
          JSON.stringify(Array.from(deletedAnnouncementIdsRef.current).slice(-200))
        );
        for (const oldId of replacedNomIds) {
          apiFetch('/api/notifications/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: oldId }),
          }).catch(() => {});
        }
      }

      nextAnnouncements = [builtAnn, ...filteredPrevAnns];
      latestStateRef.current.announcements = nextAnnouncements;
      setAnnouncements(nextAnnouncements);
      safeSetItem('tghilgen04_announcements_v4', JSON.stringify(nextAnnouncements));

      apiFetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(builtAnn),
      }).catch(() => {});

      triggerIncomingPushAlert(builtAnn);
    }

    const nextLog = appendActivityLog(
      'Nominierung',
      `Spieltagskader für "${targetEv?.title || nomination.eventId}" gespeichert (${nomination.startingElevenIds.length} Startelf, ${nomination.substituteIds.length} Bank)`
    );
    scheduleAutoCloudSync({
      nominations: nextNominations,
      ...(nominationPushAnn ? { announcements: nextAnnouncements } : {}),
      activityLog: nextLog,
    });
    showToast(
      !hasKader
        ? 'Startelf & Bank geleert — alle Spieler sind im Pool! ✓'
        : 'Spieltagskader gespeichert & Push-Nachricht an alle Spieler & Mitglieder gesendet! 🔔✓'
    );
  };

  // Info-Tafel Announcement & Push notification handler (every Digital Board entry notifies everyone live)
  const handleAddAnnouncement = (newAnn: Omit<Announcement, 'id'>) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Aushänge auf der Info-Tafel machen.');
      return;
    }
    const nowMs = Date.now();
    const ann: Announcement = {
      ...newAnn,
      id: `ann-${nowMs}`,
      isPushNotification: true,
      targetType: newAnn.targetType || 'all',
      targetGroup: newAnn.targetGroup || (newAnn.targetType === 'group' ? 'spieler' : 'alle'),
      targetLabel: newAnn.targetLabel || 'Alle im Team',
      createdAtMs: newAnn.createdAtMs || nowMs,
    };
    const nextAnnouncements = [ann, ...latestStateRef.current.announcements];
    latestStateRef.current.announcements = nextAnnouncements;
    setAnnouncements(nextAnnouncements);
    safeSetItem('tghilgen04_announcements_v4', JSON.stringify(nextAnnouncements));

    // Sync latest Cloud subscribers first (bounded) then broadcast immediately via Express server so every phone (even standby) & desktop monitor receives live push
    void (async () => {
      try {
        if (syncCloudPushRegistrationsRef.current) {
          await Promise.race([
            syncCloudPushRegistrationsRef.current(),
            new Promise<void>((r) => setTimeout(r, 1200)),
          ]);
        }
        const r = await apiFetch('/api/notifications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ann),
        });
        const data = r.ok ? await r.json() : null;
        const wp = data?.webPush as
          | { sent?: number; failed?: number; totalSubscribers?: number }
          | undefined;
        if (!wp) return;
        if (typeof wp.totalSubscribers === 'number') {
          setWebPushSubscribersCount(wp.totalSubscribers);
        }
        if (wp.sent && wp.sent > 0) {
          showToast(
            `🔔 Push an ${wp.sent} registrierte(s) Gerät(e) (Handy & PC) zugestellt (${ann.targetLabel || 'Alle'})!`
          );
        } else if (wp.totalSubscribers === 0) {
          showToast(
            '📢 Auf Info-Tafel gespeichert — noch 0 Geräte haben Push aktiviert.'
          );
        }
      } catch {
        // Ignore transient push broadcast error
      }
    })();

    const targetInfo = ann.targetLabel ? ` [An: ${ann.targetLabel}]` : '';
    const nextLog = appendActivityLog('Info-Tafel', `Aushang erstellt${targetInfo}: "${ann.title}"`);
    scheduleAutoCloudSync({ announcements: nextAnnouncements, activityLog: nextLog }, { immediate: true });
    triggerIncomingPushAlert(ann);
    showToast(`🔔 Info-Tafel gespeichert & Mitteilung an "${ann.targetLabel || 'Alle im Team'}" ausgelöst!`);
  };

  // Manual immediate reminder dispatch for a specific event (Spiel or Training)
  const handleSendEventReminderNow = (ev: TeamEvent) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Erinnerungen an alle senden.');
      return;
    }
    if (isEventCancelledOrFinished(ev)) {
      showToast('Für abgesagte oder abgeschlossene Termine wird keine Erinnerung gesendet.');
      return;
    }
    const leadHours = getEventReminderLeadHours(ev) ?? 3;
    const nowMs = Date.now();
    const ann = buildEventReminderAnnouncement(
      ev,
      leadHours,
      nowMs,
      `manual-rem-${ev.id}-${nowMs}`
    );
    const nextAnnouncements = [ann, ...latestStateRef.current.announcements];
    latestStateRef.current.announcements = nextAnnouncements;
    setAnnouncements(nextAnnouncements);
    safeSetItem('tghilgen04_announcements_v4', JSON.stringify(nextAnnouncements));

    apiFetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ann),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const wp = data?.webPush as
          | { sent?: number; totalSubscribers?: number }
          | undefined;
        if (!wp) return;
        if (typeof wp.totalSubscribers === 'number') {
          setWebPushSubscribersCount(wp.totalSubscribers);
        }
        if (wp.sent && wp.sent > 0) {
          showToast(`🔔 Erinnerung an ${wp.sent} Handy(s) im Standby zugestellt!`);
        } else if (wp.totalSubscribers === 0) {
          showToast('📢 Erinnerung erstellt — noch 0 Handys haben Push aktiviert.');
        }
      })
      .catch(() => {});

    const nextLog = appendActivityLog(
      'Info-Tafel',
      `Erinnerung an alle Spieler gesendet: "${ann.title}"`
    );
    scheduleAutoCloudSync({ announcements: nextAnnouncements, activityLog: nextLog }, { immediate: true });
    triggerIncomingPushAlert(ann);
    showToast(`🔔 Erinnerung für "${ev.opponent || ev.title}" an alle Spieler ausgelöst!`);
  };

  // Update existing Info-Tafel Announcement & Push notification
  const handleUpdateAnnouncement = (
    announcementId: string,
    updatedAnn: Omit<Announcement, 'id'>
  ) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Mitteilungen bearbeiten.');
      return;
    }

    const nowMs = Date.now();
    let updatedFull: Announcement | null = null;
    const nextAnnouncements = latestStateRef.current.announcements.map((a) => {
      if (a.id !== announcementId) return a;
      updatedFull = {
        ...a,
        ...updatedAnn,
        id: a.id,
        isPushNotification: true,
        targetType: updatedAnn.targetType || a.targetType || 'all',
        targetLabel: updatedAnn.targetLabel || a.targetLabel || 'Alle im Team',
        createdAtMs: a.createdAtMs || updatedAnn.createdAtMs || nowMs,
        updatedAtMs: nowMs,
      };
      return updatedFull;
    });

    if (!updatedFull) return;

    latestStateRef.current.announcements = nextAnnouncements;
    setAnnouncements(nextAnnouncements);
    safeSetItem('tghilgen04_announcements_v4', JSON.stringify(nextAnnouncements));

    if (activePushNotification?.id === announcementId) {
      activePushNotificationRef.current = updatedFull;
      setActivePushNotification(updatedFull);
    }

    apiFetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedFull),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const wp = data?.webPush as
          | { sent?: number; totalSubscribers?: number }
          | undefined;
        if (wp && typeof wp.totalSubscribers === 'number') {
          setWebPushSubscribersCount(wp.totalSubscribers);
          if (wp.sent && wp.sent > 0) {
            showToast(`✏️ Aktualisierte Nachricht an ${wp.sent} Handy(s) zugestellt!`);
          }
        }
      })
      .catch(() => {});

    const nextLog = appendActivityLog(
      'Info-Tafel',
      `Mitteilung bearbeitet: "${updatedAnn.title}"`
    );
    scheduleAutoCloudSync({ announcements: nextAnnouncements, activityLog: nextLog }, { immediate: true });
    triggerIncomingPushAlert(updatedFull);
    showToast('✏️ Mitteilung gespeichert & Push-Nachricht ausgelöst! 🔔✓');
  };

  // Delete Announcement from Digitale Info-Tafel
  const handleDeleteAnnouncement = (announcementId: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Aushänge löschen.');
      return;
    }
    const targetAnn = latestStateRef.current.announcements.find((a) => a.id === announcementId);
    deletedAnnouncementIdsRef.current.add(announcementId);
    safeSetItem(
      'tghilgen04_deleted_announcement_ids_v1',
      JSON.stringify(Array.from(deletedAnnouncementIdsRef.current).slice(-200))
    );

    const nextAnnouncements = latestStateRef.current.announcements.filter(
      (a) => a.id !== announcementId
    );
    latestStateRef.current.announcements = nextAnnouncements;
    setAnnouncements(nextAnnouncements);
    safeSetItem('tghilgen04_announcements_v4', JSON.stringify(nextAnnouncements));

    if (activePushNotification?.id === announcementId) {
      dismissActivePushNotification();
    }

    apiFetch('/api/notifications/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: announcementId }),
    }).catch(() => {});

    const nextLog = appendActivityLog(
      'Info-Tafel',
      `Aushang gelöscht: "${targetAnn?.title || announcementId}"`
    );
    scheduleAutoCloudSync({ announcements: nextAnnouncements, activityLog: nextLog });
    showToast('Mitteilung von der Digitalen Info-Tafel gelöscht! ✓');
  };

  const handleReorderAnnouncements = (nextAnnouncements: Announcement[]) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann die Reihenfolge auf der Info-Tafel ändern.');
      return;
    }
    latestStateRef.current.announcements = nextAnnouncements;
    setAnnouncements(nextAnnouncements);
    safeSetItem('tghilgen04_announcements_v4', JSON.stringify(nextAnnouncements));
    const nextLog = appendActivityLog(
      'Info-Tafel',
      'Reihenfolge der Mitteilungen aktualisiert'
    );
    scheduleAutoCloudSync({ announcements: nextAnnouncements, activityLog: nextLog });
    void publishTeamStateToExpressRelay(
      {
        ...latestStateRef.current,
        announcements: nextAnnouncements,
        activityLog: nextLog,
      },
      { sectionKeys: ['announcements', 'activityLog'] }
    );
    showToast('Reihenfolge der Info-Tafel gespeichert! ✓');
  };

  // Team-Umfrage Voting Handler (Requires Login; clicking same option retracts/undoes vote)
  const handleVotePoll = (pollId: string, optionId: string, voterName: string) => {
    if (!requireWriteAccess('Umfrage abstimmen')) return;
    const cleanName = voterName.split(' (')[0].trim();
    const cleanLower = cleanName.toLowerCase();
    const normalizeVoter = (name: string) => name.split(' (')[0].trim().toLowerCase();
    let retractedVote = false;

    const nextPolls = polls.map((poll) => {
      if (poll.id !== pollId) return poll;

      const targetOpt = poll.options.find((opt) => opt.id === optionId);
      const alreadyVotedThisOption = Boolean(
        targetOpt?.voterNames?.some((n) => normalizeVoter(n) === cleanLower)
      );
      if (alreadyVotedThisOption) {
        retractedVote = true;
      }

      const updatedOptions = poll.options.map((opt) => {
        const isTarget = opt.id === optionId;
        const nextVoters = (opt.voterNames || []).filter(
          (n) => normalizeVoter(n) !== cleanLower
        );
        if (isTarget && !alreadyVotedThisOption) {
          nextVoters.push(cleanName);
        }

        return {
          ...opt,
          votes: nextVoters.length,
          voterNames: nextVoters,
        };
      });

      const totalVotes = updatedOptions.reduce((sum, o) => sum + o.votes, 0);

      return {
        ...poll,
        options: updatedOptions,
        totalVotes,
      };
    });

    latestStateRef.current.polls = nextPolls;
    setPolls(nextPolls);
    void publishTeamStateToExpressRelay(
      { ...latestStateRef.current, polls: nextPolls },
      { sectionKeys: ['polls'] }
    );
    scheduleAutoCloudSync({ polls: nextPolls });
    recordVisitorActivity(
      'Umfrage',
      retractedVote ? `Abstimmung zurückgezogen (${cleanName})` : `Abgestimmt als ${cleanName}`
    );
    showToast(
      retractedVote
        ? 'Deine Stimme für die Team-Umfrage wurde zurückgezogen. ↩️'
        : 'Deine Stimme für die Team-Umfrage wurde erfolgreich gezählt! ✓'
    );
  };

  // Team-Umfrage Creation Handler (User Request: Notify all members & deep-link to poll)
  const handleAddPoll = (newPollData: Omit<TeamPoll, 'id'>) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann neue Umfragen erstellen.');
      return;
    }
    const nowMs = Date.now();
    const newPoll: TeamPoll = {
      ...newPollData,
      id: `poll-${nowMs}`,
    };
    const nextPolls = [newPoll, ...latestStateRef.current.polls];
    latestStateRef.current.polls = nextPolls;
    setPolls(nextPolls);
    safeSetItem('tghilgen04_polls_v4', JSON.stringify(nextPolls));

    const optionsPreview = newPoll.options
      .map((o) => o.text.trim())
      .filter(Boolean)
      .slice(0, 5)
      .join(' · ');

    const pollPushAnn: Announcement = {
      id: `poll-push-${newPoll.id}`,
      title: `Neue Team-Umfrage: ${newPoll.question}`,
      content: `${newPoll.category ? `Kategorie: ${newPoll.category}\n` : ''}${optionsPreview ? `Optionen: ${optionsPreview}\n` : ''}Tippe auf diese Nachricht, um direkt zur Umfrage zu gelangen und abzustimmen.`,
      date: new Date(nowMs).toLocaleDateString('de-DE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }),
      author: newPoll.createdBy || latestStateRef.current.currentUsername || 'Trainerteam',
      badge: 'Wichtig',
      isPushNotification: true,
      targetType: 'all',
      targetGroup: 'alle',
      targetLabel: 'Alle Spieler & Mitglieder',
      targetTab: 'uebersicht',
      targetInfoSection: 'umfrage',
      targetPollId: newPoll.id,
      actionLabel: 'Zur Umfrage & abstimmen',
      createdAtMs: nowMs,
    };

    const nextAnnouncements = [pollPushAnn, ...latestStateRef.current.announcements];
    latestStateRef.current.announcements = nextAnnouncements;
    setAnnouncements(nextAnnouncements);
    safeSetItem('tghilgen04_announcements_v4', JSON.stringify(nextAnnouncements));

    void (async () => {
      try {
        if (syncCloudPushRegistrationsRef.current) {
          await Promise.race([
            syncCloudPushRegistrationsRef.current(),
            new Promise<void>((r) => setTimeout(r, 1200)),
          ]);
        }
        const r = await apiFetch('/api/notifications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(pollPushAnn),
        });
        const data = r.ok ? await r.json() : null;
        const wp = data?.webPush as
          | { sent?: number; failed?: number; totalSubscribers?: number }
          | undefined;
        if (!wp) return;
        if (typeof wp.totalSubscribers === 'number') {
          setWebPushSubscribersCount(wp.totalSubscribers);
        }
        if (wp.sent && wp.sent > 0) {
          showToast(
            `📊 Umfrage-Push an ${wp.sent} Gerät(e) (Handy & PC-Monitor) gesendet! 🔔`
          );
        }
      } catch {
        // Ignore transient web push error
      }
    })();

    void publishTeamStateToExpressRelay(
      {
        ...latestStateRef.current,
        polls: nextPolls,
        announcements: nextAnnouncements,
      },
      { sectionKeys: ['polls', 'announcements'] }
    );

    const nextLog = appendActivityLog('Info-Tafel', `Umfrage erstellt: "${newPoll.question}"`);
    scheduleAutoCloudSync(
      {
        polls: nextPolls,
        announcements: nextAnnouncements,
        activityLog: nextLog,
      },
      { immediate: true }
    );
    triggerIncomingPushAlert(pollPushAnn);
    showToast(`📊 Umfrage "${newPoll.question}" veröffentlicht & Push an alle gesendet! 🔔`);
  };

  // Team-Umfrage Delete Handler (User Request)
  const handleDeletePoll = (pollId: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Umfragen löschen.');
      return;
    }
    const targetPoll = latestStateRef.current.polls.find((p) => p.id === pollId);
    const nextPolls = latestStateRef.current.polls.filter((p) => p.id !== pollId);
    latestStateRef.current.polls = nextPolls;
    setPolls(nextPolls);
    const nextLog = appendActivityLog(
      'Info-Tafel',
      `Umfrage gelöscht: "${targetPoll?.question || pollId}"`
    );
    scheduleAutoCloudSync({ polls: nextPolls, activityLog: nextLog });
    showToast('Team-Umfrage gelöscht! ✓');
  };

  // Editable Club Profile Handler (User Request: switch team / edit logo, address, training times)
  const handleSaveClubProfile = (updatedProfile: ClubProfile) => {
    if (userRole !== 'admin' && userRole !== 'admin2') {
      showToast('Nur Admin darf Vereinsdaten & Logo bearbeiten.');
      return;
    }
    latestStateRef.current.clubProfile = updatedProfile;
    setClubProfile(updatedProfile);
    safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(updatedProfile));
    const nextLog = appendActivityLog(
      'System',
      `Vereinsdaten aktualisiert (${updatedProfile.shortName} · ${updatedProfile.homeGround})`
    );
    scheduleAutoCloudSync({ clubProfile: updatedProfile, activityLog: nextLog });
    showToast('Vereinsdaten, Logo & Trainingszeiten gespeichert! ✓');
  };

  // Configurable Training Absage Cutoff Hours (Admin & Trainer)
  const handleUpdateAbsageCutoffHours = (rawHours: number) => {
    if (userRole !== 'admin' && userRole !== 'admin2' && userRole !== 'trainer') {
      showToast('Nur Trainer oder Admin darf die Trainings-Absagefrist anpassen.');
      return;
    }
    const clamped = Math.max(0, Math.min(48, Math.round(Number(rawHours) || 0)));
    const updatedProfile: ClubProfile = {
      ...latestStateRef.current.clubProfile,
      absageCutoffHours: clamped,
    };
    latestStateRef.current.clubProfile = updatedProfile;
    setClubProfile(updatedProfile);
    safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(updatedProfile));
    const nextLog = appendActivityLog(
      'Kalender',
      `Trainings-Absagefrist auf ${clamped === 0 ? 'Keine Sperre' : `${clamped} Std. vor Beginn`} geändert`
    );
    scheduleAutoCloudSync({ clubProfile: updatedProfile, activityLog: nextLog });
    void publishTeamStateToExpressRelay(
      {
        ...latestStateRef.current,
        clubProfile: updatedProfile,
        activityLog: nextLog,
      },
      { sectionKeys: ['clubProfile', 'activityLog'] }
    );
    showToast(
      clamped === 0
        ? '⏱️ Trainings-Absagefrist deaktiviert & sofort live! ✓'
        : `⏱️ Trainings-Absagefrist auf ${clamped} Std. vorher gesetzt & sofort live! ✓`
    );
  };

  // Configurable Leibchenwäsche Weekly Rhythm & Start-KW Anchor (Admin & Trainer)
  const handleUpdateLeibchenSettings = (patch: {
    leibchenRhythmWeeks?: number;
    leibchenStartDate?: string;
  }) => {
    if (userRole !== 'admin' && userRole !== 'admin2' && userRole !== 'trainer') {
      showToast('Nur Trainer oder Admin darf den Leibchenwäsche-Rhythmus anpassen.');
      return;
    }
    const current = latestStateRef.current.clubProfile;
    const nextWeeks =
      patch.leibchenRhythmWeeks !== undefined
        ? Math.max(1, Math.min(12, Math.round(Number(patch.leibchenRhythmWeeks) || 3)))
        : current.leibchenRhythmWeeks || 3;
    const nextStartDate =
      patch.leibchenStartDate !== undefined
        ? patch.leibchenStartDate.trim() || undefined
        : current.leibchenStartDate;

    const updatedProfile: ClubProfile = {
      ...current,
      leibchenRhythmWeeks: nextWeeks,
      leibchenStartDate: nextStartDate,
    };
    latestStateRef.current.clubProfile = updatedProfile;
    setClubProfile(updatedProfile);
    safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(updatedProfile));
    const nextLog = appendActivityLog(
      'Wäsche',
      `Leibchenwäsche-Rhythmus auf alle ${nextWeeks} Woche${nextWeeks === 1 ? '' : 'n'}${
        nextStartDate ? ` (Start ${nextStartDate})` : ''
      } eingestellt`
    );
    scheduleAutoCloudSync({ clubProfile: updatedProfile, activityLog: nextLog });
    void publishTeamStateToExpressRelay(
      {
        ...latestStateRef.current,
        clubProfile: updatedProfile,
        activityLog: nextLog,
      },
      { sectionKeys: ['clubProfile', 'activityLog'] }
    );
    showToast(
      `📅 Leibchenwäsche-Rhythmus: alle ${nextWeeks} Woche${
        nextWeeks === 1 ? '' : 'n'
      } gespeichert! ✓`
    );
  };

  const handleUpdateVerkaufPresets = (nextPresets: string[]) => {
    if (userRole === 'guest') {
      showToast('Bitte zuerst anmelden, um die Schnellauswahl zu bearbeiten.');
      return;
    }
    const seen = new Set<string>();
    const normalized: string[] = [];
    for (const raw of nextPresets) {
      const label = sanitizeVerkaufMaterialLabel(raw);
      if (!label) continue;
      const key = label.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        normalized.push(label);
      }
    }
    const updatedProfile: ClubProfile = {
      ...latestStateRef.current.clubProfile,
      verkaufPresets: normalized,
    };
    latestStateRef.current.clubProfile = updatedProfile;
    setClubProfile(updatedProfile);
    safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(updatedProfile));
    const nextLog = appendActivityLog(
      'System',
      `Verkauf-Schnellauswahl aktualisiert (${normalized.length} Artikel)`
    );
    scheduleAutoCloudSync({ clubProfile: updatedProfile, activityLog: nextLog });
    void publishTeamStateToExpressRelay(
      {
        ...latestStateRef.current,
        clubProfile: updatedProfile,
        activityLog: nextLog,
      },
      { sectionKeys: ['clubProfile', 'activityLog'] }
    );
  };

  const handleUpdateUiDesign = (uiCustomDesign: UiCustomDesignConfig) => {
    if (userRole !== 'admin' && userRole !== 'admin2' && userRole !== 'trainer') {
      showToast('Nur Admin oder Trainer darf Design & Farben anpassen.');
      return;
    }
    const updatedProfile: ClubProfile = {
      ...latestStateRef.current.clubProfile,
      uiCustomDesign,
    };
    latestStateRef.current.clubProfile = updatedProfile;
    setClubProfile(updatedProfile);
    safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(updatedProfile));
    const nextLog = appendActivityLog('System', 'Übersicht-Design, Button-Anordnung & Farben angepasst');
    scheduleAutoCloudSync({ clubProfile: updatedProfile, activityLog: nextLog });
    showToast('Design, Positionen & Farben gespeichert! ✓');
  };

  const handleUpdateSponsors = (sponsors: SponsorItem[]) => {
    if (userRole !== 'admin' && userRole !== 'admin2' && userRole !== 'trainer') {
      showToast('Nur Admin oder Trainer darf Sponsoren bearbeiten.');
      return;
    }
    const updatedProfile: ClubProfile = {
      ...latestStateRef.current.clubProfile,
      sponsors,
    };
    latestStateRef.current.clubProfile = updatedProfile;
    setClubProfile(updatedProfile);
    safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(updatedProfile));
    const nextLog = appendActivityLog('System', 'Sponsoren-Bereich aktualisiert');
    scheduleAutoCloudSync({ clubProfile: updatedProfile, activityLog: nextLog });
    void publishTeamStateToExpressRelay(
      {
        ...latestStateRef.current,
        clubProfile: updatedProfile,
        activityLog: nextLog,
      },
      { sectionKeys: ['clubProfile', 'activityLog'] }
    );
    showToast('Sponsoren gespeichert! ✓');
  };

  const handleUpdateListOrders = (patch: Partial<UiCustomListOrders>) => {
    if (userRole !== 'admin' && userRole !== 'admin2' && userRole !== 'trainer') {
      showToast('Nur Admin oder Trainer kann die Reihenfolge ändern.');
      return;
    }
    const currentProfile = latestStateRef.current.clubProfile;
    const nextListOrders: UiCustomListOrders = {
      ...(currentProfile.uiCustomDesign?.listOrders || {}),
      ...patch,
    };
    const updatedProfile: ClubProfile = {
      ...currentProfile,
      uiCustomDesign: {
        ...(currentProfile.uiCustomDesign || {}),
        listOrders: nextListOrders,
      },
    };
    latestStateRef.current.clubProfile = updatedProfile;
    setClubProfile(updatedProfile);
    safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(updatedProfile));
    const nextLog = appendActivityLog('System', 'Manuelle Listen-Reihenfolge aktualisiert');
    scheduleAutoCloudSync({ clubProfile: updatedProfile, activityLog: nextLog });
    void publishTeamStateToExpressRelay(
      {
        ...latestStateRef.current,
        clubProfile: updatedProfile,
        activityLog: nextLog,
      },
      { sectionKeys: ['clubProfile', 'activityLog'] }
    );
  };

  const handleUpdateSectionBannerStyle = (
    sectionId: SectionBannerId,
    bannerStyle?: HeroBannerStyleConfig
  ) => {
    if (userRole !== 'admin' && userRole !== 'admin2' && userRole !== 'trainer') {
      showToast('Nur Admin oder Trainer kann Hintergrund & Beleuchtung anpassen.');
      return;
    }
    const currentProfile = latestStateRef.current.clubProfile;
    const validBgColor =
      typeof bannerStyle?.backgroundColor === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(bannerStyle.backgroundColor)
        ? bannerStyle.backgroundColor
        : undefined;
    const normalizedColorOpacity =
      typeof bannerStyle?.backgroundColorOpacity === 'number' &&
      !isNaN(bannerStyle.backgroundColorOpacity)
        ? Math.max(0.05, Math.min(1, Number(bannerStyle.backgroundColorOpacity.toFixed(2))))
        : 0.3;

    const validGlowColor =
      typeof bannerStyle?.borderGlowColor === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(bannerStyle.borderGlowColor)
        ? bannerStyle.borderGlowColor
        : undefined;
    const normalizedGlowOpacity =
      typeof bannerStyle?.borderGlowOpacity === 'number' &&
      !isNaN(bannerStyle.borderGlowOpacity)
        ? Math.max(0.05, Math.min(1, Number(bannerStyle.borderGlowOpacity.toFixed(2))))
        : 0.75;

    const hasCustomValue =
      Boolean(bannerStyle?.backgroundImage) ||
      (bannerStyle?.borderGlowMode && bannerStyle.borderGlowMode !== 'none') ||
      Boolean(validGlowColor) ||
      Boolean(validBgColor);

    const resolvedGlowMode =
      bannerStyle?.borderGlowMode || (validGlowColor ? 'custom' : 'none');

    const normalizedStyle: HeroBannerStyleConfig | undefined = hasCustomValue
      ? {
          backgroundImage: bannerStyle?.backgroundImage || undefined,
          backgroundOpacity:
            typeof bannerStyle?.backgroundOpacity === 'number'
              ? Math.max(0.05, Math.min(0.9, bannerStyle.backgroundOpacity))
              : 0.3,
          borderGlowMode: resolvedGlowMode,
          ...(resolvedGlowMode !== 'none'
            ? {
                borderGlowOpacity: normalizedGlowOpacity,
                ...(validGlowColor && resolvedGlowMode === 'custom'
                  ? { borderGlowColor: validGlowColor }
                  : {}),
              }
            : {}),
          backgroundPosX:
            typeof bannerStyle?.backgroundPosX === 'number'
              ? Math.max(0, Math.min(100, Math.round(bannerStyle.backgroundPosX)))
              : 50,
          backgroundPosY:
            typeof bannerStyle?.backgroundPosY === 'number'
              ? Math.max(0, Math.min(100, Math.round(bannerStyle.backgroundPosY)))
              : 50,
          backgroundZoom:
            typeof bannerStyle?.backgroundZoom === 'number'
              ? Math.max(1, Math.min(2.2, Number(bannerStyle.backgroundZoom.toFixed(2))))
              : 1,
          ...(validBgColor
            ? {
                backgroundColor: validBgColor,
                backgroundColorOpacity: normalizedColorOpacity,
              }
            : {}),
        }
      : undefined;

    const nextMap: Partial<Record<SectionBannerId, HeroBannerStyleConfig>> = {
      ...(currentProfile.sectionBannerStyles || {}),
    };
    if (normalizedStyle) {
      nextMap[sectionId] = normalizedStyle;
    } else {
      delete nextMap[sectionId];
    }

    const updatedProfile: ClubProfile = {
      ...currentProfile,
      ...(sectionId === 'hero' ? { heroBannerStyle: normalizedStyle } : {}),
      sectionBannerStyles: Object.keys(nextMap).length > 0 ? nextMap : undefined,
    };

    if (JSON.stringify(updatedProfile).length > 850000) {
      showToast('Speicherlimit für Hintergrundbilder erreicht — bitte ein Bild entfernen oder eine Vorlage nutzen.');
      return;
    }

    latestStateRef.current.clubProfile = updatedProfile;
    setClubProfile(updatedProfile);
    safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(updatedProfile));
    const nextLog = appendActivityLog(
      'System',
      normalizedStyle
        ? `Bereichs-Hintergrund & Beleuchtung aktualisiert (${sectionId})`
        : `Bereichs-Hintergrund zurückgesetzt (${sectionId})`
    );
    scheduleAutoCloudSync({ clubProfile: updatedProfile, activityLog: nextLog });
    void publishTeamStateToExpressRelay(
      {
        ...latestStateRef.current,
        clubProfile: updatedProfile,
        activityLog: nextLog,
      },
      { sectionKeys: ['clubProfile', 'activityLog'] }
    );
    showToast(
      normalizedStyle
        ? 'Hintergrund & Beleuchtung gespeichert! ✓'
        : 'Bereich auf Original zurückgesetzt! ✓'
    );
  };

  // Chat message handler (Allgemeiner Team-Chat, Sofort-Versand wie WhatsApp)
  const handleSendChatMessage = (content: string, customAuthorName?: string) => {
    if (!requireWriteAccess('Team-Chat schreiben')) return;
    const resolvedAuthor = (customAuthorName || '').trim() || currentUsername;
    if ((customAuthorName || '').trim()) {
      setChatSenderName(resolvedAuthor);
    }
    const roleLabel: ChatMessage['authorRole'] =
      userRole === 'admin' || userRole === 'admin2' || userRole === 'trainer'
        ? 'Admin'
        : userRole === 'kasse' || userRole === 'kassenwart'
        ? 'Kassenwart'
        : 'Mitglied';
    const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newMsg: ChatMessage = {
      id: msgId,
      authorName: resolvedAuthor,
      authorRole: roleLabel,
      content,
      category: 'Allgemein',
      timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr',
    };
    recentlySentChatIdsRef.current.set(msgId, Date.now());
    const nextMessages = [...latestStateRef.current.chatMessages, newMsg];
    latestStateRef.current.chatMessages = nextMessages;
    setChatMessages(nextMessages);
    safeSetItem('tghilgen04_chat_v4', JSON.stringify(nextMessages));
    flushSnapshotToLocalStorage(latestStateRef.current, true, ['chat']);

    // 0ms Sofort-Versand über Express SSE + direktes Cloud-Chat-Dokument
    void publishTeamStateToExpressRelay(
      {
        ...latestStateRef.current,
        chatMessages: nextMessages,
      },
      { sectionKeys: ['chatMessages'] }
    );
    if (auth.currentUser?.emailVerified) {
      void publishChatSectionToCloud(
        nextMessages,
        resolvedAuthor,
        localPublishIdsRef
      );
    } else {
      void submitChatMessageToInboxCloud({
        id: msgId,
        authorName: newMsg.authorName,
        authorRole: newMsg.authorRole,
        content: newMsg.content,
        category: newMsg.category || 'Allgemein',
        timestamp: newMsg.timestamp,
        status: 'pending',
        createdAtMs: Date.now(),
      });
    }
    recordVisitorActivity('Chat', `Nachricht im Team-Chat von ${resolvedAuthor}`);
  };

  const handleDeleteChatMessage = (messageId: string) => {
    if (!requireWriteAccess('Nachricht löschen')) return;
    const targetMsg = latestStateRef.current.chatMessages.find((m) => m.id === messageId);
    if (!targetMsg) return;

    const normalize = (s: string) => s.toLowerCase().split(' (')[0].trim();
    const isAdminOrTrainer =
      userRole === 'admin' || userRole === 'admin2' || userRole === 'trainer';
    const isOwnMessage =
      normalize(targetMsg.authorName) === normalize(currentUsername) ||
      (Boolean(chatSenderName.trim()) &&
        normalize(targetMsg.authorName) === normalize(chatSenderName));

    if (!isAdminOrTrainer && !isOwnMessage) {
      showToast('Nur Trainer/Admin oder der Absender kann diese Nachricht löschen.');
      return;
    }

    recentlyDeletedChatIdsRef.current.set(messageId, Date.now());
    const nextMessages = latestStateRef.current.chatMessages.filter((m) => m.id !== messageId);
    latestStateRef.current.chatMessages = nextMessages;
    setChatMessages(nextMessages);
    safeSetItem('tghilgen04_chat_v4', JSON.stringify(nextMessages));

    const nextLog = appendActivityLog(
      'System',
      `Chat-Nachricht von "${targetMsg.authorName}" gelöscht`
    );
    void publishTeamStateToExpressRelay(
      {
        ...latestStateRef.current,
        chatMessages: nextMessages,
        activityLog: nextLog,
      },
      { sectionKeys: ['chatMessages', 'activityLog'] }
    );
    if (auth.currentUser?.emailVerified) {
      void publishChatSectionToCloud(
        nextMessages,
        latestStateRef.current.currentUsername,
        localPublishIdsRef
      );
    }
    scheduleAutoCloudSync({ chatMessages: nextMessages, activityLog: nextLog });
    showToast('Chat-Nachricht gelöscht! ✓');
  };

  // Dedicated Verkauf (Einkaufsliste & Verkaufs-Chat) Handlers
  const handleAddVerkaufItem = (
    material: string,
    quantity: string,
    unit: string,
    creatorName: string
  ) => {
    if (!requireWriteAccess('Verkauf-Liste')) return;
    const cleanMaterial = sanitizeVerkaufMaterialLabel(material);
    const newItem: VerkaufMaterialItem = {
      id: `vk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      material: cleanMaterial || material.trim(),
      quantity: quantity.trim(),
      unit: unit.trim(),
      isChecked: false,
      broughtBy: '',
      createdBy: creatorName.trim() || currentUsername,
      createdAt: new Date().toISOString(),
    };
    const nextItems = [...latestStateRef.current.verkaufItems, newItem];
    latestStateRef.current.verkaufItems = nextItems;
    setVerkaufItems(nextItems);
    safeSetItem('tghilgen04_verkauf_items_v4', JSON.stringify(nextItems));
    const nextLog = appendActivityLog(
      'System',
      `Verkauf-Material hinzugefügt: ${newItem.material}${newItem.quantity || newItem.unit ? ` (${[newItem.quantity, newItem.unit].filter(Boolean).join(' ')})` : ''}`
    );
    scheduleAutoCloudSync({ verkaufItems: nextItems, activityLog: nextLog });
    recordVisitorActivity('Verkauf', `Material eingetragen: ${newItem.material}`);
    showToast(`"${newItem.material}" zur Verkaufs-Liste hinzugefügt! ✓`);
  };

  const handleUpdateVerkaufItem = (
    itemId: string,
    updates: Partial<VerkaufMaterialItem>
  ) => {
    if (!requireWriteAccess('Verkauf-Eintrag')) return;
    const sanitizedUpdates =
      typeof updates.material === 'string'
        ? { ...updates, material: sanitizeVerkaufMaterialLabel(updates.material) }
        : updates;
    const target = latestStateRef.current.verkaufItems.find((i) => i.id === itemId);
    const nextItems = latestStateRef.current.verkaufItems.map((item) =>
      item.id === itemId ? { ...item, ...sanitizedUpdates } : item
    );
    latestStateRef.current.verkaufItems = nextItems;
    setVerkaufItems(nextItems);
    safeSetItem('tghilgen04_verkauf_items_v4', JSON.stringify(nextItems));
    scheduleAutoCloudSync({ verkaufItems: nextItems });
    if (updates.isChecked && target) {
      recordVisitorActivity(
        'Verkauf',
        `${target.material} übernommen${updates.broughtBy ? ` (${updates.broughtBy})` : ''}`
      );
    }
  };

  const handleDeleteVerkaufItem = (itemId: string) => {
    if (!requireWriteAccess('Verkauf-Material löschen')) return;
    const target = latestStateRef.current.verkaufItems.find((i) => i.id === itemId);
    if (!target) return;
    const nextItems = latestStateRef.current.verkaufItems.filter((i) => i.id !== itemId);
    latestStateRef.current.verkaufItems = nextItems;
    setVerkaufItems(nextItems);
    safeSetItem('tghilgen04_verkauf_items_v4', JSON.stringify(nextItems));
    const nextLog = appendActivityLog(
      'System',
      `Verkauf-Material "${target.material}" entfernt`
    );
    scheduleAutoCloudSync({ verkaufItems: nextItems, activityLog: nextLog });
    recordVisitorActivity('Verkauf', `Material entfernt: ${target.material}`);
    showToast(`"${target.material}" entfernt. ✓`);
  };

  const handleUpdateVerkaufMeta = (meta: VerkaufListMeta) => {
    if (!requireWriteAccess('Verkauf-Spielinfo')) return;
    latestStateRef.current.verkaufMeta = meta;
    setVerkaufMeta(meta);
    safeSetItem('tghilgen04_verkauf_meta_v4', JSON.stringify(meta));
    scheduleAutoCloudSync({ verkaufMeta: meta });
  };

  const handleClearVerkaufItems = () => {
    if (userRole !== 'admin' && userRole !== 'admin2') {
      showToast('Nur Admin kann die gesamte Einkaufsliste leeren.');
      return;
    }
    latestStateRef.current.verkaufItems = [];
    setVerkaufItems([]);
    safeSetItem('tghilgen04_verkauf_items_v4', JSON.stringify([]));
    const nextLog = appendActivityLog('System', 'Verkauf-Einkaufsliste komplett geleert (Admin)');
    scheduleAutoCloudSync({ verkaufItems: [], activityLog: nextLog });
    showToast('Einkaufsliste vollständig geleert! ✓');
  };

  const handleSendVerkaufMessage = (content: string, senderName: string) => {
    if (!requireWriteAccess('Verkaufs-Chat')) return;
    const cleanSender = senderName.trim();
    if (!cleanSender) {
      showToast('Bitte zuerst deinen Namen eintragen!');
      return;
    }
    setChatSenderName(cleanSender);
    const roleLabel: ChatMessage['authorRole'] =
      userRole === 'admin'
        ? 'Admin'
        : userRole === 'kasse' || userRole === 'kassenwart'
        ? 'Kassenwart'
        : 'Mitglied';
    const newMsg: ChatMessage = {
      id: `vmsg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      authorName: cleanSender,
      authorRole: roleLabel,
      content,
      category: 'Allgemein',
      timestamp:
        new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr',
    };
    const nextMessages = [...latestStateRef.current.verkaufMessages, newMsg];
    latestStateRef.current.verkaufMessages = nextMessages;
    setVerkaufMessages(nextMessages);
    safeSetItem('tghilgen04_verkauf_messages_v4', JSON.stringify(nextMessages));
    scheduleAutoCloudSync({ verkaufMessages: nextMessages });
    recordVisitorActivity('Verkauf', `Nachricht im Verkaufs-Chat (${cleanSender})`);
  };

  const handleDeleteVerkaufMessage = (messageId: string) => {
    if (!requireWriteAccess('Verkaufs-Chat löschen')) return;
    const targetMsg = latestStateRef.current.verkaufMessages.find((m) => m.id === messageId);
    if (!targetMsg) return;
    const normalize = (s: string) => s.toLowerCase().split(' (')[0].trim();
    const isAdminOrTrainer =
      userRole === 'admin' || userRole === 'admin2' || userRole === 'trainer';
    const isOwn =
      normalize(targetMsg.authorName) === normalize(currentUsername) ||
      (Boolean(chatSenderName.trim()) &&
        normalize(targetMsg.authorName) === normalize(chatSenderName));

    if (!isAdminOrTrainer && !isOwn) {
      showToast('Nur Trainer/Admin oder der Absender kann diese Nachricht löschen.');
      return;
    }

    const nextMessages = latestStateRef.current.verkaufMessages.filter((m) => m.id !== messageId);
    latestStateRef.current.verkaufMessages = nextMessages;
    setVerkaufMessages(nextMessages);
    safeSetItem('tghilgen04_verkauf_messages_v4', JSON.stringify(nextMessages));
    const nextLog = appendActivityLog(
      'System',
      `Verkaufs-Chat Nachricht von "${targetMsg.authorName}" gelöscht`
    );
    scheduleAutoCloudSync({ verkaufMessages: nextMessages, activityLog: nextLog });
    showToast('Nachricht im Verkaufs-Chat gelöscht! ✓');
  };

  // Dedicated Carpool Handlers (Requires freigegebener Login; Gast nur Lesen)
  const handleAddCarpoolRide = (rideData: Omit<CarpoolRide, 'id'>) => {
    if (!requireWriteAccess('Fahrt anbieten')) return;
    const newRide: CarpoolRide = {
      ...rideData,
      id: `ride-${Date.now()}`,
    };
    const nextRides = [newRide, ...carpoolRides];
    setCarpoolRides(nextRides);
    scheduleAutoCloudSync({ carpoolRides: nextRides });
    recordVisitorActivity('Fahrgemeinschaft', `Fahrt angeboten von ${newRide.driverName}`);
    showToast(`Fahrt für ${newRide.driverName} erfolgreich eingestellt! 🚗`);
  };

  const handleBookSeat = (rideId: string, passengerName: string) => {
    if (!requireWriteAccess('Sitzplatz buchen')) return;
    let changed = false;
    let driverName = '';
    const nextRides = carpoolRides.map((r) => {
      if (r.id !== rideId) return r;
      if (r.passengers.includes(passengerName)) {
        showToast(`${passengerName} ist bereits in diesem Auto eingetragen.`);
        return r;
      }
      if (r.passengers.length >= r.totalSeats - 1) {
        showToast('Dieses Auto ist leider bereits voll besetzt.');
        return r;
      }
      changed = true;
      driverName = r.driverName;
      showToast(`🟢 Platz für ${passengerName} bei ${r.driverName} gebucht!`);
      return {
        ...r,
        passengers: [...r.passengers, passengerName],
      };
    });
    if (changed) {
      setCarpoolRides(nextRides);
      scheduleAutoCloudSync({ carpoolRides: nextRides });
      recordVisitorActivity(
        'Fahrgemeinschaft',
        `Platz gebucht für ${passengerName} bei ${driverName}`
      );
    }
  };

  const handleFreeSeat = (rideId: string, passengerName: string) => {
    if (!requireWriteAccess('Sitzplatz freigeben')) return;
    const nextRides = carpoolRides.map((r) => {
      if (r.id !== rideId) return r;
      showToast(`${passengerName} hat den Sitzplatz freigegeben.`);
      return {
        ...r,
        passengers: r.passengers.filter((p) => p !== passengerName),
      };
    });
    setCarpoolRides(nextRides);
    scheduleAutoCloudSync({ carpoolRides: nextRides });
    recordVisitorActivity('Fahrgemeinschaft', `Platz freigegeben: ${passengerName}`);
  };

  const handleDeleteRide = (rideId: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann eine Fahrt komplett löschen.');
      return;
    }
    const nextRides = carpoolRides.filter((r) => r.id !== rideId);
    setCarpoolRides(nextRides);
    scheduleAutoCloudSync({ carpoolRides: nextRides });
    showToast('Fahrt gelöscht.');
  };

  const handleUpdateRide = (rideId: string, updated: Partial<Omit<CarpoolRide, 'id'>>) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann eine bereitgestellte Fahrt ändern.');
      return;
    }
    const target = carpoolRides.find((r) => r.id === rideId);
    if (!target) return;
    const nextRides = carpoolRides.map((r) => {
      if (r.id !== rideId) return r;
      const nextSeats =
        typeof updated.totalSeats === 'number' ? Math.max(2, updated.totalSeats) : r.totalSeats;
      const maxPassengers = Math.max(1, nextSeats - 1);
      const nextPassengers = Array.isArray(updated.passengers)
        ? updated.passengers.slice(0, maxPassengers)
        : r.passengers.slice(0, maxPassengers);
      return {
        ...r,
        ...updated,
        totalSeats: nextSeats,
        passengers: nextPassengers,
      };
    });
    setCarpoolRides(nextRides);
    scheduleAutoCloudSync({ carpoolRides: nextRides });
    const driverLabel = updated.driverName || target.driverName;
    appendActivityLog('System', `Fahrgemeinschaft geändert: Fahrt von ${driverLabel}`);
    recordVisitorActivity('Fahrgemeinschaft', `Fahrt geändert: ${driverLabel}`);
    showToast(`Fahrt von ${driverLabel} aktualisiert! ✓`);
  };

  const handleAddCarpoolRequest = (reqData: Omit<CarpoolRequest, 'id' | 'status'>) => {
    if (!requireWriteAccess('Mitfahrgesuch')) return;
    const newReq: CarpoolRequest = {
      ...reqData,
      id: `req-${Date.now()}`,
      status: 'offen',
    };
    const nextReqs = [newReq, ...carpoolRequests];
    setCarpoolRequests(nextReqs);
    scheduleAutoCloudSync({ carpoolRequests: nextReqs });
    recordVisitorActivity('Fahrgemeinschaft', `Mitfahrgesuch für ${newReq.playerName}`);
    showToast(`Mitfahrgesuch für ${newReq.playerName} erfolgreich veröffentlicht! 🙋`);
  };

  const handleAssignRequestToRide = (requestId: string, rideId: string, playerName: string) => {
    if (!requireWriteAccess('Mitfahrer aufnehmen')) return;
    const targetRide = carpoolRides.find((r) => r.id === rideId);
    let nextRides = carpoolRides;
    if (
      targetRide &&
      !targetRide.passengers.includes(playerName) &&
      targetRide.passengers.length < targetRide.totalSeats - 1
    ) {
      nextRides = carpoolRides.map((r) =>
        r.id === rideId ? { ...r, passengers: [...r.passengers, playerName] } : r
      );
      setCarpoolRides(nextRides);
    }

    const nextReqs = carpoolRequests.map((r) =>
      r.id === requestId ? { ...r, status: 'vermittelt' as const, assignedDriver: rideId } : r
    );
    setCarpoolRequests(nextReqs);
    scheduleAutoCloudSync({ carpoolRides: nextRides, carpoolRequests: nextReqs });
    recordVisitorActivity('Fahrgemeinschaft', `${playerName} ins Auto aufgenommen`);
    showToast(`${playerName} ins Auto aufgenommen & Gesuch als vermittelt markiert! ✓`);
  };

  const handleDeleteCarpoolRequest = (requestId: string) => {
    if (!requireWriteAccess('Mitfahrgesuch entfernen')) return;
    const nextReqs = carpoolRequests.filter((r) => r.id !== requestId);
    setCarpoolRequests(nextReqs);
    scheduleAutoCloudSync({ carpoolRequests: nextReqs });
    showToast('Mitfahrgesuch entfernt.');
  };

  // RSVP update handler (Training & Spiel absagen/zusagen nur mit Login; Spieler/Eltern nur für eigenes Kind + Trainings-Frist)
  const handleUpdateRSVP = (
    eventId: string,
    playerId: string,
    playerName: string,
    status: RSVPStatus,
    reason?: string,
    note?: string
  ) => {
    if (!requireWriteAccess('Teilnahme / Absage')) return;
    const basePlayers = latestStateRef.current.players;
    const baseEvents = latestStateRef.current.events;
    const matchedPlayer = basePlayers.find(
      (p) =>
        p.id === playerId ||
        p.firstName.toLowerCase() === playerName.toLowerCase().trim() ||
        `${p.firstName} ${p.lastName}`.toLowerCase() === playerName.toLowerCase().trim()
    );
    const resolvedPlayerId = matchedPlayer?.id || playerId || `p-${Date.now()}`;
    const resolvedPlayerName = matchedPlayer?.firstName || playerName;
    const targetEv = baseEvents.find((ev) => ev.id === eventId);

    if (userRole === 'mitglied') {
      const permittedIds = resolveAllowedPlayerIdsForMember(
        userRole,
        latestStateRef.current.currentUsername,
        accountSessionRef.current,
        latestStateRef.current.memberAccounts,
        basePlayers
      );
      if (!permittedIds || !permittedIds.includes(resolvedPlayerId)) {
        showToast(
          accountSessionRef.current.accountType === 'eltern'
            ? '🔒 Eltern können nur für das eigene verknüpfte Kind zu- oder absagen.'
            : '🔒 Spieler können nur für ihr eigenes Profil zu- oder absagen.'
        );
        return;
      }

      const cutoffHours = latestStateRef.current.clubProfile.absageCutoffHours ?? 2;
      if (
        targetEv &&
        targetEv.type === 'training' &&
        status === 'abgesagt' &&
        getTrainingCutoffInfo(targetEv, cutoffHours).isLocked
      ) {
        showToast(
          `🔒 Absage-Frist abgelaufen! Trainingsabsagen sind nur bis ${cutoffHours} Std. vor Beginn möglich.`
        );
        return;
      }
    }

    const nextEvents = baseEvents.map((ev) => {
      if (ev.id !== eventId) return ev;
      const baseAttendees = Array.isArray(ev.attendees) ? ev.attendees : [];
      const existingIdx = baseAttendees.findIndex(
        (a) =>
          a.playerId === resolvedPlayerId ||
          a.playerName.toLowerCase() === resolvedPlayerName.toLowerCase()
      );
      const newAttendees = [...baseAttendees];
      if (existingIdx >= 0) {
        newAttendees[existingIdx] = {
          ...newAttendees[existingIdx],
          playerId: resolvedPlayerId,
          playerName: resolvedPlayerName,
          status,
          reason:
            status === 'zugesagt' || status === 'offen'
              ? undefined
              : reason !== undefined
              ? reason
              : newAttendees[existingIdx].reason,
          note: note !== undefined ? note : newAttendees[existingIdx].note,
        };
      } else {
        newAttendees.push({
          playerId: resolvedPlayerId,
          playerName: resolvedPlayerName,
          status,
          reason: status === 'zugesagt' || status === 'offen' ? undefined : reason,
          note,
        });
      }
      return {
        ...ev,
        attendees: newAttendees,
      };
    });
    lastLocalEventsSaveAtRef.current = Date.now();
    latestStateRef.current.events = nextEvents;
    setEvents(nextEvents);

    // Auto-sync Kader attendance counts for non-manual players
    let nextPlayers = basePlayers;
    if (matchedPlayer && matchedPlayer.statsMode !== 'manual') {
      const counts = computeCalendarAttendanceCounts(matchedPlayer, nextEvents);
      const matchTotal = counts.calMatchDabei + counts.calMatchFehlt;
      const trainTotal = counts.calTrainDabei + counts.calTrainFehlt;
      const trainPct = trainTotal > 0 ? Math.round((counts.calTrainDabei / trainTotal) * 100) : 0;

      nextPlayers = basePlayers.map((p) =>
        p.id === matchedPlayer.id
          ? {
              ...p,
              matchesPlayed: counts.calMatchDabei,
              matchesMissedCount: counts.calMatchFehlt,
              matchesTotalCount: matchTotal,
              trainingAttendedCount: counts.calTrainDabei,
              trainingMissedCount: counts.calTrainFehlt,
              trainingTotalCount: trainTotal,
              trainingAttendancePercent: trainPct,
            }
          : p
      );
      latestStateRef.current.players = nextPlayers;
      setPlayers(nextPlayers);
    }

    const statusText =
      status === 'zugesagt'
        ? 'Dabei (Zugesagt) ✓'
        : status === 'abgesagt'
        ? `Fehlt (Abgesagt${reason ? `: ${reason}` : ''}) ✗`
        : status === 'unsicher'
        ? 'Unsicher ?'
        : 'Offen –';

    const nextLog = appendActivityLog(
      'Kalender',
      `Status für ${resolvedPlayerName} bei "${targetEv?.title || eventId}" auf "${statusText}" gesetzt`
    );
    scheduleAutoCloudSync({ events: nextEvents, players: nextPlayers, activityLog: nextLog });
    recordVisitorActivity(
      'Kalender',
      `${resolvedPlayerName}: ${statusText} (${targetEv?.title || eventId})`
    );

    if (status === 'abgesagt') {
      notifyAdminRsvpAbsage(targetEv, resolvedPlayerId, resolvedPlayerName, reason, note);
    }

    showToast(`Rückmeldung für ${resolvedPlayerName}: ${statusText}`);
  };

  // Batch RSVP update handler (Benotung-style all-players attendance modal)
  const handleBatchUpdateRSVP = (
    eventId: string,
    updates: Record<string, { status: RSVPStatus; reason?: string; note?: string }>
  ) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann die gesamte Kader-Teilnahme verwalten.');
      return;
    }

    lastLocalEventsSaveAtRef.current = Date.now();
    const baseEvents = latestStateRef.current.events || events;
    const basePlayers = latestStateRef.current.players || players;
    const nextEvents = baseEvents.map((ev) => {
      if (ev.id !== eventId) return ev;
      const nextAttendees = [...(ev.attendees || [])];

      for (const [playerId, entry] of Object.entries(updates)) {
        const matchedPlayer = basePlayers.find((p) => p.id === playerId);
        const resolvedId = matchedPlayer?.id || playerId;
        const resolvedName = matchedPlayer?.firstName || playerId;

        const idx = nextAttendees.findIndex(
          (a) =>
            a.playerId === resolvedId ||
            a.playerName.toLowerCase() === resolvedName.toLowerCase()
        );

        const cleanReason =
          entry.status === 'zugesagt' || entry.status === 'offen'
            ? undefined
            : entry.reason?.trim() || undefined;
        const cleanNote = entry.note?.trim() || undefined;

        if (idx >= 0) {
          nextAttendees[idx] = {
            ...nextAttendees[idx],
            playerId: resolvedId,
            playerName: resolvedName,
            status: entry.status,
            reason: cleanReason,
            note: cleanNote,
          };
        } else if (entry.status !== 'offen' || cleanNote) {
          nextAttendees.push({
            playerId: resolvedId,
            playerName: resolvedName,
            status: entry.status,
            reason: cleanReason,
            note: cleanNote,
          });
        }
      }

      return {
        ...ev,
        attendees: nextAttendees,
      };
    });
    latestStateRef.current.events = nextEvents;
    setEvents(nextEvents);

    // Recompute calendar-derived stats for all non-manual players
    const nextPlayers = basePlayers.map((p) => {
      if (p.statsMode === 'manual') return p;
      const counts = computeCalendarAttendanceCounts(p, nextEvents);
      const matchTotal = counts.calMatchDabei + counts.calMatchFehlt;
      const trainTotal = counts.calTrainDabei + counts.calTrainFehlt;
      const trainPct = trainTotal > 0 ? Math.round((counts.calTrainDabei / trainTotal) * 100) : 0;
      return {
        ...p,
        matchesPlayed: counts.calMatchDabei,
        matchesMissedCount: counts.calMatchFehlt,
        matchesTotalCount: matchTotal,
        trainingAttendedCount: counts.calTrainDabei,
        trainingMissedCount: counts.calTrainFehlt,
        trainingTotalCount: trainTotal,
        trainingAttendancePercent: trainPct,
      };
    });
    latestStateRef.current.players = nextPlayers;
    setPlayers(nextPlayers);

    scheduleAutoCloudSync({ events: nextEvents, players: nextPlayers });

    const prevEventForRsvp = baseEvents.find((ev) => ev.id === eventId);
    for (const [playerId, entry] of Object.entries(updates)) {
      if (entry.status !== 'abgesagt') continue;
      const matchedPlayer = players.find((p) => p.id === playerId);
      const resolvedId = matchedPlayer?.id || playerId;
      const resolvedName = matchedPlayer?.firstName || playerId;
      const prevAtt = (prevEventForRsvp?.attendees || []).find(
        (a) => a.playerId === resolvedId || a.playerName.toLowerCase() === resolvedName.toLowerCase()
      );
      if (prevAtt?.status !== 'abgesagt') {
        notifyAdminRsvpAbsage(prevEventForRsvp, resolvedId, resolvedName, entry.reason, entry.note);
      }
    }

    const values = Object.values(updates);
    const dabeiCount = values.filter((v) => v.status === 'zugesagt').length;
    const fehltCount = values.filter((v) => v.status === 'abgesagt').length;
    const unsicherCount = values.filter((v) => v.status === 'unsicher').length;
    showToast(
      `Teilnahme gespeichert: ${dabeiCount} Dabei · ${unsicherCount} Unsicher · ${fehltCount} Fehlt ✓`
    );
  };

  // Atomic save for unified Kalender modal (Attendance Dabei/Unsicher/Fehlt + 1–10 Performance Ratings)
  const handleSaveEventAttendanceAndRatings = (
    eventId: string,
    attendanceUpdates: Record<string, { status: RSVPStatus; reason?: string; note?: string }>,
    ratings: Record<string, EventPerformanceRating>,
    autoArchiveIfRated = true
  ) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Teilnahme und Leistungsnoten speichern.');
      return;
    }

    lastLocalEventsSaveAtRef.current = Date.now();
    const baseEvents = latestStateRef.current.events || events;
    const basePlayers = latestStateRef.current.players || players;
    const hasAnyRatings = Object.values(ratings).some(
      (r) =>
        r &&
        ((typeof r.score === 'number' && r.score > 0) ||
          (typeof r.goals === 'number' && r.goals > 0) ||
          (typeof r.yellowCards === 'number' && r.yellowCards > 0) ||
          (typeof r.redCards === 'number' && r.redCards > 0))
    );
    const shouldAutoArchive = Boolean(autoArchiveIfRated && hasAnyRatings);
    const targetEvForSave = baseEvents.find((e) => e.id === eventId);
    const todayBerlinIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Berlin' });
    const hasAttendanceDecisions = Object.values(attendanceUpdates).some(
      (entry) => entry.status === 'zugesagt' || entry.status === 'abgesagt'
    );
    const shouldMarkCompleted =
      shouldAutoArchive ||
      Boolean(
        targetEvForSave &&
          targetEvForSave.date <= todayBerlinIso &&
          hasAttendanceDecisions
      );

    const rawNextEvents = baseEvents.map((ev) => {
      if (ev.id !== eventId) return ev;
      const nextAttendees = [...(ev.attendees || [])];

      for (const [playerId, entry] of Object.entries(attendanceUpdates)) {
        const matchedPlayer = basePlayers.find((p) => p.id === playerId);
        const resolvedId = matchedPlayer?.id || playerId;
        const resolvedName = matchedPlayer?.firstName || playerId;

        const idx = nextAttendees.findIndex(
          (a) =>
            a.playerId === resolvedId ||
            a.playerName.toLowerCase() === resolvedName.toLowerCase()
        );

        const cleanReason =
          entry.status === 'zugesagt' || entry.status === 'offen'
            ? undefined
            : entry.reason?.trim() || undefined;
        const cleanNote = entry.note?.trim() || undefined;

        if (idx >= 0) {
          nextAttendees[idx] = {
            ...nextAttendees[idx],
            playerId: resolvedId,
            playerName: resolvedName,
            status: entry.status,
            reason: cleanReason,
            note: cleanNote,
          };
        } else if (entry.status !== 'offen' || cleanNote) {
          nextAttendees.push({
            playerId: resolvedId,
            playerName: resolvedName,
            status: entry.status,
            reason: cleanReason,
            note: cleanNote,
          });
        }
      }

      return {
        ...ev,
        attendees: nextAttendees,
        performanceRatings: ratings,
        ...(shouldMarkCompleted ? { isCompleted: true } : {}),
        ...(shouldAutoArchive ? { isCompleted: true, isArchived: true } : {}),
      };
    });
    const nextEvents = ensureUpcomingTrainingsCount(rawNextEvents, 6);

    const nextPlayers = basePlayers.map((p) => {
      let updatedPlayer: Player = { ...p };

      if (p.statsMode !== 'manual') {
        const counts = computeCalendarAttendanceCounts(p, nextEvents);
        const matchTotal = counts.calMatchDabei + counts.calMatchFehlt;
        const trainTotal = counts.calTrainDabei + counts.calTrainFehlt;
        const trainPct = trainTotal > 0 ? Math.round((counts.calTrainDabei / trainTotal) * 100) : 0;
        updatedPlayer = {
          ...updatedPlayer,
          matchesPlayed: counts.calMatchDabei,
          matchesMissedCount: counts.calMatchFehlt,
          matchesTotalCount: matchTotal,
          trainingAttendedCount: counts.calTrainDabei,
          trainingMissedCount: counts.calTrainFehlt,
          trainingTotalCount: trainTotal,
          trainingAttendancePercent: trainPct,
        };
      }

      const matchScores: number[] = [];
      const trainingScores: number[] = [];
      let matchGoals = 0;
      let matchYellowCards = 0;
      let matchRedCards = 0;
      for (const ev of nextEvents) {
        const r = ev.performanceRatings?.[p.id];
        if (r && typeof r.score === 'number' && r.score > 0) {
          if (ev.type === 'training') trainingScores.push(r.score);
          else if (ev.type === 'spiel' || ev.type === 'turnier') matchScores.push(r.score);
        }
        if ((ev.type === 'spiel' || ev.type === 'turnier') && r) {
          if (typeof r.goals === 'number' && r.goals > 0) {
            matchGoals += Math.max(0, Math.floor(r.goals));
          }
          if (typeof r.yellowCards === 'number' && r.yellowCards > 0) {
            matchYellowCards += Math.max(0, Math.floor(r.yellowCards));
          }
          if (typeof r.redCards === 'number' && r.redCards > 0) {
            matchRedCards += Math.max(0, Math.floor(r.redCards));
          }
        }
      }
      updatedPlayer.goals = matchGoals;
      updatedPlayer.yellowCards = matchYellowCards;
      updatedPlayer.redCards = matchRedCards;

      if (matchScores.length > 0) {
        const avgMatch =
          Math.round((matchScores.reduce((a, b) => a + b, 0) / matchScores.length) * 10) / 10;
        updatedPlayer.lastMatchGrade = avgMatch;
        updatedPlayer.matchPerformanceScore = Math.round(avgMatch * 10);
      } else {
        delete updatedPlayer.lastMatchGrade;
      }
      if (trainingScores.length > 0) {
        const avgTrain =
          Math.round((trainingScores.reduce((a, b) => a + b, 0) / trainingScores.length) * 10) / 10;
        updatedPlayer.lastTrainingGrade = avgTrain;
        updatedPlayer.trainingPerformanceScore = Math.round(avgTrain * 10);
      } else {
        delete updatedPlayer.lastTrainingGrade;
      }
      const allScores = [...matchScores, ...trainingScores];
      if (allScores.length > 0) {
        updatedPlayer.starRating = Math.max(
          1,
          Math.min(10, Math.round((allScores.reduce((a, b) => a + b, 0) / allScores.length) * 10) / 10)
        );
        updatedPlayer.starRatingMode = 'auto';
      }

      return updatedPlayer;
    });

    const targetEv = baseEvents.find((e) => e.id === eventId);
    for (const [playerId, entry] of Object.entries(attendanceUpdates)) {
      if (entry.status !== 'abgesagt') continue;
      const matchedPlayer = basePlayers.find((p) => p.id === playerId);
      const resolvedId = matchedPlayer?.id || playerId;
      const resolvedName = matchedPlayer?.firstName || playerId;
      const prevAtt = (targetEv?.attendees || []).find(
        (a) => a.playerId === resolvedId || a.playerName.toLowerCase() === resolvedName.toLowerCase()
      );
      if (prevAtt?.status !== 'abgesagt') {
        notifyAdminRsvpAbsage(targetEv, resolvedId, resolvedName, entry.reason, entry.note);
      }
    }
    latestStateRef.current.events = nextEvents;
    latestStateRef.current.players = nextPlayers;
    setEvents(nextEvents);
    setPlayers(nextPlayers);

    let nextNominationsForSync: MatchNomination[] | undefined;
    let clearedNomination = false;
    if (hasAnyRatings && targetEv && (targetEv.type === 'spiel' || targetEv.type === 'turnier')) {
      const res = clearNominationForMatch(latestStateRef.current.nominations || nominations, targetEv);
      if (res.didClear) {
        clearedNomination = true;
        lastLocalNominationSaveAtRef.current = Date.now();
        latestStateRef.current.nominations = res.nextNominations;
        setNominations(res.nextNominations);
        safeSetItem('tghilgen04_nominations_v4', JSON.stringify(res.nextNominations));
        nextNominationsForSync = res.nextNominations;
      }
    }

    const ratedCount = Object.values(ratings).filter(
      (r) => r && typeof r.score === 'number' && r.score > 0
    ).length;
    const nextLog = appendActivityLog(
      'Kalender',
      `Teilnahme & Noten für "${targetEv?.title || eventId}" gespeichert (${ratedCount} Noten)${shouldAutoArchive ? ' & ins Archiv verschoben' : ''}${clearedNomination ? ' & Nominierungsliste geleert' : ''}`
    );
    scheduleAutoCloudSync(
      {
        events: nextEvents,
        players: nextPlayers,
        activityLog: nextLog,
        ...(nextNominationsForSync ? { nominations: nextNominationsForSync } : {}),
      },
      { immediate: true }
    );

    showToast(
      shouldAutoArchive
        ? `Teilnahme & Leistungsnoten gespeichert (${ratedCount} Noten) & automatisch ins Archiv verschoben${clearedNomination ? ' & Nominierung geleert' : ''}! ✓`
        : `Teilnahme & Leistungsnoten gespeichert (${ratedCount} Noten)${clearedNomination ? ' & Nominierung geleert' : ''}! ✓`
    );
  };

  // Race-free instant single-player grade dropdown update directly on Kalender card
  const handleQuickUpdatePlayerRating = (eventId: string, playerId: string, score: number) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Leistungsnoten vergeben.');
      return;
    }

    lastLocalEventsSaveAtRef.current = Date.now();
    const baseEvents = latestStateRef.current.events || events;
    const basePlayers = latestStateRef.current.players || players;
    const targetEv = baseEvents.find((ev) => ev.id === eventId);
    const targetPlayer = basePlayers.find((p) => p.id === playerId);
    const playerLabel = targetPlayer?.firstName || playerId;

    const nextEvents = baseEvents.map((ev) => {
      if (ev.id !== eventId) return ev;
      const nextRatings = { ...(ev.performanceRatings || {}) };
      if (score <= 0) {
        delete nextRatings[playerId];
      } else {
        const existing = nextRatings[playerId];
        nextRatings[playerId] = {
          ...existing,
          score,
          updatedAt: new Date().toISOString(),
        };
      }
      return {
        ...ev,
        performanceRatings: nextRatings,
      };
    });

    const nextPlayers = basePlayers.map((p) => {
      let updated: Player = { ...p };
      if (p.statsMode !== 'manual') {
        const counts = computeCalendarAttendanceCounts(p, nextEvents);
        const matchTotal = counts.calMatchDabei + counts.calMatchFehlt;
        const trainTotal = counts.calTrainDabei + counts.calTrainFehlt;
        const trainPct = trainTotal > 0 ? Math.round((counts.calTrainDabei / trainTotal) * 100) : 0;
        updated = {
          ...updated,
          matchesPlayed: counts.calMatchDabei,
          matchesMissedCount: counts.calMatchFehlt,
          matchesTotalCount: matchTotal,
          trainingAttendedCount: counts.calTrainDabei,
          trainingMissedCount: counts.calTrainFehlt,
          trainingTotalCount: trainTotal,
          trainingAttendancePercent: trainPct,
        };
      }

      const matchScores: number[] = [];
      const trainingScores: number[] = [];
      let matchGoals = 0;
      let matchYellowCards = 0;
      let matchRedCards = 0;
      for (const ev of nextEvents) {
        const r = ev.performanceRatings?.[p.id];
        if (r && typeof r.score === 'number' && r.score > 0) {
          if (ev.type === 'training') trainingScores.push(r.score);
          else if (ev.type === 'spiel' || ev.type === 'turnier') matchScores.push(r.score);
        }
        if ((ev.type === 'spiel' || ev.type === 'turnier') && r) {
          if (typeof r.goals === 'number' && r.goals > 0) {
            matchGoals += Math.max(0, Math.floor(r.goals));
          }
          if (typeof r.yellowCards === 'number' && r.yellowCards > 0) {
            matchYellowCards += Math.max(0, Math.floor(r.yellowCards));
          }
          if (typeof r.redCards === 'number' && r.redCards > 0) {
            matchRedCards += Math.max(0, Math.floor(r.redCards));
          }
        }
      }
      updated.goals = matchGoals;
      updated.yellowCards = matchYellowCards;
      updated.redCards = matchRedCards;
      if (matchScores.length > 0) {
        const avgMatch =
          Math.round((matchScores.reduce((a, b) => a + b, 0) / matchScores.length) * 10) / 10;
        updated.lastMatchGrade = avgMatch;
        updated.matchPerformanceScore = Math.round(avgMatch * 10);
      } else {
        delete updated.lastMatchGrade;
      }
      if (trainingScores.length > 0) {
        const avgTrain =
          Math.round((trainingScores.reduce((a, b) => a + b, 0) / trainingScores.length) * 10) / 10;
        updated.lastTrainingGrade = avgTrain;
        updated.trainingPerformanceScore = Math.round(avgTrain * 10);
      } else {
        delete updated.lastTrainingGrade;
      }
      const allScores = [...matchScores, ...trainingScores];
      if (allScores.length > 0) {
        updated.starRating = Math.max(
          1,
          Math.min(10, Math.round((allScores.reduce((a, b) => a + b, 0) / allScores.length) * 10) / 10)
        );
        updated.starRatingMode = 'auto';
      }
      return updated;
    });

    latestStateRef.current.events = nextEvents;
    latestStateRef.current.players = nextPlayers;
    setEvents(nextEvents);
    setPlayers(nextPlayers);

    const nextLog = appendActivityLog(
      'Kalender',
      score > 0
        ? `Note für ${playerLabel} bei "${targetEv?.title || eventId}" auf ${score}/10 gesetzt`
        : `Note für ${playerLabel} bei "${targetEv?.title || eventId}" entfernt`
    );
    scheduleAutoCloudSync(
      { events: nextEvents, players: nextPlayers, activityLog: nextLog },
      { immediate: true }
    );
    showToast(
      score > 0
        ? `⭐ Note ${score}/10 für ${playerLabel} gespeichert! ✓`
        : `Note für ${playerLabel} entfernt.`
    );
  };

  // Instant Reset ("Abbrechen / Zurücksetzen") icon on Kalender player card: resets status -> offen and clears rating
  const handleResetPlayerEventEntry = (eventId: string, playerId: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Einträge zurücksetzen.');
      return;
    }

    const baseEvents = latestStateRef.current.events || events;
    const basePlayers = latestStateRef.current.players || players;
    const targetEv = baseEvents.find((ev) => ev.id === eventId);
    const targetPlayer = basePlayers.find((p) => p.id === playerId);
    const playerLabel = targetPlayer?.firstName || playerId;

    const nextEvents = baseEvents.map((ev) => {
      if (ev.id !== eventId) return ev;
      const nextAttendees = (ev.attendees || []).filter(
        (a) =>
          a.playerId !== playerId &&
          a.playerName.toLowerCase() !== playerLabel.toLowerCase()
      );
      const nextRatings = { ...(ev.performanceRatings || {}) };
      delete nextRatings[playerId];
      return {
        ...ev,
        attendees: nextAttendees,
        performanceRatings: nextRatings,
      };
    });

    const nextPlayers = basePlayers.map((p) => {
      let updated: Player = { ...p };
      if (p.statsMode !== 'manual') {
        const counts = computeCalendarAttendanceCounts(p, nextEvents);
        const matchTotal = counts.calMatchDabei + counts.calMatchFehlt;
        const trainTotal = counts.calTrainDabei + counts.calTrainFehlt;
        const trainPct = trainTotal > 0 ? Math.round((counts.calTrainDabei / trainTotal) * 100) : 0;
        updated = {
          ...updated,
          matchesPlayed: counts.calMatchDabei,
          matchesMissedCount: counts.calMatchFehlt,
          matchesTotalCount: matchTotal,
          trainingAttendedCount: counts.calTrainDabei,
          trainingMissedCount: counts.calTrainFehlt,
          trainingTotalCount: trainTotal,
          trainingAttendancePercent: trainPct,
        };
      }

      const matchScores: number[] = [];
      const trainingScores: number[] = [];
      let matchGoals = 0;
      let matchYellowCards = 0;
      let matchRedCards = 0;
      for (const ev of nextEvents) {
        const r = ev.performanceRatings?.[p.id];
        if (r && typeof r.score === 'number' && r.score > 0) {
          if (ev.type === 'training') trainingScores.push(r.score);
          else if (ev.type === 'spiel' || ev.type === 'turnier') matchScores.push(r.score);
        }
        if ((ev.type === 'spiel' || ev.type === 'turnier') && r) {
          if (typeof r.goals === 'number' && r.goals > 0) {
            matchGoals += Math.max(0, Math.floor(r.goals));
          }
          if (typeof r.yellowCards === 'number' && r.yellowCards > 0) {
            matchYellowCards += Math.max(0, Math.floor(r.yellowCards));
          }
          if (typeof r.redCards === 'number' && r.redCards > 0) {
            matchRedCards += Math.max(0, Math.floor(r.redCards));
          }
        }
      }
      updated.goals = matchGoals;
      updated.yellowCards = matchYellowCards;
      updated.redCards = matchRedCards;

      if (matchScores.length > 0) {
        const avgMatch =
          Math.round((matchScores.reduce((a, b) => a + b, 0) / matchScores.length) * 10) / 10;
        updated.lastMatchGrade = avgMatch;
        updated.matchPerformanceScore = Math.round(avgMatch * 10);
      } else {
        delete updated.lastMatchGrade;
      }
      if (trainingScores.length > 0) {
        const avgTrain =
          Math.round((trainingScores.reduce((a, b) => a + b, 0) / trainingScores.length) * 10) / 10;
        updated.lastTrainingGrade = avgTrain;
        updated.trainingPerformanceScore = Math.round(avgTrain * 10);
      } else {
        delete updated.lastTrainingGrade;
      }
      const allScores = [...matchScores, ...trainingScores];
      if (allScores.length > 0) {
        updated.starRating = Math.max(
          1,
          Math.min(10, Math.round((allScores.reduce((a, b) => a + b, 0) / allScores.length) * 10) / 10)
        );
        updated.starRatingMode = 'auto';
      }
      return updated;
    });

    lastLocalEventsSaveAtRef.current = Date.now();
    latestStateRef.current.events = nextEvents;
    latestStateRef.current.players = nextPlayers;
    setEvents(nextEvents);
    setPlayers(nextPlayers);

    const nextLog = appendActivityLog(
      'Kalender',
      `Status & Note für ${playerLabel} bei "${targetEv?.title || eventId}" zurückgesetzt`
    );
    scheduleAutoCloudSync({ events: nextEvents, players: nextPlayers, activityLog: nextLog });
    showToast(`Status & Note für ${playerLabel} zurückgesetzt! ✓`);
  };

  // Save current event ratings/attendance and move it into Archiv (promoting next training day to top)
  const handleArchiveTrainingEvent = (
    eventId: string,
    attendanceUpdates?: Record<string, { status: RSVPStatus; reason?: string; note?: string }>,
    ratings?: Record<string, EventPerformanceRating>
  ) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Termine ins Archiv speichern.');
      return;
    }

    lastLocalEventsSaveAtRef.current = Date.now();
    const baseEvents = latestStateRef.current.events || events;
    const basePlayers = latestStateRef.current.players || players;

    const nextEvents = ensureUpcomingTrainingsCount(
      baseEvents.map((ev) => {
        if (ev.id !== eventId) return ev;
        const nextAttendees = [...(ev.attendees || [])];

        if (attendanceUpdates) {
          for (const [playerId, entry] of Object.entries(attendanceUpdates)) {
            const matchedPlayer = basePlayers.find((p) => p.id === playerId);
            const resolvedId = matchedPlayer?.id || playerId;
            const resolvedName = matchedPlayer?.firstName || playerId;
            const idx = nextAttendees.findIndex(
              (a) =>
                a.playerId === resolvedId ||
                a.playerName.toLowerCase() === resolvedName.toLowerCase()
            );
            const cleanReason =
              entry.status === 'zugesagt' || entry.status === 'offen'
                ? undefined
                : entry.reason?.trim() || undefined;
            const cleanNote = entry.note?.trim() || undefined;

            if (idx >= 0) {
              nextAttendees[idx] = {
                ...nextAttendees[idx],
                playerId: resolvedId,
                playerName: resolvedName,
                status: entry.status,
                reason: cleanReason,
                note: cleanNote,
              };
            } else if (entry.status !== 'offen' || cleanNote) {
              nextAttendees.push({
                playerId: resolvedId,
                playerName: resolvedName,
                status: entry.status,
                reason: cleanReason,
                note: cleanNote,
              });
            }
          }
        }

        return {
          ...ev,
          attendees: nextAttendees,
          ...(ratings ? { performanceRatings: ratings } : {}),
          isCompleted: true,
          isArchived: true,
        };
      }),
      6
    );

    const nextPlayers = basePlayers.map((p) => {
      let updatedPlayer: Player = { ...p };

      if (p.statsMode !== 'manual') {
        const counts = computeCalendarAttendanceCounts(p, nextEvents);
        const matchTotal = counts.calMatchDabei + counts.calMatchFehlt;
        const trainTotal = counts.calTrainDabei + counts.calTrainFehlt;
        const trainPct = trainTotal > 0 ? Math.round((counts.calTrainDabei / trainTotal) * 100) : 0;
        updatedPlayer = {
          ...updatedPlayer,
          matchesPlayed: counts.calMatchDabei,
          matchesMissedCount: counts.calMatchFehlt,
          matchesTotalCount: matchTotal,
          trainingAttendedCount: counts.calTrainDabei,
          trainingMissedCount: counts.calTrainFehlt,
          trainingTotalCount: trainTotal,
          trainingAttendancePercent: trainPct,
        };
      }

      const matchScores: number[] = [];
      const trainingScores: number[] = [];
      let matchGoals = 0;
      let matchYellowCards = 0;
      let matchRedCards = 0;
      for (const ev of nextEvents) {
        const r = ev.performanceRatings?.[p.id];
        if (r && typeof r.score === 'number' && r.score > 0) {
          if (ev.type === 'training') trainingScores.push(r.score);
          else if (ev.type === 'spiel' || ev.type === 'turnier') matchScores.push(r.score);
        }
        if ((ev.type === 'spiel' || ev.type === 'turnier') && r) {
          if (typeof r.goals === 'number' && r.goals > 0) {
            matchGoals += Math.max(0, Math.floor(r.goals));
          }
          if (typeof r.yellowCards === 'number' && r.yellowCards > 0) {
            matchYellowCards += Math.max(0, Math.floor(r.yellowCards));
          }
          if (typeof r.redCards === 'number' && r.redCards > 0) {
            matchRedCards += Math.max(0, Math.floor(r.redCards));
          }
        }
      }
      updatedPlayer.goals = matchGoals;
      updatedPlayer.yellowCards = matchYellowCards;
      updatedPlayer.redCards = matchRedCards;
      if (matchScores.length > 0) {
        const avgMatch =
          Math.round((matchScores.reduce((a, b) => a + b, 0) / matchScores.length) * 10) / 10;
        updatedPlayer.lastMatchGrade = avgMatch;
        updatedPlayer.matchPerformanceScore = Math.round(avgMatch * 10);
      } else {
        delete updatedPlayer.lastMatchGrade;
      }
      if (trainingScores.length > 0) {
        const avgTrain =
          Math.round((trainingScores.reduce((a, b) => a + b, 0) / trainingScores.length) * 10) / 10;
        updatedPlayer.lastTrainingGrade = avgTrain;
        updatedPlayer.trainingPerformanceScore = Math.round(avgTrain * 10);
      } else {
        delete updatedPlayer.lastTrainingGrade;
      }
      const allScores = [...matchScores, ...trainingScores];
      if (allScores.length > 0) {
        updatedPlayer.starRating = Math.max(
          1,
          Math.min(10, Math.round((allScores.reduce((a, b) => a + b, 0) / allScores.length) * 10) / 10)
        );
        updatedPlayer.starRatingMode = 'auto';
      }

      return updatedPlayer;
    });

    const targetEv = baseEvents.find((e) => e.id === eventId);
    latestStateRef.current.events = nextEvents;
    latestStateRef.current.players = nextPlayers;
    setEvents(nextEvents);
    setPlayers(nextPlayers);

    const effectiveRatings = ratings || targetEv?.performanceRatings || {};
    const hasMatchRatings = Object.values(effectiveRatings).some(
      (r) =>
        r &&
        ((typeof r.score === 'number' && r.score > 0) ||
          (typeof r.goals === 'number' && r.goals > 0) ||
          (typeof r.yellowCards === 'number' && r.yellowCards > 0) ||
          (typeof r.redCards === 'number' && r.redCards > 0))
    );
    let nextNominationsForSync: MatchNomination[] | undefined;
    let clearedNomination = false;
    if (hasMatchRatings && targetEv && (targetEv.type === 'spiel' || targetEv.type === 'turnier')) {
      const res = clearNominationForMatch(latestStateRef.current.nominations || nominations, targetEv);
      if (res.didClear) {
        clearedNomination = true;
        lastLocalNominationSaveAtRef.current = Date.now();
        latestStateRef.current.nominations = res.nextNominations;
        setNominations(res.nextNominations);
        safeSetItem('tghilgen04_nominations_v4', JSON.stringify(res.nextNominations));
        nextNominationsForSync = res.nextNominations;
      }
    }

    const isTraining = targetEv?.type === 'training';
    const nextLog = appendActivityLog(
      'Kalender',
      `${isTraining ? 'Trainingstag' : 'Termin'} "${targetEv?.title || eventId}" gespeichert & ins Archiv verschoben${clearedNomination ? ' & Nominierungsliste geleert' : ''}`
    );
    scheduleAutoCloudSync({
      events: nextEvents,
      players: nextPlayers,
      activityLog: nextLog,
      ...(nextNominationsForSync ? { nominations: nextNominationsForSync } : {}),
    });
    showToast(
      isTraining
        ? 'Trainingstag gespeichert & ins Archiv verschoben! Nächstes Training ist jetzt oben ✓'
        : `Spiel / Termin gespeichert & ins Archiv verschoben${clearedNomination ? ' & Nominierung geleert' : ''}! ✓`
    );
  };

  const handleToggleEventArchive = (eventId: string, archived: boolean) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Termine archivieren oder wiederherstellen.');
      return;
    }
    lastLocalEventsSaveAtRef.current = Date.now();
    const baseEvents = latestStateRef.current.events || events;
    const basePlayers = latestStateRef.current.players || players;
    const nextEvents = ensureUpcomingTrainingsCount(
      baseEvents.map((ev) => {
        if (ev.id !== eventId) return ev;
        const cleanedNotes =
          !archived && ev.notes
            ? ev.notes
                .replace(/^Training abgesagt\s*\/\s*findet nicht statt\s*(?:[·|•-]\s*)?/i, '')
                .trim()
            : ev.notes;
        return {
          ...ev,
          isArchived: archived,
          isCompleted: archived,
          ...(!archived ? { isCancelled: false, notes: cleanedNotes || undefined } : {}),
        };
      }),
      6
    );
    const nextPlayers = basePlayers.map((p) => {
      if (p.statsMode === 'manual') return p;
      const counts = computeCalendarAttendanceCounts(p, nextEvents);
      const matchTotal = counts.calMatchDabei + counts.calMatchFehlt;
      const trainTotal = counts.calTrainDabei + counts.calTrainFehlt;
      const trainPct = trainTotal > 0 ? Math.round((counts.calTrainDabei / trainTotal) * 100) : 0;
      return {
        ...p,
        matchesPlayed: counts.calMatchDabei,
        matchesMissedCount: counts.calMatchFehlt,
        matchesTotalCount: matchTotal,
        trainingAttendedCount: counts.calTrainDabei,
        trainingMissedCount: counts.calTrainFehlt,
        trainingTotalCount: trainTotal,
        trainingAttendancePercent: trainPct,
      };
    });
    const targetEv = baseEvents.find((e) => e.id === eventId);
    latestStateRef.current.events = nextEvents;
    latestStateRef.current.players = nextPlayers;
    setEvents(nextEvents);
    setPlayers(nextPlayers);
    const nextLog = appendActivityLog(
      'Kalender',
      archived
        ? `Termin "${targetEv?.title || eventId}" archiviert`
        : `Termin "${targetEv?.title || eventId}" aus dem Archiv wiederhergestellt`
    );
    scheduleAutoCloudSync({ events: nextEvents, players: nextPlayers, activityLog: nextLog });
    showToast(archived ? 'Termin ins Archiv verschoben ✓' : 'Termin zurück in Kalender geholt ✓');
  };

  const handleCancelTrainingEvent = (eventId: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann ein Training absagen.');
      return;
    }
    lastLocalEventsSaveAtRef.current = Date.now();
    const baseEvents = latestStateRef.current.events || events;
    const basePlayers = latestStateRef.current.players || players;
    const targetEv = baseEvents.find((e) => e.id === eventId);
    if (!targetEv) return;

    const cancelPrefix = 'Training abgesagt / findet nicht statt';
    const nextEvents = ensureUpcomingTrainingsCount(
      baseEvents.map((ev) => {
        if (ev.id !== eventId) return ev;
        const existingNotes = (ev.notes || '').trim();
        const updatedNotes = existingNotes.toLowerCase().includes('training abgesagt')
          ? existingNotes
          : existingNotes
            ? `${cancelPrefix} · ${existingNotes}`
            : cancelPrefix;
        return {
          ...ev,
          isCancelled: true,
          isCompleted: true,
          isArchived: true,
          notes: updatedNotes,
        };
      }),
      6
    );

    const nextPlayers = basePlayers.map((p) => {
      if (p.statsMode === 'manual') return p;
      const counts = computeCalendarAttendanceCounts(p, nextEvents);
      const matchTotal = counts.calMatchDabei + counts.calMatchFehlt;
      const trainTotal = counts.calTrainDabei + counts.calTrainFehlt;
      const trainPct = trainTotal > 0 ? Math.round((counts.calTrainDabei / trainTotal) * 100) : 0;
      return {
        ...p,
        matchesPlayed: counts.calMatchDabei,
        matchesMissedCount: counts.calMatchFehlt,
        matchesTotalCount: matchTotal,
        trainingAttendedCount: counts.calTrainDabei,
        trainingMissedCount: counts.calTrainFehlt,
        trainingTotalCount: trainTotal,
        trainingAttendancePercent: trainPct,
      };
    });

    latestStateRef.current.events = nextEvents;
    latestStateRef.current.players = nextPlayers;
    setEvents(nextEvents);
    setPlayers(nextPlayers);

    // Send live cancellation push notification & suppress any 3h reminder for this cancelled training
    const nowMs = Date.now();
    const dtObj = new Date(`${targetEv.date}T12:00:00`);
    const formattedDate = isNaN(dtObj.getTime())
      ? targetEv.date
      : dtObj.toLocaleDateString('de-DE', {
          weekday: 'long',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });
    const timeLabel = targetEv.time ? `${targetEv.time} Uhr` : '18:30 Uhr';
    const locationHint = targetEv.location ? ` (${targetEv.location})` : '';
    const cancelAnn: Announcement = {
      id: `cancel-train-${targetEv.id}-${nowMs}`,
      title: `🚫 Training abgesagt: ${formattedDate}`,
      date: `${new Date(nowMs).toLocaleDateString('de-DE', {
        timeZone: 'Europe/Berlin',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })} · ${new Date(nowMs).toLocaleTimeString('de-DE', {
        timeZone: 'Europe/Berlin',
        hour: '2-digit',
        minute: '2-digit',
      })} Uhr`,
      author:
        userRole === 'admin' || userRole === 'admin2'
          ? 'Nihat Gökler (Trainer / Admin)'
          : currentUsername,
      badge: 'Wichtig',
      content: `Wichtige Info: Das ${targetEv.title || 'Training'} am ${formattedDate} um ${timeLabel}${locationHint} wurde abgesagt und findet nicht statt.`,
      isPushNotification: true,
      targetType: 'all',
      targetGroup: 'alle',
      targetLabel: 'Alle Spieler & Eltern',
      createdAtMs: nowMs,
    };

    const existingAnns = latestStateRef.current.announcements || [];
    const staleReminderPrefix = `auto-rem-${targetEv.id}-`;
    const removedAutoRemIds: string[] = [];
    const filteredAnns = existingAnns.filter((ann) => {
      if (ann.id.startsWith(staleReminderPrefix)) {
        removedAutoRemIds.push(ann.id);
        deletedAnnouncementIdsRef.current.add(ann.id);
        return false;
      }
      return true;
    });
    const nextAnnouncements = [cancelAnn, ...filteredAnns];
    latestStateRef.current.announcements = nextAnnouncements;
    setAnnouncements(nextAnnouncements);
    safeSetItem('tghilgen04_announcements_v4', JSON.stringify(nextAnnouncements));

    for (const remId of removedAutoRemIds) {
      apiFetch('/api/notifications/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: remId }),
      }).catch(() => {});
    }

    apiFetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cancelAnn),
    }).catch(() => {});

    triggerIncomingPushAlert(cancelAnn);

    const nextLog = appendActivityLog(
      'Kalender',
      `Training "${targetEv.title || eventId}" abgesagt & Push-Nachricht gesendet`
    );
    scheduleAutoCloudSync(
      {
        events: nextEvents,
        players: nextPlayers,
        announcements: nextAnnouncements,
        activityLog: nextLog,
      },
      { immediate: true }
    );
    showToast('🚫 Training abgesagt & Benachrichtigung an alle gesendet!');
  };

  // Save New Event handler (Einzeltemin oder Serientermin)
  const handleSaveNewEvent = (
    newEventData: Omit<TeamEvent, 'id' | 'attendees' | 'carpools'> | Omit<TeamEvent, 'id' | 'attendees' | 'carpools'>[]
  ) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann neue Termine anlegen.');
      return;
    }

    const items = Array.isArray(newEventData) ? newEventData : [newEventData];
    const newEvents: TeamEvent[] = items.map((data, idx) => ({
      ...data,
      id: `ev-custom-${Date.now()}-${idx}`,
      attendees: [],
      carpools: [],
    }));

    lastLocalEventsSaveAtRef.current = Date.now();
    const nextEvents = [...newEvents, ...latestStateRef.current.events];
    latestStateRef.current.events = nextEvents;
    setEvents(nextEvents);

    let nextAnnouncements = latestStateRef.current.announcements;
    if (newEvents.length > 0 && !newEvents[0].isArchived && !newEvents[0].isCompleted) {
      const firstEv = newEvents[0];
      const nowMs = Date.now();
      const dateStr = new Date(`${firstEv.date}T12:00:00`).toLocaleDateString('de-DE', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
      });
      const isMatch = firstEv.type === 'spiel' || firstEv.type === 'turnier';
      const newEvAnn: Announcement = {
        id: `ann-evnew-${nowMs}`,
        title:
          newEvents.length === 1
            ? `Neuer ${isMatch ? 'Spieltermin' : firstEv.type === 'training' ? 'Trainingstermin' : 'Termin'}: ${firstEv.opponent || firstEv.title}`
            : `Neue Terminserie (${newEvents.length} Termine): ${firstEv.title}`,
        content:
          newEvents.length === 1
            ? `📅 ${dateStr}${firstEv.time ? ` · ${firstEv.time} Uhr` : ''}${firstEv.meetingTime ? `\n⏱️ Treffpunkt: ${firstEv.meetingTime}` : ''}${firstEv.location ? `\n📍 ${firstEv.location}` : ''}`
            : `${newEvents.length} neue Termine ab ${dateStr} wurden in den Kalender eingetragen.`,
        date: formatAnnouncementDateTime(undefined, nowMs),
        createdAtMs: nowMs,
        author: latestStateRef.current.currentUsername || 'Trainerteam',
        badge: isMatch ? 'Spieltag' : firstEv.type === 'training' ? 'Training' : 'Info',
        isPushNotification: true,
        targetType: 'all',
        targetGroup: 'alle',
        targetLabel: 'Alle Spieler & Eltern',
        targetTab: 'kalender',
      };
      nextAnnouncements = [newEvAnn, ...nextAnnouncements];
      latestStateRef.current.announcements = nextAnnouncements;
      setAnnouncements(nextAnnouncements);
      safeSetItem('tghilgen04_announcements_v4', JSON.stringify(nextAnnouncements));

      apiFetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newEvAnn),
      }).catch(() => {});
      triggerIncomingPushAlert(newEvAnn);
    }

    const nextLog = appendActivityLog(
      'Kalender',
      newEvents.length === 1
        ? `Neuer Termin erstellt: "${newEvents[0].title}" (${newEvents[0].date})`
        : `Terminserie mit ${newEvents.length} Terminen angelegt`
    );
    scheduleAutoCloudSync({
      events: nextEvents,
      announcements: nextAnnouncements,
      activityLog: nextLog,
    });
    showToast(
      newEvents.length === 1
        ? `Termin "${newEvents[0].title}" erstellt & Push gesendet! 🔔`
        : `Serie mit ${newEvents.length} Terminen angelegt & Push gesendet! 🔔`
    );
  };

  // Match score update handler
  const handleUpdateMatchScore = (eventId: string, scoreHome: number, scoreAway: number) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Spielergebnisse eintragen.');
      return;
    }

    const baseEvents = latestStateRef.current.events;
    const targetEv = baseEvents.find((ev) => ev.id === eventId);
    const nextEvents = baseEvents.map((ev) =>
      ev.id === eventId
        ? {
            ...ev,
            scoreHome,
            scoreAway,
            isCompleted: true,
            scoreManuallyEdited: true,
          }
        : ev
    );
    latestStateRef.current.events = nextEvents;
    setEvents(nextEvents);
    const nextLog = appendActivityLog(
      'Kalender',
      `Ergebnis für "${targetEv?.title || eventId}" gespeichert: ${scoreHome}:${scoreAway}`
    );
    scheduleAutoCloudSync({ events: nextEvents, activityLog: nextLog });
    showToast(`Ergebnis ${scoreHome} : ${scoreAway} gespeichert!`);
  };

  // Delete / Remove player from squad handler
  const handleDeletePlayer = (playerId: string) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann Spieler aus dem Kader entfernen.');
      return;
    }

    const playerToDelete = players.find((p) => p.id === playerId);
    if (!playerToDelete) return;
    const firstNameLower = playerToDelete.firstName.toLowerCase().trim();

    // Persist deleted player ID and name to blacklist so loadAndRestorePlayers doesn't revive them
    try {
      const existingDeleted = safeJsonParse<string[]>('tghilgen04_deleted_player_ids', []);
      const updatedDeleted = Array.from(
        new Set([...existingDeleted, playerId, firstNameLower])
      );
      safeSetItem('tghilgen04_deleted_player_ids', JSON.stringify(updatedDeleted));
    } catch (e) {}

    const remainingPlayers = players.filter((p) => p.id !== playerId);
    setPlayers(remainingPlayers);

    // Also remove from contributions (both by ID and by name)
    const nextContributions = contributions.filter(
      (c) =>
        c.playerId !== playerId &&
        String(c.playerName || '').toLowerCase().trim() !== firstNameLower
    );
    setContributions(nextContributions);

    // Also remove from any nominations
    const nextNominations = nominations.map((nom) => ({
      ...nom,
      startingElevenIds: nom.startingElevenIds.filter((id) => id !== playerId),
      substituteIds: nom.substituteIds.filter((id) => id !== playerId),
    }));
    setNominations(nextNominations);

    // Remove deleted player from event attendees & performanceRatings
    const nextEvents = events.map((ev) => {
      const filteredAttendees = (ev.attendees || []).filter(
        (a) =>
          a.playerId !== playerId &&
          a.playerName.toLowerCase().trim() !== firstNameLower
      );
      let nextRatings = ev.performanceRatings;
      if (nextRatings && nextRatings[playerId]) {
        const rest = { ...nextRatings };
        delete rest[playerId];
        nextRatings = rest;
      }
      return {
        ...ev,
        attendees: filteredAttendees,
        performanceRatings: nextRatings,
      };
    });
    setEvents(nextEvents);

    const nextLog = appendActivityLog(
      'Kader',
      `Spieler ${playerToDelete.firstName} (#${playerToDelete.number}) entfernt`
    );

    scheduleAutoCloudSync({
      players: remainingPlayers,
      contributions: nextContributions,
      nominations: nextNominations,
      events: nextEvents,
      activityLog: nextLog,
    });

    setSelectedPlayer(null);
    setIsPlayerModalOpen(false);
    showToast(`Spieler ${playerToDelete.firstName} (#${playerToDelete.number}) wurde aus dem Kader, den Terminen und der Kassenliste entfernt.`);
  };

  // Remove single row from Kassenbeiträge matrix directly
  const handleDeleteContributionRow = (playerId: string) => {
    if (userRole !== 'admin' && userRole !== 'kasse' && userRole !== 'kassenwart') {
      showToast('Nur Kasse oder Admin darf Beitragszeilen entfernen.');
      return;
    }

    const baseContributions = latestStateRef.current.contributions;
    const target = baseContributions.find((c) => c.playerId === playerId);
    const targetName = target ? target.playerName : 'Spieler';
    const targetNameLower = target ? target.playerName.toLowerCase().trim() : '';

    try {
      const existingDeleted = safeJsonParse<string[]>('tghilgen04_deleted_player_ids', []);
      const updatedDeleted = Array.from(
        new Set([...existingDeleted, playerId, targetNameLower])
      );
      safeSetItem('tghilgen04_deleted_player_ids', JSON.stringify(updatedDeleted));
    } catch (e) {}

    const filteredContributions = baseContributions.filter(
      (c) =>
        c.playerId !== playerId &&
        String(c.playerName || '').toLowerCase().trim() !== targetNameLower
    );
    latestStateRef.current.contributions = filteredContributions;
    setContributions(filteredContributions);
    const nextLog = appendActivityLog(
      'Kasse',
      `Beitragszeile für ${targetName} entfernt`
    );
    notifyAdminKasseChange(
      'row_delete',
      'Beitragszeile entfernt',
      `${targetName} aus Kassenliste gelöscht`
    );
    scheduleAutoCloudSync({ contributions: filteredContributions, activityLog: nextLog }, { immediate: true });

    showToast(`Beitragszeile für ${targetName} wurde erfolgreich entfernt.`);
  };

  // Player handlers
  const handleOpenAddPlayer = () => {
    setSelectedPlayer(null);
    setIsAddPlayerMode(true);
    setIsPlayerModalOpen(true);
  };

  const handleSelectPlayer = (player: Player) => {
    setSelectedPlayer(player);
    setIsAddPlayerMode(false);
    setIsPlayerModalOpen(true);
  };

  const handleSaveNewPlayer = (newPlayerData: Omit<Player, 'id'>) => {
    if (userRole !== 'admin' && userRole !== 'trainer' && userRole !== 'admin2') {
      showToast('Nur Trainer oder Admin kann neue Spieler aufnehmen.');
      return;
    }

    const newId = `p-${Date.now()}`;
    const newPlayer: Player = {
      ...newPlayerData,
      id: newId,
    };

    // Remove from deleted blacklist if re-adding
    try {
      const existingDeleted = safeJsonParse<string[]>('tghilgen04_deleted_player_ids', []);
      const updated = existingDeleted.filter(
        (id) => id !== newId && id !== newPlayer.firstName.toLowerCase().trim()
      );
      safeSetItem('tghilgen04_deleted_player_ids', JSON.stringify(updated));
    } catch (e) {}

    const updatedPlayers = sortPlayersByJersey([...players, newPlayer]);
    setPlayers(updatedPlayers);

    // Also add to contributions
    const defaultMonthlyStatus: Record<string, boolean> = {
      '2026-09': false,
      '2026-10': false,
      '2026-11': false,
      '2026-12': false,
      '2027-01': false,
      '2027-02': false,
      '2027-03': false,
      '2027-04': false,
      '2027-05': false,
      '2027-06': false,
      '2027-07': false,
      '2027-08': false,
      '2027-09': false,
    };

    const newContrib: PlayerContributionRecord = {
      playerId: newId,
      playerName: newPlayer.firstName,
      playerNumber: newPlayer.number,
      monthlyStatus: defaultMonthlyStatus,
    };

    const updatedContributions = [...latestStateRef.current.contributions, newContrib];
    latestStateRef.current.players = updatedPlayers;
    latestStateRef.current.contributions = updatedContributions;
    setContributions(updatedContributions);
    const nextLog = appendActivityLog(
      'Kader',
      `Neuen Spieler aufgenommen: ${newPlayer.firstName} (#${newPlayer.number})`
    );
    scheduleAutoCloudSync({
      players: updatedPlayers,
      contributions: updatedContributions,
      activityLog: nextLog,
    });

    setIsPlayerModalOpen(false);
    setSelectedPlayer(null);
    showToast(`Neuer Spieler ${newPlayer.firstName} (#${newPlayer.number}) erfolgreich aufgenommen! ✓`);
  };

  const handleUpdatePlayerStatus = (
    playerId: string,
    status: 'Fit' | 'Angeschlagen' | 'Verletzt' | 'Abwesend',
    note?: string
  ) => {
    const nextPlayers = players.map((p) =>
      p.id === playerId ? { ...p, status, statusNote: note } : p
    );
    setPlayers(nextPlayers);
    scheduleAutoCloudSync({ players: nextPlayers });
    showToast('Spielerstatus aktualisiert.');
  };

  interface FussballDeParsedMatch {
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

  const mergeFussballDeMatches = useCallback(
    (currentEvents: TeamEvent[], incomingMatches: FussballDeParsedMatch[]): TeamEvent[] => {
      if (!incomingMatches || incomingMatches.length === 0) return currentEvents;

      const normalizeOpponent = (name: string) =>
        name
          .toLowerCase()
          .replace(/\(9er\)|\(7er\)|\(unser team\)/gi, '')
          .replace(/[^a-z0-9äöüß]/gi, '');

      const subtractMinutes = (hhmm: string, mins: number): string => {
        const [hStr, mStr] = hhmm.split(':');
        const h = parseInt(hStr || '15', 10);
        const m = parseInt(mStr || '30', 10);
        if (isNaN(h) || isNaN(m)) return hhmm;
        const total = Math.max(0, h * 60 + m - mins);
        const nh = String(Math.floor(total / 60)).padStart(2, '0');
        const nm = String(total % 60).padStart(2, '0');
        return `${nh}:${nm}`;
      };

      const buildCancelNoticeText = (m: FussballDeParsedMatch): string => {
        const raw = (m.scoreText || '').trim();
        const reasonSuffix = raw ? ` (${raw})` : '';
        const isAbse =
          m.cancelKind === 'abgesagt' ||
          /\babse\.?\b|\babg\.?\b|absetzung|abgesagt|abgesetzt|verlegt/i.test(raw);
        const isNichtAntritt =
          m.cancelKind === 'nichtantritt' || /\bn\.?\s*antr\.?\b|nichtantritt/i.test(raw);
        const isAbbr =
          !isAbse &&
          (m.cancelKind === 'abbruch' || /\babbr\.?\b|abbruch|spielabbruch|abgebrochen/i.test(raw));
        if (isAbbr) return `Hinweis fussball.de: Spielabbruch${reasonSuffix}`;
        if (isNichtAntritt) return `Hinweis fussball.de: Nichtantritt${reasonSuffix}`;
        return `Hinweis fussball.de: Spiel abgesetzt / abgesagt${reasonSuffix}`;
      };

      const nextEvents = [...currentEvents];
      const matchedEventIds = new Set<string>();

      for (const m of incomingMatches) {
        const normIn = normalizeOpponent(m.opponent);
        if (!normIn) continue;

        let matchIndex = nextEvents.findIndex((ev) => {
          if (ev.type !== 'spiel' && ev.type !== 'turnier') return false;
          if (matchedEventIds.has(ev.id)) return false;
          const normEv = normalizeOpponent(ev.opponent || ev.title || '');
          const oppMatches =
            normEv === normIn ||
            (normEv.length >= 6 && normIn.includes(normEv)) ||
            (normIn.length >= 6 && normEv.includes(normIn));
          if (!oppMatches) return false;
          if (ev.date === m.date) return true;
          const dayDiff = Math.abs(new Date(ev.date).getTime() - new Date(m.date).getTime()) / 86400000;
          return ev.isHome === m.isHome && dayDiff <= 90;
        });

        if (matchIndex === -1) {
          // Also check exact same date if opponent spelling changed slightly on fussball.de
          matchIndex = nextEvents.findIndex(
            (ev) =>
              (ev.type === 'spiel' || ev.type === 'turnier') &&
              !matchedEventIds.has(ev.id) &&
              ev.date === m.date &&
              ev.isHome === m.isHome
          );
        }

        const formatMatchTitle = (
          comp: string,
          home: string,
          away: string,
          fallbackTitle?: string
        ) => {
          const cleanHome = home.trim();
          const cleanAway = away.trim();
          if (!cleanHome || !cleanAway) return fallbackTitle || `TG Hilgen 04 vs. ${m.opponent}`;
          const prefix = comp.toLowerCase().includes('pokal')
            ? 'Kreispokal'
            : comp.toLowerCase().includes('freundschaft')
            ? 'Freundschaftsspiel'
            : 'Meisterschaft';
          return `${prefix}: ${cleanHome} vs. ${cleanAway}`;
        };

        if (matchIndex !== -1) {
          const existing = nextEvents[matchIndex];
          matchedEventIds.add(existing.id);
          const existingNotes = existing.notes || '';
          const existingNotesLower = existingNotes.toLowerCase();
          const hasAnyCancelNote =
            existingNotesLower.includes('abgesagt') ||
            existingNotesLower.includes('abgesetzt') ||
            existingNotesLower.includes('abbruch') ||
            existingNotesLower.includes('nichtantritt') ||
            existingNotesLower.includes('abse');
          const cancelNotice = buildCancelNoticeText(m);
          const stripFussballDeCancelNotes = (rawNotes: string): string =>
            rawNotes
              .replace(
                /\s*·?\s*Hinweis\s+fussball\.de:\s*(?:Spiel\s+)?(?:abgesetzt\s*\/\s*abgesagt|abgesetzt\/abgebrochen|abgesetzt|abgesagt|Spielabbruch|Abbruch|Nichtantritt)[^·\n]*/gi,
                ''
              )
              .replace(
                /\s*·?\s*(?:Spiel\s+)?(?:abgesetzt\s*\/\s*abgesagt|abgesetzt\/abgebrochen|Spielabbruch|Nichtantritt|Absetzung)\s*(?:\([^)]*\))?\.?/gi,
                ''
              )
              .replace(/\s*\((?:ABSE\.?|ABBR\.?|N\.?\s*ANTR\.?)\)/gi, '')
              .replace(/^\s*·\s*|\s*·\s*$/g, '')
              .replace(/\s*·\s*·\s*/g, ' · ')
              .replace(/\s+/g, ' ')
              .trim();

          let nextNotes = existing.notes;
          if (m.isCancelledOrAborted) {
            if (!hasAnyCancelNote) {
              nextNotes = `${existingNotes ? `${existingNotes} · ` : ''}${cancelNotice}`;
            } else if (/Hinweis fussball\.de:\s*Spiel abgesetzt\/abgebrochen[^·]*/i.test(existingNotes)) {
              nextNotes = existingNotes.replace(
                /Hinweis fussball\.de:\s*Spiel abgesetzt\/abgebrochen(\s*\([^)]*\))?/gi,
                cancelNotice
              );
            }
          } else if (hasAnyCancelNote || existing.isCancelled) {
            const cleaned = stripFussballDeCancelNotes(existingNotes);
            nextNotes = cleaned || 'Automatisch von fussball.de synchronisiert';
          }

          const hasIncomingScore =
            typeof m.scoreHome === 'number' &&
            typeof m.scoreAway === 'number' &&
            !isNaN(m.scoreHome) &&
            !isNaN(m.scoreAway);
          const preserveManualScore = Boolean(
            existing.scoreManuallyEdited &&
              typeof existing.scoreHome === 'number' &&
              typeof existing.scoreAway === 'number'
          );
          const nextIsCompleted =
            m.isPast || hasIncomingScore || preserveManualScore
              ? true
              : !m.isCancelledOrAborted
              ? false
              : existing.isCompleted;

          nextEvents[matchIndex] = {
            ...existing,
            attendees: Array.isArray(existing.attendees) ? existing.attendees : [],
            date: m.date,
            time: m.time || existing.time,
            competition: m.competition || existing.competition,
            opponent: m.opponent || existing.opponent,
            isHome: m.isHome,
            isCancelled: m.isCancelledOrAborted ? true : false,
            scoreHome: preserveManualScore
              ? existing.scoreHome
              : hasIncomingScore
              ? m.scoreHome
              : existing.scoreHome,
            scoreAway: preserveManualScore
              ? existing.scoreAway
              : hasIncomingScore
              ? m.scoreAway
              : existing.scoreAway,
            isCompleted: nextIsCompleted,
            title: formatMatchTitle(m.competition || existing.competition || '', m.homeTeam, m.awayTeam, existing.title),
            notes: nextNotes,
          };
        } else {
          const newId = `fde-${m.date}-${normIn.slice(0, 12)}`;
          matchedEventIds.add(newId);
          const hasIncomingScore =
            typeof m.scoreHome === 'number' &&
            typeof m.scoreAway === 'number' &&
            !isNaN(m.scoreHome) &&
            !isNaN(m.scoreAway);
          nextEvents.push({
            id: newId,
            title: formatMatchTitle(m.competition || '', m.homeTeam, m.awayTeam),
            type: m.competition?.toLowerCase().includes('pokal') ? 'turnier' : 'spiel',
            date: m.date,
            time: m.time || '15:30',
            meetingTime: subtractMinutes(m.time || '15:30', 45),
            location: m.isHome
              ? 'Kuno-Hendrichs-Sportanlage (Kunstrasen)'
              : `Auswärts bei ${m.opponent}`,
            address: m.isHome
              ? 'Sportplatzweg 6a, 51399 Burscheid-Hilgen'
              : `Auswärts bei ${m.opponent}`,
            opponent: m.opponent,
            isHome: m.isHome,
            competition: m.competition || 'C-Junioren Kreisliga B',
            jerseyColor: m.isHome ? 'Rot-Weiß (Heimtrikot)' : 'Schwarz (Auswärtstrikot)',
            scoreHome: hasIncomingScore ? m.scoreHome : undefined,
            scoreAway: hasIncomingScore ? m.scoreAway : undefined,
            notes: m.isCancelledOrAborted
              ? buildCancelNoticeText(m)
              : 'Automatisch von fussball.de synchronisiert',
            attendees: [],
            performanceRatings: {},
            isCompleted: m.isPast || hasIncomingScore,
          });
        }
      }

      return nextEvents;
    },
    []
  );

  const lastFussballDeAttemptAtRef = useRef<number>(0);

  // Sync live league standings & schedule directly from fussball.de
  const handleResetFussballDe = useCallback(
    async (silent = false) => {
      if (isSyncingFussballDeRef.current) return;
      isSyncingFussballDeRef.current = true;
      lastFussballDeAttemptAtRef.current = Date.now();
      setIsSyncingFussballDe(true);
      try {
        const res = await apiFetch(silent ? '/api/fussballde-sync' : '/api/fussballde-sync?force=1');
        const rawText = await res.text();
        type FussballDeApiPayload = {
          ok?: boolean;
          error?: string;
          standings?: LeagueStanding[];
          syncedAt?: string;
          matches?: FussballDeParsedMatch[];
        };
        let data: FussballDeApiPayload | null = null;

        try {
          data = rawText ? (JSON.parse(rawText) as FussballDeApiPayload) : null;
        } catch {
          data = null;
        }

        const isRateLimited =
          res.status === 429 || /rate\s*exceeded|too\s*many\s*requests/i.test(rawText);

        if (isRateLimited || !data) {
          if (silent) {
            console.warn(
              'fussball.de background sync paused:',
              isRateLimited ? 'Rate limit reached' : `Non-JSON response (${res.status})`
            );
          } else {
            showToast(
              isRateLimited
                ? '⏳ fussball.de ist gerade ausgelastet – bitte kurz warten.'
                : '⚠️ Live-Abruf von fussball.de vorübergehend nicht möglich.'
            );
          }
          return;
        }

        if (!res.ok || !data?.ok || !Array.isArray(data.standings) || data.standings.length === 0) {
          if (silent) {
            console.warn('fussball.de sync notice:', data?.error || `HTTP ${res.status}`);
            return;
          }
          throw new Error(data?.error || 'Live-Daten von fussball.de nicht verfügbar.');
        }

        const prevEvents = latestStateRef.current.events;
        const nextStandings: LeagueStanding[] = data.standings;
        const syncedIso: string = data.syncedAt || new Date().toISOString();
        const incomingMatches: FussballDeParsedMatch[] = Array.isArray(data.matches) ? data.matches : [];
        latestFussballDeMatchesRef.current = incomingMatches;
        const nextEvents = mergeFussballDeMatches(prevEvents, incomingMatches);

        // Detect match schedule/status changes so Trikotwäsche & Kalender order update automatically
        const prevById = new Map(prevEvents.map((ev) => [ev.id, ev]));
        const rescheduledPairs: { oldDate: string; newDate: string; opponent: string; eventId: string }[] = [];
        const statusChangedEventIds = new Set<string>();
        const statusChangedDates = new Set<string>();

        for (const ev of nextEvents) {
          if (ev.type !== 'spiel' && ev.type !== 'turnier') continue;
          const oldEv = prevById.get(ev.id);
          if (!oldEv) {
            statusChangedEventIds.add(ev.id);
            statusChangedDates.add(ev.date);
            continue;
          }
          if (oldEv.date !== ev.date) {
            rescheduledPairs.push({
              oldDate: oldEv.date,
              newDate: ev.date,
              opponent: ev.opponent || oldEv.opponent || '',
              eventId: ev.id,
            });
            statusChangedEventIds.add(ev.id);
            statusChangedDates.add(oldEv.date);
            statusChangedDates.add(ev.date);
          } else if (
            Boolean(oldEv.isCancelled) !== Boolean(ev.isCancelled) ||
            Boolean(oldEv.isCompleted) !== Boolean(ev.isCompleted)
          ) {
            statusChangedEventIds.add(ev.id);
            statusChangedDates.add(ev.date);
          }
        }

        // Keep Trikotwäsche items synced when fussball.de reschedules a match date
        const currentTrikot = latestStateRef.current.trikotwaesche;
        let nextTrikot = currentTrikot;
        let trikotChanged = false;
        if (rescheduledPairs.length > 0 && Array.isArray(currentTrikot)) {
          const occupiedNewDates = new Set(currentTrikot.map((tw) => tw.matchDate));
          nextTrikot = currentTrikot.map((tw) => {
            const matchPair = rescheduledPairs.find(
              (p) => p.oldDate === tw.matchDate && !occupiedNewDates.has(p.newDate)
            );
            if (!matchPair) return tw;
            trikotChanged = true;
            occupiedNewDates.add(matchPair.newDate);
            return {
              ...tw,
              matchDate: matchPair.newDate,
              opponent: matchPair.opponent || tw.opponent,
            };
          });
        }

        // Release stale manual order entries ONLY for matches whose date/status just changed on fussball.de
        const currentProfile = latestStateRef.current.clubProfile;
        const currentOrders = currentProfile.uiCustomDesign?.listOrders;
        let nextProfile = currentProfile;
        let profileOrderChanged = false;
        if (currentOrders && (statusChangedEventIds.size > 0 || statusChangedDates.size > 0)) {
          const prevSpieleOrder = currentOrders.kalenderSpieleOrder || [];
          const nextSpieleOrder = prevSpieleOrder.filter((id) => !statusChangedEventIds.has(id));
          const prevTrikotOrder = currentOrders.trikotUpcomingOrder || [];
          const nextTrikotOrder = prevTrikotOrder.filter((d) => !statusChangedDates.has(d));

          if (
            nextSpieleOrder.length !== prevSpieleOrder.length ||
            nextTrikotOrder.length !== prevTrikotOrder.length
          ) {
            profileOrderChanged = true;
            nextProfile = {
              ...currentProfile,
              uiCustomDesign: {
                ...(currentProfile.uiCustomDesign || {}),
                listOrders: {
                  ...currentOrders,
                  kalenderSpieleOrder: nextSpieleOrder,
                  trikotUpcomingOrder: nextTrikotOrder,
                },
              },
            };
          }
        }

        const standingsChanged =
          JSON.stringify(nextStandings) !== JSON.stringify(latestStateRef.current.standings);
        const eventsChanged =
          JSON.stringify(nextEvents) !== JSON.stringify(prevEvents);

        setStandings(nextStandings);
        setStandingsSyncedAt(syncedIso);
        safeSetItem('tghilgen04_standings_v4', JSON.stringify(nextStandings));
        safeSetItem('tghilgen04_standings_synced_at_v4', syncedIso);

        if (eventsChanged) {
          latestStateRef.current.events = nextEvents;
          setEvents(nextEvents);
          safeSetItem('tghilgen04_events_v4', JSON.stringify(nextEvents));
        }

        if (trikotChanged) {
          latestStateRef.current.trikotwaesche = nextTrikot;
          setTrikotwaesche(nextTrikot);
          safeSetItem('tghilgen04_trikotwaesche_v4', JSON.stringify(nextTrikot));
        }

        if (profileOrderChanged) {
          latestStateRef.current.clubProfile = nextProfile;
          setClubProfile(nextProfile);
          safeSetItem('tghilgen04_club_profile_v4', JSON.stringify(nextProfile));
        }

        if (!silent || eventsChanged || standingsChanged || trikotChanged || profileOrderChanged) {
          scheduleAutoCloudSync(
            {
              events: nextEvents,
              standings: nextStandings,
              standingsSyncedAt: syncedIso,
              ...(trikotChanged ? { trikotwaesche: nextTrikot } : {}),
              ...(profileOrderChanged ? { clubProfile: nextProfile } : {}),
            },
            { background: silent }
          );

          if (auth.currentUser && auth.currentUser.emailVerified) {
            syncSnapshotToCloudSilently({
              ...latestStateRef.current,
              events: nextEvents,
              standings: nextStandings,
              standingsSyncedAt: syncedIso,
              ...(trikotChanged ? { trikotwaesche: nextTrikot } : {}),
              ...(profileOrderChanged ? { clubProfile: nextProfile } : {}),
            }).catch(() => {});
          }
        }

        if (!silent) {
          showToast(
            `⚽ Aktuelle Tabelle (${nextStandings.length} Teams) & Spielplan live von fussball.de aktualisiert! ✓`
          );
        }
      } catch (err) {
        if (silent) {
          console.warn('fussball.de background sync warning:', err);
        } else {
          console.error('fussball.de sync failed:', err);
          showToast(
            '⚠️ Live-Abruf von fussball.de fehlgeschlagen. Bitte Internetverbindung prüfen.'
          );
        }
      } finally {
        isSyncingFussballDeRef.current = false;
        setIsSyncingFussballDe(false);
      }
    },
    [mergeFussballDeMatches, scheduleAutoCloudSync, syncSnapshotToCloudSilently]
  );

  const latestFussballDeSyncRef = useRef(handleResetFussballDe);
  latestFussballDeSyncRef.current = handleResetFussballDe;

  // Automatic background synchronization of fussball.de standings & match scores
  // Runs shortly after startup, every 2 minutes while visible, on tab focus, and on relevant tab navigation
  useEffect(() => {
    const startupTimer = window.setTimeout(() => {
      latestFussballDeSyncRef.current(true).catch(() => {});
    }, 800);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        latestFussballDeSyncRef.current(true).catch(() => {});
      }
    }, 2 * 60 * 1000);

    const handleVisibilityOrFocus = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastFussballDeAttemptAtRef.current >= 2 * 60 * 1000
      ) {
        latestFussballDeSyncRef.current(true).catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    return () => {
      window.clearTimeout(startupTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, []);

  useEffect(() => {
    if (
      activeTab === 'uebersicht' ||
      activeTab === 'kalender' ||
      activeTab === 'trikotwaesche'
    ) {
      if (Date.now() - lastFussballDeAttemptAtRef.current >= 90 * 1000) {
        const timer = window.setTimeout(() => {
          latestFussballDeSyncRef.current(true).catch(() => {});
        }, 450);
        return () => window.clearTimeout(timer);
      }
    }
  }, [activeTab]);

  // Automatic real-time Kassenstand calculation:
  // Monatsbeiträge (configurable amount, default 10 €) from contributions matrix + manualOtherIncome - totalExpense
  const monthlyContributionAmount = useMemo(
    () => resolveMonthlyContributionAmount(clubProfile),
    [clubProfile]
  );
  const currentKassenBalance = useMemo(() => {
    const totalPaidContributionsCount = (contributions || []).reduce(
      (sum, c) =>
        sum + (c && c.monthlyStatus ? Object.values(c.monthlyStatus).filter(Boolean).length : 0),
      0
    );
    const contributionIncome =
      Math.round(totalPaidContributionsCount * monthlyContributionAmount * 100) / 100;
    const manualOtherIncome = (transactions || [])
      .filter((t) => t && t.type === 'einnahme' && t.id !== 'tx-4')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const totalExpense = (transactions || [])
      .filter((t) => t && t.type === 'ausgabe')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    return Math.round((contributionIncome + manualOtherIncome - totalExpense) * 100) / 100;
  }, [contributions, transactions, monthlyContributionAmount]);
  const allowedPlayerIdsForUser = useMemo(
    () =>
      resolveAllowedPlayerIdsForMember(
        userRole,
        currentUsername,
        accountSession,
        memberAccounts,
        players
      ),
    [userRole, currentUsername, accountSession, memberAccounts, players]
  );
  allowedPlayerIdsRef.current = allowedPlayerIdsForUser;
  const trainingAbsageCutoffHours = clubProfile.absageCutoffHours ?? 2;

  // Web Push (Background & Standby Mobile Notifications) state & sync
  const PUSH_BANNER_DISMISSED_KEY = 'tgh04_push_banner_dismissed_until_v1';
  const [webPushStatus, setWebPushStatus] = useState<PushSupportState>('ready');
  const [webPushSubscribersCount, setWebPushSubscribersCount] = useState<number>(0);
  const [webPushDevices, setWebPushDevices] = useState<PushDeviceSummary[]>([]);
  const [isActivatingWebPush, setIsActivatingWebPush] = useState<boolean>(false);
  const [webPushError, setWebPushError] = useState<string | null>(null);
  const [isSendingTestWebPush, setIsSendingTestWebPush] = useState<boolean>(false);
  const [isPushBannerMinimized, setIsPushBannerMinimizedState] = useState<boolean>(() => {
    try {
      if (typeof window === 'undefined') return false;
      const raw = window.localStorage.getItem('tgh04_push_banner_dismissed_until_v1');
      if (!raw) return false;
      const until = Number(raw);
      return Number.isFinite(until) && until > Date.now();
    } catch {
      return false;
    }
  });
  const setIsPushBannerMinimized = useCallback((minimized: boolean) => {
    setIsPushBannerMinimizedState(minimized);
    try {
      if (typeof window !== 'undefined') {
        if (minimized) {
          window.localStorage.setItem(
            PUSH_BANNER_DISMISSED_KEY,
            String(Date.now() + 24 * 60 * 60 * 1000)
          );
        } else {
          window.localStorage.removeItem(PUSH_BANNER_DISMISSED_KEY);
        }
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  const persistWebPushBackupToFirestore = useCallback(
    (backup: WebPushSubscriptionBackup) => {
      const st = latestStateRef.current;
      const deviceId = getClientDeviceInfo().deviceId;
      const linkedId = allowedPlayerIdsForUser?.[0] || accountSessionRef.current.linkedPlayerId;
      void savePushRegistrationToCloud({
        id: backup.id,
        endpoint: backup.endpoint,
        p256dh: backup.p256dh,
        auth: backup.auth,
        vapidPublicKey: backup.vapidPublicKey,
        role: st.userRole || 'guest',
        username: st.currentUsername || 'Gast',
        accountId: accountSessionRef.current.accountId,
        accountType: effectiveAccountType,
        linkedPlayerId: linkedId,
        deviceId,
        platform: backup.platform,
        updatedAtMs: Date.now(),
      });
    },
    [allowedPlayerIdsForUser, effectiveAccountType]
  );

  const refreshWebPushStatus = useCallback(async () => {
    const support = getWebPushBrowserSupport();
    if (support.inAppBrowser) {
      setWebPushStatus('in-app-browser');
    } else if (support.needsIosHomescreen && !support.supported) {
      setWebPushStatus('needs-ios-homescreen');
    } else if (!support.supported) {
      setWebPushStatus('unsupported');
    } else if (support.permission === 'denied') {
      setWebPushStatus('denied');
    } else {
      const sub = await getCurrentPushSubscription();
      if (sub) {
        setWebPushStatus('subscribed');
      } else if (support.permission === 'granted') {
        setWebPushStatus('granted-unsubscribed');
      } else {
        setWebPushStatus('ready');
      }
    }

    const statusData = await fetchPushStatus();
    setWebPushSubscribersCount(statusData.totalSubscribers);
    setWebPushDevices(statusData.devices);
  }, []);

  useEffect(() => {
    let active = true;
    const deviceId = getClientDeviceInfo().deviceId;
    const linkedId = allowedPlayerIdsForUser?.[0] || accountSession.linkedPlayerId;
    void ensureExistingWebPushSynced({
      role: userRole,
      username: currentUsername,
      accountId: accountSession.accountId,
      accountType: effectiveAccountType,
      linkedPlayerId: linkedId,
      deviceId,
      onSubscriptionReady: persistWebPushBackupToFirestore,
    }).finally(() => {
      if (active) {
        void refreshWebPushStatus();
      }
    });
    return () => {
      active = false;
    };
  }, [
    userRole,
    currentUsername,
    accountSession.accountId,
    accountSession.linkedPlayerId,
    effectiveAccountType,
    allowedPlayerIdsForUser,
    persistWebPushBackupToFirestore,
    refreshWebPushStatus,
  ]);

  // Admin: hydrate saved Firestore push subscriptions into live server memory (on mount, periodically, and before sending pushes)
  const syncCloudPushRegistrationsToServer = useCallback(async () => {
    if (!isFirebaseAdmin) return;
    const role = latestStateRef.current.userRole;
    if (role !== 'admin' && role !== 'admin2') return;
    try {
      const regs = await fetchPushRegistrationsFromCloud();
      if (regs.length === 0) return;
      const res = await apiFetch('/api/push/sync-subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role,
          registrations: regs,
        }),
      });
      if (res.ok) {
        void refreshWebPushStatus();
      }
    } catch {
      // Ignore transient sync error
    }
  }, [isFirebaseAdmin, refreshWebPushStatus]);

  syncCloudPushRegistrationsRef.current = syncCloudPushRegistrationsToServer;

  useEffect(() => {
    if (!isFirebaseAdmin || (userRole !== 'admin' && userRole !== 'admin2')) return;
    void syncCloudPushRegistrationsToServer();
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void syncCloudPushRegistrationsToServer();
      }
    }, 45000);
    return () => {
      clearInterval(interval);
    };
  }, [isFirebaseAdmin, userRole, syncCloudPushRegistrationsToServer]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const msg = event.data as {
        type?: string;
        data?: {
          targetTab?: NavTab;
          targetInfoSection?: 'aushange' | 'umfrage' | 'besucher' | 'mitglieder';
          targetPollId?: string;
          announcementId?: string;
        };
      } | null;
      if (!msg || msg.type !== 'PUSH_NOTIFICATION_CLICKED') return;
      const d = msg.data || {};
      if (d.targetInfoSection === 'umfrage' || d.targetPollId) {
        setActiveTab('uebersicht');
        setRequestedInfoSection({
          section: 'umfrage',
          pollId: d.targetPollId,
          nonce: Date.now(),
        });
      } else if (d.targetTab) {
        handleSelectTab(d.targetTab);
      } else {
        setActiveTab('uebersicht');
      }
      void fetchTeamStateFromExpressRelay(false);
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    };
  }, [fetchTeamStateFromExpressRelay, handleSelectTab]);

  const handleActivateWebPush = useCallback(async () => {
    setIsActivatingWebPush(true);
    setWebPushError(null);
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      const deviceId = getClientDeviceInfo().deviceId;
      const linkedId = allowedPlayerIdsForUser?.[0] || accountSession.linkedPlayerId;
      const result = await Promise.race([
        subscribeDeviceToWebPush({
          role: userRole,
          username: currentUsername,
          accountId: accountSession.accountId,
          accountType: effectiveAccountType,
          linkedPlayerId: linkedId,
          deviceId,
          onSubscriptionReady: persistWebPushBackupToFirestore,
        }),
        new Promise<{
          ok: boolean;
          permission: NotificationPermission | 'unsupported';
          subscribed: boolean;
          error?: string;
        }>((resolve) => {
          safetyTimer = setTimeout(() => {
            resolve({
              ok: false,
              permission:
                typeof window !== 'undefined' && 'Notification' in window
                  ? Notification.permission
                  : 'unsupported',
              subscribed: false,
              error:
                'Zeitüberschreitung bei der Push-Aktivierung. Bitte in Chrome (Android) oder Safari → Home-Bildschirm (iPhone) öffnen und Benachrichtigungen erlauben.',
            });
          }, 22000);
        }),
      ]);
      if (safetyTimer) clearTimeout(safetyTimer);
      await Promise.race([
        refreshWebPushStatus(),
        new Promise<void>((resolve) => setTimeout(resolve, 4000)),
      ]);
      if (result.subscribed) {
        setWebPushError(null);
        setIsPushBannerMinimized(false);
        showToast('🔔 Handy-Push (auch im Standby & bei geschlossener App) aktiviert!');
        // Immediately fire an OS-level confirmation push notification so user sees it works
        void sendTestWebPush({
          sendToAll: false,
          actorRole: userRole,
          actorName: currentUsername,
        });
      } else {
        const msg =
          result.error ||
          'Push konnte auf diesem Gerät/Browser nicht aktiviert werden. Bitte Chrome (Android) oder Safari → Home-Bildschirm (iPhone) verwenden.';
        setWebPushError(msg);
        showToast(msg);
      }
    } catch {
      const fallbackMsg =
        'Push-Aktivierung wurde abgebrochen. Bitte in Chrome (Android) oder Safari (iPhone) erneut versuchen.';
      setWebPushError(fallbackMsg);
      showToast(fallbackMsg);
    } finally {
      if (safetyTimer) clearTimeout(safetyTimer);
      setIsActivatingWebPush(false);
    }
  }, [
    userRole,
    currentUsername,
    accountSession.accountId,
    accountSession.linkedPlayerId,
    effectiveAccountType,
    allowedPlayerIdsForUser,
    persistWebPushBackupToFirestore,
    refreshWebPushStatus,
    setIsPushBannerMinimized,
  ]);

  const handleRecheckWebPush = useCallback(async () => {
    await refreshWebPushStatus();
    const support = getWebPushBrowserSupport();
    if (support.supported && (support.permission === 'default' || support.permission === 'granted')) {
      await handleActivateWebPush();
      return;
    }
    if (support.permission === 'denied') {
      showToast('Noch blockiert — bitte in Chrome/Safari unter Berechtigungen → Benachrichtigungen „Erlauben“ wählen.');
    }
  }, [refreshWebPushStatus, handleActivateWebPush]);

  const handleSendTestWebPush = useCallback(async () => {
    setIsSendingTestWebPush(true);
    try {
      const canBroadcastAll =
        userRole === 'admin' || userRole === 'admin2' || userRole === 'trainer';
      const res = await sendTestWebPush({
        sendToAll: canBroadcastAll,
        actorRole: userRole,
        actorName: currentUsername,
      });
      setWebPushSubscribersCount(res.totalSubscribers);
      if (res.ok) {
        showToast(`🔔 Test-Push an ${res.sent} Gerät(e) gesendet!`);
      } else {
        showToast(res.error || 'Noch kein Handy für Push registriert.');
      }
    } finally {
      setIsSendingTestWebPush(false);
    }
  }, [userRole, currentUsername]);

  const globalSearchItems = useMemo<GlobalSearchItem[]>(() => {
    const items: GlobalSearchItem[] = [];

    for (const p of players) {
      items.push({
        id: `search-player-${p.id}`,
        category: 'Kader',
        title: `#${p.number} ${p.firstName} ${p.lastName}${p.nickname ? ` (${p.nickname})` : ''}`,
        subtitle: `${p.position}${p.secondaryPosition ? ` · ${p.secondaryPosition}` : ''} · ${p.strongFoot || ''}`,
        searchText: `#${p.number} ${p.number} ${p.firstName} ${p.lastName} ${p.nickname || ''} ${p.position} ${p.secondaryPosition || ''} ${p.strongFoot || ''} ${p.parentContact || ''} ${p.phone || ''} ${p.status} ${p.statusNote || ''}`,
        tab: 'kader',
        playerId: p.id,
      });
    }

    for (const ev of events) {
      const attNames = (ev.attendees || []).map((a) => `${a.playerName} ${a.reason || ''} ${a.note || ''}`).join(' ');
      items.push({
        id: `search-event-${ev.id}`,
        category: ev.type === 'training' ? 'Training' : ev.type === 'spiel' || ev.type === 'turnier' ? 'Spiel' : 'Termin',
        title: `${ev.title}${ev.opponent ? ` (${ev.opponent})` : ''}`,
        subtitle: `${ev.date} · ${ev.time} Uhr · ${ev.location}`,
        searchText: `${ev.title} ${ev.opponent || ''} ${ev.type} ${ev.date} ${ev.time} ${ev.location} ${ev.address || ''} ${ev.notes || ''} ${ev.jerseyColor || ''} ${ev.competition || ''} ${attNames}`,
        tab: 'kalender',
      });
    }

    for (const ann of announcements) {
      if (userRole === 'guest' && ann.id.startsWith('ann-nom-')) continue;
      items.push({
        id: `search-ann-${ann.id}`,
        category: 'Info-Tafel',
        title: ann.title,
        subtitle: `${ann.author} · ${ann.content}`,
        searchText: `${ann.title} ${ann.content} ${ann.author} ${ann.badge} ${ann.date}`,
        tab: 'uebersicht',
      });
    }

    for (const poll of polls) {
      items.push({
        id: `search-poll-${poll.id}`,
        category: 'Umfrage',
        title: poll.question,
        subtitle: poll.options.map((o) => o.text).join(' · '),
        searchText: `${poll.question} ${poll.options.map((o) => o.text).join(' ')}`,
        tab: 'uebersicht',
      });
    }

    for (const off of officials) {
      items.push({
        id: `search-official-${off.id}`,
        category: 'Trainerteam',
        title: `${off.name} (${off.role})`,
        subtitle: [off.phone, off.email, off.bio].filter(Boolean).join(' · '),
        searchText: `${off.name} ${off.role} ${off.phone || ''} ${off.email || ''} ${off.bio || ''} ${(off.responsibilities || []).join(' ')}`,
        tab: 'kader',
      });
    }

    for (const tw of trikotwaesche) {
      items.push({
        id: `search-tw-${tw.id}`,
        category: 'Trikotwäsche',
        title: `${tw.responsibleFamily} · ${tw.opponent}`,
        subtitle: `${tw.matchDate}${tw.notes ? ` · ${tw.notes}` : ''}`,
        searchText: `${tw.opponent} ${tw.matchDate} ${tw.responsibleFamily} ${tw.status} ${tw.notes || ''}`,
        tab: 'trikotwaesche',
      });
    }

    for (const lw of leibchenItems) {
      items.push({
        id: `search-lw-${lw.id}`,
        category: 'Leibchenwäsche',
        title: `${lw.responsibleFamily} · ${lw.thursdayDate}`,
        subtitle: `${lw.status}${lw.notes ? ` · ${lw.notes}` : ''}`,
        searchText: `Leibchenwäsche ${lw.thursdayDate} ${lw.responsibleFamily} ${lw.status} ${lw.notes || ''}`,
        tab: 'trikotwaesche',
      });
    }

    for (const ride of carpoolRides) {
      items.push({
        id: `search-ride-${ride.id}`,
        category: 'Fahrgemeinschaft',
        title: `Fahrt: ${ride.driverName}`,
        subtitle: `${ride.departureLocation} (${ride.departureTime}) · Mitfahrer: ${ride.passengers.join(', ') || 'Keine'}`,
        searchText: `${ride.driverName} ${ride.departureLocation} ${ride.departureTime} ${ride.passengers.join(' ')} ${ride.notes || ''} ${ride.targetEventTitle || ''}`,
        tab: 'fahrgemeinschaft',
      });
    }

    for (const req of carpoolRequests) {
      items.push({
        id: `search-carreq-${req.id}`,
        category: 'Mitfahrgesuch',
        title: `Gesuch: ${req.playerName}`,
        subtitle: `${req.pickupLocation}${req.notes ? ` · ${req.notes}` : ''}`,
        searchText: `${req.playerName} ${req.pickupLocation} ${req.targetEventTitle || ''} ${req.notes || ''} ${req.status}`,
        tab: 'fahrgemeinschaft',
      });
    }

    for (const vi of verkaufItems) {
      items.push({
        id: `search-verkauf-${vi.id}`,
        category: 'Verkauf',
        title: `${vi.material} (${vi.quantity} ${vi.unit})`,
        subtitle: vi.broughtBy ? `Mitgebracht von: ${vi.broughtBy}` : undefined,
        searchText: `${vi.material} ${vi.quantity} ${vi.unit} ${vi.broughtBy || ''} ${vi.createdBy || ''}`,
        tab: 'verkauf',
      });
    }

    for (const vm of verkaufMessages) {
      items.push({
        id: `search-vchat-${vm.id}`,
        category: 'Verkauf-Chat',
        title: `${vm.authorName}: ${vm.content}`,
        subtitle: vm.timestamp,
        searchText: `${vm.authorName} ${vm.content} ${vm.timestamp}`,
        tab: 'verkauf',
      });
    }

    if (userRole !== 'guest') {
      for (const tx of transactions) {
        items.push({
          id: `search-tx-${tx.id}`,
          category: 'Kasse',
          title: `${tx.title} (${tx.type === 'einnahme' ? '+' : '-'}${tx.amount} €)`,
          subtitle: `${tx.date} · ${tx.category} · ${tx.recordedBy}`,
          searchText: `${tx.title} ${tx.category} ${tx.date} ${tx.recordedBy} ${tx.amount}`,
          tab: 'kasse',
        });
      }
    }

    return items;
  }, [
    players,
    events,
    announcements,
    polls,
    officials,
    trikotwaesche,
    leibchenItems,
    carpoolRides,
    carpoolRequests,
    verkaufItems,
    verkaufMessages,
    transactions,
    userRole,
  ]);

  const stableOnManualSave = useStableCallback(handleManualSaveAll);
  const stableOnPublishToCloud = useStableCallback(handlePublishToCloud);
  const stableOnRefreshFromCloud = useStableCallback(handleRefreshFromCloud);
  const stableOnSyncFussballDe = useStableCallback(() => handleResetFussballDe(false));
  const stableOnSwitchGoogleAndPublish = useStableCallback(handleSwitchGoogleAndPublish);
  const stableOnConnectFirebaseAdminOnly = useStableCallback(handleConnectFirebaseAdminOnly);
  const stableOnOpenPasswordModal = useStableCallback(() => openLoginModal('password'));
  const stableOnOpenLoginMode = useStableCallback(() => openLoginModal('login'));
  const stableOnOpenLoginModal = useStableCallback(() => setIsLoginModalOpen(true));
  const stableOnCloseLoginModal = useStableCallback(() => {
    setIsLoginModalOpen(false);
    setLoginModalInitialTab('login');
    setLoginModalPrefillUsername(null);
  });
  const stableOnRefreshLoginAccounts = useStableCallback(async () => {
    const result = await fetchMemberAccountsFromServer(true);
    showToast(
      result.pendingCount > 0
        ? `✓ Aktualisiert: ${result.pendingCount} offene Login-Anfrage(n)`
        : result.signalDetected
        ? '🚨 Handy-Anfrage wartet! Bitte Google-Admin verbinden.'
        : `✓ Zugänge aktualisiert (${result.totalCount} Konten)`
    );
    return result;
  });
  const stableOnRefreshRevisions = useStableCallback(() => refreshSaveRevisions(true));
  const stableOnOpenFreigaben = useStableCallback(() =>
    openLoginModal(pendingAccountsCount > 0 ? 'requests' : 'accounts')
  );
  const stableOnOpenClubDetails = useStableCallback(() => {
    setIsClubModalEditMode(false);
    setIsClubModalOpen(true);
  });
  const stableOnOpenEditClubModal = useStableCallback(() => {
    setIsClubModalEditMode(true);
    setIsClubModalOpen(true);
  });
  const stableOnOpenMitgliedEinladen = useStableCallback(() => setIsMitgliedEinladenOpen(true));
  const stableOnOpenNotifyModal = useStableCallback(() => {
    setEditingAnnouncement(null);
    setIsNotifyModalOpen(true);
  });
  const stableOnEditAnnouncement = useStableCallback((ann: Announcement) => {
    setEditingAnnouncement(ann);
    setIsNotifyModalOpen(true);
  });
  const stableOnOpenNewEvent = useStableCallback(() => setIsTerminModalOpen(true));
  const stableOnToggleDesignMode = useStableCallback(() => setIsDesignStudioOpen((prev) => !prev));
  const stableOnCloseDesignStudio = useStableCallback(() => setIsDesignStudioOpen(false));
  const stableOnSelectSearchResult = useStableCallback((item: GlobalSearchItem) => {
    if (item.id.startsWith('search-official-')) {
      setKaderSubTab('trainerteam');
    } else if (item.tab === 'kader' && item.playerId) {
      setKaderSubTab('kader');
    }
    handleSelectTab(item.tab);
    if (item.playerId) {
      const matched = players.find((p) => p.id === item.playerId);
      if (matched) {
        handleSelectPlayer(matched);
      }
    }
  });
  const stableOnVotePoll = useStableCallback(handleVotePoll);
  const stableOnAddPoll = useStableCallback(handleAddPoll);
  const stableOnDeletePoll = useStableCallback(handleDeletePoll);
  const stableOnUpdateRSVP = useStableCallback(handleUpdateRSVP);
  const stableOnBatchUpdateRSVP = useStableCallback(handleBatchUpdateRSVP);
  const stableOnAddAnnouncement = useStableCallback(handleAddAnnouncement);
  const stableOnDeleteAnnouncement = useStableCallback(handleDeleteAnnouncement);
  const stableOnReorderAnnouncements = useStableCallback(handleReorderAnnouncements);
  const stableOnUpdatePlayersStats = useStableCallback(handleUpdatePlayersStats);
  const stableOnResetAllStats = useStableCallback(handleResetAllStats);
  const stableOnUpdateEventNotes = useStableCallback(handleUpdateEventNotes);
  const stableOnUpdateEvent = useStableCallback(handleUpdateEvent);
  const stableOnUpdateSponsors = useStableCallback(handleUpdateSponsors);
  const stableOnUpdateListOrders = useStableCallback(handleUpdateListOrders);
  const stableOnUpdateMatchScore = useStableCallback(handleUpdateMatchScore);
  const stableOnSaveEventPerformanceRatings = useStableCallback(handleSaveEventPerformanceRatings);
  const stableOnSaveEventAttendanceAndRatings = useStableCallback(
    handleSaveEventAttendanceAndRatings
  );
  const stableOnQuickUpdatePlayerRating = useStableCallback(handleQuickUpdatePlayerRating);
  const stableOnResetPlayerEventEntry = useStableCallback(handleResetPlayerEventEntry);
  const stableOnArchiveTrainingEvent = useStableCallback(handleArchiveTrainingEvent);
  const stableOnCancelTrainingEvent = useStableCallback(handleCancelTrainingEvent);
  const stableOnToggleEventArchive = useStableCallback(handleToggleEventArchive);
  const stableOnUpdateAbsageCutoffHours = useStableCallback(handleUpdateAbsageCutoffHours);
  const stableOnSendEventReminderNow = useStableCallback(handleSendEventReminderNow);
  const stableOnAddKalenderCarpoolRide = useStableCallback(
    (_eventId: string, ride: Omit<CarpoolRide, 'id'>) => handleAddCarpoolRide(ride)
  );
  const stableOnJoinKalenderCarpoolRide = useStableCallback(
    (_eventId: string, rideId: string, name: string) => handleBookSeat(rideId, name)
  );
  const stableOnSelectPlayer = useStableCallback(handleSelectPlayer);
  const stableOnOpenAddPlayer = useStableCallback(handleOpenAddPlayer);
  const stableOnUpdatePlayerRating = useStableCallback(handleUpdatePlayerRating);
  const stableOnResetPlayerRatingAuto = useStableCallback(handleResetPlayerRatingAuto);
  const stableOnUpdatePlayerPhoto = useStableCallback(handleUpdatePlayerPhoto);
  const stableOnUpdatePlayerStrongFoot = useStableCallback(handleUpdatePlayerStrongFoot);
  const stableOnDeletePlayer = useStableCallback(handleDeletePlayer);
  const stableOnTogglePlayerOffline = useStableCallback(handleTogglePlayerOffline);
  const stableOnUpdatePlayerNumber = useStableCallback(handleUpdatePlayerNumber);
  const stableOnSwapPlayerNumbers = useStableCallback(handleSwapPlayerNumbers);
  const stableOnSetCaptain = useStableCallback(handleSetCaptain);
  const stableOnSetViceCaptain = useStableCallback(handleSetViceCaptain);
  const stableOnSaveNomination = useStableCallback(handleSaveNomination);
  const stableOnUpdateTaktik = useStableCallback(handleUpdateTaktik);
  const stableOnSaveTaktikAsStart = useStableCallback(handleSaveTaktikAsStart);
  const stableOnAddOfficial = useStableCallback(handleAddOfficial);
  const stableOnUpdateOfficial = useStableCallback(handleUpdateOfficial);
  const stableOnDeleteOfficial = useStableCallback(handleDeleteOfficial);
  const stableOnTogglePayment = useStableCallback(handleTogglePayment);
  const stableOnAddTransaction = useStableCallback(handleAddTransaction);
  const stableOnEditTransaction = useStableCallback(handleEditTransaction);
  const stableOnDeleteTransaction = useStableCallback(handleDeleteTransaction);
  const stableOnDeleteContributionRow = useStableCallback(handleDeleteContributionRow);
  const stableOnUpdateMonthlyContributionAmount = useStableCallback(
    handleUpdateMonthlyContributionAmount
  );
  const stableOnAddTrikotwaesche = useStableCallback(handleAddTrikotwaesche);
  const stableOnAddLeibchenwaesche = useStableCallback(handleAddLeibchenwaesche);
  const stableOnUpdateTrikotwaesche = useStableCallback(handleUpdateTrikotwaesche);
  const stableOnUpdateLeibchenwaesche = useStableCallback(handleUpdateLeibchenwaesche);
  const stableOnUpdateTrikotwaescheStatus = useStableCallback(handleUpdateTrikotwaescheStatus);
  const stableOnUpdateLeibchenStatus = useStableCallback(handleUpdateLeibchenStatus);
  const stableOnDeleteTrikotwaesche = useStableCallback(handleDeleteTrikotwaesche);
  const stableOnDeleteLeibchenwaesche = useStableCallback(handleDeleteLeibchenwaesche);
  const stableOnFamilyVolunteerTrikot = useStableCallback(handleFamilyVolunteerTrikot);
  const stableOnFamilyVolunteerLeibchen = useStableCallback(handleFamilyVolunteerLeibchen);
  const stableOnUpdateLeibchenSettings = useStableCallback(handleUpdateLeibchenSettings);
  const stableOnAddCarpoolRide = useStableCallback(handleAddCarpoolRide);
  const stableOnBookSeat = useStableCallback(handleBookSeat);
  const stableOnFreeSeat = useStableCallback(handleFreeSeat);
  const stableOnDeleteRide = useStableCallback(handleDeleteRide);
  const stableOnUpdateRide = useStableCallback(handleUpdateRide);
  const stableOnAddCarpoolRequest = useStableCallback(handleAddCarpoolRequest);
  const stableOnAssignRequestToRide = useStableCallback(handleAssignRequestToRide);
  const stableOnDeleteCarpoolRequest = useStableCallback(handleDeleteCarpoolRequest);
  const stableOnUploadGalleryImages = useStableCallback(handleUploadGalleryImages);
  const stableOnReplaceGalleryImageFile = useStableCallback(handleReplaceGalleryImageFile);
  const stableOnUpdateGalleryImage = useStableCallback(handleUpdateGalleryImage);
  const stableOnDeleteGalleryImage = useStableCallback(handleDeleteGalleryImage);
  const stableOnSendChatMessage = useStableCallback(handleSendChatMessage);
  const stableOnDeleteChatMessage = useStableCallback(handleDeleteChatMessage);
  const stableOnUpdateVerkaufMeta = useStableCallback(handleUpdateVerkaufMeta);
  const stableOnClearVerkaufItems = useStableCallback(handleClearVerkaufItems);
  const stableOnAddVerkaufItem = useStableCallback(handleAddVerkaufItem);
  const stableOnUpdateVerkaufItem = useStableCallback(handleUpdateVerkaufItem);
  const stableOnDeleteVerkaufItem = useStableCallback(handleDeleteVerkaufItem);
  const stableOnSendVerkaufMessage = useStableCallback(handleSendVerkaufMessage);
  const stableOnDeleteVerkaufMessage = useStableCallback(handleDeleteVerkaufMessage);
  const stableOnUpdateVerkaufPresets = useStableCallback(handleUpdateVerkaufPresets);
  const stableOnUpdateUiDesign = useStableCallback(handleUpdateUiDesign);
  const stableOnUpdateSectionBannerStyle = useStableCallback(handleUpdateSectionBannerStyle);

  const quickStatusBarCard = useMemo(
    () => (
      <SectionBannerContainer
        sectionId="statusBar"
        compact
        defaultBorderClass="border border-slate-200"
        className="bg-white rounded-2xl p-3.5 shadow-xs"
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-slate-700">
              <UserCheck className="w-4 h-4 text-red-600 shrink-0" />
              <span>
                Angemeldeter Modus:{' '}
                <strong className="text-slate-900 font-black">
                  {currentUsername} (
                  {userRole === 'admin'
                    ? '1. Admin (Vollzugriff)'
                    : userRole === 'kasse' || userRole === 'kassenwart'
                    ? '2. Kassenwart (Alle Mitglieder-Rechte + Kasse & Beiträge bearbeiten)'
                    : userRole === 'trainer'
                    ? '3. Trainer (Bewertungen, Nominierung, Wäsche, Termine & Info)'
                    : userRole === 'mitglied'
                    ? effectiveAccountType === 'eltern'
                      ? '4. Eltern (Freigegebener Zugang: Absagen, Wäsche, Verkauf & Fahrten)'
                      : '4. Spieler (Freigegebener Zugang: Absagen, Wäsche, Verkauf & Fahrten)'
                    : 'Gast / Ohne Login (Nur Lesezugriff)'}
                  )
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 pl-6">
              <span>
                Cloud-Stand:{' '}
                <strong className="text-slate-800">
                  {lastCloudSyncMeta
                    ? `${lastCloudSyncMeta.updatedByName} · ${new Date(
                        lastCloudSyncMeta.updatedAtMs
                      ).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`
                    : 'Noch nicht synchronisiert'}
                </strong>
              </span>
              {googleAuthEmail && (
                <>
                  <span>·</span>
                  <span>
                    Google-Sync:{' '}
                    <strong className={isFirebaseAdmin ? 'text-emerald-700' : 'text-amber-700'}>
                      {googleAuthEmail} {isFirebaseAdmin ? '(Admin ✓)' : '(Nur Team-Basis)'}
                    </strong>
                  </span>
                </>
              )}
              {(userRole === 'admin' || userRole === 'admin2') && !isFirebaseAdmin && (
                <>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={
                      googleAuthEmail
                        ? stableOnSwitchGoogleAndPublish
                        : stableOnConnectFirebaseAdminOnly
                    }
                    className="text-amber-700 hover:text-amber-800 hover:underline font-bold"
                  >
                    {googleAuthEmail
                      ? 'Google-Konto wechseln'
                      : 'Google-Admin verbinden (Handy-Anfragen)'}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {userRole !== 'guest' && userRole !== 'mitglied' && (
              <button
                type="button"
                onClick={stableOnPublishToCloud}
                disabled={isPublishingToCloud}
                className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors shadow-xs active:scale-95 disabled:opacity-70 ${
                  isCloudPublishedSuccess
                    ? 'bg-emerald-600 text-white ring-2 ring-emerald-300'
                    : 'bg-emerald-700 hover:bg-emerald-600 text-white'
                }`}
                title="Alle Änderungen sofort für alle anderen Benutzer live schalten"
              >
                {isPublishingToCloud ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Radio className="w-3.5 h-3.5 text-emerald-200 animate-pulse" />
                )}
                <span>
                  {isPublishingToCloud
                    ? 'Wird veröffentlicht...'
                    : isCloudPublishedSuccess
                    ? 'Live für alle gesendet! ✓'
                    : 'Für alle live veröffentlichen'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={stableOnRefreshFromCloud}
              disabled={isRefreshingFromCloud}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
              title="Aktuellen Live-Stand direkt vom Cloud-Server laden"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-emerald-700 ${
                  isRefreshingFromCloud ? 'animate-spin' : ''
                }`}
              />
              <span>Live neu laden</span>
            </button>

            <button
              onClick={stableOnSyncFussballDe}
              disabled={isSyncingFussballDe}
              className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
              title="Aktuelle Tabelle und Spielplan live von fussball.de synchronisieren"
            >
              <RotateCcw
                className={`w-3.5 h-3.5 text-red-600 ${isSyncingFussballDe ? 'animate-spin' : ''}`}
              />
              <span>
                {isSyncingFussballDe
                  ? 'Synchronisiere fussball.de...'
                  : 'fussball.de Tabelle & Spielplan synchronisieren'}
              </span>
            </button>

            {userRole !== 'guest' && Boolean(accountSession.accountId) && (
              <button
                type="button"
                onClick={stableOnOpenPasswordModal}
                className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 text-xs font-bold flex items-center gap-1.5 transition-colors"
                title="Eigenes Passwort ändern"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                <span>Passwort ändern</span>
              </button>
            )}

            <button
              onClick={stableOnOpenLoginModal}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>Login wechseln</span>
            </button>

            <SectionBannerEditButton
              sectionId="statusBar"
              label="Angemeldeter Modus (Alle Seiten)"
              size="sm"
            />
          </div>
        </div>
      </SectionBannerContainer>
    ),
    [
      currentUsername,
      userRole,
      effectiveAccountType,
      lastCloudSyncMeta,
      googleAuthEmail,
      isFirebaseAdmin,
      isPublishingToCloud,
      isCloudPublishedSuccess,
      isRefreshingFromCloud,
      isSyncingFussballDe,
      accountSession.accountId,
      stableOnSwitchGoogleAndPublish,
      stableOnConnectFirebaseAdminOnly,
      stableOnPublishToCloud,
      stableOnRefreshFromCloud,
      stableOnSyncFussballDe,
      stableOnOpenPasswordModal,
      stableOnOpenLoginModal,
    ]
  );

  return (
    <SectionBannerProvider
      clubProfile={clubProfile}
      canEdit={userRole === 'admin' || userRole === 'admin2' || userRole === 'trainer'}
      onSaveSectionStyle={stableOnUpdateSectionBannerStyle}
    >
      <div
        data-design-root="app-shell"
        className="min-h-screen bg-[#d9e0ea] text-slate-900 flex flex-col font-sans selection:bg-red-600 selection:text-white pb-20 md:pb-8 overflow-x-clip"
      >
      {/* Top Header */}
      <MemoHeader
        activeTab={visualTab}
        onSelectTab={handleSelectTab}
        onOpenClubDetails={stableOnOpenClubDetails}
        onOpenLogin={stableOnOpenLoginMode}
        onOpenFreigaben={stableOnOpenFreigaben}
        onOpenMitgliedEinladen={stableOnOpenMitgliedEinladen}
        userRole={userRole}
        currentUsername={currentUsername}
        pendingAccountsCount={
          userRole === 'admin' || userRole === 'admin2' ? pendingAccountsCount : 0
        }
        onManualSave={stableOnManualSave}
        isManualSaving={isManualSaving}
        isManualSavedSuccess={isManualSavedSuccess}
        onPublishToCloud={stableOnPublishToCloud}
        isPublishingToCloud={isPublishingToCloud}
        isCloudPublishedSuccess={isCloudPublishedSuccess}
        onRefreshFromCloud={stableOnRefreshFromCloud}
        isRefreshingFromCloud={isRefreshingFromCloud}
        playersCount={players.length}
        onlineViewers={activeOnlineViewers}
        currentSessionId={presenceSessionIdRef.current}
        onOpenNotifyModal={stableOnOpenNotifyModal}
        clubProfile={clubProfile}
        monthlyFeeAmount={monthlyContributionAmount}
        searchItems={globalSearchItems}
        onSelectSearchResult={stableOnSelectSearchResult}
        isDesignMode={isDesignStudioOpen}
        onToggleDesignMode={stableOnToggleDesignMode}
        listOrders={clubProfile.uiCustomDesign?.listOrders}
        onUpdateListOrders={stableOnUpdateListOrders}
      />

      {/* SpielerPlus / WhatsApp-style Mobile Push Onboarding Banner (Mobile phones only) */}
      <PushActivationBanner
        webPushStatus={webPushStatus}
        webPushSubscribersCount={webPushSubscribersCount}
        isActivatingWebPush={isActivatingWebPush}
        webPushError={webPushError}
        onDismissError={() => setWebPushError(null)}
        onActivateWebPush={handleActivateWebPush}
        onRefreshStatus={handleRecheckWebPush}
        minimized={isPushBannerMinimized}
        onSetMinimized={setIsPushBannerMinimized}
      />

      {/* Non-admin Google account warning banner on "Live für alle" */}
      {cloudPublishWarning && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-black text-amber-950">
                  Nur Termine, Chat &amp; Fahrgemeinschaften wurden gesendet — Kader, Kasse &amp; Verantwortliche noch nicht!
                </p>
                <p className="text-amber-900">
                  Aktuelles Google-Konto im Browser:{' '}
                  <strong className="font-mono">{cloudPublishWarning.email || 'Unbekannt'}</strong>.{' '}
                  Für die vollständige Live-Veröffentlichung aller Bereiche bitte mit dem Admin-Google-Konto{' '}
                  <strong className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</strong> anmelden.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSwitchGoogleAndPublish}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black shadow-xs transition-colors"
              >
                Admin-Google-Konto wählen &amp; senden
              </button>
              <button
                type="button"
                onClick={() => setCloudPublishWarning(null)}
                className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-100"
                title="Hinweis schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Push & Login Status Notification Stack */}
      {(activePushNotification ||
        adminMiniLoginRequest ||
        activeAdminKasseAlert ||
        activeAdminRsvpAlert ||
        (userRole === 'guest' && loginConfirmedPopup) ||
        ((userRole === 'admin' || userRole === 'admin2') &&
          !isFirebaseAdmin &&
          !dismissedCloudConnectBanner)) && (
        <div className="fixed top-18 right-3 sm:right-4 z-[60] flex flex-col items-end gap-2 max-w-[calc(100vw-1.5rem)] pointer-events-none">
          {(userRole === 'admin' || userRole === 'admin2') &&
            !isFirebaseAdmin &&
            !dismissedCloudConnectBanner && (
              <div
                className={`pointer-events-auto w-[285px] sm:w-[316px] rounded-2xl p-2.5 shadow-xl flex items-start gap-2.5 border-2 ${
                  remotePendingLoginSignalAtMs || remotePendingSyncSignalAtMs
                    ? 'bg-red-50 border-red-500 animate-bounce-once'
                    : 'bg-amber-50 border-amber-400'
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                    remotePendingLoginSignalAtMs || remotePendingSyncSignalAtMs
                      ? 'bg-red-200/80 border-red-400'
                      : 'bg-amber-200/80 border-amber-400'
                  }`}
                >
                  <Radio
                    className={`w-3.5 h-3.5 ${
                      remotePendingLoginSignalAtMs || remotePendingSyncSignalAtMs
                        ? 'text-red-900 animate-pulse'
                        : 'text-amber-900'
                    }`}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${
                        remotePendingLoginSignalAtMs || remotePendingSyncSignalAtMs
                          ? 'text-red-950 bg-red-200'
                          : 'text-amber-950 bg-amber-200/80'
                      }`}
                    >
                      {remotePendingLoginSignalAtMs
                        ? '🚨 Neue Handy-Anfrage!'
                        : remotePendingSyncSignalAtMs
                        ? '🔄 Neue Kassen-/Team-Daten!'
                        : 'Live-Sync bereit'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDismissedCloudConnectBanner(true)}
                      className="text-amber-700 hover:text-amber-950 p-0.5"
                      title="Für diese Sitzung ausblenden"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p
                    className={`text-[11px] font-bold leading-snug mt-1 ${
                      remotePendingLoginSignalAtMs || remotePendingSyncSignalAtMs
                        ? 'text-red-950'
                        : 'text-amber-950'
                    }`}
                  >
                    {remotePendingLoginSignalAtMs
                      ? 'Gerade wurde vom Handy „Login anfordern“ gesendet! Jetzt Google-Admin verbinden & sofort freigeben:'
                      : remotePendingSyncSignalAtMs
                      ? 'Kassenwart oder Team hat gerade Änderungen gespeichert! Jetzt Google-Admin verbinden, um sie live zu laden:'
                      : 'Für live „Login anfordern“ & Kassen-/Team-Synchronisierung vom Handy bitte Google-Admin verbinden:'}
                  </p>
                  <button
                    type="button"
                    onClick={handleConnectFirebaseAdminOnly}
                    disabled={isConnectingFirebaseAdmin}
                    className={`w-full mt-1.5 px-2.5 py-1.5 rounded-lg text-white text-[11px] font-black transition-colors disabled:opacity-60 flex items-center justify-center gap-1 ${
                      remotePendingLoginSignalAtMs || remotePendingSyncSignalAtMs
                        ? 'bg-red-600 hover:bg-red-500'
                        : 'bg-amber-600 hover:bg-amber-500'
                    }`}
                  >
                    {isConnectingFirebaseAdmin ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <CheckCircle className="w-3 h-3" />
                    )}
                    <span>
                      {isConnectingFirebaseAdmin
                        ? 'Verbindet...'
                        : remotePendingLoginSignalAtMs || remotePendingSyncSignalAtMs
                        ? 'Google-Admin verbinden & laden'
                        : 'Google-Admin verbinden'}
                    </span>
                  </button>
                </div>
              </div>
            )}

          {activePushNotification && (() => {
            const isPollPush =
              activePushNotification.targetInfoSection === 'umfrage' ||
              Boolean(activePushNotification.targetPollId) ||
              activePushNotification.id.startsWith('poll-push-');
            const hasClickTarget = isPollPush || Boolean(activePushNotification.targetTab);
            return (
              <div
                role={hasClickTarget ? 'button' : undefined}
                tabIndex={hasClickTarget ? 0 : undefined}
                onClick={
                  hasClickTarget
                    ? () => handleOpenPushNotification(activePushNotification)
                    : undefined
                }
                onKeyDown={
                  hasClickTarget
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenPushNotification(activePushNotification);
                        }
                      }
                    : undefined
                }
                className={`pointer-events-auto max-w-md w-full max-h-[82vh] overflow-y-auto bg-white border-2 rounded-3xl p-4 shadow-2xl animate-bounce-once flex items-start gap-3 ${
                  isPollPush ? 'border-indigo-500' : 'border-red-500'
                } ${hasClickTarget ? 'cursor-pointer hover:shadow-xl transition-all' : ''}`}
              >
                <div
                  className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${
                    isPollPush
                      ? 'bg-indigo-100 border-indigo-300'
                      : 'bg-red-100 border-red-300'
                  }`}
                >
                  {isPollPush ? (
                    <Vote className="w-5 h-5 text-indigo-600 animate-pulse" />
                  ) : (
                    <Bell className="w-5 h-5 text-red-600 animate-pulse" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded ${
                          isPollPush
                            ? 'text-indigo-700 bg-indigo-50'
                            : 'text-red-600 bg-red-50'
                        }`}
                      >
                        {isPollPush ? '📊 Neue Team-Umfrage' : '🔔 Push-Nachricht'}
                      </span>
                      {activePushNotification.targetLabel && (
                        <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                          An: {activePushNotification.targetLabel}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        dismissActivePushNotification();
                      }}
                      className="text-slate-400 hover:text-slate-700 p-0.5"
                      title="Schließen"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <h4 className="text-sm font-black text-slate-900 mt-1">{activePushNotification.title}</h4>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed whitespace-pre-line">{activePushNotification.content}</p>
                  <span className="text-[10px] text-slate-400 mt-1.5 block font-medium">
                    Von: {activePushNotification.author} · {formatAnnouncementDateTime(activePushNotification.date, activePushNotification.createdAtMs)}
                  </span>
                  {hasClickTarget && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenPushNotification(activePushNotification);
                      }}
                      className={`mt-2.5 w-full px-3 py-2 rounded-xl text-xs font-black text-white inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors ${
                        isPollPush
                          ? 'bg-indigo-600 hover:bg-indigo-500'
                          : 'bg-red-600 hover:bg-red-500'
                      }`}
                    >
                      {isPollPush && <Vote className="w-3.5 h-3.5" />}
                      <span>
                        {activePushNotification.actionLabel ||
                          (isPollPush ? 'Zur Umfrage & abstimmen' : 'Öffnen')}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Compact Mini Push Alert for Admin: New "Login anfordern" */}
          {adminMiniLoginRequest && (
            <div className="pointer-events-auto w-[280px] sm:w-[308px] bg-white border-2 border-amber-400 rounded-2xl p-2.5 shadow-xl flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                <UserCheck className="w-3.5 h-3.5 text-amber-800" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="text-[9px] font-black uppercase tracking-wider text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded">
                      Login angefordert
                    </span>
                    {pendingAccountsCount > 1 && (
                      <span className="text-[9px] font-black text-white bg-red-600 px-1.5 py-0.5 rounded-full">
                        +{pendingAccountsCount - 1}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDismissedAdminReqIds((prev) =>
                        prev.includes(adminMiniLoginRequest.id)
                          ? prev
                          : [...prev, adminMiniLoginRequest.id]
                      )
                    }
                    className="text-slate-400 hover:text-slate-700 p-0.5"
                    title="Hinweis ausblenden"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs font-black text-slate-900 truncate mt-1">
                  {adminMiniLoginRequest.displayName}
                </p>
                <p className="text-[10px] text-slate-500 truncate">
                  {formatMemberAccountTypeLabel(adminMiniLoginRequest.accountType)} · @{adminMiniLoginRequest.username}
                </p>
                <div className="flex items-center gap-1.5 mt-2">
                  <button
                    type="button"
                    onClick={() => handleApproveMemberAccount(adminMiniLoginRequest.id)}
                    className="flex-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black transition-colors"
                  >
                    Freigeben ✓
                  </button>
                  <button
                    type="button"
                    onClick={() => openLoginModal('requests')}
                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition-colors"
                  >
                    Prüfen
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Compact Mini Push Alert strictly for Admin: Kasse change */}
          {(userRole === 'admin' || userRole === 'admin2') && activeAdminKasseAlert && (
            <div className="pointer-events-auto w-[285px] sm:w-[316px] bg-white border-2 border-emerald-500 rounded-2xl p-2.5 shadow-xl flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-emerald-100 border border-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
                <Wallet className="w-3.5 h-3.5 text-emerald-700" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="text-[9px] font-black uppercase tracking-wider text-emerald-900 bg-emerald-100 px-1.5 py-0.5 rounded">
                      Kasse geändert
                    </span>
                    {visibleAdminKasseAlerts.length > 1 && (
                      <span className="text-[9px] font-black text-white bg-emerald-600 px-1.5 py-0.5 rounded-full">
                        +{visibleAdminKasseAlerts.length - 1}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAckKasseAlert(activeAdminKasseAlert.id)}
                    className="text-slate-400 hover:text-slate-700 p-0.5"
                    title="Hinweis ausblenden"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs font-black text-slate-900 truncate mt-1">
                  {activeAdminKasseAlert.title}
                </p>
                <p className="text-[11px] text-slate-600 leading-snug mt-0.5 break-words">
                  {activeAdminKasseAlert.details}
                </p>
                <p className="text-[10px] text-slate-400 mt-1 truncate">
                  Von: {activeAdminKasseAlert.actorName}
                </p>
                <div className="flex items-center gap-1.5 mt-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleAckKasseAlert(undefined, true);
                      handleSelectTab('kasse');
                    }}
                    className="flex-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black transition-colors"
                  >
                    Zur Kasse
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAckKasseAlert(activeAdminKasseAlert.id)}
                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition-colors"
                  >
                    OK
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Compact Mini Push Alert strictly for Admin: Spiel-/Trainings-Absage */}
          {(userRole === 'admin' || userRole === 'admin2') && activeAdminRsvpAlert && (
            <div className="pointer-events-auto w-[285px] sm:w-[316px] bg-white border-2 border-rose-500 rounded-2xl p-2.5 shadow-xl flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-rose-100 border border-rose-300 flex items-center justify-center shrink-0 mt-0.5">
                <CalendarX className="w-3.5 h-3.5 text-rose-700" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="text-[9px] font-black uppercase tracking-wider text-rose-900 bg-rose-100 px-1.5 py-0.5 rounded">
                      {activeAdminRsvpAlert.eventType === 'spiel' ||
                      activeAdminRsvpAlert.eventType === 'turnier'
                        ? 'Spiel-Absage'
                        : 'Trainings-Absage'}
                    </span>
                    {visibleAdminRsvpAlerts.length > 1 && (
                      <span className="text-[9px] font-black text-white bg-rose-600 px-1.5 py-0.5 rounded-full">
                        +{visibleAdminRsvpAlerts.length - 1}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAckRsvpAlert(activeAdminRsvpAlert.id)}
                    className="text-slate-400 hover:text-slate-700 p-0.5"
                    title="Hinweis ausblenden"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs font-black text-slate-900 truncate mt-1">
                  {activeAdminRsvpAlert.playerName} hat abgesagt
                </p>
                <p className="text-[11px] text-slate-700 font-semibold leading-snug mt-0.5 break-words">
                  {activeAdminRsvpAlert.eventTitle} ·{' '}
                  {new Date(`${activeAdminRsvpAlert.eventDate}T12:00:00`).toLocaleDateString('de-DE', {
                    day: '2-digit',
                    month: '2-digit',
                  })}
                  {activeAdminRsvpAlert.eventTime ? ` (${activeAdminRsvpAlert.eventTime} Uhr)` : ''}
                </p>
                {(activeAdminRsvpAlert.reason || activeAdminRsvpAlert.note) && (
                  <p className="text-[10px] text-rose-700 leading-snug mt-0.5 break-words">
                    {activeAdminRsvpAlert.reason ? `Grund: ${activeAdminRsvpAlert.reason}` : ''}
                    {activeAdminRsvpAlert.reason && activeAdminRsvpAlert.note ? ' · ' : ''}
                    {activeAdminRsvpAlert.note ? `Notiz: ${activeAdminRsvpAlert.note}` : ''}
                  </p>
                )}
                <p className="text-[10px] text-slate-400 mt-1 truncate">
                  Gemeldet von: {activeAdminRsvpAlert.actorName}
                </p>
                <div className="flex items-center gap-1.5 mt-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleAckRsvpAlert(undefined, true);
                      handleSelectTab('kalender');
                    }}
                    className="flex-1 px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-black transition-colors"
                  >
                    Zum Kalender
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAckRsvpAlert(activeAdminRsvpAlert.id)}
                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition-colors"
                  >
                    OK
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Compact Mini Push Alert for Requester: "Login Bestätigung" */}
          {userRole === 'guest' && loginConfirmedPopup && (
            <div className="pointer-events-auto w-[280px] sm:w-[308px] bg-white border-2 border-emerald-500 rounded-2xl p-2.5 shadow-xl flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-emerald-100 border border-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-700" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[9px] font-black uppercase tracking-wider text-emerald-900 bg-emerald-100 px-1.5 py-0.5 rounded">
                    Login Bestätigung
                  </span>
                  <button
                    type="button"
                    onClick={() => setLoginConfirmedPopup(null)}
                    className="text-slate-400 hover:text-slate-700 p-0.5"
                    title="Schließen"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs font-black text-slate-900 truncate mt-1">
                  {loginConfirmedPopup.displayName} freigegeben!
                </p>
                <p className="text-[10px] text-slate-500 truncate">
                  Benutzer: <strong className="font-mono">@{loginConfirmedPopup.username}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const targetUser = loginConfirmedPopup.username;
                    setLoginConfirmedPopup(null);
                    openLoginModal('login', targetUser);
                  }}
                  className="w-full mt-2 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black transition-colors"
                >
                  Jetzt anmelden
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Content Area (KeepAlive lazy cache per tab for instant page transitions) */}
      <main
        data-design-scope={activeTab}
        className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6"
      >
        <KeepAliveTab
          isActive={activeTab === 'uebersicht'}
          visited={visitedTabs.has('uebersicht') || activeTab === 'uebersicht'}
          render={() => (
            <MemoDashboardOverview
              events={events}
              players={players}
              announcements={announcements}
              polls={polls}
              onVotePoll={stableOnVotePoll}
              onAddPoll={stableOnAddPoll}
              onDeletePoll={stableOnDeletePoll}
              onNavigateTab={handleSelectTab}
              onSelectKalenderEvent={handleOpenKalenderEvent}
              onUpdateRSVP={stableOnUpdateRSVP}
              currentPlayerName={currentUsername}
              onOpenClubModal={stableOnOpenClubDetails}
              onOpenEditClubModal={stableOnOpenEditClubModal}
              onOpenLogin={stableOnOpenLoginModal}
              userRole={userRole}
              kassenBalance={userRole === 'guest' ? undefined : currentKassenBalance}
              onAddAnnouncement={stableOnAddAnnouncement}
              onEditAnnouncement={stableOnEditAnnouncement}
              onDeleteAnnouncement={stableOnDeleteAnnouncement}
              onReorderAnnouncements={stableOnReorderAnnouncements}
              onUpdatePlayersStats={stableOnUpdatePlayersStats}
              onResetAllStats={stableOnResetAllStats}
              onUpdateEventNotes={stableOnUpdateEventNotes}
              onUpdateEvent={stableOnUpdateEvent}
              onManualSave={stableOnManualSave}
              isManualSavedSuccess={isManualSavedSuccess}
              standings={standings}
              standingsSyncedAt={standingsSyncedAt}
              onSyncFussballDe={stableOnSyncFussballDe}
              isSyncingFussballDe={isSyncingFussballDe}
              onOpenNotifyModal={stableOnOpenNotifyModal}
              clubProfile={clubProfile}
              onUpdateSponsors={stableOnUpdateSponsors}
              previewUiDesign={designDraftPreview}
              galleryCount={galleryItems.length}
              visitorLogs={visitorLogs}
              memberAccounts={memberAccounts}
              officials={officials}
              activeOnlineViewers={activeOnlineViewers}
              currentSessionId={presenceSessionIdRef.current}
              onRefreshVisitors={handleRefreshVisitors}
              allowedPlayerIds={allowedPlayerIdsForUser}
              accountType={effectiveAccountType}
              absageCutoffHours={trainingAbsageCutoffHours}
              requestedInfoSection={requestedInfoSection}
              quickStatusBar={quickStatusBarCard}
              webPushStatus={webPushStatus}
              webPushSubscribersCount={webPushSubscribersCount}
              webPushDevices={webPushDevices}
              onActivateWebPush={handleActivateWebPush}
              onSendTestWebPush={handleSendTestWebPush}
              isActivatingWebPush={isActivatingWebPush}
              isSendingTestWebPush={isSendingTestWebPush}
            />
          )}
        />

        <KeepAliveTab
          isActive={activeTab === 'kalender'}
          visited={visitedTabs.has('kalender') || activeTab === 'kalender'}
          render={() => (
            <MemoKalenderView
              events={events}
              players={players}
              userRole={userRole}
              onOpenNewEvent={stableOnOpenNewEvent}
              onOpenLogin={stableOnOpenLoginModal}
              onUpdateRSVP={stableOnUpdateRSVP}
              onBatchUpdateRSVP={stableOnBatchUpdateRSVP}
              onAddCarpoolRide={stableOnAddKalenderCarpoolRide}
              onJoinCarpoolRide={stableOnJoinKalenderCarpoolRide}
              currentPlayerName={currentUsername}
              nominations={nominations}
              taktikConfig={taktikConfig}
              onSaveNomination={stableOnSaveNomination}
              carpoolRides={carpoolRides}
              carpoolRequests={carpoolRequests}
              onAddStandaloneCarpoolRide={stableOnAddCarpoolRide}
              onBookSeat={stableOnBookSeat}
              onFreeSeat={stableOnFreeSeat}
              onDeleteRide={stableOnDeleteRide}
              onUpdateRide={stableOnUpdateRide}
              onAddCarpoolRequest={stableOnAddCarpoolRequest}
              onAssignRequestToRide={stableOnAssignRequestToRide}
              onDeleteCarpoolRequest={stableOnDeleteCarpoolRequest}
              onUpdateEventNotes={stableOnUpdateEventNotes}
              onUpdateEvent={stableOnUpdateEvent}
              onUpdateMatchScore={stableOnUpdateMatchScore}
              onSaveEventPerformanceRatings={stableOnSaveEventPerformanceRatings}
              onSaveEventAttendanceAndRatings={stableOnSaveEventAttendanceAndRatings}
              onQuickUpdatePlayerRating={stableOnQuickUpdatePlayerRating}
              onResetPlayerEventEntry={stableOnResetPlayerEventEntry}
              onArchiveTrainingEvent={stableOnArchiveTrainingEvent}
              onCancelTrainingEvent={stableOnCancelTrainingEvent}
              onToggleEventArchive={stableOnToggleEventArchive}
              onManualSave={stableOnManualSave}
              isManualSavedSuccess={isManualSavedSuccess}
              allowedPlayerIds={allowedPlayerIdsForUser}
              accountType={effectiveAccountType}
              absageCutoffHours={trainingAbsageCutoffHours}
              onUpdateAbsageCutoffHours={stableOnUpdateAbsageCutoffHours}
              onSendEventReminderNow={stableOnSendEventReminderNow}
              listOrders={clubProfile.uiCustomDesign?.listOrders}
              onUpdateListOrders={stableOnUpdateListOrders}
              requestedEvent={requestedKalenderEvent}
            />
          )}
        />

        <KeepAliveTab
          isActive={activeTab === 'kader'}
          visited={visitedTabs.has('kader') || activeTab === 'kader'}
          render={() => (
            <MemoKaderView
              players={players}
              events={events}
              nominations={nominations}
              userRole={userRole}
              currentUsername={currentUsername}
              subTab={kaderSubTab}
              onChangeSubTab={setKaderSubTab}
              onSelectPlayer={stableOnSelectPlayer}
              onOpenAddPlayer={stableOnOpenAddPlayer}
              onUpdatePlayerRating={stableOnUpdatePlayerRating}
              onResetPlayerRatingAuto={stableOnResetPlayerRatingAuto}
              onUpdatePhoto={stableOnUpdatePlayerPhoto}
              onUpdatePlayerStrongFoot={stableOnUpdatePlayerStrongFoot}
              onUpdateRSVP={stableOnUpdateRSVP}
              onDeletePlayer={stableOnDeletePlayer}
              onTogglePlayerOffline={stableOnTogglePlayerOffline}
              onUpdatePlayerNumber={stableOnUpdatePlayerNumber}
              onSwapPlayerNumbers={stableOnSwapPlayerNumbers}
              onSetCaptain={stableOnSetCaptain}
              onSetViceCaptain={stableOnSetViceCaptain}
              onSaveNomination={stableOnSaveNomination}
              onUpdateEvent={stableOnUpdateEvent}
              onManualSave={stableOnManualSave}
              isManualSavedSuccess={isManualSavedSuccess}
              taktikConfig={taktikConfig}
              onUpdateTaktik={stableOnUpdateTaktik}
              onSaveTaktikAsStart={stableOnSaveTaktikAsStart}
              onOpenLogin={stableOnOpenLoginMode}
              officials={officials}
              onAddOfficial={stableOnAddOfficial}
              onUpdateOfficial={stableOnUpdateOfficial}
              onDeleteOfficial={stableOnDeleteOfficial}
              clubProfile={clubProfile}
              onEditClubProfile={stableOnOpenEditClubModal}
              listOrders={clubProfile.uiCustomDesign?.listOrders}
              onUpdateListOrders={stableOnUpdateListOrders}
            />
          )}
        />

        {activeTab === 'kasse' && userRole === 'guest' && (
          <div className="bg-white border border-slate-300 rounded-3xl p-8 text-center max-w-lg mx-auto my-8 space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6 text-amber-700" />
            </div>
            <h2 className="text-lg font-black text-slate-900">Mannschaftskasse geschützt</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Kassenstand, Beiträge sowie Ein- und Ausgänge sind nur für angemeldete Mitglieder sichtbar.
            </p>
            <button
              type="button"
              onClick={stableOnOpenLoginMode}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black transition-colors"
            >
              Jetzt anmelden
            </button>
          </div>
        )}
        <KeepAliveTab
          isActive={activeTab === 'kasse' && userRole !== 'guest'}
          visited={userRole !== 'guest' && (visitedTabs.has('kasse') || activeTab === 'kasse')}
          render={() => (
            <MemoMannschaftskasseView
              contributions={contributions}
              transactions={transactions}
              userRole={userRole}
              onTogglePayment={stableOnTogglePayment}
              onAddTransaction={stableOnAddTransaction}
              onEditTransaction={stableOnEditTransaction}
              onDeleteTransaction={stableOnDeleteTransaction}
              players={players}
              officials={officials}
              onAddOfficial={stableOnAddOfficial}
              onUpdateOfficial={stableOnUpdateOfficial}
              onDeleteOfficial={stableOnDeleteOfficial}
              onDeleteContributionRow={stableOnDeleteContributionRow}
              onManualSave={stableOnManualSave}
              isManualSavedSuccess={isManualSavedSuccess}
              monthlyFeeAmount={monthlyContributionAmount}
              onUpdateMonthlyFeeAmount={stableOnUpdateMonthlyContributionAmount}
              listOrders={clubProfile.uiCustomDesign?.listOrders}
              onUpdateListOrders={stableOnUpdateListOrders}
            />
          )}
        />

        <KeepAliveTab
          isActive={activeTab === 'trikotwaesche'}
          visited={visitedTabs.has('trikotwaesche') || activeTab === 'trikotwaesche'}
          render={() => (
            <MemoTrikotwaescheView
              items={trikotwaesche}
              leibchenItems={leibchenItems}
              userRole={userRole}
              players={players}
              events={events}
              onOpenLogin={stableOnOpenLoginModal}
              onAddItem={stableOnAddTrikotwaesche}
              onAddLeibchenItem={stableOnAddLeibchenwaesche}
              onUpdateItem={stableOnUpdateTrikotwaesche}
              onUpdateLeibchenItem={stableOnUpdateLeibchenwaesche}
              onUpdateStatus={stableOnUpdateTrikotwaescheStatus}
              onUpdateLeibchenStatus={stableOnUpdateLeibchenStatus}
              onDeleteItem={stableOnDeleteTrikotwaesche}
              onDeleteLeibchenItem={stableOnDeleteLeibchenwaesche}
              onFamilyVolunteerTrikot={stableOnFamilyVolunteerTrikot}
              onFamilyVolunteerLeibchen={stableOnFamilyVolunteerLeibchen}
              onManualSave={stableOnManualSave}
              isManualSavedSuccess={isManualSavedSuccess}
              leibchenRhythmWeeks={clubProfile.leibchenRhythmWeeks || 3}
              leibchenStartDate={clubProfile.leibchenStartDate}
              onUpdateLeibchenSettings={stableOnUpdateLeibchenSettings}
              listOrders={clubProfile.uiCustomDesign?.listOrders}
              onUpdateListOrders={stableOnUpdateListOrders}
            />
          )}
        />

        <KeepAliveTab
          isActive={activeTab === 'fahrgemeinschaft'}
          visited={visitedTabs.has('fahrgemeinschaft') || activeTab === 'fahrgemeinschaft'}
          render={() => (
            <MemoFahrgemeinschaftenView
              rides={carpoolRides}
              requests={carpoolRequests}
              events={events}
              players={players}
              userRole={userRole}
              currentUsername={currentUsername}
              onOpenLogin={stableOnOpenLoginModal}
              onAddRide={stableOnAddCarpoolRide}
              onBookSeat={stableOnBookSeat}
              onFreeSeat={stableOnFreeSeat}
              onDeleteRide={stableOnDeleteRide}
              onUpdateRide={stableOnUpdateRide}
              onAddRequest={stableOnAddCarpoolRequest}
              onAssignRequestToRide={stableOnAssignRequestToRide}
              onDeleteRequest={stableOnDeleteCarpoolRequest}
              onManualSave={stableOnManualSave}
              isManualSavedSuccess={isManualSavedSuccess}
              listOrders={clubProfile.uiCustomDesign?.listOrders}
              onUpdateListOrders={stableOnUpdateListOrders}
            />
          )}
        />

        <KeepAliveTab
          isActive={activeTab === 'galerie'}
          visited={visitedTabs.has('galerie') || activeTab === 'galerie'}
          render={() => (
            <MemoBilderGalerieView
              images={galleryItems}
              userRole={userRole}
              currentUsername={currentUsername}
              onUploadImages={stableOnUploadGalleryImages}
              onReplaceImageFile={stableOnReplaceGalleryImageFile}
              onUpdateImage={stableOnUpdateGalleryImage}
              onDeleteImage={stableOnDeleteGalleryImage}
              onManualSave={stableOnManualSave}
              isManualSavedSuccess={isManualSavedSuccess}
            />
          )}
        />

        <KeepAliveTab
          isActive={activeTab === 'verkauf'}
          visited={visitedTabs.has('verkauf') || activeTab === 'verkauf'}
          render={() => (
            <MemoVerkaufView
              items={verkaufItems}
              messages={verkaufMessages}
              events={events}
              verkaufMeta={verkaufMeta}
              players={players}
              officials={officials}
              currentUser={currentUsername}
              userRole={userRole}
              chatSenderName={chatSenderName}
              onChangeChatSenderName={setChatSenderName}
              onUpdateVerkaufMeta={stableOnUpdateVerkaufMeta}
              onClearAllItems={stableOnClearVerkaufItems}
              onAddItem={stableOnAddVerkaufItem}
              onUpdateItem={stableOnUpdateVerkaufItem}
              onDeleteItem={stableOnDeleteVerkaufItem}
              onSendMessage={stableOnSendVerkaufMessage}
              onDeleteMessage={stableOnDeleteVerkaufMessage}
              onNavigateTab={handleSelectTab}
              onOpenLogin={stableOnOpenLoginModal}
              onManualSave={stableOnManualSave}
              isManualSavedSuccess={isManualSavedSuccess}
              materialPresets={clubProfile.verkaufPresets}
              onUpdateMaterialPresets={stableOnUpdateVerkaufPresets}
            />
          )}
        />

        {activeTab === 'verantwortliche' && userRole === 'guest' && (
          <div className="bg-white border border-slate-300 rounded-3xl p-8 text-center max-w-lg mx-auto my-8 space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6 text-amber-700" />
            </div>
            <h2 className="text-lg font-black text-slate-900">Statistiken geschützt</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Trainings-, Spiel- und Leistungsstatistiken sind nur für angemeldete Mitglieder sichtbar.
            </p>
            <button
              type="button"
              onClick={stableOnOpenLoginMode}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black transition-colors"
            >
              Jetzt anmelden
            </button>
          </div>
        )}
        <KeepAliveTab
          isActive={activeTab === 'verantwortliche' && userRole !== 'guest'}
          visited={
            userRole !== 'guest' &&
            (visitedTabs.has('verantwortliche') || activeTab === 'verantwortliche')
          }
          render={() => (
            <MemoStatistikenView
              events={events}
              players={players}
              userRole={userRole}
              onManualSave={stableOnManualSave}
              isManualSavedSuccess={isManualSavedSuccess}
              onQuickUpdatePlayerRating={stableOnQuickUpdatePlayerRating}
              listOrders={clubProfile.uiCustomDesign?.listOrders}
              onUpdateListOrders={stableOnUpdateListOrders}
            />
          )}
        />

        {activeTab === 'taktik' && userRole === 'guest' && (
          <div className="bg-white border border-slate-300 rounded-3xl p-8 text-center max-w-lg mx-auto my-8 space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6 text-amber-700" />
            </div>
            <h2 className="text-lg font-black text-slate-900">Taktiktafel geschützt</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Die Taktiktafel und Aufstellung sind nur für angemeldete Mitglieder sichtbar.
            </p>
            <button
              type="button"
              onClick={stableOnOpenLoginMode}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black transition-colors"
            >
              Jetzt anmelden
            </button>
          </div>
        )}
        <KeepAliveTab
          isActive={activeTab === 'taktik' && userRole !== 'guest'}
          visited={userRole !== 'guest' && (visitedTabs.has('taktik') || activeTab === 'taktik')}
          render={() => (
            <MemoTaktiktafelView
              players={players}
              events={events}
              userRole={userRole}
              savedTaktik={taktikConfig}
              onUpdateTaktik={stableOnUpdateTaktik}
              onSaveAsStart={stableOnSaveTaktikAsStart}
              onManualSave={stableOnManualSave}
              isManualSavedSuccess={isManualSavedSuccess}
            />
          )}
        />
      </main>

      {/* Role and User Switcher Quick Bar (on Übersicht shown directly above Unsere Sponsoren) */}
      {activeTab !== 'uebersicht' && (
        <aside
          data-design-root="footer-actions"
          className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 mb-6"
        >
          {quickStatusBarCard}
        </aside>
      )}

      {/* Footer */}
      <SectionBannerContainer
        as="footer"
        sectionId="footer"
        compact
        designRoot="footer"
        defaultBorderClass="border-t border-slate-200"
        className="bg-white text-xs text-slate-600"
      >
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <TGHilgenLogo
              size="sm"
              withBorder
              customLogoUrl={clubProfile.logoUrl}
              clubShortName={clubProfile.shortName}
            />
            <div>
              <p className="font-bold text-slate-900">
                {clubProfile.clubName} · {clubProfile.teamCategory}
              </p>
              <p className="text-[11px] text-slate-500">
                Saison {clubProfile.season} · {clubProfile.association} ({clubProfile.league}) · {clubProfile.homeGround}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-[11px] font-semibold">
            {clubProfile.fussballDeUrl && (
              <>
                <a
                  href={clubProfile.fussballDeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-red-600 hover:text-red-700 inline-flex items-center gap-1 transition-colors"
                >
                  <span>Offiziell auf FUSSBALL.DE</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <span>·</span>
              </>
            )}
            <button
              onClick={() => {
                setIsClubModalEditMode(false);
                setIsClubModalOpen(true);
              }}
              className="hover:text-slate-900 transition-colors"
            >
              Vereinsinfo
            </button>
            <span>·</span>
            <button
              onClick={() => setIsLoginModalOpen(true)}
              className="hover:text-slate-900 transition-colors"
            >
              Login / Abmelden
            </button>
            <SectionBannerEditButton
              sectionId="footer"
              label="Fußzeile (Turngemeinde Hilgen 04 e.V.)"
              size="sm"
            />
          </div>
        </div>
      </SectionBannerContainer>

      {/* Mobile Fixed Bottom Navigation Bar (High-visibility & Integrated Login) */}
      <MemoBottomNav
        activeTab={visualTab}
        onSelectTab={handleSelectTab}
        onOpenLogin={stableOnOpenLoginMode}
        onOpenFreigaben={stableOnOpenFreigaben}
        userRole={userRole}
        currentUsername={currentUsername}
        pendingAccountsCount={
          userRole === 'admin' || userRole === 'admin2' ? pendingAccountsCount : 0
        }
      />

      {/* Persistent Corner Badge for Pending Member Login Requests (Admin only) */}
      {(userRole === 'admin' || userRole === 'admin2') && pendingAccountsCount > 0 && (
        <button
          type="button"
          onClick={() => openLoginModal('requests')}
          title={`${pendingAccountsCount} offene Anfrage(n) unter „Login angefordert“ prüfen`}
          className="fixed bottom-20 md:bottom-6 left-3 md:left-5 z-40 flex items-center gap-2 px-3 py-2 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-2xl border-2 border-amber-200 transition-transform active:scale-95"
        >
          <span className="relative flex items-center justify-center w-6 h-6 rounded-xl bg-slate-950 text-amber-400">
            <UserCheck className="w-3.5 h-3.5" />
            <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center shadow">
              {pendingAccountsCount}
            </span>
          </span>
          <span>
            {pendingAccountsCount} Login angefordert
          </span>
        </button>
      )}

      {/* Modals */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={stableOnCloseLoginModal}
        onLogin={handleLogin}
        currentRole={userRole}
        currentUsername={currentUsername}
        currentAccountType={effectiveAccountType}
        rolePasswords={rolePasswords}
        rolePasswordHashes={rolePasswordHashes}
        onUpdateRolePassword={handleUpdateRolePassword}
        activityLog={activityLog}
        onClearActivityLog={handleClearActivityLog}
        players={players}
        memberAccounts={memberAccounts}
        onRegisterMemberAccount={handleRegisterMemberAccount}
        onAdminCreateMemberAccount={handleAdminCreateMemberAccount}
        onApproveMemberAccount={handleApproveMemberAccount}
        onBlockMemberAccount={handleBlockMemberAccount}
        onResetMemberPassword={handleResetMemberPassword}
        onDeleteMemberAccount={handleDeleteMemberAccount}
        initialTab={loginModalInitialTab}
        memberCredentials={
          userRole === 'admin' || userRole === 'admin2' ? memberCredentials : undefined
        }
        onChangeOwnMemberPassword={handleChangeOwnMemberPassword}
        onChangeMemberPasswordByCredentials={handleChangeMemberPasswordByCredentials}
        isFirebaseAdmin={isFirebaseAdmin}
        onConnectFirebaseAdmin={handleConnectFirebaseAdminOnly}
        pendingLoginSignalAtMs={remotePendingLoginSignalAtMs}
        onRefreshAccounts={stableOnRefreshLoginAccounts}
        prefillUsername={loginModalPrefillUsername}
        hasPersonalAccount={Boolean(accountSession.accountId)}
        loginConfirmedAccount={userRole === 'guest' ? loginConfirmedPopup : null}
        revisions={saveRevisions}
        isLoadingRevisions={isLoadingRevisions}
        isRestoringRevision={isRestoringRevision}
        onRefreshRevisions={stableOnRefreshRevisions}
        onRestoreRevision={handleRestoreRevision}
        onDeleteRevision={handleDeleteRevision}
        onAnalyzeProtokollRestore={handleAnalyzeProtokollRestore}
        onRestoreFromProtokoll={handleRestoreFromProtokoll}
      />

      <TerminModal
        isOpen={isTerminModalOpen}
        onClose={() => setIsTerminModalOpen(false)}
        onSave={handleSaveNewEvent}
      />

      <PlayerModal
        isOpen={isPlayerModalOpen}
        player={selectedPlayer ? players.find((p) => p.id === selectedPlayer.id) || selectedPlayer : null}
        isAddMode={isAddPlayerMode}
        userRole={userRole}
        events={events}
        onClose={() => setIsPlayerModalOpen(false)}
        onSaveNewPlayer={handleSaveNewPlayer}
        onUpdateStatus={handleUpdatePlayerStatus}
        onUpdatePhoto={handleUpdatePlayerPhoto}
        onUpdatePlayerStrongFoot={handleUpdatePlayerStrongFoot}
        onUpdatePlayer={handleUpdatePlayer}
        onDeletePlayer={handleDeletePlayer}
      />

      <ClubDetailsModal
        isOpen={isClubModalOpen}
        onClose={() => {
          setIsClubModalOpen(false);
          setIsClubModalEditMode(false);
        }}
        clubProfile={clubProfile}
        userRole={userRole}
        initialEditMode={isClubModalEditMode}
        onSaveClubProfile={handleSaveClubProfile}
      />

      {userRole !== 'guest' && (
        <MitgliedEinladenModal
          isOpen={isMitgliedEinladenOpen}
          onClose={() => setIsMitgliedEinladenOpen(false)}
          onRegisterPlayer={handleRegisterInvitedPlayer}
          players={players}
          officials={officials}
        />
      )}

      {userRole !== 'guest' && (
        <TeamNotifyModal
          isOpen={isNotifyModalOpen}
          onClose={() => {
            setIsNotifyModalOpen(false);
            setEditingAnnouncement(null);
          }}
          onSendPush={handleAddAnnouncement}
          editingAnnouncement={editingAnnouncement}
          onUpdateAnnouncement={handleUpdateAnnouncement}
          userRole={userRole}
          currentUsername={currentUsername}
          players={players}
          officials={officials}
          latestActivityAction={activityLog[0]?.action}
          defaultRecipientEmails={officials.map((o) => o.email).filter(Boolean)}
          webPushStatus={webPushStatus}
          webPushSubscribersCount={webPushSubscribersCount}
          webPushDevices={webPushDevices}
          onActivateWebPush={handleActivateWebPush}
          onSendTestWebPush={handleSendTestWebPush}
          isActivatingWebPush={isActivatingWebPush}
          isSendingTestWebPush={isSendingTestWebPush}
          onLogChannelSend={(channels: NotifyChannel[], msgTitle: string) => {
            const labels = channels.map((c) =>
              c === 'push' ? 'Push-Nachricht' : c === 'whatsapp' ? 'WhatsApp' : 'E-Mail'
            );
            const nextLog = appendActivityLog(
              'Info-Tafel',
              `Benachrichtigung gesendet (${labels.join(' + ')}): "${msgTitle}"`
            );
            scheduleAutoCloudSync({ activityLog: nextLog });
            if (!channels.includes('push')) {
              showToast(`Mitteilung für ${labels.join(' / ')} vorbereitet! ✓`);
            }
          }}
        />
      )}

      <MemoDesignStudio
        isOpen={isDesignStudioOpen}
        onClose={stableOnCloseDesignStudio}
        activeTab={activeTab}
        savedDesign={clubProfile.uiCustomDesign}
        onSaveDesign={stableOnUpdateUiDesign}
        onDraftPreviewChange={setDesignDraftPreview}
        canEdit={userRole === 'admin' || userRole === 'admin2' || userRole === 'trainer'}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-8 right-4 z-50 flex items-center gap-2 bg-slate-900 border border-slate-800 text-white px-4 py-3 rounded-2xl shadow-2xl animate-in fade-in slide-in-from-bottom-3 duration-300">
          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}
      </div>
    </SectionBannerProvider>
  );
}
