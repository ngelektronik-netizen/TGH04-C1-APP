import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ClubProfile,
  SponsorItem,
  TeamEvent,
  Player,
  Announcement,
  RSVPStatus,
  TeamPoll,
  LeagueStanding,
  VisitorLogEntry,
  MemberAccount,
  MemberAccountType,
  VisitorNavEntry,
  VisitorActionEntry,
  TeamOfficial,
  UiButtonColorId,
  UiHeroButtonId,
  UiQuickCardId,
  UiCustomDesignConfig,
} from '../types/football';
import { PresenceMember } from '../services/teamSyncService';
import { getLocalIsoDate, getRollingIsoDates } from '../utils/visitorDevice';
import { NavTab } from './Header';
import { TGHilgenLogo } from './TGHilgenLogo';
import { INITIAL_CLUB_PROFILE, OFFICIAL_LEAGUE_STANDINGS, INITIAL_POLLS } from '../data/initialData';
import { formatCurrency } from '../utils/formatCurrency';
import { formatFeeLabel, resolveMonthlyContributionAmount } from '../utils/kasseFee';
import { getAbsageReasonsForEvent, getTrainingCutoffInfo } from '../utils/rsvpRules';
import {
  compressSponsorLogoDataUrl,
  isAuthenticPlayerPhoto,
  readFileAsDataUrl,
} from '../utils/photoStorage';
import {
  Calendar,
  Users,
  Shield,
  Clock,
  MapPin,
  Trophy,
  Megaphone,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ExternalLink,
  Activity,
  Shirt,
  Wallet,
  Bell,
  Plus,
  Send,
  X,
  Edit2,
  Save,
  Car,
  Vote,
  Check,
  RefreshCw,
  Trash2,
  Camera,
  Eye,
  Monitor,
  Smartphone,
  Lock,
  Navigation,
  ClipboardList,
  Search,
  Star,
  Link as LinkIcon,
  Phone,
  Handshake,
  ArrowUpDown,
  BellRing,
  Loader2,
  GripVertical,
  BarChart3,
  ShoppingBag,
} from 'lucide-react';
import {
  computePlayerCombinedPerformanceRating,
  formatStarRatingValue,
  formatAnnouncementDateTime,
} from '../utils/playerStats';
import { PushDeviceSummary, PushSupportState, isMobileDevice } from '../utils/webPushClient';
import { IosInstallGuideModal, PWAInstallButton } from './PWAInstallButton';
import { SectionBannerContainer, SectionBannerEditButton } from './SectionBannerCustomizer';

interface DashboardOverviewProps {
  events: TeamEvent[];
  players: Player[];
  announcements: Announcement[];
  polls?: TeamPoll[];
  onVotePoll?: (pollId: string, optionId: string, voterName: string) => void;
  onAddPoll?: (poll: Omit<TeamPoll, 'id'>) => void;
  onNavigateTab: (tab: NavTab) => void;
  onSelectKalenderEvent?: (eventId: string) => void;
  onUpdateRSVP: (
    eventId: string,
    playerId: string,
    playerName: string,
    status: RSVPStatus,
    reason?: string,
    note?: string
  ) => void;
  currentPlayerName: string;
  onOpenClubModal: () => void;
  onOpenLogin: () => void;
  userRole: string;
  kassenBalance?: number;
  onAddAnnouncement?: (announcement: Omit<Announcement, 'id'>) => void;
  onUpdatePlayersStats?: (updatedPlayers: Player[]) => void;
  onResetAllStats?: () => void;
  onUpdateEventNotes?: (eventId: string, notes: string) => void;
  onUpdateEvent?: (eventId: string, updates: Partial<TeamEvent>) => void;
  onManualSave?: () => void;
  isManualSavedSuccess?: boolean;
  standings?: LeagueStanding[];
  standingsSyncedAt?: string | null;
  onSyncFussballDe?: () => void;
  isSyncingFussballDe?: boolean;
  onOpenNotifyModal?: () => void;
  onEditAnnouncement?: (announcement: Announcement) => void;
  onDeleteAnnouncement?: (id: string) => void;
  onReorderAnnouncements?: (nextAnnouncements: Announcement[]) => void;
  onDeletePoll?: (pollId: string) => void;
  clubProfile?: ClubProfile;
  onUpdateSponsors?: (sponsors: SponsorItem[]) => void;
  onOpenEditClubModal?: () => void;
  previewUiDesign?: UiCustomDesignConfig | null;
  galleryCount?: number;
  visitorLogs?: VisitorLogEntry[];
  activeOnlineViewers?: PresenceMember[];
  currentSessionId?: string;
  onRefreshVisitors?: () => void;
  memberAccounts?: MemberAccount[];
  officials?: TeamOfficial[];
  allowedPlayerIds?: string[] | null;
  accountType?: MemberAccountType;
  absageCutoffHours?: number;
  requestedInfoSection?: {
    section: 'aushange' | 'umfrage' | 'besucher' | 'mitglieder';
    pollId?: string;
    nonce: number;
  } | null;
  quickStatusBar?: React.ReactNode;
  webPushStatus?: PushSupportState;
  webPushSubscribersCount?: number;
  webPushDevices?: PushDeviceSummary[];
  onActivateWebPush?: () => Promise<void> | void;
  onSendTestWebPush?: () => Promise<void> | void;
  isActivatingWebPush?: boolean;
  isSendingTestWebPush?: boolean;
}

const DEFAULT_HERO_BUTTON_ORDER: UiHeroButtonId[] = ['club', 'edit', 'save'];
const DEFAULT_QUICK_CARD_ORDER: UiQuickCardId[] = [
  'kalender',
  'kader',
  'verantwortliche',
  'kasse',
  'fahrgemeinschaft',
  'trikotwaesche',
  'galerie',
  'verkauf',
];

const UI_COLOR_SWATCHES: Array<{
  id: UiButtonColorId;
  label: string;
  dotClass: string;
  buttonClass: string;
  cardClass: string;
  isDarkCard?: boolean;
}> = [
  {
    id: 'default',
    label: 'Standard',
    dotClass: 'bg-gradient-to-br from-slate-200 to-red-500 border-slate-400',
    buttonClass: '',
    cardClass: '',
  },
  {
    id: 'red',
    label: 'Rot',
    dotClass: 'bg-red-600 border-red-700',
    buttonClass: 'text-white bg-red-600 hover:bg-red-500 border border-red-600',
    cardClass: 'bg-red-50/75 border-red-300 hover:border-red-500',
  },
  {
    id: 'light-green',
    label: 'Hellgrün',
    dotClass: 'bg-emerald-200 border-emerald-400',
    buttonClass: 'text-emerald-800 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300',
    cardClass: 'bg-emerald-100/65 border-emerald-300 hover:border-emerald-500',
  },
  {
    id: 'emerald',
    label: 'Smaragd',
    dotClass: 'bg-emerald-600 border-emerald-700',
    buttonClass: 'text-white bg-emerald-600 hover:bg-emerald-500 border border-emerald-600',
    cardClass: 'bg-emerald-50/90 border-emerald-400 hover:border-emerald-600',
  },
  {
    id: 'slate',
    label: 'Hellgrau',
    dotClass: 'bg-slate-200 border-slate-400',
    buttonClass: 'text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300',
    cardClass: 'bg-slate-100/90 border-slate-300 hover:border-slate-500',
  },
  {
    id: 'dark',
    label: 'Schwarz',
    dotClass: 'bg-slate-900 border-slate-950',
    buttonClass: 'text-white bg-slate-900 hover:bg-slate-800 border border-slate-900',
    cardClass: 'bg-slate-900 border-slate-700 hover:border-red-500',
    isDarkCard: true,
  },
  {
    id: 'blue',
    label: 'Blau',
    dotClass: 'bg-blue-600 border-blue-700',
    buttonClass: 'text-white bg-blue-600 hover:bg-blue-500 border border-blue-600',
    cardClass: 'bg-blue-50/80 border-blue-300 hover:border-blue-500',
  },
  {
    id: 'amber',
    label: 'Bernstein',
    dotClass: 'bg-amber-500 border-amber-600',
    buttonClass: 'text-white bg-amber-500 hover:bg-amber-400 border border-amber-500',
    cardClass: 'bg-amber-50/85 border-amber-300 hover:border-amber-500',
  },
  {
    id: 'violet',
    label: 'Violett',
    dotClass: 'bg-violet-600 border-violet-700',
    buttonClass: 'text-white bg-violet-600 hover:bg-violet-500 border border-violet-600',
    cardClass: 'bg-violet-50/80 border-violet-300 hover:border-violet-500',
  },
];

const HERO_SHIFT_CLASSES: Record<number, string> = {
  [-3]: 'lg:-translate-x-12',
  [-2]: 'lg:-translate-x-8',
  [-1]: 'lg:-translate-x-4',
  [0]: '',
  [1]: 'lg:translate-x-4',
  [2]: 'lg:translate-x-8',
  [3]: 'lg:translate-x-12',
};

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  events,
  players,
  announcements,
  polls = INITIAL_POLLS,
  onVotePoll,
  onAddPoll,
  onNavigateTab,
  onSelectKalenderEvent,
  onUpdateRSVP,
  currentPlayerName,
  onOpenClubModal,
  onOpenLogin,
  userRole,
  kassenBalance,
  onAddAnnouncement,
  onUpdatePlayersStats,
  onResetAllStats,
  onUpdateEventNotes,
  onUpdateEvent,
  onManualSave,
  isManualSavedSuccess,
  standings,
  standingsSyncedAt,
  onSyncFussballDe,
  isSyncingFussballDe,
  onOpenNotifyModal,
  onEditAnnouncement,
  onDeleteAnnouncement,
  onReorderAnnouncements,
  onDeletePoll,
  clubProfile,
  onUpdateSponsors,
  onOpenEditClubModal,
  previewUiDesign,
  galleryCount = 0,
  visitorLogs = [],
  activeOnlineViewers = [],
  currentSessionId,
  onRefreshVisitors,
  memberAccounts = [],
  officials = [],
  allowedPlayerIds = null,
  accountType,
  absageCutoffHours = 2,
  requestedInfoSection = null,
  quickStatusBar,
  webPushStatus = 'ready',
  webPushSubscribersCount = 0,
  webPushDevices = [],
  onActivateWebPush,
  onSendTestWebPush,
  isActivatingWebPush = false,
  isSendingTestWebPush = false,
}) => {
  const [showIosPushGuide, setShowIosPushGuide] = useState(false);
  const activeClub = clubProfile || INITIAL_CLUB_PROFILE;
  const activeStandings = standings && standings.length > 0 ? standings : OFFICIAL_LEAGUE_STANDINGS;
  const isAdmin = userRole === 'admin' || userRole === 'admin2';
  const isReadOnlyGuest = userRole === 'guest';
  const isGuest = userRole === 'guest' || userRole === 'mitglied';
  const isRestrictedMember = userRole === 'mitglied';
  const canPostInfo = userRole === 'admin' || userRole === 'trainer' || userRole === 'admin2';
  const visibleAnnouncements = useMemo(
    () =>
      isReadOnlyGuest
        ? announcements.filter((ann) => !ann.id.startsWith('ann-nom-'))
        : announcements,
    [isReadOnlyGuest, announcements]
  );

  const effectiveDesign: UiCustomDesignConfig =
    previewUiDesign || activeClub.uiCustomDesign || {};

  const heroButtonOrder: UiHeroButtonId[] = useMemo(() => {
    const base = effectiveDesign.heroButtonOrder;
    if (!Array.isArray(base) || base.length === 0) return DEFAULT_HERO_BUTTON_ORDER;
    const valid = base.filter((id): id is UiHeroButtonId =>
      DEFAULT_HERO_BUTTON_ORDER.includes(id)
    );
    const missing = DEFAULT_HERO_BUTTON_ORDER.filter((id) => !valid.includes(id));
    return [...valid, ...missing];
  }, [effectiveDesign.heroButtonOrder]);

  const quickCardOrder: UiQuickCardId[] = useMemo(() => {
    const base = effectiveDesign.quickCardOrder;
    if (!Array.isArray(base) || base.length === 0 || !base.includes('verkauf')) {
      return DEFAULT_QUICK_CARD_ORDER;
    }
    const valid = base.filter((id): id is UiQuickCardId =>
      DEFAULT_QUICK_CARD_ORDER.includes(id)
    );
    const missing = DEFAULT_QUICK_CARD_ORDER.filter((id) => !valid.includes(id));
    return [...valid, ...missing];
  }, [effectiveDesign.quickCardOrder]);
  const activePlayers = players.filter((p) => !p.isOffline);
  const selectablePlayers = isRestrictedMember
    ? activePlayers.filter((p) => Array.isArray(allowedPlayerIds) && allowedPlayerIds.includes(p.id))
    : activePlayers;
  const [confirmDeleteAnnId, setConfirmDeleteAnnId] = useState<string | null>(null);
  const [confirmDeletePollId, setConfirmDeletePollId] = useState<string | null>(null);
  const [draggingAnnId, setDraggingAnnId] = useState<string | null>(null);
  const [dragOverAnnId, setDragOverAnnId] = useState<string | null>(null);

  const handleMoveAnnouncement = (index: number, delta: -1 | 1) => {
    if (!onReorderAnnouncements) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= announcements.length) return;
    const next = [...announcements];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    onReorderAnnouncements(next);
  };

  const handleDropAnnouncement = (targetAnnId: string) => {
    if (!onReorderAnnouncements || !draggingAnnId || draggingAnnId === targetAnnId) {
      setDraggingAnnId(null);
      setDragOverAnnId(null);
      return;
    }
    const fromIdx = announcements.findIndex((a) => a.id === draggingAnnId);
    const toIdx = announcements.findIndex((a) => a.id === targetAnnId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggingAnnId(null);
      setDragOverAnnId(null);
      return;
    }
    const next = [...announcements];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setDraggingAnnId(null);
    setDragOverAnnId(null);
    onReorderAnnouncements(next);
  };

  // Info-Tafel Tab Switcher: Aushänge vs. Team-Umfrage vs. Besucher vs. Mitglieder
  const [pinnedInfoSection, setPinnedInfoSection] = useState<'aushange' | 'umfrage' | 'besucher' | 'mitglieder'>('aushange');
  const [isUmfrageHoverOpen, setIsUmfrageHoverOpen] = useState(false);
  const umfrageHoverCloseTimerRef = useRef<number | null>(null);
  const activeInfoSection: 'aushange' | 'umfrage' | 'besucher' | 'mitglieder' =
    isUmfrageHoverOpen ? 'umfrage' : pinnedInfoSection;
  const setActiveInfoSection = (
    next:
      | 'aushange'
      | 'umfrage'
      | 'besucher'
      | 'mitglieder'
      | ((
          prev: 'aushange' | 'umfrage' | 'besucher' | 'mitglieder'
        ) => 'aushange' | 'umfrage' | 'besucher' | 'mitglieder')
  ) => {
    if (umfrageHoverCloseTimerRef.current) {
      window.clearTimeout(umfrageHoverCloseTimerRef.current);
      umfrageHoverCloseTimerRef.current = null;
    }
    setIsUmfrageHoverOpen(false);
    setPinnedInfoSection(next);
  };
  const cancelUmfrageHoverClose = () => {
    if (umfrageHoverCloseTimerRef.current) {
      window.clearTimeout(umfrageHoverCloseTimerRef.current);
      umfrageHoverCloseTimerRef.current = null;
    }
  };
  const openUmfrageOnHover = (pointerType?: string) => {
    if (pointerType === 'touch') return;
    cancelUmfrageHoverClose();
    if (pinnedInfoSection !== 'umfrage') {
      setIsUmfrageHoverOpen(true);
    }
  };
  const scheduleUmfrageHoverClose = (pointerType?: string) => {
    if (pointerType === 'touch') return;
    cancelUmfrageHoverClose();
    if (pinnedInfoSection === 'umfrage') return;
    umfrageHoverCloseTimerRef.current = window.setTimeout(() => {
      setIsUmfrageHoverOpen(false);
      umfrageHoverCloseTimerRef.current = null;
    }, 180);
  };
  useEffect(() => {
    return () => {
      if (umfrageHoverCloseTimerRef.current) {
        window.clearTimeout(umfrageHoverCloseTimerRef.current);
      }
    };
  }, []);
  const infoSectionRef = useRef<HTMLDivElement | null>(null);
  const [highlightedPollId, setHighlightedPollId] = useState<string | null>(null);
  const [visitorFilter, setVisitorFilter] = useState<'all' | 'accounts' | 'guests'>('all');
  const [besucherFocus, setBesucherFocus] = useState<'alle' | 'heute' | 'online' | 'bericht'>('alle');
  const [memberRoleFilter, setMemberRoleFilter] = useState<'alle' | 'freigegeben' | 'spieler' | 'eltern' | 'trainer' | 'kasse'>('alle');
  const [memberSearchQuery, setMemberSearchQuery] = useState('');

  useEffect(() => {
    if (!isAdmin && pinnedInfoSection === 'besucher') {
      setPinnedInfoSection('aushange');
    }
  }, [isAdmin, pinnedInfoSection]);

  useEffect(() => {
    if (!requestedInfoSection) return;
    if (requestedInfoSection.section === 'besucher' && !isAdmin) return;
    if (umfrageHoverCloseTimerRef.current) {
      window.clearTimeout(umfrageHoverCloseTimerRef.current);
      umfrageHoverCloseTimerRef.current = null;
    }
    setIsUmfrageHoverOpen(false);
    setPinnedInfoSection(requestedInfoSection.section);
    if (requestedInfoSection.pollId) {
      setHighlightedPollId(requestedInfoSection.pollId);
    }
    const scrollTimer = window.setTimeout(() => {
      const targetEl = requestedInfoSection.pollId
        ? document.getElementById(`poll-card-${requestedInfoSection.pollId}`)
        : null;
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        infoSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 90);
    const highlightTimer = requestedInfoSection.pollId
      ? window.setTimeout(() => {
          setHighlightedPollId((prev) => (prev === requestedInfoSection.pollId ? null : prev));
        }, 4500)
      : undefined;
    return () => {
      window.clearTimeout(scrollTimer);
      if (highlightTimer) window.clearTimeout(highlightTimer);
    };
  }, [requestedInfoSection, isAdmin]);

  // New Poll Modal state
  const [isNewPollModalOpen, setIsNewPollModalOpen] = useState(false);
  const [newPollQuestion, setNewPollQuestion] = useState('');
  const [newPollCategory, setNewPollCategory] = useState<'Event' | 'Training' | 'Ausrüstung' | 'Allgemein'>('Event');
  const [newPollOptions, setNewPollOptions] = useState<string[]>(['', '']);

  const todayIso = getLocalIsoDate();

  const formatVisitorRoleLabel = (role?: string, accountType?: string) => {
    if (role === 'admin' || role === 'admin2') return 'Admin';
    if (role === 'trainer') return 'Trainer';
    if (role === 'kasse') return 'Kasse';
    if (role === 'mitglied') {
      if (accountType === 'eltern') return 'Eltern';
      if (accountType === 'spieler') return 'Spieler';
      return 'Mitglied';
    }
    return 'Gast';
  };

  const visitorOnlineViewers = useMemo(() => activeOnlineViewers, [activeOnlineViewers]);

  type DirectoryMemberItem = {
    id: string;
    name: string;
    category: 'Spieler' | 'Eltern' | 'Trainer' | 'Kasse';
    detailLabel?: string;
    memberSinceLabel: string;
    hasApprovedLogin?: boolean;
    playerId?: string;
    sortWeight: number;
  };

  const allMembersDirectory = useMemo<DirectoryMemberItem[]>(() => {
    const items: DirectoryMemberItem[] = [];
    const approvedAccounts = memberAccounts.filter((a) => a.status === 'approved');
    const matchedAccountIds = new Set<string>();

    const formatSinceDate = (ms?: number, fallbackLabel = 'Saison 2026/27') => {
      if (ms && Number.isFinite(ms) && ms > 1700000000000) {
        return `Mitglied seit ${new Date(ms).toLocaleDateString('de-DE', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })}`;
      }
      return `Mitglied seit ${fallbackLabel}`;
    };

    // 1. Spieler (Kader + ggf. verknüpfte freigegebene Spieler-Accounts)
    for (const p of players) {
      const fullName = `${p.firstName}${p.lastName ? ` ${p.lastName}` : ''}`.trim();
      const fullLower = fullName.toLowerCase();
      const firstLower = p.firstName.trim().toLowerCase();
      const linkedAcc = approvedAccounts.find(
        (acc) =>
          acc.accountType === 'spieler' &&
          (acc.linkedPlayerId === p.id ||
            acc.displayName.trim().toLowerCase() === fullLower ||
            acc.displayName.trim().toLowerCase() === firstLower)
      );
      if (linkedAcc) {
        matchedAccountIds.add(linkedAcc.id);
      }
      const idTsMatch = p.id.match(/^p-(\d{13})/);
      const createdMs = linkedAcc
        ? linkedAcc.approvedAtMs || linkedAcc.createdAtMs
        : idTsMatch
        ? Number(idTsMatch[1])
        : undefined;

      items.push({
        id: `dir-player-${p.id}`,
        name: fullName,
        category: 'Spieler',
        detailLabel: `#${p.number} · ${p.position}${p.isCaptain ? ' · (C)' : p.isViceCaptain ? ' · (VC)' : ''}${p.isOffline ? ' · Pausiert' : ''}`,
        memberSinceLabel: formatSinceDate(createdMs),
        hasApprovedLogin: Boolean(linkedAcc),
        playerId: p.id,
        sortWeight: 1,
      });
    }

    // 2. Trainer & Kassenwart (ohne Telefonnummern/IBAN + ggf. verknüpfter Login)
    for (const off of officials) {
      const isKasse = /kasse/i.test(off.role);
      const offLower = off.name.trim().toLowerCase();
      const linkedOfficialAcc = approvedAccounts.find(
        (acc) =>
          (acc.accountType === 'trainer' || acc.accountType === 'kasse') &&
          acc.displayName.trim().toLowerCase() === offLower
      );
      if (linkedOfficialAcc) {
        matchedAccountIds.add(linkedOfficialAcc.id);
      }
      const idTsMatch = off.id.match(/(\d{13})$/);
      const createdMs = linkedOfficialAcc
        ? linkedOfficialAcc.approvedAtMs || linkedOfficialAcc.createdAtMs
        : idTsMatch
        ? Number(idTsMatch[1])
        : undefined;
      items.push({
        id: `dir-off-${off.id}`,
        name: off.name.trim(),
        category: isKasse ? 'Kasse' : 'Trainer',
        detailLabel: off.role,
        memberSinceLabel: formatSinceDate(createdMs),
        hasApprovedLogin: Boolean(linkedOfficialAcc),
        sortWeight: isKasse ? 4 : 3,
      });
    }

    // 3. Alle weiteren freigegebenen Login-Accounts (Spieler, Eltern, Trainer, Kasse)
    for (const acc of approvedAccounts) {
      if (matchedAccountIds.has(acc.id)) continue;
      const category: DirectoryMemberItem['category'] =
        acc.accountType === 'eltern'
          ? 'Eltern'
          : acc.accountType === 'trainer'
          ? 'Trainer'
          : acc.accountType === 'kasse'
          ? 'Kasse'
          : 'Spieler';
      const sortWeight =
        category === 'Spieler' ? 1 : category === 'Eltern' ? 2 : category === 'Trainer' ? 3 : 4;
      const detailLabel =
        category === 'Eltern'
          ? acc.linkedPlayerName
            ? `Elternteil von ${acc.linkedPlayerName}`
            : 'Eltern-Mitglied'
          : category === 'Trainer'
          ? 'Trainerteam (Freigegebener Login)'
          : category === 'Kasse'
          ? 'Kassenwart (Freigegebener Login)'
          : acc.linkedPlayerName
          ? `Spieler (${acc.linkedPlayerName})`
          : 'Spieler-Mitglied';

      items.push({
        id: `dir-acc-${acc.id}`,
        name: acc.displayName.trim(),
        category,
        detailLabel,
        memberSinceLabel: formatSinceDate(acc.approvedAtMs || acc.createdAtMs),
        hasApprovedLogin: true,
        sortWeight,
      });
    }

    return items.sort((a, b) => {
      if (a.sortWeight !== b.sortWeight) return a.sortWeight - b.sortWeight;
      return a.name.localeCompare(b.name, 'de');
    });
  }, [players, memberAccounts, officials]);

  const memberCategoryCounts = useMemo(() => {
    let freigegeben = 0;
    let spieler = 0;
    let eltern = 0;
    let trainer = 0;
    let kasse = 0;
    for (const m of allMembersDirectory) {
      if (m.hasApprovedLogin) freigegeben += 1;
      if (m.category === 'Spieler') spieler += 1;
      else if (m.category === 'Eltern') eltern += 1;
      else if (m.category === 'Trainer') trainer += 1;
      else if (m.category === 'Kasse') kasse += 1;
    }
    return { total: allMembersDirectory.length, freigegeben, spieler, eltern, trainer, kasse };
  }, [allMembersDirectory]);

  const filteredMembersDirectory = useMemo(() => {
    const q = memberSearchQuery.trim().toLowerCase();
    return allMembersDirectory.filter((m) => {
      if (memberRoleFilter === 'freigegeben') {
        if (!m.hasApprovedLogin) return false;
      } else if (memberRoleFilter !== 'alle' && m.category.toLowerCase() !== memberRoleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        (m.hasApprovedLogin ? 'login freigegeben' : '').includes(q) ||
        (m.detailLabel || '').toLowerCase().includes(q)
      );
    });
  }, [allMembersDirectory, memberRoleFilter, memberSearchQuery]);

  const visitorAnalytics = useMemo(() => {
    const rolling7 = getRollingIsoDates(7);
    const rolling7Set = new Set(rolling7);
    const nonAdminLogs = visitorLogs.filter(
      (v) => v && v.role !== 'admin' && v.role !== 'admin2' && v.accountType !== 'admin'
    );

    const todayVisitors = nonAdminLogs
      .filter((v) => v.date === todayIso)
      .sort((a, b) => (b.lastVisitMs || 0) - (a.lastVisitMs || 0));
    const todayTotalVisits = todayVisitors.reduce((sum, v) => sum + (Number(v.visitCount) || 1), 0);

    const weeklyLogs = nonAdminLogs.filter((v) => rolling7Set.has(v.date));

    // Daily chart series for last 7 days
    const dailyStats = rolling7.map((isoDate) => {
      const dayEntries = weeklyLogs.filter((v) => v.date === isoDate);
      const uniqueDevices = new Set(dayEntries.map((v) => v.deviceId)).size;
      const totalVisits = dayEntries.reduce((sum, v) => sum + (Number(v.visitCount) || 1), 0);
      const d = new Date(`${isoDate}T12:00:00`);
      return {
        date: isoDate,
        weekdayShort: d.toLocaleDateString('de-DE', { weekday: 'short' }),
        dateShort: d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }),
        uniqueDevices,
        totalVisits,
        isToday: isoDate === todayIso,
      };
    });

    const maxDailyUnique = Math.max(1, ...dailyStats.map((d) => d.uniqueDevices));
    const maxDailyVisits = Math.max(1, ...dailyStats.map((d) => d.totalVisits));

    // Weekly aggregation per computer/device
    const weeklyMap = new Map<
      string,
      {
        deviceId: string;
        displayName: string;
        role: string;
        accountId?: string;
        accountType?: string;
        deviceSummary: string;
        platform: string;
        browser: string;
        locationLabel?: string;
        visitTimes: number[];
        visitedPages: VisitorNavEntry[];
        recordedActions: VisitorActionEntry[];
        totalVisits: number;
        activeDates: Set<string>;
        lastVisitMs: number;
        lastDate: string;
      }
    >();

    for (const v of weeklyLogs) {
      const existing = weeklyMap.get(v.deviceId);
      const entryTimes = Array.isArray(v.visitTimes) ? v.visitTimes : v.lastVisitMs ? [v.lastVisitMs] : [];
      const entryPages = Array.isArray(v.visitedPages) ? v.visitedPages : [];
      const entryActions = Array.isArray(v.recordedActions) ? v.recordedActions : [];

      if (!existing) {
        weeklyMap.set(v.deviceId, {
          deviceId: v.deviceId,
          displayName: v.displayName || 'Gast / Mitglied',
          role: v.role || 'guest',
          accountId: v.accountId,
          accountType: v.accountType,
          deviceSummary: v.deviceSummary || `${v.platform} · ${v.browser}`,
          platform: v.platform || 'Computer',
          browser: v.browser || 'Browser',
          locationLabel: v.locationLabel,
          visitTimes: [...entryTimes],
          visitedPages: [...entryPages],
          recordedActions: [...entryActions],
          totalVisits: Number(v.visitCount) || 1,
          activeDates: new Set([v.date]),
          lastVisitMs: Number(v.lastVisitMs) || 0,
          lastDate: v.date,
        });
      } else {
        const isNewer = (v.lastVisitMs || 0) >= existing.lastVisitMs;
        const nextName =
          v.displayName && !v.displayName.startsWith('Gast /')
            ? v.displayName
            : existing.displayName && !existing.displayName.startsWith('Gast /')
            ? existing.displayName
            : isNewer
            ? v.displayName
            : existing.displayName;
        existing.displayName = nextName || existing.displayName;
        if (v.role && v.role !== 'guest') existing.role = v.role;
        if (v.accountId) existing.accountId = v.accountId;
        if (v.accountType) existing.accountType = v.accountType;
        if (isNewer && v.deviceSummary) existing.deviceSummary = v.deviceSummary;
        if (isNewer && v.locationLabel) existing.locationLabel = v.locationLabel;
        existing.visitTimes = Array.from(new Set([...existing.visitTimes, ...entryTimes]))
          .sort((a, b) => a - b)
          .slice(-40);
        existing.visitedPages = [...existing.visitedPages, ...entryPages]
          .sort((a, b) => a.atMs - b.atMs)
          .slice(-40);
        const actionMap = new Map<string, VisitorActionEntry>();
        for (const act of [...existing.recordedActions, ...entryActions]) {
          if (act?.id) actionMap.set(act.id, act);
        }
        existing.recordedActions = Array.from(actionMap.values())
          .sort((a, b) => b.atMs - a.atMs)
          .slice(0, 40);
        existing.totalVisits += Number(v.visitCount) || 1;
        existing.activeDates.add(v.date);
        if ((v.lastVisitMs || 0) > existing.lastVisitMs) {
          existing.lastVisitMs = v.lastVisitMs;
          existing.lastDate = v.date;
        }
      }
    }

    const weeklyDevices = Array.from(weeklyMap.values())
      .map((item) => ({
        ...item,
        daysCount: item.activeDates.size,
      }))
      .sort((a, b) => {
        if (b.totalVisits !== a.totalVisits) return b.totalVisits - a.totalVisits;
        return b.lastVisitMs - a.lastVisitMs;
      });

    const weekTotalVisits = weeklyDevices.reduce((sum, d) => sum + d.totalVisits, 0);

    // Account-level activity summary (all logged-in accounts: Spieler, Eltern, Trainer, Admin, Kasse)
    const accountMap = new Map<
      string,
      {
        key: string;
        displayName: string;
        role: string;
        accountId?: string;
        accountType?: string;
        devices: Set<string>;
        locations: Set<string>;
        totalVisits: number;
        todayVisits: number;
        visitTimes: number[];
        visitedPages: VisitorNavEntry[];
        recordedActions: VisitorActionEntry[];
        lastVisitMs: number;
      }
    >();

    for (const v of weeklyLogs) {
      const isLoggedIn = (v.role && v.role !== 'guest') || Boolean(v.accountId);
      if (!isLoggedIn) continue;
      const key = v.accountId || `${v.role}:${(v.displayName || '').toLowerCase().trim()}`;
      const existing = accountMap.get(key);
      const entryTimes = Array.isArray(v.visitTimes) ? v.visitTimes : v.lastVisitMs ? [v.lastVisitMs] : [];
      const entryPages = Array.isArray(v.visitedPages) ? v.visitedPages : [];
      const entryActions = Array.isArray(v.recordedActions) ? v.recordedActions : [];

      if (!existing) {
        accountMap.set(key, {
          key,
          displayName: v.displayName,
          role: v.role,
          accountId: v.accountId,
          accountType: v.accountType,
          devices: new Set([v.deviceSummary || `${v.platform} · ${v.browser}`]),
          locations: new Set(v.locationLabel ? [v.locationLabel] : []),
          totalVisits: Number(v.visitCount) || 1,
          todayVisits: v.date === todayIso ? Number(v.visitCount) || 1 : 0,
          visitTimes: [...entryTimes],
          visitedPages: [...entryPages],
          recordedActions: [...entryActions],
          lastVisitMs: Number(v.lastVisitMs) || 0,
        });
      } else {
        existing.devices.add(v.deviceSummary || `${v.platform} · ${v.browser}`);
        if (v.locationLabel) existing.locations.add(v.locationLabel);
        existing.totalVisits += Number(v.visitCount) || 1;
        if (v.date === todayIso) existing.todayVisits += Number(v.visitCount) || 1;
        existing.visitTimes = Array.from(new Set([...existing.visitTimes, ...entryTimes]))
          .sort((a, b) => b - a)
          .slice(0, 30);
        existing.visitedPages = [...existing.visitedPages, ...entryPages]
          .sort((a, b) => b.atMs - a.atMs)
          .slice(0, 30);
        const actMap = new Map<string, VisitorActionEntry>();
        for (const a of [...existing.recordedActions, ...entryActions]) {
          if (a?.id) actMap.set(a.id, a);
        }
        existing.recordedActions = Array.from(actMap.values())
          .sort((a, b) => b.atMs - a.atMs)
          .slice(0, 30);
        if ((v.lastVisitMs || 0) > existing.lastVisitMs) {
          existing.lastVisitMs = v.lastVisitMs;
          existing.displayName = v.displayName;
        }
      }
    }

    const accountSummaries = Array.from(accountMap.values())
      .map((a) => ({
        ...a,
        devices: Array.from(a.devices),
        locations: Array.from(a.locations),
      }))
      .sort((a, b) => b.lastVisitMs - a.lastVisitMs);

    // Page-view report (Seiten-Bericht): who viewed which pages, how often, and when
    const pageViewReport = weeklyDevices
      .filter((dev) => Array.isArray(dev.visitedPages) && dev.visitedPages.length > 0)
      .map((dev) => {
        const countsMap = new Map<string, { page: string; count: number; lastAtMs: number }>();
        for (const entry of dev.visitedPages) {
          if (!entry?.page) continue;
          const prev = countsMap.get(entry.page);
          if (!prev) {
            countsMap.set(entry.page, { page: entry.page, count: 1, lastAtMs: entry.atMs });
          } else {
            prev.count += 1;
            if (entry.atMs > prev.lastAtMs) prev.lastAtMs = entry.atMs;
          }
        }
        const pageCounts = Array.from(countsMap.values()).sort((a, b) => b.lastAtMs - a.lastAtMs);
        const recentTrail = [...dev.visitedPages].sort((a, b) => b.atMs - a.atMs).slice(0, 12);
        return {
          deviceId: dev.deviceId,
          displayName: dev.displayName,
          role: dev.role,
          accountId: dev.accountId,
          accountType: dev.accountType,
          deviceSummary: dev.deviceSummary,
          platform: dev.platform,
          locationLabel: dev.locationLabel,
          lastVisitMs: dev.lastVisitMs,
          totalPageViews: dev.visitedPages.length,
          pageCounts,
          recentTrail,
        };
      })
      .sort((a, b) => b.lastVisitMs - a.lastVisitMs);

    return {
      todayVisitors,
      todayTotalVisits,
      dailyStats,
      maxDailyUnique,
      maxDailyVisits,
      weeklyDevices,
      weekTotalVisits,
      accountSummaries,
      pageViewReport,
    };
  }, [visitorLogs, todayIso]);
  const sortedEvents = [...events].sort((a, b) => {
    const d = a.date.localeCompare(b.date);
    if (d !== 0) return d;
    return (a.time || '').localeCompare(b.time || '');
  });

  const isCancelledEvent = (ev: TeamEvent) => {
    if (ev.isCancelled) return true;
    const notesLower = (ev.notes || '').toLowerCase();
    return (
      notesLower.includes('abse.') ||
      notesLower.includes('abbr.') ||
      notesLower.includes('abgesetzt') ||
      notesLower.includes('abgebrochen') ||
      notesLower.includes('abgesagt') ||
      notesLower.includes('spielabbruch') ||
      notesLower.includes('nichtantritt')
    );
  };

  const upcomingMatches = sortedEvents.filter(
    (e) =>
      (e.type === 'spiel' || e.type === 'turnier') &&
      e.date >= todayIso &&
      !e.isCompleted &&
      !(typeof e.scoreHome === 'number' && typeof e.scoreAway === 'number') &&
      !isCancelledEvent(e)
  );
  const upcomingTenMatches = upcomingMatches.slice(0, 10);

  const nextMatch =
    upcomingMatches[0] ||
    sortedEvents.find(
      (e) =>
        (e.type === 'spiel' || e.type === 'turnier') &&
        e.date >= todayIso &&
        !e.isCompleted &&
        !(typeof e.scoreHome === 'number' && typeof e.scoreAway === 'number')
    ) ||
    sortedEvents.find((e) => (e.type === 'spiel' || e.type === 'turnier') && e.date >= todayIso) ||
    [...sortedEvents].reverse().find((e) => e.type === 'spiel' || e.type === 'turnier');

  const lastTenMatches = [...sortedEvents]
    .filter(
      (e) =>
        (e.type === 'spiel' || e.type === 'turnier') &&
        e.id !== upcomingMatches[0]?.id &&
        (e.date < todayIso ||
          e.isCompleted ||
          (typeof e.scoreHome === 'number' && typeof e.scoreAway === 'number') ||
          isCancelledEvent(e))
    )
    .sort((a, b) => {
      const d = b.date.localeCompare(a.date);
      if (d !== 0) return d;
      return (b.time || '').localeCompare(a.time || '');
    })
    .slice(0, 10);

  const parseMatchTeams = (ev: TeamEvent) => {
    const cleanTitle = (ev.title || '')
      .replace(/^(Meisterschaft|Kreispokal|Freundschaftsspiel|Turnier|Pokal)\s*:\s*/i, '')
      .trim();
    const vsParts = cleanTitle.split(/\s+vs\.?\s+/i);
    if (vsParts.length >= 2) {
      return { homeTeam: vsParts[0].trim(), awayTeam: vsParts.slice(1).join(' vs. ').trim() };
    }
    const opp = ev.opponent || 'Gegner';
    return ev.isHome ? { homeTeam: 'TG Hilgen 04', awayTeam: opp } : { homeTeam: opp, awayTeam: 'TG Hilgen 04' };
  };

  const getSpecialMatchLabel = (ev: TeamEvent): string | null => {
    const n = (ev.notes || '').toLowerCase();
    if (n.includes('abse.') || n.includes('(abse') || n.includes('absetzung')) return 'Abgesagt';
    if (n.includes('nichtantritt') || n.includes('n.antr')) return 'Nichtantritt';
    if (
      n.includes('abbr.') ||
      n.includes('(abbr') ||
      n.includes('spielabbruch') ||
      (n.includes('abbruch') && !n.includes('abgesetzt'))
    ) {
      return 'Abbruch';
    }
    if (n.includes('abgesetzt') || n.includes('abgesagt')) return 'Abgesagt';
    if (n.includes('abgebrochen')) return 'Abbruch';
    return null;
  };

  const nextTraining =
    sortedEvents.find((e) => e.type === 'training' && e.date >= todayIso && !e.isCompleted) ||
    [...sortedEvents].reverse().find((e) => e.type === 'training');

  // Inline editing state for Next Match Note, Treffpunkt, Ort & Adresse
  const [isEditingMatchNote, setIsEditingMatchNote] = useState(false);
  const [matchNoteText, setMatchNoteText] = useState(nextMatch?.notes || '');
  const [matchMeetingTime, setMatchMeetingTime] = useState(nextMatch?.meetingTime || '');
  const [matchLocation, setMatchLocation] = useState(nextMatch?.location || '');
  const [matchAddress, setMatchAddress] = useState(nextMatch?.address || '');

  // Inline editing state for Next Training Note
  const [isEditingTrainingNote, setIsEditingTrainingNote] = useState(false);
  const [trainingNoteText, setTrainingNoteText] = useState(nextTraining?.notes || '');

  // Sponsors inline editing, reorder & delete state ("Unsere Sponsoren")
  const canEditSponsors = isAdmin || userRole === 'trainer';
  const [editingSponsorId, setEditingSponsorId] = useState<string | null>(null);
  const [sponsorDraftLink, setSponsorDraftLink] = useState('');
  const [sponsorDraftContact, setSponsorDraftContact] = useState('');
  const [uploadingSponsorId, setUploadingSponsorId] = useState<string | null>(null);
  const [sponsorError, setSponsorError] = useState<string | null>(null);
  const [swapSourceSponsorId, setSwapSourceSponsorId] = useState<string | null>(null);
  const [isSponsorSwapMode, setIsSponsorSwapMode] = useState(false);
  const [isSponsorDeleteMode, setIsSponsorDeleteMode] = useState(false);
  const [draggedSponsorId, setDraggedSponsorId] = useState<string | null>(null);

  const sponsorSlots: SponsorItem[] = useMemo(() => {
    const saved = Array.isArray(activeClub.sponsors) ? activeClub.sponsors : [];
    return saved.map((item, i) =>
      item && item.id
        ? item
        : {
            id: `sponsor-${i + 1}`,
            name: '',
            logoUrl: '',
            linkUrl: '',
            contactInfo: '',
          }
    );
  }, [activeClub.sponsors]);

  const normalizeSponsorHref = (raw?: string): string | null => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return null;
    if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) return `https://${trimmed}`;
    return null;
  };

  const commitSponsorUpdate = (slotId: string, patch: Partial<SponsorItem>) => {
    if (!onUpdateSponsors) return;
    const nextList = sponsorSlots.map((slot) =>
      slot.id === slotId ? { ...slot, ...patch } : slot
    );
    onUpdateSponsors(nextList);
  };

  const handleSwapSponsors = (idA: string, idB: string) => {
    if (!onUpdateSponsors || idA === idB) return;
    const idxA = sponsorSlots.findIndex((s) => s.id === idA);
    const idxB = sponsorSlots.findIndex((s) => s.id === idB);
    if (idxA === -1 || idxB === -1) return;
    const nextList = [...sponsorSlots];
    const temp = nextList[idxA];
    nextList[idxA] = nextList[idxB];
    nextList[idxB] = temp;
    onUpdateSponsors(nextList);
  };

  const handleDeleteSponsorSlot = (slotId: string) => {
    if (!onUpdateSponsors) return;
    const nextList = sponsorSlots.filter((s) => s.id !== slotId);
    if (editingSponsorId === slotId) setEditingSponsorId(null);
    if (swapSourceSponsorId === slotId) setSwapSourceSponsorId(null);
    if (nextList.length === 0) {
      setIsSponsorDeleteMode(false);
      setIsSponsorSwapMode(false);
    }
    onUpdateSponsors(nextList);
  };

  const handleSponsorLogoUpload = async (
    slotId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setSponsorError('Das Sponsor-Logo ist zu groß (max. 8 MB).');
      return;
    }
    setSponsorError(null);
    setUploadingSponsorId(slotId);
    try {
      const raw = await readFileAsDataUrl(file);
      const compressed = await compressSponsorLogoDataUrl(raw, 320, 0.82);
      if (compressed) {
        commitSponsorUpdate(slotId, { logoUrl: compressed });
      }
    } catch {
      setSponsorError('Sponsor-Logo konnte nicht gelesen werden.');
    } finally {
      setUploadingSponsorId(null);
    }
  };



  // Quick RSVP / Absage Modal (real player & reason picker)
  const [rsvpModal, setRsvpModal] = useState<{
    eventId: string;
    eventTitle: string;
    playerId: string;
    playerName: string;
    status: RSVPStatus;
    reason: string;
    note: string;
  } | null>(null);
  const [pollFormError, setPollFormError] = useState<string | null>(null);

  const matchedCurrentPlayer = isRestrictedMember
    ? selectablePlayers[0]
    : activePlayers.find((p) => {
        const curLower = currentPlayerName.toLowerCase().trim();
        const curFirst = currentPlayerName.split(' ')[0].toLowerCase().trim();
        return (
          p.firstName.toLowerCase() === curLower ||
          `${p.firstName} ${p.lastName}`.toLowerCase() === curLower ||
          (curFirst !== 'gast' && curFirst !== 'admin' && curFirst !== 'kasse' && curFirst !== 'trainer' && p.firstName.toLowerCase() === curFirst)
        );
      });

  const getActiveEventStats = (ev?: TeamEvent) => {
    if (!ev) return { dabeiCount: 0, abgesagtList: [] as { playerName: string; reason?: string }[] };
    let dabeiCount = 0;
    const abgesagtList: { playerName: string; reason?: string }[] = [];
    for (const pl of activePlayers) {
      const att = ev.attendees?.find(
        (a) =>
          a.playerId === pl.id ||
          a.playerName.toLowerCase() === pl.firstName.toLowerCase()
      );
      if (att?.status === 'abgesagt') {
        abgesagtList.push({ playerName: pl.firstName, reason: att.reason });
      } else if (att?.status !== 'unsicher') {
        dabeiCount++;
      }
    }
    return { dabeiCount, abgesagtList };
  };

  const nextMatchStats = getActiveEventStats(nextMatch);
  const nextTrainingStats = getActiveEventStats(nextTraining);

  const matchAttRaw = matchedCurrentPlayer
    ? nextMatch?.attendees?.find(
        (a) =>
          a?.playerId === matchedCurrentPlayer.id ||
          a?.playerName.toLowerCase() === matchedCurrentPlayer.firstName.toLowerCase()
      )?.status
    : undefined;
  const myMatchRsvp: RSVPStatus =
    matchedCurrentPlayer
      ? matchAttRaw && matchAttRaw !== 'offen'
        ? matchAttRaw
        : 'zugesagt'
      : 'offen';

  const trainAttRaw = matchedCurrentPlayer
    ? nextTraining?.attendees?.find(
        (a) =>
          a?.playerId === matchedCurrentPlayer.id ||
          a?.playerName.toLowerCase() === matchedCurrentPlayer.firstName.toLowerCase()
      )?.status
    : undefined;
  const myTrainingRsvp: RSVPStatus =
    matchedCurrentPlayer
      ? trainAttRaw && trainAttRaw !== 'offen'
        ? trainAttRaw
        : 'zugesagt'
      : 'offen';

  const nextTrainingCutoffLocked = Boolean(
    isRestrictedMember &&
      nextTraining &&
      nextTraining.type === 'training' &&
      getTrainingCutoffInfo(nextTraining, absageCutoffHours).isLocked
  );

  const openQuickRsvpModal = (event: TeamEvent, status: RSVPStatus) => {
    if (isReadOnlyGuest) {
      onOpenLogin();
      return;
    }
    if (isRestrictedMember && selectablePlayers.length === 0) {
      return;
    }
    if (
      isRestrictedMember &&
      event.type === 'training' &&
      status === 'abgesagt' &&
      getTrainingCutoffInfo(event, absageCutoffHours).isLocked
    ) {
      return;
    }
    const defaultPlayer = matchedCurrentPlayer || selectablePlayers[0] || activePlayers[0] || players[0];
    const existingAtt = defaultPlayer
      ? event.attendees?.find(
          (a) =>
            a.playerId === defaultPlayer.id ||
            a.playerName.toLowerCase() === defaultPlayer.firstName.toLowerCase()
        )
      : undefined;
    setRsvpModal({
      eventId: event.id,
      eventTitle: event.title,
      playerId: defaultPlayer?.id || 'p-curr',
      playerName: defaultPlayer?.firstName || currentPlayerName.split(' ')[0],
      status,
      reason: status === 'abgesagt' ? existingAtt?.reason || '' : existingAtt?.reason || '',
      note: existingAtt?.note || '',
    });
  };

  const formatDateShort = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('de-DE', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
    });
  };

  return (
    <div className="space-y-8">
      {/* Modern Light Hero Banner with optional semi-transparent background & festive frame lighting */}
      <SectionBannerContainer
        sectionId="hero"
        defaultBorderClass="border border-slate-300"
        className="rounded-3xl bg-white shadow-sm"
      >
        <div className="relative z-10 p-4 sm:p-7 lg:p-9 flex flex-col lg:flex-row lg:items-center justify-between gap-5 lg:gap-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6 min-w-0 flex-1">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={onOpenClubModal}
                className="group focus:outline-none transition-transform hover:scale-105 active:scale-95 text-left"
                title="Vereinsdetails anzeigen"
              >
                <TGHilgenLogo
                  size="lg"
                  withBorder
                  customLogoUrl={activeClub.logoUrl}
                  clubShortName={activeClub.shortName}
                />
              </button>
              <SectionBannerEditButton
                sectionId="hero"
                label="TGH-Bereich (Startseite)"
                size="sm"
                className="absolute -bottom-1.5 -right-1.5 shadow-md"
              />
            </div>

            <div className="space-y-2 min-w-0 w-full">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                <span className="px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-black tracking-wider uppercase bg-red-600 text-white shadow-xs whitespace-nowrap shrink-0">
                  {activeClub.teamCategory}
                </span>
                <span className="px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold text-slate-700 bg-slate-100 border border-slate-300 max-w-full break-words sm:whitespace-nowrap">
                  {activeClub.league}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 whitespace-nowrap shrink-0">
                  Offiziell fussball.de
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-slate-900 tracking-tight break-words">
                {activeClub.clubName}
              </h1>

              <p className="text-sm text-slate-600 font-medium max-w-2xl leading-relaxed">
                Willkommen im Team-Portal der {activeClub.tag || 'C1'}-Jugend ({activeClub.shortName}). Offizielle Spieltermine von <strong>fussball.de</strong>, Trainingsübersicht, Kader, Trikotwäsche und Mannschaftskasse.
              </p>
            </div>
          </div>

          {/* Quick Info Badge Card + Side-by-Side Action Buttons */}
          <div className="flex flex-col items-stretch lg:items-end justify-between gap-3.5 sm:gap-4 pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-200 w-full lg:w-auto lg:shrink-0 min-w-0">
            <div className="bg-slate-50/85 lg:bg-transparent border border-slate-200/80 lg:border-0 rounded-2xl lg:rounded-none p-3 lg:p-0 text-left lg:text-right w-full min-w-0">
              <span className="text-[11px] sm:text-xs text-slate-500 font-bold block uppercase tracking-wider">
                Heimspielstätte
              </span>
              <span className="text-sm font-extrabold text-slate-900 block break-words">
                {activeClub.homeGround}
              </span>
              <span className="text-xs text-slate-500 block break-words">{activeClub.address}</span>
            </div>

            {(() => {
              const alignClass =
                effectiveDesign.heroButtonsAlign === 'start'
                  ? 'justify-start'
                  : effectiveDesign.heroButtonsAlign === 'center'
                  ? 'justify-center'
                  : 'justify-start lg:justify-end';
              const gapClass =
                effectiveDesign.heroButtonsGap === 'compact'
                  ? 'gap-1.5'
                  : effectiveDesign.heroButtonsGap === 'wide'
                  ? 'gap-3 sm:gap-4'
                  : 'gap-1.5 sm:gap-2';
              const shiftKey = Math.max(-3, Math.min(3, effectiveDesign.heroButtonsShift || 0));
              const shiftClass = HERO_SHIFT_CLASSES[shiftKey] || '';

              const resolveBtnColorClass = (
                btnId: UiHeroButtonId,
                defaultClass: string
              ) => {
                const colorId = effectiveDesign.heroButtonColors?.[btnId] || 'default';
                if (colorId === 'default') return defaultClass;
                const found = UI_COLOR_SWATCHES.find((s) => s.id === colorId);
                return found?.buttonClass || defaultClass;
              };

              return (
                <div
                  className={`w-full max-w-full min-w-0 flex flex-wrap lg:flex-nowrap items-center ${alignClass} ${gapClass} ${shiftClass} transition-all`}
                >
                  {heroButtonOrder.map((btnId) => {
                    if (btnId === 'club') {
                      const cls = resolveBtnColorClass(
                        'club',
                        'text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300'
                      );
                      return (
                        <button
                          key="club"
                          type="button"
                          data-design-id="hero-btn-club"
                          onClick={onOpenClubModal}
                          className={`px-2.5 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap max-w-full inline-flex items-center justify-center gap-1.5 ${cls}`}
                        >
                          <span>Vereinsdaten &amp; Kontakt</span>
                        </button>
                      );
                    }

                    if (btnId === 'edit') {
                      if (!isAdmin || !onOpenEditClubModal) return null;
                      const cls = resolveBtnColorClass(
                        'edit',
                        'text-red-700 bg-red-50 hover:bg-red-100 border border-red-200'
                      );
                      return (
                        <button
                          key="edit"
                          type="button"
                          data-design-id="hero-btn-edit"
                          onClick={onOpenEditClubModal}
                          className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap max-w-full ${cls}`}
                          title="Vereinsname, Logo, Adresse & Trainingszeiten bearbeiten"
                        >
                          <Edit2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Bearbeiten</span>
                        </button>
                      );
                    }

                    if (btnId === 'save') {
                      if (isReadOnlyGuest || !onManualSave) return null;
                      const defaultSaveCls = isManualSavedSuccess
                        ? 'bg-red-700 text-white ring-2 ring-red-300 border border-red-700'
                        : 'bg-red-600 hover:bg-red-700 text-white border border-red-600';
                      const cls = isManualSavedSuccess
                        ? defaultSaveCls
                        : resolveBtnColorClass('save', defaultSaveCls);
                      return (
                        <button
                          key="save"
                          type="button"
                          data-design-id="hero-btn-save"
                          onClick={onManualSave}
                          className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-black shadow-xs transition-all active:scale-95 whitespace-nowrap max-w-full ${cls}`}
                          title="Alle Änderungen im System & Cloud speichern"
                        >
                          {isManualSavedSuccess ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-white shrink-0" />
                              <span>Gespeichert! ✓</span>
                            </>
                          ) : (
                            <>
                              <Save className="w-3.5 h-3.5 text-white shrink-0" />
                              <span>Speichern</span>
                            </>
                          )}
                        </button>
                      );
                    }
                    return null;
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      </SectionBannerContainer>

      {/* 8 Big Action Navigation Buttons (User Specification, Customizable Order & Colors) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
            Hauptbereiche &amp; Schnellzugriff ({activeClub.shortName} {activeClub.tag})
          </h2>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
              {isReadOnlyGuest ? 'Geschützte Bereiche aktiv' : '8 Bereiche'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {quickCardOrder.map((cardId) => {
            const cardColorId = effectiveDesign.quickCardColors?.[cardId] || 'default';
            const cardSwatch =
              cardColorId !== 'default'
                ? UI_COLOR_SWATCHES.find((s) => s.id === cardColorId)
                : undefined;
            const isDark = Boolean(cardSwatch?.isDarkCard);

            const baseCardSurface = cardSwatch?.cardClass
              ? `${cardSwatch.cardClass} border`
              : cardId === 'kasse' && isReadOnlyGuest
              ? 'bg-slate-50 border border-slate-300 hover:border-amber-400'
              : 'bg-white border border-slate-300';

            const cardMeta: Record<
              UiQuickCardId,
              {
                icon: React.ReactNode;
                iconBoxClass: string;
                title: string;
                subtitle: React.ReactNode;
                footerText: string;
                footerClass: string;
                hoverBorder: string;
                titleHover: string;
                onClick: () => void;
              }
            > = {
              kader: {
                icon: <Users className="w-6 h-6" />,
                iconBoxClass: 'bg-blue-50 text-blue-600 border-blue-100',
                title: 'Spielerkader',
                subtitle: `${players.length} Spieler mit Fotos, Positionen & Fuß`,
                footerText: 'Kader öffnen',
                footerClass: isDark ? 'text-blue-300' : 'text-blue-600',
                hoverBorder: 'hover:border-blue-500',
                titleHover: isDark ? 'group-hover:text-blue-300' : 'group-hover:text-blue-600',
                onClick: () => onNavigateTab('kader'),
              },
              kalender: {
                icon: <Calendar className="w-6 h-6" />,
                iconBoxClass: 'bg-red-50 text-red-600 border-red-100',
                title: 'Kalender',
                subtitle: `${events.length} Termine: Spiele, Trainings & Treffpunkt`,
                footerText: 'Termine & Zusagen',
                footerClass: isDark ? 'text-red-300' : 'text-red-600',
                hoverBorder: 'hover:border-red-500',
                titleHover: isDark ? 'group-hover:text-red-300' : 'group-hover:text-red-600',
                onClick: () => onNavigateTab('kalender'),
              },
              kasse: isReadOnlyGuest
                ? {
                    icon: <Lock className="w-6 h-6" />,
                    iconBoxClass: 'bg-amber-50 text-amber-700 border-amber-200',
                    title: 'Kasse',
                    subtitle: (
                      <div className="space-y-0.5">
                        <span className="inline-block text-[10px] font-black text-amber-800 bg-amber-100 border border-amber-200 px-1.5 py-0.2 rounded">
                          Login erforderlich
                        </span>
                        <span className="block leading-snug">
                          Kassenstand &amp; Buchungen nur für Mitglieder sichtbar
                        </span>
                      </div>
                    ),
                    footerText: 'Jetzt anmelden',
                    footerClass: isDark ? 'text-amber-300' : 'text-amber-800',
                    hoverBorder: 'hover:border-amber-400',
                    titleHover: '',
                    onClick: onOpenLogin,
                  }
                : {
                    icon: <Wallet className="w-6 h-6" />,
                    iconBoxClass: 'bg-emerald-50 text-emerald-600 border-emerald-100',
                    title: 'Kasse',
                    subtitle: (
                      <div className="space-y-0.5">
                        {!isReadOnlyGuest && kassenBalance !== undefined && (
                          <span className="inline-block text-[11px] font-black font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded tabular-nums">
                            Stand: {formatCurrency(kassenBalance)}
                          </span>
                        )}
                        <span className="block leading-snug">
                          {formatFeeLabel(resolveMonthlyContributionAmount(clubProfile))} Monatsbeitrag, PayPal & Kassenbuch
                        </span>
                      </div>
                    ),
                    footerText: 'Mannschaftskasse',
                    footerClass: isDark ? 'text-emerald-300' : 'text-emerald-600',
                    hoverBorder: 'hover:border-emerald-500',
                    titleHover: isDark ? 'group-hover:text-emerald-300' : 'group-hover:text-emerald-600',
                    onClick: () => onNavigateTab('kasse'),
                  },
              trikotwaesche: {
                icon: <Shirt className="w-6 h-6" />,
                iconBoxClass: 'bg-indigo-50 text-indigo-600 border-indigo-100',
                title: 'Wäsche',
                subtitle: 'Trikotwäsche (Spiele) & Leibchen-Plan (Training)',
                footerText: 'Wäsche-Status',
                footerClass: isDark ? 'text-indigo-300' : 'text-indigo-600',
                hoverBorder: 'hover:border-indigo-500',
                titleHover: isDark ? 'group-hover:text-indigo-300' : 'group-hover:text-indigo-600',
                onClick: () => onNavigateTab('trikotwaesche'),
              },
              galerie: {
                icon: <Camera className="w-6 h-6" />,
                iconBoxClass: 'bg-violet-50 text-violet-600 border-violet-100',
                title: 'Bilder-Galerie',
                subtitle: `${galleryCount} Team-Fotos · Hochladen, Ändern & Löschen`,
                footerText: 'Galerie öffnen',
                footerClass: isDark ? 'text-violet-300' : 'text-violet-600',
                hoverBorder: 'hover:border-violet-500',
                titleHover: isDark ? 'group-hover:text-violet-300' : 'group-hover:text-violet-600',
                onClick: () => onNavigateTab('galerie'),
              },
              verantwortliche: isReadOnlyGuest
                ? {
                    icon: <Lock className="w-6 h-6" />,
                    iconBoxClass: 'bg-amber-50 text-amber-700 border-amber-200',
                    title: 'Statistiken',
                    subtitle: (
                      <div className="space-y-0.5">
                        <span className="inline-block text-[10px] font-black text-amber-800 bg-amber-100 border border-amber-200 px-1.5 py-0.2 rounded">
                          Login erforderlich
                        </span>
                        <span className="block leading-snug">
                          Trainings- &amp; Spielstatistiken nur für Mitglieder sichtbar
                        </span>
                      </div>
                    ),
                    footerText: 'Jetzt anmelden',
                    footerClass: isDark ? 'text-amber-300' : 'text-amber-800',
                    hoverBorder: 'hover:border-amber-400',
                    titleHover: '',
                    onClick: onOpenLogin,
                  }
                : {
                    icon: <BarChart3 className="w-6 h-6 text-red-600" />,
                    iconBoxClass: 'bg-slate-100 text-slate-800 border-slate-200',
                    title: 'Statistiken',
                    subtitle: 'Training/Spiel-Statistik, Kader-Auswertung & Grafik',
                    footerText: 'Statistiken öffnen',
                    footerClass: isDark ? 'text-slate-200' : 'text-slate-800',
                    hoverBorder: 'hover:border-slate-600',
                    titleHover: isDark ? 'group-hover:text-red-300' : 'group-hover:text-red-600',
                    onClick: () => onNavigateTab('verantwortliche'),
                  },
              verkauf: {
                icon: <ShoppingBag className="w-6 h-6" />,
                iconBoxClass: 'bg-amber-50 text-amber-600 border-amber-100',
                title: 'Verkauf',
                subtitle: 'Einkaufsliste, Verkaufs-Chat & Spieltagsversorgung',
                footerText: 'Verkauf öffnen',
                footerClass: isDark ? 'text-amber-300' : 'text-amber-600',
                hoverBorder: 'hover:border-amber-500',
                titleHover: isDark ? 'group-hover:text-amber-300' : 'group-hover:text-amber-600',
                onClick: () => onNavigateTab('verkauf'),
              },
              fahrgemeinschaft: {
                icon: <Car className="w-6 h-6" />,
                iconBoxClass: 'bg-sky-50 text-sky-600 border-sky-100',
                title: 'Fahrgemeinschaften',
                subtitle: '5-Sitzer Sitzplatz-Plan, freie Plätze & Mitfahrgesuche',
                footerText: 'Sitze & Fahrten',
                footerClass: isDark ? 'text-sky-300' : 'text-sky-600',
                hoverBorder: 'hover:border-sky-500',
                titleHover: isDark ? 'group-hover:text-sky-300' : 'group-hover:text-sky-600',
                onClick: () => onNavigateTab('fahrgemeinschaft'),
              },
            };

            const meta = cardMeta[cardId];

            return (
              <div
                key={cardId}
                data-design-id={`quick-card-${cardId}`}
                role="button"
                tabIndex={0}
                onClick={meta.onClick}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    meta.onClick();
                  }
                }}
                className={`p-4 sm:p-5 rounded-3xl ${baseCardSurface} ${
                  cardSwatch ? '' : meta.hoverBorder
                } hover:shadow-lg transition-all text-left group flex flex-col justify-between relative overflow-hidden cursor-pointer`}
              >
                <div>
                  <div
                    className={`w-12 h-12 rounded-2xl border flex items-center justify-center font-bold mb-3.5 group-hover:scale-110 transition-transform shadow-xs ${meta.iconBoxClass}`}
                  >
                    {meta.icon}
                  </div>
                  <strong
                    className={`text-base font-black block transition-colors ${
                      isDark ? 'text-white' : 'text-slate-900'
                    } ${meta.titleHover}`}
                  >
                    {meta.title}
                  </strong>
                  <div
                    className={`text-xs mt-1 leading-snug ${
                      isDark ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {meta.subtitle}
                  </div>
                </div>
                <div
                  className={`mt-4 pt-2.5 border-t flex items-center justify-between text-xs font-extrabold ${
                    isDark ? 'border-slate-700' : 'border-slate-100'
                  } ${meta.footerClass}`}
                >
                  <span>{meta.footerText}</span>
                  <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Digital Notice Board (Digitale Info-Tafel der Mannschaft mit nächstem Spiel & nächstem Training) */}
      <div className="bg-white border border-slate-300 rounded-3xl p-5 sm:p-7 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600 shadow-xs">
              <Megaphone className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-slate-900 tracking-tight">
                  Digitale Info-Tafel der Mannschaft
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-red-600 text-white font-black uppercase">
                  Live Aushang
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Nächstes Spiel, nächstes Training und offizielle Bekanntmachungen des Trainerteams
              </p>
            </div>
          </div>

          {canPostInfo ? (
            <button
              onClick={() => onOpenNotifyModal?.()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs shadow-xs transition-all active:scale-95 self-start sm:self-auto"
              title="Änderung oder Mitteilung per Push-Nachricht, WhatsApp oder E-Mail senden"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Änderung / Nachricht senden</span>
            </button>
          ) : (
            <span className="text-xs font-semibold text-slate-500">
              Aushänge von Trainerteam &amp; Verein
            </span>
          )}
        </div>

        {/* Standby Mobile & Desktop Monitor Push Activation Bar */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/90 px-3.5 py-3 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                  webPushStatus === 'subscribed'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                    : 'bg-red-50 border-red-200 text-red-600'
                }`}
              >
                <BellRing className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black text-slate-900">
                    Handy- &amp; Desktop-Push (Standby-Display &amp; PC-Monitor)
                  </span>
                  {webPushStatus === 'subscribed' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-lg">
                      <Check className="w-3 h-3" />
                      <span>Auf diesem Gerät aktiv</span>
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                  {isMobileDevice() && webPushStatus === 'in-app-browser'
                    ? 'Bitte im normalen Browser (Safari / Chrome) öffnen — im WhatsApp-Browser sind Push-Nachrichten blockiert.'
                    : isMobileDevice() && webPushStatus === 'needs-ios-homescreen'
                    ? 'Auf dem iPhone zuerst in Safari über Teilen → „Zum Home-Bildschirm“ speichern, App von dort öffnen und Push erlauben.'
                    : webPushStatus === 'denied'
                    ? 'Benachrichtigungen sind im Browser blockiert — bitte in den Website-Einstellungen für diese Seite erlauben.'
                    : 'Sofortige Push-Nachricht auf Handy (auch Standby) & PC-Monitor bei Info-Tafel-Aushängen, neuen Team-Umfragen, Senden-Push sowie vor Spielen (4 Std.) & Training (3 Std.).'}
                  <span className="font-bold text-slate-800">
                    {' '}
                    · {webPushSubscribersCount} Gerät(e) verbunden
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isMobileDevice() && <PWAInstallButton variant="inline" />}

              {isMobileDevice() && webPushStatus === 'needs-ios-homescreen' && (
                <button
                  type="button"
                  onClick={() => setShowIosPushGuide(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-xs transition-all active:scale-95 whitespace-nowrap"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>iPhone-Anleitung (3 Schritte)</span>
                </button>
              )}

              {onActivateWebPush &&
                webPushStatus !== 'subscribed' &&
                webPushStatus !== 'needs-ios-homescreen' &&
                webPushStatus !== 'in-app-browser' &&
                webPushStatus !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={() => void onActivateWebPush()}
                    disabled={isActivatingWebPush}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black shadow-xs transition-all active:scale-95 disabled:opacity-60 whitespace-nowrap"
                  >
                    {isActivatingWebPush ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Bell className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isActivatingWebPush
                        ? 'Aktiviere...'
                        : isMobileDevice()
                        ? 'Handy-Push aktivieren'
                        : 'Desktop-Push aktivieren'}
                    </span>
                  </button>
                )}

              {canPostInfo && onSendTestWebPush && (
                <button
                  type="button"
                  onClick={() => void onSendTestWebPush()}
                  disabled={isSendingTestWebPush}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold transition-colors disabled:opacity-60 whitespace-nowrap"
                  title="Test-Push sofort an alle registrierten Handys & PCs senden"
                >
                  <Send className="w-3.5 h-3.5 text-red-600" />
                  <span>{isSendingTestWebPush ? 'Sende Test...' : 'Test-Push senden'}</span>
                </button>
              )}
            </div>
          </div>

          {canPostInfo && webPushDevices.length > 0 && (
            <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 mr-1">
                Verbundene Geräte (Handy &amp; PC):
              </span>
              {webPushDevices.slice(0, 12).map((dev) => (
                <span
                  key={dev.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-700"
                >
                  <Smartphone className="w-2.5 h-2.5 text-emerald-600" />
                  <span>
                    {dev.username} ({dev.platform})
                  </span>
                </span>
              ))}
            </div>
          )}

          <IosInstallGuideModal
            isOpen={showIosPushGuide}
            onClose={() => setShowIosPushGuide(false)}
          />
        </div>

        {/* NÄCHSTES SPIEL & NÄCHSTES TRAINING DIREKT AUF DER INFO-TAFEL */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-slate-500 block">
              📌 Wichtigste Termine auf der Info-Tafel:
            </span>
            {onSyncFussballDe && (
              <button
                type="button"
                onClick={onSyncFussballDe}
                disabled={isSyncingFussballDe}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900 transition-colors disabled:opacity-60"
                title="Spielplan automatisch mit fussball.de abgleichen"
              >
                <RefreshCw className={`w-3 h-3 ${isSyncingFussballDe ? 'animate-spin' : ''}`} />
                <span>{isSyncingFussballDe ? 'Aktualisiere...' : 'Aktuelle Woche · fussball.de'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 1. NÄCHSTES PFLICHTSPIEL AUF DER INFO-TAFEL */}
            {nextMatch ? (
              <div className="bg-gradient-to-br from-red-50/90 to-rose-50/50 border-2 border-red-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-red-600 text-white">
                      ⚽ Nächstes Pflichtspiel (fussball.de)
                    </span>
                    <span className="text-xs font-mono font-bold text-red-800">
                      {formatDateShort(nextMatch.date)} · {nextMatch.time} Uhr
                    </span>
                  </div>

                  <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                    {nextMatch.title}
                  </h3>

                  <div className="space-y-1.5 text-xs text-slate-700 font-medium">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-red-600 shrink-0" />
                      <span>
                        Anstoß: <strong>{nextMatch.time} Uhr</strong> · Treffpunkt:{' '}
                        <strong className="text-red-700">{nextMatch.meetingTime || '60 Min vor Anpfiff'}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-red-600 shrink-0" />
                      <span className="truncate">
                        {nextMatch.location}
                        {nextMatch.address && nextMatch.address !== nextMatch.location
                          ? ` · ${nextMatch.address}`
                          : ''}
                      </span>
                    </div>

                    {/* Hinweis Trainerteam & Treffpunkt/Ort Edit/Display on Digitale Info-Tafel */}
                    {isEditingMatchNote ? (
                      <div className="mt-2 bg-amber-50 border border-amber-300 rounded-xl p-3 space-y-2 text-xs shadow-xs animate-in fade-in duration-150">
                        <span className="font-extrabold text-amber-950 flex items-center gap-1.5">
                          <Edit2 className="w-3.5 h-3.5 text-amber-700" />
                          <span>Treffpunkt, Ort &amp; Hinweis bearbeiten:</span>
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={matchMeetingTime}
                            onChange={(e) => setMatchMeetingTime(e.target.value)}
                            placeholder="Treffpunkt z.B. 17:30 Uhr (Kabine 1)"
                            className="w-full bg-white border border-amber-300 rounded-lg p-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 font-medium"
                          />
                          <input
                            type="text"
                            value={matchLocation}
                            onChange={(e) => setMatchLocation(e.target.value)}
                            placeholder="Ort / Sportplatz"
                            className="w-full bg-white border border-amber-300 rounded-lg p-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 font-medium"
                          />
                        </div>
                        <input
                          type="text"
                          value={matchAddress}
                          onChange={(e) => setMatchAddress(e.target.value)}
                          placeholder="Adresse (Straße, PLZ Ort)"
                          className="w-full bg-white border border-amber-300 rounded-lg p-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                        />
                        <textarea
                          rows={2}
                          value={matchNoteText}
                          onChange={(e) => setMatchNoteText(e.target.value)}
                          placeholder="z.B. Flutlicht-Pokalspiel! Treffpunkt 17:30 Uhr an Kabine 1."
                          className="w-full bg-white border border-amber-300 rounded-lg p-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                        />
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setIsEditingMatchNote(false)}
                            className="px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-lg transition-colors"
                          >
                            Abbrechen
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextNote = matchNoteText.trim();
                              const nextMeeting = matchMeetingTime.trim();
                              const nextLoc = matchLocation.trim() || nextMatch.location;
                              const nextAddr = matchAddress.trim();
                              const changed =
                                nextNote !== (nextMatch.notes || '').trim() ||
                                nextMeeting !== (nextMatch.meetingTime || '').trim() ||
                                nextLoc !== (nextMatch.location || '').trim() ||
                                nextAddr !== (nextMatch.address || '').trim();

                              if (onUpdateEvent) {
                                onUpdateEvent(nextMatch.id, {
                                  notes: nextNote,
                                  meetingTime: nextMeeting || undefined,
                                  location: nextLoc,
                                  address: nextAddr,
                                });
                              } else if (onUpdateEventNotes) {
                                onUpdateEventNotes(nextMatch.id, nextNote);
                              }

                              if (changed && onAddAnnouncement) {
                                const detailParts = [
                                  nextMeeting ? `Treffpunkt: ${nextMeeting}` : '',
                                  nextLoc ? `Ort: ${nextLoc}` : '',
                                  nextAddr ? `Adresse: ${nextAddr}` : '',
                                  nextNote ? `Hinweis: ${nextNote}` : '',
                                ].filter(Boolean);
                                onAddAnnouncement({
                                  title: `Spiel-Info aktualisiert: ${
                                    nextMatch.opponent ? `vs. ${nextMatch.opponent}` : nextMatch.title
                                  }`,
                                  date: new Date().toLocaleDateString('de-DE'),
                                  author: isAdmin ? 'Nihat Gökler (Trainer / Admin)' : currentPlayerName || 'Trainerteam',
                                  badge: 'Spieltag',
                                  content:
                                    detailParts.join('\n') ||
                                    'Die Angaben zum nächsten Spiel wurden auf der Digitalen Info-Tafel aktualisiert.',
                                  isPushNotification: true,
                                  targetType: 'all',
                                  targetGroup: 'alle',
                                  targetLabel: 'Alle Spieler & Eltern',
                                  targetTab: 'uebersicht',
                                  createdAtMs: Date.now(),
                                });
                              }
                              setIsEditingMatchNote(false);
                            }}
                            className="px-3.5 py-1 rounded-lg font-bold text-white bg-red-600 hover:bg-red-500 text-xs flex items-center gap-1 shadow-2xs transition-all active:scale-95"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Speichern ✓</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {nextMatch.notes ? (
                          <div className="p-2.5 bg-white/85 rounded-xl border border-red-200/80 text-[11px] text-slate-700 italic flex items-start justify-between gap-2 shadow-2xs">
                            <span className="leading-relaxed">"{nextMatch.notes}"</span>
                            {(isAdmin || userRole === 'trainer') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setMatchNoteText(nextMatch.notes || '');
                                  setMatchMeetingTime(nextMatch.meetingTime || '');
                                  setMatchLocation(nextMatch.location || '');
                                  setMatchAddress(nextMatch.address || '');
                                  setIsEditingMatchNote(true);
                                }}
                                className="shrink-0 p-1 rounded-md text-red-700 hover:bg-red-100 transition-colors"
                                title="Treffpunkt, Ort & Hinweis bearbeiten"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ) : (isAdmin || userRole === 'trainer') ? (
                          <button
                            type="button"
                            onClick={() => {
                              setMatchNoteText('');
                              setMatchMeetingTime(nextMatch.meetingTime || '');
                              setMatchLocation(nextMatch.location || '');
                              setMatchAddress(nextMatch.address || '');
                              setIsEditingMatchNote(true);
                            }}
                            className="text-[11px] font-bold text-red-700 hover:underline inline-flex items-center gap-1 pt-1"
                          >
                            <Plus className="w-3 h-3" />
                            <span>+ Treffpunkt, Ort oder Hinweis anpassen</span>
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-red-200/80 space-y-2">
                  {/* Live Rückmeldungen & Absagen (offline Spieler ausgeschlossen, aktive automatisch Dabei) */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                    <div className="flex items-center gap-2 font-bold">
                      <span className="text-emerald-700">
                        ✓ {nextMatchStats.dabeiCount} Dabei
                      </span>
                      <span className="text-rose-700">
                        ✗ {nextMatchStats.abgesagtList.length} Abgesagt
                      </span>
                    </div>
                    {nextMatchStats.abgesagtList.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {nextMatchStats.abgesagtList.slice(0, 3).map((a, idx) => (
                          <span
                            key={idx}
                            className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px]"
                            title={a.reason || 'Abgesagt'}
                          >
                            {a.playerName}{a.reason ? ` (${a.reason})` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {isReadOnlyGuest ? (
                      <button
                        type="button"
                        onClick={onOpenLogin}
                        className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 transition-colors"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Anmelden für Zu-/Absage</span>
                      </button>
                    ) : isRestrictedMember && selectablePlayers.length === 0 ? (
                      <span className="px-2.5 py-1.5 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 text-[11px] font-bold flex items-center gap-1">
                        <Lock className="w-3 h-3 shrink-0" />
                        <span>Kein Spieler verknüpft</span>
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (matchedCurrentPlayer) {
                              onUpdateRSVP(nextMatch.id, matchedCurrentPlayer.id, matchedCurrentPlayer.firstName, 'zugesagt');
                            } else {
                              openQuickRsvpModal(nextMatch, 'zugesagt');
                            }
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                            myMatchRsvp === 'zugesagt'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300'
                          }`}
                        >
                          Dabei ✓
                        </button>
                        <button
                          type="button"
                          onClick={() => openQuickRsvpModal(nextMatch, 'abgesagt')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                            myMatchRsvp === 'abgesagt'
                              ? 'bg-rose-600 text-white'
                              : 'bg-white hover:bg-rose-50 text-rose-800 border border-rose-300'
                          }`}
                        >
                          Fehle / Absagen ✗
                        </button>
                      </div>
                    )}

                    <button
                      onClick={() => onNavigateTab('fahrgemeinschaft')}
                      className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
                    >
                      <Car className="w-3.5 h-3.5" />
                      <span>Fahrgemeinschaften</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-3xl text-xs text-slate-500">
                Kein anstehendes Spiel eingetragen.
              </div>
            )}

            {/* 2. NÄCHSTES TRAINING AUF DER INFO-TAFEL */}
            {nextTraining ? (
              <div className="bg-gradient-to-br from-emerald-50/90 to-teal-50/50 border-2 border-emerald-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-600 text-white">
                      🏃 Nächstes Training
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-800">
                      {formatDateShort(nextTraining.date)} · {nextTraining.time} Uhr
                    </span>
                  </div>

                  <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                    {nextTraining.title}
                  </h3>

                  <div className="space-y-1.5 text-xs text-slate-700 font-medium">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Trainingszeit: <strong>{nextTraining.time} – {nextTraining.endTime || '20:00'} Uhr</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="truncate">{nextTraining.location} (Kunstrasen)</span>
                    </div>

                    {/* Hinweis Trainer Inline Edit/Display */}
                    {isEditingTrainingNote ? (
                      <div className="mt-2 bg-emerald-50 border border-emerald-300 rounded-xl p-3 space-y-2 text-xs shadow-xs animate-in fade-in duration-150">
                        <span className="font-extrabold text-emerald-950 flex items-center gap-1.5">
                          <Edit2 className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Hinweis Trainer bearbeiten:</span>
                        </span>
                        <textarea
                          rows={2}
                          value={trainingNoteText}
                          onChange={(e) => setTrainingNoteText(e.target.value)}
                          placeholder="z.B. Trainingsschwerpunkt, Leibchenwäsche, Treffpunkt..."
                          className="w-full bg-white border border-emerald-300 rounded-lg p-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                        />
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setIsEditingTrainingNote(false)}
                            className="px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-lg transition-colors"
                          >
                            Abbrechen
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextNote = trainingNoteText.trim();
                              const changed = nextNote !== (nextTraining.notes || '').trim();
                              if (onUpdateEvent) {
                                onUpdateEvent(nextTraining.id, {
                                  notes: nextNote,
                                });
                              } else if (onUpdateEventNotes) {
                                onUpdateEventNotes(nextTraining.id, nextNote);
                              }
                              if (changed && onAddAnnouncement) {
                                onAddAnnouncement({
                                  title: `Trainings-Hinweis aktualisiert (${formatDateShort(nextTraining.date)} · ${nextTraining.time} Uhr)`,
                                  date: new Date().toLocaleDateString('de-DE'),
                                  author: isAdmin ? 'Nihat Gökler (Trainer / Admin)' : currentPlayerName || 'Trainerteam',
                                  badge: 'Training',
                                  content:
                                    nextNote ||
                                    'Der Hinweis für das nächste Training wurde auf der Digitalen Info-Tafel aktualisiert.',
                                  isPushNotification: true,
                                  targetType: 'all',
                                  targetGroup: 'alle',
                                  targetLabel: 'Alle Spieler & Eltern',
                                  targetTab: 'uebersicht',
                                  createdAtMs: Date.now(),
                                });
                              }
                              setIsEditingTrainingNote(false);
                            }}
                            className="px-3.5 py-1 rounded-lg font-bold text-white bg-red-600 hover:bg-red-500 text-xs flex items-center gap-1 shadow-2xs transition-all active:scale-95"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Speichern ✓</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="p-2.5 bg-white/85 rounded-xl border border-emerald-200/80 text-[11px] text-slate-700 flex items-start justify-between gap-2 shadow-2xs">
                          <div>
                            {nextTraining.notes ? (
                              <span className="italic leading-relaxed">"{nextTraining.notes}"</span>
                            ) : (
                              <span>
                                Treffpunkt: <strong>18:15 Uhr an der Umkleidekabine</strong>. Bitte Schienbeinschoner & Trinkflasche mitbringen!
                              </span>
                            )}
                          </div>
                          {(isAdmin || userRole === 'trainer') && (
                            <button
                              type="button"
                              onClick={() => {
                                setTrainingNoteText(nextTraining.notes || '');
                                setIsEditingTrainingNote(true);
                              }}
                              className="shrink-0 p-1 rounded-md text-emerald-700 hover:bg-emerald-100 transition-colors"
                              title="Hinweis Trainer bearbeiten"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-emerald-200/80 space-y-2">
                  {/* Live Trainings-Rückmeldungen & Absagen (offline Spieler ausgeschlossen, aktive automatisch Dabei) */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                    <div className="flex items-center gap-2 font-bold">
                      <span className="text-emerald-700">
                        ✓ {nextTrainingStats.dabeiCount} Dabei
                      </span>
                      <span className="text-rose-700">
                        ✗ {nextTrainingStats.abgesagtList.length} Abgesagt
                      </span>
                    </div>
                    {nextTrainingStats.abgesagtList.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {nextTrainingStats.abgesagtList.slice(0, 3).map((a, idx) => (
                          <span
                            key={idx}
                            className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px]"
                            title={a.reason || 'Abgesagt'}
                          >
                            {a.playerName}{a.reason ? ` (${a.reason})` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {isReadOnlyGuest ? (
                      <button
                        type="button"
                        onClick={onOpenLogin}
                        className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 transition-colors"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Anmelden für Zu-/Absage</span>
                      </button>
                    ) : isRestrictedMember && selectablePlayers.length === 0 ? (
                      <span className="px-2.5 py-1.5 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 text-[11px] font-bold flex items-center gap-1">
                        <Lock className="w-3 h-3 shrink-0" />
                        <span>Kein Spieler verknüpft</span>
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (matchedCurrentPlayer) {
                              onUpdateRSVP(nextTraining.id, matchedCurrentPlayer.id, matchedCurrentPlayer.firstName, 'zugesagt');
                            } else {
                              openQuickRsvpModal(nextTraining, 'zugesagt');
                            }
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-xs ${
                            myTrainingRsvp === 'zugesagt'
                              ? 'bg-emerald-700 text-white ring-2 ring-emerald-300'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          }`}
                        >
                          Beim Training dabei ✓
                        </button>
                        <button
                          type="button"
                          disabled={nextTrainingCutoffLocked}
                          onClick={() => {
                            if (nextTrainingCutoffLocked) return;
                            openQuickRsvpModal(nextTraining, 'abgesagt');
                          }}
                          title={
                            nextTrainingCutoffLocked
                              ? `Absage-Frist abgelaufen (mind. ${absageCutoffHours} Std. vor Training)`
                              : 'Zu-/Absage & Grund auswählen'
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 ${
                            nextTrainingCutoffLocked
                              ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                              : myTrainingRsvp === 'abgesagt'
                              ? 'bg-rose-600 text-white'
                              : 'bg-white hover:bg-rose-50 text-rose-800 border border-rose-300'
                          }`}
                        >
                          {nextTrainingCutoffLocked && <Lock className="w-3 h-3" />}
                          <span>
                            {nextTrainingCutoffLocked ? `Frist (${absageCutoffHours}h) abgelaufen` : 'Training absagen'}
                          </span>
                        </button>
                      </div>
                    )}

                    <button
                      onClick={() => onNavigateTab('kalender')}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
                    >
                      Kalender öffnen
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-3xl text-xs text-slate-500">
                Kein Training eingetragen.
              </div>
            )}
          </div>
        </div>


        {/* Aushänge, Team-Umfrage & Besucher Switcher Header */}
        <div ref={infoSectionRef} className="pt-2 border-t border-slate-200 mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setActiveInfoSection('aushange')}
                className={`px-5 py-3 rounded-2xl text-sm font-black transition-all flex items-center justify-center gap-2.5 active:scale-95 flex-1 sm:flex-initial ${
                  activeInfoSection === 'aushange'
                    ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white border-2 border-red-700 shadow-md ring-2 ring-red-200'
                    : 'bg-red-50 hover:bg-red-100 text-red-900 border-2 border-red-300 shadow-sm'
                }`}
              >
                <Megaphone className="w-4 h-4 shrink-0" />
                <span>Aushänge &amp; Mitteilungen</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-black tabular-nums ${
                    activeInfoSection === 'aushange'
                      ? 'bg-white text-red-700'
                      : 'bg-red-600 text-white'
                  }`}
                >
                  {visibleAnnouncements.length}
                </span>
              </button>

              <button
                type="button"
                onPointerEnter={(e) => openUmfrageOnHover(e.pointerType)}
                onPointerLeave={(e) => scheduleUmfrageHoverClose(e.pointerType)}
                onClick={() => setActiveInfoSection('umfrage')}
                className={`px-5 py-3 rounded-2xl text-sm font-black transition-all flex items-center justify-center gap-2.5 active:scale-95 flex-1 sm:flex-initial ${
                  activeInfoSection === 'umfrage'
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-2 border-indigo-700 shadow-md ring-2 ring-indigo-200'
                    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border-2 border-indigo-300 shadow-sm'
                }`}
              >
                <Vote className="w-4 h-4 shrink-0" />
                <span>Team-Umfrage</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-black tabular-nums ${
                    activeInfoSection === 'umfrage'
                      ? 'bg-white text-indigo-700'
                      : 'bg-indigo-600 text-white'
                  }`}
                >
                  {polls.length} aktiv
                </span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveInfoSection('besucher');
                    onRefreshVisitors?.();
                  }}
                  className={`px-5 py-3 rounded-2xl text-sm font-black transition-all flex items-center justify-center gap-2.5 active:scale-95 flex-1 sm:flex-initial ${
                    activeInfoSection === 'besucher'
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-2 border-emerald-700 shadow-md ring-2 ring-emerald-200'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-2 border-emerald-300 shadow-sm'
                  }`}
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>Besucher</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-black tabular-nums ${
                      activeInfoSection === 'besucher'
                        ? 'bg-white text-emerald-800'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {visitorAnalytics.todayVisitors.length} heute
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setActiveInfoSection((prev) => (prev === 'mitglieder' ? 'aushange' : 'mitglieder'))
                }
                className={`px-5 py-3 rounded-2xl text-sm font-black transition-all flex items-center justify-center gap-2.5 active:scale-95 flex-1 sm:flex-initial ${
                  activeInfoSection === 'mitglieder'
                    ? 'bg-gradient-to-r from-sky-600 to-blue-600 text-white border-2 border-sky-700 shadow-md ring-2 ring-sky-200'
                    : 'bg-sky-50 hover:bg-sky-100 text-sky-900 border-2 border-sky-300 shadow-sm'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                <span>Mitglieder</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-black tabular-nums ${
                    activeInfoSection === 'mitglieder'
                      ? 'bg-white text-sky-800'
                      : 'bg-sky-600 text-white'
                  }`}
                >
                  {memberCategoryCounts.total}
                </span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform ${
                    activeInfoSection === 'mitglieder' ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {activeInfoSection === 'aushange' && canPostInfo && (
                <button
                  type="button"
                  onClick={() => onOpenNotifyModal?.()}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Neuer Aushang / Senden</span>
                </button>
              )}

              {activeInfoSection === 'umfrage' && canPostInfo && (
                <button
                  type="button"
                  onPointerEnter={(e) => {
                    if (isUmfrageHoverOpen && e.pointerType !== 'touch') {
                      cancelUmfrageHoverClose();
                    }
                  }}
                  onPointerLeave={(e) => {
                    if (isUmfrageHoverOpen && e.pointerType !== 'touch') {
                      scheduleUmfrageHoverClose(e.pointerType);
                    }
                  }}
                  onClick={() => {
                    setActiveInfoSection('umfrage');
                    setIsNewPollModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-300 text-red-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Neue Umfrage</span>
                </button>
              )}

              {isAdmin && activeInfoSection === 'besucher' && onRefreshVisitors && (
                <button
                  type="button"
                  onClick={() => onRefreshVisitors()}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Aktualisieren</span>
                </button>
              )}
            </div>
          </div>

          {/* VIEW 1: ANNOUNCEMENTS */}
          {activeInfoSection === 'aushange' && (
            <div className="space-y-3">
              {canPostInfo && onReorderAnnouncements && announcements.length > 1 && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <GripVertical className="w-3.5 h-3.5 text-slate-400" />
                    Reihenfolge ändern: Karten ziehen oder Pfeile (← / →) verwenden
                  </span>
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {visibleAnnouncements.length === 0 ? (
                <div className="col-span-full p-8 text-center bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-400">
                  Aktuell keine Mitteilungen auf der Digitalen Info-Tafel vorhanden.
                </div>
              ) : (
                visibleAnnouncements.map((ann, annIndex) => {
                  const isUrgent = ann.badge === 'Wichtig' || ann.badge === 'Spieltag';
                  const isConfirmingDelete = confirmDeleteAnnId === ann.id;
                  const canReorderThis = Boolean(
                    canPostInfo && onReorderAnnouncements && announcements.length > 1 && !isConfirmingDelete
                  );
                  const isBeingDragged = draggingAnnId === ann.id;
                  const isDropTarget = dragOverAnnId === ann.id && draggingAnnId !== ann.id;
                  return (
                    <div
                      key={ann.id}
                      draggable={canReorderThis}
                      onDragStart={(e) => {
                        if (!canReorderThis) return;
                        setDraggingAnnId(ann.id);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', ann.id);
                      }}
                      onDragOver={(e) => {
                        if (!canReorderThis || !draggingAnnId) return;
                        e.preventDefault();
                        if (dragOverAnnId !== ann.id) {
                          setDragOverAnnId(ann.id);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverAnnId === ann.id) setDragOverAnnId(null);
                      }}
                      onDrop={(e) => {
                        if (!canReorderThis) return;
                        e.preventDefault();
                        handleDropAnnouncement(ann.id);
                      }}
                      onDragEnd={() => {
                        setDraggingAnnId(null);
                        setDragOverAnnId(null);
                      }}
                      className={`p-4 rounded-2xl border transition-all flex flex-col justify-between ${
                        canReorderThis ? 'cursor-grab active:cursor-grabbing' : ''
                      } ${isBeingDragged ? 'opacity-50 scale-[0.98]' : ''} ${
                        isDropTarget
                          ? 'ring-2 ring-red-500 border-red-400 bg-red-50/70'
                          : isUrgent
                          ? 'bg-red-50/60 border-red-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {canReorderThis && (
                              <span
                                className="text-slate-400 hover:text-slate-600 inline-flex items-center"
                                title="Karte verschieben (Drag & Drop)"
                              >
                                <GripVertical className="w-3.5 h-3.5" />
                              </span>
                            )}
                            <span
                              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                                ann.badge === 'Wichtig'
                                  ? 'bg-red-600 text-white'
                                  : ann.badge === 'Spieltag'
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {ann.badge}
                            </span>
                            {ann.targetLabel && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                                An: {ann.targetLabel}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <span className="text-[11px] font-mono text-slate-500 font-bold mr-0.5 whitespace-nowrap">
                              {formatAnnouncementDateTime(ann.date, ann.createdAtMs)}
                            </span>
                            {canReorderThis && (
                              <>
                                <button
                                  type="button"
                                  disabled={annIndex === 0}
                                  onClick={() => handleMoveAnnouncement(annIndex, -1)}
                                  className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                                  title="Nach vorne verschieben"
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={annIndex === announcements.length - 1}
                                  onClick={() => handleMoveAnnouncement(annIndex, 1)}
                                  className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                                  title="Nach hinten verschieben"
                                >
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {canPostInfo && onEditAnnouncement && !isConfirmingDelete && (
                              <button
                                type="button"
                                onClick={() => onEditAnnouncement(ann)}
                                className="p-1 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                title="Push-Nachricht / Mitteilung bearbeiten"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canPostInfo && onDeleteAnnouncement && !isConfirmingDelete && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAnnId(ann.id)}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                title="Mitteilung von Info-Tafel löschen"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {isConfirmingDelete && onDeleteAnnouncement && (
                          <div className="mb-2.5 p-2 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-rose-900">Mitteilung löschen?</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteAnnouncement(ann.id);
                                  setConfirmDeleteAnnId(null);
                                }}
                                className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold"
                              >
                                Ja
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAnnId(null)}
                                className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-600 font-bold"
                              >
                                Nein
                              </button>
                            </div>
                          </div>
                        )}

                        <h3 className="font-extrabold text-sm text-slate-900 mb-1">{ann.title}</h3>
                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                          {ann.content}
                        </p>
                      </div>

                      <div className="mt-3 pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>Autor: {ann.author}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          {(ann.targetInfoSection === 'umfrage' ||
                            Boolean(ann.targetPollId) ||
                            ann.id.startsWith('poll-push-')) && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveInfoSection('umfrage');
                                if (ann.targetPollId) {
                                  setHighlightedPollId(ann.targetPollId);
                                  window.setTimeout(() => {
                                    document
                                      .getElementById(`poll-card-${ann.targetPollId}`)
                                      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                  }, 80);
                                  window.setTimeout(() => {
                                    setHighlightedPollId((prev) =>
                                      prev === ann.targetPollId ? null : prev
                                    );
                                  }, 4500);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-black text-[10px] inline-flex items-center gap-1 shadow-xs transition-colors"
                            >
                              <Vote className="w-3 h-3" />
                              <span>Zur Umfrage</span>
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          )}
                          {ann.isPushNotification && (
                            <span className="flex items-center gap-1 text-red-600 font-bold">
                              <Bell className="w-3 h-3" />
                              <span>Push aktiv</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              </div>
            </div>
          )}

          {/* VIEW 2: TEAM-UMFRAGE (POLLS WINDOW) ON DIGITALE INFO-TAFEL */}
          {activeInfoSection === 'umfrage' && (
            <div
              onPointerEnter={(e) => {
                if (isUmfrageHoverOpen && e.pointerType !== 'touch') {
                  cancelUmfrageHoverClose();
                }
              }}
              onPointerLeave={(e) => {
                if (isUmfrageHoverOpen && e.pointerType !== 'touch' && !isNewPollModalOpen) {
                  scheduleUmfrageHoverClose(e.pointerType);
                }
              }}
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              {polls.length === 0 ? (
                <div className="col-span-full p-8 text-center bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-400">
                  Aktuell keine aktiven Team-Umfragen vorhanden.
                </div>
              ) : (
                polls.map((poll) => {
                  const cleanCurrentVoter = currentPlayerName.split(' (')[0].trim().toLowerCase();
                  const totalPollVotes = poll.totalVotes || poll.options.reduce((sum, o) => sum + o.votes, 0) || 1;
                  const myVotedOption = poll.options.find((opt) =>
                    opt.voterNames?.some(
                      (name) => name.split(' (')[0].trim().toLowerCase() === cleanCurrentVoter
                    )
                  );

                  return (
                    <div
                      key={poll.id}
                      id={`poll-card-${poll.id}`}
                      className={`p-4 rounded-2xl border bg-white flex flex-col justify-between space-y-3 transition-all ${
                        highlightedPollId === poll.id
                          ? 'border-indigo-500 ring-2 ring-indigo-300 shadow-lg bg-indigo-50/20'
                          : 'border-slate-300 shadow-xs'
                      }`}
                    >
                      <div>
                        {/* Poll Header: Category + Date + Delete */}
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-red-100 text-red-700 border border-red-200">
                            {poll.category || 'Team-Umfrage'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-slate-400 font-mono">
                              {poll.createdAt} · {poll.createdBy}
                            </span>
                            {canPostInfo && onDeletePoll && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDeletePollId((prev) =>
                                    prev === poll.id ? null : poll.id
                                  )
                                }
                                className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                title="Umfrage löschen"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {canPostInfo && onDeletePoll && confirmDeletePollId === poll.id && (
                          <div className="mb-2.5 flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-900">
                            <span>Diese Umfrage wirklich löschen?</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeletePoll(poll.id);
                                  setConfirmDeletePollId(null);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-black transition-colors"
                              >
                                Ja, löschen
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePollId(null)}
                                className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold transition-colors"
                              >
                                Nein
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Poll Question */}
                        <h3 className="font-black text-sm text-slate-900 leading-snug">
                          {poll.question}
                        </h3>

                        {myVotedOption && (
                          <div className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200 w-fit">
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>Deine Stimme: {myVotedOption.text} (Klick = rückgängig)</span>
                          </div>
                        )}
                      </div>

                      {/* Options List with Interactive Voting & Percent Bars */}
                      <div className="space-y-2 pt-1">
                        {poll.options.map((opt) => {
                          const pct = Math.round((opt.votes / totalPollVotes) * 100);
                          const isVotedByMe = opt.voterNames?.some(
                            (name) => name.split(' (')[0].trim().toLowerCase() === cleanCurrentVoter
                          );

                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                if (isReadOnlyGuest) {
                                  onOpenLogin();
                                  return;
                                }
                                if (onVotePoll) {
                                  onVotePoll(poll.id, opt.id, currentPlayerName);
                                }
                              }}
                              className={`w-full text-left p-2.5 rounded-xl border relative overflow-hidden transition-all group ${
                                isVotedByMe
                                  ? 'border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-400 shadow-2xs'
                                  : isReadOnlyGuest
                                  ? 'border-slate-200 bg-slate-50/70 cursor-pointer'
                                  : 'border-slate-200 hover:border-red-300 hover:bg-slate-50'
                              }`}
                              title={
                                isReadOnlyGuest
                                  ? 'Gast hat nur Lesezugriff — Zum Abstimmen bitte einloggen'
                                  : isVotedByMe
                                  ? `Erneut klicken um "${opt.text}" rückgängig zu machen`
                                  : `Klicken um für "${opt.text}" abzustimmen`
                              }
                            >
                              {/* Background Percentage Progress Fill */}
                              <div
                                className={`absolute left-0 top-0 bottom-0 transition-all duration-500 pointer-events-none ${
                                  isVotedByMe ? 'bg-emerald-200/50' : 'bg-red-100/40 group-hover:bg-red-200/50'
                                }`}
                                style={{ width: `${pct}%` }}
                              />

                              {/* Text & Vote Stats */}
                              <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                                <span className={`font-bold flex items-center gap-1.5 ${isVotedByMe ? 'text-emerald-950 font-black' : 'text-slate-800'}`}>
                                  {isVotedByMe && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                                  <span>{opt.text}</span>
                                </span>
                                <span className="font-mono font-bold text-[11px] text-slate-600 shrink-0">
                                  {opt.votes} ({pct}%)
                                </span>
                              </div>

                              {/* Voter names chip summary */}
                              {opt.voterNames && opt.voterNames.length > 0 && (
                                <div className="relative z-10 text-[10px] text-slate-500 mt-1 truncate">
                                  {opt.voterNames.join(', ')}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Footer total count */}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-medium">
                        <span>Gesamt: {poll.options.reduce((sum, o) => sum + o.votes, 0)} Stimmen</span>
                        {isReadOnlyGuest ? (
                          <button
                            type="button"
                            onClick={onOpenLogin}
                            className="text-amber-800 font-bold hover:underline inline-flex items-center gap-1"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Login zum Abstimmen</span>
                          </button>
                        ) : (
                          <span>Klick = Abstimmen · Erneut = rückgängig</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* VIEW 3: BESUCHER-STATISTIK (NUR ADMIN: HEUTE, WOCHE, GERÄTEDATEN & TÄGLICHE BESUCHER-GRAFIK) */}
          {isAdmin && activeInfoSection === 'besucher' && (
            <div className="space-y-4">
              {/* 4 Interactive KPI Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setBesucherFocus((f) => (f === 'heute' ? 'alle' : 'heute'))}
                  className={`p-3.5 rounded-2xl text-left transition-all border ${
                    besucherFocus === 'heute'
                      ? 'bg-red-50/70 border-red-400 ring-2 ring-red-200'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                      Heute Besucher
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-black text-slate-900 tabular-nums">
                      {visitorAnalytics.todayVisitors.length}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      Geräte · {visitorAnalytics.todayTotalVisits} Aufrufe
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setBesucherFocus('alle')}
                  className="p-3.5 rounded-2xl text-left transition-all border bg-slate-50 hover:bg-slate-100 border-slate-200"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                      Diese Woche (7 Tage)
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-black text-slate-900 tabular-nums">
                      {visitorAnalytics.weekTotalVisits}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      Aufrufe · {visitorAnalytics.weeklyDevices.length} Computer
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setBesucherFocus((f) => (f === 'online' ? 'alle' : 'online'))}
                  className={`p-3.5 rounded-2xl text-left transition-all border ${
                    besucherFocus === 'online'
                      ? 'bg-emerald-100 border-emerald-500 ring-2 ring-emerald-300 shadow-xs'
                      : 'bg-emerald-50/70 hover:bg-emerald-100/80 border-emerald-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 block">
                      Gerade Online
                    </span>
                    <ChevronRight
                      className={`w-4 h-4 text-emerald-700 transition-transform ${
                        besucherFocus === 'online' ? 'rotate-90' : ''
                      }`}
                    />
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-black text-emerald-700 tabular-nums">
                      {visitorOnlineViewers.length}
                    </span>
                    <span className="text-[11px] font-bold text-emerald-700 truncate">
                      {visitorOnlineViewers.length === 1 ? 'aktive Sitzung' : 'aktive Sitzungen'}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setBesucherFocus((f) => (f === 'bericht' ? 'alle' : 'bericht'))}
                  className={`p-3.5 rounded-2xl text-left transition-all border ${
                    besucherFocus === 'bericht'
                      ? 'bg-indigo-50 border-indigo-400 ring-2 ring-indigo-200'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                      Seiten-Bericht
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  {visitorAnalytics.weeklyDevices[0] ? (
                    <div className="mt-1">
                      <span className="text-sm font-black text-slate-900 block truncate">
                        Top: {visitorAnalytics.weeklyDevices[0].displayName}
                      </span>
                      <span className="text-[11px] font-bold text-red-700 tabular-nums">
                        {visitorAnalytics.weeklyDevices[0].totalVisits}× Woche · {visitorAnalytics.pageViewReport.length} Berichte
                      </span>
                    </div>
                  ) : (
                    <span className="mt-1 text-xs font-bold text-slate-400 block">Seitenverlauf ansehen</span>
                  )}
                </button>
              </div>

              {/* Section Focus Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[
                  { id: 'alle' as const, label: 'Alle Ansichten' },
                  { id: 'online' as const, label: `Gerade Online (${visitorOnlineViewers.length})` },
                  { id: 'heute' as const, label: `Heute Besucher (${visitorAnalytics.todayVisitors.length})` },
                  { id: 'bericht' as const, label: `Seiten-Bericht (${visitorAnalytics.pageViewReport.length})` },
                ].map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setBesucherFocus(pill.id)}
                    className={`px-3 py-1.5 rounded-xl font-bold transition-colors ${
                      besucherFocus === pill.id
                        ? pill.id === 'online'
                          ? 'bg-emerald-700 text-white'
                          : pill.id === 'bericht'
                          ? 'bg-indigo-700 text-white'
                          : 'bg-slate-900 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              {/* Live Online Users Panel (geöffnet bei Klick auf "Gerade Online >") */}
              {besucherFocus === 'online' && (
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-300 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 pb-2.5">
                    <div className="flex items-center gap-2">
                      <Eye className="w-4 h-4 text-emerald-700" />
                      <h3 className="text-xs font-black uppercase tracking-wider text-emerald-950">
                        Gerade Online · Alle aktiven Sitzungen ({visitorOnlineViewers.length})
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBesucherFocus('alle')}
                      className="text-[11px] font-bold text-emerald-800 hover:text-emerald-950 px-2.5 py-1 rounded-lg bg-white border border-emerald-200"
                    >
                      Alle Ansichten zeigen
                    </button>
                  </div>

                  {visitorOnlineViewers.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3 text-center">
                      Aktuell keine aktiven Sitzungen erkannt.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {visitorOnlineViewers.map((member, idx) => {
                        const isSelf = currentSessionId
                          ? member.sessionId === currentSessionId
                          : idx === 0;
                        const diffSec = Math.max(0, Math.floor((Date.now() - member.lastSeenMs) / 1000));
                        const statusText =
                          isSelf || diffSec < 35
                            ? 'Gerade aktiv'
                            : `vor ${Math.max(1, Math.floor(diffSec / 60))} Min.`;
                        const roleLabel = formatVisitorRoleLabel(member.role);

                        return (
                          <div
                            key={member.sessionId}
                            className="p-3 rounded-xl bg-white border border-emerald-200 flex items-center justify-between gap-2 text-xs shadow-2xs"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                <strong className="font-black text-slate-900 truncate">
                                  {member.name}
                                </strong>
                                {isSelf && (
                                  <span className="text-[10px] font-black text-emerald-700">
                                    (Du)
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] font-semibold text-slate-600 block pl-3.5">
                                {roleLabel}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono tabular-nums font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg shrink-0">
                              {statusText}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Daily Visitor Count Bar Chart (Letzte 7 Tage) */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                      Tägliche Besucheranzahl (Letzte 7 Tage)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Erfasste Computer &amp; Mobilgeräte pro Tag sowie gesamte Seitenaufrufe
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] font-bold text-slate-600">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-red-600 inline-block" />
                      <span>Heute</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-700 inline-block" />
                      <span>Letzte Tage</span>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4 px-1">
                  {visitorAnalytics.dailyStats.map((day) => {
                    const barHeightPct =
                      day.uniqueDevices > 0
                        ? Math.max(16, Math.round((day.uniqueDevices / visitorAnalytics.maxDailyUnique) * 100))
                        : 6;
                    return (
                      <div key={day.date} className="flex flex-col items-center justify-end h-full gap-1.5">
                        <div className="text-center leading-tight">
                          <span
                            className={`text-xs font-black tabular-nums block ${
                              day.isToday ? 'text-red-700' : 'text-slate-800'
                            }`}
                          >
                            {day.uniqueDevices}
                          </span>
                          <span className="text-[9px] font-semibold text-slate-400 tabular-nums block">
                            {day.totalVisits}×
                          </span>
                        </div>

                        <div className="w-full max-w-[44px] flex-1 flex items-end justify-center bg-slate-200/60 rounded-xl p-1">
                          <div
                            className={`w-full rounded-lg transition-all duration-300 ${
                              day.uniqueDevices === 0
                                ? 'bg-slate-300'
                                : day.isToday
                                ? 'bg-red-600'
                                : 'bg-slate-700'
                            }`}
                            style={{ height: `${barHeightPct}%` }}
                            title={`${day.weekdayShort} ${day.dateShort}: ${day.uniqueDevices} Besucher (${day.totalVisits} Aufrufe)`}
                          />
                        </div>

                        <div className="text-center leading-tight">
                          <span
                            className={`text-[10px] font-extrabold block ${
                              day.isToday ? 'text-red-700' : 'text-slate-700'
                            }`}
                          >
                            {day.isToday ? 'Heute' : day.weekdayShort}
                          </span>
                          <span className="text-[9px] font-mono text-slate-400 tabular-nums block">
                            {day.dateShort}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Filter Bar: Alle vs Mit Account vs Nur Gäste */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setVisitorFilter('all')}
                    className={`px-3 py-1.5 rounded-xl font-bold transition-colors ${
                      visitorFilter === 'all'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    Alle Besucher
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisitorFilter('accounts')}
                    className={`px-3 py-1.5 rounded-xl font-bold transition-colors ${
                      visitorFilter === 'accounts'
                        ? 'bg-sky-700 text-white'
                        : 'bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200'
                    }`}
                  >
                    Nur Accounts ({visitorAnalytics.accountSummaries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisitorFilter('guests')}
                    className={`px-3 py-1.5 rounded-xl font-bold transition-colors ${
                      visitorFilter === 'guests'
                        ? 'bg-amber-600 text-white'
                        : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200'
                    }`}
                  >
                    Nur Gäste
                  </button>
                </div>

                {memberAccounts.length > 0 && (
                  <span className="text-[11px] font-bold text-slate-500">
                    Freigegebene Spieler/Eltern-Logins:{' '}
                    <strong className="text-slate-900">
                      {memberAccounts.filter((a) => a.status === 'approved').length}/{memberAccounts.length}
                    </strong>
                  </span>
                )}
              </div>

              {/* 2-Column Lists: Heute auf der Seite & Seiten-Bericht (Besuchte Bereiche & Verlauf) */}
              {(besucherFocus === 'alle' || besucherFocus === 'heute' || besucherFocus === 'bericht') && (
              <div className={`grid grid-cols-1 ${besucherFocus === 'alle' ? 'lg:grid-cols-2' : ''} gap-4`}>
                {/* Heute auf der Seite */}
                {(besucherFocus === 'alle' || besucherFocus === 'heute') && (
                <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                      Heute auf der Seite ({
                        visitorAnalytics.todayVisitors.filter((v) =>
                          visitorFilter === 'all'
                            ? true
                            : visitorFilter === 'accounts'
                            ? (v.role && v.role !== 'guest') || Boolean(v.accountId)
                            : v.role === 'guest' && !v.accountId
                        ).length
                      })
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {new Date(`${todayIso}T12:00:00`).toLocaleDateString('de-DE', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                      })}
                    </span>
                  </div>

                  {visitorAnalytics.todayVisitors.filter((v) =>
                    visitorFilter === 'all'
                      ? true
                      : visitorFilter === 'accounts'
                      ? (v.role && v.role !== 'guest') || Boolean(v.accountId)
                      : v.role === 'guest' && !v.accountId
                  ).length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">
                      Heute noch keine passenden Computer-/Handy-Besuche protokolliert.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                      {visitorAnalytics.todayVisitors
                        .filter((v) =>
                          visitorFilter === 'all'
                            ? true
                            : visitorFilter === 'accounts'
                            ? (v.role && v.role !== 'guest') || Boolean(v.accountId)
                            : v.role === 'guest' && !v.accountId
                        )
                        .map((v) => {
                          const isMobile = /handy|iphone|ipad|tablet|android/i.test(v.platform || '');
                          const lastTime = new Date(v.lastVisitMs).toLocaleTimeString('de-DE', {
                            hour: '2-digit',
                            minute: '2-digit',
                          });
                          const firstTime = new Date(v.firstVisitMs).toLocaleTimeString('de-DE', {
                            hour: '2-digit',
                            minute: '2-digit',
                          });
                          const isOnlineNow = activeOnlineViewers.some(
                            (m) => m.name.toLowerCase().trim() === (v.displayName || '').toLowerCase().trim()
                          );
                          const roleLabel = formatVisitorRoleLabel(v.role, v.accountType);
                          const clockList = (v.visitTimes || []).slice(-5).map((ms) =>
                            new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
                          );
                          const uniqueNavPages = Array.from(
                            new Set((v.visitedPages || []).map((p) => p.page).filter(Boolean))
                          );
                          const actions = v.recordedActions || [];

                          return (
                            <div
                              key={v.id}
                              className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-600 shrink-0 mt-0.5">
                                    {isMobile ? <Smartphone className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <strong className="text-slate-900 font-extrabold truncate">
                                        {v.displayName}
                                      </strong>
                                      <span
                                        className={`px-1.5 py-0.2 rounded text-[10px] font-bold uppercase ${
                                          v.role && v.role !== 'guest'
                                            ? 'bg-sky-100 text-sky-800'
                                            : 'bg-slate-200 text-slate-700'
                                        }`}
                                      >
                                        {roleLabel}
                                      </span>
                                      {isOnlineNow && (
                                        <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                          Online
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[11px] text-slate-500 block truncate mt-0.5">
                                      {v.deviceSummary}
                                    </span>
                                    {v.locationLabel && (
                                      <span className="text-[10px] text-sky-700 font-semibold flex items-center gap-1 mt-0.5 truncate">
                                        <MapPin className="w-3 h-3 shrink-0" />
                                        <span className="truncate">Standort: {v.locationLabel}</span>
                                      </span>
                                    )}
                                    <span className="text-[10px] text-slate-400 font-mono tabular-nums block mt-0.5">
                                      Erster Besuch: {firstTime} Uhr · Zuletzt: {lastTime} Uhr
                                      {clockList.length > 1 ? ` · (${clockList.join(', ')})` : ''}
                                    </span>
                                  </div>
                                </div>

                                <span className="px-2 py-1 rounded-lg bg-red-50 border border-red-200 text-red-800 font-black font-mono text-[11px] tabular-nums shrink-0">
                                  {v.visitCount}× heute
                                </span>
                              </div>

                              {uniqueNavPages.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1 text-[10px] pt-1 border-t border-slate-200/70">
                                  <span className="font-bold text-slate-500">Seiten:</span>
                                  {uniqueNavPages.slice(0, 6).map((pg) => (
                                    <span
                                      key={pg}
                                      className="px-1.5 py-0.2 rounded bg-white border border-slate-200 text-slate-700 font-semibold"
                                    >
                                      {pg}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {actions.length > 0 && (
                                <div className="text-[10px] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1 space-y-0.5">
                                  <span className="font-black block">Einträge heute:</span>
                                  {actions.slice(-3).reverse().map((act) => (
                                    <div key={act.id} className="truncate">
                                      • <strong>{act.area}:</strong> {act.summary}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
                )}

                {/* Seiten-Bericht · Besuchte Bereiche & Verlauf (im gleichen Bereich wie Heute auf der Seite) */}
                {(besucherFocus === 'alle' || besucherFocus === 'bericht') && (
                <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5 min-w-0">
                      <Navigation className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                      <span className="truncate">Seiten-Bericht · Besuchte Bereiche &amp; Verlauf</span>
                    </h3>
                    <span className="text-[11px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-lg tabular-nums shrink-0">
                      {
                        visitorAnalytics.pageViewReport.filter((r) =>
                          visitorFilter === 'all'
                            ? true
                            : visitorFilter === 'accounts'
                            ? (r.role && r.role !== 'guest') || Boolean(r.accountId)
                            : r.role === 'guest' && !r.accountId
                        ).length
                      }{' '}
                      Einträge
                    </span>
                  </div>

                  {visitorAnalytics.pageViewReport.filter((r) =>
                    visitorFilter === 'all'
                      ? true
                      : visitorFilter === 'accounts'
                      ? (r.role && r.role !== 'guest') || Boolean(r.accountId)
                      : r.role === 'guest' && !r.accountId
                  ).length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">
                      Noch keine Seitenaufrufe für den Bericht aufgezeichnet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                      {visitorAnalytics.pageViewReport
                        .filter((r) =>
                          visitorFilter === 'all'
                            ? true
                            : visitorFilter === 'accounts'
                            ? (r.role && r.role !== 'guest') || Boolean(r.accountId)
                            : r.role === 'guest' && !r.accountId
                        )
                        .map((row) => {
                          const roleLabel = formatVisitorRoleLabel(row.role, row.accountType);
                          const isMobile = /handy|iphone|ipad|tablet|android/i.test(row.platform || '');
                          const lastDate = new Date(row.lastVisitMs).toLocaleDateString('de-DE', {
                            day: '2-digit',
                            month: '2-digit',
                          });
                          const lastTime = new Date(row.lastVisitMs).toLocaleTimeString('de-DE', {
                            hour: '2-digit',
                            minute: '2-digit',
                          });

                          return (
                            <div
                              key={row.deviceId}
                              className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-2 min-w-0">
                                  <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-600 shrink-0 mt-0.5">
                                    {isMobile ? (
                                      <Smartphone className="w-4 h-4" />
                                    ) : (
                                      <Monitor className="w-4 h-4" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <strong className="text-slate-900 font-extrabold truncate">
                                        {row.displayName}
                                      </strong>
                                      <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 uppercase">
                                        {roleLabel}
                                      </span>
                                    </div>
                                    <span className="text-[11px] text-slate-500 block truncate mt-0.5">
                                      {row.deviceSummary}
                                      {row.locationLabel ? ` · Standort: ${row.locationLabel}` : ''}
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-mono tabular-nums block mt-0.5">
                                      Zuletzt: {lastDate} {lastTime} Uhr
                                    </span>
                                  </div>
                                </div>
                                <span className="px-2 py-1 rounded-lg bg-indigo-700 text-white font-mono font-black text-[10px] tabular-nums shrink-0">
                                  {row.totalPageViews}× Aufrufe
                                </span>
                              </div>

                              <div className="flex flex-wrap gap-1">
                                {row.pageCounts.map((pc) => (
                                  <span
                                    key={pc.page}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-800"
                                  >
                                    <span>{pc.page}</span>
                                    <span className="text-indigo-700 font-mono tabular-nums">
                                      {pc.count}×
                                    </span>
                                    <span className="text-[9px] text-slate-400 font-mono tabular-nums">
                                      ({new Date(pc.lastAtMs).toLocaleTimeString('de-DE', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })})
                                    </span>
                                  </span>
                                ))}
                              </div>

                              <div className="text-[10px] text-slate-500 flex flex-wrap items-center gap-1 pt-1 border-t border-slate-200/70">
                                <span className="font-bold text-slate-600">Verlauf:</span>
                                {row.recentTrail.map((step, sIdx) => (
                                  <span key={`${step.page}-${step.atMs}-${sIdx}`} className="inline-flex items-center gap-1">
                                    {sIdx > 0 && <span className="text-slate-300">·</span>}
                                    <span className="font-semibold text-slate-700">{step.page}</span>
                                    <span className="font-mono text-slate-400 tabular-nums">
                                      {new Date(step.atMs).toLocaleTimeString('de-DE', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
                )}
              </div>
              )}
            </div>
          )}

          {/* VIEW 4: MITGLIEDER DROPDOWN (ALLE MITGLIEDER MIT ROLLEN-FILTER & BEITRITTSDATUM) */}
          {activeInfoSection === 'mitglieder' && (
            <div className="bg-sky-50/70 border-2 border-sky-200 rounded-3xl p-4 sm:p-5 space-y-4 shadow-inner">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                    <Users className="w-4 h-4 text-sky-700 shrink-0" />
                    <span>Gesamte Mitglieder · TG Hilgen 04 C1</span>
                  </h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Alle Spieler, Eltern, Trainer und Kassenwarte mit Zugehörigkeitsdatum (ohne private Telefonnummern).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={memberSearchQuery}
                      onChange={(e) => setMemberSearchQuery(e.target.value)}
                      placeholder="Mitglied suchen..."
                      className="w-full bg-white border border-sky-200 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                    />
                  </div>
                </div>
              </div>

              {/* Filter Tabs: Alle, Login Freigegeben, Spieler, Eltern, Trainer, Kasse */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: 'alle', label: 'Alle', count: memberCategoryCounts.total },
                    { key: 'freigegeben', label: 'Login Freigegeben', count: memberCategoryCounts.freigegeben },
                    { key: 'spieler', label: 'Spieler', count: memberCategoryCounts.spieler },
                    { key: 'eltern', label: 'Eltern', count: memberCategoryCounts.eltern },
                    { key: 'trainer', label: 'Trainer', count: memberCategoryCounts.trainer },
                    { key: 'kasse', label: 'Kasse', count: memberCategoryCounts.kasse },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setMemberRoleFilter(tab.key)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                      memberRoleFilter === tab.key
                        ? tab.key === 'freigegeben'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'bg-sky-700 text-white shadow-xs'
                        : 'bg-white text-slate-700 hover:bg-sky-100 border border-sky-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-black tabular-nums ${
                        memberRoleFilter === tab.key
                          ? tab.key === 'freigegeben'
                            ? 'bg-white text-emerald-800'
                            : 'bg-white text-sky-800'
                          : tab.key === 'freigegeben'
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-sky-100 text-sky-900'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>

              {/* Members Dropdown List */}
              {filteredMembersDirectory.length === 0 ? (
                <div className="p-6 text-center bg-white rounded-2xl border border-sky-200 text-xs text-slate-500">
                  Keine Mitglieder in dieser Kategorie gefunden.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-96 overflow-y-auto pr-1">
                  {filteredMembersDirectory.map((member) => {
                    const badgeStyle =
                      member.category === 'Spieler'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : member.category === 'Eltern'
                        ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
                        : member.category === 'Trainer'
                        ? 'bg-red-100 text-red-800 border-red-200'
                        : 'bg-amber-100 text-amber-800 border-amber-200';
                    const initials = member.name
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((part) => part[0]?.toUpperCase() || '')
                      .join('');

                    return (
                      <div
                        key={member.id}
                        className="p-3 rounded-2xl bg-white border border-slate-200 hover:border-sky-300 transition-colors flex items-start gap-3 shadow-2xs"
                      >
                        <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 font-black text-xs flex items-center justify-center shrink-0">
                          {initials || 'TG'}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <strong className="text-xs sm:text-sm font-black text-slate-900 truncate">
                                {member.name}
                              </strong>
                              {member.playerId && (() => {
                                const mp = players.find((pl) => pl.id === member.playerId);
                                if (!mp) return null;
                                const pr = computePlayerCombinedPerformanceRating(mp, events);
                                return (
                                  <span
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] font-black text-amber-900 font-mono shrink-0"
                                    title="Gesamt-Ø Spiel & Training"
                                  >
                                    <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-400 shrink-0" />
                                    <span>{formatStarRatingValue(pr.rating)}</span>
                                  </span>
                                );
                              })()}
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase border shrink-0 ${badgeStyle}`}
                            >
                              {member.category}
                            </span>
                          </div>
                          {member.detailLabel && (
                            <div className="text-[11px] font-semibold text-slate-600 truncate">
                              {member.detailLabel}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500">
                              <Calendar className="w-3 h-3 text-sky-600 shrink-0" />
                              <span>{member.memberSinceLabel}</span>
                            </div>
                            {member.hasApprovedLogin && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black whitespace-nowrap">
                                Login Freigegeben ✓
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Training Sessions & Attendance Progress Section */}
      <div className="bg-white border border-slate-300 rounded-3xl p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <Activity className="w-5 h-5 text-emerald-600" />
              <span>Feste Trainingszeiten &amp; Trainingsbeteiligung</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {(activeClub.trainingSlots || []).length > 0
                ? `${activeClub.trainingSlots.map((s) => s.day).join(', ')} · Reguläres Mannschaftstraining`
                : 'Aktuell keine festen Trainingstage eingetragen'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {isAdmin && onOpenEditClubModal && (
              <button
                type="button"
                onClick={onOpenEditClubModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-slate-800 transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5 text-red-600" />
                <span>Zeiten bearbeiten</span>
              </button>
            )}
          </div>
        </div>

        {/* Regular Training Slots */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(activeClub.trainingSlots || []).map((slot) => (
            <div key={slot.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-700">{slot.day}</span>
                <span className="text-[10px] font-mono text-slate-500">{slot.frequency}</span>
              </div>
              <strong className="text-sm text-slate-900 block">{slot.time}</strong>
              <span className="text-[11px] text-slate-500 block">{slot.location}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Official League Table */}
      <div className="bg-white border border-slate-300 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <Trophy className="w-5 h-5 text-red-600" />
              <span>Offizielle Tabelle · {activeClub.league}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
              <span>
                {activeClub.district} · {activeClub.association} · Offizielle Tabelle von <strong>fussball.de</strong>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-black text-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                <span>Auto-Sync aktiv</span>
              </span>
              {standingsSyncedAt && (
                <span className="text-[11px] text-emerald-700 font-semibold">
                  · Live-Stand:{' '}
                  {new Date(standingsSyncedAt).toLocaleString('de-DE', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  Uhr
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {onSyncFussballDe && (
              <button
                type="button"
                onClick={onSyncFussballDe}
                disabled={isSyncingFussballDe}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-xs font-bold text-white transition-colors shadow-2xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingFussballDe ? 'animate-spin' : ''}`} />
                <span>{isSyncingFussballDe ? 'Synchronisiere...' : 'Tabelle & Spielplan aktualisieren'}</span>
              </button>
            )}

            {activeClub.fussballDeUrl && (
              <a
                href={activeClub.fussballDeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-xs font-bold text-red-700 border border-red-200 transition-colors shadow-2xs"
              >
                <span>Live-Tabelle auf fussball.de</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                <th className="py-2.5 px-2 w-10 text-center">Pl.</th>
                <th className="py-2.5 px-2">Mannschaft</th>
                <th className="py-2.5 px-2 text-center">Sp.</th>
                <th className="py-2.5 px-2 text-center hidden sm:table-cell">S</th>
                <th className="py-2.5 px-2 text-center hidden sm:table-cell">U</th>
                <th className="py-2.5 px-2 text-center hidden sm:table-cell">N</th>
                <th className="py-2.5 px-2 text-center">Tore</th>
                <th className="py-2.5 px-2 text-center">Diff</th>
                <th className="py-2.5 px-2 text-right">Pkt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeStandings.map((team) => (
                <tr
                  key={team.rank}
                  className={`transition-colors ${
                    team.isUs
                      ? 'bg-red-50 font-black text-red-950 border-l-4 border-l-red-600'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-400">
                    {team.rank}.
                  </td>
                  <td className="py-2.5 px-2 font-bold">
                    <div className="flex items-center gap-2">
                      <span className={team.isUs ? 'text-red-900 font-black' : 'text-slate-900'}>
                        {team.name}
                      </span>
                      {team.isUs && (
                        <span className="text-[10px] bg-red-600 text-white px-2 py-0.5 rounded-full font-bold uppercase tracking-wider shrink-0 shadow-2xs">
                          UNSER TEAM
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-600">
                    {team.played}
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-500 hidden sm:table-cell">
                    {team.wins}
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-500 hidden sm:table-cell">
                    {team.draws}
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-500 hidden sm:table-cell">
                    {team.losses}
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {team.goals}
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono tabular-nums font-semibold text-slate-700">
                    {team.diff}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums font-black">
                    <span className={team.isUs ? 'text-red-700 font-black text-sm' : 'text-slate-900'}>
                      {team.points}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Kompakte Leisten unter der Tabelle: Oben Nächste 10 Spiele · Unten Letzte 10 Ergebnisse */}
        <div className="pt-2.5 border-t border-slate-200 space-y-2">
          {/* Oben: Schlanke Leiste · Nächste 10 Spiele */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h3 className="text-[11px] font-black uppercase tracking-wider text-red-700 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-red-600 shrink-0" />
                <span>Nächste 10 Spiele</span>
                <span className="text-[10px] font-bold text-slate-400">
                  ({upcomingTenMatches.length})
                </span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab('kalender')}
                className="text-[10px] font-bold text-red-600 hover:text-red-700 inline-flex items-center gap-0.5 shrink-0"
              >
                <span>Spielplan</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            {upcomingTenMatches.length === 0 ? (
              <div className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-500">
                Keine kommenden Spiele angesetzt.
              </div>
            ) : (
              <div className="flex items-stretch gap-1.5 overflow-x-auto pb-1">
                {upcomingTenMatches.map((match, idx) => {
                  const { homeTeam, awayTeam } = parseMatchTeams(match);
                  const opponentLabel = match.opponent || (match.isHome ? awayTeam : homeTeam);
                  const isFirst = idx === 0;
                  return (
                    <button
                      key={match.id}
                      type="button"
                      onClick={() =>
                        onSelectKalenderEvent
                          ? onSelectKalenderEvent(match.id)
                          : onNavigateTab('kalender')
                      }
                      title={`${homeTeam} vs. ${awayTeam} · ${formatDateShort(match.date)} ${match.time} Uhr · ${match.location}`}
                      className={`min-w-[164px] max-w-[205px] shrink-0 text-left px-2.5 py-1.5 rounded-xl border transition-colors flex flex-col justify-between gap-0.5 cursor-pointer ${
                        isFirst
                          ? 'bg-red-50/90 hover:bg-red-100/80 border-red-300 shadow-2xs'
                          : 'bg-slate-50/90 hover:bg-slate-100 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold tabular-nums">
                        <span className={isFirst ? 'text-red-700 font-black' : 'text-slate-500'}>
                          {formatDateShort(match.date)} · {match.time}
                        </span>
                        <span
                          className={`px-1.5 py-0 rounded text-[9px] font-black uppercase tracking-tight shrink-0 ${
                            match.isHome
                              ? 'bg-red-600 text-white'
                              : 'bg-slate-700 text-white'
                          }`}
                        >
                          {match.isHome ? 'Heim' : 'Ausw.'}
                        </span>
                      </div>
                      <div className="text-[11px] font-extrabold text-slate-900 truncate leading-tight">
                        <span className="text-red-700 mr-1">{match.isHome ? 'vs.' : '@'}</span>
                        <span>{opponentLabel}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Unten: Schlanke Leiste · Letzte 10 Ergebnisse (Neu → Alt) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Letzte 10 Ergebnisse</span>
                <span className="text-[10px] font-bold text-slate-400">
                  ({lastTenMatches.length})
                </span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab('kalender')}
                className="text-[10px] font-bold text-red-600 hover:text-red-700 inline-flex items-center gap-0.5 shrink-0"
              >
                <span>Alle im Kalender</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            {lastTenMatches.length === 0 ? (
              <div className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-500">
                Noch keine abgeschlossenen Spiele vorhanden.
              </div>
            ) : (
              <div className="flex items-stretch gap-1.5 overflow-x-auto pb-1">
                {lastTenMatches.map((match) => {
                  const { homeTeam, awayTeam } = parseMatchTeams(match);
                  const opponentLabel = match.opponent || (match.isHome ? awayTeam : homeTeam);
                  const hasScore =
                    typeof match.scoreHome === 'number' && typeof match.scoreAway === 'number';
                  const specialLabel = getSpecialMatchLabel(match);
                  const hilgenGoals = match.isHome ? match.scoreHome : match.scoreAway;
                  const oppGoals = match.isHome ? match.scoreAway : match.scoreHome;
                  const badgeTone =
                    hasScore && typeof hilgenGoals === 'number' && typeof oppGoals === 'number'
                      ? hilgenGoals > oppGoals
                        ? 'bg-emerald-700 text-white'
                        : hilgenGoals < oppGoals
                        ? 'bg-red-700 text-white'
                        : 'bg-slate-800 text-white'
                      : specialLabel
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : 'bg-slate-200 text-slate-700';

                  return (
                    <button
                      key={match.id}
                      type="button"
                      onClick={() =>
                        onSelectKalenderEvent
                          ? onSelectKalenderEvent(match.id)
                          : onNavigateTab('kalender')
                      }
                      title={`${homeTeam} vs. ${awayTeam} · ${formatDateShort(match.date)}`}
                      className="min-w-[172px] max-w-[215px] shrink-0 text-left px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500 tabular-nums">
                          <span>{formatDateShort(match.date)}</span>
                          <span className="text-slate-300">·</span>
                          <span className="uppercase text-[9px] text-slate-400">
                            {match.isHome ? 'Heim' : 'Ausw.'}
                          </span>
                        </div>
                        <div className="text-[11px] font-extrabold text-slate-900 truncate leading-tight">
                          {opponentLabel}
                        </div>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded-lg font-black font-mono text-[11px] tabular-nums shrink-0 ${badgeTone}`}
                      >
                        {hasScore
                          ? `${match.scoreHome}:${match.scoreAway}`
                          : specialLabel || 'Offen'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {quickStatusBar && (
        <aside data-design-root="footer-actions" className="w-full">
          {quickStatusBar}
        </aside>
      )}

      {/* Unsere Sponsoren (direkt unter dem Modus/Sync-Balken · Handy: 2 nebeneinander, Desktop: bis 6 kompakte Felder) */}
      {(canEditSponsors || sponsorSlots.length > 0) && (
        <div className="space-y-3">
          {sponsorSlots.length === 0 ? (
            <div className="px-4 py-3 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
              <span>
                Noch keine Sponsoren angelegt. Klicke auf <strong>+ Sponsor-Feld</strong>, um ein Sponsor-Feld zu erstellen.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
              {sponsorSlots.map((sponsor, idx) => {
                const safeHref = normalizeSponsorHref(sponsor.linkUrl);
                const isEditingCard = canEditSponsors && editingSponsorId === sponsor.id;
                const hasLogo = isAuthenticPlayerPhoto(sponsor.logoUrl);
                const displayLink = (sponsor.linkUrl || '')
                  .trim()
                  .replace(/^https?:\/\//i, '')
                  .replace(/\/$/, '');
                const isSwapSource = swapSourceSponsorId === sponsor.id;
                const isSwapActive = Boolean(isSponsorSwapMode || swapSourceSponsorId);
                const canHoverZoomLogo =
                  hasLogo && !isEditingCard && !isSwapActive && !isSponsorDeleteMode;
                const desktopZoomOrigin =
                  idx % 6 === 0
                    ? 'lg:origin-left'
                    : idx % 6 === 5
                    ? 'lg:origin-right'
                    : 'lg:origin-center';

                const handleCardTapInteraction = () => {
                  if (!canEditSponsors) return;
                  if (isSponsorDeleteMode) {
                    handleDeleteSponsorSlot(sponsor.id);
                    return;
                  }
                  if (isSwapActive) {
                    if (!swapSourceSponsorId) {
                      setSwapSourceSponsorId(sponsor.id);
                    } else if (swapSourceSponsorId === sponsor.id) {
                      setSwapSourceSponsorId(null);
                    } else {
                      handleSwapSponsors(swapSourceSponsorId, sponsor.id);
                      setSwapSourceSponsorId(null);
                    }
                  }
                };

                return (
                  <div
                    key={sponsor.id}
                    draggable={canEditSponsors && !isEditingCard && !isSponsorDeleteMode}
                    onDragStart={() => setDraggedSponsorId(sponsor.id)}
                    onDragOver={(e) => {
                      if (canEditSponsors && draggedSponsorId && draggedSponsorId !== sponsor.id) {
                        e.preventDefault();
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedSponsorId && draggedSponsorId !== sponsor.id) {
                        handleSwapSponsors(draggedSponsorId, sponsor.id);
                      }
                      setDraggedSponsorId(null);
                    }}
                    onDragEnd={() => setDraggedSponsorId(null)}
                    onClick={() => {
                      if (isSponsorDeleteMode || isSwapActive) {
                        handleCardTapInteraction();
                      }
                    }}
                    className={`p-2 rounded-2xl bg-white border shadow-xs transition-all flex flex-col gap-1.5 relative group/sponsor ${
                      canHoverZoomLogo
                        ? '[@media(hover:hover)_and_(pointer:fine)]:lg:hover:z-30'
                        : ''
                    } ${
                      isSponsorDeleteMode
                        ? 'border-rose-400 hover:bg-rose-50/70 cursor-pointer ring-1 ring-rose-200'
                        : isSwapSource
                        ? 'border-sky-600 ring-2 ring-sky-300 bg-sky-50/40 cursor-pointer scale-[1.01]'
                        : isSwapActive
                        ? 'border-sky-300 hover:border-sky-500 cursor-pointer'
                        : 'border-slate-300 hover:border-red-400 hover:shadow-md'
                    }`}
                  >
                    {/* Kompakte Kopfzeile für Admin: Platz tauschen + Löschen */}
                    {canEditSponsors && (
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsSponsorDeleteMode(false);
                            if (!swapSourceSponsorId) {
                              setSwapSourceSponsorId(sponsor.id);
                            } else if (swapSourceSponsorId === sponsor.id) {
                              setSwapSourceSponsorId(null);
                            } else {
                              handleSwapSponsors(swapSourceSponsorId, sponsor.id);
                              setSwapSourceSponsorId(null);
                            }
                          }}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-black transition-colors ${
                            isSwapSource
                              ? 'bg-sky-600 text-white'
                              : swapSourceSponsorId
                              ? 'bg-sky-100 hover:bg-sky-200 text-sky-900'
                              : 'bg-slate-100 hover:bg-sky-100 text-slate-600 hover:text-sky-900'
                          }`}
                          title="Antippen, um dieses Sponsor-Feld mit einem anderen zu tauschen"
                        >
                          <ArrowUpDown className="w-2.5 h-2.5" />
                          <span>{isSwapSource ? 'Gewählt' : `#${idx + 1}`}</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteSponsorSlot(sponsor.id);
                          }}
                          className="p-0.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Dieses Sponsor-Feld löschen"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {/* 1. Kompakteres Sponsor-Logo (nur am Desktop/Maus beim Darüberfahren 2x größer) */}
                    <div
                      className={`h-20 sm:h-24 w-full rounded-xl bg-slate-50 border border-slate-200 relative flex items-center justify-center ${
                        hasLogo ? 'overflow-visible' : 'overflow-hidden'
                      }`}
                    >
                      {hasLogo ? (
                        safeHref && !isEditingCard && !isSwapActive && !isSponsorDeleteMode ? (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className={`w-full h-full flex items-center justify-center bg-white rounded-xl p-1.5 transition-transform duration-200 ease-out ${desktopZoomOrigin} [@media(hover:hover)_and_(pointer:fine)]:lg:hover:scale-[2] [@media(hover:hover)_and_(pointer:fine)]:lg:hover:relative [@media(hover:hover)_and_(pointer:fine)]:lg:hover:z-40 [@media(hover:hover)_and_(pointer:fine)]:lg:hover:shadow-2xl [@media(hover:hover)_and_(pointer:fine)]:lg:hover:ring-1 [@media(hover:hover)_and_(pointer:fine)]:lg:hover:ring-slate-300`}
                            title={sponsor.linkUrl}
                          >
                            <img
                              src={sponsor.logoUrl}
                              alt={sponsor.name || `Sponsor ${idx + 1}`}
                              className="w-full h-full object-contain"
                            />
                          </a>
                        ) : (
                          <div
                            className={`w-full h-full flex items-center justify-center bg-white rounded-xl p-1.5 ${
                              canHoverZoomLogo
                                ? `transition-transform duration-200 ease-out ${desktopZoomOrigin} [@media(hover:hover)_and_(pointer:fine)]:lg:hover:scale-[2] [@media(hover:hover)_and_(pointer:fine)]:lg:hover:relative [@media(hover:hover)_and_(pointer:fine)]:lg:hover:z-40 [@media(hover:hover)_and_(pointer:fine)]:lg:hover:shadow-2xl [@media(hover:hover)_and_(pointer:fine)]:lg:hover:ring-1 [@media(hover:hover)_and_(pointer:fine)]:lg:hover:ring-slate-300`
                                : ''
                            }`}
                          >
                            <img
                              src={sponsor.logoUrl}
                              alt={sponsor.name || `Sponsor ${idx + 1}`}
                              className="w-full h-full object-contain"
                            />
                          </div>
                        )
                      ) : (
                        <div className="flex flex-col items-center justify-center text-center px-1.5 text-slate-400 gap-0.5">
                          <Handshake className="w-5 h-5 text-slate-300" />
                          <span className="text-[10px] font-bold text-slate-500">
                            {canEditSponsors ? 'Logo +' : `Sponsor ${idx + 1}`}
                          </span>
                        </div>
                      )}

                      {canEditSponsors && !isSwapActive && !isSponsorDeleteMode && (
                        <div className="absolute top-1 right-1 flex items-center gap-1 z-10">
                          <label
                            onClick={(e) => e.stopPropagation()}
                            className="cursor-pointer inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-900/80 hover:bg-red-600 text-white text-[9.5px] font-bold shadow-xs transition-colors"
                            title="Sponsor-Logo hochladen oder ändern"
                          >
                            <Camera className="w-2.5 h-2.5" />
                            <span>
                              {uploadingSponsorId === sponsor.id ? '...' : hasLogo ? '' : 'Logo'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleSponsorLogoUpload(sponsor.id, e)}
                            />
                          </label>
                          {hasLogo && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                commitSponsorUpdate(sponsor.id, { logoUrl: '' });
                              }}
                              className="p-0.5 rounded-md bg-white/90 hover:bg-rose-600 text-slate-600 hover:text-white border border-slate-200 shadow-xs transition-colors"
                              title="Nur Logo entfernen"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      )}

                      {canEditSponsors && !hasLogo && !isSwapActive && !isSponsorDeleteMode && (
                        <label
                          onClick={(e) => e.stopPropagation()}
                          className="absolute inset-0 cursor-pointer"
                          title="Klicken zum Sponsor-Logo hochladen"
                        >
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleSponsorLogoUpload(sponsor.id, e)}
                          />
                        </label>
                      )}
                    </div>

                    {/* 2. Dünne Link-Leiste & 3. Kontaktdaten */}
                    {isEditingCard ? (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="space-y-1.5 pt-0.5"
                      >
                        <div className="flex items-center gap-1 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1">
                          <LinkIcon className="w-3 h-3 text-red-600 shrink-0" />
                          <input
                            type="text"
                            value={sponsorDraftLink}
                            onChange={(e) => setSponsorDraftLink(e.target.value)}
                            placeholder="https://..."
                            className="w-full bg-transparent text-[10.5px] font-semibold text-slate-900 placeholder-slate-400 focus:outline-none"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={sponsorDraftContact}
                          onChange={(e) => setSponsorDraftContact(e.target.value)}
                          placeholder="Kontaktdaten..."
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-[10.5px] text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-red-500 resize-none leading-snug"
                        />
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingSponsorId(null)}
                            className="px-1.5 py-0.5 rounded-md text-[10px] font-bold text-slate-600 hover:bg-slate-100"
                          >
                            ✕
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              commitSponsorUpdate(sponsor.id, {
                                linkUrl: sponsorDraftLink.trim(),
                                contactInfo: sponsorDraftContact.trim(),
                              });
                              setEditingSponsorId(null);
                            }}
                            className="px-2 py-0.5 rounded-md bg-red-600 hover:bg-red-500 text-white text-[10px] font-black inline-flex items-center gap-1 shadow-2xs"
                          >
                            <Save className="w-2.5 h-2.5" />
                            <span>OK</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1 flex-1 flex flex-col justify-between">
                        {/* Dünner Streifen für Link */}
                        <div className="flex items-center gap-1">
                          {safeHref ? (
                            <a
                              href={isSwapActive || isSponsorDeleteMode ? undefined : safeHref}
                              target={isSwapActive || isSponsorDeleteMode ? undefined : '_blank'}
                              rel="noopener noreferrer"
                              onClick={(e) => {
                                if (isSwapActive || isSponsorDeleteMode) {
                                  e.preventDefault();
                                  return;
                                }
                                e.stopPropagation();
                              }}
                              className="flex-1 min-w-0 px-2 py-0.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-[10px] font-bold text-red-700 flex items-center justify-between gap-1 transition-colors"
                              title={`Sponsor-Seite öffnen: ${safeHref}`}
                            >
                              <span className="inline-flex items-center gap-1 min-w-0 truncate">
                                <LinkIcon className="w-2.5 h-2.5 shrink-0" />
                                <span className="truncate">{displayLink || 'Website'}</span>
                              </span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            </a>
                          ) : canEditSponsors ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                if (isSwapActive || isSponsorDeleteMode) return;
                                e.stopPropagation();
                                setEditingSponsorId(sponsor.id);
                                setSponsorDraftLink(sponsor.linkUrl || '');
                                setSponsorDraftContact(sponsor.contactInfo || '');
                              }}
                              className="flex-1 min-w-0 px-2 py-0.5 rounded-lg bg-slate-50 hover:bg-red-50 border border-dashed border-slate-300 hover:border-red-300 text-[10px] font-bold text-slate-500 hover:text-red-700 flex items-center gap-1 truncate transition-colors text-left"
                            >
                              <LinkIcon className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">Link...</span>
                            </button>
                          ) : (
                            <div className="flex-1 min-w-0 px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-[10px] font-semibold text-slate-400 flex items-center gap-1 truncate">
                              <LinkIcon className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">Kein Link</span>
                            </div>
                          )}

                          {canEditSponsors && !isSwapActive && !isSponsorDeleteMode && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingSponsorId(sponsor.id);
                                setSponsorDraftLink(sponsor.linkUrl || '');
                                setSponsorDraftContact(sponsor.contactInfo || '');
                              }}
                              className="p-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 shrink-0 transition-colors"
                              title="Link & Kontaktdaten bearbeiten"
                            >
                              <Edit2 className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>

                        {/* Kontaktdaten Bereich */}
                        <div
                          onClick={(e) => {
                            if (!canEditSponsors || isSwapActive || isSponsorDeleteMode) return;
                            e.stopPropagation();
                            setEditingSponsorId(sponsor.id);
                            setSponsorDraftLink(sponsor.linkUrl || '');
                            setSponsorDraftContact(sponsor.contactInfo || '');
                          }}
                          className={`rounded-xl bg-slate-50 border border-slate-200 px-2 py-1.5 text-[10px] leading-snug min-h-[38px] flex flex-col justify-center ${
                            canEditSponsors && !isSwapActive && !isSponsorDeleteMode
                              ? 'cursor-pointer hover:border-red-300 transition-colors'
                              : ''
                          }`}
                        >
                          {sponsor.contactInfo?.trim() ? (
                            <div className="text-slate-700 font-medium whitespace-pre-line break-words">
                              {sponsor.contactInfo}
                            </div>
                          ) : (
                            <div className="text-slate-400 font-semibold flex items-center gap-1">
                              <Phone className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">
                                {canEditSponsors ? 'Kontaktdaten...' : 'Kontakt folgt'}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {canEditSponsors && (isSponsorSwapMode || swapSourceSponsorId) && (
            <div className="px-3 py-2 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-sky-900 flex items-center justify-between gap-2">
              <span>
                {swapSourceSponsorId
                  ? 'Jetzt auf das zweite Sponsor-Feld tippen, um die Plätze zu tauschen.'
                  : 'Auf ein Sponsor-Feld tippen (oder ziehen), um es an eine andere Stelle zu verschieben.'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSwapSourceSponsorId(null);
                  setIsSponsorSwapMode(false);
                }}
                className="text-sky-700 hover:text-sky-950 font-black shrink-0"
              >
                Abbrechen
              </button>
            </div>
          )}

          {canEditSponsors && isSponsorDeleteMode && (
            <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-900 flex items-center justify-between gap-2">
              <span>Auf das gewünschte Sponsor-Feld tippen, um es zu löschen.</span>
              <button
                type="button"
                onClick={() => setIsSponsorDeleteMode(false)}
                className="text-rose-700 hover:text-rose-950 font-black shrink-0"
              >
                Fertig
              </button>
            </div>
          )}

          {sponsorError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center justify-between gap-2">
              <span>{sponsorError}</span>
              <button
                type="button"
                onClick={() => setSponsorError(null)}
                className="text-rose-500 hover:text-rose-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Leiste & Buttons unterhalb der Sponsor-Felder */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <Handshake className="w-4 h-4 text-red-600 shrink-0" />
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-600">
                Unsere Sponsoren {sponsorSlots.length > 0 ? `(${sponsorSlots.length})` : ''}
              </h2>
            </div>

            {canEditSponsors && onUpdateSponsors && (
              <div className="flex flex-wrap items-center gap-1.5">
                {sponsorSlots.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsSponsorDeleteMode(false);
                      setIsSponsorSwapMode((prev) => {
                        const next = !prev;
                        if (!next) setSwapSourceSponsorId(null);
                        return next;
                      });
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-bold transition-colors ${
                      isSponsorSwapMode || swapSourceSponsorId
                        ? 'bg-sky-600 text-white border-sky-700 shadow-2xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                    }`}
                    title="Zwei Sponsor-Felder antippen zum Plätze tauschen"
                  >
                    <ArrowUpDown className="w-3 h-3" />
                    <span>
                      {swapSourceSponsorId
                        ? 'Ziel wählen...'
                        : isSponsorSwapMode
                        ? 'Tauschen beenden'
                        : 'Plätze tauschen'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsSponsorDeleteMode(false);
                    setIsSponsorSwapMode(false);
                    setSwapSourceSponsorId(null);
                    const nextId = `sponsor-${Date.now()}`;
                    onUpdateSponsors([
                      ...sponsorSlots,
                      { id: nextId, name: '', logoUrl: '', linkUrl: '', contactInfo: '' },
                    ]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold text-slate-800 transition-colors"
                >
                  <Plus className="w-3 h-3 text-red-600" />
                  <span>+ Sponsor-Feld</span>
                </button>

                {sponsorSlots.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsSponsorSwapMode(false);
                      setSwapSourceSponsorId(null);
                      setIsSponsorDeleteMode((prev) => !prev);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-bold transition-colors ${
                      isSponsorDeleteMode
                        ? 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                        : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{isSponsorDeleteMode ? 'Fertig' : 'Sponsor-Feld löschen'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Admin New Announcement modal is handled via shared TeamNotifyModal (WhatsApp / Push / E-Mail) */}

      {/* In-App Modal for Creating New Team Poll */}
      {isNewPollModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center font-bold">
                  <Vote className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Neue Team-Umfrage</h3>
                  <p className="text-xs text-slate-500">Direkt auf der Digitalen Info-Tafel aushängen</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsNewPollModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const validOptions = newPollOptions.map((o) => o.trim()).filter(Boolean);
                if (!newPollQuestion.trim() || validOptions.length < 2) {
                  setPollFormError('Bitte gib eine Frage und mindestens 2 Antwortoptionen ein.');
                  return;
                }
                setPollFormError(null);
                if (onAddPoll) {
                  onAddPoll({
                    question: newPollQuestion.trim(),
                    category: newPollCategory,
                    createdAt: new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }),
                    createdBy: isAdmin ? 'Nihat Gökler (Trainer / Admin)' : currentPlayerName,
                    isActive: true,
                    totalVotes: 0,
                    options: validOptions.map((opt, idx) => ({
                      id: `opt-${Date.now()}-${idx}`,
                      text: opt,
                      votes: 0,
                      voterNames: [],
                    })),
                  });
                }
                setNewPollQuestion('');
                setNewPollOptions(['', '']);
                setIsNewPollModalOpen(false);
              }}
              className="space-y-4 text-xs"
            >
              {pollFormError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold text-xs">
                  {pollFormError}
                </div>
              )}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Kategorie</label>
                <select
                  value={newPollCategory}
                  onChange={(e) => setNewPollCategory(e.target.value as any)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs focus:ring-1 focus:ring-red-500 font-bold"
                >
                  <option value="Event">Event & Feier</option>
                  <option value="Training">Training & Zeiten</option>
                  <option value="Ausrüstung">Ausrüstung & Trikots</option>
                  <option value="Allgemein">Allgemeines Team-Feedback</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Frage / Abstimmungsthema *</label>
                <input
                  type="text"
                  required
                  value={newPollQuestion}
                  onChange={(e) => setNewPollQuestion(e.target.value)}
                  placeholder="z.B. Welcher Wochentag passt für das Grillfest?"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs focus:ring-1 focus:ring-red-500 font-medium"
                />
              </div>

              <div className="space-y-2">
                <label className="block font-bold text-slate-700">Antwortmöglichkeiten (mind. 2) *</label>
                {newPollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-5 text-center font-bold text-slate-400 text-xs">{idx + 1}.</span>
                    <input
                      type="text"
                      required
                      value={opt}
                      onChange={(e) => {
                        const next = [...newPollOptions];
                        next[idx] = e.target.value;
                        setNewPollOptions(next);
                      }}
                      placeholder={`Option ${idx + 1}...`}
                      className="flex-1 bg-slate-50 border border-slate-200 rounded-xl p-2 text-slate-900 text-xs focus:ring-1 focus:ring-red-500"
                    />
                    {newPollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          setNewPollOptions(newPollOptions.filter((_, i) => i !== idx));
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}

                {newPollOptions.length < 5 && (
                  <button
                    type="button"
                    onClick={() => setNewPollOptions([...newPollOptions, ''])}
                    className="text-xs font-bold text-red-600 hover:underline flex items-center gap-1 pt-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Option hinzufügen</span>
                  </button>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsNewPollModalOpen(false)}
                  className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-sm flex items-center gap-1.5 active:scale-95 transition-transform"
                >
                  <Vote className="w-3.5 h-3.5" />
                  <span>Umfrage veröffentlichen</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Quick RSVP & Absage Modal (Zu-/Absage & Notiz · 1-Click Grund + Auto-Close) */}
      {rsvpModal && (() => {
        const modalEvent = events.find((x) => x.id === rsvpModal.eventId);
        const modalPool = selectablePlayers;
        const resolvedModalPlayer =
          modalPool.find((p) => p.id === rsvpModal.playerId) || modalPool[0];
        const modalCutoffLocked = Boolean(
          isRestrictedMember &&
            modalEvent &&
            modalEvent.type === 'training' &&
            getTrainingCutoffInfo(modalEvent, absageCutoffHours).isLocked
        );

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white border border-slate-200 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Zu-/Absage &amp; Notiz
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[280px]">
                    {rsvpModal.eventTitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRsvpModal(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {accountType === 'eltern' && isRestrictedMember ? 'Mein Kind' : 'Spieler auswählen'}
                  </label>
                  {isRestrictedMember && modalPool.length <= 1 ? (
                    <div className="w-full bg-slate-100 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs font-black flex items-center justify-between">
                      <span>
                        {resolvedModalPlayer
                          ? `#${resolvedModalPlayer.number} ${resolvedModalPlayer.firstName} ${resolvedModalPlayer.lastName}`
                          : 'Kein Spieler verknüpft'}
                      </span>
                      <Lock className="w-3.5 h-3.5 text-slate-500" />
                    </div>
                  ) : (
                    <select
                      value={resolvedModalPlayer?.id || rsvpModal.playerId}
                      onChange={(e) => {
                        const pl = modalPool.find((p) => p.id === e.target.value);
                        if (!pl) return;
                        const existing = modalEvent?.attendees?.find(
                          (a) => a.playerId === pl.id || a.playerName.toLowerCase() === pl.firstName.toLowerCase()
                        );
                        setRsvpModal((prev) =>
                          prev
                            ? {
                                ...prev,
                                playerId: pl.id,
                                playerName: pl.firstName,
                                reason: existing?.reason || prev.reason,
                                note: existing?.note || '',
                              }
                            : null
                        );
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs font-bold"
                    >
                      {modalPool.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          #{pl.number} {pl.firstName} {pl.lastName}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">Status</label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setRsvpModal((prev) => (prev ? { ...prev, status: 'zugesagt' } : null))
                      }
                      className={`py-2 rounded-xl text-xs font-bold transition-all ${
                        rsvpModal.status === 'zugesagt'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      Dabei ✓
                    </button>
                    <button
                      type="button"
                      disabled={modalCutoffLocked}
                      onClick={() => {
                        if (modalCutoffLocked) return;
                        setRsvpModal((prev) => (prev ? { ...prev, status: 'abgesagt' } : null));
                      }}
                      className={`py-2 rounded-xl text-xs font-bold transition-all ${
                        modalCutoffLocked
                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          : rsvpModal.status === 'abgesagt'
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      Fehlt ✗
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRsvpModal((prev) => (prev ? { ...prev, status: 'unsicher' } : null))
                      }
                      className={`py-2 rounded-xl text-xs font-bold transition-all ${
                        rsvpModal.status === 'unsicher'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      Unsicher ?
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Notiz an den Trainer (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={rsvpModal.note}
                    onChange={(e) =>
                      setRsvpModal((prev) => (prev ? { ...prev, note: e.target.value } : null))
                    }
                    placeholder="z.B. Komme etwas später oder leider erkältet..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs focus:ring-1 focus:ring-red-500"
                  />
                </div>

                {rsvpModal.status === 'abgesagt' && (
                  modalCutoffLocked ? (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-center gap-2">
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>
                        Absage-Frist abgelaufen (nur bis {absageCutoffHours} Std. vor Training möglich).
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-1.5 pt-1">
                      <label className="block font-bold text-slate-700">
                        Grund auswählen (speichert &amp; schließt sofort):
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {getAbsageReasonsForEvent(
                          events.find((ev) => ev.id === rsvpModal.eventId)
                        ).map((reason) => (
                          <button
                            key={reason}
                            type="button"
                            disabled={!resolvedModalPlayer}
                            onClick={() => {
                              if (!resolvedModalPlayer) return;
                              onUpdateRSVP(
                                rsvpModal.eventId,
                                resolvedModalPlayer.id,
                                resolvedModalPlayer.firstName,
                                'abgesagt',
                                reason,
                                rsvpModal.note.trim() || undefined
                              );
                              setRsvpModal(null);
                            }}
                            className="w-full text-left px-3 py-2 rounded-xl bg-slate-50 hover:bg-rose-50 hover:text-rose-700 border border-slate-200 font-bold transition-colors disabled:opacity-50"
                          >
                            {reason}
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setRsvpModal(null)}
                    className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                  >
                    Abbrechen
                  </button>
                  {rsvpModal.status !== 'abgesagt' && (
                    <button
                      type="button"
                      disabled={!resolvedModalPlayer}
                      onClick={() => {
                        if (!resolvedModalPlayer) return;
                        onUpdateRSVP(
                          rsvpModal.eventId,
                          resolvedModalPlayer.id,
                          resolvedModalPlayer.firstName,
                          rsvpModal.status,
                          undefined,
                          rsvpModal.note.trim() || undefined
                        );
                        setRsvpModal(null);
                      }}
                      className="px-5 py-2 font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-xs disabled:opacity-50"
                    >
                      Speichern ✓
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

    </div>
  );
};
