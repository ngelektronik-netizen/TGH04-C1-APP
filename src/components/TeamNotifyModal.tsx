import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Bell,
  MessageCircle,
  Mail,
  Send,
  X,
  Check,
  Copy,
  Megaphone,
  Sparkles,
  ExternalLink,
  Users,
  User,
  Globe,
  Smartphone,
} from 'lucide-react';
import { Announcement, Player, TeamOfficial, UserRole } from '../types/football';
import {
  copyTextReliably,
  extractPhoneFromText,
  getShareableAppOrigin,
  normalizePhoneForWhatsApp,
} from '../utils/shareUtils';
import { PushDeviceSummary, PushSupportState, isMobileDevice } from '../utils/webPushClient';

export type NotifyChannel = 'push' | 'whatsapp' | 'email';

interface TeamNotifyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSendPush: (announcement: Omit<Announcement, 'id'>) => void;
  editingAnnouncement?: Announcement | null;
  onUpdateAnnouncement?: (id: string, updated: Omit<Announcement, 'id'>) => void;
  userRole: UserRole;
  currentUsername: string;
  players?: Player[];
  officials?: TeamOfficial[];
  latestActivityAction?: string;
  defaultRecipientEmails?: string[];
  onLogChannelSend?: (channels: NotifyChannel[], title: string) => void;
  webPushStatus?: PushSupportState;
  webPushSubscribersCount?: number;
  webPushDevices?: PushDeviceSummary[];
  onActivateWebPush?: () => Promise<void> | void;
  onSendTestWebPush?: () => Promise<void> | void;
  isActivatingWebPush?: boolean;
  isSendingTestWebPush?: boolean;
}

const GROUP_OPTIONS: {
  id: NonNullable<Announcement['targetGroup']>;
  label: string;
  hint: string;
}[] = [
  { id: 'spieler', label: 'Spieler-Gruppe', hint: 'Alle Spieler der C1' },
  { id: 'trainer', label: 'Trainer-Gruppe', hint: 'Trainerteam & Betreuer' },
  { id: 'eltern', label: 'Eltern-Gruppe', hint: 'Alle Eltern & Familien' },
  { id: 'kasse', label: 'Kasse & Orga', hint: 'Kassenwart & Vorstand' },
];

export const TeamNotifyModal: React.FC<TeamNotifyModalProps> = ({
  isOpen,
  onClose,
  onSendPush,
  editingAnnouncement = null,
  onUpdateAnnouncement,
  userRole,
  currentUsername,
  players = [],
  officials = [],
  latestActivityAction,
  defaultRecipientEmails = [],
  onLogChannelSend,
  webPushStatus = 'ready',
  webPushSubscribersCount = 0,
  webPushDevices = [],
  onActivateWebPush,
  onSendTestWebPush,
  isActivatingWebPush = false,
  isSendingTestWebPush = false,
}) => {
  const isEditingMode = Boolean(editingAnnouncement && onUpdateAnnouncement);
  const isAdmin = userRole === 'admin' || userRole === 'admin2';
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [badge, setBadge] = useState<Announcement['badge']>('Wichtig');
  const [selectedChannels, setSelectedChannels] = useState<NotifyChannel[]>(['push']);
  const [alsoSaveToInfoBoard, setAlsoSaveToInfoBoard] = useState(true);

  // Target Audience State (Alle / Gruppe / Einzelperson)
  const [targetType, setTargetType] = useState<'all' | 'group' | 'person'>('all');
  const [targetGroup, setTargetGroup] =
    useState<NonNullable<Announcement['targetGroup']>>('spieler');
  const [selectedPersonKey, setSelectedPersonKey] = useState<string>('manual');
  const [manualPersonName, setManualPersonName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');

  const [copiedText, setCopiedText] = useState(false);
  const [pushSubmittedSuccess, setPushSubmittedSuccess] = useState(false);
  const [browserPermission, setBrowserPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const personOptions = useMemo(() => {
    const items: {
      key: string;
      id: string;
      group: 'Trainer & Betreuer' | 'Spieler';
      label: string;
      name: string;
      phone: string;
      email: string;
    }[] = [];

    officials.forEach((o) => {
      items.push({
        key: `official:${o.id}`,
        id: o.id,
        group: 'Trainer & Betreuer',
        label: `${o.name} (${o.role})`,
        name: o.name,
        phone: o.whatsAppNumber || o.phone || '',
        email: o.email || '',
      });
    });

    players.forEach((p) => {
      const fullName = `${p.firstName} ${p.lastName || ''}`.trim();
      const phone = p.phone || extractPhoneFromText(p.parentContact) || '';
      const emailMatch = (p.parentContact || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      items.push({
        key: `player:${p.id}`,
        id: p.id,
        group: 'Spieler',
        label: `#${p.number} ${fullName}`,
        name: fullName,
        phone,
        email: emailMatch ? emailMatch[0] : '',
      });
    });

    return items;
  }, [players, officials]);

  const wasOpenRef = useRef(false);
  const lastEditingIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      lastEditingIdRef.current = null;
      return;
    }

    const currentEditingId = editingAnnouncement?.id || null;
    const isFreshOpen = !wasOpenRef.current;
    const isEditingTargetChanged = currentEditingId !== lastEditingIdRef.current;

    if (!isFreshOpen && !isEditingTargetChanged) {
      return;
    }

    wasOpenRef.current = true;
    lastEditingIdRef.current = currentEditingId;

    setPushSubmittedSuccess(false);
    setCopiedText(false);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setBrowserPermission(Notification.permission);
    }

    if (editingAnnouncement) {
      setTitle(editingAnnouncement.title || '');
      setContent(editingAnnouncement.content || '');
      setBadge(editingAnnouncement.badge || 'Wichtig');
      setTargetType(editingAnnouncement.targetType || 'all');
      if (editingAnnouncement.targetGroup && editingAnnouncement.targetGroup !== 'alle') {
        setTargetGroup(editingAnnouncement.targetGroup);
      } else {
        setTargetGroup('spieler');
      }
      const matchedPerson = editingAnnouncement.targetPersonId
        ? personOptions.find((p) => p.id === editingAnnouncement.targetPersonId)
        : editingAnnouncement.targetPersonName
        ? personOptions.find(
            (p) => p.name.toLowerCase() === editingAnnouncement.targetPersonName?.toLowerCase()
          )
        : undefined;
      if (matchedPerson) {
        setSelectedPersonKey(matchedPerson.key);
        setManualPersonName(matchedPerson.name);
        setRecipientPhone(matchedPerson.phone);
        setRecipientEmail(matchedPerson.email);
      } else {
        setSelectedPersonKey('manual');
        setManualPersonName(editingAnnouncement.targetPersonName || '');
        setRecipientPhone('');
        setRecipientEmail('');
      }
      setSelectedChannels(['push']);
      setAlsoSaveToInfoBoard(true);
    } else {
      setTitle('');
      setContent('');
      setBadge('Wichtig');
      setTargetType('all');
      setTargetGroup('spieler');
      setSelectedPersonKey('manual');
      setManualPersonName('');
      setRecipientPhone('');
      setRecipientEmail('');
      setSelectedChannels(['push']);
      setAlsoSaveToInfoBoard(true);
    }
  }, [isOpen, editingAnnouncement, personOptions]);

  if (!isOpen) return null;

  const toggleChannel = (channel: NotifyChannel) => {
    setSelectedChannels((prev) => {
      if (prev.includes(channel)) {
        if (prev.length === 1) return prev;
        return prev.filter((c) => c !== channel);
      }
      return [...prev, channel];
    });
  };

  const hasPush = selectedChannels.includes('push');
  const hasWhatsApp = selectedChannels.includes('whatsapp');
  const hasEmail = selectedChannels.includes('email');

  const resolvedTargetLabel =
    targetType === 'all'
      ? 'Alle im Team'
      : targetType === 'group'
      ? GROUP_OPTIONS.find((g) => g.id === targetGroup)?.label || 'Gruppe'
      : manualPersonName.trim() || 'Einzelperson';

  const resolvedPerson = personOptions.find((p) => p.key === selectedPersonKey);

  const handlePersonSelect = (key: string) => {
    setSelectedPersonKey(key);
    setPushSubmittedSuccess(false);
    if (key === 'manual') return;
    const found = personOptions.find((p) => p.key === key);
    if (found) {
      setManualPersonName(found.name);
      setRecipientPhone(found.phone);
      if (found.email) {
        setRecipientEmail(found.email);
      }
    }
  };

  const handleGroupSelect = (groupId: NonNullable<Announcement['targetGroup']>) => {
    setTargetGroup(groupId);
    setPushSubmittedSuccess(false);
    if (groupId === 'trainer' && defaultRecipientEmails.length > 0 && !recipientEmail.trim()) {
      setRecipientEmail(defaultRecipientEmails.join(', '));
    }
  };

  const requestBrowserPushPermission = async () => {
    if (onActivateWebPush) {
      await onActivateWebPush();
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setBrowserPermission(Notification.permission);
      }
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setBrowserPermission(result);
    } catch {
      // Ignore permission rejection
    }
  };

  const appUrl = getShareableAppOrigin();
  const safeTitle = title.trim() || 'Team-Änderung / Info';
  const safeContent = content.trim() || 'Bitte in der Team-App die aktuellen Infos beachten.';
  const nowDate = new Date();
  const todayFormatted = `${nowDate.toLocaleDateString('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })} · ${nowDate.toLocaleTimeString('de-DE', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    minute: '2-digit',
  })} Uhr`;

  const formattedMessageText =
    `🏆 *TG Hilgen 04 C1 – ${badge}*\n` +
    `👥 *An: ${resolvedTargetLabel}*\n` +
    `*${safeTitle}*\n\n` +
    `${safeContent}\n\n` +
    `📅 Stand: ${todayFormatted}\n` +
    (appUrl ? `🔗 Team-App: ${appUrl}` : '');

  const waPhone = targetType === 'person' ? normalizePhoneForWhatsApp(recipientPhone) : '';
  const whatsAppUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(formattedMessageText)}`
    : `https://wa.me/?text=${encodeURIComponent(formattedMessageText)}`;

  const emailSubject = `[TG Hilgen 04 C1 · ${badge}] ${safeTitle}`;
  const emailBody =
    `Hallo ${targetType === 'person' && manualPersonName.trim() ? manualPersonName.trim() : 'zusammen'},\n\n` +
    `hier eine aktuelle Mitteilung / Änderung der TG Hilgen 04 C1-Jugend:\n\n` +
    `Empfänger: ${resolvedTargetLabel}\n` +
    `Kategorie: ${badge}\n` +
    `Betreff: ${safeTitle}\n\n` +
    `${safeContent}\n\n` +
    (appUrl ? `Alle Details findest du direkt in unserer Team-App:\n${appUrl}\n\n` : '') +
    `Sportliche Grüße,\n${isAdmin ? 'Nihat Gökler (Trainer / Admin)' : currentUsername}`;

  const mailtoUrl = `mailto:${encodeURIComponent(recipientEmail.trim())}?subject=${encodeURIComponent(
    emailSubject
  )}&body=${encodeURIComponent(emailBody)}`;

  const applyTemplate = (
    tplTitle: string,
    tplBadge: Announcement['badge'],
    tplContent: string
  ) => {
    setTitle(tplTitle);
    setBadge(tplBadge);
    setContent(tplContent);
    setPushSubmittedSuccess(false);
  };

  const handleCopyMessage = async () => {
    const ok = await copyTextReliably(formattedMessageText);
    if (ok) {
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2500);
    }
  };

  const buildAnnouncementPayload = (): Omit<Announcement, 'id'> => ({
    title: title.trim(),
    content: content.trim(),
    date: todayFormatted,
    author: isAdmin ? 'Nihat Gökler (Trainer / Admin)' : currentUsername,
    badge,
    isPushNotification: hasPush || alsoSaveToInfoBoard,
    targetType,
    targetGroup: targetType === 'group' ? targetGroup : undefined,
    targetPersonName:
      targetType === 'person' ? manualPersonName.trim() || undefined : undefined,
    targetPersonId: targetType === 'person' ? resolvedPerson?.id : undefined,
    targetLabel: resolvedTargetLabel,
    createdAtMs: Date.now(),
  });

  const submitAnnouncementPayload = () => {
    const payload = buildAnnouncementPayload();
    if (editingAnnouncement && onUpdateAnnouncement) {
      const existingHasTime = /\b\d{1,2}:\d{2}\b/.test(editingAnnouncement.date || '');
      onUpdateAnnouncement(editingAnnouncement.id, {
        ...payload,
        date: existingHasTime ? editingAnnouncement.date : payload.date,
        createdAtMs: editingAnnouncement.createdAtMs || payload.createdAtMs,
      });
    } else {
      onSendPush(payload);
    }
  };

  const handleSaveAndSendPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    if (
      hasPush &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'default'
    ) {
      try {
        const perm = await Notification.requestPermission();
        setBrowserPermission(perm);
      } catch {}
    }

    if (hasPush || alsoSaveToInfoBoard) {
      submitAnnouncementPayload();
    }

    if (onLogChannelSend) {
      onLogChannelSend(selectedChannels, `${title.trim()} (${resolvedTargetLabel})`);
    }

    if (!hasWhatsApp && !hasEmail) {
      setTitle('');
      setContent('');
      onClose();
    } else {
      setPushSubmittedSuccess(true);
    }
  };

  const handleExternalChannelTriggered = (channel: 'whatsapp' | 'email') => {
    if ((hasPush || alsoSaveToInfoBoard) && !pushSubmittedSuccess && title.trim() && content.trim()) {
      submitAnnouncementPayload();
      setPushSubmittedSuccess(true);
    }
    if (onLogChannelSend) {
      onLogChannelSend([channel], `${safeTitle} (${resolvedTargetLabel})`);
    }
  };

  const teamEmailsText = defaultRecipientEmails.filter(Boolean).join(', ');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 max-w-lg w-full my-6 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">
                {isEditingMode
                  ? 'Push-Nachricht / Mitteilung bearbeiten'
                  : 'Änderung / Mitteilung senden'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isEditingMode
                  ? 'Text, Titel, Kategorie oder Empfänger nachträglich anpassen'
                  : 'Empfänger wählen & per Push-Nachricht, WhatsApp oder E-Mail senden'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Templates */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            Schnellvorlagen:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {latestActivityAction && (
              <button
                type="button"
                onClick={() =>
                  applyTemplate(
                    'Aktualisierung im Team-Portal',
                    'Wichtig',
                    `Folgende Änderung wurde gerade eingetragen:\n${latestActivityAction}`
                  )
                }
                className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold flex items-center gap-1 transition-colors"
              >
                <Sparkles className="w-3 h-3 text-amber-600" />
                <span>Letzte Änderung</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                applyTemplate(
                  'Spielplan / Treffpunkt geändert',
                  'Spieltag',
                  'Bitte beachtet die aktualisierte Anstoßzeit und den neuen Treffpunkt im Kalender.'
                )
              }
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors"
            >
              Spiel-Änderung
            </button>
            <button
              type="button"
              onClick={() =>
                applyTemplate(
                  'Trainingshinweis / Zeitänderung',
                  'Training',
                  'Info zum nächsten Training auf der Kuno-Hendrichs-Sportanlage: Bitte pünktlich um 18:15 Uhr in der Kabine.'
                )
              }
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors"
            >
              Trainings-Änderung
            </button>
            <button
              type="button"
              onClick={() =>
                applyTemplate(
                  'Trikot- / Leibchenwäsche Update',
                  'Trikotwäsche',
                  'Der Wäscheplan wurde aktualisiert. Bitte schaut nach, welche Familie als Nächstes eingeteilt ist.'
                )
              }
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors"
            >
              Wäsche-Info
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveAndSendPush} className="space-y-3.5 text-xs">
          {/* STEP 1: RECIPIENT SELECTION (Alle / Gruppe / Einzelperson) */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="font-black text-slate-900">
                1. An wen soll die Nachricht gehen?
              </label>
              <span className="text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-md">
                Ziel: {resolvedTargetLabel}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setTargetType('all');
                  setPushSubmittedSuccess(false);
                }}
                className={`py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  targetType === 'all'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Alle</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTargetType('group');
                  setPushSubmittedSuccess(false);
                }}
                className={`py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  targetType === 'group'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Gruppe</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTargetType('person');
                  setPushSubmittedSuccess(false);
                }}
                className={`py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  targetType === 'person'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Einzelperson</span>
              </button>
            </div>

            {targetType === 'group' && (
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {GROUP_OPTIONS.map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => handleGroupSelect(grp.id)}
                    className={`p-2 rounded-xl border text-left transition-all ${
                      targetGroup === grp.id
                        ? 'bg-red-50 border-red-500 text-red-950 font-black'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="block text-xs font-bold">{grp.label}</span>
                    <span className="block text-[10px] text-slate-500">{grp.hint}</span>
                  </button>
                ))}
              </div>
            )}

            {targetType === 'person' && (
              <div className="space-y-2 pt-1">
                <select
                  value={selectedPersonKey}
                  onChange={(e) => handlePersonSelect(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                >
                  <option value="manual">-- Person manuell eingeben --</option>
                  {officials.length > 0 && (
                    <optgroup label="Trainerteam &amp; Betreuer">
                      {personOptions
                        .filter((p) => p.group === 'Trainer & Betreuer')
                        .map((p) => (
                          <option key={p.key} value={p.key}>
                            {p.label}
                          </option>
                        ))}
                    </optgroup>
                  )}
                  {players.length > 0 && (
                    <optgroup label="Spieler">
                      {personOptions
                        .filter((p) => p.group === 'Spieler')
                        .map((p) => (
                          <option key={p.key} value={p.key}>
                            {p.label}
                          </option>
                        ))}
                    </optgroup>
                  )}
                </select>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={manualPersonName}
                    onChange={(e) => setManualPersonName(e.target.value)}
                    placeholder="Name der Person (z.B. Max)"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                  />
                  <input
                    type="tel"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="WhatsApp-Nr. (optional)"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>
            )}
          </div>

          {/* STEP 2: Channel Selection */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block font-black text-slate-800">
                2. Versandweg wählen:
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {hasPush && webPushSubscribersCount > 0 && (
                  <span className="text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-lg flex items-center gap-1">
                    <Smartphone className="w-3 h-3 text-emerald-700" />
                    <span>{webPushSubscribersCount} Gerät(e) Push-aktiv</span>
                  </span>
                )}
                {hasPush && webPushStatus !== 'subscribed' && (
                  <button
                    type="button"
                    onClick={requestBrowserPushPermission}
                    disabled={isActivatingWebPush}
                    className="text-[10px] font-bold text-red-700 hover:underline flex items-center gap-1 disabled:opacity-60"
                  >
                    <Bell className="w-3 h-3" />
                    <span>
                      {isActivatingWebPush
                        ? 'Aktiviere...'
                        : webPushStatus === 'needs-ios-homescreen'
                        ? 'iPhone Home-Bildschirm nötig'
                        : 'Dieses Gerät aktivieren'}
                    </span>
                  </button>
                )}
                {hasPush && (webPushStatus === 'subscribed' || browserPermission === 'granted') && (
                  <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    <span>Standby- &amp; Monitor-Push aktiv</span>
                  </span>
                )}
                {hasPush &&
                  onSendTestWebPush &&
                  (userRole === 'admin' || userRole === 'admin2' || userRole === 'trainer') && (
                    <button
                      type="button"
                      onClick={() => void onSendTestWebPush()}
                      disabled={isSendingTestWebPush}
                      className="text-[10px] font-bold text-indigo-700 hover:underline disabled:opacity-60"
                    >
                      {isSendingTestWebPush ? 'Sende Test...' : 'Test-Push an alle'}
                    </button>
                  )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => toggleChannel('push')}
                className={`p-2.5 rounded-2xl border-2 text-left transition-all flex flex-col gap-1 ${
                  hasPush
                    ? 'bg-red-50 border-red-500 text-red-900 shadow-xs'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Bell className={`w-4 h-4 ${hasPush ? 'text-red-600' : 'text-slate-400'}`} />
                  {hasPush && <Check className="w-3.5 h-3.5 text-red-600" />}
                </div>
                <span className="font-black text-xs block">Push-Nachricht</span>
                <span className="text-[10px] opacity-80 leading-tight">Live App &amp; Browser</span>
              </button>

              <button
                type="button"
                onClick={() => toggleChannel('whatsapp')}
                className={`p-2.5 rounded-2xl border-2 text-left transition-all flex flex-col gap-1 ${
                  hasWhatsApp
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-xs'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <MessageCircle
                    className={`w-4 h-4 ${hasWhatsApp ? 'text-emerald-600' : 'text-slate-400'}`}
                  />
                  {hasWhatsApp && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                </div>
                <span className="font-black text-xs block">WhatsApp</span>
                <span className="text-[10px] opacity-80 leading-tight">Gruppe / Person</span>
              </button>

              <button
                type="button"
                onClick={() => toggleChannel('email')}
                className={`p-2.5 rounded-2xl border-2 text-left transition-all flex flex-col gap-1 ${
                  hasEmail
                    ? 'bg-blue-50 border-blue-500 text-blue-950 shadow-xs'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Mail className={`w-4 h-4 ${hasEmail ? 'text-blue-600' : 'text-slate-400'}`} />
                  {hasEmail && <Check className="w-3.5 h-3.5 text-blue-600" />}
                </div>
                <span className="font-black text-xs block">E-Mail</span>
                <span className="text-[10px] opacity-80 leading-tight">Mail-Programm</span>
              </button>
            </div>
            {hasPush && webPushSubscribersCount === 0 && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] leading-snug">
                <strong>Hinweis:</strong> Aktuell ist noch <strong>kein Gerät</strong> für
                Sperrbildschirm- / Monitor-Push registriert. Erst wenn Mitglieder einmalig auf{' '}
                <strong>&bdquo;Push aktivieren&ldquo;</strong> tippen, klingelt es dort
                auch bei geschlossener App.
              </div>
            )}

            {hasPush && webPushDevices.length > 0 && (
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 block">
                  Erreichbare Push-Geräte ({webPushSubscribersCount}):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {webPushDevices.slice(0, 12).map((dev) => (
                    <span
                      key={dev.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-[10px] font-bold text-slate-800"
                    >
                      <Smartphone className="w-2.5 h-2.5 text-emerald-600" />
                      <span>
                        {dev.username} ({dev.platform})
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Titel / Betreff *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setPushSubmittedSuccess(false);
                }}
                placeholder="z.B. Treffpunkt geändert oder Spielverlegung"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-red-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Kategorie</label>
              <select
                value={badge}
                onChange={(e) => setBadge(e.target.value as Announcement['badge'])}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs font-bold"
              >
                <option value="Wichtig">Wichtig (Rot)</option>
                <option value="Spieltag">Spieltag</option>
                <option value="Training">Training</option>
                <option value="Trikotwäsche">Trikotwäsche</option>
                <option value="Fahrgemeinschaft">Fahrgemeinschaft</option>
                <option value="Info">Info</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700">Nachricht / Änderung *</label>
              <button
                type="button"
                onClick={handleCopyMessage}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-900 flex items-center gap-1"
              >
                {copiedText ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span className="text-emerald-700">Text kopiert</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Text kopieren</span>
                  </>
                )}
              </button>
            </div>
            <textarea
              rows={3}
              required
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setPushSubmittedSuccess(false);
              }}
              placeholder="Beschreibe die Änderung oder Mitteilung..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-red-500"
            />
          </div>

          {!hasPush && (
            <label className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
              <span className="font-semibold text-slate-700 text-xs">
                Auf Digitaler Info-Tafel speichern &amp; automatisch alle benachrichtigen
              </span>
              <input
                type="checkbox"
                checked={alsoSaveToInfoBoard}
                onChange={(e) => setAlsoSaveToInfoBoard(e.target.checked)}
                className="w-4 h-4 accent-red-600 rounded cursor-pointer"
              />
            </label>
          )}

          {hasEmail && (
            <div className="p-3 rounded-2xl bg-blue-50/80 border border-blue-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="font-bold text-blue-950 text-xs flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-blue-600" />
                  <span>Empfänger E-Mail-Adresse(n) (optional)</span>
                </label>
                {teamEmailsText && (
                  <button
                    type="button"
                    onClick={() => setRecipientEmail(teamEmailsText)}
                    className="text-[10px] font-bold text-blue-700 hover:underline"
                  >
                    Trainerteam-Mails einfügen
                  </button>
                )}
              </div>
              <input
                type="text"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="Leer lassen oder E-Mail eingeben..."
                className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-xs text-slate-900"
              />
            </div>
          )}

          {pushSubmittedSuccess && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Push-Nachricht an &quot;{resolvedTargetLabel}&quot; gesendet! Jetzt noch WhatsApp / E-Mail öffnen:
              </span>
            </div>
          )}

          {/* Footer Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 font-bold text-slate-500 hover:text-slate-800"
            >
              Schließen
            </button>

            {hasWhatsApp && (
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleExternalChannelTriggered('whatsapp')}
                className="px-4 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-xs flex items-center gap-1.5 transition-all active:scale-95"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{waPhone ? 'WhatsApp direkt' : 'Per WhatsApp'}</span>
                <ExternalLink className="w-3 h-3 opacity-80" />
              </a>
            )}

            {hasEmail && (
              <a
                href={mailtoUrl}
                onClick={() => handleExternalChannelTriggered('email')}
                className="px-4 py-2 font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-xl shadow-xs flex items-center gap-1.5 transition-all active:scale-95"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Per E-Mail</span>
                <ExternalLink className="w-3 h-3 opacity-80" />
              </a>
            )}

            {hasPush && !pushSubmittedSuccess && (
              <button
                type="submit"
                className="px-4 py-2 font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-xs flex items-center gap-1.5 transition-all active:scale-95"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isEditingMode ? 'Änderung speichern' : 'Push jetzt senden'}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
