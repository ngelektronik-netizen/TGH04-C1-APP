export type EventType = 'spiel' | 'training' | 'turnier' | 'sonstiges';

export type RSVPStatus = 'zugesagt' | 'abgesagt' | 'unsicher' | 'offen';

export type UserRole = 'admin' | 'kasse' | 'trainer' | 'guest' | 'admin2' | 'kassenwart' | 'mitglied';

export type MemberAccountType = 'spieler' | 'eltern' | 'trainer' | 'kasse';
export type MemberAccountStatus = 'pending' | 'approved' | 'blocked';

export interface MemberAccount {
  id: string;
  username: string;
  displayName: string;
  accountType: MemberAccountType;
  linkedPlayerId?: string;
  linkedPlayerName?: string;
  passwordHash: string;
  status: MemberAccountStatus;
  createdAtMs: number;
  approvedAtMs?: number;
  approvedBy?: string;
  passwordUpdatedAtMs?: number;
  lastLoginMs?: number;
  loginCount?: number;
  notes?: string;
}

export interface MemberCredentialSecret {
  accountId: string;
  username: string;
  plainPassword: string;
  updatedAtMs: number;
  changedByMember?: boolean;
}

export interface MemberRequestDoc {
  id: string;
  requestType: 'register' | 'password_change';
  targetAccountId?: string;
  username: string;
  displayName: string;
  accountType: MemberAccountType;
  linkedPlayerId?: string;
  linkedPlayerName?: string;
  passwordHash: string;
  plainPassword: string;
  status: 'pending' | 'processed' | 'rejected';
  createdAtMs: number;
}

export interface ChatInboxDoc {
  id: string;
  authorName: string;
  authorRole: 'Admin' | 'Kassenwart' | 'Mitglied';
  content: string;
  category?: 'Allgemein' | 'Fahrgemeinschaft' | 'Training' | 'Spieltag';
  timestamp: string;
  status: 'pending' | 'processed';
  createdAtMs: number;
}

export type KasseAlertActionType =
  | 'payment_toggle'
  | 'tx_add'
  | 'tx_edit'
  | 'tx_delete'
  | 'row_delete'
  | 'sync_update';

export interface KasseAlertDoc {
  id: string;
  actionType: KasseAlertActionType;
  title: string;
  details: string;
  actorName: string;
  actorRole: 'kasse' | 'kassenwart' | 'admin' | 'admin2' | 'system';
  originSessionId?: string;
  status: 'pending' | 'processed';
  createdAtMs: number;
}

export interface RsvpAlertDoc {
  id: string;
  eventId: string;
  eventTitle: string;
  eventType: EventType;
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

export interface UserSession {
  username: string;
  role: UserRole;
  displayName: string;
  isLoggedIn: boolean;
  accountId?: string;
  accountType?: MemberAccountType;
  linkedPlayerId?: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  area:
    | 'Login'
    | 'Kasse'
    | 'Kalender'
    | 'Kader'
    | 'Wäsche'
    | 'Nominierung'
    | 'Info-Tafel'
    | 'Verantwortliche'
    | 'Taktik'
    | 'Galerie'
    | 'System';
  action: string;
}

export interface AttendanceRecord {
  playerId: string;
  playerName: string;
  status: RSVPStatus;
  reason?: string;
  note?: string; // Notiz z.B. "Komme 10 Min. später", "Fährt mit Eltern"
}

export interface CarpoolRide {
  id: string;
  driverName: string;
  carModel?: string; // z.B. 'VW Touran (Schwarz)'
  licensePlate?: string; // z.B. 'GL-TH 1904'
  totalSeats: number; // Gesamtplätze (Standard 5 = 1 Fahrer + 4 Mitfahrer)
  passengers: string[]; // Belegte Mitfahrerplätze (Namen)
  departureLocation: string; // Treffpunkt / Abfahrtsort
  departureTime: string; // Abfahrtszeit
  targetEventTitle?: string; // z.B. 'Auswärtsspiel vs. SSV Lützenkirchen'
  targetEventDate?: string;
  targetEventId?: string;
  driverPhone?: string; // z.B. '0170 1234567'
  notes?: string;
}

export interface CarpoolRequest {
  id: string;
  playerName: string;
  contactPerson: string;
  phone: string;
  pickupLocation: string; // Abholort / Treffpunkt
  targetEventTitle: string; // Zielort / Spiel / Training
  targetEventId?: string;
  desiredTime?: string;
  notes?: string;
  date: string;
  status: 'offen' | 'vermittelt';
  assignedDriver?: string;
}

export interface EventPerformanceRating {
  score: number; // 1 bis 10 Punkte
  goals?: number; // Tore im Spiel
  yellowCards?: number; // Gelbe Karten im Spiel
  redCards?: number; // Rote Karten im Spiel
  note?: string;
  updatedAt?: string;
}

export interface SpielerDesTagesSelection {
  abwehrPlayerId?: string;
  mittelfeldPlayerId?: string;
  offensivPlayerId?: string;
}

export interface TeamEvent {
  id: string;
  title: string;
  type: EventType;
  date: string; // ISO date 'YYYY-MM-DD'
  time: string; // '18:30'
  endTime?: string; // '20:00'
  meetingTime?: string; // Treffpunkt z.B. '17:30'
  location: string;
  address: string;
  isHome?: boolean;
  opponent?: string;
  competition?: string; // z.B. 'Kreispokal Solingen', 'C-Junioren Kreisliga Niederrhein'
  jerseyColor?: string; // z.B. 'Rot-Weiß' oder 'Schwarz'
  notes?: string;
  scoreHome?: number;
  scoreAway?: number;
  scoreManuallyEdited?: boolean;
  isCompleted?: boolean;
  isArchived?: boolean;
  isCancelled?: boolean;
  attendees: AttendanceRecord[];
  carpools?: CarpoolRide[];
  performanceRatings?: Record<string, EventPerformanceRating>; // playerId -> Leistungsnote (1-10)
  spielerDesTages?: SpielerDesTagesSelection;
}

export type PlayerPosition = 'Torwart' | 'Abwehr' | 'Mittelfeld' | 'Sturm';

export interface Player {
  id: string;
  number: number;
  firstName: string;
  lastName: string;
  nickname?: string;
  position: PlayerPosition;
  secondaryPosition?: string;
  birthYear: number;
  strongFoot: 'Rechts' | 'Links' | 'Beidfüßig' | 'Rechtsfuß' | 'Linksfuß';
  isCaptain?: boolean;
  isViceCaptain?: boolean;
  phone?: string; // Telefon / Handynummer
  goals: number;
  yellowCards?: number;
  redCards?: number;
  assists: number;
  matchesPlayed: number;
  matchesTotalCount?: number;
  matchesMissedCount?: number;
  trainingAttendancePercent: number;
  trainingAttendedCount?: number;
  trainingTotalCount?: number;
  trainingMissedCount?: number;
  statsMode?: 'auto' | 'manual';
  statsBaselineEventIds?: string[];
  starRating: number; // 1 bis 10 Leistungsbewertung
  starRatingMode?: 'auto' | 'manual';
  trainingPerformanceScore: number; // 0 bis 100
  matchPerformanceScore: number; // 0 bis 100
  lastMatchGrade?: number;
  lastTrainingGrade?: number;
  status: 'Fit' | 'Angeschlagen' | 'Verletzt' | 'Abwesend';
  statusNote?: string;
  parentContact?: string;
  photoUrl?: string; // Base64 oder Bild-URL
  isOffline?: boolean; // Spieler offline / pausiert (kann reaktiviert werden)
}

export interface TeamOfficial {
  id: string;
  role: string;
  name: string;
  license?: string;
  phone: string;
  email: string;
  whatsAppNumber: string;
  paypal?: string;
  iban?: string;
  ibanUpdatedAtMs?: number;
  ibanClearedAtMs?: number;
  paypalUpdatedAtMs?: number;
  paypalClearedAtMs?: number;
  photoUrl?: string;
  responsibilities: string[];
  bio: string;
  isPrimaryContact?: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  date: string;
  author: string;
  badge: 'Wichtig' | 'Info' | 'Training' | 'Trikotwäsche' | 'Fahrgemeinschaft' | 'Spieltag';
  content: string;
  isPushNotification?: boolean;
  targetType?: 'all' | 'group' | 'person';
  targetGroup?: 'alle' | 'spieler' | 'trainer' | 'eltern' | 'kasse';
  targetPersonName?: string;
  targetPersonId?: string;
  targetLabel?: string;
  targetTab?:
    | 'uebersicht'
    | 'kalender'
    | 'kader'
    | 'nominierung'
    | 'kasse'
    | 'trikotwaesche'
    | 'verkauf'
    | 'verantwortliche'
    | 'taktik'
    | 'fahrgemeinschaft'
    | 'galerie';
  targetInfoSection?: 'aushange' | 'umfrage';
  targetPollId?: string;
  targetEventId?: string;
  actionLabel?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface TrikotwaescheItem {
  id: string;
  matchDate: string; // 'YYYY-MM-DD'
  opponent: string;
  responsiblePlayerId: string;
  responsibleFamily: string;
  status: 'Erledigt' | 'Geplant' | 'Offen';
  isFamilyConfirmed?: boolean;
  notes?: string;
}

export interface LeibchenwaescheItem {
  id: string;
  thursdayDate: string; // 'YYYY-MM-DD'
  responsiblePlayerId: string;
  responsibleFamily: string;
  status: 'Erledigt' | 'Geplant' | 'Offen';
  isFamilyConfirmed?: boolean;
  notes?: string;
}

export interface MatchNomination {
  eventId: string;
  matchTitle: string;
  matchDate: string;
  opponent: string;
  startingElevenIds: string[]; // 11 player IDs
  substituteIds: string[]; // substitute player IDs
  status: 'Entwurf' | 'Veröffentlicht';
  notes?: string;
  publishedAt?: string;
}

export interface ChatMessage {
  id: string;
  authorName: string;
  authorRole: 'Admin' | 'Kassenwart' | 'Mitglied';
  content: string;
  timestamp: string; // z.B. '18:42 Uhr'
  category?: 'Allgemein' | 'Fahrgemeinschaft' | 'Training' | 'Spieltag';
}

// Mannschaftskasse Types
export type KassenMonthKey =
  | '2026-09'
  | '2026-10'
  | '2026-11'
  | '2026-12'
  | '2027-01'
  | '2027-02'
  | '2027-03'
  | '2027-04'
  | '2027-05'
  | '2027-06'
  | '2027-07'
  | '2027-08'
  | '2027-09';

export interface PlayerContributionRecord {
  playerId: string;
  playerName: string;
  playerNumber: number;
  monthlyStatus: Record<string, boolean>; // key '2026-09': true/false
}

export interface KassenTransaction {
  id: string;
  date: string;
  title: string;
  type: 'einnahme' | 'ausgabe';
  amount: number;
  category: 'Monatsbeitrag' | 'Obst & Verpflegung' | 'Turniergebühr' | 'Ausrüstung' | 'Korrektur' | 'Sonstiges';
  recordedBy: string;
}

export interface LeagueStanding {
  rank: number;
  name: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goals: string;
  diff: string;
  points: number;
  isUs?: boolean;
}

export interface PollOption {
  id: string;
  text: string;
  votes: number;
  voterNames: string[];
}

export interface TeamPoll {
  id: string;
  question: string;
  category?: 'Event' | 'Training' | 'Ausrüstung' | 'Allgemein';
  createdAt: string;
  createdBy: string;
  options: PollOption[];
  totalVotes: number;
  isActive: boolean;
}

export interface RolePasswords {
  admin: string;
  kasse: string;
  trainer: string;
}

export interface RolePasswordHashes {
  admin: string;
  kasse: string;
  trainer: string;
}

export interface TaktikPositionSlot {
  id: string;
  role: string;
  label: string;
  x: number;
  y: number;
  assignedPlayerId?: string;
  isCustomTerm?: boolean;
}

export type UiButtonColorId =
  | 'default'
  | 'red'
  | 'light-green'
  | 'emerald'
  | 'slate'
  | 'dark'
  | 'blue'
  | 'amber'
  | 'violet';

export type UiHeroButtonId = 'club' | 'edit' | 'save';

export type UiQuickCardId =
  | 'kader'
  | 'kalender'
  | 'kasse'
  | 'trikotwaesche'
  | 'galerie'
  | 'verantwortliche'
  | 'fahrgemeinschaft'
  | 'verkauf';

export interface UiElementStyle {
  bgColor?: string;
  textColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: 'default' | 'sharp' | 'soft' | 'rounded' | 'pill';
  shadow?: 'default' | 'none' | 'soft' | 'strong';
  fontSize?: number;
  fontWeight?: 'default' | 'normal' | 'bold' | 'black';
  paddingPx?: number;
  boxWidthPx?: number;
  boxHeightPx?: number;
  offsetX?: number;
  offsetY?: number;
  order?: number;
  scale?: number;
}

export interface UiPageThemeConfig {
  pageBgColor?: string;
  surfaceBgColor?: string;
  accentColor?: string;
  textColor?: string;
  fontScalePercent?: number;
  cardPaddingPx?: number;
  cardBorderWidth?: number;
  cardBorderRadius?: 'default' | 'sharp' | 'soft' | 'rounded';
}

export type TopNavTabKey =
  | 'uebersicht'
  | 'kader'
  | 'kalender'
  | 'verantwortliche'
  | 'taktik'
  | 'kasse'
  | 'trikotwaesche'
  | 'fahrgemeinschaft'
  | 'galerie'
  | 'verkauf';

export type SubPageTabColorId =
  | 'default'
  | 'red'
  | 'blue'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'sky'
  | 'indigo'
  | 'rose'
  | 'teal'
  | 'slate';

export type StatistikenSubTab =
  | 'training_spiel'
  | 'kader_statistik'
  | 'performance_grafik';

export type KaderSubTabKey = 'kader' | 'trainerteam' | 'nominierung' | 'taktik';
export type KalenderSubTabKey = 'spiele' | 'training' | 'archiv' | 'nominierung' | 'fahrgemeinschaft';
export type KasseSubTabKey = 'beitraege' | 'kassenbuch' | 'kassenbericht';
export type WaescheSubTabKey = 'trikot' | 'leibchen';

export interface UiCustomListOrders {
  trikotUpcomingOrder?: string[];
  trikotOtherOrder?: string[];
  leibchenUpcomingOrder?: string[];
  leibchenOtherOrder?: string[];
  kalenderSpieleOrder?: string[];
  kalenderTrainingOrder?: string[];
  kalenderArchivOrder?: string[];
  carpoolMatchOrder?: string[];
  carpoolPinnedMatchIds?: string[];
  carpoolHiddenMatchIds?: string[];
  carpoolTrainingOrder?: string[];
  carpoolPinnedTrainingIds?: string[];
  carpoolHiddenTrainingIds?: string[];
  statistikenTabOrder?: StatistikenSubTab[];
  kaderTabOrder?: KaderSubTabKey[];
  kalenderTabOrder?: KalenderSubTabKey[];
  kasseTabOrder?: KasseSubTabKey[];
  waescheTabOrder?: WaescheSubTabKey[];
  topNavOrder?: TopNavTabKey[];
  tabColors?: Record<string, SubPageTabColorId>;
}

export interface UiCustomDesignConfig {
  heroButtonOrder?: UiHeroButtonId[];
  heroButtonColors?: Partial<Record<UiHeroButtonId, UiButtonColorId>>;
  heroButtonsAlign?: 'start' | 'center' | 'end';
  heroButtonsGap?: 'compact' | 'normal' | 'wide';
  heroButtonsShift?: number;
  quickCardOrder?: UiQuickCardId[];
  quickCardColors?: Partial<Record<UiQuickCardId, UiButtonColorId>>;
  elementStyles?: Record<string, UiElementStyle>;
  pageThemes?: Record<string, UiPageThemeConfig>;
  listOrders?: UiCustomListOrders;
}

export interface TaktikAnimationFrame {
  id: string;
  label: string;
  durationMs: number;
  positions: Array<{
    slotId: string;
    x: number;
    y: number;
  }>;
  ball?: {
    x: number;
    y: number;
  };
}

export interface TaktikBoardConfig {
  formationKey: string;
  positions: TaktikPositionSlot[];
  substitutePlayerIds?: string[];
  ball?: {
    x: number;
    y: number;
  };
  animationFrames?: TaktikAnimationFrame[];
  standardFormationKey?: string;
  standardPositions?: TaktikPositionSlot[];
  updatedAt?: string;
  updatedBy?: string;
}

export type GalleryCategory = 'Spieltag' | 'Training' | 'Turnier' | 'Team & Kabine';

export interface GalleryImage {
  id: string;
  title: string;
  category: GalleryCategory;
  date: string; // 'YYYY-MM-DD'
  description?: string;
  imageUrl: string;
  uploadedBy: string;
  uploadedAtMs: number;
}

export interface TrainingSlot {
  id: string;
  day: string;
  frequency: string;
  time: string;
  location: string;
}

export interface SponsorItem {
  id: string;
  name?: string;
  logoUrl?: string;
  linkUrl?: string;
  contactInfo?: string;
}

export type HeroBorderGlowMode = 'none' | 'christmas' | 'winter' | 'gold' | 'red' | 'custom';

export type SectionBannerId =
  | 'hero'
  | 'statusBar'
  | 'footer'
  | 'kader'
  | 'kalender'
  | 'kasse'
  | 'waesche'
  | 'fahrgemeinschaften'
  | 'galerie'
  | 'verkauf'
  | 'trainer'
  | 'taktik';

export interface HeroBannerStyleConfig {
  backgroundImage?: string;
  backgroundOpacity?: number;
  borderGlowMode?: HeroBorderGlowMode;
  borderGlowColor?: string;
  borderGlowOpacity?: number;
  backgroundPosX?: number;
  backgroundPosY?: number;
  backgroundZoom?: number;
  backgroundColor?: string;
  backgroundColorOpacity?: number;
}

export interface ClubProfile {
  clubName: string;
  shortName: string;
  tag: string;
  teamCategory: string;
  season: string;
  association: string;
  district: string;
  league: string;
  colors: string;
  founded: number;
  homeGround: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  fussballDeUrl: string;
  monthlyFee: string;
  monthlyContributionAmount?: number;
  logoUrl?: string;
  absageCutoffHours?: number;
  leibchenRhythmWeeks?: number;
  leibchenStartDate?: string;
  verkaufPresets?: string[];
  trainingSlots: TrainingSlot[];
  sponsors?: SponsorItem[];
  uiCustomDesign?: UiCustomDesignConfig;
  heroBannerStyle?: HeroBannerStyleConfig;
  sectionBannerStyles?: Partial<Record<SectionBannerId, HeroBannerStyleConfig>>;
}

export interface VerkaufMaterialItem {
  id: string;
  material: string;
  quantity: string;
  unit: string;
  isChecked: boolean;
  broughtBy: string;
  createdBy?: string;
  createdAt?: string;
}

export interface VerkaufListMeta {
  matchEventId?: string;
  opponent: string;
  date: string; // 'YYYY-MM-DD'
}

export interface VisitorNavEntry {
  page: string;
  atMs: number;
}

export interface VisitorActionEntry {
  id: string;
  area: string;
  summary: string;
  atMs: number;
  actorName?: string;
}

export interface VisitorLogEntry {
  id: string; // `${deviceId}__${date}`
  deviceId: string;
  displayName: string;
  role: string;
  accountId?: string;
  accountType?: 'admin' | 'trainer' | 'kasse' | 'spieler' | 'eltern' | 'guest';
  linkedPlayerId?: string;
  deviceSummary: string; // e.g. 'Windows PC · Chrome'
  platform: string;
  browser: string;
  screenRes?: string;
  locationLabel?: string;
  timezone?: string;
  language?: string;
  date: string; // 'YYYY-MM-DD'
  firstVisitMs: number;
  lastVisitMs: number;
  visitCount: number;
  visitTimes?: number[];
  visitedPages?: VisitorNavEntry[];
  recordedActions?: VisitorActionEntry[];
}

export interface PresencePingDoc {
  id: string;
  sessionId: string;
  name: string;
  role: string;
  lastSeenMs: number;
  status: 'pending' | 'processed';
}

export interface VisitorPingDoc {
  id: string;
  deviceId: string;
  displayName: string;
  role: string;
  accountId?: string;
  accountType?: VisitorLogEntry['accountType'];
  linkedPlayerId?: string;
  deviceSummary: string;
  platform: string;
  browser: string;
  screenRes?: string;
  locationLabel?: string;
  timezone?: string;
  language?: string;
  date: string;
  lastVisitMs: number;
  visitedPage?: string;
  isNewSessionVisit?: boolean;
  status: 'pending' | 'processed';
}

export type TeamSyncSectionKey =
  | 'kasse'
  | 'events'
  | 'players_public'
  | 'nominations'
  | 'trikotwaesche'
  | 'leibchen'
  | 'announcements'
  | 'officials_public'
  | 'polls'
  | 'carpools'
  | 'verkauf'
  | 'taktik'
  | 'club_profile';

export interface TeamSyncInboxDoc {
  id: string;
  sectionKey: TeamSyncSectionKey;
  actorName: string;
  actorRole: 'admin' | 'admin2' | 'trainer' | 'kasse' | 'kassenwart' | 'mitglied';
  payloadJson: string;
  clientTsMs: number;
  originSessionId?: string;
  status: 'pending' | 'processed';
  createdAtMs: number;
}

export type SaveRevisionType = 'manual_save' | 'cloud_publish' | 'pre_restore' | 'auto_checkpoint';

export interface SaveRevisionSnapshot {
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
  verkaufItems: VerkaufMaterialItem[];
  verkaufMessages: ChatMessage[];
  verkaufMeta?: VerkaufListMeta;
  carpoolRides: CarpoolRide[];
  carpoolRequests: CarpoolRequest[];
  polls: TeamPoll[];
  standings: LeagueStanding[];
  standingsSyncedAt?: string;
  taktikConfig?: TaktikBoardConfig;
  galleryItems: GalleryImage[];
  clubProfile?: ClubProfile;
  memberAccounts?: MemberAccount[];
}

export interface SaveRevisionEntry {
  id: string;
  savedAtMs: number;
  savedByName: string;
  savedByRole: UserRole;
  saveType: SaveRevisionType;
  summary: string;
  changes: string[];
  statsPreview?: {
    playersCount: number;
    eventsCount: number;
    transactionsCount: number;
    sponsorsCount: number;
  };
  snapshot: SaveRevisionSnapshot;
}
