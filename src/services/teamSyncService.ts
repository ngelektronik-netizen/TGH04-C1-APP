import { signInWithPopup, signInWithRedirect, getRedirectResult, User } from 'firebase/auth';
import {
  doc,
  collection,
  query,
  where,
  getDoc,
  getDocFromServer,
  getDocsFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  orderBy,
  limit,
  Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  FIREBASE_APP_CONFIG,
  googleProvider,
  BOOTSTRAPPED_ADMIN_EMAIL,
  isBootstrappedAdminEmail,
  OperationType,
  handleFirestoreError,
} from '../firebase';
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
  MemberCredentialSecret,
  MemberRequestDoc,
  ChatInboxDoc,
  KasseAlertDoc,
  RsvpAlertDoc,
  PresencePingDoc,
  VisitorPingDoc,
  TeamSyncSectionKey,
  TeamSyncInboxDoc,
  SaveRevisionEntry,
} from '../types/football';
import { compressGalleryImageDataUrl } from '../utils/photoStorage';

export const TEAM_SECTION_IDS = [
  'players_public',
  'events',
  'nominations',
  'trikotwaesche',
  'leibchen',
  'announcements',
  'officials',
  'polls',
  'chat',
  'carpools',
  'kasse',
  'presence',
  'standings',
  'auth_config',
  'taktik',
  'gallery',
  'club_profile',
  'verkauf',
  'visitors',
  'member_accounts',
] as const;

export type TeamSectionId = (typeof TEAM_SECTION_IDS)[number];

export const INTERACTIVE_SECTION_IDS: readonly TeamSectionId[] = [
  'chat',
  'polls',
  'carpools',
  'events',
  'presence',
  'verkauf',
  'visitors',
  'trikotwaesche',
  'leibchen',
];

export interface PresenceMember {
  sessionId: string;
  name: string;
  role: string;
  lastSeenMs: number;
}

export interface CloudSyncMeta {
  publishId: string;
  updatedByName: string;
  updatedAtMs: number;
}

const PHOTO_CHUNK_COUNT = 5; // Up to 40 player photos (8 per chunk, chunk_0..chunk_4)
const GALLERY_CHUNK_COUNT = 10; // Up to 60 gallery photos (6 per chunk, chunk_0..chunk_9)

export interface TeamCloudSnapshotInput {
  players: Player[];
  deletedPlayerIds: string[];
  events: TeamEvent[];
  nominations: MatchNomination[];
  trikotwaesche: TrikotwaescheItem[];
  leibchenItems: LeibchenwaescheItem[];
  announcements: Announcement[];
  officials: TeamOfficial[];
  polls: TeamPoll[];
  chatMessages: ChatMessage[];
  carpoolRides: CarpoolRide[];
  carpoolRequests: CarpoolRequest[];
  contributions: PlayerContributionRecord[];
  transactions: KassenTransaction[];
  standings?: LeagueStanding[];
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
  memberCredentials?: MemberCredentialSecret[];
  isAppAdmin?: boolean;
  publisherName: string;
}

export interface CloudSectionCallbacks {
  onPlayersPublic?: (players: Player[], deletedIds: string[], publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onPlayerPhotos?: (photosById: Record<string, string>, publishId: string) => void;
  onPrivateContacts?: (contacts: { playerId: string; phone?: string; parentContact?: string }[], publishId: string) => void;
  onActivityLog?: (entries: ActivityLogEntry[], publishId: string) => void;
  onPrivateCredentials?: (passwords: RolePasswords, publishId: string) => void;
  onAuthHashes?: (hashes: RolePasswordHashes, publishId: string) => void;
  onTaktik?: (config: TaktikBoardConfig, publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onGallery?: (items: GalleryImage[], publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onGalleryPhotos?: (photosById: Record<string, string>, publishId: string) => void;
  onClubProfile?: (profile: ClubProfile, publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onVerkauf?: (items: VerkaufMaterialItem[], messages: ChatMessage[], meta: VerkaufListMeta | undefined, publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onVisitors?: (items: VisitorLogEntry[], publishId: string) => void;
  onMemberAccounts?: (items: MemberAccount[], publishId: string) => void;
  onMemberCredentials?: (items: MemberCredentialSecret[], publishId: string) => void;
  onEvents?: (events: TeamEvent[], publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onNominations?: (nominations: MatchNomination[], publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onTrikotwaesche?: (items: TrikotwaescheItem[], publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onLeibchen?: (items: LeibchenwaescheItem[], publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onAnnouncements?: (items: Announcement[], publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onOfficials?: (items: TeamOfficial[], publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onPolls?: (items: TeamPoll[], publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onChat?: (items: ChatMessage[], publishId: string, updatedByName: string) => void;
  onCarpools?: (rides: CarpoolRide[], requests: CarpoolRequest[], publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onKasse?: (contributions: PlayerContributionRecord[], transactions: KassenTransaction[], publishId: string, updatedByName: string, updatedAtMs?: number) => void;
  onStandings?: (standings: LeagueStanding[], publishId: string, updatedByName: string, updatedAtMs: number) => void;
  onPresence?: (members: PresenceMember[]) => void;
  onSyncMeta?: (meta: CloudSyncMeta) => void;
}

// Recursively remove undefined keys from plain objects/arrays while preserving Firestore FieldValue/Timestamp/Date instances
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

const knownExistingDocPaths = new Set<string>();
const lastSyncedDocFingerprints = new Map<string, string>();

function computePayloadFingerprint(value: unknown): string {
  try {
    const sortObjectKeys = (_k: string, v: unknown) => {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const sorted: Record<string, unknown> = {};
        for (const key of Object.keys(v as Record<string, unknown>).sort()) {
          sorted[key] = (v as Record<string, unknown>)[key];
        }
        return sorted;
      }
      return v;
    };
    const str = JSON.stringify(value, sortObjectKeys) || '';
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `${str.length}:${(hash >>> 0).toString(36)}`;
  } catch {
    return String(Date.now());
  }
}

function recordSectionFingerprintFromServer(path: string, data: Record<string, unknown>) {
  knownExistingDocPaths.add(path);
  const {
    publishId: _p,
    updatedAt: _u,
    createdAt: _c,
    updatedByUid: _uid,
    updatedByName: _uname,
    ...comparable
  } = data;
  lastSyncedDocFingerprints.set(path, computePayloadFingerprint(comparable));
}

// Compress large base64 data URLs to crisp 260x260 JPEG thumbnails (~12-28KB)
export async function compressPhotoDataUrl(dataUrl: string): Promise<string> {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (dataUrl.startsWith('data:image/svg+xml')) return '';
  if (!dataUrl.startsWith('data:image/')) return dataUrl;
  if (dataUrl.length <= 48000) return dataUrl;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => finish(dataUrl), 2500);
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 260;
        let width = img.width || maxSide;
        let height = img.height || maxSide;
        if (width > height) {
          if (width > maxSide) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          }
        } else {
          if (height > maxSide) {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(dataUrl.slice(0, 90000));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        let compressed = canvas.toDataURL('image/jpeg', 0.76);
        if (compressed.length > 48000) {
          compressed = canvas.toDataURL('image/jpeg', 0.6);
        }
        finish(compressed);
      } catch {
        finish(dataUrl);
      }
    };
    img.onerror = () => finish(dataUrl);
    img.src = dataUrl;
  });
}

export function getUserEffectiveEmail(user: User | null): string {
  if (!user) return '';
  return (
    user.email ||
    user.providerData?.find((p) => p?.email)?.email ||
    ''
  )
    .toLowerCase()
    .trim();
}

function withTimeout<T>(promise: Promise<T>, ms: number, errorMessage: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(errorMessage)), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function getAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  return '';
}

function formatGoogleAuthError(err: unknown): Error {
  const code = getAuthErrorCode(err);
  const rawMsg = err instanceof Error ? err.message : String(err);
  const lower = `${code} ${rawMsg}`.toLowerCase();
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  if (lower.includes('unauthorized-domain')) {
    return new Error(
      `auth/unauthorized-domain: Domain "${host || 'unbekannt'}" ist in Firebase Authentication noch nicht freigegeben.`
    );
  }
  return err instanceof Error ? err : new Error(rawMsg);
}

function isPopupFallbackError(err: unknown): boolean {
  const code = getAuthErrorCode(err).toLowerCase();
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  const combined = `${code} ${msg}`;
  if (combined.includes('unauthorized-domain') || combined.includes('operation-not-allowed')) {
    return false;
  }
  return (
    combined.includes('popup-blocked') ||
    combined.includes('operation-not-supported') ||
    combined.includes('popup-timeout')
  );
}

function isRunningInIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export async function consumeGoogleRedirectResult(): Promise<User | null> {
  try {
    const res = await getRedirectResult(auth);
    return res?.user || null;
  } catch {
    return null;
  }
}

export async function ensureSignedInUser(preferAdminEmail = false): Promise<User> {
  try {
    await withTimeout(auth.authStateReady(), 5000, 'Auth-Status Timeout');
  } catch {}
  if (auth.currentUser && auth.currentUser.emailVerified) {
    return auth.currentUser;
  }
  googleProvider.setCustomParameters(
    preferAdminEmail
      ? { login_hint: BOOTSTRAPPED_ADMIN_EMAIL }
      : { prompt: 'select_account' }
  );
  try {
    const cred = await withTimeout(
      signInWithPopup(auth, googleProvider),
      45000,
      'popup-timeout: Google-Anmeldung hat zu lange gedauert.'
    );
    return cred.user;
  } catch (err) {
    if (isPopupFallbackError(err) && !isRunningInIframe()) {
      await signInWithRedirect(auth, googleProvider);
      throw new Error('auth-redirect-started');
    }
    throw formatGoogleAuthError(err);
  }
}

export async function switchGoogleAccount(): Promise<User> {
  googleProvider.setCustomParameters({
    prompt: 'select_account',
    login_hint: BOOTSTRAPPED_ADMIN_EMAIL,
  });
  try {
    const cred = await withTimeout(
      signInWithPopup(auth, googleProvider),
      45000,
      'popup-timeout: Google-Anmeldung hat zu lange gedauert.'
    );
    return cred.user;
  } catch (err) {
    if (isPopupFallbackError(err) && !isRunningInIframe()) {
      await signInWithRedirect(auth, googleProvider);
      throw new Error('auth-redirect-started');
    }
    throw formatGoogleAuthError(err);
  }
}

export async function checkIsFirebaseAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (isBootstrappedAdminEmail(getUserEffectiveEmail(user))) return true;
  const path = `admins/${user.uid}`;
  try {
    const snap = await withTimeout(
      getDoc(doc(db, 'admins', user.uid)),
      8000,
      'Admin-Prüfung Timeout'
    );
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function registerAdminUid(
  uid: string,
  email: string,
  role: 'admin' | 'trainer' | 'kasse' = 'admin'
): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await setDoc(doc(db, 'admins', uid), {
      uid: uid.trim(),
      email: email.trim(),
      role,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function upsertDocWithTimestamps(
  collectionName: string,
  docId: string,
  payloadWithoutTimestamps: Record<string, unknown>,
  fingerprint?: string
) {
  const path = `${collectionName}/${docId}`;
  const ref = doc(db, collectionName, docId);
  try {
    if (knownExistingDocPaths.has(path)) {
      try {
        await withTimeout(
          updateDoc(ref, {
            ...payloadWithoutTimestamps,
            updatedAt: serverTimestamp(),
          }),
          10000,
          `publish-timeout: ${path}`
        );
        if (fingerprint) lastSyncedDocFingerprints.set(path, fingerprint);
        return;
      } catch (updateErr: any) {
        const code = String(updateErr?.code || '');
        const msg = String(updateErr?.message || '');
        if (!code.includes('not-found') && !msg.includes('No document to update')) {
          throw updateErr;
        }
        knownExistingDocPaths.delete(path);
      }
    }

    const existingSnap = await withTimeout(
      getDoc(ref),
      8000,
      `publish-timeout: ${path} read`
    );
    if (existingSnap.exists()) {
      knownExistingDocPaths.add(path);
      await withTimeout(
        updateDoc(ref, {
          ...payloadWithoutTimestamps,
          updatedAt: serverTimestamp(),
        }),
        10000,
        `publish-timeout: ${path} update`
      );
    } else {
      await withTimeout(
        setDoc(ref, {
          ...payloadWithoutTimestamps,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        10000,
        `publish-timeout: ${path} create`
      );
      knownExistingDocPaths.add(path);
    }
    if (fingerprint) lastSyncedDocFingerprints.set(path, fingerprint);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function publishAllTeamStateToCloud(
  input: TeamCloudSnapshotInput,
  localPublishIdsRef: { current: Set<string> },
  options: { onlyChanged?: boolean; toleratePartialErrors?: boolean; onlySections?: string[] } = {}
): Promise<{
  publishId: string;
  mode: 'full' | 'interactive';
  publisherEmail: string | null;
  publisherName: string;
  succeededSections: string[];
  failedSections: string[];
}> {
  const onlyChanged = Boolean(options.onlyChanged);
  const toleratePartialErrors = Boolean(options.toleratePartialErrors);
  const sectionFilter =
    Array.isArray(options.onlySections) && options.onlySections.length > 0
      ? new Set(options.onlySections)
      : null;
  const shouldIncludeSection = (sectionKey: string) =>
    !sectionFilter || sectionFilter.has(sectionKey);
  const user = await ensureSignedInUser(Boolean(input.isAppAdmin));
  const isAdmin = await checkIsFirebaseAdmin(user);
  const publishId = `pub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  localPublishIdsRef.current.add(publishId);

  const safePublisherName = (input.publisherName || user.displayName || user.email || 'Team').slice(0, 80);

  // Strip PII (phone, parentContact) and heavy photoUrl from public players section
  const publicPlayers = input.players.slice(0, 100).map((p) => {
    const { phone: _phone, parentContact: _parentContact, photoUrl: _photoUrl, ...rest } = p;
    return stripUndefined(rest);
  });

  // Strip phone PII from carpool rides/requests for public section
  const safeCarpoolRides = input.carpoolRides.slice(0, 100).map((r) => {
    const { driverPhone: _driverPhone, ...rest } = r;
    return stripUndefined(rest);
  });
  const safeCarpoolRequests = input.carpoolRequests.slice(0, 100).map((r) => {
    const { phone: _phone, ...rest } = r;
    return stripUndefined(rest);
  });

  const writeTasks: Array<{ sectionKey: string; promise: Promise<void> }> = [];
  const skippedUnchangedSections: string[] = [];
  const queueDocWrite = (
    collectionName: string,
    docId: string,
    payload: Record<string, unknown>,
    skipIfUnchanged: boolean
  ) => {
    const logicalSection =
      collectionName === 'player_photo_chunks'
        ? 'players_public'
        : collectionName === 'gallery_photo_chunks'
        ? 'gallery'
        : docId;
    if (collectionName === 'team_sections' && !shouldIncludeSection(docId)) {
      return;
    }
    if (collectionName === 'team_private' && !shouldIncludeSection(docId)) {
      return;
    }
    if (collectionName === 'player_photo_chunks' && !shouldIncludeSection('players_public')) {
      return;
    }
    if (collectionName === 'gallery_photo_chunks' && !shouldIncludeSection('gallery')) {
      return;
    }
    const path = `${collectionName}/${docId}`;
    const {
      publishId: _p,
      updatedByUid: _uid,
      updatedByName: _uname,
      ...comparable
    } = payload;
    const fp = computePayloadFingerprint(comparable);
    if (skipIfUnchanged && lastSyncedDocFingerprints.get(path) === fp) {
      skippedUnchangedSections.push(logicalSection);
      return;
    }
    writeTasks.push({
      sectionKey: logicalSection,
      promise: upsertDocWithTimestamps(collectionName, docId, payload, fp),
    });
  };

  // Interactive sections (editable by any verified user)
  queueDocWrite(
    'team_sections',
    'events',
    {
      sectionType: 'events',
      publishId,
      updatedByUid: user.uid,
      updatedByName: safePublisherName,
      items: stripUndefined(input.events.slice(0, 500)),
    },
    onlyChanged
  );
  queueDocWrite(
    'team_sections',
    'polls',
    {
      sectionType: 'polls',
      publishId,
      updatedByUid: user.uid,
      updatedByName: safePublisherName,
      items: stripUndefined(input.polls.slice(0, 100)),
    },
    onlyChanged
  );
  queueDocWrite(
    'team_sections',
    'chat',
    {
      sectionType: 'chat',
      publishId,
      updatedByUid: user.uid,
      updatedByName: safePublisherName,
      items: stripUndefined(input.chatMessages.slice(-200)),
    },
    onlyChanged
  );
  queueDocWrite(
    'team_sections',
    'carpools',
    {
      sectionType: 'carpools',
      publishId,
      updatedByUid: user.uid,
      updatedByName: safePublisherName,
      rides: safeCarpoolRides,
      requests: safeCarpoolRequests,
    },
    onlyChanged
  );
  queueDocWrite(
    'team_sections',
    'verkauf',
    {
      sectionType: 'verkauf',
      publishId,
      updatedByUid: user.uid,
      updatedByName: safePublisherName,
      items: stripUndefined((input.verkaufItems || []).slice(0, 300)),
      messages: stripUndefined((input.verkaufMessages || []).slice(-200)),
      ...(input.verkaufMeta ? { meta: stripUndefined(input.verkaufMeta) } : {}),
    },
    onlyChanged
  );
  if (input.visitorLogs && input.visitorLogs.length > 0) {
    queueDocWrite(
      'team_sections',
      'visitors',
      {
        sectionType: 'visitors',
        publishId,
        updatedByUid: user.uid,
        updatedByName: safePublisherName,
        items: stripUndefined(input.visitorLogs.slice(0, 350)),
      },
      onlyChanged
    );
  }

  if (!isAdmin) {
    if (writeTasks.length === 0 && !sectionFilter) {
      queueDocWrite(
        'team_sections',
        'events',
        {
          sectionType: 'events',
          publishId,
          updatedByUid: user.uid,
          updatedByName: safePublisherName,
          items: stripUndefined(input.events.slice(0, 500)),
        },
        false
      );
    }
    const succeededSections = new Set<string>(skippedUnchangedSections);
    const failedSections = new Set<string>();
    if (writeTasks.length > 0) {
      if (toleratePartialErrors) {
        const settled = await withTimeout(
          Promise.allSettled(writeTasks.map((t) => t.promise)),
          18000,
          'publish-timeout: Die Cloud-Synchronisierung hat zu lange gedauert.'
        );
        settled.forEach((res, idx) => {
          const sec = writeTasks[idx]?.sectionKey;
          if (!sec) return;
          if (res.status === 'fulfilled') {
            succeededSections.add(sec);
          } else {
            failedSections.add(sec);
          }
        });
        const rejectedList = settled.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
        if (rejectedList.length > 0) {
          console.warn('Partial cloud sync failure (interactive):', rejectedList[0].reason);
        }
        const fulfilledCount = settled.filter((r) => r.status === 'fulfilled').length;
        if (fulfilledCount === 0 && rejectedList[0]) {
          throw rejectedList[0].reason;
        }
      } else {
        await withTimeout(
          Promise.all(writeTasks.map((t) => t.promise)),
          18000,
          'publish-timeout: Die Cloud-Synchronisierung hat zu lange gedauert.'
        );
        writeTasks.forEach((t) => succeededSections.add(t.sectionKey));
      }
    }
    for (const f of failedSections) {
      succeededSections.delete(f);
    }
    return {
      publishId,
      mode: 'interactive',
      publisherEmail: getUserEffectiveEmail(user) || user.email || null,
      publisherName: safePublisherName,
      succeededSections: Array.from(succeededSections),
      failedSections: Array.from(failedSections),
    };
  }

  // Protected Admin sections
  queueDocWrite(
    'team_sections',
    'players_public',
    {
      sectionType: 'players_public',
      publishId,
      updatedByUid: user.uid,
      updatedByName: safePublisherName,
      items: publicPlayers,
      deletedIds: input.deletedPlayerIds.slice(0, 200),
    },
    onlyChanged
  );
  queueDocWrite(
    'team_sections',
    'nominations',
    {
      sectionType: 'nominations',
      publishId,
      updatedByUid: user.uid,
      updatedByName: safePublisherName,
      items: stripUndefined(input.nominations.slice(0, 100)),
    },
    onlyChanged
  );
  queueDocWrite(
    'team_sections',
    'trikotwaesche',
    {
      sectionType: 'trikotwaesche',
      publishId,
      updatedByUid: user.uid,
      updatedByName: safePublisherName,
      items: stripUndefined(input.trikotwaesche.slice(0, 200)),
    },
    onlyChanged
  );
  queueDocWrite(
    'team_sections',
    'leibchen',
    {
      sectionType: 'leibchen',
      publishId,
      updatedByUid: user.uid,
      updatedByName: safePublisherName,
      items: stripUndefined(input.leibchenItems.slice(0, 200)),
    },
    onlyChanged
  );
  queueDocWrite(
    'team_sections',
    'announcements',
    {
      sectionType: 'announcements',
      publishId,
      updatedByUid: user.uid,
      updatedByName: safePublisherName,
      items: stripUndefined(input.announcements.slice(0, 200)),
    },
    onlyChanged
  );
  const safeOfficials = shouldIncludeSection('officials')
    ? await Promise.all(
        input.officials.slice(0, 100).map(async (off) => {
          if (
            off.photoUrl &&
            off.photoUrl.startsWith('data:image/') &&
            !off.photoUrl.startsWith('data:image/svg+xml') &&
            off.photoUrl.length > 48000
          ) {
            const compressed = await compressPhotoDataUrl(off.photoUrl);
            return stripUndefined({ ...off, photoUrl: compressed || undefined });
          }
          return stripUndefined(off);
        })
      )
    : input.officials.slice(0, 100);
  queueDocWrite(
    'team_sections',
    'officials',
    {
      sectionType: 'officials',
      publishId,
      updatedByUid: user.uid,
      updatedByName: safePublisherName,
      items: stripUndefined(safeOfficials),
    },
    onlyChanged
  );
  queueDocWrite(
    'team_sections',
    'kasse',
    {
      sectionType: 'kasse',
      publishId,
      updatedByUid: user.uid,
      updatedByName: safePublisherName,
      contributions: stripUndefined(input.contributions.slice(0, 100)),
      transactions: stripUndefined(input.transactions.slice(0, 500)),
    },
    onlyChanged
  );

  if (input.standings && input.standings.length > 0) {
    queueDocWrite(
      'team_sections',
      'standings',
      {
        sectionType: 'standings',
        publishId,
        updatedByUid: user.uid,
        updatedByName: safePublisherName,
        items: stripUndefined(input.standings.slice(0, 50)),
      },
      onlyChanged
    );
  }

  queueDocWrite(
    'team_private',
    'contacts',
    {
      docId: 'contacts',
      publishId,
      updatedByUid: user.uid,
      contacts: stripUndefined(
        input.players.slice(0, 100).map((p) => ({
          playerId: p.id,
          phone: p.phone || '',
          parentContact: p.parentContact || '',
        }))
      ),
    },
    true
  );
  queueDocWrite(
    'team_private',
    'activity_log',
    {
      docId: 'activity_log',
      publishId,
      updatedByUid: user.uid,
      entries: stripUndefined((input.activityLog || []).slice(0, 300)),
    },
    true
  );

  if (input.rolePasswordHashes) {
    queueDocWrite(
      'team_sections',
      'auth_config',
      {
        sectionType: 'auth_config',
        publishId,
        updatedByUid: user.uid,
        updatedByName: safePublisherName,
        items: [
          { role: 'admin', hash: input.rolePasswordHashes.admin },
          { role: 'kasse', hash: input.rolePasswordHashes.kasse },
          { role: 'trainer', hash: input.rolePasswordHashes.trainer },
        ],
      },
      true
    );
  }
  if (input.rolePasswords) {
    queueDocWrite(
      'team_private',
      'credentials',
      {
        docId: 'credentials',
        publishId,
        updatedByUid: user.uid,
        entries: [
          { role: 'admin', password: input.rolePasswords.admin },
          { role: 'kasse', password: input.rolePasswords.kasse },
          { role: 'trainer', password: input.rolePasswords.trainer },
        ],
      },
      true
    );
  }
  if (input.taktikConfig) {
    queueDocWrite(
      'team_sections',
      'taktik',
      {
        sectionType: 'taktik',
        publishId,
        updatedByUid: user.uid,
        updatedByName: safePublisherName,
        items: [stripUndefined(input.taktikConfig)],
      },
      onlyChanged
    );
  }
  if (input.galleryItems !== undefined) {
    queueDocWrite(
      'team_sections',
      'gallery',
      {
        sectionType: 'gallery',
        publishId,
        updatedByUid: user.uid,
        updatedByName: safePublisherName,
        items: stripUndefined(
          input.galleryItems.slice(0, 60).map((g) => ({
            ...g,
            imageUrl: '',
          }))
        ),
      },
      onlyChanged
    );
  }
  if (input.clubProfile) {
    queueDocWrite(
      'team_sections',
      'club_profile',
      {
        sectionType: 'club_profile',
        publishId,
        updatedByUid: user.uid,
        updatedByName: safePublisherName,
        items: [stripUndefined(input.clubProfile)],
      },
      onlyChanged
    );
  }
  if (input.memberAccounts !== undefined) {
    queueDocWrite(
      'team_sections',
      'member_accounts',
      {
        sectionType: 'member_accounts',
        publishId,
        updatedByUid: user.uid,
        updatedByName: safePublisherName,
        items: stripUndefined(input.memberAccounts.slice(0, 200)),
      },
      onlyChanged
    );
  }
  if (input.memberCredentials !== undefined) {
    queueDocWrite(
      'team_private',
      'member_credentials',
      {
        docId: 'member_credentials',
        publishId,
        updatedByUid: user.uid,
        entries: stripUndefined(input.memberCredentials.slice(0, 300)),
      },
      onlyChanged
    );
  }

  // Parallel player photo compression & chunking (always skip empty unused chunks and unchanged chunks)
  const photoEntries = (
    await Promise.all(
      input.players.map(async (p): Promise<[string, string] | null> => {
        if (p.photoUrl && !p.photoUrl.startsWith('data:image/svg+xml')) {
          const compressed = await compressPhotoDataUrl(p.photoUrl);
          if (compressed) return [p.id, compressed];
        }
        return null;
      })
    )
  ).filter((entry): entry is [string, string] => entry !== null);

  const perChunk = 8;
  for (let i = 0; i < PHOTO_CHUNK_COUNT; i++) {
    const chunkId = `chunk_${i}`;
    const path = `player_photo_chunks/${chunkId}`;
    const slice = photoEntries.slice(i * perChunk, (i + 1) * perChunk);
    if (slice.length === 0 && !knownExistingDocPaths.has(path)) {
      continue;
    }
    const photosMap: Record<string, string> = {};
    for (const [pid, url] of slice) {
      photosMap[pid] = url;
    }
    queueDocWrite(
      'player_photo_chunks',
      chunkId,
      {
        chunkId,
        publishId,
        updatedByUid: user.uid,
        photos: photosMap,
      },
      true
    );
  }

  // Parallel gallery photo compression & chunking (skip empty unused chunks and unchanged chunks)
  if (input.galleryItems !== undefined) {
    const galleryEntries = (
      await Promise.all(
        input.galleryItems.slice(0, 60).map(async (g): Promise<[string, string] | null> => {
          if (g.id && g.imageUrl && !g.imageUrl.startsWith('data:image/svg+xml')) {
            const compressed = await compressGalleryImageDataUrl(g.imageUrl);
            if (compressed) return [g.id, compressed];
          }
          return null;
        })
      )
    ).filter((entry): entry is [string, string] => entry !== null);

    const perGalleryChunk = 6;
    for (let i = 0; i < GALLERY_CHUNK_COUNT; i++) {
      const chunkId = `chunk_${i}`;
      const path = `gallery_photo_chunks/${chunkId}`;
      const slice = galleryEntries.slice(i * perGalleryChunk, (i + 1) * perGalleryChunk);
      if (slice.length === 0 && !knownExistingDocPaths.has(path)) {
        continue;
      }
      const photosMap: Record<string, string> = {};
      for (const [gid, url] of slice) {
        photosMap[gid] = url;
      }
      queueDocWrite(
        'gallery_photo_chunks',
        chunkId,
        {
          chunkId,
          publishId,
          updatedByUid: user.uid,
          photos: photosMap,
        },
        true
      );
    }
  }

  if (writeTasks.length === 0 && !sectionFilter) {
    queueDocWrite(
      'team_sections',
      'events',
      {
        sectionType: 'events',
        publishId,
        updatedByUid: user.uid,
        updatedByName: safePublisherName,
        items: stripUndefined(input.events.slice(0, 500)),
      },
      false
    );
  }

  const succeededSections = new Set<string>(skippedUnchangedSections);
  const failedSections = new Set<string>();
  if (writeTasks.length > 0) {
    if (toleratePartialErrors) {
      const settled = await withTimeout(
        Promise.allSettled(writeTasks.map((t) => t.promise)),
        18000,
        'publish-timeout: Cloud-Veröffentlichung dauert zu lange.'
      );
      settled.forEach((res, idx) => {
        const sec = writeTasks[idx]?.sectionKey;
        if (!sec) return;
        if (res.status === 'fulfilled') {
          succeededSections.add(sec);
        } else {
          failedSections.add(sec);
        }
      });
      const rejectedList = settled.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (rejectedList.length > 0) {
        console.warn('Partial cloud sync failure (admin):', rejectedList[0].reason);
      }
      const fulfilledCount = settled.filter((r) => r.status === 'fulfilled').length;
      if (fulfilledCount === 0 && rejectedList[0]) {
        throw rejectedList[0].reason;
      }
    } else {
      await withTimeout(
        Promise.all(writeTasks.map((t) => t.promise)),
        18000,
        'publish-timeout: Cloud-Veröffentlichung dauert zu lange.'
      );
      writeTasks.forEach((t) => succeededSections.add(t.sectionKey));
    }
  }
  for (const f of failedSections) {
    succeededSections.delete(f);
  }

  return {
    publishId,
    mode: 'full',
    publisherEmail: user.email,
    publisherName: safePublisherName,
    succeededSections: Array.from(succeededSections),
    failedSections: Array.from(failedSections),
  };
}

function logFirestoreListenerWarning(error: unknown, operationType: OperationType, path: string) {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  if (lower.includes('offline') || lower.includes('unavailable')) return;
  console.error(
    'Firestore Sync Warning:',
    JSON.stringify({
      error: message,
      operationType,
      path,
      userId: auth.currentUser?.uid || null,
    })
  );
}

function extractUpdatedAtMs(data: Record<string, any>): number {
  try {
    if (data.updatedAt && typeof data.updatedAt.toMillis === 'function') {
      return data.updatedAt.toMillis();
    }
    if (data.updatedAt && typeof data.updatedAt.seconds === 'number') {
      return data.updatedAt.seconds * 1000;
    }
  } catch {}
  return 0;
}

function dispatchSectionData(
  sectionId: TeamSectionId,
  data: Record<string, any>,
  callbacks: CloudSectionCallbacks
) {
  const publishId = String(data.publishId || '');
  const updatedByName = String(data.updatedByName || 'Team');
  const updatedAtMs = extractUpdatedAtMs(data);

  if (publishId && sectionId !== 'presence' && callbacks.onSyncMeta) {
    callbacks.onSyncMeta({ publishId, updatedByName, updatedAtMs });
  }

  switch (sectionId) {
    case 'players_public':
      if (Array.isArray(data.items) && callbacks.onPlayersPublic) {
        callbacks.onPlayersPublic(
          data.items as Player[],
          Array.isArray(data.deletedIds) ? (data.deletedIds as string[]) : [],
          publishId,
          updatedByName,
          updatedAtMs
        );
      }
      break;
    case 'events':
      if (Array.isArray(data.items) && callbacks.onEvents) {
        callbacks.onEvents(data.items as TeamEvent[], publishId, updatedByName, updatedAtMs);
      }
      break;
    case 'nominations':
      if (Array.isArray(data.items) && callbacks.onNominations) {
        callbacks.onNominations(data.items as MatchNomination[], publishId, updatedByName, updatedAtMs);
      }
      break;
    case 'trikotwaesche':
      if (Array.isArray(data.items) && callbacks.onTrikotwaesche) {
        callbacks.onTrikotwaesche(data.items as TrikotwaescheItem[], publishId, updatedByName, updatedAtMs);
      }
      break;
    case 'leibchen':
      if (Array.isArray(data.items) && callbacks.onLeibchen) {
        callbacks.onLeibchen(data.items as LeibchenwaescheItem[], publishId, updatedByName, updatedAtMs);
      }
      break;
    case 'announcements':
      if (Array.isArray(data.items) && callbacks.onAnnouncements) {
        callbacks.onAnnouncements(data.items as Announcement[], publishId, updatedByName, updatedAtMs);
      }
      break;
    case 'officials':
      if (Array.isArray(data.items) && callbacks.onOfficials) {
        callbacks.onOfficials(data.items as TeamOfficial[], publishId, updatedByName, updatedAtMs);
      }
      break;
    case 'polls':
      if (Array.isArray(data.items) && callbacks.onPolls) {
        callbacks.onPolls(data.items as TeamPoll[], publishId, updatedByName, updatedAtMs);
      }
      break;
    case 'chat':
      if (Array.isArray(data.items) && callbacks.onChat) {
        callbacks.onChat(data.items as ChatMessage[], publishId, updatedByName);
      }
      break;
    case 'carpools':
      if (callbacks.onCarpools) {
        callbacks.onCarpools(
          Array.isArray(data.rides) ? (data.rides as CarpoolRide[]) : [],
          Array.isArray(data.requests) ? (data.requests as CarpoolRequest[]) : [],
          publishId,
          updatedByName,
          updatedAtMs
        );
      }
      break;
    case 'kasse':
      if (callbacks.onKasse) {
        callbacks.onKasse(
          Array.isArray(data.contributions) ? (data.contributions as PlayerContributionRecord[]) : [],
          Array.isArray(data.transactions) ? (data.transactions as KassenTransaction[]) : [],
          publishId,
          updatedByName,
          updatedAtMs
        );
      }
      break;
    case 'presence':
      if (Array.isArray(data.items) && callbacks.onPresence) {
        callbacks.onPresence(data.items as PresenceMember[]);
      }
      break;
    case 'standings':
      if (Array.isArray(data.items) && callbacks.onStandings) {
        callbacks.onStandings(
          data.items as LeagueStanding[],
          publishId,
          updatedByName,
          updatedAtMs
        );
      }
      break;
    case 'auth_config':
      if (Array.isArray(data.items) && callbacks.onAuthHashes) {
        const parsed: Partial<RolePasswordHashes> = {};
        for (const item of data.items) {
          if (item && typeof item.role === 'string' && typeof item.hash === 'string') {
            if (item.role === 'admin' || item.role === 'kasse' || item.role === 'trainer') {
              const roleKey = item.role as keyof RolePasswordHashes;
              parsed[roleKey] = item.hash;
            }
          }
        }
        if (parsed.admin && parsed.kasse && parsed.trainer) {
          callbacks.onAuthHashes(parsed as RolePasswordHashes, publishId);
        }
      }
      break;
    case 'taktik':
      if (Array.isArray(data.items) && data.items[0] && callbacks.onTaktik) {
        callbacks.onTaktik(data.items[0] as TaktikBoardConfig, publishId, updatedByName, updatedAtMs);
      }
      break;
    case 'gallery':
      if (Array.isArray(data.items) && callbacks.onGallery) {
        callbacks.onGallery(data.items as GalleryImage[], publishId, updatedByName, updatedAtMs);
      }
      break;
    case 'club_profile':
      if (Array.isArray(data.items) && data.items[0] && callbacks.onClubProfile) {
        callbacks.onClubProfile(data.items[0] as ClubProfile, publishId, updatedByName, updatedAtMs);
      }
      break;
    case 'verkauf':
      if (callbacks.onVerkauf) {
        callbacks.onVerkauf(
          Array.isArray(data.items) ? (data.items as VerkaufMaterialItem[]) : [],
          Array.isArray(data.messages) ? (data.messages as ChatMessage[]) : [],
          data.meta && typeof data.meta === 'object'
            ? (data.meta as VerkaufListMeta)
            : undefined,
          publishId,
          updatedByName,
          updatedAtMs
        );
      }
      break;
    case 'visitors':
      if (Array.isArray(data.items) && callbacks.onVisitors) {
        callbacks.onVisitors(data.items as VisitorLogEntry[], publishId);
      }
      break;
    case 'member_accounts':
      if (Array.isArray(data.items) && callbacks.onMemberAccounts) {
        callbacks.onMemberAccounts(data.items as MemberAccount[], publishId);
      }
      break;
  }
}

export async function fetchAllTeamStateFromServer(
  isAdmin: boolean,
  callbacks: CloudSectionCallbacks
): Promise<{ fetchedCount: number; latestUpdatedByName?: string; latestUpdatedAtMs?: number }> {
  let fetchedCount = 0;
  const latestMetaBox: { current: CloudSyncMeta | null } = { current: null };

  const wrappedCallbacks: CloudSectionCallbacks = {
    ...callbacks,
    onSyncMeta: (meta) => {
      if (!latestMetaBox.current || meta.updatedAtMs >= latestMetaBox.current.updatedAtMs) {
        latestMetaBox.current = meta;
      }
      if (callbacks.onSyncMeta) callbacks.onSyncMeta(meta);
    },
  };

  // Fetch all public/shared sections directly from Firestore server (bypassing stale IndexedDB cache)
  await Promise.all(
    TEAM_SECTION_IDS.map(async (sectionId) => {
      const path = `team_sections/${sectionId}`;
      try {
        const snap = await getDocFromServer(doc(db, 'team_sections', sectionId));
        if (snap.exists()) {
          const data = snap.data();
          if (data) {
            recordSectionFingerprintFromServer(path, data);
            fetchedCount += 1;
            dispatchSectionData(sectionId, data, wrappedCallbacks);
          }
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (!msg.toLowerCase().includes('offline') && !msg.toLowerCase().includes('unavailable')) {
          console.warn(`Firestore section fetch warning (${path}):`, msg);
        }
      }
    })
  );

  // Fetch photo chunks from server
  const mergedPhotos: Record<string, string> = {};
  let latestPhotoPublishId = '';
  await Promise.all(
    Array.from({ length: PHOTO_CHUNK_COUNT }, (_, i) => i).map(async (i) => {
      const chunkId = `chunk_${i}`;
      const path = `player_photo_chunks/${chunkId}`;
      try {
        const snap = await getDocFromServer(doc(db, 'player_photo_chunks', chunkId));
        if (snap.exists()) {
          const data = snap.data();
          if (data && data.photos && typeof data.photos === 'object') {
            recordSectionFingerprintFromServer(path, data);
            Object.assign(mergedPhotos, data.photos as Record<string, string>);
            if (data.publishId) latestPhotoPublishId = String(data.publishId);
          }
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (!msg.toLowerCase().includes('offline') && !msg.toLowerCase().includes('unavailable')) {
          console.warn(`Firestore chunk fetch warning (${path}):`, msg);
        }
      }
    })
  );

  if (Object.keys(mergedPhotos).length > 0 && callbacks.onPlayerPhotos) {
    callbacks.onPlayerPhotos(mergedPhotos, latestPhotoPublishId);
  }

  // Fetch gallery photo chunks from server
  const mergedGalleryPhotos: Record<string, string> = {};
  let latestGalleryPhotoPublishId = '';
  await Promise.all(
    Array.from({ length: GALLERY_CHUNK_COUNT }, (_, i) => i).map(async (i) => {
      const chunkId = `chunk_${i}`;
      const path = `gallery_photo_chunks/${chunkId}`;
      try {
        const snap = await getDocFromServer(doc(db, 'gallery_photo_chunks', chunkId));
        if (snap.exists()) {
          const data = snap.data();
          if (data && data.photos && typeof data.photos === 'object') {
            recordSectionFingerprintFromServer(path, data);
            Object.assign(mergedGalleryPhotos, data.photos as Record<string, string>);
            if (data.publishId) latestGalleryPhotoPublishId = String(data.publishId);
          }
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (!msg.toLowerCase().includes('offline') && !msg.toLowerCase().includes('unavailable')) {
          console.warn(`Firestore gallery chunk fetch warning (${path}):`, msg);
        }
      }
    })
  );

  if (Object.keys(mergedGalleryPhotos).length > 0 && callbacks.onGalleryPhotos) {
    callbacks.onGalleryPhotos(mergedGalleryPhotos, latestGalleryPhotoPublishId);
  }

  // Fetch private contacts & activity log from server when admin
  if (isAdmin) {
    const path = 'team_private/contacts';
    try {
      const snap = await getDocFromServer(doc(db, 'team_private', 'contacts'));
      if (snap.exists()) {
        const data = snap.data();
        if (data && Array.isArray(data.contacts) && callbacks.onPrivateContacts) {
          callbacks.onPrivateContacts(
            data.contacts as { playerId: string; phone?: string; parentContact?: string }[],
            String(data.publishId || '')
          );
        }
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.toLowerCase().includes('offline') && !msg.toLowerCase().includes('unavailable')) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }

    const logPath = 'team_private/activity_log';
    try {
      const logSnap = await getDocFromServer(doc(db, 'team_private', 'activity_log'));
      if (logSnap.exists()) {
        const data = logSnap.data();
        if (data && Array.isArray(data.entries) && callbacks.onActivityLog) {
          callbacks.onActivityLog(
            data.entries as ActivityLogEntry[],
            String(data.publishId || '')
          );
        }
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.toLowerCase().includes('offline') && !msg.toLowerCase().includes('unavailable')) {
        handleFirestoreError(error, OperationType.GET, logPath);
      }
    }

    const credPath = 'team_private/credentials';
    try {
      const credSnap = await getDocFromServer(doc(db, 'team_private', 'credentials'));
      if (credSnap.exists()) {
        const data = credSnap.data();
        if (data && Array.isArray(data.entries) && callbacks.onPrivateCredentials) {
          const parsed: Partial<RolePasswords> = {};
          for (const entry of data.entries) {
            if (entry && typeof entry.role === 'string' && typeof entry.password === 'string') {
              if (entry.role === 'admin' || entry.role === 'kasse' || entry.role === 'trainer') {
                const roleKey = entry.role as keyof RolePasswords;
                parsed[roleKey] = entry.password;
              }
            }
          }
          if (parsed.admin && parsed.kasse && parsed.trainer) {
            callbacks.onPrivateCredentials(parsed as RolePasswords, String(data.publishId || ''));
          }
        }
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.toLowerCase().includes('offline') && !msg.toLowerCase().includes('unavailable')) {
        handleFirestoreError(error, OperationType.GET, credPath);
      }
    }

    const memberCredPath = 'team_private/member_credentials';
    try {
      const memberCredSnap = await getDocFromServer(doc(db, 'team_private', 'member_credentials'));
      if (memberCredSnap.exists()) {
        const data = memberCredSnap.data();
        if (data && Array.isArray(data.entries) && callbacks.onMemberCredentials) {
          callbacks.onMemberCredentials(
            data.entries as MemberCredentialSecret[],
            String(data.publishId || '')
          );
        }
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.toLowerCase().includes('offline') && !msg.toLowerCase().includes('unavailable')) {
        handleFirestoreError(error, OperationType.GET, memberCredPath);
      }
    }
  }

  return {
    fetchedCount,
    latestUpdatedByName: latestMetaBox.current?.updatedByName,
    latestUpdatedAtMs: latestMetaBox.current?.updatedAtMs,
  };
}

export function subscribeToTeamCloud(
  isAdmin: boolean,
  callbacks: CloudSectionCallbacks
): () => void {
  const unsubscribers: Unsubscribe[] = [];

  for (const sectionId of TEAM_SECTION_IDS) {
    const path = `team_sections/${sectionId}`;
    const unsub = onSnapshot(
      doc(db, 'team_sections', sectionId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data) {
          recordSectionFingerprintFromServer(path, data);
          dispatchSectionData(sectionId, data, callbacks);
        }
      },
      (error) => {
        logFirestoreListenerWarning(error, OperationType.GET, path);
      }
    );
    unsubscribers.push(unsub);
  }

  // Subscribe to photo chunks
  const aggregatedPhotos: Record<string, Record<string, string>> = {};
  for (let i = 0; i < PHOTO_CHUNK_COUNT; i++) {
    const chunkId = `chunk_${i}`;
    const path = `player_photo_chunks/${chunkId}`;
    const unsub = onSnapshot(
      doc(db, 'player_photo_chunks', chunkId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data && data.photos && typeof data.photos === 'object') {
          recordSectionFingerprintFromServer(path, data);
          aggregatedPhotos[chunkId] = data.photos as Record<string, string>;
          const merged: Record<string, string> = {};
          for (const chunk of Object.values(aggregatedPhotos)) {
            Object.assign(merged, chunk);
          }
          if (callbacks.onPlayerPhotos) {
            callbacks.onPlayerPhotos(merged, String(data.publishId || ''));
          }
        }
      },
      (error) => {
        logFirestoreListenerWarning(error, OperationType.GET, path);
      }
    );
    unsubscribers.push(unsub);
  }

  // Subscribe to gallery photo chunks
  const aggregatedGalleryPhotos: Record<string, Record<string, string>> = {};
  for (let i = 0; i < GALLERY_CHUNK_COUNT; i++) {
    const chunkId = `chunk_${i}`;
    const path = `gallery_photo_chunks/${chunkId}`;
    const unsub = onSnapshot(
      doc(db, 'gallery_photo_chunks', chunkId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data && data.photos && typeof data.photos === 'object') {
          recordSectionFingerprintFromServer(path, data);
          aggregatedGalleryPhotos[chunkId] = data.photos as Record<string, string>;
          const merged: Record<string, string> = {};
          for (const chunk of Object.values(aggregatedGalleryPhotos)) {
            Object.assign(merged, chunk);
          }
          if (callbacks.onGalleryPhotos) {
            callbacks.onGalleryPhotos(merged, String(data.publishId || ''));
          }
        }
      },
      (error) => {
        logFirestoreListenerWarning(error, OperationType.GET, path);
      }
    );
    unsubscribers.push(unsub);
  }

  // Subscribe to private contacts & activity log ONLY for verified admins
  if (isAdmin) {
    const path = 'team_private/contacts';
    const unsub = onSnapshot(
      doc(db, 'team_private', 'contacts'),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data && Array.isArray(data.contacts) && callbacks.onPrivateContacts) {
          callbacks.onPrivateContacts(
            data.contacts as { playerId: string; phone?: string; parentContact?: string }[],
            String(data.publishId || '')
          );
        }
      },
      (error) => {
        logFirestoreListenerWarning(error, OperationType.GET, path);
      }
    );
    unsubscribers.push(unsub);

    const logPath = 'team_private/activity_log';
    const unsubLog = onSnapshot(
      doc(db, 'team_private', 'activity_log'),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data && Array.isArray(data.entries) && callbacks.onActivityLog) {
          callbacks.onActivityLog(
            data.entries as ActivityLogEntry[],
            String(data.publishId || '')
          );
        }
      },
      (error) => {
        logFirestoreListenerWarning(error, OperationType.GET, logPath);
      }
    );
    unsubscribers.push(unsubLog);

    const credPath = 'team_private/credentials';
    const unsubCred = onSnapshot(
      doc(db, 'team_private', 'credentials'),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data && Array.isArray(data.entries) && callbacks.onPrivateCredentials) {
          const parsed: Partial<RolePasswords> = {};
          for (const entry of data.entries) {
            if (entry && typeof entry.role === 'string' && typeof entry.password === 'string') {
              if (entry.role === 'admin' || entry.role === 'kasse' || entry.role === 'trainer') {
                const roleKey = entry.role as keyof RolePasswords;
                parsed[roleKey] = entry.password;
              }
            }
          }
          if (parsed.admin && parsed.kasse && parsed.trainer) {
            callbacks.onPrivateCredentials(parsed as RolePasswords, String(data.publishId || ''));
          }
        }
      },
      (error) => {
        logFirestoreListenerWarning(error, OperationType.GET, credPath);
      }
    );
    unsubscribers.push(unsubCred);
    const memberCredPath = 'team_private/member_credentials';
    const unsubMemberCred = onSnapshot(
      doc(db, 'team_private', 'member_credentials'),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data && Array.isArray(data.entries) && callbacks.onMemberCredentials) {
          callbacks.onMemberCredentials(
            data.entries as MemberCredentialSecret[],
            String(data.publishId || '')
          );
        }
      },
      (error) => {
        logFirestoreListenerWarning(error, OperationType.GET, memberCredPath);
      }
    );
    unsubscribers.push(unsubMemberCred);
  }

  return () => {
    unsubscribers.forEach((u) => u());
  };
}

async function submitMemberRequestViaRest(
  cleanId: string,
  req: MemberRequestDoc
): Promise<boolean> {
  try {
    const { projectId, firestoreDatabaseId, apiKey } = FIREBASE_APP_CONFIG;
    if (!projectId || !firestoreDatabaseId || !apiKey) return false;

    const cleanUsername = req.username.trim().slice(0, 50);
    const cleanDisplayName = req.displayName.trim().slice(0, 80);
    const cleanPasswordHash = req.passwordHash.trim().slice(0, 140);
    const cleanPlainPassword = req.plainPassword.trim().slice(0, 80);
    if (
      cleanId.length < 3 ||
      cleanUsername.length < 3 ||
      !cleanDisplayName ||
      cleanPasswordHash.length < 16 ||
      cleanPlainPassword.length < 4
    ) {
      return false;
    }

    const cleanAccountType =
      req.accountType === 'eltern' ||
      req.accountType === 'trainer' ||
      req.accountType === 'kasse'
        ? req.accountType
        : 'spieler';
    const createdAtMs = Math.round(Number(req.createdAtMs || Date.now()));
    const fields: Record<string, unknown> = {
      id: { stringValue: cleanId },
      requestType: { stringValue: req.requestType },
      username: { stringValue: cleanUsername },
      displayName: { stringValue: cleanDisplayName },
      accountType: { stringValue: cleanAccountType },
      passwordHash: { stringValue: cleanPasswordHash },
      plainPassword: { stringValue: cleanPlainPassword },
      status: { stringValue: 'pending' },
      createdAtMs: { integerValue: String(createdAtMs) },
    };
    if (req.targetAccountId && req.targetAccountId.trim()) {
      fields.targetAccountId = { stringValue: req.targetAccountId.trim().slice(0, 80) };
    }
    if (req.linkedPlayerId && req.linkedPlayerId.trim()) {
      fields.linkedPlayerId = { stringValue: req.linkedPlayerId.trim().slice(0, 80) };
    }
    if (req.linkedPlayerName && req.linkedPlayerName.trim()) {
      fields.linkedPlayerName = { stringValue: req.linkedPlayerName.trim().slice(0, 80) };
    }

    const docPath = `projects/${projectId}/databases/${firestoreDatabaseId}/documents/member_requests/${cleanId}`;
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents:commit?key=${encodeURIComponent(
      apiKey
    )}`;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        ...(controller ? { signal: controller.signal } : {}),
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
        return true;
      }
      const errBody = await res.text().catch(() => '');
      console.warn('Firestore REST member request commit failed:', res.status, errBody);
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch (err) {
    console.warn('Firestore REST member request submit error:', err);
    return false;
  }
}

// Submit a Spieler/Eltern registration or member password change into Firestore (REST-first for speed, SDK fallback)
export async function submitMemberRequestToCloud(req: MemberRequestDoc): Promise<boolean> {
  const cleanId = req.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  const restOk = await submitMemberRequestViaRest(cleanId, req);
  if (restOk) {
    void pingLoginSignalInCloud();
    return true;
  }

  try {
    const cleanUsername = req.username.trim().slice(0, 50);
    const cleanDisplayName = req.displayName.trim().slice(0, 80);
    const cleanPasswordHash = req.passwordHash.trim().slice(0, 140);
    const cleanPlainPassword = req.plainPassword.trim().slice(0, 80);
    if (
      cleanId.length < 3 ||
      cleanUsername.length < 3 ||
      !cleanDisplayName ||
      cleanPasswordHash.length < 16 ||
      cleanPlainPassword.length < 4
    ) {
      return false;
    }
    const payload = stripUndefined({
      id: cleanId,
      requestType: req.requestType,
      ...(req.targetAccountId?.trim() ? { targetAccountId: req.targetAccountId.trim().slice(0, 80) } : {}),
      username: cleanUsername,
      displayName: cleanDisplayName,
      accountType:
        req.accountType === 'eltern' ||
        req.accountType === 'trainer' ||
        req.accountType === 'kasse'
          ? req.accountType
          : 'spieler',
      ...(req.linkedPlayerId?.trim() ? { linkedPlayerId: req.linkedPlayerId.trim().slice(0, 80) } : {}),
      ...(req.linkedPlayerName?.trim() ? { linkedPlayerName: req.linkedPlayerName.trim().slice(0, 80) } : {}),
      passwordHash: cleanPasswordHash,
      plainPassword: cleanPlainPassword,
      status: 'pending' as const,
      createdAtMs: Number(req.createdAtMs || Date.now()),
      createdAt: serverTimestamp(),
    });
    await withTimeout(
      setDoc(doc(db, 'member_requests', cleanId), payload),
      3500,
      'member-request-timeout'
    );
    void pingLoginSignalInCloud();
    return true;
  } catch (err) {
    console.warn('Firestore SDK member request submit fallback failed:', err);
    return false;
  }
}

async function fetchPendingMemberRequestsViaRest(): Promise<MemberRequestDoc[]> {
  try {
    const user = auth.currentUser;
    if (!user || !user.emailVerified) return [];
    const { projectId, firestoreDatabaseId, apiKey } = FIREBASE_APP_CONFIG;
    if (!projectId || !firestoreDatabaseId || !apiKey) return [];
    const idToken = await user.getIdToken();
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents:runQuery?key=${encodeURIComponent(
      apiKey
    )}`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        ...(controller ? { signal: controller.signal } : {}),
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'member_requests' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'status' },
                op: 'EQUAL',
                value: { stringValue: 'pending' },
              },
            },
            limit: 100,
          },
        }),
      });
      if (!res.ok) return [];
      const rows = (await res.json()) as Array<{
        document?: {
          name?: string;
          fields?: Record<string, { stringValue?: string; integerValue?: string; doubleValue?: number }>;
        };
      }>;
      if (!Array.isArray(rows)) return [];
      const out: MemberRequestDoc[] = [];
      for (const row of rows) {
        const f = row?.document?.fields;
        if (!f) continue;
        const id = f.id?.stringValue || row.document?.name?.split('/').pop() || '';
        const username = f.username?.stringValue || '';
        const displayName = f.displayName?.stringValue || '';
        const passwordHash = f.passwordHash?.stringValue || '';
        const plainPassword = f.plainPassword?.stringValue || '';
        if (!id || !username || !displayName || !passwordHash) continue;
        const rawType = f.accountType?.stringValue;
        const accountType =
          rawType === 'eltern' || rawType === 'trainer' || rawType === 'kasse'
            ? rawType
            : 'spieler';
        out.push({
          id,
          requestType: f.requestType?.stringValue === 'password_change' ? 'password_change' : 'register',
          targetAccountId: f.targetAccountId?.stringValue || undefined,
          username,
          displayName,
          accountType,
          linkedPlayerId: f.linkedPlayerId?.stringValue || undefined,
          linkedPlayerName: f.linkedPlayerName?.stringValue || undefined,
          passwordHash,
          plainPassword,
          status: 'pending',
          createdAtMs: Number(f.createdAtMs?.integerValue ?? f.createdAtMs?.doubleValue ?? Date.now()),
        });
      }
      return out;
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    return [];
  }
}

export async function fetchPendingMemberRequestsFromServer(): Promise<MemberRequestDoc[]> {
  try {
    const q = query(collection(db, 'member_requests'), where('status', '==', 'pending'));
    const snap = await withTimeout(getDocsFromServer(q), 4500, 'member-requests-fetch-timeout');
    const sdkList = snap.docs.map((d) => d.data() as MemberRequestDoc);
    if (sdkList.length > 0) return sdkList;
  } catch (err) {
    console.warn('Could not fetch pending member requests via SDK, trying REST:', err);
  }
  return await fetchPendingMemberRequestsViaRest();
}

export function subscribeToPendingMemberRequests(
  onRequests: (requests: MemberRequestDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'member_requests'), where('status', '==', 'pending'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as MemberRequestDoc);
      onRequests(list);
    },
    (err) => {
      console.warn('Pending member requests listener warning:', err);
      if (onError) onError(err);
    }
  );
}

export async function deleteMemberRequestFromCloud(requestId: string): Promise<void> {
  try {
    const cleanId = requestId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    await deleteDoc(doc(db, 'member_requests', cleanId));
  } catch {
    // Ignore cleanup errors
  }
}

// Fast isolated single-doc fetch of team_sections/member_accounts (works for Guests too via Firestore rules allow get)
export async function fetchMemberAccountsSectionFromServer(): Promise<{
  accounts: MemberAccount[];
  publishId: string;
} | null> {
  try {
    const snap = await withTimeout(
      getDocFromServer(doc(db, 'team_sections', 'member_accounts')),
      7000,
      'member-accounts-fetch-timeout'
    );
    if (!snap.exists()) return null;
    const data = snap.data();
    if (!data || !Array.isArray(data.items)) return null;
    recordSectionFingerprintFromServer('team_sections/member_accounts', data);
    return {
      accounts: data.items as MemberAccount[],
      publishId: String(data.publishId || ''),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.toLowerCase().includes('offline') && !msg.toLowerCase().includes('unavailable')) {
      console.warn('Direct member_accounts fetch warning:', err);
    }
    return null;
  }
}

// Fast isolated single-doc write of team_sections/member_accounts so approvals/blocks never get dropped by a 25-doc batch failure
export async function publishMemberAccountsSectionToCloud(
  memberAccounts: MemberAccount[],
  publisherName: string,
  localPublishIdsRef: { current: Set<string> }
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, error: 'not-signed-in' };
  }
  const isAdmin = await checkIsFirebaseAdmin(user).catch(() => false);
  if (!isAdmin) {
    return { ok: false, error: 'not-admin' };
  }
  const publishId = `ma-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  localPublishIdsRef.current.add(publishId);
  const safePublisherName = (publisherName || user.displayName || user.email || 'Admin').slice(0, 80);
  const payload = {
    sectionType: 'member_accounts',
    publishId,
    updatedByUid: user.uid,
    updatedByName: safePublisherName,
    items: stripUndefined(memberAccounts.slice(0, 200)),
  };
  const { publishId: _p, updatedByUid: _u, updatedByName: _n, ...comparable } = payload;
  const fp = computePayloadFingerprint(comparable);

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await upsertDocWithTimestamps('team_sections', 'member_accounts', payload, fp);
      return { ok: true };
    } catch (err) {
      if (attempt === 1) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  return { ok: false, error: 'unknown' };
}

export async function publishMemberCredentialsToCloud(
  credentials: MemberCredentialSecret[]
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const isAdmin = await checkIsFirebaseAdmin(user).catch(() => false);
  if (!isAdmin) return false;
  const publishId = `mc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const payload = {
    docId: 'member_credentials',
    publishId,
    updatedByUid: user.uid,
    entries: stripUndefined(credentials.slice(0, 300)),
  };
  const { publishId: _p, updatedByUid: _u, ...comparable } = payload;
  const fp = computePayloadFingerprint(comparable);
  try {
    await upsertDocWithTimestamps('team_private', 'member_credentials', payload, fp);
    return true;
  } catch (err) {
    console.warn('Member credentials cloud write warning:', err);
    return false;
  }
}

// Fast isolated single-doc write of team_sections/chat (no photo compression, no 25-doc batch)
export async function publishChatSectionToCloud(
  chatMessages: ChatMessage[],
  publisherName: string,
  localPublishIdsRef: { current: Set<string> }
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const publishId = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  localPublishIdsRef.current.add(publishId);
  const safePublisherName = (publisherName || user.displayName || user.email || 'Team').slice(0, 80);
  const payload = {
    sectionType: 'chat',
    publishId,
    updatedByUid: user.uid,
    updatedByName: safePublisherName,
    items: stripUndefined(chatMessages.slice(-200)),
  };
  const { publishId: _p, updatedByUid: _u, updatedByName: _n, ...comparable } = payload;
  const fp = computePayloadFingerprint(comparable);
  try {
    await upsertDocWithTimestamps('team_sections', 'chat', payload, fp);
    return true;
  } catch (err) {
    console.warn('Direct chat publish warning:', err);
    return false;
  }
}

// Append-only cross-device chat submission for approved members without Firebase Google Auth
export async function submitChatMessageToInboxCloud(msg: ChatInboxDoc): Promise<boolean> {
  try {
    const cleanId = msg.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    const payload = stripUndefined({
      id: cleanId,
      authorName: (msg.authorName || 'Mitglied').trim().slice(0, 80) || 'Mitglied',
      authorRole: msg.authorRole,
      content: (msg.content || '').trim().slice(0, 1500),
      category: msg.category || 'Allgemein',
      timestamp: (msg.timestamp || '').trim().slice(0, 40) || 'Jetzt',
      status: 'pending' as const,
      createdAtMs: Number(msg.createdAtMs || Date.now()),
      createdAt: serverTimestamp(),
    });
    await withTimeout(setDoc(doc(db, 'chat_inbox', cleanId), payload), 8000, 'chat-inbox-timeout');
    return true;
  } catch (err) {
    console.warn('Firestore chat_inbox submit warning:', err);
    return false;
  }
}

export async function fetchPendingChatInboxFromServer(): Promise<ChatInboxDoc[]> {
  try {
    const q = query(collection(db, 'chat_inbox'), where('status', '==', 'pending'));
    const snap = await withTimeout(getDocsFromServer(q), 6000, 'chat-inbox-fetch-timeout');
    return snap.docs.map((d) => d.data() as ChatInboxDoc);
  } catch {
    return [];
  }
}

export function subscribeToPendingChatInbox(
  onMessages: (messages: ChatInboxDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'chat_inbox'), where('status', '==', 'pending'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as ChatInboxDoc);
      onMessages(list);
    },
    (err) => {
      console.warn('Pending chat_inbox listener warning:', err);
      if (onError) onError(err);
    }
  );
}

export async function deleteChatInboxFromCloud(msgId: string): Promise<void> {
  try {
    const cleanId = msgId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    await deleteDoc(doc(db, 'chat_inbox', cleanId));
  } catch {
    // Ignore cleanup errors
  }
}

// Admin-only Kasse change alert delivery (write-only create when Kasse changes, read/deleted strictly by verified admins)
export async function submitKasseAlertToCloud(alert: KasseAlertDoc): Promise<boolean> {
  try {
    const cleanId = alert.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    const allowedActions = new Set([
      'payment_toggle',
      'tx_add',
      'tx_edit',
      'tx_delete',
      'row_delete',
      'sync_update',
    ]);
    const allowedRoles = new Set(['kasse', 'kassenwart', 'admin', 'admin2', 'system']);
    const payload = stripUndefined({
      id: cleanId.length >= 3 ? cleanId : `ka_${Date.now()}`,
      actionType: allowedActions.has(alert.actionType) ? alert.actionType : 'sync_update',
      title: (alert.title || 'Kasse geändert').trim().slice(0, 140) || 'Kasse geändert',
      details:
        (alert.details || 'Änderung in der Mannschaftskasse').trim().slice(0, 300) ||
        'Änderung in der Mannschaftskasse',
      actorName: (alert.actorName || 'Kassenwart').trim().slice(0, 80) || 'Kassenwart',
      actorRole: allowedRoles.has(alert.actorRole) ? alert.actorRole : 'system',
      originSessionId: alert.originSessionId ? String(alert.originSessionId).slice(0, 80) : undefined,
      status: 'pending' as const,
      createdAtMs: Number(alert.createdAtMs || Date.now()),
      createdAt: serverTimestamp(),
    });
    await withTimeout(setDoc(doc(db, 'kasse_alerts', payload.id), payload), 8000, 'kasse-alert-timeout');
    return true;
  } catch (err) {
    console.warn('Firestore kasse_alerts submit warning:', err);
    return false;
  }
}

export async function fetchPendingKasseAlertsFromServer(): Promise<KasseAlertDoc[]> {
  try {
    const q = query(collection(db, 'kasse_alerts'), where('status', '==', 'pending'));
    const snap = await withTimeout(getDocsFromServer(q), 6000, 'kasse-alerts-fetch-timeout');
    return snap.docs.map((d) => d.data() as KasseAlertDoc);
  } catch {
    return [];
  }
}

export function subscribeToPendingKasseAlerts(
  onAlerts: (alerts: KasseAlertDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'kasse_alerts'), where('status', '==', 'pending'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as KasseAlertDoc);
      onAlerts(list);
    },
    (err) => {
      console.warn('Pending kasse_alerts listener warning:', err);
      if (onError) onError(err);
    }
  );
}

export async function deleteKasseAlertFromCloud(alertId: string): Promise<void> {
  try {
    const cleanId = alertId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    await deleteDoc(doc(db, 'kasse_alerts', cleanId));
  } catch {
    // Ignore cleanup errors
  }
}

// Admin-only RSVP Absage alert delivery (write-only create when player declines, read/deleted strictly by verified admins)
export async function submitRsvpAlertToCloud(alert: RsvpAlertDoc): Promise<boolean> {
  try {
    const cleanId = alert.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    const allowedEventTypes = new Set(['spiel', 'training', 'turnier', 'sonstiges']);
    const payload = stripUndefined({
      id: cleanId.length >= 3 ? cleanId : `ra_${Date.now()}`,
      eventId: String(alert.eventId || 'event').trim().slice(0, 80) || 'event',
      eventTitle: String(alert.eventTitle || 'Termin').trim().slice(0, 140) || 'Termin',
      eventType: allowedEventTypes.has(alert.eventType) ? alert.eventType : 'training',
      eventDate: String(alert.eventDate || new Date().toLocaleDateString('en-CA')).trim().slice(0, 20),
      eventTime: String(alert.eventTime || '').trim().slice(0, 20),
      playerId: String(alert.playerId || 'player').trim().slice(0, 80) || 'player',
      playerName: String(alert.playerName || 'Spieler').trim().slice(0, 80) || 'Spieler',
      reason: alert.reason ? String(alert.reason).trim().slice(0, 160) : undefined,
      note: alert.note ? String(alert.note).trim().slice(0, 240) : undefined,
      actorName: String(alert.actorName || alert.playerName || 'Spieler').trim().slice(0, 80) || 'Spieler',
      actorRole: String(alert.actorRole || 'mitglied').trim().slice(0, 30) || 'mitglied',
      originSessionId: alert.originSessionId ? String(alert.originSessionId).slice(0, 80) : undefined,
      status: 'pending' as const,
      createdAtMs: Number(alert.createdAtMs || Date.now()),
      createdAt: serverTimestamp(),
    });
    await withTimeout(setDoc(doc(db, 'rsvp_alerts', payload.id), payload), 8000, 'rsvp-alert-timeout');
    return true;
  } catch (err) {
    console.warn('Firestore rsvp_alerts submit warning:', err);
    return false;
  }
}

export async function fetchPendingRsvpAlertsFromServer(): Promise<RsvpAlertDoc[]> {
  try {
    const q = query(collection(db, 'rsvp_alerts'), where('status', '==', 'pending'));
    const snap = await withTimeout(getDocsFromServer(q), 6000, 'rsvp-alerts-fetch-timeout');
    return snap.docs.map((d) => d.data() as RsvpAlertDoc);
  } catch {
    return [];
  }
}

export function subscribeToPendingRsvpAlerts(
  onAlerts: (alerts: RsvpAlertDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'rsvp_alerts'), where('status', '==', 'pending'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as RsvpAlertDoc);
      onAlerts(list);
    },
    (err) => {
      console.warn('Pending rsvp_alerts listener warning:', err);
      if (onError) onError(err);
    }
  );
}

export async function deleteRsvpAlertFromCloud(alertId: string): Promise<void> {
  try {
    const cleanId = alertId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    await deleteDoc(doc(db, 'rsvp_alerts', cleanId));
  } catch {
    // Ignore cleanup errors
  }
}

// Publish lightweight presence heartbeat when user is verified via Firebase Auth
export async function publishPresenceHeartbeat(
  sessionId: string,
  name: string,
  role: string,
  extraMembers: PresenceMember[] = []
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const path = 'team_sections/presence';
  const ref = doc(db, 'team_sections', 'presence');
  const now = Date.now();
  const safeName = (name || user.displayName || 'Mitglied').trim().slice(0, 60) || 'Mitglied';
  const safeRole = (role || 'Mitglied').trim().slice(0, 30) || 'Mitglied';

  try {
    let snap;
    try {
      snap = await withTimeout(getDocFromServer(ref), 5000, 'presence-read-timeout');
    } catch {
      snap = await withTimeout(getDoc(ref), 4000, 'presence-cache-timeout');
    }

    const bySession = new Map<string, PresenceMember>();
    if (snap.exists()) {
      const data = snap.data();
      if (Array.isArray(data?.items)) {
        for (const m of data.items as PresenceMember[]) {
          if (m && m.sessionId && m.sessionId !== sessionId && now - (Number(m.lastSeenMs) || 0) < 3 * 60 * 1000) {
            bySession.set(m.sessionId, m);
          }
        }
      }
    }

    for (const extra of extraMembers) {
      if (extra && extra.sessionId && extra.sessionId !== sessionId && now - (Number(extra.lastSeenMs) || 0) < 3 * 60 * 1000) {
        const prev = bySession.get(extra.sessionId);
        if (!prev || extra.lastSeenMs > prev.lastSeenMs) {
          bySession.set(extra.sessionId, {
            sessionId: extra.sessionId.slice(0, 80),
            name: (extra.name || 'Mitglied').slice(0, 60),
            role: (extra.role || 'guest').slice(0, 30),
            lastSeenMs: extra.lastSeenMs,
          });
        }
      }
    }

    const updatedItems: PresenceMember[] = [
      { sessionId, name: safeName, role: safeRole, lastSeenMs: now },
      ...Array.from(bySession.values()),
    ].slice(0, 50);

    const publishId = `pres-${now}-${Math.random().toString(36).slice(2, 6)}`;
    if (snap.exists()) {
      await withTimeout(
        updateDoc(ref, {
          publishId,
          updatedByUid: user.uid,
          updatedByName: safeName,
          items: stripUndefined(updatedItems),
          updatedAt: serverTimestamp(),
        }),
        6000,
        'presence-write-timeout'
      );
    } else {
      await withTimeout(
        setDoc(ref, {
          sectionType: 'presence',
          publishId,
          updatedByUid: user.uid,
          updatedByName: safeName,
          items: stripUndefined(updatedItems),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        6000,
        'presence-create-timeout'
      );
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('timeout')) return;
    logFirestoreListenerWarning(error, OperationType.WRITE, path);
  }
}

// Cross-device online presence pings from clients without Google Auth (e.g. mobile members/guests on Shared App)
export async function submitPresencePingToCloud(ping: {
  id: string;
  sessionId: string;
  name: string;
  role: string;
  lastSeenMs: number;
}): Promise<boolean> {
  try {
    const cleanId = ping.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    const payload = stripUndefined({
      id: cleanId.length >= 3 ? cleanId : `pp_${Date.now()}`,
      sessionId: String(ping.sessionId || 'sess').trim().slice(0, 80) || 'sess',
      name: String(ping.name || 'Mitglied').trim().slice(0, 80) || 'Mitglied',
      role: String(ping.role || 'guest').trim().slice(0, 30) || 'guest',
      lastSeenMs: Number(ping.lastSeenMs || Date.now()),
      status: 'pending' as const,
      createdAt: serverTimestamp(),
    });
    await withTimeout(setDoc(doc(db, 'presence_pings', payload.id), payload), 6000, 'presence-ping-timeout');
    return true;
  } catch {
    return false;
  }
}

export async function fetchPendingPresencePingsFromServer(): Promise<PresencePingDoc[]> {
  try {
    const q = query(collection(db, 'presence_pings'), where('status', '==', 'pending'));
    const snap = await withTimeout(getDocsFromServer(q), 6000, 'presence-pings-fetch-timeout');
    return snap.docs.map((d) => d.data() as PresencePingDoc);
  } catch {
    return [];
  }
}

export function subscribeToPendingPresencePings(
  onPings: (pings: PresencePingDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'presence_pings'), where('status', '==', 'pending'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as PresencePingDoc);
      onPings(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function deletePresencePingFromCloud(pingId: string): Promise<void> {
  try {
    const cleanId = pingId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    await deleteDoc(doc(db, 'presence_pings', cleanId));
  } catch {
    // Ignore cleanup errors
  }
}

// Cross-device non-PII visitor log pings for mobile/Shared App clients
export async function submitVisitorPingToCloud(ping: Omit<VisitorPingDoc, 'status'>): Promise<boolean> {
  try {
    const cleanId = ping.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    const payload = stripUndefined({
      id: cleanId.length >= 3 ? cleanId : `vp_${Date.now()}`,
      deviceId: String(ping.deviceId || 'device').trim().slice(0, 80) || 'device',
      displayName: String(ping.displayName || 'Gast').trim().slice(0, 80) || 'Gast',
      role: String(ping.role || 'guest').trim().slice(0, 30) || 'guest',
      ...(ping.accountId ? { accountId: String(ping.accountId).slice(0, 80) } : {}),
      ...(ping.accountType ? { accountType: String(ping.accountType).slice(0, 30) } : {}),
      ...(ping.linkedPlayerId ? { linkedPlayerId: String(ping.linkedPlayerId).slice(0, 80) } : {}),
      deviceSummary: String(ping.deviceSummary || 'Mobilgerät').trim().slice(0, 100) || 'Mobilgerät',
      platform: String(ping.platform || 'Mobil').trim().slice(0, 60) || 'Mobil',
      browser: String(ping.browser || 'Browser').trim().slice(0, 60) || 'Browser',
      ...(ping.screenRes ? { screenRes: String(ping.screenRes).slice(0, 40) } : {}),
      ...(ping.locationLabel ? { locationLabel: String(ping.locationLabel).slice(0, 120) } : {}),
      ...(ping.timezone ? { timezone: String(ping.timezone).slice(0, 80) } : {}),
      ...(ping.language ? { language: String(ping.language).slice(0, 40) } : {}),
      date: String(ping.date || new Date().toLocaleDateString('en-CA')).slice(0, 20),
      lastVisitMs: Number(ping.lastVisitMs || Date.now()),
      ...(ping.visitedPage ? { visitedPage: String(ping.visitedPage).slice(0, 80) } : {}),
      ...(typeof ping.isNewSessionVisit === 'boolean'
        ? { isNewSessionVisit: ping.isNewSessionVisit }
        : {}),
      status: 'pending' as const,
      createdAt: serverTimestamp(),
    });
    await withTimeout(setDoc(doc(db, 'visitor_pings', payload.id), payload), 6000, 'visitor-ping-timeout');
    return true;
  } catch {
    return false;
  }
}

export async function fetchPendingVisitorPingsFromServer(): Promise<VisitorPingDoc[]> {
  try {
    const q = query(collection(db, 'visitor_pings'), where('status', '==', 'pending'));
    const snap = await withTimeout(getDocsFromServer(q), 6000, 'visitor-pings-fetch-timeout');
    return snap.docs.map((d) => d.data() as VisitorPingDoc);
  } catch {
    return [];
  }
}

export function subscribeToPendingVisitorPings(
  onPings: (pings: VisitorPingDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'visitor_pings'), where('status', '==', 'pending'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as VisitorPingDoc);
      onPings(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function deleteVisitorPingFromCloud(pingId: string): Promise<void> {
  try {
    const cleanId = pingId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    await deleteDoc(doc(db, 'visitor_pings', cleanId));
  } catch {
    // Ignore cleanup errors
  }
}

export async function publishVisitorsSectionToCloud(
  visitorLogs: VisitorLogEntry[],
  publisherName: string,
  localPublishIdsRef: { current: Set<string> }
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const isAdmin = await checkIsFirebaseAdmin(user).catch(() => false);
  if (!isAdmin) return false;
  const publishId = `vis-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  localPublishIdsRef.current.add(publishId);
  const safePublisherName = (publisherName || user.displayName || user.email || 'Admin').slice(0, 80);
  const payload = {
    sectionType: 'visitors',
    publishId,
    updatedByUid: user.uid,
    updatedByName: safePublisherName,
    items: stripUndefined(visitorLogs.slice(0, 350)),
  };
  const { publishId: _p, updatedByUid: _u, updatedByName: _n, ...comparable } = payload;
  const fp = computePayloadFingerprint(comparable);
  try {
    await upsertDocWithTimestamps('team_sections', 'visitors', payload, fp);
    return true;
  } catch {
    return false;
  }
}

export async function saveRevisionToCloud(revision: SaveRevisionEntry): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const isAdmin = await checkIsFirebaseAdmin(user).catch(() => false);
  if (!isAdmin) return false;

  const cleanId = String(revision.id || `rev_${Date.now()}`)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80);
  const docPath = `team_revisions/${cleanId}`;

  const payload = stripUndefined({
    id: cleanId,
    savedAtMs: Number(revision.savedAtMs) || Date.now(),
    savedByName: String(revision.savedByName || 'Admin').trim().slice(0, 80) || 'Admin',
    savedByRole: String(revision.savedByRole || 'admin').trim().slice(0, 30) || 'admin',
    saveType: revision.saveType || 'manual_save',
    summary: String(revision.summary || 'Änderungen gespeichert').trim().slice(0, 300),
    changes: (revision.changes || []).map((c) => String(c).slice(0, 280)).slice(0, 120),
    ...(revision.statsPreview ? { statsPreview: revision.statsPreview } : {}),
    snapshot: revision.snapshot,
    updatedByUid: user.uid,
    createdAt: serverTimestamp(),
  });

  try {
    await withTimeout(setDoc(doc(db, 'team_revisions', cleanId), payload), 10000, 'save-revision-timeout');
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      try {
        handleFirestoreError(error, OperationType.CREATE, docPath);
      } catch {
        // Logged structured FirestoreErrorInfo
      }
    }
    return false;
  }
}

export async function fetchRevisionsFromCloud(maxCount = 30): Promise<SaveRevisionEntry[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return [];
  const isAdmin = await checkIsFirebaseAdmin(user).catch(() => false);
  if (!isAdmin) return [];

  const path = 'team_revisions';
  try {
    const q = query(collection(db, path), orderBy('savedAtMs', 'desc'), limit(maxCount));
    const snap = await withTimeout(getDocsFromServer(q), 8000, 'fetch-revisions-timeout');
    return snap.docs.map((d) => {
      const data = d.data() as SaveRevisionEntry & { createdAt?: unknown; updatedByUid?: string };
      return {
        id: data.id || d.id,
        savedAtMs: Number(data.savedAtMs) || 0,
        savedByName: data.savedByName || 'Admin',
        savedByRole: data.savedByRole || 'admin',
        saveType: data.saveType || 'manual_save',
        summary: data.summary || '',
        changes: Array.isArray(data.changes) ? data.changes : [],
        statsPreview: data.statsPreview,
        snapshot: data.snapshot,
      } as SaveRevisionEntry;
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Logged structured FirestoreErrorInfo
      }
    }
    return [];
  }
}

export async function deleteRevisionFromCloud(revisionId: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const isAdmin = await checkIsFirebaseAdmin(user).catch(() => false);
  if (!isAdmin) return false;

  const cleanId = String(revisionId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  if (!cleanId) return false;
  const docPath = `team_revisions/${cleanId}`;

  try {
    await deleteDoc(doc(db, 'team_revisions', cleanId));
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      try {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      } catch {
        // Logged structured FirestoreErrorInfo
      }
    }
    return false;
  }
}

export interface PushRegistrationCloudRecord {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  vapidPublicKey?: string;
  role: string;
  username: string;
  accountId?: string;
  accountType?: string;
  linkedPlayerId?: string;
  deviceId?: string;
  platform?: string;
  updatedAtMs: number;
}

const PUSH_CLOUD_FP_KEY = 'tgh04_push_reg_cloud_fp_v1';

export async function savePushRegistrationToCloud(reg: PushRegistrationCloudRecord): Promise<boolean> {
  if (!reg.endpoint || !reg.endpoint.startsWith('https://') || !reg.p256dh || !reg.auth) {
    return false;
  }
  const fp = computePayloadFingerprint({
    endpoint: reg.endpoint,
    p256dh: reg.p256dh,
    auth: reg.auth,
    vapidPublicKey: reg.vapidPublicKey || '',
    role: reg.role || 'guest',
    username: reg.username || 'Gast',
    linkedPlayerId: reg.linkedPlayerId || '',
    deviceId: reg.deviceId || '',
  });
  try {
    if (typeof window !== 'undefined' && window.localStorage?.getItem(PUSH_CLOUD_FP_KEY) === fp) {
      return true;
    }
  } catch {
    // Ignore storage read failure
  }

  const nowMs = Number(reg.updatedAtMs) || Date.now();
  const baseClean = String(reg.id || 'psub').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
  const docId = `${baseClean}_${nowMs}`.slice(0, 80);

  const payload = stripUndefined({
    id: docId,
    endpoint: String(reg.endpoint).trim().slice(0, 2048),
    p256dh: String(reg.p256dh).trim().slice(0, 256),
    auth: String(reg.auth).trim().slice(0, 128),
    ...(reg.vapidPublicKey ? { vapidPublicKey: String(reg.vapidPublicKey).trim().slice(0, 256) } : {}),
    role: String(reg.role || 'guest').trim().slice(0, 30) || 'guest',
    username: String(reg.username || 'Gast').trim().slice(0, 80) || 'Gast',
    ...(reg.accountId ? { accountId: String(reg.accountId).trim().slice(0, 80) } : {}),
    ...(reg.accountType ? { accountType: String(reg.accountType).trim().slice(0, 30) } : {}),
    ...(reg.linkedPlayerId ? { linkedPlayerId: String(reg.linkedPlayerId).trim().slice(0, 80) } : {}),
    ...(reg.deviceId ? { deviceId: String(reg.deviceId).trim().slice(0, 80) } : {}),
    ...(reg.platform ? { platform: String(reg.platform).trim().slice(0, 40) } : {}),
    updatedAtMs: nowMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await withTimeout(setDoc(doc(db, 'push_registrations', docId), payload), 6000, 'push-reg-save-timeout');
    try {
      if (typeof window !== 'undefined') {
        window.localStorage?.setItem(PUSH_CLOUD_FP_KEY, fp);
      }
    } catch {
      // Ignore storage write failure
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchPushRegistrationsFromCloud(): Promise<PushRegistrationCloudRecord[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return [];
  const isAdmin = await checkIsFirebaseAdmin(user).catch(() => false);
  if (!isAdmin) return [];

  try {
    const q = query(collection(db, 'push_registrations'), orderBy('updatedAtMs', 'desc'), limit(200));
    const snap = await withTimeout(getDocsFromServer(q), 8000, 'push-regs-fetch-timeout');
    const seenEndpoints = new Set<string>();
    const seenDevices = new Set<string>();
    const active: PushRegistrationCloudRecord[] = [];
    const obsoleteDocIds: string[] = [];

    for (const d of snap.docs) {
      const data = d.data() as PushRegistrationCloudRecord;
      if (!data?.endpoint || !data.p256dh || !data.auth) {
        obsoleteDocIds.push(d.id);
        continue;
      }
      const dupEndpoint = seenEndpoints.has(data.endpoint);
      const dupDevice = Boolean(data.deviceId && seenDevices.has(data.deviceId));
      if (dupEndpoint || dupDevice) {
        obsoleteDocIds.push(d.id);
        continue;
      }
      seenEndpoints.add(data.endpoint);
      if (data.deviceId) seenDevices.add(data.deviceId);
      active.push({ ...data, id: data.id || d.id });
    }

    if (obsoleteDocIds.length > 0) {
      for (const oldId of obsoleteDocIds.slice(0, 30)) {
        void deleteDoc(doc(db, 'push_registrations', oldId)).catch(() => {});
      }
    }
    return active;
  } catch {
    return [];
  }
}

export interface LoginSignalDoc {
  id: 'pending_ping' | 'sync_ping';
  nonce: string;
  pingAtMs: number;
}

async function pingLoginSignalViaRest(
  signalId: 'pending_ping' | 'sync_ping',
  nonce: string,
  nowMs: number
): Promise<boolean> {
  try {
    const { projectId, firestoreDatabaseId, apiKey } = FIREBASE_APP_CONFIG;
    if (!projectId || !firestoreDatabaseId || !apiKey) return false;
    const docPath = `projects/${projectId}/databases/${firestoreDatabaseId}/documents/login_signals/${signalId}`;
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents:commit?key=${encodeURIComponent(
      apiKey
    )}`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 3000) : null;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        ...(controller ? { signal: controller.signal } : {}),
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
              updateMask: { fieldPaths: ['nonce', 'pingAtMs'] },
              updateTransforms: [
                { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
              ],
              currentDocument: { exists: true },
            },
          ],
        }),
      });
      if (res.ok) return true;
      const createRes = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        ...(controller ? { signal: controller.signal } : {}),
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
                { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
              ],
              currentDocument: { exists: false },
            },
          ],
        }),
      });
      return createRes.ok;
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

export async function pingLoginSignalInCloud(
  signalId: 'pending_ping' | 'sync_ping' = 'pending_ping'
): Promise<void> {
  const nowMs = Date.now();
  const nonce = `${nowMs}-${Math.random().toString(36).slice(2, 8)}`;
  const restOk = await pingLoginSignalViaRest(signalId, nonce, nowMs);
  if (restOk) return;
  try {
    const pingRef = doc(db, 'login_signals', signalId);
    await withTimeout(
      setDoc(
        pingRef,
        {
          id: signalId,
          nonce,
          pingAtMs: nowMs,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ),
      3500,
      'login-signal-timeout'
    );
  } catch {
    // Best-effort zero-PII awareness signal
  }
}

export async function fetchLoginSignalFromCloud(
  signalId: 'pending_ping' | 'sync_ping' = 'pending_ping'
): Promise<LoginSignalDoc | null> {
  try {
    const { projectId, firestoreDatabaseId, apiKey } = FIREBASE_APP_CONFIG;
    if (projectId && firestoreDatabaseId && apiKey) {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/login_signals/${signalId}?key=${encodeURIComponent(
        apiKey
      )}`;
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 3000) : null;
      try {
        const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
        if (res.ok) {
          const docJson = (await res.json()) as {
            fields?: { nonce?: { stringValue?: string }; pingAtMs?: { integerValue?: string; doubleValue?: number } };
          };
          const pingAtMs = Number(
            docJson.fields?.pingAtMs?.integerValue ?? docJson.fields?.pingAtMs?.doubleValue ?? 0
          );
          if (pingAtMs > 0) {
            return {
              id: signalId,
              nonce: String(docJson.fields?.nonce?.stringValue || ''),
              pingAtMs,
            };
          }
        }
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  } catch {
    // Fallback to SDK below
  }

  try {
    const snap = await withTimeout(
      getDocFromServer(doc(db, 'login_signals', signalId)),
      3500,
      'login-signal-fetch-timeout'
    );
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<LoginSignalDoc>;
    if (!data || typeof data.pingAtMs !== 'number') return null;
    return {
      id: signalId,
      nonce: String(data.nonce || ''),
      pingAtMs: data.pingAtMs,
    };
  } catch {
    return null;
  }
}

export function subscribeToLoginSignal(
  onSignal: (signal: LoginSignalDoc) => void,
  signalId: 'pending_ping' | 'sync_ping' = 'pending_ping'
): Unsubscribe {
  return onSnapshot(
    doc(db, 'login_signals', signalId),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Partial<LoginSignalDoc>;
      if (data && typeof data.pingAtMs === 'number') {
        onSignal({
          id: signalId,
          nonce: String(data.nonce || ''),
          pingAtMs: data.pingAtMs,
        });
      }
    },
    () => {
      // Non-critical signal listener
    }
  );
}

export async function submitTeamSyncInboxToCloud(entry: {
  id?: string;
  sectionKey: TeamSyncSectionKey;
  actorName: string;
  actorRole: string;
  payload: unknown;
  clientTsMs?: number;
  originSessionId?: string;
}): Promise<boolean> {
  const allowedRoles = new Set<TeamSyncInboxDoc['actorRole']>([
    'admin',
    'admin2',
    'trainer',
    'kasse',
    'kassenwart',
    'mitglied',
  ]);
  const safeRole = allowedRoles.has(entry.actorRole as TeamSyncInboxDoc['actorRole'])
    ? (entry.actorRole as TeamSyncInboxDoc['actorRole'])
    : null;
  if (!safeRole) return false;

  const nowMs = Number(entry.clientTsMs || Date.now());
  const rawId =
    entry.id ||
    `sync_${entry.sectionKey}_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanId = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);

  let sanitizedPayload: unknown = entry.payload;
  if (entry.sectionKey === 'players_public' && Array.isArray(entry.payload)) {
    sanitizedPayload = (entry.payload as Player[]).map((p) => {
      const { phone: _ph, parentContact: _pc, photoUrl, ...rest } = p;
      const keepPhoto =
        typeof photoUrl === 'string' && !photoUrl.startsWith('data:') && photoUrl.length <= 400
          ? photoUrl
          : undefined;
      return {
        ...rest,
        ...(keepPhoto ? { photoUrl: keepPhoto } : {}),
      };
    });
  } else if (entry.sectionKey === 'officials_public' && Array.isArray(entry.payload)) {
    sanitizedPayload = (entry.payload as TeamOfficial[]).map((o) => {
      const { phone: _p, whatsAppNumber: _w, email: _e, photoUrl, ...rest } = o;
      const keepPhoto =
        typeof photoUrl === 'string' && !photoUrl.startsWith('data:') && photoUrl.length <= 400
          ? photoUrl
          : undefined;
      return {
        ...rest,
        ...(keepPhoto ? { photoUrl: keepPhoto } : {}),
      };
    });
  } else if (
    entry.sectionKey === 'club_profile' &&
    entry.payload &&
    typeof entry.payload === 'object'
  ) {
    const prof = entry.payload as ClubProfile;
    const {
      phone: _cPhone,
      email: _cEmail,
      logoUrl,
      heroBannerStyle,
      sectionBannerStyles,
      ...rest
    } = prof;
    const stripLargeBannerImages = (cfg?: ClubProfile['heroBannerStyle']) => {
      if (!cfg) return undefined;
      const { backgroundImage, ...bRest } = cfg;
      const keepImg =
        typeof backgroundImage === 'string' &&
        !backgroundImage.startsWith('data:') &&
        backgroundImage.length <= 400
          ? backgroundImage
          : undefined;
      return { ...bRest, ...(keepImg ? { backgroundImage: keepImg } : {}) };
    };
    const nextSectionBanners = sectionBannerStyles
      ? Object.fromEntries(
          Object.entries(sectionBannerStyles).map(([k, v]) => [k, stripLargeBannerImages(v)])
        )
      : undefined;
    const keepLogo =
      typeof logoUrl === 'string' && !logoUrl.startsWith('data:') && logoUrl.length <= 400
        ? logoUrl
        : undefined;
    sanitizedPayload = {
      ...rest,
      ...(keepLogo ? { logoUrl: keepLogo } : {}),
      ...(heroBannerStyle ? { heroBannerStyle: stripLargeBannerImages(heroBannerStyle) } : {}),
      ...(nextSectionBanners ? { sectionBannerStyles: nextSectionBanners } : {}),
    };
  }

  const cleanPayloadObj = stripUndefined(sanitizedPayload);
  let payloadJson = JSON.stringify(cleanPayloadObj);
  if (!payloadJson || payloadJson.length < 2 || payloadJson.length > 440000) {
    return false;
  }

  const docData = stripUndefined({
    id: cleanId.length >= 3 ? cleanId : `sync_${nowMs}`,
    sectionKey: entry.sectionKey,
    actorName: String(entry.actorName || 'Mitglied').trim().slice(0, 80) || 'Mitglied',
    actorRole: safeRole,
    payloadJson,
    clientTsMs: nowMs,
    ...(entry.originSessionId
      ? { originSessionId: String(entry.originSessionId).slice(0, 80) }
      : {}),
    status: 'pending' as const,
    createdAtMs: nowMs,
    createdAt: serverTimestamp(),
  });

  try {
    await withTimeout(
      setDoc(doc(db, 'team_sync_inbox', docData.id), docData),
      8000,
      'team-sync-inbox-submit-timeout'
    );
    void pingLoginSignalInCloud('sync_ping');
    return true;
  } catch (err) {
    console.warn('Firestore team_sync_inbox submit warning:', err);
    return false;
  }
}

export async function fetchPendingTeamSyncInboxFromServer(): Promise<TeamSyncInboxDoc[]> {
  try {
    const q = query(
      collection(db, 'team_sync_inbox'),
      where('status', '==', 'pending'),
      limit(50)
    );
    const snap = await withTimeout(getDocsFromServer(q), 7000, 'team-sync-inbox-fetch-timeout');
    return snap.docs.map((d) => d.data() as TeamSyncInboxDoc);
  } catch {
    return [];
  }
}

export function subscribeToPendingTeamSyncInbox(
  onItems: (items: TeamSyncInboxDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'team_sync_inbox'),
    where('status', '==', 'pending'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as TeamSyncInboxDoc);
      onItems(list);
    },
    (err) => {
      console.warn('Pending team_sync_inbox listener warning:', err);
      if (onError) onError(err);
    }
  );
}

export async function deleteTeamSyncInboxFromCloud(syncId: string): Promise<void> {
  try {
    const cleanId = syncId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    await deleteDoc(doc(db, 'team_sync_inbox', cleanId));
  } catch {
    // Ignore cleanup errors
  }
}

