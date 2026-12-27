import React, { useState, useMemo, useEffect } from 'react';
import {
  UserPlus,
  Copy,
  Check,
  MessageCircle,
  Mail,
  Send,
  X,
  Shield,
  Phone,
  Link2,
  RotateCcw,
  Users,
  MessageSquare,
} from 'lucide-react';
import { Player, PlayerPosition, TeamOfficial } from '../types/football';
import {
  copyTextReliably,
  extractPhoneFromText,
  getShareableInviteUrl,
  normalizePhoneForWhatsApp,
} from '../utils/shareUtils';

interface MitgliedEinladenModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRegisterPlayer: (player: Omit<Player, 'id'>) => void;
  players?: Player[];
  officials?: TeamOfficial[];
}

interface ContactOption {
  key: string;
  group: 'Spieler & Eltern' | 'Trainerteam & Betreuer';
  label: string;
  name: string;
  phone: string;
  email: string;
}

export const MitgliedEinladenModal: React.FC<MitgliedEinladenModalProps> = ({
  isOpen,
  onClose,
  onRegisterPlayer,
  players = [],
  officials = [],
}) => {
  const defaultInviteUrl = useMemo(() => getShareableInviteUrl(), []);
  const [customInviteUrl, setCustomInviteUrl] = useState(defaultInviteUrl);
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [copiedEmailText, setCopiedEmailText] = useState(false);
  const [inviteMethod, setInviteMethod] = useState<'all' | 'direct' | 'whatsapp' | 'email'>('all');

  // Person / Direct Contact state (Dropdown OR Manual)
  const [selectedContactKey, setSelectedContactKey] = useState<string>('manual');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [directStatusMessage, setDirectStatusMessage] = useState<string | null>(null);

  // Registration Form state
  const [showRegForm, setShowRegForm] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [number, setNumber] = useState(21);
  const [position, setPosition] = useState<PlayerPosition>('Mittelfeld');
  const [birthYear, setBirthYear] = useState(2011);
  const [parentContact, setParentContact] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (isOpen) {
      setCustomInviteUrl(getShareableInviteUrl());
      setCopiedLink(false);
      setCopyError(false);
      setDirectStatusMessage(null);
    }
  }, [isOpen]);

  const contactOptions = useMemo<ContactOption[]>(() => {
    const list: ContactOption[] = [];

    officials.forEach((off) => {
      list.push({
        key: `official:${off.id}`,
        group: 'Trainerteam & Betreuer',
        label: `${off.name} (${off.role})`,
        name: off.name,
        phone: off.whatsAppNumber || off.phone || '',
        email: off.email || '',
      });
    });

    players.forEach((pl) => {
      const fullName = `${pl.firstName} ${pl.lastName || ''}`.trim();
      const extractedPhone =
        pl.phone || extractPhoneFromText(pl.parentContact) || '';
      const emailMatch = (pl.parentContact || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      list.push({
        key: `player:${pl.id}`,
        group: 'Spieler & Eltern',
        label: `#${pl.number} ${fullName}${pl.parentContact ? ` · ${pl.parentContact}` : ''}`,
        name: fullName,
        phone: extractedPhone,
        email: emailMatch ? emailMatch[0] : '',
      });
    });

    return list;
  }, [players, officials]);

  if (!isOpen) return null;

  const inviteUrl = (customInviteUrl || defaultInviteUrl).trim();
  const isDevOriginReplaced =
    typeof window !== 'undefined' &&
    window.location.origin.includes('://ais-dev-') &&
    inviteUrl.includes('://ais-pre-');

  const invitationSubject = 'Einladung zur offiziellen Team-App: TG Hilgen 04 C1-Jugend';
  const greetingName = recipientName.trim() ? recipientName.trim() : 'liebe Eltern und Spieler';
  const invitationBody = `Hallo ${greetingName},\n\nherzlich willkommen im Team-Portal der TG Hilgen 04 C1-Jugend (Saison 2026/2027)!\n\nÜber unsere Team-App kannst du:\n- Spiel- und Trainingszeiten einsehen & Zu-/Absagen (Termin an-/abmelden)\n- Fahrgemeinschaften mit freien Plätzen buchen oder anbieten\n- Den Spielerkader, Trikotwäscheplan, Spielberichte & Mannschaftskasse ansehen\n\nHier geht es direkt zur Team-App:\n${inviteUrl}\n\nBerechtigungen für Gäste / Eltern / Spieler:\n- Du kannst direkt Termine zu-/absagen und Fahrgemeinschaften melden.\n- Alle Stammdaten (Kasse, Kader, Zeiten) sind sicher geschützt.\n\nSportliche Grüße,\nTG Hilgen 04 C1 Trainerteam (Nihat Gökler)`;

  const handleSelectContact = (key: string) => {
    setSelectedContactKey(key);
    setDirectStatusMessage(null);
    if (key === 'manual') {
      return;
    }
    const found = contactOptions.find((c) => c.key === key);
    if (found) {
      setRecipientName(found.name);
      setRecipientPhone(found.phone);
      setRecipientEmail(found.email);
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyTextReliably(inviteUrl);
    if (ok) {
      setCopyError(false);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    } else {
      setCopyError(true);
      setTimeout(() => setCopyError(false), 4000);
    }
  };

  const handleCopyEmailText = async () => {
    const ok = await copyTextReliably(`${invitationSubject}\n\n${invitationBody}`);
    if (ok) {
      setCopiedEmailText(true);
      setTimeout(() => setCopiedEmailText(false), 3000);
    }
  };

  const whatsAppText = `🏆 *Einladung zur offiziellen Team-App der TG Hilgen 04 C1-Jugend!*\n\n${
    recipientName.trim() ? `Hallo ${recipientName.trim()},\n\n` : ''
  }Hier kannst du Termine & Spiele einsehen, dich für Spiele/Training an- & abmelden und Fahrgemeinschaften organisieren:\n👉 ${inviteUrl}\n\n✅ *Berechtigungen:*\n- Direkte Zu- & Absagen für alle Termine\n- Fahrgemeinschaft Plätze buchen & anbieten\n- Spielerkader, Spielplan & Infos stets aktuell einsehen`;

  const normalizedWaPhone = normalizePhoneForWhatsApp(recipientPhone);
  const whatsAppDirectUrl = normalizedWaPhone
    ? `https://wa.me/${normalizedWaPhone}?text=${encodeURIComponent(whatsAppText)}`
    : `https://wa.me/?text=${encodeURIComponent(whatsAppText)}`;

  const smsUrl = recipientPhone.trim()
    ? `sms:${encodeURIComponent(recipientPhone.trim())}?body=${encodeURIComponent(
        `Einladung zur TG Hilgen 04 C1 Team-App${recipientName.trim() ? ` für ${recipientName.trim()}` : ''}: ${inviteUrl}`
      )}`
    : '';

  const mailtoDirectUrl = `mailto:${encodeURIComponent(recipientEmail.trim())}?subject=${encodeURIComponent(
    invitationSubject
  )}&body=${encodeURIComponent(invitationBody)}`;

  const handleSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientEmail.trim()) return;
    window.location.href = mailtoDirectUrl;
    setDirectStatusMessage(`E-Mail-Einladung für ${recipientEmail} im Mail-Programm geöffnet!`);
    setTimeout(() => setDirectStatusMessage(null), 4000);
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim()) return;

    onRegisterPlayer({
      number: Number(number),
      firstName: firstName.trim(),
      lastName: '',
      position,
      birthYear: Number(birthYear),
      strongFoot: 'Rechts',
      goals: 0,
      assists: 0,
      matchesPlayed: 0,
      trainingAttendancePercent: 100,
      starRating: 8,
      trainingPerformanceScore: 90,
      matchPerformanceScore: 90,
      status: 'Fit',
      parentContact: parentContact.trim() || undefined,
      statusNote: notes.trim() || undefined,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-7 max-w-xl w-full my-8 space-y-5 shadow-2xl relative">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-red-600" />
            <h2 className="text-lg font-black text-slate-900">Mitglied / Spieler einladen</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Shareable App Link Bar */}
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-red-600" />
              <span>Öffentlicher Einladungslink für Eltern &amp; Spieler:</span>
            </span>
            <div className="flex items-center gap-2">
              {isEditingUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomInviteUrl(defaultInviteUrl);
                    setIsEditingUrl(false);
                  }}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1"
                  title="Standard-Link wiederherstellen"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsEditingUrl((v) => !v)}
                className="text-[11px] font-bold text-red-600 hover:underline"
              >
                {isEditingUrl ? 'Fertig' : 'Link anpassen'}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly={!isEditingUrl}
              value={inviteUrl}
              onChange={(e) => setCustomInviteUrl(e.target.value)}
              onClick={(e) => {
                if (!isEditingUrl) (e.target as HTMLInputElement).select();
              }}
              className={`flex-1 border rounded-xl px-3 py-2 text-xs font-mono shadow-xs ${
                isEditingUrl
                  ? 'bg-white border-red-400 text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20'
                  : 'bg-white border-slate-300 text-slate-800 select-all'
              }`}
            />
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs shrink-0"
            >
              {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span>{copiedLink ? 'Kopiert!' : 'Kopieren'}</span>
            </button>
          </div>

          {isDevOriginReplaced && (
            <p className="text-[10px] text-emerald-700 font-semibold">
              ✓ Öffentlicher Freigabe-Link (Shared URL) automatisch aktiv — Gäste können den Link direkt ohne Entwickler-Zugriff öffnen.
            </p>
          )}
          {copyError && (
            <p className="text-[10px] text-amber-700 font-bold">
              Hinweis: Bitte das Link-Feld oben anklicken und mit Strg+C / Kopieren übernehmen.
            </p>
          )}
        </div>

        {/* Method Switcher */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
              Einladungsmethode wählen:
            </span>
            <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setInviteMethod('all')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  inviteMethod === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                Übersicht
              </button>
              <button
                type="button"
                onClick={() => setInviteMethod('direct')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  inviteMethod === 'direct' ? 'bg-red-600 text-white shadow-xs' : 'text-slate-500'
                }`}
              >
                Direkt / Person
              </button>
              <button
                type="button"
                onClick={() => setInviteMethod('whatsapp')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  inviteMethod === 'whatsapp' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-500'
                }`}
              >
                WhatsApp
              </button>
              <button
                type="button"
                onClick={() => setInviteMethod('email')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  inviteMethod === 'email' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-500'
                }`}
              >
                E-Mail
              </button>
            </div>
          </div>

          {inviteMethod === 'all' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* OPTION 1: DIRECT PERSON PICKER */}
              <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 flex flex-col justify-between space-y-3 shadow-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-red-600" />
                    <strong className="text-xs font-black text-red-950">Direkt an Person</strong>
                  </div>
                  <p className="text-[11px] text-red-900/80 leading-snug">
                    Nach Name, Telefon oder E-Mail aus Liste wählen oder manuell eingeben.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInviteMethod('direct')}
                  className="w-full py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all active:scale-95"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Person wählen</span>
                </button>
              </div>

              {/* OPTION 2: WHATSAPP */}
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col justify-between space-y-3 shadow-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-emerald-600" />
                    <strong className="text-xs font-black text-emerald-950">WhatsApp Gruppe</strong>
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-snug">
                    Link &amp; Infos direkt in deine Eltern- oder Spieler-Gruppe teilen.
                  </p>
                </div>
                <a
                  href={whatsAppDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all active:scale-95"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp öffnen</span>
                </a>
              </div>

              {/* OPTION 3: E-MAIL */}
              <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 flex flex-col justify-between space-y-3 shadow-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-blue-600" />
                    <strong className="text-xs font-black text-blue-950">Per E-Mail</strong>
                  </div>
                  <p className="text-[11px] text-blue-800 leading-snug">
                    Offizielle Einladungs-Mail mit Betreff &amp; Zugangslink senden.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInviteMethod('email')}
                  className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all active:scale-95"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>E-Mail öffnen</span>
                </button>
              </div>
            </div>
          )}

          {/* DIRECT PERSON PICKER / MANUAL (Name + Phone + Email) */}
          {(inviteMethod === 'direct' || inviteMethod === 'whatsapp' || inviteMethod === 'email') && (
            <form
              onSubmit={handleSendEmail}
              className="p-4 rounded-2xl bg-slate-50 border border-slate-300 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-slate-900">
                  Person direkt einladen (Dropdown oder manuell):
                </span>
                {selectedContactKey !== 'manual' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedContactKey('manual');
                      setRecipientName('');
                      setRecipientPhone('');
                      setRecipientEmail('');
                    }}
                    className="text-[11px] font-bold text-red-600 hover:underline"
                  >
                    Felder leeren
                  </button>
                )}
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1 text-[11px]">
                  Aus Team-Liste auswählen (Spieler / Trainer)
                </label>
                <select
                  value={selectedContactKey}
                  onChange={(e) => handleSelectContact(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-semibold"
                >
                  <option value="manual">-- Manuell eingeben (Name / Telefon / E-Mail) --</option>
                  {officials.length > 0 && (
                    <optgroup label="Trainerteam &amp; Verantwortliche">
                      {contactOptions
                        .filter((c) => c.group === 'Trainerteam & Betreuer')
                        .map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.label}
                          </option>
                        ))}
                    </optgroup>
                  )}
                  {players.length > 0 && (
                    <optgroup label="Spieler &amp; Eltern">
                      {contactOptions
                        .filter((c) => c.group === 'Spieler & Eltern')
                        .map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.label}
                          </option>
                        ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1 text-[11px]">
                    Name / Familie
                  </label>
                  <input
                    type="text"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="z.B. Familie Demir"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1 text-[11px]">
                    Telefon / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="z.B. 0170 1234567"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1 text-[11px]">
                    E-Mail-Adresse
                  </label>
                  <input
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="name@beispiel.de"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
              </div>

              {directStatusMessage && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-[11px] font-bold">
                  ✓ {directStatusMessage}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href={whatsAppDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    setDirectStatusMessage(
                      normalizedWaPhone
                        ? `WhatsApp direkt für ${recipientPhone} geöffnet!`
                        : 'WhatsApp-Teilen geöffnet!'
                    )
                  }
                  className="flex-1 min-w-[140px] py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{normalizedWaPhone ? 'WhatsApp direkt' : 'Per WhatsApp'}</span>
                </a>

                {smsUrl && (
                  <a
                    href={smsUrl}
                    onClick={() => setDirectStatusMessage(`SMS an ${recipientPhone} vorbereitet!`)}
                    className="py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>SMS</span>
                  </a>
                )}

                <button
                  type="submit"
                  disabled={!recipientEmail.trim()}
                  className="flex-1 min-w-[140px] py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Per E-Mail senden</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyEmailText}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold flex items-center gap-1 transition-colors"
                  title="Einladungstext kopieren"
                >
                  {copiedEmailText ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedEmailText ? 'Kopiert' : 'Text'}</span>
                </button>
              </div>

              {recipientPhone.trim() && !normalizedWaPhone && (
                <p className="text-[10px] text-amber-700 font-semibold flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  <span>Bitte gültige Telefonnummer (mind. 7 Ziffern) für direkten WhatsApp-Versand eingeben.</span>
                </p>
              )}
            </form>
          )}

          {/* Member Login Info */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 space-y-2">
            <span className="font-bold text-slate-900 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-emerald-600" />
              <span>Sicherheits- &amp; Berechtigungsregelung:</span>
            </span>
            <div className="text-[11px] text-slate-600 space-y-1">
              <div className="flex items-start gap-1.5 text-emerald-700 font-semibold">
                <span>✓</span>
                <span><strong>Erlaubt:</strong> Termine an-/abmelden (Zu-/Absage) &amp; Fahrgemeinschaften eintragen/buchen.</span>
              </div>
              <div className="flex items-start gap-1.5 text-slate-500">
                <span>🔒</span>
                <span><strong>Geschützt:</strong> Kasse, Spielerkader, Termindetails &amp; Einstellungen können nur mit Admin- oder Trainer-Login bearbeitet werden.</span>
              </div>
            </div>
          </div>
        </div>

        {/* Toggle Register Form */}
        <div className="space-y-4 pt-2 border-t border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900">
              Neuen Spieler direkt vor Ort im Kader registrieren?
            </span>
            <button
              onClick={() => setShowRegForm(!showRegForm)}
              className="text-xs text-red-600 hover:text-red-700 font-bold underline"
            >
              {showRegForm ? 'Formular ausblenden' : 'Jetzt registrieren'}
            </button>
          </div>

          {showRegForm && (
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Vorname *</label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Vorname des Kindes"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Rückennummer</label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={number}
                    onChange={(e) => setNumber(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Position</label>
                  <select
                    value={position}
                    onChange={(e) => setPosition(e.target.value as PlayerPosition)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  >
                    <option value="Torwart">Torwart</option>
                    <option value="Abwehr">Abwehr</option>
                    <option value="Mittelfeld">Mittelfeld</option>
                    <option value="Sturm">Sturm</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Geburtsjahr</label>
                  <input
                    type="number"
                    value={birthYear}
                    onChange={(e) => setBirthYear(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Elternkontakt / Telefon</label>
                <input
                  type="text"
                  value={parentContact}
                  onChange={(e) => setParentContact(e.target.value)}
                  placeholder="z.B. Familie Müller, 0170 1234567"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowRegForm(false)}
                  className="px-4 py-2 font-bold text-slate-500 hover:text-slate-800"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-xs"
                >
                  Spieler aufnehmen ✓
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
