import React, { useState, useRef } from 'react';
import { ClubProfile, TeamOfficial, UserRole } from '../types/football';
import { INITIAL_CLUB_PROFILE } from '../data/initialData';
import { compressPhotoDataUrl, readFileAsDataUrl } from '../utils/photoStorage';
import {
  Shield,
  Phone,
  MessageCircle,
  Mail,
  CheckCircle,
  Building,
  MapPin,
  Clock,
  ExternalLink,
  Plus,
  Edit2,
  Trash2,
  X,
  UserPlus,
  AlertTriangle,
  Wallet,
  CreditCard,
  Save,
  Check,
  Camera,
} from 'lucide-react';
import { SectionBannerContainer, SectionBannerEditButton } from './SectionBannerCustomizer';

interface VerantwortlicheViewProps {
  officials: TeamOfficial[];
  userRole?: UserRole;
  onAddOfficial?: (official: Omit<TeamOfficial, 'id'>) => void;
  onUpdateOfficial?: (official: TeamOfficial) => void;
  onDeleteOfficial?: (id: string) => void;
  onManualSave?: () => void;
  isManualSavedSuccess?: boolean;
  clubProfile?: ClubProfile;
  onEditClubProfile?: () => void;
  embedded?: boolean;
}

function normalizeWhatsApp(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) return digits.slice(1);
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0')) return `49${digits.slice(1)}`;
  return digits;
}

const ROLE_PRESETS = [
  'Cheftrainer',
  'CO Trainer',
  '2. CO Trainer',
  'Kassenwart',
  'Mannschaftsverantwortlicher',
];

export const VerantwortlicheView: React.FC<VerantwortlicheViewProps> = ({
  officials,
  userRole = 'guest',
  onAddOfficial,
  onUpdateOfficial,
  onDeleteOfficial,
  onManualSave,
  isManualSavedSuccess,
  clubProfile,
  onEditClubProfile,
  embedded = false,
}) => {
  const activeClub = clubProfile || INITIAL_CLUB_PROFILE;
  const isAdmin = userRole === 'admin' || userRole === 'admin2';
  const [selectedRole, setSelectedRole] = useState<string>('Alle');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const isKassenwartRole = userRole === 'kasse' || userRole === 'kassenwart';
  const canEditAll =
    userRole === 'admin' || userRole === 'trainer' || userRole === 'admin2';
  const canEditKasse = canEditAll || isKassenwartRole;

  const canEditOfficial = (official: TeamOfficial) => {
    return canEditAll || (isKassenwartRole && official.role.toLowerCase().includes('kasse'));
  };

  // Add/Edit Modal state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [formRole, setFormRole] = useState('CO Trainer');
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formWhatsApp, setFormWhatsApp] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPaypal, setFormPaypal] = useState('');
  const [formIban, setFormIban] = useState('');
  const [formPhotoUrl, setFormPhotoUrl] = useState('');
  const [formBio, setFormBio] = useState('');
  const [formResponsibilities, setFormResponsibilities] = useState('');
  const [formIsPrimary, setFormIsPrimary] = useState(false);

  const cardPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const modalPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [photoTargetOfficial, setPhotoTargetOfficial] = useState<TeamOfficial | null>(null);

  // Delete confirmation modal
  const [deletingOfficial, setDeletingOfficial] = useState<TeamOfficial | null>(
    null
  );

  const handleTriggerCardPhotoPicker = (official: TeamOfficial) => {
    setPhotoTargetOfficial(official);
    cardPhotoInputRef.current?.click();
  };

  const handleCardPhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !photoTargetOfficial || !onUpdateOfficial) {
      setPhotoTargetOfficial(null);
      return;
    }
    try {
      const raw = await readFileAsDataUrl(file);
      const compressed = await compressPhotoDataUrl(raw, 220, 0.76);
      onUpdateOfficial({
        ...photoTargetOfficial,
        photoUrl: compressed || raw,
      });
    } catch {
      // Ignore unreadable image file
    } finally {
      setPhotoTargetOfficial(null);
    }
  };

  const handleDeleteCardPhoto = (official: TeamOfficial) => {
    if (!onUpdateOfficial) return;
    onUpdateOfficial({
      ...official,
      photoUrl: '',
    });
  };

  const handleModalPhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await readFileAsDataUrl(file);
      const compressed = await compressPhotoDataUrl(raw, 220, 0.76);
      setFormPhotoUrl(compressed || raw);
    } catch {
      // Ignore unreadable image file
    }
  };

  const handleCopyValue = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const openAddModal = (preset: 'custom' | 'co-trainer' | 'kassenwart' = 'custom') => {
    setEditingId(null);
    setFormError(null);
    if (preset === 'co-trainer') {
      const hasCoTrainer = officials.some((o) =>
        o.role.toLowerCase().includes('co') && o.role.toLowerCase().includes('trainer')
      );
      setFormRole(hasCoTrainer ? '2. CO Trainer' : 'CO Trainer');
      setFormName('');
      setFormPhone('');
      setFormWhatsApp('');
      setFormEmail('');
      setFormPaypal('');
      setFormIban('');
      setFormPhotoUrl('');
      setFormBio('Co-Trainer der C1-Jugend. Unterstützung bei Training und Spieltag.');
      setFormResponsibilities(
        'Trainingsleitung & Übungsformen\nAufwärmprogramm & Spieltagsunterstützung'
      );
      setFormIsPrimary(false);
    } else if (preset === 'kassenwart') {
      setFormRole('Kassenwart');
      setFormName('');
      setFormPhone('');
      setFormWhatsApp('');
      setFormEmail('');
      setFormPaypal('');
      setFormIban('');
      setFormPhotoUrl('');
      setFormBio('Kassenwart der Mannschaft. Verantwortlich für Beitragsverwaltung und Mannschaftskasse.');
      setFormResponsibilities(
        'Verwaltung der Mannschaftskasse (10€ mtl. pro Kind)\nBeitragsübersicht & Kassenbuch'
      );
      setFormIsPrimary(false);
    } else {
      setFormRole('CO Trainer');
      setFormName('');
      setFormPhone('');
      setFormWhatsApp('');
      setFormEmail('');
      setFormPaypal('');
      setFormIban('');
      setFormPhotoUrl('');
      setFormBio('');
      setFormResponsibilities('');
      setFormIsPrimary(false);
    }
    setIsFormModalOpen(true);
  };

  const openEditModal = (official: TeamOfficial) => {
    setEditingId(official.id);
    setFormError(null);
    setFormRole(official.role || '');
    setFormName(official.name || '');
    setFormPhone(official.phone || '');
    setFormWhatsApp(official.whatsAppNumber || '');
    setFormEmail(official.email || '');
    setFormPaypal(official.paypal || '');
    setFormIban(official.iban || '');
    setFormPhotoUrl(official.photoUrl || '');
    setFormBio(official.bio || '');
    setFormResponsibilities((official.responsibilities || []).join('\n'));
    setFormIsPrimary(!!official.isPrimaryContact);
    setIsFormModalOpen(true);
  };

  const handlePhoneChange = (val: string) => {
    const prevAuto = normalizeWhatsApp(formPhone);
    setFormPhone(val);
    if (!formWhatsApp || formWhatsApp === prevAuto) {
      setFormWhatsApp(normalizeWhatsApp(val));
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formRole.trim()) {
      setFormError('Bitte eine Rolle eingeben (z.B. CO Trainer oder Kassenwart).');
      return;
    }
    if (!formName.trim()) {
      setFormError('Bitte einen Namen eingeben.');
      return;
    }

    const responsibilitiesList = formResponsibilities
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const payload: Omit<TeamOfficial, 'id'> = {
      role: formRole.trim(),
      name: formName.trim(),
      phone: formPhone.trim(),
      whatsAppNumber: formWhatsApp.trim() || normalizeWhatsApp(formPhone.trim()),
      email: formEmail.trim(),
      paypal: formPaypal.trim() || undefined,
      iban: formIban.trim() || undefined,
      photoUrl: formPhotoUrl || undefined,
      bio: formBio.trim() || `${formRole.trim()} der TG Hilgen 04 C1-Jugend.`,
      responsibilities:
        responsibilitiesList.length > 0
          ? responsibilitiesList
          : [`Ansprechpartner (${formRole.trim()})`],
      isPrimaryContact: formIsPrimary,
    };

    if (editingId && onUpdateOfficial) {
      onUpdateOfficial({
        ...payload,
        id: editingId,
      });
    } else if (!editingId && onAddOfficial) {
      onAddOfficial(payload);
    }
    setIsFormModalOpen(false);
  };

  const handleConfirmDelete = () => {
    if (!deletingOfficial || !onDeleteOfficial) return;
    onDeleteOfficial(deletingOfficial.id);
    setDeletingOfficial(null);
  };

  const filteredOfficials =
    selectedRole === 'Alle'
      ? officials
      : officials.filter((o) =>
          o.role.toLowerCase().includes(selectedRole.toLowerCase())
        );

  const headerToolbarContent = (
    <div className="relative z-10">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5 text-red-600" />
            </div>
            <div>
              {embedded ? (
                <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  Mannschaftsverantwortliche &amp; Trainerteam
                </h2>
              ) : (
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  Mannschaftsverantwortliche &amp; Trainerteam
                </h1>
              )}
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Offizielle Ansprechpartner der TG Hilgen 04 C1-Jugend ({officials.length} Personen)
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEditAll && onAddOfficial && (
            <>
              <button
                type="button"
                onClick={() => openAddModal('co-trainer')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black shadow-xs transition-all active:scale-95 whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>+ 2. CO-Trainer hinzufügen</span>
              </button>
              <button
                type="button"
                onClick={() => openAddModal('custom')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition-all active:scale-95 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Person hinzufügen</span>
              </button>
            </>
          )}

          {canEditKasse && onAddOfficial && (
            <button
              type="button"
              onClick={() => openAddModal('kassenwart')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition-all active:scale-95 whitespace-nowrap"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>+ Kassenwart</span>
            </button>
          )}

          {!canEditAll && !canEditKasse && userRole !== 'guest' && (
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs text-slate-700 font-semibold">
              <Phone className="w-3.5 h-3.5 text-emerald-600" />
              <span>Erreichbar via WhatsApp &amp; Telefon</span>
            </div>
          )}

          {!embedded && onManualSave && (
            <button
              type="button"
              onClick={onManualSave}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black shadow-xs transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                isManualSavedSuccess
                  ? 'bg-red-700 text-white ring-2 ring-red-300'
                  : 'bg-red-600 hover:bg-red-700 text-white'
              }`}
              title="Änderungen im System & Cloud speichern"
            >
              {isManualSavedSuccess ? (
                <>
                  <Check className="w-3.5 h-3.5 text-white" />
                  <span>Gespeichert! ✓</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5 text-white" />
                  <span>Speichern</span>
                </>
              )}
            </button>
          )}

          {!embedded && (
            <SectionBannerEditButton
              sectionId="trainer"
              label="Mannschaftsverantwortliche & Trainerteam"
            />
          )}
        </div>
      </div>

      {/* Roles Quick Filter */}
      <div className="mt-5 pt-4 border-t border-slate-200 flex items-center gap-1.5 overflow-x-auto">
        {['Alle', 'Cheftrainer', 'CO Trainer', 'Mannschaftsverantwortlich', 'Kassenwart'].map((role) => (
          <button
            key={role}
            type="button"
            onClick={() => setSelectedRole(role)}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap ${
              selectedRole === role
                ? 'bg-red-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 bg-slate-100 border border-slate-200'
            }`}
          >
            {role === 'Mannschaftsverantwortlich' ? 'Verantwortlicher' : role}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      {embedded ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
          {headerToolbarContent}
        </div>
      ) : (
        <SectionBannerContainer
          sectionId="trainer"
          defaultBorderClass="border border-slate-200"
          className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm"
        >
          {headerToolbarContent}
        </SectionBannerContainer>
      )}

      {/* Officials Grid */}
      {filteredOfficials.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
          <p className="text-sm font-bold text-slate-600">
            Für diesen Filter wurde noch keine Person eingetragen.
          </p>
          {canEditAll && onAddOfficial && (
            <button
              type="button"
              onClick={() => openAddModal('custom')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-black"
            >
              <Plus className="w-4 h-4" />
              <span>Jetzt hinzufügen</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredOfficials.map((official) => {
            const isTrainer = official.role.toLowerCase().includes('trainer');
            const isKassenwart = official.role.toLowerCase().includes('kassenwart');
            const editable = canEditOfficial(official);
            const initials = official.name
              .trim()
              .split(/\s+/)
              .filter(Boolean)
              .map((n) => n[0])
              .join('')
              .slice(0, 3)
              .toUpperCase();

            const isGuestReadOnly = userRole === 'guest';
            const hasPhone = !isGuestReadOnly && Boolean(official.phone && official.phone.trim());
            const hasWhatsApp = !isGuestReadOnly && Boolean(official.whatsAppNumber && official.whatsAppNumber.trim());
            const hasEmail = !isGuestReadOnly && Boolean(official.email && official.email.trim());

            return (
              <div
                key={official.id}
                className="bg-white border border-slate-200 hover:border-slate-300 rounded-3xl p-5 sm:p-6 flex flex-col justify-between space-y-4 shadow-sm transition-all"
              >
                <div>
                  {/* Official Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {/* Top-Left Passfoto / Vesikalık Portrait Slot */}
                      <div className="shrink-0 flex flex-col items-center gap-1">
                        <div
                          className={`w-16 h-20 rounded-2xl flex flex-col items-center justify-center font-black text-base border-2 overflow-hidden shadow-xs relative ${
                            official.photoUrl
                              ? 'border-slate-300 bg-slate-100'
                              : isTrainer
                              ? 'bg-red-50 text-red-600 border-red-200'
                              : isKassenwart
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-800 border-slate-200'
                          }`}
                        >
                          {official.photoUrl ? (
                            <img
                              src={official.photoUrl}
                              alt={official.name}
                              className="w-full h-full object-cover object-top"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center gap-0.5 text-center px-1">
                              <span className="leading-none">{initials || '?'}</span>
                              {editable && (
                                <span className="text-[9px] font-bold uppercase tracking-tight opacity-70">
                                  Passbild
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {editable && onUpdateOfficial && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleTriggerCardPhotoPicker(official)}
                              className="px-1.5 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10px] font-bold text-slate-700 flex items-center gap-0.5 transition-colors"
                              title={official.photoUrl ? 'Passbild ändern' : 'Passbild hochladen'}
                            >
                              <Camera className="w-2.5 h-2.5 text-red-600" />
                              <span>{official.photoUrl ? 'Ändern' : 'Bild'}</span>
                            </button>
                            {official.photoUrl && (
                              <button
                                type="button"
                                onClick={() => handleDeleteCardPhoto(official)}
                                className="p-0.5 rounded-md bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 transition-colors"
                                title="Passbild löschen"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 pt-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-extrabold uppercase tracking-wider text-red-600">
                            {official.role}
                          </span>
                          {official.isPrimaryContact && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                              Hauptkontakt
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-black text-slate-900 tracking-tight truncate">
                          {official.name}
                        </h3>
                      </div>
                    </div>

                    {editable && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onUpdateOfficial && (
                          <button
                            type="button"
                            onClick={() => openEditModal(official)}
                            className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold flex items-center gap-1 transition-colors"
                            title="Name, Telefon, IBAN, PayPal bearbeiten"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Bearbeiten</span>
                          </button>
                        )}
                        {onDeleteOfficial && (
                          <button
                            type="button"
                            onClick={() => setDeletingOfficial(official)}
                            className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors"
                            title={`${official.name} entfernen`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Bio & Description */}
                  <p className="text-xs text-slate-600 mt-3 leading-relaxed font-medium">
                    {official.bio}
                  </p>

                  {/* Contact Info Details (explicit display of phone & email so edits/deletions are immediately visible) */}
                  {(hasPhone || hasEmail) && (
                    <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                      {hasPhone && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-mono font-semibold">
                          <Phone className="w-3 h-3 text-emerald-600" />
                          {official.phone}
                        </span>
                      )}
                      {hasEmail && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-medium truncate max-w-full">
                          <Mail className="w-3 h-3 text-red-600 shrink-0" />
                          <span className="truncate">{official.email}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {/* Payment info (PayPal & IBAN) - hidden for guests */}
                  {!isGuestReadOnly && (official.paypal || official.iban || (isKassenwart && editable)) && (
                    <div className="mt-3.5 p-3.5 bg-emerald-50/80 border border-emerald-200 rounded-2xl space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-emerald-950 block text-[11px] uppercase tracking-wider">
                          💳 Zahlungsverbindung Mannschaftskasse:
                        </span>
                        {editable && onUpdateOfficial && (
                          <button
                            type="button"
                            onClick={() => openEditModal(official)}
                            className="text-[10px] font-bold text-emerald-800 hover:text-emerald-950 underline"
                          >
                            IBAN / PayPal ändern
                          </button>
                        )}
                      </div>

                      {official.paypal && (
                        <div className="flex items-center justify-between gap-2 bg-white p-2 rounded-xl border border-emerald-200/80">
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="font-bold text-blue-600">🅿️ PayPal:</span>
                            <span className="font-mono text-slate-800 select-all font-semibold truncate">
                              {official.paypal}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyValue(`paypal-${official.id}`, official.paypal || '')}
                            className="shrink-0 px-2 py-1 text-[10px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg border border-blue-200"
                          >
                            {copiedKey === `paypal-${official.id}` ? 'Kopiert ✓' : 'Kopieren'}
                          </button>
                        </div>
                      )}

                      {official.iban && (
                        <div className="flex items-center justify-between gap-2 bg-white p-2 rounded-xl border border-emerald-200/80">
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="font-bold text-emerald-800">🏦 IBAN:</span>
                            <span className="font-mono text-slate-800 select-all font-semibold truncate">
                              {official.iban}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyValue(`iban-${official.id}`, official.iban?.replace(/\s+/g, '') || '')
                            }
                            className="shrink-0 px-2 py-1 text-[10px] font-bold bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-lg border border-emerald-300"
                          >
                            {copiedKey === `iban-${official.id}` ? 'Kopiert ✓' : 'Kopieren'}
                          </button>
                        </div>
                      )}

                      {!official.paypal && !official.iban && (
                        <div className="text-[11px] text-emerald-800/80 italic">
                          Keine IBAN oder PayPal-Adresse hinterlegt.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Responsibilities list */}
                  {official.responsibilities && official.responsibilities.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-200">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1.5">
                        Zuständigkeiten:
                      </span>
                      <ul className="space-y-1">
                        {official.responsibilities.map((resp, idx) => (
                          <li key={idx} className="text-xs text-slate-700 flex items-start gap-1.5 font-medium">
                            <CheckCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                            <span>{resp}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Direct Action Contacts: Phone, WhatsApp, Email */}
                {(hasPhone || hasWhatsApp || hasEmail) ? (
                  <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {hasPhone && (
                      <a
                        href={`tel:${official.phone.replace(/\s+/g, '')}`}
                        className="min-h-[40px] px-2 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-center gap-1.5 text-xs font-bold text-slate-800 transition-all active:scale-95 shadow-xs"
                        title={`${official.name} anrufen (${official.phone})`}
                      >
                        <Phone className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Anrufen</span>
                      </a>
                    )}

                    {hasWhatsApp && (
                      <a
                        href={`https://wa.me/${official.whatsAppNumber}?text=${encodeURIComponent(
                          `Hallo ${official.name}, ich melde mich bezüglich der TG Hilgen 04 C1-Jugend:`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-2 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-800 transition-all active:scale-95 shadow-xs"
                        title="WhatsApp Chat starten"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                        <span>WhatsApp</span>
                      </a>
                    )}

                    {hasEmail && (
                      <a
                        href={`mailto:${official.email}?subject=${encodeURIComponent(
                          'Anfrage TG Hilgen 04 C1-Jugend'
                        )}`}
                        className="min-h-[40px] px-2 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-center gap-1.5 text-xs font-bold text-slate-800 transition-all active:scale-95 shadow-xs"
                        title="E-Mail schreiben"
                      >
                        <Mail className="w-3.5 h-3.5 text-red-600" />
                        <span>E-Mail</span>
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="pt-3 border-t border-slate-200 text-[11px] text-slate-400 italic text-center">
                    {isGuestReadOnly
                      ? '🔒 Telefonnummern & WhatsApp nur nach Login sichtbar'
                      : 'Keine Kontaktdaten hinterlegt'}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Vereinsgelände & Club Info Card */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <Building className="w-6 h-6 text-red-600" />
            <div>
              <h3 className="text-base font-black text-slate-900">{activeClub.clubName}</h3>
              <p className="text-xs text-slate-500">Heimstätte: {activeClub.homeGround}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
            {isAdmin && onEditClubProfile && (
              <button
                type="button"
                onClick={onEditClubProfile}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-bold text-red-700 transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Vereinsdaten bearbeiten</span>
              </button>
            )}
            {activeClub.fussballDeUrl && (
              <a
                href={activeClub.fussballDeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-bold text-red-600 hover:text-red-700 flex items-center gap-1"
              >
                <span>Vereinsseite fussball.de</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 text-xs text-slate-600 font-medium">
          <div className="flex items-start gap-2">
            <MapPin className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <strong className="text-slate-900 block font-bold">Sportplatzadresse:</strong>
              <span>{activeClub.address}</span>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Clock className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <strong className="text-slate-900 block font-bold">Trainingszeiten:</strong>
              {(activeClub.trainingSlots || []).length === 0 ? (
                <span>Siehe Kalender</span>
              ) : (
                <span>
                  {(activeClub.trainingSlots || [])
                    .map((s) => `${s.day} ${s.time} (${s.frequency})`)
                    .join(' · ')}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Shield className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <strong className="text-slate-900 block font-bold">Verband &amp; Kreis:</strong>
              <span>
                {activeClub.association} · {activeClub.district}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Official Modal */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-lg w-full my-8 space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-200 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600">
                  {editingId ? <Edit2 className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                </div>
                <h2 className="text-base font-black text-slate-900">
                  {editingId ? 'Verantwortlichen bearbeiten' : 'Neuen Verantwortlichen hinzufügen'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              {formError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold">
                  {formError}
                </div>
              )}

              {/* Role Selection */}
              <div>
                <label className="block text-slate-700 font-bold mb-1.5">Rolle / Funktion *</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {ROLE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={userRole === 'kasse' || userRole === 'kassenwart'}
                      onClick={() => setFormRole(preset)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        formRole === preset
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      } disabled:opacity-50`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  value={formRole}
                  disabled={userRole === 'kasse' || userRole === 'kassenwart'}
                  onChange={(e) => setFormRole(e.target.value)}
                  placeholder="z.B. CO Trainer, 2. CO Trainer, Kassenwart"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold disabled:opacity-70"
                />
              </div>

              {/* Portrait Photo Upload + Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="w-12 h-14 rounded-xl bg-white border border-slate-300 overflow-hidden flex items-center justify-center shrink-0">
                    {formPhotoUrl ? (
                      <img
                        src={formPhotoUrl}
                        alt={formName || 'Passbild'}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <Camera className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <span className="block font-bold text-slate-700 text-[11px]">
                      Passbild (optional)
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => modalPhotoInputRef.current?.click()}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-bold text-slate-800 flex items-center gap-1"
                      >
                        <Camera className="w-3 h-3 text-red-600" />
                        <span>{formPhotoUrl ? 'Ändern' : 'Hochladen'}</span>
                      </button>
                      {formPhotoUrl && (
                        <button
                          type="button"
                          onClick={() => setFormPhotoUrl('')}
                          className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[11px] font-bold text-rose-700"
                        >
                          Löschen
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Vor- und Nachname *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="z.B. Max Mustermann"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  />
                </div>
              </div>

              {/* Phone, WhatsApp, Email with clear/delete buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-slate-700 font-bold">Telefonnummer</label>
                    {formPhone && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormPhone('');
                          setFormWhatsApp('');
                        }}
                        className="text-[10px] font-bold text-rose-600 hover:underline flex items-center gap-0.5"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Löschen</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="z.B. +49 176 12345678"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-slate-700 font-bold">WhatsApp-Nummer</label>
                    {formWhatsApp && (
                      <button
                        type="button"
                        onClick={() => setFormWhatsApp('')}
                        className="text-[10px] font-bold text-rose-600 hover:underline flex items-center gap-0.5"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Löschen</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={formWhatsApp}
                    onChange={(e) => setFormWhatsApp(e.target.value)}
                    placeholder="z.B. 4917612345678"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 font-bold">E-Mail (optional)</label>
                  {formEmail && (
                    <button
                      type="button"
                      onClick={() => setFormEmail('')}
                      className="text-[10px] font-bold text-rose-600 hover:underline flex items-center gap-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Löschen</span>
                    </button>
                  )}
                </div>
                <input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="name@beispiel.de"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              {/* Payment details: IBAN & PayPal with clear/delete buttons */}
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3">
                <div className="flex items-center gap-1.5 text-emerald-950 font-black text-xs">
                  <CreditCard className="w-4 h-4 text-emerald-700" />
                  <span>Zahlungsdaten (IBAN &amp; PayPal · optional / Kassenwart)</span>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-emerald-950 font-bold">🅿️ PayPal (E-Mail / Me-Link)</label>
                    {formPaypal && (
                      <button
                        type="button"
                        onClick={() => setFormPaypal('')}
                        className="text-[10px] font-bold text-rose-600 hover:underline flex items-center gap-0.5"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>PayPal löschen</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={formPaypal}
                    onChange={(e) => setFormPaypal(e.target.value)}
                    placeholder="z.B. name@gmx.de"
                    className="w-full bg-white border border-emerald-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-emerald-950 font-bold">🏦 IBAN (Bankverbindung)</label>
                    {formIban && (
                      <button
                        type="button"
                        onClick={() => setFormIban('')}
                        className="text-[10px] font-bold text-rose-600 hover:underline flex items-center gap-0.5"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>IBAN löschen</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={formIban}
                    onChange={(e) => setFormIban(e.target.value)}
                    placeholder="z.B. DE37 5001 0517 5530 2388 01"
                    className="w-full bg-white border border-emerald-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                  />
                </div>
              </div>

              {/* Bio & Responsibilities */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">Kurzbeschreibung</label>
                <textarea
                  rows={2}
                  value={formBio}
                  onChange={(e) => setFormBio(e.target.value)}
                  placeholder="Kurze Info zur Aufgabe im Team..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Zuständigkeiten (eine pro Zeile)</label>
                <textarea
                  rows={3}
                  value={formResponsibilities}
                  onChange={(e) => setFormResponsibilities(e.target.value)}
                  placeholder={'Trainingsleitung\nSpieltagsbetreuung'}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formIsPrimary}
                  onChange={(e) => setFormIsPrimary(e.target.checked)}
                  className="w-4 h-4 accent-red-600 rounded"
                />
                <span className="font-bold text-slate-700">Als Hauptkontakt markieren</span>
              </label>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-black text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-xs active:scale-95"
                >
                  {editingId ? 'Änderungen speichern ✓' : 'Person hinzufügen ✓'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Official Confirmation Modal */}
      {deletingOfficial && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-200 text-xs">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-black text-slate-900">Person entfernen?</h3>
              <p className="text-slate-500">
                Möchtest du <strong>{deletingOfficial.name}</strong> ({deletingOfficial.role}) wirklich aus den Verantwortlichen entfernen?
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingOfficial(null)}
                className="py-2.5 rounded-xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="py-2.5 rounded-xl font-bold text-white bg-rose-600 hover:bg-rose-700 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Entfernen</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Hidden file inputs for official portrait photo uploads */}
      <input
        ref={cardPhotoInputRef}
        type="file"
        accept="image/*"
        onChange={handleCardPhotoFileChange}
        className="hidden"
      />
      <input
        ref={modalPhotoInputRef}
        type="file"
        accept="image/*"
        onChange={handleModalPhotoFileChange}
        className="hidden"
      />
    </div>
  );
};
