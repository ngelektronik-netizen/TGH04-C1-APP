import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Shield,
  MapPin,
  Clock,
  Trophy,
  ExternalLink,
  Globe,
  Phone,
  Mail,
  Edit2,
  Save,
  Plus,
  Trash2,
  Upload,
  RotateCcw,
} from 'lucide-react';
import { TGHilgenLogo } from './TGHilgenLogo';
import { INITIAL_CLUB_PROFILE } from '../data/initialData';
import { ClubProfile, TrainingSlot, UserRole } from '../types/football';
import { compressPhotoDataUrl } from '../services/teamSyncService';
import {
  extractContributionAmountFromText,
  resolveMonthlyContributionAmount,
} from '../utils/kasseFee';

interface ClubDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  clubProfile?: ClubProfile;
  userRole?: UserRole;
  initialEditMode?: boolean;
  onSaveClubProfile?: (updatedProfile: ClubProfile) => void;
}

export const ClubDetailsModal: React.FC<ClubDetailsModalProps> = ({
  isOpen,
  onClose,
  clubProfile,
  userRole = 'guest',
  initialEditMode = false,
  onSaveClubProfile,
}) => {
  const activeProfile = clubProfile || INITIAL_CLUB_PROFILE;
  const isAdmin = userRole === 'admin' || userRole === 'admin2';

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<ClubProfile>(activeProfile);
  const [formError, setFormError] = useState<string | null>(null);
  const [isCompressingLogo, setIsCompressingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft({
        ...activeProfile,
        trainingSlots: (activeProfile.trainingSlots || []).map((s) => ({ ...s })),
      });
      setIsEditing(Boolean(initialEditMode && isAdmin));
      setFormError(null);
    }
  }, [isOpen, initialEditMode, isAdmin, activeProfile]);

  if (!isOpen) return null;

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsCompressingLogo(true);
    setFormError(null);
    try {
      const rawDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Bild konnte nicht gelesen werden'));
        reader.readAsDataURL(file);
      });
      const compressed = await compressPhotoDataUrl(rawDataUrl);
      setDraft((prev) => ({
        ...prev,
        logoUrl: compressed || rawDataUrl,
      }));
    } catch {
      setFormError('Logo-Bild konnte nicht verarbeitet werden. Bitte anderes Bild wählen.');
    } finally {
      setIsCompressingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleAddSlot = () => {
    setDraft((prev) => ({
      ...prev,
      trainingSlots: [
        ...(prev.trainingSlots || []),
        {
          id: `ts-${Date.now()}`,
          day: 'Montag',
          frequency: 'Jede Woche',
          time: '18:30 – 20:00 Uhr',
          location: prev.homeGround || 'Sportplatz',
        },
      ],
    }));
  };

  const handleUpdateSlot = (slotId: string, field: keyof TrainingSlot, value: string) => {
    setDraft((prev) => ({
      ...prev,
      trainingSlots: (prev.trainingSlots || []).map((slot) =>
        slot.id === slotId ? { ...slot, [field]: value } : slot
      ),
    }));
  };

  const handleDeleteSlot = (slotId: string) => {
    setDraft((prev) => ({
      ...prev,
      trainingSlots: (prev.trainingSlots || []).filter((slot) => slot.id !== slotId),
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.clubName.trim() || !draft.shortName.trim()) {
      setFormError('Bitte Vereinsname und Kurzname angeben.');
      return;
    }
    const cleanedSlots = (draft.trainingSlots || [])
      .map((s) => ({
        ...s,
        day: s.day.trim(),
        frequency: s.frequency.trim() || 'Jede Woche',
        time: s.time.trim(),
        location: s.location.trim(),
      }))
      .filter((s) => s.day || s.time);

    const nextProfile: ClubProfile = {
      ...draft,
      clubName: draft.clubName.trim(),
      shortName: draft.shortName.trim(),
      tag: draft.tag.trim() || 'C1',
      teamCategory: draft.teamCategory.trim(),
      season: draft.season.trim(),
      association: draft.association.trim(),
      district: draft.district.trim(),
      league: draft.league.trim(),
      colors: draft.colors.trim(),
      founded: Number(draft.founded) || 1904,
      homeGround: draft.homeGround.trim(),
      address: draft.address.trim(),
      phone: draft.phone.trim(),
      email: draft.email.trim(),
      website: draft.website.trim(),
      fussballDeUrl: draft.fussballDeUrl.trim(),
      monthlyFee: draft.monthlyFee.trim(),
      monthlyContributionAmount:
        extractContributionAmountFromText(draft.monthlyFee) ??
        resolveMonthlyContributionAmount(draft),
      logoUrl: (draft.logoUrl || '').trim() || undefined,
      trainingSlots: cleanedSlots,
    };

    onSaveClubProfile?.(nextProfile);
    setIsEditing(false);
    setFormError(null);
  };

  const displayData = isEditing ? draft : activeProfile;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-7 max-w-2xl w-full my-8 space-y-5 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 sticky top-0 bg-white z-10">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-red-600" />
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              {isEditing ? 'Vereinsdaten & Team-Profil bearbeiten' : 'Vereinswappen & Vereinsdaten'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && onSaveClubProfile && !isEditing && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Bearbeiten</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {isEditing ? (
          <form onSubmit={handleSave} className="space-y-5 text-xs">
            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold">
                {formError}
              </div>
            )}

            {/* Logo Editor */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center gap-4">
              <div className="shrink-0">
                <TGHilgenLogo
                  size="lg"
                  withBorder
                  customLogoUrl={draft.logoUrl}
                  clubShortName={draft.shortName}
                />
              </div>

              <div className="flex-1 w-full space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isCompressingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold transition-colors disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isCompressingLogo ? 'Wird geladen...' : 'Vereinslogo hochladen'}</span>
                  </button>

                  {draft.logoUrl && (
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, logoUrl: undefined }))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Standard-Logo</span>
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Oder Logo-Bild-URL (optional)
                  </label>
                  <input
                    type="text"
                    value={draft.logoUrl || ''}
                    onChange={(e) => setDraft((prev) => ({ ...prev, logoUrl: e.target.value }))}
                    placeholder="https://... oder hochgeladenes Logo"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>
              </div>
            </div>

            {/* Vereins- und Teamdaten */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Vereinsname *</label>
                <input
                  type="text"
                  required
                  value={draft.clubName}
                  onChange={(e) => setDraft((p) => ({ ...p, clubName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Kurzname (Header) *</label>
                <input
                  type="text"
                  required
                  value={draft.shortName}
                  onChange={(e) => setDraft((p) => ({ ...p, shortName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Kürzel / Badge (z.B. C1)</label>
                <input
                  type="text"
                  value={draft.tag}
                  onChange={(e) => setDraft((p) => ({ ...p, tag: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Altersklasse / Team</label>
                <input
                  type="text"
                  value={draft.teamCategory}
                  onChange={(e) => setDraft((p) => ({ ...p, teamCategory: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Saison</label>
                <input
                  type="text"
                  value={draft.season}
                  onChange={(e) => setDraft((p) => ({ ...p, season: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Vereinsfarben</label>
                <input
                  type="text"
                  value={draft.colors}
                  onChange={(e) => setDraft((p) => ({ ...p, colors: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Gründungsjahr</label>
                <input
                  type="number"
                  value={draft.founded}
                  onChange={(e) => setDraft((p) => ({ ...p, founded: Number(e.target.value) || 1904 }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            {/* Anlage & Adresse */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Heimspielstätte / Sportplatz</label>
                <input
                  type="text"
                  value={draft.homeGround}
                  onChange={(e) => setDraft((p) => ({ ...p, homeGround: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Adresse (Straße, PLZ, Ort)</label>
                <input
                  type="text"
                  value={draft.address}
                  onChange={(e) => setDraft((p) => ({ ...p, address: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Liga / Staffel</label>
                <input
                  type="text"
                  value={draft.league}
                  onChange={(e) => setDraft((p) => ({ ...p, league: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Kreis / Bezirk</label>
                <input
                  type="text"
                  value={draft.district}
                  onChange={(e) => setDraft((p) => ({ ...p, district: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Verband</label>
                <input
                  type="text"
                  value={draft.association}
                  onChange={(e) => setDraft((p) => ({ ...p, association: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Mannschaftsbeitrag</label>
                <input
                  type="text"
                  value={draft.monthlyFee}
                  onChange={(e) => setDraft((p) => ({ ...p, monthlyFee: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            {/* Kontakt & Links */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Telefon</label>
                <input
                  type="text"
                  value={draft.phone}
                  onChange={(e) => setDraft((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">E-Mail</label>
                <input
                  type="email"
                  value={draft.email}
                  onChange={(e) => setDraft((p) => ({ ...p, email: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Vereins-Website</label>
                <input
                  type="text"
                  value={draft.website}
                  onChange={(e) => setDraft((p) => ({ ...p, website: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">fussball.de Mannschafts-URL</label>
                <input
                  type="url"
                  value={draft.fussballDeUrl}
                  onChange={(e) => setDraft((p) => ({ ...p, fussballDeUrl: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            {/* Trainingszeiten Editor */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-emerald-600" />
                  <span className="font-black text-slate-900">Feste Trainingszeiten</span>
                </div>
                <button
                  type="button"
                  onClick={handleAddSlot}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Trainingstag hinzufügen</span>
                </button>
              </div>

              {(draft.trainingSlots || []).length === 0 ? (
                <p className="text-slate-500 italic bg-slate-50 p-3 rounded-xl border border-slate-200">
                  Noch keine Trainingstage hinterlegt.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {(draft.trainingSlots || []).map((slot) => (
                    <div
                      key={slot.id}
                      className="p-3 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={slot.day}
                        onChange={(e) => handleUpdateSlot(slot.id, 'day', e.target.value)}
                        placeholder="Tag (z.B. Dienstag)"
                        className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-bold"
                      />
                      <input
                        type="text"
                        value={slot.time}
                        onChange={(e) => handleUpdateSlot(slot.id, 'time', e.target.value)}
                        placeholder="18:30 – 20:00 Uhr"
                        className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold"
                      />
                      <input
                        type="text"
                        value={slot.frequency}
                        onChange={(e) => handleUpdateSlot(slot.id, 'frequency', e.target.value)}
                        placeholder="Jede Woche"
                        className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700"
                      />
                      <input
                        type="text"
                        value={slot.location}
                        onChange={(e) => handleUpdateSlot(slot.id, 'location', e.target.value)}
                        placeholder="Sportplatz / Info"
                        className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700"
                      />
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleDeleteSlot(slot.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          title="Trainingstag entfernen"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold transition-colors"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black shadow-xs transition-colors"
              >
                <Save className="w-4 h-4" />
                <span>Vereinsdaten speichern</span>
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Official Emblem Showcase */}
            <div className="flex flex-col items-center justify-center text-center p-6 rounded-2xl bg-slate-50 border border-slate-200 relative">
              <TGHilgenLogo
                size="lg"
                withBorder
                customLogoUrl={displayData.logoUrl}
                clubShortName={displayData.shortName}
              />
              <h3 className="text-2xl font-black text-slate-900 mt-4 tracking-tight">
                {displayData.clubName}
              </h3>
              <p className="text-xs font-bold uppercase tracking-widest text-red-600 mt-0.5">
                {displayData.shortName} ({displayData.tag}) · Gegründet {displayData.founded} · {displayData.teamCategory}
              </p>
              <div className="flex items-center gap-2 mt-3 text-xs text-slate-600 font-semibold">
                <span className="inline-block w-3 h-3 rounded-full bg-red-600 border border-slate-300" />
                <span>Vereinsfarben: {displayData.colors}</span>
              </div>

              {displayData.fussballDeUrl && (
                <a
                  href={displayData.fussballDeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 text-xs font-bold transition-colors"
                >
                  <span>Offizielle Mannschaftsseite auf FUSSBALL.DE</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {/* Info Grid */}
            <div className="space-y-3 text-xs text-slate-700">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-start gap-3">
                <MapPin className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-slate-900 block">Sportgelände &amp; Anschrift:</span>
                  <p>{displayData.homeGround}</p>
                  <p className="text-slate-500">{displayData.address}</p>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-start gap-3">
                <Trophy className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-slate-900 block">Liga &amp; Verband:</span>
                  <p>
                    {displayData.league} ({displayData.district})
                  </p>
                  <p className="text-slate-500">
                    {displayData.association} · Saison {displayData.season}
                  </p>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-start gap-3">
                <Clock className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-slate-900 block">
                    Trainingszeiten ({displayData.tag || 'Team'}):
                  </span>
                  {(displayData.trainingSlots || []).length === 0 ? (
                    <p className="text-slate-500">Keine festen Trainingszeiten eingetragen</p>
                  ) : (
                    (displayData.trainingSlots || []).map((slot) => (
                      <p key={slot.id} className="font-bold text-slate-900">
                        {slot.day} {slot.time}{' '}
                        <span className="font-medium text-slate-500">({slot.frequency})</span>
                      </p>
                    ))
                  )}
                </div>
              </div>

              {((userRole !== 'guest' && displayData.phone) || displayData.email || displayData.website) && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap gap-x-5 gap-y-2">
                  {userRole !== 'guest' && displayData.phone && (
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <Phone className="w-3.5 h-3.5 text-red-600" />
                      <span className="font-semibold">{displayData.phone}</span>
                    </div>
                  )}
                  {displayData.email && (
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <Mail className="w-3.5 h-3.5 text-red-600" />
                      <span className="font-semibold">{displayData.email}</span>
                    </div>
                  )}
                  {displayData.website && (
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <Globe className="w-3.5 h-3.5 text-red-600" />
                      <a
                        href={
                          displayData.website.startsWith('http')
                            ? displayData.website
                            : `https://${displayData.website}`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-red-600 hover:underline"
                      >
                        {displayData.website}
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
              >
                Schließen
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
