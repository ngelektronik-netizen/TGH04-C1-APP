import React, { useMemo, useState } from 'react';
import {
  CarpoolRide,
  CarpoolRequest,
  UserRole,
  TeamEvent,
  Player,
  UiCustomListOrders,
  SubPageTabColorId,
} from '../types/football';
import {
  Car,
  Users,
  Clock,
  MapPin,
  Plus,
  Check,
  X,
  Phone,
  MessageCircle,
  Calendar,
  Search,
  Save,
  Pencil,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  RotateCcw,
  Trophy,
  Activity,
  Palette,
} from 'lucide-react';
import { SectionBannerContainer, SectionBannerEditButton } from './SectionBannerCustomizer';
import { applyManualListOrder, moveKeyInList, stepKeyInList } from '../utils/listOrder';
import { isCalendarEventCancelled } from '../utils/playerStats';
import { REGISTER_TAB_COLORS } from './SubPageTabBar';

interface StripThemeClasses {
  card: string;
  icon: string;
  stripBorder: string;
  selectedTab: string;
  inactiveTab: string;
  selectedTitle: string;
  pill: string;
  activeBtn: string;
  addBtn: string;
}

const STRIP_THEME_STYLES: Record<Exclude<SubPageTabColorId, 'default'>, StripThemeClasses> = {
  red: {
    card: 'bg-white border-red-200/80',
    icon: 'text-red-600',
    stripBorder: 'border-red-500',
    selectedTab: 'bg-white border-red-500 border-t-2 border-x-2 border-b-0 -mb-[2px] pb-3 pt-2.5 px-2.5 shadow-sm z-10',
    inactiveTab: 'bg-red-50/45 hover:bg-white border-red-200 border-b-0 pt-2 pb-2 px-2.5 text-slate-700',
    selectedTitle: 'text-red-700',
    pill: 'bg-red-50 hover:bg-red-100 border-red-200 text-red-700',
    activeBtn: 'bg-red-600 text-white border-red-700',
    addBtn: 'bg-red-600 hover:bg-red-500 text-white',
  },
  blue: {
    card: 'bg-white border-blue-200/80',
    icon: 'text-blue-600',
    stripBorder: 'border-blue-500',
    selectedTab: 'bg-white border-blue-500 border-t-2 border-x-2 border-b-0 -mb-[2px] pb-3 pt-2.5 px-2.5 shadow-sm z-10',
    inactiveTab: 'bg-blue-50/45 hover:bg-white border-blue-200 border-b-0 pt-2 pb-2 px-2.5 text-slate-700',
    selectedTitle: 'text-blue-700',
    pill: 'bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-700',
    activeBtn: 'bg-blue-600 text-white border-blue-700',
    addBtn: 'bg-blue-600 hover:bg-blue-500 text-white',
  },
  emerald: {
    card: 'bg-white border-emerald-200/80',
    icon: 'text-emerald-600',
    stripBorder: 'border-emerald-600',
    selectedTab: 'bg-white border-emerald-600 border-t-2 border-x-2 border-b-0 -mb-[2px] pb-3 pt-2.5 px-2.5 shadow-sm z-10',
    inactiveTab: 'bg-emerald-50/45 hover:bg-white border-emerald-200 border-b-0 pt-2 pb-2 px-2.5 text-slate-700',
    selectedTitle: 'text-emerald-700',
    pill: 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800',
    activeBtn: 'bg-emerald-600 text-white border-emerald-700',
    addBtn: 'bg-emerald-600 hover:bg-emerald-500 text-white',
  },
  amber: {
    card: 'bg-white border-amber-200/80',
    icon: 'text-amber-600',
    stripBorder: 'border-amber-500',
    selectedTab: 'bg-white border-amber-500 border-t-2 border-x-2 border-b-0 -mb-[2px] pb-3 pt-2.5 px-2.5 shadow-sm z-10',
    inactiveTab: 'bg-amber-50/45 hover:bg-white border-amber-200 border-b-0 pt-2 pb-2 px-2.5 text-slate-700',
    selectedTitle: 'text-amber-800',
    pill: 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800',
    activeBtn: 'bg-amber-500 text-white border-amber-600',
    addBtn: 'bg-amber-600 hover:bg-amber-500 text-white',
  },
  violet: {
    card: 'bg-white border-violet-200/80',
    icon: 'text-violet-600',
    stripBorder: 'border-violet-600',
    selectedTab: 'bg-white border-violet-600 border-t-2 border-x-2 border-b-0 -mb-[2px] pb-3 pt-2.5 px-2.5 shadow-sm z-10',
    inactiveTab: 'bg-violet-50/45 hover:bg-white border-violet-200 border-b-0 pt-2 pb-2 px-2.5 text-slate-700',
    selectedTitle: 'text-violet-700',
    pill: 'bg-violet-50 hover:bg-violet-100 border-violet-200 text-violet-700',
    activeBtn: 'bg-violet-600 text-white border-violet-700',
    addBtn: 'bg-violet-600 hover:bg-violet-500 text-white',
  },
  sky: {
    card: 'bg-white border-sky-200/80',
    icon: 'text-sky-600',
    stripBorder: 'border-sky-500',
    selectedTab: 'bg-white border-sky-500 border-t-2 border-x-2 border-b-0 -mb-[2px] pb-3 pt-2.5 px-2.5 shadow-sm z-10',
    inactiveTab: 'bg-sky-50/45 hover:bg-white border-sky-200 border-b-0 pt-2 pb-2 px-2.5 text-slate-700',
    selectedTitle: 'text-sky-700',
    pill: 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-700',
    activeBtn: 'bg-sky-600 text-white border-sky-700',
    addBtn: 'bg-sky-600 hover:bg-sky-500 text-white',
  },
  indigo: {
    card: 'bg-white border-indigo-200/80',
    icon: 'text-indigo-600',
    stripBorder: 'border-indigo-600',
    selectedTab: 'bg-white border-indigo-600 border-t-2 border-x-2 border-b-0 -mb-[2px] pb-3 pt-2.5 px-2.5 shadow-sm z-10',
    inactiveTab: 'bg-indigo-50/45 hover:bg-white border-indigo-200 border-b-0 pt-2 pb-2 px-2.5 text-slate-700',
    selectedTitle: 'text-indigo-700',
    pill: 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-700',
    activeBtn: 'bg-indigo-600 text-white border-indigo-700',
    addBtn: 'bg-indigo-600 hover:bg-indigo-500 text-white',
  },
  rose: {
    card: 'bg-white border-rose-200/80',
    icon: 'text-rose-600',
    stripBorder: 'border-rose-500',
    selectedTab: 'bg-white border-rose-500 border-t-2 border-x-2 border-b-0 -mb-[2px] pb-3 pt-2.5 px-2.5 shadow-sm z-10',
    inactiveTab: 'bg-rose-50/45 hover:bg-white border-rose-200 border-b-0 pt-2 pb-2 px-2.5 text-slate-700',
    selectedTitle: 'text-rose-700',
    pill: 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700',
    activeBtn: 'bg-rose-600 text-white border-rose-700',
    addBtn: 'bg-rose-600 hover:bg-rose-500 text-white',
  },
  teal: {
    card: 'bg-white border-teal-200/80',
    icon: 'text-teal-600',
    stripBorder: 'border-teal-600',
    selectedTab: 'bg-white border-teal-600 border-t-2 border-x-2 border-b-0 -mb-[2px] pb-3 pt-2.5 px-2.5 shadow-sm z-10',
    inactiveTab: 'bg-teal-50/45 hover:bg-white border-teal-200 border-b-0 pt-2 pb-2 px-2.5 text-slate-700',
    selectedTitle: 'text-teal-700',
    pill: 'bg-teal-50 hover:bg-teal-100 border-teal-200 text-teal-800',
    activeBtn: 'bg-teal-600 text-white border-teal-700',
    addBtn: 'bg-teal-600 hover:bg-teal-500 text-white',
  },
  slate: {
    card: 'bg-white border-slate-300',
    icon: 'text-slate-700',
    stripBorder: 'border-slate-800',
    selectedTab: 'bg-white border-slate-800 border-t-2 border-x-2 border-b-0 -mb-[2px] pb-3 pt-2.5 px-2.5 shadow-sm z-10',
    inactiveTab: 'bg-slate-100/80 hover:bg-white border-slate-300 border-b-0 pt-2 pb-2 px-2.5 text-slate-700',
    selectedTitle: 'text-slate-900',
    pill: 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800',
    activeBtn: 'bg-slate-800 text-white border-slate-900',
    addBtn: 'bg-slate-800 hover:bg-slate-700 text-white',
  },
};

function resolveStripTheme(
  savedColor: SubPageTabColorId | undefined,
  fallbackColor: Exclude<SubPageTabColorId, 'default'>
): { colorId: SubPageTabColorId; theme: StripThemeClasses } {
  const effectiveKey =
    savedColor && savedColor !== 'default' && STRIP_THEME_STYLES[savedColor]
      ? savedColor
      : fallbackColor;
  return {
    colorId: savedColor || 'default',
    theme: STRIP_THEME_STYLES[effectiveKey],
  };
}

interface FahrgemeinschaftenViewProps {
  rides: CarpoolRide[];
  requests: CarpoolRequest[];
  events: TeamEvent[];
  players?: Player[];
  userRole: UserRole;
  currentUsername: string;
  onAddRide: (ride: Omit<CarpoolRide, 'id'>) => void;
  onBookSeat: (rideId: string, passengerName: string) => void;
  onFreeSeat: (rideId: string, passengerName: string) => void;
  onDeleteRide: (rideId: string) => void;
  onUpdateRide?: (rideId: string, updated: Partial<Omit<CarpoolRide, 'id'>>) => void;
  onAddRequest: (req: Omit<CarpoolRequest, 'id' | 'status'>) => void;
  onAssignRequestToRide: (requestId: string, rideId: string, playerName: string) => void;
  onDeleteRequest: (requestId: string) => void;
  onOpenLogin?: () => void;
  onManualSave?: () => void;
  isManualSavedSuccess?: boolean;
  listOrders?: UiCustomListOrders;
  onUpdateListOrders?: (patch: Partial<UiCustomListOrders>) => void;
  embedded?: boolean;
}

function parseIsoLocalDate(dateStr?: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

function formatGermanDateCompact(dateStr?: string): string {
  const d = parseIsoLocalDate(dateStr);
  if (!d) return dateStr || '';
  return d.toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getFullMatchOpponentName(ev: TeamEvent): string {
  const cleanTitle = (ev.title || '')
    .replace(/^(Meisterschaft|Kreispokal|Freundschaftsspiel|Turnier|Pokal)\s*:\s*/i, '')
    .trim();
  const vsParts = cleanTitle.split(/\s+vs\.?\s+/i);
  if (vsParts.length >= 2) {
    const nonHilgen = vsParts.find((part) => !part.toLowerCase().includes('hilgen'));
    if (nonHilgen && nonHilgen.trim()) return nonHilgen.trim();
  }
  if (ev.opponent && ev.opponent.trim() && ev.opponent.trim().toLowerCase() !== 'gegner') {
    return ev.opponent.trim();
  }
  return cleanTitle || ev.title;
}

function getFullTrainingWeekdayName(ev: TeamEvent): string {
  const d = parseIsoLocalDate(ev.date);
  if (d) {
    const wd = d.toLocaleDateString('de-DE', { weekday: 'long' });
    if (wd) return wd.charAt(0).toUpperCase() + wd.slice(1);
  }
  return ev.title || 'Training';
}

function formatEventOptionTitle(ev: TeamEvent): string {
  if (ev.type === 'training') {
    return `Training ${getFullTrainingWeekdayName(ev)} (${formatGermanDateCompact(ev.date)})`;
  }
  return `${ev.title} (${ev.date})`;
}

function matchesCarpoolEvent(
  itemEventId: string | undefined,
  itemTitle: string | undefined,
  itemDate: string | undefined,
  ev: TeamEvent,
  treatDateAsEventDate = true
): boolean {
  if (itemEventId && itemEventId === ev.id) return true;
  const norm = (s = '') => s.toLowerCase().replace(/[^a-z0-9äöüß]+/g, ' ').trim();
  const titleNorm = norm(itemTitle || '');
  const evTitleNorm = norm(ev.title);
  const oppNorm = norm(getFullMatchOpponentName(ev));
  const rawTitle = itemTitle || '';
  const hasIsoDateInTitle = Boolean(ev.date && rawTitle.includes(ev.date));
  const germanDateCompact = formatGermanDateCompact(ev.date);
  const hasDeDateInTitle = Boolean(germanDateCompact && rawTitle.includes(germanDateCompact));
  const sameDate = Boolean(
    hasIsoDateInTitle || hasDeDateInTitle || (treatDateAsEventDate && itemDate && itemDate === ev.date)
  );

  if (ev.type === 'training') {
    if (!sameDate) return false;
    const weekdayNorm = norm(getFullTrainingWeekdayName(ev));
    return (
      titleNorm.includes('training') ||
      (weekdayNorm.length > 0 && titleNorm.includes(weekdayNorm)) ||
      (evTitleNorm.length > 0 && titleNorm.includes(evTitleNorm))
    );
  }

  if (sameDate) {
    if (oppNorm && titleNorm.includes(oppNorm)) return true;
    if (evTitleNorm && titleNorm.includes(evTitleNorm)) return true;
    if (hasIsoDateInTitle || hasDeDateInTitle) return true;
  }

  if (
    oppNorm.length >= 4 &&
    titleNorm.includes(oppNorm) &&
    (!treatDateAsEventDate || !itemDate || itemDate === ev.date)
  ) {
    return true;
  }

  return false;
}

function buildStripEvents(
  upcomingPool: TeamEvent[],
  pinnedIds?: string[],
  hiddenIds?: string[],
  orderIds?: string[],
  limit = 3
): TeamEvent[] {
  const hiddenSet = new Set(hiddenIds || []);
  const pinnedSet = new Set(pinnedIds || []);
  const eligible = upcomingPool.filter((ev) => !hiddenSet.has(ev.id));
  const selected: TeamEvent[] = [];
  const selectedIds = new Set<string>();

  for (const ev of eligible) {
    if (pinnedSet.has(ev.id)) {
      selected.push(ev);
      selectedIds.add(ev.id);
    }
  }
  for (const ev of eligible) {
    if (selected.length >= limit) break;
    if (!selectedIds.has(ev.id)) {
      selected.push(ev);
      selectedIds.add(ev.id);
    }
  }

  return applyManualListOrder(selected, orderIds, (ev) => ev.id);
}

interface RosterOrCustomNameFieldProps {
  value: string;
  onChange: (next: string) => void;
  players: Player[];
  driverMode?: boolean;
  placeholder?: string;
  required?: boolean;
  autoFocus?: boolean;
  compact?: boolean;
  onEnterKey?: () => void;
}

const RosterOrCustomNameField: React.FC<RosterOrCustomNameFieldProps> = ({
  value,
  onChange,
  players,
  driverMode = false,
  placeholder = 'Name eingeben...',
  required = false,
  autoFocus = false,
  compact = false,
  onEnterKey,
}) => {
  const options = useMemo(() => {
    const active = [...players]
      .filter((p) => !p.isOffline)
      .sort(
        (a, b) =>
          (Number(a.number) || 999) - (Number(b.number) || 999) ||
          a.firstName.localeCompare(b.firstName, 'de')
      );
    return active.map((p) =>
      driverMode
        ? {
            value: `Familie ${p.firstName}`,
            label: `Familie ${p.firstName} (#${p.number} ${p.lastName})`,
          }
        : {
            value: p.firstName,
            label: `#${p.number} ${p.firstName} ${p.lastName}`,
          }
    );
  }, [players, driverMode]);

  const matchedOption = useMemo(() => {
    const vNorm = value.trim().toLowerCase();
    if (!vNorm) return undefined;
    return options.find((opt) => opt.value.toLowerCase() === vNorm);
  }, [options, value]);

  const [forceCustom, setForceCustom] = useState<boolean>(() =>
    Boolean(value.trim() && !options.some((o) => o.value.toLowerCase() === value.trim().toLowerCase()))
  );

  const selectVal = forceCustom
    ? '__custom__'
    : matchedOption
    ? matchedOption.value
    : value.trim()
    ? '__custom__'
    : '';

  const showCustomInput = forceCustom || selectVal === '__custom__';

  return (
    <div className="space-y-1.5">
      {options.length > 0 && (
        <select
          value={selectVal}
          onChange={(e) => {
            const nextVal = e.target.value;
            if (nextVal === '__custom__') {
              setForceCustom(true);
              if (matchedOption) {
                onChange('');
              }
            } else {
              setForceCustom(false);
              onChange(nextVal);
            }
          }}
          className={`w-full bg-slate-50 border border-slate-300 rounded-xl px-3 ${
            compact ? 'py-1.5' : 'py-2'
          } text-slate-900 font-bold text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/25 cursor-pointer`}
        >
          <option value="">
            {driverMode
              ? '— Familie / Fahrer aus Kader wählen —'
              : '— Spieler aus Kader wählen —'}
          </option>
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
          <option value="__custom__">✎ Eigenen Namen manuell eingeben...</option>
        </select>
      )}

      {(showCustomInput || options.length === 0) && (
        <input
          type="text"
          required={required}
          autoFocus={autoFocus || forceCustom}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && onEnterKey) {
              e.preventDefault();
              onEnterKey();
            }
          }}
          placeholder={placeholder}
          className={`w-full bg-white border border-slate-300 rounded-xl px-3 ${
            compact ? 'py-1.5' : 'py-2'
          } text-slate-900 font-bold text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/25`}
        />
      )}
    </div>
  );
};

export const FahrgemeinschaftenView: React.FC<FahrgemeinschaftenViewProps> = ({
  rides,
  requests,
  events,
  players = [],
  userRole,
  currentUsername,
  onAddRide,
  onBookSeat,
  onFreeSeat,
  onDeleteRide,
  onUpdateRide,
  onAddRequest,
  onAssignRequestToRide,
  onDeleteRequest,
  onOpenLogin,
  onManualSave,
  isManualSavedSuccess,
  listOrders,
  onUpdateListOrders,
  embedded = false,
}) => {
  const isAdmin = userRole === 'admin' || userRole === 'admin2';
  const isAdminOrTrainer = isAdmin || userRole === 'trainer';
  const isReadOnlyGuest = userRole === 'guest';

  // Modals state
  const [isNewRideModalOpen, setIsNewRideModalOpen] = useState(false);
  const [isNewRequestModalOpen, setIsNewRequestModalOpen] = useState(false);
  const [bookingModalRide, setBookingModalRide] = useState<CarpoolRide | null>(null);
  const [assignModalRequest, setAssignModalRequest] = useState<CarpoolRequest | null>(null);
  const [editingRide, setEditingRide] = useState<CarpoolRide | null>(null);

  // Selected Register Event Filter (Top Left: 3 Next Matches, Top Right: 3 Next Trainings)
  const [selectedRegisterEventId, setSelectedRegisterEventId] = useState<string | null>(null);
  const [stripEditScope, setStripEditScope] = useState<'none' | 'matches' | 'trainings'>('none');
  const [colorPickerScope, setColorPickerScope] = useState<'none' | 'matches' | 'trainings'>('none');
  const [addStripMatchId, setAddStripMatchId] = useState<string>('');
  const [addStripTrainingId, setAddStripTrainingId] = useState<string>('');
  const [dragStripId, setDragStripId] = useState<{ scope: 'matches' | 'trainings'; id: string } | null>(
    null
  );

  const { colorId: matchStripColorId, theme: matchTheme } = resolveStripTheme(
    listOrders?.tabColors?.['fahrgemeinschaft:matches'],
    'red'
  );
  const { colorId: trainingStripColorId, theme: trainingTheme } = resolveStripTheme(
    listOrders?.tabColors?.['fahrgemeinschaft:trainings'],
    'emerald'
  );

  const handleSetStripColor = (scope: 'matches' | 'trainings', colorId: SubPageTabColorId) => {
    if (!onUpdateListOrders) return;
    const key = scope === 'matches' ? 'fahrgemeinschaft:matches' : 'fahrgemeinschaft:trainings';
    onUpdateListOrders({
      tabColors: {
        ...(listOrders?.tabColors || {}),
        [key]: colorId,
      },
    });
  };

  const todayIso = new Date().toLocaleDateString('en-CA');

  const upcomingMatchPool = useMemo(
    () =>
      events
        .filter(
          (ev) =>
            !ev.isArchived &&
            !ev.isCompleted &&
            !isCalendarEventCancelled(ev) &&
            (ev.type === 'spiel' || ev.type === 'turnier') &&
            ev.date >= todayIso
        )
        .sort((a, b) => {
          const dc = a.date.localeCompare(b.date);
          if (dc !== 0) return dc;
          return (a.time || '').localeCompare(b.time || '');
        }),
    [events, todayIso]
  );

  const upcomingTrainingPool = useMemo(
    () =>
      events
        .filter(
          (ev) =>
            !ev.isArchived &&
            !ev.isCompleted &&
            !isCalendarEventCancelled(ev) &&
            ev.type === 'training' &&
            ev.date >= todayIso
        )
        .sort((a, b) => {
          const dc = a.date.localeCompare(b.date);
          if (dc !== 0) return dc;
          return (a.time || '').localeCompare(b.time || '');
        }),
    [events, todayIso]
  );

  const matchStripEvents = useMemo(
    () =>
      buildStripEvents(
        upcomingMatchPool,
        listOrders?.carpoolPinnedMatchIds,
        listOrders?.carpoolHiddenMatchIds,
        listOrders?.carpoolMatchOrder,
        3
      ),
    [
      upcomingMatchPool,
      listOrders?.carpoolPinnedMatchIds,
      listOrders?.carpoolHiddenMatchIds,
      listOrders?.carpoolMatchOrder,
    ]
  );

  const trainingStripEvents = useMemo(
    () =>
      buildStripEvents(
        upcomingTrainingPool,
        listOrders?.carpoolPinnedTrainingIds,
        listOrders?.carpoolHiddenTrainingIds,
        listOrders?.carpoolTrainingOrder,
        3
      ),
    [
      upcomingTrainingPool,
      listOrders?.carpoolPinnedTrainingIds,
      listOrders?.carpoolHiddenTrainingIds,
      listOrders?.carpoolTrainingOrder,
    ]
  );

  const selectedRegisterEvent = useMemo(
    () =>
      selectedRegisterEventId
        ? events.find((ev) => ev.id === selectedRegisterEventId) || null
        : null,
    [events, selectedRegisterEventId]
  );

  const sortedAllUpcomingForSelect = useMemo(
    () =>
      [...events]
        .filter((ev) => !ev.isArchived && !isCalendarEventCancelled(ev) && ev.date >= todayIso)
        .sort((a, b) => {
          const dc = a.date.localeCompare(b.date);
          if (dc !== 0) return dc;
          return (a.time || '').localeCompare(b.time || '');
        }),
    [events, todayIso]
  );

  const defaultEventOption =
    selectedRegisterEvent || upcomingMatchPool[0] || upcomingTrainingPool[0] || events[0];

  // Booking seat state
  const [passengerInputName, setPassengerInputName] = useState(currentUsername);

  // New Ride Form state
  const [driverName, setDriverName] = useState(`Familie ${currentUsername.split(' ')[0]}`);
  const [totalSeats, setTotalSeats] = useState(5); // Default 5-seater: 1 driver + 4 passengers
  const [departureLocation, setDepartureLocation] = useState(
    'Kuno-Hendrichs-Sportanlage Hilgen (Parkplatz Vereinsheim)'
  );
  const [departureTime, setDepartureTime] = useState('11:45 Uhr');
  const [targetEventId, setTargetEventId] = useState<string>(defaultEventOption?.id || '');
  const [targetEventTitle, setTargetEventTitle] = useState(
    defaultEventOption
      ? formatEventOptionTitle(defaultEventOption)
      : 'Auswärtsspiel vs. SSV Lützenkirchen'
  );
  const [driverPhone, setDriverPhone] = useState('0170 1234567');
  const [rideNotes, setRideNotes] = useState('Kofferraum hat Platz für Sporttaschen und Bälle.');

  // Edit Ride Form state (Admin)
  const [editDriverName, setEditDriverName] = useState('');
  const [editTotalSeats, setEditTotalSeats] = useState(5);
  const [editDepartureLocation, setEditDepartureLocation] = useState('');
  const [editDepartureTime, setEditDepartureTime] = useState('');
  const [editTargetEventId, setEditTargetEventId] = useState<string>('');
  const [editTargetEventTitle, setEditTargetEventTitle] = useState('');
  const [editDriverPhone, setEditDriverPhone] = useState('');
  const [editRideNotes, setEditRideNotes] = useState('');
  const [editPassengers, setEditPassengers] = useState<string[]>([]);
  const [editNewPassenger, setEditNewPassenger] = useState('');

  // New Request Form state
  const [reqPlayerName, setReqPlayerName] = useState(currentUsername);
  const [reqContactPerson, setReqContactPerson] = useState(`Familie ${currentUsername.split(' ')[0]}`);
  const [reqPhone, setReqPhone] = useState('0176 1234567');
  const [reqPickupLocation, setReqPickupLocation] = useState('Burscheid Mitte / Kaltenherberg');
  const [reqEventId, setReqEventId] = useState<string>(defaultEventOption?.id || '');
  const [reqEventTitle, setReqEventTitle] = useState(
    defaultEventOption
      ? formatEventOptionTitle(defaultEventOption)
      : 'Auswärtsspiel vs. SSV Lützenkirchen'
  );
  const [reqDesiredTime, setReqDesiredTime] = useState('ca. 11:30 - 11:45 Uhr');
  const [reqNotes, setReqNotes] = useState('Eltern arbeiten / kein eigenes Auto verfügbar.');

  // Filter tabs
  const [activeFilter, setActiveFilter] = useState<'alle' | 'freie-plaetze' | 'gesuche'>('alle');
  const [searchQuery, setSearchQuery] = useState('');

  const openNewRideModal = () => {
    const preEv = selectedRegisterEvent || upcomingMatchPool[0] || upcomingTrainingPool[0] || null;
    if (preEv) {
      setTargetEventId(preEv.id);
      setTargetEventTitle(formatEventOptionTitle(preEv));
      if (preEv.type === 'training') {
        setDepartureTime(preEv.time ? `${preEv.time} Uhr` : '18:00 Uhr');
      } else {
        setDepartureTime(preEv.meetingTime || preEv.time || '11:45 Uhr');
      }
    }
    setIsNewRideModalOpen(true);
  };

  const openNewRequestModal = () => {
    const preEv = selectedRegisterEvent || upcomingMatchPool[0] || upcomingTrainingPool[0] || null;
    if (preEv) {
      setReqEventId(preEv.id);
      setReqEventTitle(formatEventOptionTitle(preEv));
    }
    setIsNewRequestModalOpen(true);
  };

  const handleCreateRideSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyGuest) return;
    if (!driverName.trim()) return;
    const matchedEv = events.find((ev) => ev.id === targetEventId);

    onAddRide({
      driverName: driverName.trim(),
      totalSeats: Number(totalSeats),
      passengers: [], // initially 0 passengers, all seats free
      departureLocation: departureLocation.trim(),
      departureTime: departureTime.trim(),
      targetEventId: matchedEv?.id,
      targetEventDate: matchedEv?.date,
      targetEventTitle: matchedEv ? formatEventOptionTitle(matchedEv) : targetEventTitle.trim(),
      driverPhone: driverPhone.trim() || undefined,
      notes: rideNotes.trim() || undefined,
    });

    setIsNewRideModalOpen(false);
  };

  const openEditRideModal = (ride: CarpoolRide) => {
    setEditingRide(ride);
    setEditDriverName(ride.driverName || '');
    setEditTotalSeats(Number(ride.totalSeats) || 5);
    setEditDepartureLocation(ride.departureLocation || '');
    setEditDepartureTime(ride.departureTime || '');
    const matchedEv =
      (ride.targetEventId && events.find((ev) => ev.id === ride.targetEventId)) ||
      events.find((ev) =>
        matchesCarpoolEvent(ride.targetEventId, ride.targetEventTitle, ride.targetEventDate, ev, true)
      );
    setEditTargetEventId(matchedEv?.id || '');
    setEditTargetEventTitle(ride.targetEventTitle || '');
    setEditDriverPhone(ride.driverPhone || '');
    setEditRideNotes(ride.notes || '');
    setEditPassengers(Array.isArray(ride.passengers) ? [...ride.passengers] : []);
    setEditNewPassenger('');
  };

  const handleEditRideSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminOrTrainer || !editingRide || !onUpdateRide) return;
    if (!editDriverName.trim()) return;
    const matchedEv = events.find((ev) => ev.id === editTargetEventId);
    const maxPassengers = Math.max(1, Number(editTotalSeats) - 1);
    onUpdateRide(editingRide.id, {
      driverName: editDriverName.trim(),
      totalSeats: Number(editTotalSeats),
      departureLocation: editDepartureLocation.trim(),
      departureTime: editDepartureTime.trim(),
      targetEventId: matchedEv?.id || undefined,
      targetEventDate: matchedEv?.date || editingRide.targetEventDate,
      targetEventTitle: matchedEv
        ? formatEventOptionTitle(matchedEv)
        : editTargetEventTitle.trim() || undefined,
      driverPhone: editDriverPhone.trim() || undefined,
      notes: editRideNotes.trim() || undefined,
      passengers: editPassengers.slice(0, maxPassengers),
    });
    setEditingRide(null);
  };

  const handleCreateRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyGuest) return;
    if (!reqPlayerName.trim()) return;
    const matchedEv = events.find((ev) => ev.id === reqEventId);

    onAddRequest({
      playerName: reqPlayerName.trim(),
      contactPerson: reqContactPerson.trim(),
      phone: reqPhone.trim(),
      pickupLocation: reqPickupLocation.trim(),
      targetEventId: matchedEv?.id,
      targetEventTitle: matchedEv ? formatEventOptionTitle(matchedEv) : reqEventTitle.trim(),
      desiredTime: reqDesiredTime.trim() || undefined,
      notes: reqNotes.trim() || undefined,
      date: matchedEv?.date || new Date().toISOString().split('T')[0],
    });

    setIsNewRequestModalOpen(false);
  };

  const handleConfirmSeatBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyGuest) return;
    if (!bookingModalRide || !passengerInputName.trim()) return;
    onBookSeat(bookingModalRide.id, passengerInputName.trim());
    setBookingModalRide(null);
  };

  const requireAuthAction = (cb: () => void) => {
    if (isReadOnlyGuest) {
      onOpenLogin?.();
      return;
    }
    cb();
  };

  // Strip Customization Helpers (Admin & Trainer)
  const updateStripList = (
    scope: 'matches' | 'trainings',
    patch: {
      order?: string[];
      pinned?: string[];
      hidden?: string[];
    }
  ) => {
    if (!onUpdateListOrders) return;
    if (scope === 'matches') {
      onUpdateListOrders({
        ...(patch.order !== undefined ? { carpoolMatchOrder: patch.order } : {}),
        ...(patch.pinned !== undefined ? { carpoolPinnedMatchIds: patch.pinned } : {}),
        ...(patch.hidden !== undefined ? { carpoolHiddenMatchIds: patch.hidden } : {}),
      });
    } else {
      onUpdateListOrders({
        ...(patch.order !== undefined ? { carpoolTrainingOrder: patch.order } : {}),
        ...(patch.pinned !== undefined ? { carpoolPinnedTrainingIds: patch.pinned } : {}),
        ...(patch.hidden !== undefined ? { carpoolHiddenTrainingIds: patch.hidden } : {}),
      });
    }
  };

  const handleMoveStripEvent = (
    scope: 'matches' | 'trainings',
    eventId: string,
    dir: -1 | 1
  ) => {
    const currentList = scope === 'matches' ? matchStripEvents : trainingStripEvents;
    const keys = currentList.map((e) => e.id);
    const nextKeys = stepKeyInList(keys, eventId, dir === -1 ? 'up' : 'down');
    updateStripList(scope, { order: nextKeys });
  };

  const handleDropStripEvent = (
    scope: 'matches' | 'trainings',
    fromId: string,
    toId: string
  ) => {
    if (!fromId || !toId || fromId === toId) return;
    const currentList = scope === 'matches' ? matchStripEvents : trainingStripEvents;
    const nextKeys = moveKeyInList(
      currentList.map((e) => e.id),
      fromId,
      toId
    );
    updateStripList(scope, { order: nextKeys });
  };

  const handleRemoveStripEvent = (scope: 'matches' | 'trainings', eventId: string) => {
    const curHidden =
      scope === 'matches'
        ? listOrders?.carpoolHiddenMatchIds || []
        : listOrders?.carpoolHiddenTrainingIds || [];
    const curPinned =
      scope === 'matches'
        ? listOrders?.carpoolPinnedMatchIds || []
        : listOrders?.carpoolPinnedTrainingIds || [];
    const nextHidden = Array.from(new Set([...curHidden, eventId]));
    const nextPinned = curPinned.filter((id) => id !== eventId);
    if (selectedRegisterEventId === eventId) setSelectedRegisterEventId(null);
    updateStripList(scope, { hidden: nextHidden, pinned: nextPinned });
  };

  const handleAddStripEvent = (scope: 'matches' | 'trainings', eventId: string) => {
    if (!eventId) return;
    const curHidden =
      scope === 'matches'
        ? listOrders?.carpoolHiddenMatchIds || []
        : listOrders?.carpoolHiddenTrainingIds || [];
    const curPinned =
      scope === 'matches'
        ? listOrders?.carpoolPinnedMatchIds || []
        : listOrders?.carpoolPinnedTrainingIds || [];
    const currentStrip = scope === 'matches' ? matchStripEvents : trainingStripEvents;
    // Pin visible items + newly added item so the strip includes the added card seamlessly
    const nextPinned = Array.from(new Set([...curPinned, ...currentStrip.map((e) => e.id), eventId]));
    const nextHidden = curHidden.filter((id) => id !== eventId);
    updateStripList(scope, { hidden: nextHidden, pinned: nextPinned });
    if (scope === 'matches') setAddStripMatchId('');
    else setAddStripTrainingId('');
  };

  const handleResetStrip = (scope: 'matches' | 'trainings') => {
    updateStripList(scope, { order: [], pinned: [], hidden: [] });
  };

  // Filter logic (combines Selected Register Event + Alle/Freie Plätze/Gesuche + Search)
  const eventScopedRides = selectedRegisterEvent
    ? rides.filter((ride) =>
        matchesCarpoolEvent(
          ride.targetEventId,
          ride.targetEventTitle,
          ride.targetEventDate,
          selectedRegisterEvent,
          true
        )
      )
    : rides;

  const filteredRides = eventScopedRides.filter((ride) => {
    const freeSeatsCount = ride.totalSeats - 1 - ride.passengers.length;
    const matchesFilter =
      activeFilter === 'alle'
        ? true
        : activeFilter === 'freie-plaetze'
        ? freeSeatsCount > 0
        : false;

    const matchesSearch =
      ride.driverName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (ride.targetEventTitle && ride.targetEventTitle.toLowerCase().includes(searchQuery.toLowerCase())) ||
      ride.departureLocation.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ride.passengers.some((p) => p.toLowerCase().includes(searchQuery.toLowerCase()));

    return matchesFilter && matchesSearch;
  });

  const openRequests = requests.filter((r) => {
    if (r.status !== 'offen') return false;
    if (selectedRegisterEvent) {
      const matchesEv = matchesCarpoolEvent(
        r.targetEventId,
        r.targetEventTitle,
        r.date,
        selectedRegisterEvent,
        Boolean(r.targetEventId)
      );
      if (!matchesEv) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        r.playerName.toLowerCase().includes(q) ||
        r.pickupLocation.toLowerCase().includes(q) ||
        (r.targetEventTitle || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <SectionBannerContainer
        sectionId="fahrgemeinschaften"
        defaultBorderClass="border border-slate-300"
        className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm"
      >
        <div className="relative z-10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600 shrink-0 shadow-xs">
              <Car className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black uppercase bg-sky-600 text-white">
                  Fahrgemeinschaften C1
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200">
                  Interaktive Sitzplatz-Belegung
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Fahrgemeinschaften & Mitfahrgelegenheiten
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 font-medium mt-0.5 max-w-2xl leading-snug">
                Interaktiver Sitzplan im Auto: Fahrer (🔴 Rot), belegte Plätze (🔴 Rot), freie Plätze (🟢 Grün zum Anklicken & Eintragen). Mitfahrer ohne eigenes Auto können sich unter <strong>Mitfahrgesuche</strong> eintragen.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 sm:gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-200 shrink-0">
            {isReadOnlyGuest ? (
              <div className="flex flex-wrap items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-xs font-bold text-amber-900">
                <span>🔒 Nur Lesezugriff (Gast) — Zum Eintragen bitte einloggen</span>
                {onOpenLogin && (
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-black transition-colors"
                  >
                    Anmelden →
                  </button>
                )}
              </div>
            ) : (
              <>
                <button
                  onClick={openNewRideModal}
                  className="px-3 py-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 whitespace-nowrap shrink-0"
                  title="Auto für Fahrgemeinschaft bereitstellen"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Fahrt anbieten</span>
                </button>

                <button
                  onClick={openNewRequestModal}
                  className="px-3 py-2 rounded-xl bg-sky-100 hover:bg-sky-200 border border-sky-300 text-sky-900 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 whitespace-nowrap shrink-0"
                  title="Mitfahrgesuch aufgeben"
                >
                  <Users className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span>Suche Fahrt</span>
                </button>

                {!embedded && onManualSave && (
                  <button
                    type="button"
                    onClick={onManualSave}
                    className={`px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                      isManualSavedSuccess
                        ? 'bg-red-700 text-white ring-2 ring-red-300'
                        : 'bg-red-600 hover:bg-red-700 text-white'
                    }`}
                    title="Fahrgemeinschaften speichern"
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
                )}
              </>
            )}

            {!embedded && (
              <SectionBannerEditButton
                sectionId="fahrgemeinschaften"
                label="Fahrgemeinschaften & Mitfahrgelegenheiten"
              />
            )}
          </div>
        </div>

        {/* Legend Bar */}
        <div className="mt-5 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-slate-500 font-bold">Sitzplatz-Legende:</span>
            <div className="flex items-center gap-1.5 font-bold text-red-700">
              <span className="w-3.5 h-3.5 rounded bg-red-600 flex items-center justify-center text-white text-[9px]">
                🔴
              </span>
              <span>Fahrer / Belegt</span>
            </div>
            <div className="flex items-center gap-1.5 font-bold text-emerald-700">
              <span className="w-3.5 h-3.5 rounded bg-emerald-500 flex items-center justify-center text-white text-[9px]">
                🟢
              </span>
              <span>Frei (Klick zum Platz buchen)</span>
            </div>
          </div>

          <span className="text-[11px] text-slate-500 font-semibold">
            {rides.length} registrierte Autos · {openRequests.length} offene Gesuche
          </span>
        </div>
        </div>
      </SectionBannerContainer>

      {/* Dual Excel/Edge Top Register Strip: Left = Nächste 3 Spiele | Right = Nächste 3 Trainings */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* LEFT STRIP: NÄCHSTE 3 SPIELE */}
        <div className={`${matchTheme.card} border rounded-3xl p-3.5 sm:p-4 shadow-xs space-y-2.5`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-slate-900">
              <Trophy className={`w-4 h-4 ${matchTheme.icon} shrink-0`} />
              <span>Nächste Spiele ({matchStripEvents.length})</span>
            </div>
            <div className="flex items-center gap-1.5">
              {selectedRegisterEvent &&
                (selectedRegisterEvent.type === 'spiel' ||
                  selectedRegisterEvent.type === 'turnier') && (
                  <button
                    type="button"
                    onClick={() => setSelectedRegisterEventId(null)}
                    className={`px-2 py-0.5 rounded-lg border text-[10px] font-black transition-colors ${matchTheme.pill}`}
                  >
                    Alle zeigen
                  </button>
                )}
              {isAdminOrTrainer && onUpdateListOrders && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setColorPickerScope((prev) => (prev === 'matches' ? 'none' : 'matches'))
                    }
                    className={`w-7 h-7 rounded-full border inline-flex items-center justify-center transition-colors shrink-0 ${
                      colorPickerScope === 'matches'
                        ? matchTheme.activeBtn
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                    title="Farbe für Nächste Spiele ändern"
                    aria-label="Farbe für Nächste Spiele ändern"
                  >
                    <Palette className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStripEditScope((prev) => (prev === 'matches' ? 'none' : 'matches'))
                    }
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-black transition-colors ${
                      stripEditScope === 'matches'
                        ? matchTheme.activeBtn
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                    title="Spiele-Registerkarten anpassen (verschieben, ausblenden, hinzufügen)"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>Anpassen</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {colorPickerScope === 'matches' && isAdminOrTrainer && onUpdateListOrders && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-[10px]">
              <span className="font-black text-slate-700">Farbe wählen:</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {REGISTER_TAB_COLORS.map((c) => {
                  const isActive = matchStripColorId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSetStripColor('matches', c.id)}
                      title={c.id === 'default' ? 'Standard (Rot)' : c.label}
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-transform hover:scale-110 ${c.swatchClass} ${
                        isActive ? 'ring-2 ring-slate-900 ring-offset-1 scale-110' : ''
                      }`}
                    >
                      {isActive && (
                        <Check
                          className={`w-3 h-3 ${
                            c.id === 'default' ? 'text-slate-800' : 'text-white'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setColorPickerScope('none')}
                  className="p-0.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                  title="Farbpalette schließen"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {matchStripEvents.length === 0 ? (
            <div className="p-3 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-[11px] text-slate-500 text-center font-semibold">
              Keine anstehenden Spiele gefunden.
            </div>
          ) : (
            <div className={`grid grid-cols-1 sm:grid-cols-3 gap-1.5 items-end border-b-2 ${matchTheme.stripBorder} pt-1`}>
              {matchStripEvents.map((ev, idx) => {
                const isSelected = selectedRegisterEventId === ev.id;
                const oppFull = getFullMatchOpponentName(ev);
                const dateFmt = formatGermanDateCompact(ev.date);
                const evRidesCount = rides.filter((r) =>
                  matchesCarpoolEvent(r.targetEventId, r.targetEventTitle, r.targetEventDate, ev, true)
                ).length;
                const isCustomize = stripEditScope === 'matches';

                return (
                  <div
                    key={ev.id}
                    draggable={isCustomize}
                    onDragStart={() => isCustomize && setDragStripId({ scope: 'matches', id: ev.id })}
                    onDragOver={(e) => {
                      if (isCustomize && dragStripId?.scope === 'matches' && dragStripId.id !== ev.id) {
                        e.preventDefault();
                      }
                    }}
                    onDrop={(e) => {
                      if (isCustomize && dragStripId?.scope === 'matches') {
                        e.preventDefault();
                        handleDropStripEvent('matches', dragStripId.id, ev.id);
                      }
                      setDragStripId(null);
                    }}
                    onDragEnd={() => setDragStripId(null)}
                    className={`relative rounded-t-2xl border transition-all ${
                      isSelected ? matchTheme.selectedTab : matchTheme.inactiveTab
                    }`}
                  >
                    {isCustomize && (
                      <div className="flex items-center justify-between gap-1 mb-1 pb-1 border-b border-slate-200">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveStripEvent('matches', ev.id, -1)}
                            className="p-0.5 rounded bg-white border border-slate-200 text-slate-600 hover:text-slate-900 disabled:opacity-30"
                            title="Nach links schieben"
                          >
                            <ChevronLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === matchStripEvents.length - 1}
                            onClick={() => handleMoveStripEvent('matches', ev.id, 1)}
                            className="p-0.5 rounded bg-white border border-slate-200 text-slate-600 hover:text-slate-900 disabled:opacity-30"
                            title="Nach rechts schieben"
                          >
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveStripEvent('matches', ev.id)}
                          className="p-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
                          title="Aus Liste entfernen (z.B. abgesagt / verlegt)"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setSelectedRegisterEventId((prev) => (prev === ev.id ? null : ev.id))
                      }
                      className="w-full text-left space-y-1 focus:outline-none"
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span
                          className={`text-xs font-black leading-tight line-clamp-2 ${
                            isSelected ? matchTheme.selectedTitle : 'text-slate-900'
                          }`}
                        >
                          {oppFull}
                        </span>
                        {evRidesCount > 0 && (
                          <span className="shrink-0 px-1.5 py-0.2 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 text-[9px] font-black tabular-nums">
                            🚗 {evRidesCount}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[10px] font-mono font-bold text-slate-500 tabular-nums">
                        <span>{dateFmt}</span>
                        <span>{ev.isHome ? 'Heim' : 'Auswärts'}</span>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {stripEditScope === 'matches' && isAdminOrTrainer && (
            <div className="pt-2 flex flex-wrap items-center gap-2 text-[11px] bg-slate-50 border border-slate-200 rounded-2xl p-2.5">
              <select
                value={addStripMatchId}
                onChange={(e) => setAddStripMatchId(e.target.value)}
                className="flex-1 min-w-[160px] bg-white border border-slate-300 rounded-xl px-2 py-1 text-[11px] font-bold text-slate-800"
              >
                <option value="">+ Spiel hinzufügen / vorziehen...</option>
                {upcomingMatchPool
                  .filter((ev) => !matchStripEvents.some((s) => s.id === ev.id))
                  .map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {formatGermanDateCompact(ev.date)} · {getFullMatchOpponentName(ev)}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                disabled={!addStripMatchId}
                onClick={() => handleAddStripEvent('matches', addStripMatchId)}
                className={`px-2.5 py-1 rounded-xl font-black disabled:opacity-40 ${matchTheme.addBtn}`}
              >
                Hinzufügen
              </button>
              <button
                type="button"
                onClick={() => handleResetStrip('matches')}
                className="px-2 py-1 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold inline-flex items-center gap-1"
                title="Zurück auf automatische nächste 3 Spiele"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Auto</span>
              </button>
            </div>
          )}
        </div>

        {/* RIGHT STRIP: NÄCHSTE 3 TRAININGS */}
        <div className={`${trainingTheme.card} border rounded-3xl p-3.5 sm:p-4 shadow-xs space-y-2.5`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-slate-900">
              <Activity className={`w-4 h-4 ${trainingTheme.icon} shrink-0`} />
              <span>Nächstes Training ({trainingStripEvents.length})</span>
            </div>
            <div className="flex items-center gap-1.5">
              {selectedRegisterEvent && selectedRegisterEvent.type === 'training' && (
                <button
                  type="button"
                  onClick={() => setSelectedRegisterEventId(null)}
                  className={`px-2 py-0.5 rounded-lg border text-[10px] font-black transition-colors ${trainingTheme.pill}`}
                >
                  Alle zeigen
                </button>
              )}
              {isAdminOrTrainer && onUpdateListOrders && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setColorPickerScope((prev) => (prev === 'trainings' ? 'none' : 'trainings'))
                    }
                    className={`w-7 h-7 rounded-full border inline-flex items-center justify-center transition-colors shrink-0 ${
                      colorPickerScope === 'trainings'
                        ? trainingTheme.activeBtn
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                    title="Farbe für Nächstes Training ändern"
                    aria-label="Farbe für Nächstes Training ändern"
                  >
                    <Palette className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStripEditScope((prev) => (prev === 'trainings' ? 'none' : 'trainings'))
                    }
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-black transition-colors ${
                      stripEditScope === 'trainings'
                        ? trainingTheme.activeBtn
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                    title="Trainings-Registerkarten anpassen (verschieben, ausblenden, hinzufügen)"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>Anpassen</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {colorPickerScope === 'trainings' && isAdminOrTrainer && onUpdateListOrders && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-[10px]">
              <span className="font-black text-slate-700">Farbe wählen:</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {REGISTER_TAB_COLORS.map((c) => {
                  const isActive = trainingStripColorId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSetStripColor('trainings', c.id)}
                      title={c.id === 'default' ? 'Standard (Grün)' : c.label}
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-transform hover:scale-110 ${c.swatchClass} ${
                        isActive ? 'ring-2 ring-slate-900 ring-offset-1 scale-110' : ''
                      }`}
                    >
                      {isActive && (
                        <Check
                          className={`w-3 h-3 ${
                            c.id === 'default' ? 'text-slate-800' : 'text-white'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setColorPickerScope('none')}
                  className="p-0.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                  title="Farbpalette schließen"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {trainingStripEvents.length === 0 ? (
            <div className="p-3 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-[11px] text-slate-500 text-center font-semibold">
              Keine anstehenden Trainings gefunden.
            </div>
          ) : (
            <div className={`grid grid-cols-1 sm:grid-cols-3 gap-1.5 items-end border-b-2 ${trainingTheme.stripBorder} pt-1`}>
              {trainingStripEvents.map((ev, idx) => {
                const isSelected = selectedRegisterEventId === ev.id;
                const weekdayFull = getFullTrainingWeekdayName(ev);
                const dateFmt = formatGermanDateCompact(ev.date);
                const evRidesCount = rides.filter((r) =>
                  matchesCarpoolEvent(r.targetEventId, r.targetEventTitle, r.targetEventDate, ev, true)
                ).length;
                const isCustomize = stripEditScope === 'trainings';

                return (
                  <div
                    key={ev.id}
                    draggable={isCustomize}
                    onDragStart={() => isCustomize && setDragStripId({ scope: 'trainings', id: ev.id })}
                    onDragOver={(e) => {
                      if (
                        isCustomize &&
                        dragStripId?.scope === 'trainings' &&
                        dragStripId.id !== ev.id
                      ) {
                        e.preventDefault();
                      }
                    }}
                    onDrop={(e) => {
                      if (isCustomize && dragStripId?.scope === 'trainings') {
                        e.preventDefault();
                        handleDropStripEvent('trainings', dragStripId.id, ev.id);
                      }
                      setDragStripId(null);
                    }}
                    onDragEnd={() => setDragStripId(null)}
                    className={`relative rounded-t-2xl border transition-all ${
                      isSelected ? trainingTheme.selectedTab : trainingTheme.inactiveTab
                    }`}
                  >
                    {isCustomize && (
                      <div className="flex items-center justify-between gap-1 mb-1 pb-1 border-b border-slate-200">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveStripEvent('trainings', ev.id, -1)}
                            className="p-0.5 rounded bg-white border border-slate-200 text-slate-600 hover:text-slate-900 disabled:opacity-30"
                            title="Nach links schieben"
                          >
                            <ChevronLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === trainingStripEvents.length - 1}
                            onClick={() => handleMoveStripEvent('trainings', ev.id, 1)}
                            className="p-0.5 rounded bg-white border border-slate-200 text-slate-600 hover:text-slate-900 disabled:opacity-30"
                            title="Nach rechts schieben"
                          >
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveStripEvent('trainings', ev.id)}
                          className="p-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
                          title="Training ausblenden (z.B. abgesagt)"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setSelectedRegisterEventId((prev) => (prev === ev.id ? null : ev.id))
                      }
                      className="w-full text-left space-y-1 focus:outline-none"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-black truncate ${
                            isSelected ? trainingTheme.selectedTitle : 'text-slate-900'
                          }`}
                        >
                          {weekdayFull}
                        </span>
                        {evRidesCount > 0 && (
                          <span className="shrink-0 px-1.5 py-0.2 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 text-[9px] font-black tabular-nums">
                            🚗 {evRidesCount}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[10px] font-mono font-bold text-slate-500 tabular-nums">
                        <span>{dateFmt}</span>
                        <span>{ev.time ? `${ev.time} Uhr` : 'Training'}</span>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {stripEditScope === 'trainings' && isAdminOrTrainer && (
            <div className="pt-2 flex flex-wrap items-center gap-2 text-[11px] bg-slate-50 border border-slate-200 rounded-2xl p-2.5">
              <select
                value={addStripTrainingId}
                onChange={(e) => setAddStripTrainingId(e.target.value)}
                className="flex-1 min-w-[160px] bg-white border border-slate-300 rounded-xl px-2 py-1 text-[11px] font-bold text-slate-800"
              >
                <option value="">+ Training hinzufügen...</option>
                {upcomingTrainingPool
                  .filter((ev) => !trainingStripEvents.some((s) => s.id === ev.id))
                  .map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {getFullTrainingWeekdayName(ev)} · {formatGermanDateCompact(ev.date)}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                disabled={!addStripTrainingId}
                onClick={() => handleAddStripEvent('trainings', addStripTrainingId)}
                className={`px-2.5 py-1 rounded-xl font-black disabled:opacity-40 ${trainingTheme.addBtn}`}
              >
                Hinzufügen
              </button>
              <button
                type="button"
                onClick={() => handleResetStrip('trainings')}
                className="px-2 py-1 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold inline-flex items-center gap-1"
                title="Zurück auf automatische nächste 3 Trainings"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Auto</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Active Register Selection Info Banner */}
      {selectedRegisterEvent && (
        <div className="bg-white border-2 border-sky-400 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs shadow-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded-lg bg-sky-600 text-white font-black text-[10px] uppercase">
              Ausgewählter Termin
            </span>
            <strong className="text-slate-900 font-black">
              {selectedRegisterEvent.type === 'training'
                ? `Training ${getFullTrainingWeekdayName(selectedRegisterEvent)}`
                : selectedRegisterEvent.title}
            </strong>
            <span className="text-slate-600 font-mono font-bold">
              {formatGermanDateCompact(selectedRegisterEvent.date)} · {selectedRegisterEvent.time} Uhr
            </span>
            <span className="text-slate-500 truncate">{selectedRegisterEvent.location}</span>
          </div>

          <button
            type="button"
            onClick={() => setSelectedRegisterEventId(null)}
            className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold inline-flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>Alle Termine anzeigen</span>
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shadow-xs">
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <button
            onClick={() => setActiveFilter('alle')}
            className={`px-3 py-1.5 rounded-xl font-bold transition-all ${
              activeFilter === 'alle'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Alle Autos ({eventScopedRides.length})
          </button>
          <button
            onClick={() => setActiveFilter('freie-plaetze')}
            className={`px-3 py-1.5 rounded-xl font-bold flex items-center gap-1 transition-all ${
              activeFilter === 'freie-plaetze'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-emerald-800 hover:bg-emerald-50'
            }`}
          >
            <span>🟢 Nur freie Plätze</span>
          </button>
          <button
            onClick={() => setActiveFilter('gesuche')}
            className={`px-3 py-1.5 rounded-xl font-bold flex items-center gap-1 transition-all ${
              activeFilter === 'gesuche'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-sky-800 hover:bg-sky-50'
            }`}
          >
            <span>🙋 Gesuche ({openRequests.length})</span>
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Fahrer, Ort, Spieler suchen..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-slate-900 text-xs font-medium placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Section 1: Gesuche (Mitfahrer ohne eigenes Auto) - Prominent Banner */}
      {(activeFilter === 'alle' || activeFilter === 'gesuche') && (
        <div className="bg-gradient-to-r from-sky-50 to-blue-50 border-2 border-sky-200 rounded-3xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-sky-200/80 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center font-bold shadow-xs">
                🙋
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black text-sky-950 flex items-center gap-2">
                  <span>Mitfahrgesuche (Spieler ohne Fahrmöglichkeit)</span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-sky-600 text-white">
                    {openRequests.length} Suchende
                  </span>
                </h3>
                <p className="text-xs text-sky-800 font-medium">
                  Spieler oder Eltern, die eine Mitfahrgelegenheit zu Spielen oder Trainings suchen.
                </p>
              </div>
            </div>

            {!isReadOnlyGuest && (
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  onClick={openNewRequestModal}
                  className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Neues Gesuch aufgeben</span>
                </button>
              </div>
            )}
          </div>

          {openRequests.length === 0 ? (
            <div className="p-4 rounded-2xl bg-white/80 border border-sky-100 text-center text-xs text-sky-800 font-medium">
              Aktuell keine offenen Mitfahrgesuche. Alle Spieler haben eine Mitfahrgelegenheit! ✓
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {openRequests.map((req) => (
                <div
                  key={req.id}
                  className="bg-white border border-sky-200 rounded-2xl p-4 shadow-xs space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse" />
                        {req.playerName}
                      </span>
                      <span className="text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded">
                        Sucht Mitfahrt
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1 pt-1 font-medium">
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0" />
                        <span>Abholort: <strong>{req.pickupLocation}</strong></span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Ziel: <strong>{req.targetEventTitle}</strong></span>
                      </div>
                      {req.desiredTime && (
                        <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>Wunschzeit: {req.desiredTime}</span>
                        </div>
                      )}
                      {req.notes && (
                        <p className="text-[11px] text-slate-500 italic bg-slate-50 p-2 rounded-lg border border-slate-100">
                          "{req.notes}"
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    {isReadOnlyGuest ? (
                      <span className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-semibold">
                        🔒 Telefon nach Login
                      </span>
                    ) : (
                      <a
                        href={`tel:${req.phone}`}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 transition-colors"
                        title="Anrufen"
                      >
                        <Phone className="w-3 h-3 text-slate-600" />
                        <span>{req.phone}</span>
                      </a>
                    )}

                    <div className="flex items-center gap-1">
                      {!isReadOnlyGuest && (
                        <button
                          onClick={() => setAssignModalRequest(req)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 shadow-xs transition-colors"
                          title="Diesen Spieler in ein freies Auto einladen"
                        >
                          <Check className="w-3 h-3" />
                          <span>Ins Auto nehmen</span>
                        </button>
                      )}

                      {!isReadOnlyGuest &&
                        (isAdminOrTrainer || currentUsername === req.playerName || currentUsername === req.contactPerson) && (
                          <button
                            onClick={() => onDeleteRequest(req.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Gesuch entfernen"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Section 2: Visual Cars & Seats (Angebotene Fahrten) */}
      {activeFilter !== 'gesuche' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-black text-slate-900 tracking-tight flex items-center gap-2">
              <Car className="w-5 h-5 text-red-600" />
              <span>Angebotene Fahrten mit interaktivem Sitzplatz-Plan</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs text-slate-500 font-semibold">
                Klicke auf einen 🟢 grünen Sitzplatz, um deinen Namen einzutragen!
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredRides.map((ride) => {
              // Standard 5 seats: Seat 0 is Driver (always occupied by driverName).
              // Passenger seats: 1 to (totalSeats - 1).
              const maxPassengerSeats = Math.max(1, ride.totalSeats - 1);
              const freeSeatsCount = Math.max(0, maxPassengerSeats - ride.passengers.length);
              const isFull = freeSeatsCount === 0;

              // Split passengers into seats
              const passengerSeats: (string | null)[] = [];
              for (let i = 0; i < maxPassengerSeats; i++) {
                passengerSeats.push(ride.passengers[i] || null);
              }

              return (
                <div
                  key={ride.id}
                  className={`bg-white border rounded-3xl p-5 shadow-sm space-y-4 flex flex-col justify-between transition-all hover:shadow-md ${
                    isFull ? 'border-slate-300' : 'border-emerald-300 ring-1 ring-emerald-200'
                  }`}
                >
                  {/* Card Header */}
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-black text-slate-900 block">
                            🚗 {ride.driverName}
                          </span>
                        </div>
                        <span className="text-xs text-slate-500 font-medium block">
                          {ride.totalSeats}-Sitzer
                        </span>
                      </div>

                      <div className="text-right">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-wider ${
                            isFull
                              ? 'bg-rose-100 text-rose-800 border border-rose-200'
                              : 'bg-emerald-100 text-emerald-800 border border-emerald-300 animate-pulse'
                          }`}
                        >
                          {isFull ? 'Voll belegt' : `${freeSeatsCount} Plätze frei`}
                        </span>
                      </div>
                    </div>

                    {/* Target Event & Times */}
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs space-y-1.5 font-medium">
                      <div className="text-slate-900 font-bold flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-red-600" />
                        <span>Ziel: {ride.targetEventTitle}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <MapPin className="w-3.5 h-3.5 text-red-600 shrink-0" />
                        <span>
                          Treffpunkt / Abfahrtsort: <strong>{ride.departureLocation}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>
                          Abfahrtszeit:{' '}
                          <strong className="text-red-600">{ride.departureTime}</strong>
                        </span>
                      </div>
                      {ride.notes && (
                        <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                          Hinweis: {ride.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* VISUAL CAR CABIN */}
                  <div className="bg-slate-100 border-2 border-slate-300 rounded-3xl p-4 shadow-inner relative overflow-hidden">
                    {/* Windshield & Hood Header */}
                    <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-200 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      <span>FRONT · SCHEINWERFER</span>
                      <span className="text-slate-600 font-mono">FAHRTRICHTUNG ⬆️</span>
                      <span>WINDSCHUTZSCHEIBE</span>
                    </div>

                    {/* Car Cabin Layout */}
                    <div className="space-y-2.5">
                      {/* FRONT ROW: FAHRER (Driver - RED) & BEIFAHRER (Front Passenger) */}
                      <div className="grid grid-cols-2 gap-3">
                        {/* 1. FAHRERSITZ - IMMER ROT */}
                        <div className="bg-red-600 text-white rounded-2xl p-2.5 shadow-md border-2 border-red-700 flex flex-col justify-between min-h-[75px] relative">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider bg-red-800/80 px-1.5 py-0.5 rounded text-red-100">
                              FAHRER
                            </span>
                            <span className="text-xs">🕹️</span>
                          </div>
                          <div>
                            <span className="text-xs font-black block truncate" title={ride.driverName}>
                              {ride.driverName.split(' ')[0]}
                            </span>
                            <span className="text-[9px] text-red-100 block">🔴 Fest belegt</span>
                          </div>
                        </div>

                        {/* 2. BEIFAHRERSITZ (Vorn Rechts) */}
                        {passengerSeats[0] ? (
                          <div className="bg-red-500 text-white rounded-2xl p-2.5 shadow-md border-2 border-red-600 flex flex-col justify-between min-h-[75px] relative group">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black uppercase tracking-wider bg-red-700/80 px-1.5 py-0.5 rounded text-red-100">
                                Beifahrer
                              </span>
                              {!isReadOnlyGuest && (
                                <button
                                  onClick={() => onFreeSeat(ride.id, passengerSeats[0]!)}
                                  className="text-red-200 hover:text-white p-0.5 hover:bg-red-700 rounded transition-colors"
                                  title="Platz freigeben"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <div>
                              <strong className="text-xs font-black block truncate">
                                {passengerSeats[0]}
                              </strong>
                              <span className="text-[9px] text-red-100 block">🔴 Belegt</span>
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() =>
                              requireAuthAction(() => {
                                setBookingModalRide(ride);
                                setPassengerInputName(currentUsername);
                              })
                            }
                            className={`rounded-2xl p-2.5 shadow-md border-2 flex flex-col justify-between min-h-[75px] text-left transition-all group ${
                              isReadOnlyGuest
                                ? 'bg-emerald-500/75 border-emerald-400/70 text-white/95 cursor-pointer'
                                : 'bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-400 hover:scale-[1.02] active:scale-95'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-700/80 px-1.5 py-0.5 rounded text-emerald-100">
                                Beifahrer
                              </span>
                              <span className="text-xs group-hover:scale-125 transition-transform">
                                {isReadOnlyGuest ? '🔒' : '🟢'}
                              </span>
                            </div>
                            <div>
                              <strong className="text-xs font-black block">
                                {isReadOnlyGuest ? 'FREI (Login)' : 'FREI (Klick!)'}
                              </strong>
                              <span className="text-[9px] text-emerald-100 block">
                                {isReadOnlyGuest ? 'Nur Lesezugriff' : 'Hier mitfahren'}
                              </span>
                            </div>
                          </button>
                        )}
                      </div>

                      {/* REAR ROW (RÜCKBANK 3 PLÄTZE) */}
                      <div className="grid grid-cols-3 gap-2">
                        {passengerSeats.slice(1, 4).map((passenger, idx) => {
                          const seatNumber = idx + 2; // Seat 2, 3, 4
                          const seatLabel = idx === 0 ? 'Hinten L' : idx === 1 ? 'Mitte' : 'Hinten R';

                          if (passenger) {
                            return (
                              <div
                                key={seatNumber}
                                className="bg-red-500 text-white rounded-2xl p-2 shadow-xs border-2 border-red-600 flex flex-col justify-between min-h-[70px] relative group"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-[9px] font-black uppercase text-red-200">
                                    {seatLabel}
                                  </span>
                                  {!isReadOnlyGuest && (
                                    <button
                                      onClick={() => onFreeSeat(ride.id, passenger)}
                                      className="text-red-200 hover:text-white p-0.5 hover:bg-red-700 rounded transition-colors"
                                      title="Platz freigeben"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                <div>
                                  <strong className="text-[11px] font-black block truncate" title={passenger}>
                                    {passenger}
                                  </strong>
                                  <span className="text-[9px] text-red-200 block">🔴 Belegt</span>
                                </div>
                              </div>
                            );
                          }

                          return (
                            <button
                              key={seatNumber}
                              onClick={() =>
                                requireAuthAction(() => {
                                  setBookingModalRide(ride);
                                  setPassengerInputName(currentUsername);
                                })
                              }
                              className={`rounded-2xl p-2 shadow-xs border-2 flex flex-col justify-between min-h-[70px] text-left transition-all group ${
                                isReadOnlyGuest
                                  ? 'bg-emerald-500/75 border-emerald-400/70 text-white/95 cursor-pointer'
                                  : 'bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-400 hover:scale-[1.02] active:scale-95'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[9px] font-black uppercase text-emerald-100">
                                  {seatLabel}
                                </span>
                                <span className="text-[10px] group-hover:scale-125 transition-transform">
                                  {isReadOnlyGuest ? '🔒' : '🟢'}
                                </span>
                              </div>
                              <div>
                                <strong className="text-[11px] font-black block">
                                  {isReadOnlyGuest ? 'FREI' : 'FREI'}
                                </strong>
                                <span className="text-[9px] text-emerald-100 block">
                                  {isReadOnlyGuest ? 'Login nötig' : 'Buchen'}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* If 7-Seater: 3rd Row */}
                      {ride.totalSeats > 5 && (
                        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200">
                          {passengerSeats.slice(4).map((passenger, idx) => {
                            const seatNumber = idx + 5;
                            const seatLabel = `Reihe 3 (${idx + 1})`;

                            if (passenger) {
                              return (
                                <div
                                  key={seatNumber}
                                  className="bg-red-500 text-white rounded-xl p-2 shadow-xs border border-red-600 flex flex-col justify-between min-h-[60px]"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="text-[9px] font-bold text-red-200">{seatLabel}</span>
                                    {!isReadOnlyGuest && (
                                      <button
                                        onClick={() => onFreeSeat(ride.id, passenger)}
                                        className="text-red-200 hover:text-white"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                  <strong className="text-[11px] font-black truncate">{passenger}</strong>
                                </div>
                              );
                            }

                            return (
                              <button
                                key={seatNumber}
                                onClick={() =>
                                  requireAuthAction(() => {
                                    setBookingModalRide(ride);
                                    setPassengerInputName(currentUsername);
                                  })
                                }
                                className="bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl p-2 shadow-xs border border-emerald-400 flex flex-col justify-between min-h-[60px] text-left transition-all"
                              >
                                <span className="text-[9px] font-bold text-emerald-100">{seatLabel}</span>
                                <strong className="text-[11px] font-black">
                                  {isReadOnlyGuest ? '🔒 FREI (Login)' : '🟢 FREI'}
                                </strong>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 pt-2 border-t border-slate-200 text-center text-[10px] text-slate-500 font-bold">
                      KOFFERRAUM · PLATZ FÜR SPORTTASCHEN 🎒
                    </div>
                  </div>

                  {/* Card Actions & Footer */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    {isReadOnlyGuest ? (
                      <span className="text-[11px] text-slate-500 font-semibold">
                        🔒 Fahrer-Kontakt nach Login
                      </span>
                    ) : ride.driverPhone ? (
                      <div className="flex items-center gap-1.5">
                        <a
                          href={`tel:${ride.driverPhone}`}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1 transition-colors"
                        >
                          <Phone className="w-3 h-3 text-slate-500" />
                          <span>{ride.driverPhone}</span>
                        </a>

                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(
                            `Hallo ${ride.driverName}, ich möchte gerne in deiner Fahrgemeinschaft zum ${ride.targetEventTitle} mitfahren!`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors"
                          title="WhatsApp schreiben"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                        </a>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">Keine Tel. angegeben</span>
                    )}

                    <div className="flex items-center gap-1">
                      {!isFull && !isReadOnlyGuest && (
                        <button
                          onClick={() => {
                            setBookingModalRide(ride);
                            setPassengerInputName(currentUsername);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1 shadow-xs transition-colors"
                        >
                          <Check className="w-3 h-3" />
                          <span>Sitz buchen</span>
                        </button>
                      )}
                      {!isFull && isReadOnlyGuest && (
                        <button
                          onClick={() => onOpenLogin?.()}
                          className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold flex items-center gap-1 transition-colors"
                        >
                          <span>🔒 Anmelden zum Buchen</span>
                        </button>
                      )}

                      {isAdminOrTrainer && onUpdateRide && (
                        <button
                          type="button"
                          onClick={() => openEditRideModal(ride)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold flex items-center gap-1 transition-colors"
                          title="Bereitgestellte Fahrt ändern"
                        >
                          <Pencil className="w-3 h-3 text-amber-700" />
                          <span>Ändern</span>
                        </button>
                      )}

                      {isAdminOrTrainer && (
                        <button
                          onClick={() => onDeleteRide(ride.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Fahrt entfernen"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL 1: SITZPLATZ BUCHEN (KOLTUK REZERVIEREN) */}
      {bookingModalRide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Car className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-black text-slate-900">Sitzplatz buchen</h3>
              </div>
              <button
                onClick={() => setBookingModalRide(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-xs space-y-1">
              <span className="font-bold text-emerald-950 block">Auto von: {bookingModalRide.driverName}</span>
              <span className="text-emerald-800 block">Treffpunkt: {bookingModalRide.departureLocation}</span>
              <span className="text-emerald-800 block">Abfahrtszeit: {bookingModalRide.departureTime}</span>
              <span className="text-emerald-800 block">Ziel: {bookingModalRide.targetEventTitle}</span>
            </div>

            <form onSubmit={handleConfirmSeatBooking} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Wer fährt mit? (Spieler auswählen oder Namen eingeben) *
                </label>
                <RosterOrCustomNameField
                  value={passengerInputName}
                  onChange={setPassengerInputName}
                  players={players}
                  placeholder="z.B. Furkan, Emil, Jonathan..."
                  required
                  autoFocus
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                💡 Nach der Buchung wird der Sitzplatz im Auto <strong>🔴 Rot</strong> markiert und dein Name wird angezeigt.
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setBookingModalRide(null)}
                  className="px-4 py-2 font-bold text-slate-600 hover:text-slate-900"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-xs"
                >
                  Sitzplatz verbindlich buchen ✓
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: NEUE FAHRT ANBIETEN (AUTO BEREITSTELLEN) */}
      {isNewRideModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 max-w-lg w-full my-8 space-y-4 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Car className="w-5 h-5 text-red-600" />
                <h3 className="text-base font-black text-slate-900">Neue Fahrt anbieten (Auto bereitstellen)</h3>
              </div>
              <button
                onClick={() => setIsNewRideModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRideSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Fahrer / Familie *</label>
                  <RosterOrCustomNameField
                    value={driverName}
                    onChange={setDriverName}
                    players={players}
                    driverMode
                    placeholder="z.B. Familie Gökler"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Gesamtsitze im Auto</label>
                  <select
                    value={totalSeats}
                    onChange={(e) => setTotalSeats(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  >
                    <option value={4}>4 Sitze (1 Fahrer + 3 Mitfahrer)</option>
                    <option value={5}>5 Sitze (Standard: 1 Fahrer + 4 Mitfahrer)</option>
                    <option value={7}>7 Sitze (Van / Großraum: 1 Fahrer + 6 Mitfahrer)</option>
                    <option value={9}>9 Sitze (Vereins-Kleinbus)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Fahrt zum Termin / Spiel *</label>
                <select
                  value={targetEventId || targetEventTitle}
                  onChange={(e) => {
                    const val = e.target.value;
                    const ev = events.find((item) => item.id === val);
                    if (ev) {
                      setTargetEventId(ev.id);
                      setTargetEventTitle(formatEventOptionTitle(ev));
                    } else {
                      setTargetEventId('');
                      setTargetEventTitle(val);
                    }
                  }}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                >
                  {sortedAllUpcomingForSelect.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {formatGermanDateCompact(ev.date)} ·{' '}
                      {ev.type === 'training'
                        ? `Training (${getFullTrainingWeekdayName(ev)})`
                        : `${getFullMatchOpponentName(ev)} (${ev.isHome ? 'Heimspiel' : 'Auswärts'})`}
                    </option>
                  ))}
                  <option value="Auswärtsspiel vs. SSV Lützenkirchen">Auswärtsspiel vs. SSV Lützenkirchen</option>
                  <option value="Training Kuno-Hendrichs-Sportanlage">Training Kuno-Hendrichs-Sportanlage</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Treffpunkt / Abfahrtsort *</label>
                  <input
                    type="text"
                    required
                    value={departureLocation}
                    onChange={(e) => setDepartureLocation(e.target.value)}
                    placeholder="z.B. Sportplatz Hilgen / Marktplatz"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Abfahrtszeit *</label>
                  <input
                    type="text"
                    required
                    value={departureTime}
                    onChange={(e) => setDepartureTime(e.target.value)}
                    placeholder="z.B. 11:45 Uhr"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold text-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Telefon / WhatsApp (für Mitfahrer)</label>
                <input
                  type="text"
                  value={driverPhone}
                  onChange={(e) => setDriverPhone(e.target.value)}
                  placeholder="z.B. 0170 1234567"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Hinweise / Notizen</label>
                <input
                  type="text"
                  value={rideNotes}
                  onChange={(e) => setRideNotes(e.target.value)}
                  placeholder="z.B. Kofferraum frei, Kindersitz vorhanden..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsNewRideModalOpen(false)}
                  className="px-4 py-2 font-bold text-slate-600 hover:text-slate-900"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-xs"
                >
                  Fahrt veröffentlichen ✓
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: MITFAHRGESUCH AUFGEBEN (ARABASI OLMAYANLAR) */}
      {isNewRequestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 max-w-lg w-full my-8 space-y-4 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-sky-600" />
                <h3 className="text-base font-black text-slate-900">
                  Mitfahrgesuch eintragen (Suche Mitfahrgelegenheit)
                </h3>
              </div>
              <button
                onClick={() => setIsNewRequestModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRequestSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Spielername *</label>
                  <RosterOrCustomNameField
                    value={reqPlayerName}
                    onChange={(nextName) => {
                      setReqPlayerName(nextName);
                      if (nextName.trim()) {
                        setReqContactPerson(`Familie ${nextName.trim().split(' ')[0]}`);
                      }
                    }}
                    players={players}
                    placeholder="Name des Spielers"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kontaktperson / Eltern</label>
                  <input
                    type="text"
                    value={reqContactPerson}
                    onChange={(e) => setReqContactPerson(e.target.value)}
                    placeholder="z.B. Familie Müller"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Telefon / Erreichbarkeit *</label>
                  <input
                    type="text"
                    required
                    value={reqPhone}
                    onChange={(e) => setReqPhone(e.target.value)}
                    placeholder="z.B. 0176 1234567"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Wunschzeit</label>
                  <input
                    type="text"
                    value={reqDesiredTime}
                    onChange={(e) => setReqDesiredTime(e.target.value)}
                    placeholder="z.B. ca. 11:30 Uhr"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Abholort / Wo wohnst du? *</label>
                <input
                  type="text"
                  required
                  value={reqPickupLocation}
                  onChange={(e) => setReqPickupLocation(e.target.value)}
                  placeholder="z.B. Burscheid Kaltenherberg, Hilgen Süd, Wermelskirchen..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Zu welchem Spiel / Training? *</label>
                <select
                  value={reqEventId || reqEventTitle}
                  onChange={(e) => {
                    const val = e.target.value;
                    const ev = events.find((item) => item.id === val);
                    if (ev) {
                      setReqEventId(ev.id);
                      setReqEventTitle(formatEventOptionTitle(ev));
                    } else {
                      setReqEventId('');
                      setReqEventTitle(val);
                    }
                  }}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                >
                  {sortedAllUpcomingForSelect.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {formatGermanDateCompact(ev.date)} ·{' '}
                      {ev.type === 'training'
                        ? `Training (${getFullTrainingWeekdayName(ev)})`
                        : getFullMatchOpponentName(ev)}
                    </option>
                  ))}
                  <option value="Auswärtsspiel vs. SSV Lützenkirchen">Auswärtsspiel vs. SSV Lützenkirchen</option>
                  <option value="Training Kuno-Hendrichs-Sportanlage">Training Kuno-Hendrichs-Sportanlage</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Bemerkung / Warum kein Auto?</label>
                <input
                  type="text"
                  value={reqNotes}
                  onChange={(e) => setReqNotes(e.target.value)}
                  placeholder="z.B. Eltern arbeiten am Wochenende / kein Führerschein"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsNewRequestModalOpen(false)}
                  className="px-4 py-2 font-bold text-slate-600 hover:text-slate-900"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-sky-600 hover:bg-sky-500 rounded-xl shadow-xs"
                >
                  Gesuch eintragen ✓
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: GESUCH EINEM AUTO ZUWEISEN (INS AUTO AUFNEHMEN) */}
      {assignModalRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Car className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-black text-slate-900">Spieler ins Auto aufnehmen</h3>
              </div>
              <button
                onClick={() => setAssignModalRequest(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200 text-xs space-y-1">
              <span className="font-bold text-sky-950 block">Spieler: {assignModalRequest.playerName}</span>
              <span className="text-sky-800 block">Abholort: {assignModalRequest.pickupLocation}</span>
              <span className="text-sky-800 block">Ziel: {assignModalRequest.targetEventTitle}</span>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 block">
                In welches Auto soll {assignModalRequest.playerName} mitfahren?
              </span>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {rides
                  .filter((r) => r.totalSeats - 1 - r.passengers.length > 0)
                  .map((ride) => {
                    const freeCount = ride.totalSeats - 1 - ride.passengers.length;
                    return (
                      <button
                        key={ride.id}
                        type="button"
                        onClick={() => {
                          onAssignRequestToRide(assignModalRequest.id, ride.id, assignModalRequest.playerName);
                          setAssignModalRequest(null);
                        }}
                        className="w-full p-3 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-left flex items-center justify-between transition-colors group"
                      >
                        <div>
                          <strong className="text-xs font-black text-slate-900 block group-hover:text-emerald-700">
                            🚗 {ride.driverName}
                          </strong>
                          <span className="text-[11px] text-slate-500">
                            {ride.departureLocation} · {ride.departureTime}
                          </span>
                        </div>
                        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                          {freeCount} Plätze frei
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setAssignModalRequest(null)}
                className="px-4 py-2 font-bold text-slate-600 hover:text-slate-900 text-xs"
              >
                Abbrechen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: BEREITGESTELLTE FAHRT BEARBEITEN */}
      {isAdminOrTrainer && editingRide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 max-w-lg w-full my-8 space-y-4 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Pencil className="w-5 h-5 text-amber-600" />
                <h3 className="text-base font-black text-slate-900">
                  Bereitgestellte Fahrt ändern
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingRide(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditRideSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Fahrer / Familie *</label>
                  <RosterOrCustomNameField
                    value={editDriverName}
                    onChange={setEditDriverName}
                    players={players}
                    driverMode
                    placeholder="z.B. Familie Gökler"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Gesamtsitze im Auto</label>
                  <select
                    value={editTotalSeats}
                    onChange={(e) => setEditTotalSeats(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  >
                    <option value={4}>4 Sitze (1 Fahrer + 3 Mitfahrer)</option>
                    <option value={5}>5 Sitze (Standard: 1 Fahrer + 4 Mitfahrer)</option>
                    <option value={7}>7 Sitze (Van / Großraum: 1 Fahrer + 6 Mitfahrer)</option>
                    <option value={9}>9 Sitze (Vereins-Kleinbus)</option>
                    {![4, 5, 7, 9].includes(editTotalSeats) && (
                      <option value={editTotalSeats}>
                        {editTotalSeats} Sitze (1 Fahrer + {Math.max(1, editTotalSeats - 1)} Mitfahrer)
                      </option>
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Fahrt zum Termin / Spiel *</label>
                <select
                  value={editTargetEventId || editTargetEventTitle}
                  onChange={(e) => {
                    const val = e.target.value;
                    const ev = events.find((item) => item.id === val);
                    if (ev) {
                      setEditTargetEventId(ev.id);
                      setEditTargetEventTitle(formatEventOptionTitle(ev));
                    } else {
                      setEditTargetEventId('');
                      setEditTargetEventTitle(val);
                    }
                  }}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                >
                  {editTargetEventTitle && !editTargetEventId && (
                    <option value={editTargetEventTitle}>{editTargetEventTitle}</option>
                  )}
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {formatGermanDateCompact(ev.date)} ·{' '}
                      {ev.type === 'training'
                        ? `Training (${getFullTrainingWeekdayName(ev)})`
                        : `${getFullMatchOpponentName(ev)} (${ev.isHome ? 'Heimspiel' : 'Auswärts'})`}
                    </option>
                  ))}
                  <option value="Auswärtsspiel vs. SSV Lützenkirchen">Auswärtsspiel vs. SSV Lützenkirchen</option>
                  <option value="Training Kuno-Hendrichs-Sportanlage">Training Kuno-Hendrichs-Sportanlage</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Treffpunkt / Abfahrtsort *</label>
                  <input
                    type="text"
                    required
                    value={editDepartureLocation}
                    onChange={(e) => setEditDepartureLocation(e.target.value)}
                    placeholder="z.B. Sportplatz Hilgen / Marktplatz"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Abfahrtszeit *</label>
                  <input
                    type="text"
                    required
                    value={editDepartureTime}
                    onChange={(e) => setEditDepartureTime(e.target.value)}
                    placeholder="z.B. 11:45 Uhr"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold text-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Telefon / WhatsApp</label>
                <input
                  type="text"
                  value={editDriverPhone}
                  onChange={(e) => setEditDriverPhone(e.target.value)}
                  placeholder="z.B. 0170 1234567"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Hinweise / Notizen</label>
                <input
                  type="text"
                  value={editRideNotes}
                  onChange={(e) => setEditRideNotes(e.target.value)}
                  placeholder="z.B. Kofferraum frei, Kindersitz vorhanden..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              {/* Mitfahrer verwalten */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700">
                    Eingetragene Mitfahrer ({editPassengers.length}/{Math.max(1, editTotalSeats - 1)})
                  </span>
                  {editPassengers.length > Math.max(1, editTotalSeats - 1) && (
                    <span className="text-[11px] font-bold text-rose-600">
                      ⚠️ Überzählige Plätze werden beim Speichern gekürzt
                    </span>
                  )}
                </div>

                {editPassengers.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {editPassengers.map((pName, idx) => (
                      <span
                        key={`${pName}-${idx}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-100 border border-red-200 text-red-900 font-bold text-[11px]"
                      >
                        <span>{pName}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditPassengers((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-red-600 hover:text-red-900 p-0.5"
                          title="Mitfahrer entfernen"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">Noch keine Mitfahrer eingetragen.</p>
                )}

                {editPassengers.length < Math.max(1, editTotalSeats - 1) && (
                  <div className="flex items-start gap-2 pt-1">
                    <div className="flex-1 min-w-0">
                      <RosterOrCustomNameField
                        value={editNewPassenger}
                        onChange={setEditNewPassenger}
                        players={players}
                        compact
                        placeholder="Mitfahrer hinzufügen (Name)..."
                        onEnterKey={() => {
                          const trimmed = editNewPassenger.trim();
                          if (trimmed && !editPassengers.includes(trimmed)) {
                            setEditPassengers((prev) => [...prev, trimmed]);
                            setEditNewPassenger('');
                          }
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = editNewPassenger.trim();
                        if (trimmed && !editPassengers.includes(trimmed)) {
                          setEditPassengers((prev) => [...prev, trimmed]);
                          setEditNewPassenger('');
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shrink-0"
                    >
                      + Hinzufügen
                    </button>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingRide(null)}
                  className="px-4 py-2 font-bold text-slate-600 hover:text-slate-900"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-amber-600 hover:bg-amber-500 rounded-xl shadow-xs flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Änderungen speichern ✓</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
