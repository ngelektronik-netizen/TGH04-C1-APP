import React from 'react';
import { TGHilgenLogo } from './TGHilgenLogo';
import {
  Calendar,
  Users,
  Shield,
  LayoutDashboard,
  Award,
  Shirt,
  Lock,
  Wallet,
  UserPlus,
  Car,
  Save,
  Check,
  Radio,
  Loader2,
  RefreshCw,
  Eye,
  Bell,
  Camera,
  ShoppingBag,
  Search,
  X,
  Palette,
  BarChart3,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import {
  ClubProfile,
  SubPageTabColorId,
  TopNavTabKey,
  UiCustomListOrders,
  UserRole,
} from '../types/football';
import { INITIAL_CLUB_PROFILE } from '../data/initialData';
import { PresenceMember } from '../services/teamSyncService';
import { PWAInstallButton } from './PWAInstallButton';
import { formatFeeShort, resolveMonthlyContributionAmount } from '../utils/kasseFee';
import {
  getRegisterTabClasses,
  REGISTER_TAB_COLORS,
  resolveSubPageTabOrder,
  SubPageTabTone,
} from './SubPageTabBar';

export const DEFAULT_TOP_NAV_ORDER: TopNavTabKey[] = [
  'uebersicht',
  'kader',
  'kalender',
  'verantwortliche',
  'taktik',
  'kasse',
  'trikotwaesche',
  'fahrgemeinschaft',
  'galerie',
  'verkauf',
];

export type NavTab =
  | 'uebersicht'
  | 'kalender'
  | 'nominierung'
  | 'kader'
  | 'kasse'
  | 'trikotwaesche'
  | 'fahrgemeinschaft'
  | 'galerie'
  | 'verkauf'
  | 'verantwortliche'
  | 'taktik';

export interface GlobalSearchItem {
  id: string;
  category: string;
  title: string;
  subtitle?: string;
  searchText: string;
  tab: NavTab;
  playerId?: string;
}

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenClubDetails: () => void;
  onOpenLogin: () => void;
  onOpenMitgliedEinladen: () => void;
  userRole: UserRole;
  currentUsername: string;
  onManualSave?: () => void;
  isManualSaving?: boolean;
  isManualSavedSuccess?: boolean;
  onPublishToCloud?: () => void;
  isPublishingToCloud?: boolean;
  isCloudPublishedSuccess?: boolean;
  onRefreshFromCloud?: () => void;
  isRefreshingFromCloud?: boolean;
  playersCount?: number;
  onlineViewers?: PresenceMember[];
  currentSessionId?: string;
  onOpenNotifyModal?: () => void;
  clubProfile?: ClubProfile;
  pendingAccountsCount?: number;
  onOpenFreigaben?: () => void;
  searchItems?: GlobalSearchItem[];
  onSelectSearchResult?: (item: GlobalSearchItem) => void;
  isDesignMode?: boolean;
  onToggleDesignMode?: () => void;
  monthlyFeeAmount?: number;
  listOrders?: UiCustomListOrders;
  onUpdateListOrders?: (patch: Partial<UiCustomListOrders>) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  onOpenClubDetails,
  onOpenLogin,
  onOpenMitgliedEinladen,
  userRole,
  currentUsername,
  onManualSave,
  isManualSaving,
  isManualSavedSuccess,
  onPublishToCloud,
  isPublishingToCloud,
  isCloudPublishedSuccess,
  onRefreshFromCloud,
  isRefreshingFromCloud,
  playersCount = 22,
  onlineViewers = [],
  currentSessionId,
  onOpenNotifyModal,
  clubProfile,
  pendingAccountsCount = 0,
  onOpenFreigaben,
  searchItems = [],
  onSelectSearchResult,
  isDesignMode = false,
  onToggleDesignMode,
  monthlyFeeAmount,
  listOrders,
  onUpdateListOrders,
}) => {
  const activeClub = clubProfile || INITIAL_CLUB_PROFILE;
  const resolvedFeeShort = formatFeeShort(
    monthlyFeeAmount ?? resolveMonthlyContributionAmount(activeClub)
  );
  const isGuest = userRole === 'guest' || userRole === 'mitglied';
  const isGuestReadOnly = userRole === 'guest';
  const isAdmin = userRole === 'admin' || userRole === 'admin2';
  const canCustomizeTopNav =
    (userRole === 'admin' || userRole === 'admin2' || userRole === 'trainer') &&
    Boolean(onUpdateListOrders);

  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [isOnlinePopoverOpen, setIsOnlinePopoverOpen] = React.useState(false);
  const [isTopNavCustomizing, setIsTopNavCustomizing] = React.useState(false);
  const [editingTopTabId, setEditingTopTabId] = React.useState<TopNavTabKey>('uebersicht');
  const [draggedTopTabId, setDraggedTopTabId] = React.useState<TopNavTabKey | null>(null);
  const [dragOverTopTabId, setDragOverTopTabId] = React.useState<TopNavTabKey | null>(null);
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);
  const searchContainerRef = React.useRef<HTMLDivElement | null>(null);
  const onlinePopoverRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (isSearchOpen) {
      const id = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 30);
      return () => window.clearTimeout(id);
    }
  }, [isSearchOpen]);

  React.useEffect(() => {
    if (!isSearchOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isSearchOpen]);

  React.useEffect(() => {
    if (!isOnlinePopoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (onlinePopoverRef.current && !onlinePopoverRef.current.contains(e.target as Node)) {
        setIsOnlinePopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOnlinePopoverOpen]);

  const searchResults = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    return searchItems
      .filter((item) => {
        const hay = item.searchText.toLowerCase();
        if (hay.includes(q)) return true;
        return tokens.length > 0 && tokens.every((t) => hay.includes(t));
      })
      .slice(0, 30);
  }, [searchItems, searchQuery]);

  return (
    <>
    <header
      ref={searchContainerRef}
      data-design-root="header"
      className="fixed top-0 left-0 right-0 z-40 bg-white border-b border-slate-200 shadow-xs w-full overflow-x-clip"
    >
      {/* Top Row: Brand on left, Action Controls on right */}
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 h-15 flex items-center justify-between gap-1.5 sm:gap-3">
        {/* Zone 1: Brand title with club logo */}
        <button
          onClick={onOpenClubDetails}
          className="flex items-center gap-1.5 sm:gap-2 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded-xl p-1 -ml-1 transition-transform min-w-0 shrink"
          aria-label={`${activeClub.shortName} Vereinsdetails öffnen`}
        >
          <div className="shrink-0">
            <TGHilgenLogo
              size="sm"
              withBorder
              customLogoUrl={activeClub.logoUrl}
              clubShortName={activeClub.shortName}
            />
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              <span className="text-xs sm:text-lg font-black tracking-tight text-slate-900 group-hover:text-red-600 transition-colors truncate max-w-[68px] sm:max-w-none">
                {activeClub.shortName}
              </span>
              <span className="hidden xs:inline sm:inline text-[9px] sm:text-[10px] font-extrabold uppercase px-1 sm:px-1.5 py-0.2 rounded bg-red-100 text-red-700 border border-red-200 shrink-0">
                {activeClub.tag}
              </span>
            </div>
            <span className="text-[11px] text-slate-500 hidden sm:inline font-medium whitespace-nowrap">
              {activeClub.clubName}
            </span>
          </div>
        </button>

        {/* Zone 2: Search, Live Viewers, Live, Refresh, Save, Notify, Invite, Login & Design Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 min-w-0">
          {/* Global Search Magnifying Glass Button (circular icon-only) */}
          <button
            type="button"
            onClick={() => setIsSearchOpen((prev) => !prev)}
            aria-label="Inhalte durchsuchen"
            title="Suche: App durchsuchen (Wort oder Satz eingeben)"
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border flex items-center justify-center transition-all shadow-xs active:scale-95 shrink-0 ${
              isSearchOpen
                ? 'bg-red-600 border-red-600 text-white ring-2 ring-red-300'
                : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
            }`}
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
          </button>

          {/* Compact Circular Online Counter (number only, sized like refresh button) */}
          <div className="relative shrink-0" ref={onlinePopoverRef}>
            <button
              type="button"
              onClick={() => setIsOnlinePopoverOpen((prev) => !prev)}
              aria-label={`${onlineViewers.length || 1} Benutzer gerade online`}
              title={
                userRole === 'admin' || userRole === 'admin2'
                  ? `${onlineViewers.length || 1} online (Klick für aktive Besucher)`
                  : `${onlineViewers.length || 1} Benutzer gerade online`
              }
              className={`relative w-7 h-7 sm:w-8 sm:h-8 rounded-full border text-xs font-black flex items-center justify-center transition-all active:scale-95 tabular-nums select-none ${
                onlineViewers.length > 1
                  ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-900'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
              }`}
            >
              <span>{onlineViewers.length || 1}</span>
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white shadow-2xs" />
            </button>

            {isOnlinePopoverOpen && (
              <div className="absolute right-0 mt-1.5 w-52 bg-white border border-slate-200 rounded-2xl shadow-xl p-2.5 z-50 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100">
                  <span className="font-black text-slate-900 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{onlineViewers.length || 1} online</span>
                  </span>
                  <Eye className="w-3.5 h-3.5 text-emerald-600" />
                </div>
                {isAdmin && onlineViewers.length > 0 ? (
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {onlineViewers.slice(0, 10).map((viewer) => (
                      <div
                        key={viewer.sessionId}
                        className="flex items-center justify-between gap-1.5 text-[11px] text-slate-700"
                      >
                        <span className="truncate font-semibold">
                          {viewer.name}
                          {viewer.sessionId === currentSessionId ? ' (Du)' : ''}
                        </span>
                        <span className="text-[10px] text-slate-400 uppercase font-bold shrink-0">
                          {viewer.role}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Gerade aktive Besucher auf der Team-Seite.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Instant Live Publish Button for All Users (hidden for Guest, circular & sized like online counter) */}
          {!isGuest && onPublishToCloud && (
            <button
              type="button"
              onClick={onPublishToCloud}
              disabled={isPublishingToCloud}
              aria-label={
                isPublishingToCloud
                  ? 'Wird veröffentlicht...'
                  : isCloudPublishedSuccess
                  ? 'Live für alle gesendet'
                  : 'Live für alle veröffentlichen'
              }
              className={`relative w-7 h-7 sm:w-8 sm:h-8 rounded-full border text-xs font-black flex items-center justify-center transition-all shadow-xs active:scale-95 shrink-0 disabled:opacity-70 ${
                isCloudPublishedSuccess
                  ? 'bg-emerald-600 border-emerald-500 text-white ring-2 ring-emerald-300'
                  : 'bg-emerald-700 hover:bg-emerald-600 border-emerald-800 text-white'
              }`}
              title="Live für alle: Alle Änderungen sofort live für alle anderen Benutzer veröffentlichen"
            >
              {isPublishingToCloud ? (
                <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
              ) : isCloudPublishedSuccess ? (
                <Check className="w-3.5 h-3.5 text-white" />
              ) : (
                <Radio className="w-3.5 h-3.5 text-emerald-100 animate-pulse" />
              )}
              <span
                className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white shadow-2xs ${
                  isCloudPublishedSuccess ? 'bg-lime-300' : 'bg-emerald-400'
                }`}
              />
            </button>
          )}

          {/* Force Reload from Cloud Server (circular icon-only across all devices) */}
          {onRefreshFromCloud && (
            <button
              type="button"
              onClick={onRefreshFromCloud}
              disabled={isRefreshingFromCloud}
              aria-label="Aktuellen Live-Stand direkt vom Cloud-Server laden"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 flex items-center justify-center transition-all shadow-xs active:scale-95 shrink-0 disabled:opacity-60"
              title="Aktuellen Live-Stand direkt vom Cloud-Server laden"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-emerald-700 ${
                  isRefreshingFromCloud ? 'animate-spin' : ''
                }`}
              />
            </button>
          )}

          {/* Floppy Disk Save Button (circular icon-only, always visible for non-guests across Desktop, Tablet & Mobile) */}
          {!isGuest && onManualSave && (
            <button
              type="button"
              onClick={onManualSave}
              disabled={isManualSaving}
              aria-label={
                isManualSaving
                  ? 'Speichert...'
                  : isManualSavedSuccess
                  ? 'Gespeichert!'
                  : 'Alle Änderungen speichern'
              }
              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border flex items-center justify-center transition-all shadow-xs active:scale-95 shrink-0 disabled:opacity-70 ${
                isManualSavedSuccess
                  ? 'bg-red-700 border-red-800 text-white ring-2 ring-red-300'
                  : 'bg-red-600 hover:bg-red-700 border-red-700 text-white'
              }`}
              title="Speichern: Alle Änderungen im System & Cloud für alle speichern"
            >
              {isManualSaving ? (
                <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
              ) : isManualSavedSuccess ? (
                <Check className="w-3.5 h-3.5 text-white" />
              ) : (
                <Save className="w-3.5 h-3.5 text-white" />
              )}
            </button>
          )}

          {/* Quick Change Notification Button (circular icon-only across all devices) */}
          {!isGuest && (userRole === 'admin' || userRole === 'trainer' || userRole === 'admin2') && onOpenNotifyModal && (
            <button
              type="button"
              onClick={onOpenNotifyModal}
              aria-label="Senden: Mitteilung per WhatsApp, Push oder E-Mail"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 flex items-center justify-center transition-all shadow-xs active:scale-95 shrink-0"
              title="Senden: Änderung / Mitteilung per WhatsApp, Push-Nachricht oder E-Mail senden"
            >
              <Bell className="w-3.5 h-3.5 text-amber-700" />
            </button>
          )}

          {/* Member Invite Button (circular icon-only across all devices) */}
          {!isGuest && (
            <button
              type="button"
              onClick={onOpenMitgliedEinladen}
              aria-label="Mitglied oder Spieler einladen"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 flex items-center justify-center transition-all shadow-xs active:scale-95 shrink-0"
              title="Einladen: Mitglied / Spieler einladen (WhatsApp / E-Mail)"
            >
              <UserPlus className="w-3.5 h-3.5 text-red-600" />
            </button>
          )}

          {/* Install PWA Button (Android/Desktop Chrome & iOS Safari Guide) */}
          <PWAInstallButton variant="compact" />

          {/* User Role Badge / Switcher Button */}
          <button
            onClick={() => {
              if (isAdmin && pendingAccountsCount > 0 && onOpenFreigaben) {
                onOpenFreigaben();
              } else {
                onOpenLogin();
              }
            }}
            className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all shadow-xs ${
              userRole === 'admin'
                ? 'bg-red-50 border-red-200 text-red-800 hover:bg-red-100'
                : userRole === 'kasse' || userRole === 'kassenwart'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                : userRole === 'trainer'
                ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                : userRole === 'mitglied'
                ? 'bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100'
                : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
            }`}
            title={
              isAdmin && pendingAccountsCount > 0
                ? `${pendingAccountsCount} offene Anfrage(n) unter „Login angefordert“ öffnen`
                : 'Benutzer wechseln / Abmelden'
            }
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                userRole === 'admin'
                  ? 'bg-red-600 animate-pulse'
                  : userRole === 'kasse' || userRole === 'kassenwart'
                  ? 'bg-emerald-500 animate-pulse'
                  : userRole === 'trainer'
                  ? 'bg-amber-500 animate-pulse'
                  : userRole === 'mitglied'
                  ? 'bg-sky-500 animate-pulse'
                  : 'bg-slate-400'
              }`}
            />
            <span className="truncate max-w-[54px] sm:max-w-none hidden sm:inline">
              {currentUsername} (
              {userRole === 'admin'
                ? 'Admin'
                : userRole === 'kasse' || userRole === 'kassenwart'
                ? 'Kasse'
                : userRole === 'trainer'
                ? 'Trainer'
                : userRole === 'mitglied'
                ? 'Mitglied'
                : 'Gast'}
              )
            </span>
            <span className="sm:hidden text-[11px] font-black">
              {userRole === 'admin' || userRole === 'admin2'
                ? 'Admin'
                : userRole === 'kasse' || userRole === 'kassenwart'
                ? 'Kasse'
                : userRole === 'trainer'
                ? 'Trainer'
                : userRole === 'mitglied'
                ? 'Mitgl.'
                : 'Login'}
            </span>
            {isAdmin && pendingAccountsCount > 0 && (
              <span
                className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black leading-none animate-bounce"
                title={`${pendingAccountsCount} offene Login-Anfrage(n)`}
              >
                {pendingAccountsCount}
              </span>
            )}
          </button>

          {(userRole === 'admin' || userRole === 'admin2' || userRole === 'trainer') &&
            onToggleDesignMode && (
              <button
                type="button"
                data-design-allow-nav="true"
                onClick={onToggleDesignMode}
                aria-label="Design & Farben anpassen"
                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border flex items-center justify-center transition-all shrink-0 shadow-xs active:scale-95 ${
                  isDesignMode
                    ? 'bg-slate-900 text-white border-slate-900 ring-2 ring-red-500/40'
                    : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                }`}
                title="Design, Farben & Positionen auf jeder Seite anpassen"
              >
                <Palette
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isDesignMode ? 'text-red-400' : 'text-red-600'
                  }`}
                />
              </button>
            )}
        </div>
      </div>

      {/* Expandable Global Search Bar & Live Results */}
      {isSearchOpen && (
        <div className="border-t border-slate-200 bg-white shadow-lg">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 space-y-2">
            <div className="relative flex items-center gap-2">
              <Search className="w-4 h-4 text-red-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Wort, Name, Termin oder Satz suchen..."
                className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-20 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
              />
              {searchQuery && (
                <span className="hidden sm:inline text-[11px] font-bold text-slate-500 absolute right-10 top-1/2 -translate-y-1/2 tabular-nums">
                  {searchResults.length} Treffer
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  if (searchQuery) {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  } else {
                    setIsSearchOpen(false);
                  }
                }}
                aria-label="Suche leeren oder schließen"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {searchQuery.trim() && (
              <div className="max-h-72 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/70 divide-y divide-slate-200/80">
                {searchResults.length === 0 ? (
                  <div className="px-4 py-5 text-center text-xs text-slate-500">
                    Keine Treffer für &bdquo;{searchQuery.trim()}&ldquo; gefunden.
                  </div>
                ) : (
                  searchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (onSelectSearchResult) {
                          onSelectSearchResult(item);
                        } else {
                          onSelectTab(item.tab);
                        }
                        setIsSearchOpen(false);
                        setSearchQuery('');
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-white transition-colors flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 shrink-0">
                            {item.category}
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                            {item.title}
                          </span>
                        </div>
                        {item.subtitle && (
                          <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-1">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                      <span className="text-[10px] font-bold text-slate-400 shrink-0 mt-0.5">
                        Öffnen →
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edge / Excel Register Top Navigation Strip */}
      {(() => {
        const orderedTopIds = resolveSubPageTabOrder(
          listOrders?.topNavOrder,
          DEFAULT_TOP_NAV_ORDER
        );
        const topMeta: Record<
          TopNavTabKey,
          {
            label: string;
            icon: React.ReactNode;
            tone: SubPageTabTone;
            title?: string;
            hidden?: boolean;
          }
        > = {
          uebersicht: {
            label: 'Übersicht',
            icon: <LayoutDashboard className="w-3.5 h-3.5" />,
            tone: 'red',
          },
          kader: {
            label: `Kader (${playersCount})`,
            icon: <Users className="w-3.5 h-3.5" />,
            tone: 'red',
            title: 'Spielerkader, Trainerteam, Nominierung & Taktik',
          },
          kalender: {
            label: 'Kalender',
            icon: <Calendar className="w-3.5 h-3.5" />,
            tone: 'red',
          },
          verantwortliche: {
            label: 'Statistiken',
            icon: <BarChart3 className="w-3.5 h-3.5" />,
            tone: 'red',
            title: 'Training/Spiel Statistik, Kader Statistik & Performance-Grafik',
            hidden: isGuestReadOnly,
          },
          taktik: {
            label: 'Taktik',
            icon: <Award className="w-3.5 h-3.5" />,
            tone: 'red',
            hidden: isGuestReadOnly,
          },
          kasse: {
            label: `Kasse (${resolvedFeeShort})`,
            icon: <Wallet className="w-3.5 h-3.5" />,
            tone: 'emerald',
            hidden: isGuestReadOnly,
          },
          trikotwaesche: {
            label: 'Wäsche',
            icon: <Shirt className="w-3.5 h-3.5" />,
            tone: 'amber',
            title: `Trikotwäsche & Leibchenwäsche (${
              activeClub.leibchenRhythmWeeks || 3
            }-Wochen-Rhythmus donnerstags)`,
          },
          fahrgemeinschaft: {
            label: 'Fahrgemeinschaft',
            icon: <Car className="w-3.5 h-3.5" />,
            tone: 'sky',
            title: 'Fahrgemeinschaften & freie Sitzplätze',
          },
          galerie: {
            label: 'Galerie',
            icon: <Camera className="w-3.5 h-3.5" />,
            tone: 'indigo',
            title: 'Team Bilder-Galerie',
          },
          verkauf: {
            label: 'Verkauf',
            icon: <ShoppingBag className="w-3.5 h-3.5" />,
            tone: 'amber',
            title: 'Verkaufs-Chat & Einkaufsliste für Spiele',
          },
        };

        const visibleTopTabs = orderedTopIds.filter((id) => !topMeta[id]?.hidden);
        const tabColors = listOrders?.tabColors || {};
        const isCustomTopOrder = orderedTopIds.some(
          (id, idx) => DEFAULT_TOP_NAV_ORDER[idx] !== id
        );
        const hasCustomTopColor = DEFAULT_TOP_NAV_ORDER.some((id) => {
          const c = tabColors[`top:${id}`];
          return c && c !== 'default';
        });

        const handleMoveTopTab = (id: TopNavTabKey, delta: -1 | 1) => {
          if (!onUpdateListOrders) return;
          const visibleIdx = visibleTopTabs.indexOf(id);
          const targetVisibleIdx = visibleIdx + delta;
          if (visibleIdx === -1 || targetVisibleIdx < 0 || targetVisibleIdx >= visibleTopTabs.length)
            return;
          const targetId = visibleTopTabs[targetVisibleIdx];
          const fromIdx = orderedTopIds.indexOf(id);
          const toIdx = orderedTopIds.indexOf(targetId);
          if (fromIdx === -1 || toIdx === -1) return;
          const next = [...orderedTopIds];
          [next[fromIdx], next[toIdx]] = [next[toIdx], next[fromIdx]];
          onUpdateListOrders({ topNavOrder: next });
        };

        const handleDropTopTab = (fromId: TopNavTabKey, toId: TopNavTabKey) => {
          if (!onUpdateListOrders || fromId === toId) return;
          const fromIdx = orderedTopIds.indexOf(fromId);
          const toIdx = orderedTopIds.indexOf(toId);
          if (fromIdx === -1 || toIdx === -1) return;
          const next = [...orderedTopIds];
          const [moved] = next.splice(fromIdx, 1);
          next.splice(toIdx, 0, moved);
          onUpdateListOrders({ topNavOrder: next });
        };

        const handleSetTopColor = (id: TopNavTabKey, color: SubPageTabColorId) => {
          if (!onUpdateListOrders) return;
          const nextColors = { ...tabColors };
          if (color === 'default') {
            delete nextColors[`top:${id}`];
          } else {
            nextColors[`top:${id}`] = color;
          }
          onUpdateListOrders({ tabColors: nextColors });
        };

        const handleResetTopBar = () => {
          if (!onUpdateListOrders) return;
          const nextColors = { ...tabColors };
          for (const id of DEFAULT_TOP_NAV_ORDER) {
            delete nextColors[`top:${id}`];
          }
          onUpdateListOrders({
            topNavOrder: [...DEFAULT_TOP_NAV_ORDER],
            tabColors: nextColors,
          });
        };

        const activeNormalizedId: TopNavTabKey =
          activeTab === 'nominierung' ? 'kader' : (activeTab as TopNavTabKey);
        const focusedEditId: TopNavTabKey = visibleTopTabs.includes(editingTopTabId)
          ? editingTopTabId
          : visibleTopTabs[0] || 'uebersicht';
        const focusedEditMeta = topMeta[focusedEditId];
        const focusedVisibleIdx = visibleTopTabs.indexOf(focusedEditId);
        const focusedColor: SubPageTabColorId = tabColors[`top:${focusedEditId}`] || 'default';

        return (
          <div className="hidden lg:block border-t border-slate-300/90 bg-slate-100/95 relative">
            <nav
              aria-label="Hauptnavigation"
              data-design-allow-nav="true"
              className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2.5 flex items-end justify-between gap-1 overflow-x-auto no-scrollbar"
            >
              <div className="flex items-end gap-1 min-w-0">
                {visibleTopTabs.map((tabId) => {
                  const meta = topMeta[tabId];
                  const isActive =
                    tabId === 'kader'
                      ? activeTab === 'kader' || activeTab === 'nominierung'
                      : activeTab === tabId;
                  const customColor = tabColors[`top:${tabId}`];
                  const { tabClass, dotClass } = getRegisterTabClasses(
                    isActive,
                    customColor,
                    meta.tone
                  );
                  const isDragging = draggedTopTabId === tabId;
                  const isDragOver =
                    dragOverTopTabId === tabId && draggedTopTabId !== tabId;

                  return (
                    <div
                      key={tabId}
                      draggable={canCustomizeTopNav}
                      onDragStart={(e) => {
                        if (!canCustomizeTopNav) return;
                        setDraggedTopTabId(tabId);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', tabId);
                      }}
                      onDragOver={(e) => {
                        if (!canCustomizeTopNav || !draggedTopTabId) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverTopTabId !== tabId) {
                          setDragOverTopTabId(tabId);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverTopTabId === tabId) {
                          setDragOverTopTabId(null);
                        }
                      }}
                      onDrop={(e) => {
                        if (!canCustomizeTopNav || !draggedTopTabId) return;
                        e.preventDefault();
                        handleDropTopTab(draggedTopTabId, tabId);
                        setDraggedTopTabId(null);
                        setDragOverTopTabId(null);
                      }}
                      onDragEnd={() => {
                        setDraggedTopTabId(null);
                        setDragOverTopTabId(null);
                      }}
                      onContextMenu={(e) => {
                        if (!canCustomizeTopNav) return;
                        e.preventDefault();
                        setEditingTopTabId(tabId);
                        setIsTopNavCustomizing(true);
                      }}
                      className={`flex items-center rounded-t-xl rounded-b-none border border-b-0 select-none whitespace-nowrap shrink-0 ${tabClass} ${
                        isActive
                          ? 'z-10 -mb-px pt-[6px] pb-[5px] px-0.5 shadow-[0_-2px_6px_rgba(15,23,42,0.08)]'
                          : 'mb-0 pt-[3px] pb-[2px] opacity-90 hover:opacity-100'
                      } ${isDragging ? 'opacity-45' : ''} ${
                        isDragOver ? 'ring-2 ring-red-500 ring-offset-1' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTab(tabId);
                          if (isTopNavCustomizing) {
                            setEditingTopTabId(tabId);
                          }
                        }}
                        title={
                          canCustomizeTopNav
                            ? `${meta.title || meta.label} (Ziehen zum Verschieben · Rechtsklick für Farbe)`
                            : meta.title || meta.label
                        }
                        className={`flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'px-3 py-0.5 text-[12px] font-extrabold'
                            : 'px-2.5 py-0.5 text-[11.5px] font-bold'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass} ${
                            isActive || (customColor && customColor !== 'default')
                              ? 'opacity-100'
                              : 'opacity-65'
                          }`}
                        />
                        <span className="shrink-0 flex items-center">{meta.icon}</span>
                        <span className="tabular-nums">{meta.label}</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {canCustomizeTopNav && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingTopTabId(activeNormalizedId);
                    setIsTopNavCustomizing((prev) => !prev);
                  }}
                  title="Hauptnavigation verschieben & farblich anpassen"
                  aria-label="Hauptnavigation verschieben & farblich anpassen"
                  className={`mb-[3px] ml-1 w-7 h-7 inline-flex items-center justify-center rounded-full border text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isTopNavCustomizing
                      ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                      : hasCustomTopColor || isCustomTopOrder
                      ? 'bg-white hover:bg-slate-50 border-red-300 text-red-700'
                      : 'bg-white/80 hover:bg-white border-slate-300 text-slate-700'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}
            </nav>

            {canCustomizeTopNav && isTopNavCustomizing && focusedEditMeta && (
              <div className="bg-white border-t border-b border-slate-300 shadow-lg px-4 sm:px-6 lg:px-8 py-2 z-50">
                <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1 mr-1">
                      <ArrowLeftRight className="w-3.5 h-3.5 text-red-600" />
                      <span>Nav-Tab:</span>
                    </span>

                    <select
                      value={focusedEditId}
                      onChange={(e) => setEditingTopTabId(e.target.value as TopNavTabKey)}
                      aria-label="Navigations-Tab auswählen"
                      className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                    >
                      {visibleTopTabs.map((id) => (
                        <option key={id} value={id}>
                          {topMeta[id].label}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1 ml-1 pl-2 border-l border-slate-300">
                      <button
                        type="button"
                        disabled={focusedVisibleIdx <= 0}
                        onClick={() => handleMoveTopTab(focusedEditId, -1)}
                        title={`${focusedEditMeta.label} nach links verschieben`}
                        className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-[11px] font-bold disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-default"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Links</span>
                      </button>
                      <button
                        type="button"
                        disabled={
                          focusedVisibleIdx === -1 ||
                          focusedVisibleIdx >= visibleTopTabs.length - 1
                        }
                        onClick={() => handleMoveTopTab(focusedEditId, 1)}
                        title={`${focusedEditMeta.label} nach rechts verschieben`}
                        className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-[11px] font-bold disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-default"
                      >
                        <span>Rechts</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
                      <span className="text-[10px] font-bold text-slate-500 mr-1">Farbe:</span>
                      {REGISTER_TAB_COLORS.map((colorOpt) => {
                        const isColorActive = focusedColor === colorOpt.id;
                        return (
                          <button
                            key={colorOpt.id}
                            type="button"
                            onClick={() => handleSetTopColor(focusedEditId, colorOpt.id)}
                            title={`Tab-Farbe: ${colorOpt.label}`}
                            aria-label={`Tab-Farbe ${colorOpt.label}`}
                            className={`w-4 h-4 rounded-full border transition-transform cursor-pointer flex items-center justify-center ${colorOpt.swatchClass} ${
                              isColorActive
                                ? 'ring-2 ring-offset-1 ring-slate-900 scale-110'
                                : 'hover:scale-110'
                            }`}
                          >
                            {isColorActive && colorOpt.id !== 'default' && (
                              <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {(isCustomTopOrder || hasCustomTopColor) && (
                      <button
                        type="button"
                        onClick={handleResetTopBar}
                        title="Hauptnavigation & Farben zurücksetzen"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-slate-700 hover:text-rose-700 text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Standard</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setIsTopNavCustomizing(false)}
                      title="Schließen"
                      className="p-1 rounded-lg bg-slate-200/80 hover:bg-slate-300 text-slate-700 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </header>
    <div className="h-[61px] lg:h-[105px] shrink-0" aria-hidden="true" />
    </>
  );
};
