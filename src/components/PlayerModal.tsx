import React, { useState, useEffect, useMemo } from 'react';
import { Player, PlayerPosition, UserRole, TeamEvent } from '../types/football';
import { getPlayerAvatarUrl } from '../utils/playerAvatars';
import {
  computePlayerMatchTrainingStats,
  computePlayerCombinedPerformanceRating,
  formatStarRatingValue,
  getFinalizedCalendarEventIds,
} from '../utils/playerStats';
import { compressPhotoDataUrl } from '../services/teamSyncService';
import {
  X,
  User,
  Camera,
  Upload,
  Trash2,
  Phone,
  MessageCircle,
  Calendar,
  Award,
} from 'lucide-react';

const SUB_POSITIONS_BY_ROLE: Record<PlayerPosition, string[]> = {
  Torwart: ['TW'],
  Abwehr: ['IV', 'RV', 'LV', 'RAV', 'LAV', 'LIB'],
  Mittelfeld: ['ZM', 'ZOM', 'DMF', 'LM', 'RM', 'SPM'],
  Sturm: ['ST', 'MS', 'LS', 'RS'],
};

const normalizeSubPositionForRole = (pos: PlayerPosition, raw?: string): string => {
  const allowed = SUB_POSITIONS_BY_ROLE[pos] || [];
  if (raw) {
    const trimmed = raw.trim();
    if (allowed.includes(trimmed)) return trimmed;
    const prefix = trimmed.split(/[\s·\/]+/)[0]?.toUpperCase();
    if (prefix && allowed.includes(prefix)) return prefix;
    const aliasMap: Record<string, string> = {
      LF: 'LS',
      RF: 'RS',
      OM: 'ZOM',
      ZDM: 'DMF',
      DM: 'DMF',
    };
    if (prefix && aliasMap[prefix] && allowed.includes(aliasMap[prefix])) {
      return aliasMap[prefix];
    }
  }
  return allowed[0] || '';
};

interface PlayerModalProps {
  player: Player | null;
  isAddMode: boolean;
  isOpen: boolean;
  userRole?: UserRole;
  events?: TeamEvent[];
  onClose: () => void;
  onSaveNewPlayer: (player: Omit<Player, 'id'>) => void;
  onUpdateStatus?: (playerId: string, status: 'Fit' | 'Angeschlagen' | 'Verletzt' | 'Abwesend', note?: string) => void;
  onUpdatePhoto?: (playerId: string, photoUrl: string) => void;
  onUpdatePlayerStrongFoot?: (playerId: string, foot: 'Rechts' | 'Links' | 'Beidfüßig') => void;
  onUpdatePlayer?: (player: Player) => void;
  onDeletePlayer?: (playerId: string) => void;
}

export const PlayerModal: React.FC<PlayerModalProps> = ({
  player,
  isAddMode,
  isOpen,
  userRole = 'guest',
  events = [],
  onClose,
  onSaveNewPlayer,
  onUpdateStatus,
  onUpdatePhoto,
  onUpdatePlayerStrongFoot,
  onUpdatePlayer,
  onDeletePlayer,
}) => {
  const isReadOnly = userRole === 'guest';

  const playerEventStatus = useMemo(() => {
    if (!player || events.length === 0) return null;
    const todayStr = new Date().toISOString().split('T')[0];
    const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));
    const nextEvent = sorted.find((e) => !e.isCompleted && e.date >= todayStr) || sorted[sorted.length - 1];
    const getRsvp = (ev: TeamEvent) =>
      ev.attendees?.find(
        (a) => a.playerId === player.id || a.playerName.toLowerCase() === player.firstName.toLowerCase()
      );
    const nextRsvp = nextEvent ? getRsvp(nextEvent) : undefined;
    const upcomingAbsences = sorted
      .filter((e) => e.date >= todayStr)
      .map((e) => ({ event: e, rsvp: getRsvp(e) }))
      .filter(({ rsvp }) => rsvp?.status === 'abgesagt' || rsvp?.status === 'unsicher');
    return { nextEvent, nextRsvp, upcomingAbsences };
  }, [player, events]);
  const isAdminOrTrainer = userRole === 'admin' || userRole === 'trainer' || userRole === 'admin2';

  // Add player form states
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [nickname, setNickname] = useState('');
  const [number, setNumber] = useState(21);
  const [position, setPosition] = useState<PlayerPosition>('Mittelfeld');
  const [secondaryPosition, setSecondaryPosition] = useState('ZM');
  const [birthYear, setBirthYear] = useState(2011);
  const [strongFoot, setStrongFoot] = useState<'Rechts' | 'Links' | 'Beidfüßig'>('Rechts');
  const [phone, setPhone] = useState('');
  const [newPhotoUrl, setNewPhotoUrl] = useState<string>('');

  // Edit states for existing player
  const [editStatus, setEditStatus] = useState<'Fit' | 'Angeschlagen' | 'Verletzt' | 'Abwesend'>('Fit');
  const [editStatusNote, setEditStatusNote] = useState('');
  const [editStrongFoot, setEditStrongFoot] = useState<'Rechts' | 'Links' | 'Beidfüßig'>('Rechts');
  const [editPosition, setEditPosition] = useState<PlayerPosition>('Mittelfeld');
  const [editSecondaryPosition, setEditSecondaryPosition] = useState<string>('ZM');
  const [editNumberInput, setEditNumberInput] = useState<string>('10');
  const [editPhone, setEditPhone] = useState('');
  const [editMatchesDabei, setEditMatchesDabei] = useState<number>(0);
  const [editMatchesFehlt, setEditMatchesFehlt] = useState<number>(0);
  const [editTrainDabei, setEditTrainDabei] = useState<number>(0);
  const [editTrainFehlt, setEditTrainFehlt] = useState<number>(0);
  const [editStatsMode, setEditStatsMode] = useState<'auto' | 'manual'>('auto');
  const [editStarRating, setEditStarRating] = useState<number>(8);
  const [editStarRatingMode, setEditStarRatingMode] = useState<'auto' | 'manual'>('auto');
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const playerGrades = useMemo(() => {
    if (!player || events.length === 0) return [];
    return [...events]
      .filter((ev) => {
        const r = ev.performanceRatings?.[player.id];
        return r && typeof r.score === 'number' && r.score > 0;
      })
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((ev) => ({
        eventId: ev.id,
        title: ev.opponent || ev.title,
        type: ev.type,
        date: ev.date,
        rating: ev.performanceRatings![player.id],
      }));
  }, [player, events]);

  const computedPlayerStats = useMemo(() => {
    if (!player) return null;
    return computePlayerMatchTrainingStats(player, events);
  }, [player, events]);

  const computedPerfRating = useMemo(() => {
    if (!player) return null;
    return computePlayerCombinedPerformanceRating(player, events);
  }, [player, events]);

  useEffect(() => {
    setIsConfirmingDelete(false);
    setPhotoError(null);
    if (player) {
      const stats = computePlayerMatchTrainingStats(player, events);
      const perf = computePlayerCombinedPerformanceRating(player, events);
      setEditStatus(player.status || 'Fit');
      setEditStatusNote(player.statusNote || '');
      setEditStrongFoot((player.strongFoot as any) || 'Rechts');
      setEditPosition(player.position);
      setEditSecondaryPosition(normalizeSubPositionForRole(player.position, player.secondaryPosition));
      setEditNumberInput(String(player.number));
      setEditPhone(player.phone || '');
      setEditMatchesDabei(stats.spieleDabei);
      setEditMatchesFehlt(stats.spieleFehlt);
      setEditTrainDabei(stats.trainDabei);
      setEditTrainFehlt(stats.trainFehlt);
      setEditStatsMode(stats.isManual ? 'manual' : 'auto');
      setEditStarRating(perf.rating);
      setEditStarRatingMode(perf.isManual ? 'manual' : 'auto');
    }
  }, [player, isOpen, events]);

  if (!isOpen) return null;

  // File upload reader for photo (automatically compressed for reliable persistence)
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      setPhotoError('Bitte wähle ein Bild unter 15MB.');
      inputEl.value = '';
      return;
    }
    setPhotoError(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      const rawDataUrl = event.target?.result as string;
      inputEl.value = '';
      if (!rawDataUrl) return;
      const compressed = (await compressPhotoDataUrl(rawDataUrl)) || rawDataUrl;
      if (isAddMode) {
        setNewPhotoUrl(compressed);
      } else if (player) {
        if (onUpdatePhoto) {
          onUpdatePhoto(player.id, compressed);
        } else if (onUpdatePlayer) {
          onUpdatePlayer({ ...player, photoUrl: compressed });
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim()) return;
    const validNumber = Math.max(1, Math.min(99, Number(number) || 1));

    onSaveNewPlayer({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      nickname: nickname.trim() || undefined,
      number: validNumber,
      position,
      secondaryPosition: secondaryPosition.trim() || undefined,
      birthYear: Number(birthYear),
      strongFoot,
      phone: phone.trim() || undefined,
      goals: 0,
      assists: 0,
      matchesPlayed: 0,
      trainingAttendancePercent: 100,
      starRating: 8,
      trainingPerformanceScore: 90,
      matchPerformanceScore: 90,
      status: 'Fit',
      photoUrl: newPhotoUrl || getPlayerAvatarUrl(firstName.trim(), validNumber, position),
    });

    onClose();
  };

  const handleSaveExisting = () => {
    if (!player) return;

    const spieleDabei = Math.max(0, editMatchesDabei);
    const spieleFehlt = Math.max(0, editMatchesFehlt);
    const spieleGesamt = spieleDabei + spieleFehlt;

    const trainDabei = Math.max(0, editTrainDabei);
    const trainFehlt = Math.max(0, editTrainFehlt);
    const trainGesamt = trainDabei + trainFehlt;

    const calculatedPct =
      trainGesamt > 0
        ? Math.round((trainDabei / trainGesamt) * 100)
        : 0;
    const parsedNum = parseInt(editNumberInput, 10);
    const validNumber = !isNaN(parsedNum) && parsedNum >= 1 && parsedNum <= 99 ? parsedNum : player.number;

    if (onUpdatePlayer) {
      onUpdatePlayer({
        ...player,
        status: editStatus,
        statusNote: editStatusNote,
        strongFoot: editStrongFoot,
        position: editPosition,
        secondaryPosition: editSecondaryPosition || undefined,
        number: validNumber,
        phone: editPhone.trim() || undefined,
        matchesPlayed: spieleDabei,
        matchesMissedCount: spieleFehlt,
        matchesTotalCount: spieleGesamt,
        trainingAttendedCount: trainDabei,
        trainingMissedCount: trainFehlt,
        trainingTotalCount: trainGesamt,
        trainingAttendancePercent: calculatedPct,
        statsMode: editStatsMode,
        statsBaselineEventIds:
          editStatsMode === 'manual' ? getFinalizedCalendarEventIds(events) : undefined,
        starRating: Math.max(1, Math.min(10, Math.round((Number(editStarRating) || 8) * 10) / 10)),
        starRatingMode: editStarRatingMode,
      });
    } else {
      if (onUpdateStatus) onUpdateStatus(player.id, editStatus, editStatusNote);
      if (onUpdatePlayerStrongFoot) onUpdatePlayerStrongFoot(player.id, editStrongFoot);
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-300 rounded-3xl p-6 sm:p-7 max-w-lg w-full my-8 space-y-5 shadow-2xl relative animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <User className="w-5 h-5 text-red-600" />
            <span>{isAddMode ? 'Neuen Spieler aufnehmen' : 'Spielerprofil · TG Hilgen 04 C1'}</span>
          </h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isAddMode ? (
          /* Add Player Form */
          <form onSubmit={handleAddSubmit} className="space-y-4 text-xs">
            {/* Large Photo Upload Box (At least double size) */}
            <div className="flex flex-col sm:flex-row items-center gap-4 p-4 bg-slate-50 border border-slate-200 rounded-2xl">
              <div className="w-36 h-36 sm:w-40 sm:h-40 rounded-3xl bg-white border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden shrink-0 relative shadow-sm group">
                {newPhotoUrl ? (
                  <img src={newPhotoUrl} alt="Vorschau" className="w-full h-full object-cover" />
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-400 text-center p-2">
                    <Camera className="w-8 h-8 mb-1 text-slate-400" />
                    <span className="text-[10px] font-bold">Großes Profilbild</span>
                  </div>
                )}
              </div>
              <div className="space-y-2 text-center sm:text-left">
                <span className="block font-black text-slate-800 text-sm">Spieler-Profilbild</span>
                <p className="text-[11px] text-slate-500">
                  Lade ein Portraitfoto hoch. Es wird im Kader, bei Nominierungen und Trikotwäsche angezeigt.
                </p>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs cursor-pointer shadow-sm active:scale-95 transition-all">
                  <Upload className="w-4 h-4" />
                  <span>Foto auswählen</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Vorname *</label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="z.B. Luca"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs focus:ring-1 focus:ring-red-500 font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Nachname</label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="z.B. Müller"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs focus:ring-1 focus:ring-red-500 font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-[72px_1fr_1fr] sm:grid-cols-[84px_1fr_1fr] gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1 truncate">Trikotnr.</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={99}
                  value={number}
                  onChange={(e) => setNumber(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-slate-900 text-xs font-mono font-bold text-center"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1 truncate">Position</label>
                <select
                  value={position}
                  onChange={(e) => {
                    const nextPos = e.target.value as PlayerPosition;
                    setPosition(nextPos);
                    setSecondaryPosition(normalizeSubPositionForRole(nextPos, secondaryPosition));
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-slate-900 text-xs font-bold"
                >
                  <option value="Torwart">Torwart</option>
                  <option value="Abwehr">Abwehr</option>
                  <option value="Mittelfeld">Mittelfeld</option>
                  <option value="Sturm">Sturm</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1 truncate">Unterposition</label>
                <select
                  value={normalizeSubPositionForRole(position, secondaryPosition)}
                  onChange={(e) => setSecondaryPosition(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-slate-900 text-xs font-bold"
                >
                  {(SUB_POSITIONS_BY_ROLE[position] || []).map((subPos) => (
                    <option key={subPos} value={subPos}>
                      {subPos}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Starker Fuß Auswählen (Rechtsfuß, Linksfuß, Beidfüßig) */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
              <label className="block font-bold text-slate-700 text-xs">
                Starker Fuß (auswählen):
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Rechts', 'Links', 'Beidfüßig'] as const).map((foot) => {
                  const isSelected = strongFoot === foot;
                  const label = foot === 'Rechts' ? 'Rechtsfuß' : foot === 'Links' ? 'Linksfuß' : 'Beidfüßig';
                  return (
                    <button
                      key={foot}
                      type="button"
                      onClick={() => setStrongFoot(foot)}
                      className={`py-2 rounded-xl text-xs font-bold transition-all border ${
                        isSelected
                          ? 'bg-red-600 text-white border-red-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      👟 {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Geburtsjahr</label>
                <input
                  type="number"
                  value={birthYear}
                  onChange={(e) => setBirthYear(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Spitzname (optional)</label>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="z.B. Dani"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Handynummer / WhatsApp</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="z.B. 0176 12345678"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs font-mono font-bold"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-slate-500 font-bold text-xs hover:text-slate-800"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="px-5 py-2 font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-md shadow-red-600/20 text-xs active:scale-95"
              >
                Spieler anlegen ✓
              </button>
            </div>
          </form>
        ) : player ? (
          /* View & Edit Player Profile */
          <div className="space-y-5 text-xs">
            {/* Header info with EXTRA LARGE Profile Photo (At least double size) */}
            <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-3xl bg-slate-50 border border-slate-200">
              {/* Extra Large Photo Area */}
              <div className="relative group shrink-0">
                <div className="w-36 h-36 sm:w-40 sm:h-40 aspect-square rounded-3xl bg-white border-2 border-red-500/40 flex items-center justify-center font-black font-mono text-3xl text-red-600 overflow-hidden shadow-md">
                  {player.photoUrl ? (
                    <img
                      src={player.photoUrl}
                      alt={player.firstName}
                      className="w-full h-full object-cover object-top block"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center">
                      <span className="text-4xl font-black">#{player.number}</span>
                      <span className="text-[10px] text-slate-400 font-sans font-bold mt-1">TG HILGEN</span>
                    </div>
                  )}
                </div>

                {/* Photo upload camera button */}
                {!isReadOnly && (
                  <label
                    className="absolute -bottom-2 -right-2 p-2.5 rounded-full bg-red-600 text-white hover:bg-red-500 cursor-pointer shadow-lg hover:scale-110 active:scale-95 transition-all z-10"
                    title="Neues Foto hochladen"
                  >
                    <Camera className="w-4 h-4" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {/* Player Details & Right-Side Rückmeldung */}
              <div className="flex-1 space-y-2 text-center sm:text-left min-w-0">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                  <h3 className="text-xl font-black text-slate-900 tracking-tight">
                    #{player.number} {player.firstName} {player.lastName}
                  </h3>
                  {player.isCaptain && (
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                      Kapitän (C)
                    </span>
                  )}
                  {player.isViceCaptain && (
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                      Vize (VC)
                    </span>
                  )}
                </div>

                <p className="text-slate-500 font-semibold text-xs">
                  {player.position} {player.secondaryPosition ? `· ${player.secondaryPosition}` : ''} · Jahrgang {player.birthYear}
                </p>

                {/* Rückmeldung & Verfügbarkeit (Rechte Seite im Profil-Header) */}
                {playerEventStatus?.nextEvent && (
                  <div
                    className={`p-2.5 rounded-2xl border text-left space-y-1 ${
                      playerEventStatus.nextRsvp?.status === 'abgesagt'
                        ? 'bg-rose-50 border-rose-300 text-rose-900'
                        : playerEventStatus.nextRsvp?.status === 'zugesagt'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : playerEventStatus.nextRsvp?.status === 'unsicher'
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 opacity-80">
                        <Calendar className="w-3 h-3" />
                        <span>Rückmeldung ({playerEventStatus.nextEvent.date})</span>
                      </span>
                      <span
                        className={`text-[11px] font-black px-2 py-0.5 rounded-lg border ${
                          playerEventStatus.nextRsvp?.status === 'abgesagt'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : playerEventStatus.nextRsvp?.status === 'zugesagt'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : playerEventStatus.nextRsvp?.status === 'unsicher'
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}
                      >
                        {playerEventStatus.nextRsvp?.status === 'abgesagt'
                          ? '✗ Abgesagt'
                          : playerEventStatus.nextRsvp?.status === 'zugesagt'
                          ? '✓ Zugesagt'
                          : playerEventStatus.nextRsvp?.status === 'unsicher'
                          ? '? Unsicher'
                          : '○ Offen'}
                      </span>
                    </div>
                    <div className="text-[11px] font-bold truncate">
                      {playerEventStatus.nextEvent.opponent || playerEventStatus.nextEvent.title}
                    </div>
                    {playerEventStatus.nextRsvp?.status === 'abgesagt' && (
                      <div className="text-[11px] font-black text-rose-700">
                        Grund: {playerEventStatus.nextRsvp.reason || 'Abgesagt'}
                        {playerEventStatus.nextRsvp.note ? ` · "${playerEventStatus.nextRsvp.note}"` : ''}
                      </div>
                    )}
                    {playerEventStatus.nextRsvp?.status === 'unsicher' && playerEventStatus.nextRsvp.reason && (
                      <div className="text-[11px] font-bold text-amber-800">
                        Hinweis: {playerEventStatus.nextRsvp.reason}
                      </div>
                    )}
                    {playerEventStatus.upcomingAbsences.length > 0 && (
                      <div className="pt-1 border-t border-black/10 text-[10px] font-semibold">
                        Weitere Absagen/Unsicher:{' '}
                        {playerEventStatus.upcomingAbsences
                          .slice(0, 3)
                          .map(
                            ({ event, rsvp }) =>
                              `${event.date.slice(5)} (${rsvp?.reason || rsvp?.status})`
                          )
                          .join(', ')}
                      </div>
                    )}
                  </div>
                )}

                {/* Klickbare Foto-Info nur für Trainer / Admin */}
                {!isReadOnly ? (
                  <label className="inline-flex items-center gap-1.5 text-xs text-red-600 font-bold hover:text-red-700 cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    <span>Klicke hier, um das Profilfoto zu ändern</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 font-medium">
                    TG Hilgen 1904 e.V. · Offizieller C1-Spieler
                  </span>
                )}
                {photoError && (
                  <p className="text-[11px] font-bold text-rose-600">{photoError}</p>
                )}
              </div>
            </div>

            {/* Performance Stats (Automatisch aus Kalender + Direkt Dabei/Fehlt editierbar) */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-800 text-xs">Spiele &amp; Training Statistiken:</span>
                  <span
                    className={`text-[10px] font-black px-1.5 py-0.5 rounded border ${
                      editStatsMode === 'auto'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {editStatsMode === 'auto' ? '⚡ Auto (Kalender)' : '✏️ Manuell'}
                  </span>
                </div>
                {!isReadOnly && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!computedPlayerStats) return;
                        setEditMatchesDabei(computedPlayerStats.calMatchDabei);
                        setEditMatchesFehlt(computedPlayerStats.calMatchFehlt);
                        setEditTrainDabei(computedPlayerStats.calTrainDabei);
                        setEditTrainFehlt(computedPlayerStats.calTrainFehlt);
                        setEditStatsMode('auto');
                      }}
                      className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors"
                      title="Werte automatisch aus dem Kalender (Dabei / Fehlt) übernehmen"
                    >
                      ⚡ Aus Kalender (Auto)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditMatchesDabei(0);
                        setEditMatchesFehlt(0);
                        setEditTrainDabei(0);
                        setEditTrainFehlt(0);
                        setEditStatsMode('manual');
                      }}
                      className="text-[10px] font-bold text-rose-600 hover:text-rose-700 hover:underline"
                    >
                      Auf 0 setzen
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                <div className="bg-white p-2 rounded-xl border border-blue-200">
                  <span className="text-[10px] text-blue-700 font-bold block mb-1">Spiele (Dabei)</span>
                  {!isReadOnly ? (
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={editMatchesDabei}
                      onChange={(e) => {
                        setEditMatchesDabei(Math.max(0, Number(e.target.value)));
                        setEditStatsMode('manual');
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1 text-center font-mono font-bold text-slate-900 text-xs"
                    />
                  ) : (
                    <span className="text-base font-black font-mono text-blue-700 block">
                      {computedPlayerStats?.spieleDabei ?? 0}
                    </span>
                  )}
                </div>

                <div className="bg-white p-2 rounded-xl border border-rose-200">
                  <span className="text-[10px] text-rose-700 font-bold block mb-1">Spiele (Fehlt)</span>
                  {!isReadOnly ? (
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={editMatchesFehlt}
                      onChange={(e) => {
                        setEditMatchesFehlt(Math.max(0, Number(e.target.value)));
                        setEditStatsMode('manual');
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1 text-center font-mono font-bold text-slate-900 text-xs"
                    />
                  ) : (
                    <span className="text-base font-black font-mono text-rose-700 block">
                      {computedPlayerStats?.spieleFehlt ?? 0}
                    </span>
                  )}
                </div>

                <div className="bg-white p-2 rounded-xl border border-emerald-200">
                  <span className="text-[10px] text-emerald-700 font-bold block mb-1">Training (Dabei)</span>
                  {!isReadOnly ? (
                    <input
                      type="number"
                      min={0}
                      max={300}
                      value={editTrainDabei}
                      onChange={(e) => {
                        setEditTrainDabei(Math.max(0, Number(e.target.value)));
                        setEditStatsMode('manual');
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1 text-center font-mono font-bold text-slate-900 text-xs"
                    />
                  ) : (
                    <span className="text-base font-black font-mono text-emerald-600 block">
                      {computedPlayerStats?.trainDabei ?? 0}
                    </span>
                  )}
                </div>

                <div className="bg-white p-2 rounded-xl border border-rose-200">
                  <span className="text-[10px] text-rose-700 font-bold block mb-1">Training (Fehlt)</span>
                  {!isReadOnly ? (
                    <input
                      type="number"
                      min={0}
                      max={300}
                      value={editTrainFehlt}
                      onChange={(e) => {
                        setEditTrainFehlt(Math.max(0, Number(e.target.value)));
                        setEditStatsMode('manual');
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1 text-center font-mono font-bold text-slate-900 text-xs"
                    />
                  ) : (
                    <span className="text-base font-black font-mono text-rose-600 block">
                      {computedPlayerStats?.trainFehlt ?? 0}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 bg-white p-2 rounded-xl border border-slate-200">
                <span>
                  Spiele Ges.:{' '}
                  <strong className="font-mono text-slate-900">
                    {editMatchesDabei + editMatchesFehlt}
                  </strong>{' '}
                  · Training Ges.:{' '}
                  <strong className="font-mono text-slate-900">
                    {editTrainDabei + editTrainFehlt}
                  </strong>
                </span>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                  Quote:{' '}
                  {editTrainDabei + editTrainFehlt > 0
                    ? Math.round((editTrainDabei / (editTrainDabei + editTrainFehlt)) * 100)
                    : 0}
                  %
                </span>
              </div>

              {computedPlayerStats && (
                <div className="text-[10px] text-slate-500 flex flex-wrap items-center justify-between gap-1 px-1">
                  <span>
                    Kalender-Zählung live: Spiele ({computedPlayerStats.calMatchDabei} Dabei / {computedPlayerStats.calMatchFehlt} Fehlt) · Training ({computedPlayerStats.calTrainDabei} Dabei / {computedPlayerStats.calTrainFehlt} Fehlt)
                    {editStatsMode === 'manual' ? ' · Neue Kalender-Termine zählen automatisch +1 dazu' : ''}
                  </span>
                </div>
              )}

              {/* Performance Overall Star Rating (Ø Spiel & Training + Manuelle Anpassung) */}
              <div className="bg-white border border-amber-200 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-black text-slate-900">
                    <span>⭐ Gesamtnote (Profil):</span>
                    <span className="px-2 py-0.5 rounded-lg bg-amber-400 text-slate-950 font-mono font-black">
                      {formatStarRatingValue(editStarRating)}/10
                    </span>
                    <span
                      className={`text-[10px] font-black px-1.5 py-0.5 rounded border ${
                        editStarRatingMode === 'auto'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {editStarRatingMode === 'auto' ? 'Ø Spiel & Training' : 'Manuell'}
                    </span>
                  </div>
                  {computedPerfRating?.averageRating !== null && computedPerfRating && (
                    <div className="text-[10px] text-slate-500 font-medium">
                      Ø aus Spiel ({computedPerfRating.matchAverage ?? '–'}) &amp; Training ({computedPerfRating.trainingAverage ?? '–'}):{' '}
                      <strong className="text-slate-800 font-mono">
                        {formatStarRatingValue(computedPerfRating.averageRating)}/10
                      </strong>
                    </div>
                  )}
                </div>

                {isAdminOrTrainer && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={editStarRating <= 1}
                      onClick={() => {
                        setEditStarRating((prev) => Math.max(1, Math.round((prev - 0.5) * 10) / 10));
                        setEditStarRatingMode('manual');
                      }}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-rose-600 hover:text-white text-slate-800 font-black text-sm disabled:opacity-40 transition-colors"
                      title="Note um 0.5 verringern"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      step={0.5}
                      value={editStarRating}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        if (!isNaN(val)) {
                          setEditStarRating(Math.max(1, Math.min(10, Math.round(val * 10) / 10)));
                          setEditStarRatingMode('manual');
                        }
                      }}
                      className="w-14 bg-slate-50 border border-slate-200 rounded-lg py-1 text-center font-mono font-black text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={editStarRating >= 10}
                      onClick={() => {
                        setEditStarRating((prev) => Math.min(10, Math.round((prev + 0.5) * 10) / 10));
                        setEditStarRatingMode('manual');
                      }}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-emerald-600 hover:text-white text-slate-800 font-black text-sm disabled:opacity-40 transition-colors"
                      title="Note um 0.5 erhöhen"
                    >
                      +
                    </button>
                    {computedPerfRating?.averageRating !== null && computedPerfRating && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditStarRating(computedPerfRating.averageRating!);
                          setEditStarRatingMode('auto');
                        }}
                        className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-black text-[10px] transition-colors"
                        title="Automatischen Durchschnitt aus Spiel- & Trainingsnoten übernehmen"
                      >
                        ⚡ Ø Auto
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Event Performance Grades from Kalender */}
              {playerGrades.length > 0 && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-2.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-black text-amber-950">
                    <Award className="w-3.5 h-3.5 text-amber-600" />
                    <span>Spiel- &amp; Trainingsnoten ({playerGrades.length})</span>
                  </div>
                  <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                    {playerGrades.map((g) => (
                      <div
                        key={g.eventId}
                        className="bg-white border border-amber-200/80 rounded-lg px-2 py-1 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-slate-800 truncate block">
                            {g.type === 'training' ? 'Training' : 'Spiel'}: {g.title} ({g.date})
                          </span>
                          {g.rating.note && (
                            <span className="text-[10px] text-slate-500 italic truncate block">
                              "{g.rating.note}"
                            </span>
                          )}
                        </div>
                        <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white font-mono font-black text-[11px] shrink-0 tabular-nums">
                          {g.rating.score}/10
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Trikotnummer, Position & Unterposition in einer Reihe */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
              <div className="grid grid-cols-[72px_1fr_1fr] sm:grid-cols-[84px_1fr_1fr] gap-2 items-end">
                <div>
                  <label className="block font-bold text-slate-800 text-[11px] mb-1 truncate">
                    👕 Trikotnr.
                  </label>
                  {!isReadOnly ? (
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={editNumberInput}
                      onChange={(e) => setEditNumberInput(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-mono font-black text-slate-900 text-center focus:outline-none focus:ring-2 focus:ring-red-500/20"
                    />
                  ) : (
                    <div className="p-2 bg-white rounded-xl border border-slate-200 font-mono font-black text-xs text-slate-900 text-center">
                      #{player.number}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-800 text-[11px] mb-1 truncate">
                    Position
                  </label>
                  {!isReadOnly ? (
                    <select
                      value={editPosition}
                      onChange={(e) => {
                        const nextPos = e.target.value as PlayerPosition;
                        setEditPosition(nextPos);
                        setEditSecondaryPosition(
                          normalizeSubPositionForRole(nextPos, editSecondaryPosition)
                        );
                      }}
                      className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                    >
                      <option value="Torwart">Torwart</option>
                      <option value="Abwehr">Abwehr</option>
                      <option value="Mittelfeld">Mittelfeld</option>
                      <option value="Sturm">Sturm</option>
                    </select>
                  ) : (
                    <div className="p-2 bg-white rounded-xl border border-slate-200 font-bold text-xs text-slate-800 truncate">
                      {player.position}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-800 text-[11px] mb-1 truncate">
                    Unterposition
                  </label>
                  {!isReadOnly ? (
                    <select
                      value={normalizeSubPositionForRole(editPosition, editSecondaryPosition)}
                      onChange={(e) => setEditSecondaryPosition(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                    >
                      {(SUB_POSITIONS_BY_ROLE[editPosition] || []).map((subPos) => (
                        <option key={subPos} value={subPos}>
                          {subPos}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="p-2 bg-white rounded-xl border border-slate-200 font-bold text-xs text-slate-800 truncate">
                      {normalizeSubPositionForRole(player.position, player.secondaryPosition) || '–'}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Starker Fuß Auswählen */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-800 text-xs">
                  Starker Fuß:
                </label>
                <span className="text-[11px] font-bold text-red-600">
                  {player.strongFoot === 'Rechts' || (player.strongFoot as any) === 'Rechtsfuß' ? 'Rechtsfuß' : player.strongFoot === 'Links' || (player.strongFoot as any) === 'Linksfuß' ? 'Linksfuß' : 'Beidfüßig'}
                </span>
              </div>

              {!isReadOnly ? (
                <div className="grid grid-cols-3 gap-2">
                  {(['Rechts', 'Links', 'Beidfüßig'] as const).map((foot) => {
                    const isSelected = editStrongFoot === foot;
                    const label = foot === 'Rechts' ? 'Rechtsfuß' : foot === 'Links' ? 'Linksfuß' : 'Beidfüßig';
                    return (
                      <button
                        key={foot}
                        type="button"
                        onClick={() => setEditStrongFoot(foot)}
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition-all border ${
                          isSelected
                            ? 'bg-red-600 text-white border-red-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        👟 {label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-800 text-center">
                  👟 Bevorzugter Fuß: {player.strongFoot === 'Links' ? 'Linksfuß' : player.strongFoot === 'Beidfüßig' ? 'Beidfüßig' : 'Rechtsfuß'}
                </div>
              )}
            </div>

            {/* Status Editing */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="block font-bold text-slate-700 text-xs">
                Fitness- / Verfügbarkeitsstatus:
              </label>

              {!isReadOnly ? (
                <>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['Fit', 'Angeschlagen', 'Verletzt', 'Abwesend'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setEditStatus(st)}
                        className={`py-2 px-1 text-center rounded-xl font-bold text-[11px] transition-all ${
                          editStatus === st
                            ? st === 'Fit'
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : st === 'Angeschlagen'
                              ? 'bg-amber-500 text-white shadow-xs'
                              : st === 'Verletzt'
                              ? 'bg-rose-600 text-white shadow-xs'
                              : 'bg-slate-700 text-white shadow-xs'
                            : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    placeholder="Status-Notiz (z.B. Trainingspause bis Donnerstag)"
                    value={editStatusNote}
                    onChange={(e) => setEditStatusNote(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-slate-900 text-xs mt-2 font-medium"
                  />
                </>
              ) : (
                <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        player.status === 'Fit'
                          ? 'bg-emerald-500'
                          : player.status === 'Angeschlagen'
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                    />
                    <span>{player.status || 'Fit'}</span>
                  </span>
                  {player.statusNote && (
                    <span className="text-[11px] text-slate-500 italic">
                      "{player.statusNote}"
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Kontakt & Telefonnummer (für Gäste ausgeblendet) */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-600" />
                  <span>Telefonnummer & WhatsApp:</span>
                </span>
                {userRole !== 'guest' && player.phone && (
                  <div className="flex items-center gap-1.5">
                    <a
                      href={`https://wa.me/${player.phone.replace(/^0/, '49').replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] shadow-xs transition-colors"
                    >
                      <MessageCircle className="w-3 h-3" />
                      <span>WhatsApp</span>
                    </a>
                    <a
                      href={`tel:${player.phone}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-[10px] shadow-xs transition-colors"
                    >
                      <Phone className="w-3 h-3" />
                      <span>Anrufen</span>
                    </a>
                  </div>
                )}
              </div>

              {userRole === 'guest' ? (
                <div className="p-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-500 italic">
                  🔒 Telefonnummern sind nur für angemeldete Mitglieder sichtbar.
                </div>
              ) : !isReadOnly ? (
                <div>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="z.B. 017634461158"
                    className="w-full bg-white border border-slate-200 rounded-xl p-2 text-slate-900 text-xs font-mono font-bold focus:ring-1 focus:ring-red-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Deutsche Mobilnummer für WhatsApp und Anrufe.
                  </p>
                </div>
              ) : (
                <div className="p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800">
                  {player.phone ? (
                    <span>📞 {player.phone}</span>
                  ) : (
                    <span className="text-slate-400 font-normal italic">Keine Telefonnummer hinterlegt</span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <div>
                {!isReadOnly && onDeletePlayer && (
                  <>
                    {!isConfirmingDelete ? (
                      <button
                        type="button"
                        onClick={() => setIsConfirmingDelete(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-rose-600 hover:text-white hover:bg-rose-600 border border-rose-200 text-xs font-bold transition-all"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Spieler entfernen</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 p-1 bg-rose-50 border border-rose-300 rounded-xl animate-in fade-in duration-150">
                        <span className="text-[10px] font-black text-rose-700 pl-1">Wirklich entfernen?</span>
                        <button
                          type="button"
                          onClick={() => {
                            onDeletePlayer(player.id);
                            setIsConfirmingDelete(false);
                            onClose();
                          }}
                          className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-black shadow-xs active:scale-95"
                        >
                          Ja, entfernen!
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsConfirmingDelete(false)}
                          className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 rounded-lg text-[11px] font-bold border border-slate-200"
                        >
                          Abbrechen
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-slate-600 font-bold text-xs hover:text-slate-900 bg-slate-100 rounded-xl"
                >
                  {isReadOnly ? 'Schließen' : 'Abbrechen'}
                </button>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={handleSaveExisting}
                    className="px-5 py-2 font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-md shadow-red-600/20 text-xs active:scale-95"
                  >
                    Änderungen speichern ✓
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
