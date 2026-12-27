import {
  Player,
  TeamEvent,
  TeamOfficial,
  MatchNomination,
  TrikotwaescheItem,
  LeibchenwaescheItem,
  Announcement,
  TeamPoll,
  ChatMessage,
  CarpoolRide,
  CarpoolRequest,
  PlayerContributionRecord,
  KassenTransaction,
  LeagueStanding,
  ActivityLogEntry,
  RolePasswords,
  RolePasswordHashes,
  TaktikBoardConfig,
  GalleryImage,
  ClubProfile,
  VerkaufMaterialItem,
  VerkaufListMeta,
  VisitorLogEntry,
  MemberAccount,
  MemberAccountType,
  SaveRevisionEntry,
} from '../types/football';

const DB_NAME = 'tghilgen04_c1_db';
const DB_VERSION = 1;
const STORE_KV = 'kv_store';
const KEY_SNAPSHOT = 'latest_snapshot_v4';
const KEY_PLAYER_PHOTOS = 'player_photos_v4';
const KEY_GALLERY_PHOTOS = 'gallery_photos_v4';
const KEY_AUTH_SESSION = 'auth_session_v1';
const KEY_REVISIONS = 'save_revisions_v1';

export interface PersistedAuthSession {
  userRole: string;
  currentUsername: string;
  accountSession?: {
    accountId?: string;
    accountType?: MemberAccountType;
    linkedPlayerId?: string;
  };
  manualLogout?: boolean;
  savedAtMs: number;
}

export interface LocalSnapshotRecord {
  savedAtMs: number;
  players: Player[];
  events: TeamEvent[];
  contributions: PlayerContributionRecord[];
  transactions: KassenTransaction[];
  nominations: MatchNomination[];
  trikotwaesche: TrikotwaescheItem[];
  leibchenItems: LeibchenwaescheItem[];
  announcements: Announcement[];
  officials: TeamOfficial[];
  chatMessages: ChatMessage[];
  carpoolRides: CarpoolRide[];
  carpoolRequests: CarpoolRequest[];
  polls: TeamPoll[];
  standings?: LeagueStanding[];
  standingsSyncedAt?: string;
  activityLog?: ActivityLogEntry[];
  rolePasswords?: RolePasswords;
  rolePasswordHashes?: RolePasswordHashes;
  taktikConfig?: TaktikBoardConfig;
  galleryItems?: GalleryImage[];
  clubProfile?: ClubProfile;
  verkaufItems?: VerkaufMaterialItem[];
  verkaufMessages?: ChatMessage[];
  verkaufMeta?: VerkaufListMeta;
  visitorLogs?: VisitorLogEntry[];
  memberAccounts?: MemberAccount[];
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof window === 'undefined' || !window.indexedDB) {
        resolve(null);
        return;
      }
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const store = tx.objectStore(STORE_KV);
      store.put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const store = tx.objectStore(STORE_KV);
      const req = store.get(key);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as T) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export function extractCustomPhotoMap(players: Player[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const p of players) {
    if (
      p?.id &&
      p.photoUrl &&
      typeof p.photoUrl === 'string' &&
      !p.photoUrl.startsWith('data:image/svg+xml') &&
      !p.photoUrl.includes('unsplash.com')
    ) {
      map[p.id] = p.photoUrl;
    }
  }
  return map;
}

export function extractGalleryPhotoMap(items: GalleryImage[] = []): Record<string, string> {
  const map: Record<string, string> = {};
  for (const item of items) {
    if (
      item?.id &&
      item.imageUrl &&
      typeof item.imageUrl === 'string' &&
      !item.imageUrl.startsWith('data:image/svg+xml')
    ) {
      map[item.id] = item.imageUrl;
    }
  }
  return map;
}

export async function saveSnapshotToIndexedDB(snapshot: LocalSnapshotRecord): Promise<boolean> {
  const photoMap = extractCustomPhotoMap(snapshot.players);
  const galleryPhotoMap = snapshot.galleryItems ? extractGalleryPhotoMap(snapshot.galleryItems) : null;
  const [snapOk] = await Promise.all([
    idbSet(KEY_SNAPSHOT, snapshot),
    Object.keys(photoMap).length > 0 ? idbSet(KEY_PLAYER_PHOTOS, photoMap) : Promise.resolve(true),
    galleryPhotoMap ? idbSet(KEY_GALLERY_PHOTOS, galleryPhotoMap) : Promise.resolve(true),
  ]);
  return snapOk;
}

export async function loadSnapshotFromIndexedDB(): Promise<LocalSnapshotRecord | null> {
  return idbGet<LocalSnapshotRecord>(KEY_SNAPSHOT);
}

export async function savePlayerPhotosToIndexedDB(photosById: Record<string, string>): Promise<boolean> {
  return idbSet(KEY_PLAYER_PHOTOS, photosById);
}

export async function loadPlayerPhotosFromIndexedDB(): Promise<Record<string, string>> {
  const data = await idbGet<Record<string, string>>(KEY_PLAYER_PHOTOS);
  return data && typeof data === 'object' ? data : {};
}

export async function saveGalleryPhotosToIndexedDB(photosById: Record<string, string>): Promise<boolean> {
  return idbSet(KEY_GALLERY_PHOTOS, photosById);
}

export async function loadGalleryPhotosFromIndexedDB(): Promise<Record<string, string>> {
  const data = await idbGet<Record<string, string>>(KEY_GALLERY_PHOTOS);
  return data && typeof data === 'object' ? data : {};
}

export async function saveAuthSessionToIndexedDB(session: PersistedAuthSession): Promise<boolean> {
  return idbSet(KEY_AUTH_SESSION, session);
}

export async function loadAuthSessionFromIndexedDB(): Promise<PersistedAuthSession | null> {
  const data = await idbGet<PersistedAuthSession>(KEY_AUTH_SESSION);
  return data && typeof data === 'object' ? data : null;
}

export async function saveRevisionsToIndexedDB(revisions: SaveRevisionEntry[]): Promise<boolean> {
  const capped = Array.isArray(revisions)
    ? [...revisions].sort((a, b) => (b.savedAtMs || 0) - (a.savedAtMs || 0)).slice(0, 35)
    : [];
  return idbSet(KEY_REVISIONS, capped);
}

export async function loadRevisionsFromIndexedDB(): Promise<SaveRevisionEntry[]> {
  const data = await idbGet<SaveRevisionEntry[]>(KEY_REVISIONS);
  return Array.isArray(data) ? data.sort((a, b) => (b.savedAtMs || 0) - (a.savedAtMs || 0)) : [];
}
